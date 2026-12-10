const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { createDiagnostics, diagnostics, requestDiagnostics } = require('./diagnostics');

test('logs allowlisted metadata only, rotate, and never throw on disk errors', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'school-diagnostics-'));
  try {
    const log = createDiagnostics({ directory, maxBytes: 1, copies: 2 });
    for (let i = 0; i < 5; i++) log.record('LOGIN', {
      code: 'INVALID_LOGIN', databaseCode: 'password=secret', status: 401,
      password: 'secret', body: { student: 'private' }, url: '/?token=secret',
    });
    assert.deepEqual(fs.readdirSync(directory).sort(), ['server.jsonl', 'server.jsonl.1', 'server.jsonl.2']);
    const text = fs.readFileSync(log.file, 'utf8');
    assert.equal(text.includes('secret'), false);
    assert.equal(text.includes('private'), false);
    assert.equal(JSON.parse(text).code, 'INVALID_LOGIN');
    const original = console.error;
    let warnings = 0;
    console.error = () => warnings++;
    try {
      const broken = createDiagnostics({ directory: log.file });
      assert.doesNotThrow(() => { broken.record('TEST'); broken.record('TEST'); });
      assert.equal(warnings, 1);
    } finally { console.error = original; }
  } finally { fs.rmSync(directory, { recursive: true, force: true }); }
});

test('request IDs are generated locally and failures correlate without logging URLs', () => {
  const original = diagnostics.record;
  const events = [];
  diagnostics.record = (...args) => events.push(args);
  try {
    const req = { originalUrl: '/api/auth/login?secret=private', method: 'POST', headers: { 'x-request-id': 'untrusted' } };
    const res = new EventEmitter();
    res.statusCode = 401; res.locals = { failureCode: 'INVALID_LOGIN' };
    res.setHeader = (key, value) => { res[key] = value; };
    let next = false;
    requestDiagnostics(req, res, () => { next = true; });
    res.emit('finish');
    assert.equal(next, true);
    assert.match(req.requestId, /^[a-f0-9-]{36}$/);
    assert.equal(res['X-Request-ID'], req.requestId);
    assert.equal(events[0][0], 'LOGIN');
    assert.equal(events[0][1].requestId, req.requestId);
    assert.equal(JSON.stringify(events).includes('private'), false);
  } finally { diagnostics.record = original; }
});
