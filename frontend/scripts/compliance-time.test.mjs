import {test} from 'node:test';
import assert from 'node:assert/strict';
import {complianceTime} from '../src/features/guard/complianceTime.js';
test('compliance remaining uses effective timestamps, not rounded calendar days',()=>{
  const now='2026-11-11T08:00:00+08:00';
  assert.equal(complianceTime('2026-11-18T08:00:00+08:00',now),'7 days remaining');
  assert.equal(complianceTime('2026-11-12T10:00:00+08:00',now),'1 day 2 hr remaining');
  assert.equal(complianceTime('2026-11-11T08:30:00+08:00',now),'30 min remaining');
  assert.equal(complianceTime('2026-11-10T08:00:00+08:00',now),'Overdue by 1 day');
  assert.equal(complianceTime(now,now),'Due now');
  assert.equal(complianceTime(null,now),'Deadline unavailable');
  assert.equal(complianceTime(now,undefined),'Deadline unavailable');
});
