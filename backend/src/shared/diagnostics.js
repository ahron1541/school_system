const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

function safeCode(value) {
  return typeof value === 'string' && /^[A-Z0-9_]{1,64}$/.test(value) ? value : undefined;
}
function createDiagnostics({ directory = path.resolve(__dirname, '../../.local/diagnostics'), maxBytes = 2 * 1024 * 1024, copies = 3 } = {}) {
  const file = path.join(directory, 'server.jsonl');
  let warned = false;
  function record(event, details = {}) {
    // Never serialize raw errors, request bodies, URLs, headers or credentials.
    const entry = { time: new Date().toISOString(), event: safeCode(event) || 'UNKNOWN', pid: process.pid };
    for (const key of ['code', 'databaseCode', 'method']) {
      const value = safeCode(details[key]);
      if (value) entry[key] = value;
    }
    if (/^[a-f0-9-]{36}$/.test(details.requestId || '')) entry.requestId = details.requestId;
    for (const key of ['status', 'durationMs']) if (Number.isFinite(details[key])) entry[key] = details[key];
    try {
      fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
      if (fs.existsSync(file) && fs.statSync(file).size >= maxBytes) {
        fs.rmSync(`${file}.${copies}`, { force: true });
        for (let i = copies - 1; i >= 1; i--) if (fs.existsSync(`${file}.${i}`)) fs.renameSync(`${file}.${i}`, `${file}.${i + 1}`);
        fs.renameSync(file, `${file}.1`);
      }
      // Small synchronous writes preserve fatal events before Node exits.
      fs.appendFileSync(file, JSON.stringify(entry) + '\n', { mode: 0o600 });
      warned = false;
    } catch {
      if (!warned) console.error('[DIAGNOSTICS] Cannot write logs. Check folder permissions and free disk space.');
      warned = true;
    }
  }
  return { record, file };
}
const diagnostics = createDiagnostics();
const scannerDiagnostics = createDiagnostics({ directory: path.resolve(__dirname, '../../.local/connection-monitor/requests') });
const scannerEndpoints = { '/api/gate/time': 'GATE_TIME', '/api/gate/heartbeat': 'GATE_HEARTBEAT', '/api/entry-logs/scan': 'GATE_SCAN', '/api/admin-scanner/device/capture': 'ADMIN_POLL', '/api/admin-scanner/device/scans': 'ADMIN_SCAN' };
function requestDiagnostics(req, res, next) {
  req.requestId = randomUUID();
  res.setHeader('X-Request-ID', req.requestId);
  const start = performance.now();
  const endpoint = scannerEndpoints[req.originalUrl?.split('?')[0]];
  if (endpoint && fs.existsSync(path.resolve(__dirname, '../../.local/connection-monitor/requests.enabled'))) {
    const record = event => scannerDiagnostics.record(event, { requestId: req.requestId, method: req.method, code: endpoint, status: res.statusCode, durationMs: Math.round(performance.now() - start) });
    record('SCANNER_REQUEST_STARTED');
    res.once('finish', () => record('SCANNER_RESPONSE_FINISHED'));
    res.once('close', () => { if (!res.writableFinished) record('SCANNER_CONNECTION_CLOSED_EARLY'); });
  }
  res.once('finish', () => {
    const authAction = { '/api/auth/login': 'LOGIN', '/api/auth/logout': 'LOGOUT', '/api/auth/password': 'PASSWORD_CHANGE' }[req.originalUrl?.split('?')[0]];
    if (res.statusCode >= 500 || [401, 403, 429].includes(res.statusCode) || (authAction && req.method === 'POST')) {
      diagnostics.record(authAction || 'REQUEST_FAILURE', {
        requestId: req.requestId, method: req.method, status: res.statusCode,
        code: res.locals.failureCode, databaseCode: res.locals.databaseCode,
        durationMs: Math.round(performance.now() - start),
      });
    }
  });
  next();
}
module.exports = { createDiagnostics, diagnostics, requestDiagnostics };
