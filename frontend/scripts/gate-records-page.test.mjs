import {test} from 'node:test';
import assert from 'node:assert/strict';
import {gateRecordsPage} from '../src/features/violations/gateRecordsPage.js';
test('gate modal displays ten rows and crosses server-page boundaries without losing records',()=>{
  const all=Array.from({length:63},(_,id)=>({id}));
  const seen=[];
  for(let page=1;page<=7;page++){
    const serverPage=Math.floor((page-1)/5)+1;
    const data={events:all.slice((serverPage-1)*50,serverPage*50),pagination:{total:63}};
    const view=gateRecordsPage(data,page);
    assert.equal(view.pages,7);
    assert.equal(view.events.length,page===7?3:10);
    seen.push(...view.events.map(event=>event.id));
  }
  assert.deepEqual(seen,all.map(event=>event.id));
  assert.deepEqual(gateRecordsPage({events:[],pagination:{total:0}},1),{events:[],pages:1});
});
