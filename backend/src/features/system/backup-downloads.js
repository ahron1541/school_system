const express=require('express');
const rateLimit=require('express-rate-limit');
const bcrypt=require('bcryptjs');
const {randomUUID}=require('node:crypto');
const {ApiError}=require('../../shared/middleware/error-handler');
function backupDownloads(db,backups){
 const router=express.Router(),jobs=new Map();let requesting=false;
 const audit=(actor,action)=>db.query('INSERT INTO audit_logs(id,actor_id,action) VALUES($1,$2,$3)',[randomUUID(),actor,action]);
 router.post('/',rateLimit({windowMs:15*60*1000,limit:5,keyGenerator:req=>req.auth.user.id,standardHeaders:'draft-8',legacyHeaders:false}),async(req,res)=>{
  const password=req.body?.password,actor=req.auth.user.id;
  if(typeof password!=='string'||!password||Buffer.byteLength(password)>72)throw new ApiError(422,'INVALID_PASSWORD','Enter your current password.');
  const user=(await db.query("SELECT password_hash FROM users WHERE id=$1 AND active AND role='ADMIN' AND (locked_until IS NULL OR locked_until<=now())",[actor])).rows[0];
  if(!user||!await bcrypt.compare(password,user.password_hash)){
   await audit(actor,'BACKUP_PASSWORD_FAILED');throw new ApiError(403,'INVALID_PASSWORD','Password confirmation failed.');
  }
  if(requesting)throw new ApiError(409,'BACKUP_BUSY','A backup is already being prepared.');
  // A retry after a lost response returns the same in-progress job.
  const existing=[...jobs.entries()].find(([,j])=>j.actor===actor&&['running','ready'].includes(j.state));
  if(existing)return res.json({success:true,data:{id:existing[0]}});
  requesting=true;
  try{
   const state=await backups.status();
   if(state.running||state.lockNeedsReview)throw new ApiError(409,'BACKUP_BUSY','A backup is running or its lock requires review.');
   const id=randomUUID(),job={actor,state:'running',createdAt:Date.now()};jobs.set(id,job);
   try{await audit(actor,'BACKUP_DOWNLOAD_REQUESTED');}catch(error){jobs.delete(id);throw error;}
   const expire=()=>{job.timer=setTimeout(()=>{job.result?.cleanup().catch(()=>{});jobs.delete(id);},15*60*1000);job.timer.unref();};
   backups.run({actorId:actor,download:true,onProgress:stage=>{job.stage=stage;}}).then(result=>{job.result=result;job.state='ready';job.expiresAt=Date.now()+15*60*1000;expire();}).catch(error=>{job.state='failed';job.message=error.message;expire();});
   res.status(202).json({success:true,data:{id}});
  }finally{requesting=false;}
 });
 const owned=(req)=>{const j=jobs.get(req.params.id);if(!j||j.actor!==req.auth.user.id)throw new ApiError(404,'BACKUP_NOT_FOUND','Backup request not found or expired.');return j;};
 router.get('/:id',async(req,res)=>{const j=owned(req);res.set('Cache-Control','no-store').json({success:true,data:{state:j.state,stage:j.stage,createdAt:j.createdAt,message:j.message,expiresAt:j.expiresAt}});});
 router.get('/:id/file',async(req,res)=>{
  const j=owned(req);
  if(j.state!=='ready'||j.expiresAt<=Date.now())throw new ApiError(409,'BACKUP_NOT_READY','Backup is not ready or has expired.');
  j.state='downloading';clearTimeout(j.timer);res.set('Cache-Control','no-store');
  // Only this server-generated, owner-checked file may be served from the private .local folder.
  res.download(j.result.downloadPath,'cvsu-backup-'+new Date(j.createdAt).toISOString().slice(0,10)+'.tar.gz',{dotfiles:'allow'},async error=>{
   if(error){j.state='ready';j.message='Download interrupted. Retry downloading this backup before it expires.';}
   else {await j.result.cleanup().catch(()=>{});j.state='downloaded';j.message=undefined;j.result=null;}
   j.timer=setTimeout(()=>{j.result?.cleanup().catch(()=>{});jobs.delete(req.params.id);},Math.max(1,j.expiresAt-Date.now()));j.timer.unref();
   if(!error)await audit(req.auth.user.id,'BACKUP_DOWNLOAD_SENT').catch(()=>{});
   if(error&&!res.headersSent)res.status(500).json({success:false,message:'The archive could not be sent. Retry downloading; if it fails again, prepare a new backup.'});
  });
 });
 return router;
}
module.exports={backupDownloads};
