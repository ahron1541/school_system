import {test} from 'node:test';
import assert from 'node:assert/strict';
import {academicPeriod} from '../src/features/students/academicPeriod.js';
test('academic period uses explicit configured years only',()=>{
  assert.deepEqual(academicPeriod('Second Semester / A.Y. 2026-2027'),{semester:'Second Semester',schoolYear:'2026-2027'});
  assert.deepEqual(academicPeriod('First Semester (School Year 2025 - 2026)'),{semester:'First Semester',schoolYear:'2025-2026'});
  assert.deepEqual(academicPeriod('Summer'),{semester:'Summer',schoolYear:'Not specified'});
  assert.deepEqual(academicPeriod(null),{semester:'Not configured',schoolYear:'Not configured'});
  assert.equal(academicPeriod('2025-2026 / 2026-2027').schoolYear,'Not specified');
});
