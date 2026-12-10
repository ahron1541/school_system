const {test}=require('node:test');
const assert=require('node:assert/strict');
const {publicFeedback}=require('./public-feedback');
test('public feedback comes from confirmed decisions and hides private reasons',()=>{
  const scan={direction:'IN',result:'ENTRY_RECORDED',status:'ok',notices:[]};
  assert.equal(publicFeedback(scan).indicator,'green');
  assert.equal(publicFeedback({...scan,result:'ENTRY_RECORDED_WITH_NOTICE',status:'alert',notices:['ID_NOT_VALIDATED']}).indicator,'yellow');
  assert.equal(publicFeedback({...scan,result:'ENTRY_RECORDED_WITH_NOTICE',status:'alert',notices:['ID_NOT_VALIDATED','REPORT_TO_OFFICE']}).indicator,'orange');
  assert.equal(publicFeedback({...scan,direction:null,result:'ID_NOT_REGISTERED',status:'unknown'}).indicator,'red');
  assert.equal(publicFeedback({...scan,direction:null,result:'ENTRY_REJECTED_INACTIVE',status:'blocked'}).result,'NOT ENROLLED');
  assert.match(publicFeedback({...scan,direction:null,result:'ENTRY_REJECTED_INACTIVE',status:'blocked'}).message,/current semester/);
  for(const result of ['SEMESTER_NOT_CONFIGURED','SESSION_CLOSED','DELAYED_SCAN_REVIEW','LEGACY_SCAN_REVIEW','FUTURE_UNKNOWN'])assert.notEqual(publicFeedback({...scan,result,direction:null,status:'blocked',message:'Private reason'}).result,'ACCESS GRANTED');
  assert.deepEqual(Object.keys(publicFeedback(scan)).sort(),['indicator','message','result']);
});
