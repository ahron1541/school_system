const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const { pathToFileURL } = require('node:url');
const { spawn } = require('node:child_process');
const { backgroundOptions, startHiddenWindowsProcess } = require('./process-options.cjs');
const root = path.resolve(__dirname, '..');
const data = path.join(root, '.local', 'postgres-data');

function isProjectDatabase(connectionString) {
  try {
    const url = new URL(connectionString);
    return ['postgres:', 'postgresql:'].includes(url.protocol)
      && ['127.0.0.1', 'localhost'].includes(url.hostname)
      && url.port === '55432' && url.pathname === '/gate_system' && url.username === 'gate_app';
  } catch { return false; }
}
async function connect(config) {
  const { Pool } = require('../backend/node_modules/pg');
  if (!config.databaseUrl) throw new Error('The database is not configured. Ask school IT to check the backend configuration.');
  const pool = new Pool({ connectionString: config.databaseUrl, max: 1, connectionTimeoutMillis: 4000, statement_timeout: 4000 });
  pool.on('error', () => {});
  try { await pool.query('SELECT 1'); }
  finally { await pool.end(); }
}
function occupied() {
  return new Promise(resolve => {
    const socket = net.connect({ host: '127.0.0.1', port: 55432 });
    const finish = result => { socket.destroy(); resolve(result); };
    socket.setTimeout(1500);
    socket.once('connect', () => finish(true));
    socket.once('error', error => finish(error.code !== 'ECONNREFUSED'));
    socket.once('timeout', () => finish(true));
  });
}
function existingCluster() {
  // Never initialise a cluster, delete lock files or substitute another database.
  return fs.existsSync(path.join(data, 'PG_VERSION'))
    && fs.readFileSync(path.join(data, 'PG_VERSION'), 'utf8').trim() === '17'
    && fs.existsSync(path.join(data, 'global', 'pg_control'));
}
async function startExistingDatabase() {
  const binariesModule = await import(pathToFileURL(path.join(root, 'backend/node_modules/embedded-postgres/dist/binary.js')).href);
  const { postgres } = await binariesModule.default();
  const directory = path.join(root, 'backend/.local/launcher');
  fs.mkdirSync(directory, { recursive: true });
  const file = path.join(directory, 'database-startup.log');
  const outputFile = path.join(directory, 'database-stdout.log');
  // Windows Start-Process opens new output files; retain the previous startup.
  for (const log of [file, outputFile]) {
    if (fs.existsSync(log)) {
      fs.rmSync(log + '.1', { force: true });
      fs.renameSync(log, log + '.1');
    }
  }
  if (process.platform === 'win32') {
    return startHiddenWindowsProcess(postgres, ['-D', data, '-p', '55432', '-h', '127.0.0.1'], {
      cwd: root, stdout: outputFile, stderr: file,
    });
  }
  const output = fs.openSync(file, 'a');
  try {
    const child = spawn(postgres, ['-D', data, '-p', '55432', '-h', '127.0.0.1'], {
      cwd: root, ...backgroundOptions(), stdio: ['ignore', output, output],
    });
    child.unref();
    await new Promise((resolve, reject) => {
      child.once('spawn', resolve);
      child.once('error', () => reject(new Error('The existing PostgreSQL executable could not start. Check its installation and folder permissions.')));
    });
    return child;
  } finally { fs.closeSync(output); }
}
async function ensureDatabase(config, {
  startIfStopped = false, check = connect, isOccupied = occupied,
  clusterExists = existingCluster, start = startExistingDatabase,
  wait = ms => new Promise(resolve => setTimeout(resolve, ms)), attempts = 30,
} = {}) {
  try { await check(config); return; }
  catch (error) {
    if (!startIfStopped || !isProjectDatabase(config.databaseUrl)) {
      throw new Error('PostgreSQL is unavailable. Start the configured database and try again. The launcher did not change its settings.');
    }
    // Wrong passwords, unavailable networks and query failures are not a stopped cluster.
    const refused = error.code === 'ECONNREFUSED' || (error.errors?.length && error.errors.every(item => item.code === 'ECONNREFUSED'));
    if (!refused) throw new Error('The database connection failed, but it is not a confirmed stopped instance. Ask school IT to check credentials and database availability. No second database was started.');
  }
  if (await isOccupied()) throw new Error('Database port 55432 is occupied. No second database was started. Ask school IT to check the existing process.');
  if (!clusterExists()) throw new Error('The existing PostgreSQL 17 data folder is missing or incompatible. No database was created. Ask school IT to check the installation; do not delete the data folder.');
  const child = await start();
  for (let i = 0; i < attempts; i++) {
    await wait(1000);
    try { await check(config); return; } catch { /* Startup may still be recovering its existing data. */ }
    if (child.exitCode !== null && child.exitCode !== undefined) break;
  }
  throw new Error('The existing database did not become ready. Check backend/.local/launcher/database-startup.log. Do not delete data or lock files.');
}
module.exports = { ensureDatabase, isProjectDatabase };
