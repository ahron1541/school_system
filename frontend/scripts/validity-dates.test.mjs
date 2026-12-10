import test from 'node:test';
import assert from 'node:assert/strict';
import {minimumValidityEnd} from '../src/features/violations/validityDates.js';

test('seven full calendar days after start',()=>{
  assert.equal(minimumValidityEnd('2026-11-06','2026-11-06'),'2026-11-13');
  assert.equal(minimumValidityEnd('2026-12-29','2026-11-06'),'2027-01-05');
  assert.equal(minimumValidityEnd('2028-02-25','2028-02-01'),'2028-03-03');
});
test('preserves current-day minimum for backdated starts',()=>{
  assert.equal(minimumValidityEnd('2026-10-01','2026-11-06'),'2026-11-06');
});
test('empty or invalid start uses current day without throwing',()=>{
  for(const start of ['',null,'invalid','2026-02-30'])assert.equal(minimumValidityEnd(start,'2026-11-06'),'2026-11-06');
});
