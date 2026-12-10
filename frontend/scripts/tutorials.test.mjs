import {test} from 'node:test';
import assert from 'node:assert/strict';
import {allowedTutorials,tutorials} from '../src/shared/tutorials/definitions.js';
test('tutorial permissions follow existing roles and definitions are complete',()=>{
  assert.deepEqual(allowedTutorials('UNKNOWN'),[]);
  assert.deepEqual(allowedTutorials('REGISTRAR').map(t=>t.id),['students','registration','rfid']);
  assert.ok(!allowedTutorials('GUARD').some(t=>['validation','semester','overview','reports','registration','cases'].includes(t.id)));
  assert.ok(!allowedTutorials('DISCIPLINE').some(t=>['validation','semester','overview','registration','rfid'].includes(t.id)));
  assert.equal(new Set(tutorials.map(t=>t.id)).size,tutorials.length);
  for(const t of tutorials){assert.ok(t.roles.length&&t.steps.length);for(const s of t.steps){assert.equal(typeof s.target,'string');assert.ok(s.title&&s.text);if(s.interaction)assert.ok(s.ready);}}
});
