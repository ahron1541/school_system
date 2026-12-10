const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const os = require('node:os');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const execute = promisify(execFile);
const { performance } = require('node:perf_hooks');
const { Pool } = require('../backend/node_modules/pg');

const directory = path.resolve(__dirname, '../backend/.local/connection-monitor');
async function demoNetwork() {
  const addresses = Object.values(os.networkInterfaces()).flat().filter(a => a && a.family === 'IPv4' && !a.internal).map(a => a.address).sort();
  if (!addresses.some(a => a.startsWith('192.168.0.'))) return { state: 'not_on_demo_network', addresses, target: '192.168.0.1' };
  const start = performance.now();
  try {
    // Windows ping exit code alone is insufficient: unreachable replies may exit zero.
    const { stdout } = await execute('ping.exe', ['-4', '-n', '1', '-w', '1000', '192.168.0.1'], { windowsHide: true, timeout: 2000 });
    return { state: /TTL=\d+/i.test(stdout) ? 'reply' : 'no_reply', addresses, target: '192.168.0.1', durationMs: Math.round(performance.now() - start) };
  } catch (error) { return { state: 'no_reply', addresses, target: '192.168.0.1', code: safeError(error), durationMs: Math.round(performance.now() - start) }; }
}
function heartbeatState(row, now = Date.now()) {
  if (!row) return { state: 'never_seen', ageMs: null };
  const ageMs = Math.max(0, now - new Date(row.last_seen_at).getTime());
  return { state: ageMs > 15000 ? 'overdue' : row.state === 'DEGRADED' ? 'degraded' : 'online', ageMs };
}
function safeError(error) {
  return [error?.cause?.code, error?.code, error?.name].find(code => typeof code === 'string' && /^[A-Za-z0-9_]{1,64}$/.test(code)) || 'CHECK_FAILED';
}
async function probe(url, timeout = 1500) {
  const start = performance.now();
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(timeout), redirect: 'error' });
    const body = await response.json();
    return { state: response.ok && body.success && body.data?.stage === 'local-persistent' ? 'online' : 'unexpected_response', status: response.status, durationMs: Math.round(performance.now() - start) };
  } catch (error) {
    return { state: 'unavailable', code: safeError(error), durationMs: Math.round(performance.now() - start) };
  }
}
function write(entry) {
  fs.mkdirSync(directory, { recursive: true });
  const file = path.join(directory, 'connections.jsonl');
  if (fs.existsSync(file) && fs.statSync(file).size > 2 * 1024 * 1024) {
    fs.rmSync(file + '.3', { force: true });
    for (let i = 2; i >= 1; i--) if (fs.existsSync(file + '.' + i)) fs.renameSync(file + '.' + i, file + '.' + (i + 1));
    fs.renameSync(file, file + '.1');
  }
  fs.appendFileSync(file, JSON.stringify(entry) + '\n');
}
async function main() {
  process.loadEnvFile(path.resolve(__dirname, '../backend/.env'));
  const config = require('../backend/src/shared/config/env').readEnv();
  // A loopback-only lock prevents two monitors; it exposes no HTTP data.
  const lock = net.createServer(socket => socket.destroy());
  await new Promise((resolve, reject) => { lock.once('error', reject); lock.listen(19473, '127.0.0.1', resolve); });
  const pool = new Pool({ connectionString: config.databaseUrl, max: 1, connectionTimeoutMillis: 1500, statement_timeout: 1500, query_timeout: 2000, application_name: 'tap-at-connection-monitor' });
  pool.on('error', error => write({ time: new Date().toISOString(), event: 'MONITOR_DATABASE_CONNECTION_LOST', code: safeError(error) }));
  let stopped = false;
  let previous;
  let previousAt = Date.now();
  const since = {};
  const stopFile = path.join(directory, 'stop');
  fs.mkdirSync(directory, { recursive: true });
  fs.rmSync(stopFile, { force: true });
  process.on('SIGINT', () => { stopped = true; });
  process.on('SIGTERM', () => { stopped = true; });
  write({ time: new Date().toISOString(), event: 'MONITOR_STARTED', pid: process.pid, intervalMs: 2000 });
  console.log('Read-only monitoring active. Ctrl+C stops only this monitor. Logs: ' + directory);
  try {
    do {
      const began = Date.now();
      const backend = await probe(`http://127.0.0.1:${config.port}/api/health`);
      const network = await demoNetwork();
      let database;
      let gate = { state: 'unknown', ageMs: null };
      const dbStart = performance.now();
      try {
        const result = await pool.query('SELECT last_seen_at,state FROM gate_device_health WHERE device_id=$1', [config.deviceId]);
        database = { state: 'online', durationMs: Math.round(performance.now() - dbStart) };
        gate = heartbeatState(result.rows[0]);
      } catch (error) { database = { state: 'unavailable', code: safeError(error), durationMs: Math.round(performance.now() - dbStart) }; }
      const time = new Date().toISOString();
      const sample = { time, event: 'SAMPLE', backend, database, gate, network, observationGapMs: began - previousAt };
      if (JSON.stringify(previous?.network?.addresses) !== JSON.stringify(network.addresses)) write({ time, event: 'NETWORK_ADDRESSES', addresses: network.addresses });
      for (const [component, value] of Object.entries({ backend, database, gate, network })) {
        if (previous?.[component]?.state !== value.state) {
          write({ time, event: 'STATE_CHANGED', component, from: previous?.[component]?.state || 'unknown', to: value.state, previousStateDurationMs: since[component] ? began - since[component] : null });
          console.log(`${time} ${component}: ${value.state}`);
          since[component] = began;
        }
      }
      write(sample);
      fs.writeFileSync(path.join(directory, 'latest.json'), JSON.stringify(sample, null, 2));
      previous = sample;
      previousAt = began;
      if (process.argv.includes('--once')) break;
      await new Promise(resolve => setTimeout(resolve, Math.max(100, 2000 - (Date.now() - began))));
    } while (!stopped && !fs.existsSync(stopFile));
  } finally {
    await pool.end();
    lock.close();
    write({ time: new Date().toISOString(), event: 'MONITOR_STOPPED' });
  }
}
if (require.main === module) main().catch(error => {
  console.error('Monitor stopped: ' + safeError(error) + '. If EADDRINUSE, another monitor may already be running.');
  process.exitCode = 1;
});
module.exports = { heartbeatState, probe, safeError };
