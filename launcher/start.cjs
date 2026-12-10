const path = require('node:path');
const fs = require('node:fs');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { ensureDatabase } = require('./database.cjs');
const { backgroundOptions, hideBackgroundConsole } = require('./process-options.cjs');
const root = path.resolve(__dirname, '..');
const backend = path.join(root, 'backend');

async function probe(url) {
  try {
    const response = await fetch(url + '/api/health', { signal: AbortSignal.timeout(2000), redirect: 'error' });
    const result = await response.json();
    if (!response.ok || !result.success || result.data?.stage !== 'local-persistent') return 'other';
    const page = await fetch(url + '/', { signal: AbortSignal.timeout(2000), redirect: 'error' });
    const html = await page.text();
    return page.ok && html.includes('id="root"') && html.includes('CvSU Imus') ? 'ready' : 'api-only';
  } catch { return 'unavailable'; }
}
function portOccupied(port) {
  return new Promise(resolve => {
    const socket = net.connect({ host: '127.0.0.1', port });
    const finish = value => { socket.destroy(); resolve(value); };
    socket.setTimeout(1500);
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
    socket.once('timeout', () => finish(true));
  });
}
function backendArguments() {
  // Match dev:lan networking without development watch mode.
  return ['--env-file=.env', '--require', './scripts/enable-lan.cjs', 'src/server.js'];
}
async function startBackend() {
  const directory = path.join(backend, '.local', 'launcher');
  fs.mkdirSync(directory, { recursive: true });
  const handles = [];
  try {
    for (const name of ['startup.log', 'startup-error.log']) {
      const file = path.join(directory, name);
      if (fs.existsSync(file) && fs.statSync(file).size > 2 * 1024 * 1024) {
        fs.rmSync(file + '.1', { force: true });
        fs.renameSync(file, file + '.1');
      }
      handles.push(fs.openSync(file, 'a'));
    }
    const child = spawn(process.execPath, backendArguments(), {
      cwd: backend, ...backgroundOptions(),
      env: { ...process.env, SERVE_FRONTEND: 'true' },
      stdio: ['ignore', ...handles],
    });
    child.unref();
    await new Promise((resolve, reject) => {
      child.once('spawn', () => resolve(child));
      child.once('error', () => reject(new Error('The backend could not start. Check Node.js and folder permissions.')));
    });
    try { await hideBackgroundConsole(child.pid); }
    catch { throw new Error('The backend started, but Windows could not hide its console. Minimize it; do not close it. Ask IT to check launcher/Hide-Console.ps1.'); }
    return child;
  } finally { for (const handle of handles) fs.closeSync(handle); }
}

async function launch(config, { inspect = probe, occupied = portOccupied, database = ensureDatabase, start = startBackend, wait = ms => new Promise(resolve => setTimeout(resolve, ms)), attempts = 30, checkOnly = false } = {}) {
  const url = `http://127.0.0.1:${config.port}`;
  if (config.secureCookies) throw new Error('This launcher opens local HTTP. Your system requires HTTPS. Use the school HTTPS address; the launcher will not weaken cookie security.');
  if (!config.appOrigins.includes(url)) throw new Error(`The browser address ${url} is not in APP_ORIGINS. Ask school IT to approve the address before using this launcher.`);
  const state = await inspect(url);
  if (state === 'api-only') throw new Error('The school backend is already running in development/API-only mode. Stop that server normally in its original terminal, then click this launcher again. No running process was stopped.');
  if (state !== 'ready' && await occupied(config.port)) throw new Error(`Port ${config.port} is occupied or the server is not ready. No process was stopped. Ask school IT to check the existing server.`);
  await database(config, { startIfStopped: !checkOnly });
  if (state === 'ready') return { status: 'ready', url, message: 'The school system is already running.' };
  if (checkOnly) return { status: 'checked', url, message: 'Startup checks passed. No server was started.' };
  const child = await start();
  for (let i = 0; i < attempts; i++) {
    await wait(1000);
    if (await inspect(url) === 'ready') return { status: 'started', url, message: 'The school system is ready.' };
    if (child.exitCode !== null && child.exitCode !== undefined) break;
  }
  throw new Error('The backend did not become ready. Check backend/.local/launcher/startup-error.log. It may still be starting; the launcher will not force-stop it.');
}

async function main() {
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 22 || (major === 22 && minor < 13)) throw new Error('Install Node.js 22.13 or newer before using this launcher.');
  if (!fs.existsSync(path.join(backend, '.env'))) throw new Error('Backend configuration is missing. Ask school IT to complete the existing setup.');
  if (!fs.existsSync(path.join(root, 'frontend', 'dist', 'index.html'))) throw new Error('The website build is missing. Ask school IT to build the frontend once before using this launcher.');
  for (const dependency of ['express', 'pg', 'bcryptjs']) {
    if (!fs.existsSync(path.join(backend, 'node_modules', dependency))) throw new Error('Backend dependencies are missing. Ask school IT to install them once.');
  }
  process.loadEnvFile(path.join(backend, '.env'));
  let config;
  try { config = require('../backend/src/shared/config/env').readEnv(); }
  catch { throw new Error('Backend configuration is invalid. Ask school IT to check it. Credentials have not been displayed.'); }
  return launch(config, { checkOnly: process.argv.includes('--check') });
}
if (require.main === module) main().then(result => console.log(JSON.stringify(result))).catch(error => {
  console.log(JSON.stringify({ status: 'error', message: error.message }));
  process.exitCode = 1;
});
module.exports = { launch, probe, portOccupied, backendArguments };
