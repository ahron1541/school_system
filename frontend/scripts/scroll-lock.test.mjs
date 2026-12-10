import {test} from 'node:test';
import assert from 'node:assert/strict';
import {lockPageScroll} from '../src/shared/lib/scrollLock.js';
test('overlapping dialogs restore scrolling regardless of cleanup order',()=>{
  globalThis.document={documentElement:{style:{overflow:''}}};
  const parent=lockPageScroll(),child=lockPageScroll();
  parent();assert.equal(document.documentElement.style.overflow,'hidden');
  child();assert.equal(document.documentElement.style.overflow,'');
  child();assert.equal(document.documentElement.style.overflow,'');
});
test('nested close retains lock and original style',()=>{
  globalThis.document={documentElement:{style:{overflow:'auto'}}};
  const parent=lockPageScroll(),child=lockPageScroll();
  child();assert.equal(document.documentElement.style.overflow,'hidden');
  parent();assert.equal(document.documentElement.style.overflow,'auto');
});
