const express = require('express');
const { createSystemService } = require('./system.service');
const { activityLog } = require('./activity-log');
const rateLimit=require('express-rate-limit');
const {createLocalBackups}=require('./local-backups');

function systemRoutes(config, devices, auth, db) {
  const router = express.Router();
  const service = createSystemService(config, devices, undefined, db);
  const backups=createLocalBackups({databaseUrl:config.databaseUrl});
  let backupJob=null;
  router.use(auth.requireAuth, auth.allow('ADMIN'));
  router.use('/backups/download',require('./backup-downloads').backupDownloads(db,backups));
  router.get('/backups',async(req,res)=>res.json({success:true,data:await backups.status()}));
  router.post('/backups',rateLimit({windowMs:60*60*1000,limit:3,keyGenerator:req=>req.auth.user.id,standardHeaders:'draft-8',legacyHeaders:false,
    message:{success:false,message:'Backup request limit reached. Try again later; scheduled backups are unaffected.',error:{code:'BACKUP_RATE_LIMIT'}}}),async(req,res)=>{
    if(backupJob)return res.status(409).json({success:false,message:'A backup is already running. Refresh its status shortly.',error:{code:'BACKUP_BUSY'}});
    backupJob=true;
    let current;
    try{current=await backups.status();}catch(error){backupJob=null;throw error;}
    if(current.running||current.lockNeedsReview){backupJob=null;return res.status(409).json({success:false,message:current.lockNeedsReview?'An interrupted backup lock needs administrator review.':'A backup is already running. Refresh its status shortly.',error:{code:'BACKUP_BUSY'}});}
    const actorId=req.auth.user.id;
    backupJob=backups.run({actorId}).catch(()=>{}).finally(()=>{backupJob=null;});
    res.status(202).json({success:true,message:'Backup requested. Check its status for completion.',data:{accepted:true}});
  });
  router.get('/activity-log', async (req, res) => {
    res.json({ success: true, message: 'Recorded system activity.', data: await activityLog(db, req.query) });
  });
  router.get('/status', async (req, res) => {
    res.json({ success: true, message: 'System status checked.', data: await service.status() });
  });
  return router;
}

module.exports = { systemRoutes };
