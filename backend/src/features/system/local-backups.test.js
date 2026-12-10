const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {createLocalBackups}=require('./local-backups');

test('backup verifies before success, preserves last success on failure, rotates only owned archives',async()=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'school-backup-test-'));
  let fail=false;
  const executeCommand=async(executable,args)=>{
    if(args.includes('--list')){if(fail)throw Object.assign(new Error('secret database URI'),{code:1});return;}
    await fs.writeFile(args[args.indexOf('--file')+1],Buffer.alloc(500,1));
  };
  try{
    const service=createLocalBackups({directory,databaseUrl:'postgresql://test:secret@localhost/test',executeCommand,retention:2});
    const first=await service.run();assert.equal(first.bytes,500);assert.equal(first.sha256.length,64);
    assert.equal((await service.status()).threeTwoOneComplete,false);
    assert.deepEqual(await service.run({scheduled:true}),{skipped:true});
    fail=true;await assert.rejects(service.run(),/could not complete/);
    let status=await service.status();assert.equal(status.lastSuccessful.filename,first.filename);assert.equal(status.lastAttempt.state,'failed');assert.equal(status.running,false);
    fail=false;
    await fs.writeFile(path.join(directory,'do-not-delete.dump'),'unrelated');
    await service.run();await service.run();
    status=await service.status();assert.equal(status.history.length,2);
    await assert.rejects(fs.access(path.join(directory,first.filename)));
    assert.equal(await fs.readFile(path.join(directory,'do-not-delete.dump'),'utf8'),'unrelated');
    await fs.writeFile(path.join(directory,'running.json'),JSON.stringify({pid:process.pid}));
    await assert.rejects(service.run(),/already|running|lock/);
  }finally{assert.equal(path.dirname(path.resolve(directory)),path.resolve(os.tmpdir()));await fs.rm(directory,{recursive:true,force:true});}
});
