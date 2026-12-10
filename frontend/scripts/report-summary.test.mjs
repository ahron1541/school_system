import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeReport} from '../src/features/violations/reportSummary.js';
import {judgmentLabel,caseStatus} from '../src/features/violations/caseLabels.js';

test('period cohort, distinct students, classification exclusions and legacy labels',()=>{
  const row={recordedInPeriod:true,studentNo:'202600003',course:'BSIT',description:'No ID',status:'ACTIVE',caseClassification:'VIOLATION',judgment:'COMMUNITY_SERVICE'};
  const summary=summarizeReport([
    row,{...row,status:'CLEARED'},
    {...row,caseClassification:'UNREVIEWED'},
    {...row,caseClassification:'NON_VIOLATION',judgment:'REPORTED'},
    {...row,status:'DISMISSED'},
    {...row,caseClassification:'LEGACY',studentNo:'202600004',judgment:null},
    {...row,recordedInPeriod:false,studentNo:'outside'}
  ]);
  const counts=Object.fromEntries(summary.metrics);
  assert.equal(counts['Reports recorded in period'],6);
  assert.equal(counts['Distinct students in these reports'],2);
  assert.equal(counts['Confirmed violations'],2);
  assert.equal(counts['Legacy counted records'],1);
  assert.equal(counts['Awaiting review'],1);
  assert.equal(counts['Pending qualifying cases'],2);
  assert.equal(counts['Completed / cleared qualifying cases'],1);
  assert.deepEqual(summary.programs,[{label:'BSIT',count:3,students:2}]);
  assert.deepEqual(summary.categories,[['No ID',3]]);
});
test('summaries use all returned records beyond the screen page',()=>{
  const rows=Array.from({length:1200},(_,i)=>({recordedInPeriod:true,studentNo:String(i%60),caseClassification:'VIOLATION',status:'ACTIVE',course:null,description:'Uniform'}));
  const result=summarizeReport(rows);
  assert.equal(result.programs[0].count,1200);
  assert.equal(result.programs[0].students,60);
  assert.equal(result.programs[0].label,'Not specified');
});
test('empty report has zero metrics and no invented rows',()=>{
  const result=summarizeReport([]);
  assert.ok(result.metrics.every(([,count])=>count===0));
  assert.deepEqual(result.categories,[]);
});

test('Contested is a display rename with the original non-violation outcome',()=>{
  assert.equal(judgmentLabel('REPORTED'),'Contested');
  assert.equal(judgmentLabel('CONTESTED'),'Contested');
  const row={recordedInPeriod:true,studentNo:'demo',status:'CLEARED',caseClassification:'NON_VIOLATION',judgment:'REPORTED',severity:'MAJOR'};
  assert.equal(caseStatus(row),'Cleared / non-violation');
  const result=summarizeReport([row]);
  const metrics=Object.fromEntries(result.metrics);
  assert.equal(metrics['Contested / non-violation'],1);
  assert.equal(metrics['Confirmed violations'],0);
  assert.deepEqual(result.categories,[]);
  assert.deepEqual(result.programs,[]);
});
