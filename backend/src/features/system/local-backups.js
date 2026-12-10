const fs=require('node:fs/promises');
const {createReadStream}=require('node:fs');
const path=require('node:path');
const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const {createHash,randomUUID}=require('node:crypto');
const execute=promisify(execFile);
const defaultDirectory=path.resolve(__dirname,'../../../../.local/automated-backups');
const empty={lastSuccessful:null,lastAttempt:null,history:[]};
const filenamePattern=/^school-\d{4}-\d{2}-\d{2}T[\d-]+Z-[a-f0-9-]+\.dump$/;
const manilaDay=value=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));

function createLocalBackups({databaseUrl,directory=defaultDirectory,dumpPath=process.env.PG_DUMP_PATH||'C:\\Program Files\\PostgreSQL\\18\\bin\\pg_dump.exe',restorePath=process.env.PG_RESTORE_PATH||'C:\\Program Files\\PostgreSQL\\18\\bin\\pg_restore.exe',executeCommand=execute,retention=30}={}){
  directory=path.resolve(directory);
  const stateFile=path.join(directory,'status.json'),lockFile=path.join(directory,'running.json');
  async function read(file,fallback){try{return JSON.parse((await fs.readFile(file,'utf8')).replace(/^\uFEFF/,''));}catch(error){if(error.code==='ENOENT')return fallback;throw error;}}
  async function write(value){const temporary=stateFile+'.'+randomUUID()+'.tmp';await fs.writeFile(temporary,JSON.stringify(value,null,2),{mode:0o600});await fs.rename(temporary,stateFile);}
  function ownedFile(name){if(!filenamePattern.test(name))throw new Error('Invalid backup filename.');const file=path.resolve(directory,name);if(path.dirname(file)!==directory)throw new Error('Invalid backup destination.');return file;}
  async function status(){
    const state=await read(stateFile,empty),lock=await read(lockFile,null),schedule=await read(path.join(directory,'schedule.json'),null);
    let latest=state.lastSuccessful;
    if(latest){try{await fs.access(ownedFile(latest.filename));}catch{latest=null;}}
    const lockNeedsReview=!!lock&&(!Number.isFinite(Date.parse(lock.startedAt))||Date.now()-Date.parse(lock.startedAt)>30*60*1000);
    return {...state,lastSuccessful:latest,running:!!lock&&!lockNeedsReview,lockNeedsReview,schedule,retention,location:'Server local disk',externalCopyConfigured:false,offsiteCopyConfigured:false,threeTwoOneComplete:false,
      stale:!latest||Date.now()-Date.parse(latest.completedAt)>36*60*60*1000,
      recoveryTest:'Archive structure checked; a full isolated restore drill is still required.'};
  }
  async function run({scheduled=false,actorId=null,download=false,onProgress=()=>{}}={}){
    await fs.mkdir(directory,{recursive:true,mode:0o700});
    let lock;
    try{lock=await fs.open(lockFile,'wx',0o600);}
    catch(error){if(error.code==='EEXIST'){const busy=new Error('Another backup is running or a previous lock needs administrator review.');busy.code='BACKUP_BUSY';throw busy;}throw error;}
    await lock.writeFile(JSON.stringify({pid:process.pid,startedAt:new Date().toISOString()}));await lock.close();
    let partial,previous,downloadDirectory;
    try{
      previous=await read(stateFile,empty);
      if(scheduled&&previous.lastSuccessful&&manilaDay(previous.lastSuccessful.completedAt)===manilaDay(Date.now()))return {skipped:true};
      if(!databaseUrl)throw new Error('Database connection is not configured.');
      const startedAt=new Date().toISOString();
      onProgress('checking');
      await write({...previous,lastAttempt:{startedAt,state:'running',actorId}});
      const disk=await fs.statfs(directory);
      if(Number(disk.bavail)*Number(disk.bsize)<Math.max(512*1024*1024,(previous.lastSuccessful?.bytes||0)*2))throw new Error('Insufficient local disk space for a safe backup.');
      const url=new URL(databaseUrl);
      if(!['postgres:','postgresql:'].includes(url.protocol))throw new Error('Invalid database configuration.');
      const filename='school-'+startedAt.replace(/[:.]/g,'-')+'-'+randomUUID()+'.dump';
      const file=ownedFile(filename);partial=file+'.partial';
      const options={windowsHide:true,timeout:10*60*1000,maxBuffer:8*1024*1024,env:{...process.env,PGPASSWORD:decodeURIComponent(url.password),PGCONNECT_TIMEOUT:'10'}};
      onProgress('dumping');
      await executeCommand(dumpPath,['--format=custom','--schema=public','--no-owner','--no-privileges','--file',partial,'--host',url.hostname,'--port',url.port||'5432','--username',decodeURIComponent(url.username),'--dbname',decodeURIComponent(url.pathname.slice(1))],options);
      const info=await fs.stat(partial);if(info.size<100)throw new Error('Backup archive is empty.');
      onProgress('verifying');
      await executeCommand(restorePath,['--list',partial],options);
      const hash=createHash('sha256');for await(const chunk of createReadStream(partial))hash.update(chunk);
      await fs.rename(partial,file);partial=null;
      const record={filename,startedAt,completedAt:new Date().toISOString(),bytes:info.size,sha256:hash.digest('hex'),verification:'Archive listing checked',actorId};
      const history=[record,...previous.history].slice(0,retention);
      await write({lastSuccessful:record,lastAttempt:{startedAt,state:'success',completedAt:record.completedAt,actorId},history});
      // Only rotate archives created by this service after a new verified archive exists.
      for(const old of previous.history.slice(retention-1))await fs.unlink(ownedFile(old.filename)).catch(()=>{});
      if(download){
        downloadDirectory=await fs.mkdtemp(path.join(directory,'download-'));
        const sql=path.join(downloadDirectory,'database.sql');
        onProgress('sql');
        await executeCommand(restorePath,['--no-owner','--no-privileges','--file',sql,file],options);
        const sqlHash=createHash('sha256');for await(const chunk of createReadStream(sql))sqlHash.update(chunk);
        await fs.writeFile(path.join(downloadDirectory,'manifest.json'),JSON.stringify({createdAt:record.completedAt,format:'PostgreSQL SQL',schema:'public',photos:'Included in student_photos',sqlSha256:sqlHash.digest('hex'),verification:'SQL generated from verified custom archive; restore drill required',excludes:['Application source','Environment configuration','Machine credentials']},null,2),{mode:0o600});
        await fs.writeFile(path.join(downloadDirectory,'RECOVERY.txt'),[
          'CONFIDENTIAL SCHOOL DATABASE BACKUP',
          'Verify database.sql against manifest.json SHA-256.',
          'Create a NEW isolated PostgreSQL database. Confirm its name and that it contains no application tables.',
          'In that NEW database ONLY, run DROP SCHEMA public; without CASCADE. Stop if it is not empty.',
          'Restore using psql --set ON_ERROR_STOP=1 --dbname <new_empty_database> --file database.sql.',
          'Use PostgreSQL client tools at least as new as the dump tool and a server compatible with the source server.',
          'Never import into the live database for testing.',
          'Student photos and account password hashes are included. Protect this archive from unauthorized access.',
          'Application source, environment settings, database roles and machine credentials must be recovered separately.',
          'School IT must verify records and photos before any recovery cutover.'
        ].join('\n')+'\n',{mode:0o600});
        const archive=path.join(downloadDirectory,'school-backup.tar.gz');
        onProgress('packaging');
        await executeCommand(process.platform==='win32'?'tar.exe':'tar',['-czf',archive,'-C',downloadDirectory,'database.sql','manifest.json','RECOVERY.txt'],{windowsHide:true,timeout:10*60*1000,maxBuffer:1024*1024});
        return {...record,downloadPath:archive,cleanup:()=>fs.rm(downloadDirectory,{recursive:true,force:true})};
      }
      return record;
    }catch(error){
      if(downloadDirectory)await fs.rm(downloadDirectory,{recursive:true,force:true}).catch(()=>{});
      const message=error.code==='ENOENT'?'PostgreSQL backup tools could not be found. Configure PG_DUMP_PATH and PG_RESTORE_PATH.':error.code==='ENOSPC'?'Not enough disk space for a backup.':error.killed?'Backup timed out. Check the database and local storage.':Number.isInteger(error.code)?'PostgreSQL could not complete or verify the backup. Check server configuration.':error.message;
      if(previous)await write({...previous,lastAttempt:{state:'failed',completedAt:new Date().toISOString(),message,actorId}}).catch(()=>{});
      throw new Error(message);
    }finally{
      if(partial)await fs.unlink(partial).catch(()=>{});
      await fs.unlink(lockFile).catch(()=>{});
    }
  }
  return {status,run};
}
module.exports={createLocalBackups,defaultDirectory};
