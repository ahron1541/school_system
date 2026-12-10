import {test} from 'node:test';
import assert from 'node:assert/strict';
import {api,setCsrfToken} from '../src/shared/lib/api.js';

test('network failures, timeouts and cancellation remain distinct', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => { throw new TypeError('fetch failed'); };
    await assert.rejects(api('/students'), error => error.code === 'NETWORK_UNAVAILABLE');
    globalThis.fetch = async () => { throw new DOMException('timeout', 'TimeoutError'); };
    await assert.rejects(api('/students'), error => error.code === 'REQUEST_TIMEOUT' && /whether it was saved/.test(error.message));
    const controller = new AbortController(); controller.abort();
    globalThis.fetch = async () => { throw controller.signal.reason; };
    await assert.rejects(api('/students', { signal: controller.signal }), error => error.name === 'AbortError');
    globalThis.fetch = async () => ({ status: 503, ok: false, headers: new Headers({ 'X-Request-ID': 'test-reference' }), json: async () => ({ message: 'Database unavailable', error: { code: 'DATABASE_UNAVAILABLE' } }) });
    await assert.rejects(api('/students'), error => error.code === 'DATABASE_UNAVAILABLE' && /test-reference/.test(error.message));
  } finally { globalThis.fetch = original; }
});

test('late unauthorized responses cannot expire a newer session',async()=>{
  const originalFetch=globalThis.fetch,originalWindow=globalThis.window;
  let resolve,expired=0;
  globalThis.window={dispatchEvent:()=>expired++};
  globalThis.fetch=()=>new Promise(r=>resolve=r);
  try {
    setCsrfToken('old');
    const pending=api('/students');
    setCsrfToken('new');
    resolve({ok:false,status:401,json:async()=>({success:false,message:'Expired'})});
    await assert.rejects(pending,/Expired/);assert.equal(expired,0);
    const current=api('/students');
    resolve({ok:false,status:401,json:async()=>({success:false,message:'Expired'})});
    await assert.rejects(current,/Expired/);assert.equal(expired,1);
  } finally {globalThis.fetch=originalFetch;globalThis.window=originalWindow;setCsrfToken('');}
});
