import test from 'node:test';
import assert from 'node:assert/strict';
import {workspaceLabel} from '../src/shared/lib/workspaceLabels.js';
test('role-specific labels do not conflate audit and gate history',()=>{
  assert.equal(workspaceLabel('students','ADMIN'),'Student List');
  for(const role of ['GUARD','DISCIPLINE'])assert.equal(workspaceLabel('students',role),'Student Records');
  assert.equal(workspaceLabel('violations','DISCIPLINE'),'Incident Reports');
  for(const role of ['GUARD','ADMIN'])assert.equal(workspaceLabel('violations',role),'Violation reports');
  assert.equal(workspaceLabel('activity','ADMIN'),'Gate Activity Logs');
  assert.equal(workspaceLabel('logs','ADMIN'),'System Activity Log');
  assert.equal(workspaceLabel('guard','GUARD','Guard post'),'Guard post');
});
