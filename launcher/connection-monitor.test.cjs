const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { heartbeatState, probe, safeError } = require('./connection-monitor.cjs');

test('heartbeat thresholds, unknown and degraded are distinct', () => {
  assert.equal(heartbeatState(null).state, 'never_seen');
  assert.equal(heartbeatState({last_seen_at: new Date(0), state:'ONLINE'}, 15000).state, 'online');
  assert.equal(heartbeatState({last_seen_at: new Date(0), state:'ONLINE'}, 15001).state, 'overdue');
  assert.equal(heartbeatState({last_seen_at: new Date(0), state:'DEGRADED'}, 5000).state, 'degraded');
  assert.equal(safeError(new Error('password=secret')), 'Error');
});
test('probe distinguishes healthy, incorrect service and timeout', async () => {
  let mode = 'healthy';
  const server = http.createServer((req,res) => {
    if (mode === 'slow') return;
    res.setHeader('Content-Type','application/json');
    res.end(JSON.stringify(mode === 'healthy' ? {success:true,data:{stage:'local-persistent'}} : {success:false}));
  });
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  try {
    const url = `http://127.0.0.1:${server.address().port}`;
    assert.equal((await probe(url)).state,'online');
    mode='wrong'; assert.equal((await probe(url)).state,'unexpected_response');
    mode='slow'; assert.equal((await probe(url,50)).code,'TimeoutError');
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});
