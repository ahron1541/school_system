const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ensureDatabase, isProjectDatabase } = require('./database.cjs');
const config = { databaseUrl: 'postgresql://gate_app:fake@127.0.0.1:55432/gate_system' };
const refused = () => { throw Object.assign(new Error('refused'), { code: 'ECONNREFUSED' }); };
function options() {
  const counts = { starts: 0 };
  return { counts, startIfStopped: true, check: refused, isOccupied: async () => false,
    clusterExists: () => true, start: async () => { counts.starts++; return { exitCode: null }; },
    wait: async () => {}, attempts: 2 };
}
test('only the known local project database is eligible', () => {
  assert.equal(isProjectDatabase(config.databaseUrl), true);
  for (const value of ['postgresql://gate_app:p@remote:55432/gate_system', 'postgresql://gate_app:p@127.0.0.1:5432/gate_system', 'postgresql://gate_app:p@127.0.0.1:55432/another', 'invalid']) assert.equal(isProjectDatabase(value), false);
});
test('reuse a running database; check-only never starts a database', async () => {
  const reuse = options(); reuse.check = async () => {};
  await ensureDatabase(config, reuse); assert.equal(reuse.counts.starts, 0);
  const check = options(); check.startIfStopped = false;
  await assert.rejects(ensureDatabase(config, check), /unavailable/);
  assert.equal(check.counts.starts, 0);
});
test('start existing stopped cluster and wait for connection', async () => {
  const settings = options(); let checks = 0;
  settings.check = async () => { if (++checks < 3) refused(); };
  await ensureDatabase(config, settings);
  assert.equal(settings.counts.starts, 1);
});
test('do not start on authentication failure, occupied port or absent cluster', async () => {
  for (const change of [
    { check: async () => { throw Object.assign(new Error('bad password'), { code: '28P01' }); } },
    { isOccupied: async () => true }, { clusterExists: () => false },
  ]) {
    const settings = { ...options(), ...change };
    await assert.rejects(ensureDatabase(config, settings));
    assert.equal(settings.counts.starts, 0);
  }
});
test('failed cluster startup never reports success', async () => {
  await assert.rejects(ensureDatabase(config, options()), /did not become ready/);
});
