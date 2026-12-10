import {test} from 'node:test';
import assert from 'node:assert/strict';
import {csvCell} from '../src/shared/lib/csv.js';
test('CSV protects formula cells and preserves legitimate text',()=>{
  for(const value of ['=1+1','+SUM(A1)','-2','@SUM(A1)','  =1','\t=1','\n=1'])assert.ok(csvCell(value).startsWith('"\''));
  assert.equal(csvCell('O\'Connor, "Student"'),'"O\'Connor, ""Student"""');
  assert.equal(csvCell(null),'""');assert.equal(csvCell(12),'"12"');
});
