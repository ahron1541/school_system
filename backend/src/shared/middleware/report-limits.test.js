const test=require('node:test'),assert=require('node:assert/strict'),express=require('express');
const {reportLimits}=require('./report-limits');
test('report requests are per account, bounded and return Retry-After',async()=>{
  const app=express();
  app.get('/report',(req,res,next)=>{req.auth={user:{id:req.get('x-test-user')||'one'}};next();},...reportLimits({limit:2}),(_req,res)=>res.json({ok:true}));
  const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
  const url='http://127.0.0.1:'+server.address().port+'/report';
  try{
    assert.equal((await fetch(url)).status,200);assert.equal((await fetch(url)).status,200);
    const blocked=await fetch(url);assert.equal(blocked.status,429);assert.ok(blocked.headers.get('retry-after'));
    assert.equal((await fetch(url,{headers:{'x-test-user':'two'}})).status,200);
  }finally{await new Promise(resolve=>server.close(resolve));}
});
