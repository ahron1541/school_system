const {test}=require('node:test');
const assert=require('node:assert/strict');
const {filters,reference}=require('./activity-log');
test('audit filters validate bounded pages, actions and real dates',()=>{
  assert.deepEqual(filters({}),{page:1,pageSize:20,action:'',from:'',to:''});
  for(const query of [{page:'0'},{pageSize:'101'},{page:'1.2'},{action:"LOGIN'; DROP TABLE users;"},{action:['LOGIN']},{from:'2026-02-30'},{from:'2026-11-05',to:'2026-11-04'},{'action[x]':'LOGIN'}]){
    assert.throws(()=>filters(query),error=>error.status===422);
  }
  assert.equal(filters({pageSize:'50',action:'LOGIN',from:'2024-02-29'}).pageSize,50);
});
test('only a safe record reference leaves the audit service',()=>{
  const id='00000000-0000-4000-8000-000000000001';
  assert.equal(reference({target_id:id}),id);
  assert.equal(reference({action:'GATE_ENTRY_DENIED',target_id:JSON.stringify({scanId:id,restrictions:['private']})}),id);
  for(const target_id of ['secret text','{broken',JSON.stringify({password:'secret'}),'null']){
    assert.equal(reference({action:'GATE_ENTRY_DENIED',target_id}),null);
  }
});
