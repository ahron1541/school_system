const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const cookieParser = require('cookie-parser');
const { createHash } = require('node:crypto');
const { createAuth } = require('./auth.routes');
const { errorHandler } = require('../../shared/middleware/error-handler');

test('isolated auth: sessions, role checks, CSRF, temporary-password restriction and throttling', async () => {
  const token = 'a'.repeat(64);
  const csrf = createHash('sha256').update(`csrf:${token}`).digest('hex');
  let user = { id: 'test-staff', username: 'demo', role: 'GUARD', active: true, must_change_password: false };
  const db = { query: async () => ({ rows: user ? [{ ...user, expires_at: new Date(Date.now() + 60000) }] : [] }) };
  const auth = createAuth(db, { secureCookies: false, appOrigins: ['http://localhost'] });
  const app = express();
  app.use(express.json(), cookieParser());
  app.use('/api/auth', auth.router);
  app.get('/admin', auth.requireAuth, auth.allow('ADMIN'), (req, res) => res.json({ ok: true }));
  app.post('/protected', auth.requireAuth, (req, res) => res.json({ ok: true }));
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  const headers = { Cookie: `gate_session=${token}`, 'Content-Type': 'application/json' };
  try {
    assert.equal((await fetch(url + '/admin')).status, 401);
    assert.equal((await fetch(url + '/admin', { headers })).status, 403);
    user.role = 'ADMIN';
    assert.equal((await fetch(url + '/admin', { headers })).status, 200);
    assert.equal((await fetch(url + '/protected', { method: 'POST', headers, body: '{}' })).status, 403);
    assert.equal((await fetch(url + '/protected', { method: 'POST', headers: { ...headers, 'X-CSRF-Token': csrf }, body: '{}' })).status, 200);
    assert.equal((await fetch(url + '/protected', { method: 'POST', headers: { ...headers, 'X-CSRF-Token': csrf, Origin: 'http://evil.test' }, body: '{}' })).status, 403);
    user.must_change_password = true;
    assert.equal((await fetch(url + '/admin', { headers })).status, 403);
    user = null;
    const expired = await fetch(url + '/api/auth/me', { headers });
    assert.equal(expired.status, 401);
    assert.equal((await expired.json()).error.code, 'SESSION_EXPIRED');
    // Invalid input exercises throttling without a database or real passwords.
    for (let i = 0; i < 30; i++) assert.equal((await fetch(url + '/api/auth/login', { method: 'POST', headers, body: '{}' })).status, 422);
    assert.equal((await fetch(url + '/api/auth/login', { method: 'POST', headers, body: '{}' })).status, 429);
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});
