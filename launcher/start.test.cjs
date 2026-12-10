const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { launch, probe, portOccupied } = require('./start.cjs');
const config = { port: 4000, appOrigins: ['http://127.0.0.1:4000'], secureCookies: false };
test('launcher uses the existing LAN bootstrap without watch mode', () => {
  const { backendArguments } = require('./start.cjs');
  assert.deepEqual(backendArguments(), ['--env-file=.env', '--require', './scripts/enable-lan.cjs', 'src/server.js']);
  const { execFileSync } = require('node:child_process');
  const output = execFileSync(process.execPath, ['--require', './scripts/enable-lan.cjs', '-e', 'console.log(process.env.HOST)'], {
    cwd: require('node:path').resolve(__dirname, '../backend'),
    env: { ...process.env, HOST: '127.0.0.1' }, windowsHide: true, encoding: 'utf8',
  });
  assert.equal(output.trim().split(/\r?\n/).at(-1), '0.0.0.0');
});
function dependencies(state = 'ready') {
  const calls = { starts: 0, database: 0 };
  return { calls, inspect: async () => state, occupied: async () => false, database: async () => { calls.database++; }, start: async () => { calls.starts++; return { exitCode: null }; }, wait: async () => {}, attempts: 2 };
}
test('reuse and check-only never launch a duplicate backend', async () => {
  const existing = dependencies();
  assert.equal((await launch(config, existing)).status, 'ready');
  assert.equal(existing.calls.starts, 0);
  assert.equal(existing.calls.database, 1);
  const check = dependencies('unavailable');
  assert.equal((await launch(config, { ...check, checkOnly: true })).status, 'checked');
  assert.equal(check.calls.starts, 0);
});
test('API-only, port conflict, database failure and security mismatch stop safely', async () => {
  for (const [options, pattern] of [
    [dependencies('api-only'), /development\/API-only/],
    [{ ...dependencies('other'), occupied: async () => true }, /occupied/],
    [{ ...dependencies(), database: async () => { throw new Error('PostgreSQL unavailable'); } }, /PostgreSQL/],
  ]) {
    await assert.rejects(launch(config, options), pattern);
    assert.equal(options.calls.starts, 0);
  }
  await assert.rejects(launch({ ...config, secureCookies: true }, dependencies()), /HTTPS/);
  await assert.rejects(launch({ ...config, appOrigins: [] }, dependencies()), /APP_ORIGINS/);
});
test('new server waits for readiness; failed startup is not reported as success', async () => {
  const options = dependencies('unavailable');
  let checks = 0;
  options.inspect = async () => ++checks > 1 ? 'ready' : 'unavailable';
  assert.equal((await launch(config, options)).status, 'started');
  assert.equal(options.calls.starts, 1);
  await assert.rejects(launch(config, dependencies('unavailable')), /did not become ready/);
});
test('real HTTP probe distinguishes app, API-only and unrelated service', async () => {
  let mode = 'ready';
  const server = http.createServer((req, res) => {
    if (req.url === '/api/health' && mode !== 'other') res.end(JSON.stringify({ success: true, data: { stage: 'local-persistent' } }));
    else if (mode === 'ready') res.end('<title>CvSU Imus</title><div id="root"></div>');
    else { res.statusCode = 404; res.end('Not found'); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  try {
    assert.equal(await portOccupied(port), true);
    assert.equal(await probe(`http://127.0.0.1:${port}`), 'ready');
    mode = 'api-only'; assert.equal(await probe(`http://127.0.0.1:${port}`), 'api-only');
    mode = 'other'; assert.equal(await probe(`http://127.0.0.1:${port}`), 'unavailable');
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});
