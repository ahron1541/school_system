const {createLocalBackups}=require('../src/features/system/local-backups');
const backups=createLocalBackups({databaseUrl:process.env.DATABASE_URL});
backups.run({scheduled:process.argv.includes('--scheduled')}).then(record=>{
  console.log(record.skipped?'[BACKUP] A successful local backup already exists for today.':'[BACKUP] Verified local archive created: '+record.filename);
}).catch(error=>{console.error('[BACKUP] '+error.message);process.exitCode=1;});
