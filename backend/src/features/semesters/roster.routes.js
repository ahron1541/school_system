const express = require('express');
const rateLimit = require('express-rate-limit');
const { ApiError } = require('../../shared/middleware/error-handler');
const { createRosterService, available, isId } = require('./roster.service');
function rosterRoutes(db,auth) {
  const router=express.Router(),service=createRosterService(db);
  router.use(auth.requireAuth,auth.allow('ADMIN'));
  router.use(rateLimit({windowMs:60000,limit:60,keyGenerator:req=>req.auth.user.id,standardHeaders:'draft-8',legacyHeaders:false,
    message:{success:false,message:'Too many semester requests. Wait a minute and retry.',error:{code:'MIS_RATE_LIMIT'}}}));
  // Authenticate before accepting large request bodies; compressed bodies are disallowed.
  router.use(express.json({limit:'2200kb',inflate:false}));
  router.get('/',async(req,res)=>res.json({success:true,data:await service.list()}));
  router.use(async(req,res,next)=>{
    if(!await available(db)) throw new ApiError(503,'MIS_SETUP_REQUIRED','Semester masterlist setup is awaiting an approved database migration. Existing workflows remain available.');
    next();
  });
  router.param('id',(req,res,next,id)=>{if(!isId(id))throw new ApiError(422,'INVALID_ID','Invalid semester.');next();});
  const send = (res,data) => res.json({success:true,data});
  const writes=rateLimit({windowMs:60000,limit:12,keyGenerator:req=>req.auth.user.id,standardHeaders:'draft-8',legacyHeaders:false,
    message:{success:false,message:'Too many import attempts. Wait a minute before retrying.',error:{code:'MIS_IMPORT_LIMIT'}}});
  router.post('/',writes,async(req,res)=>send(res,await service.create(req.body,req.auth.user.id)));
  router.get('/:id/roster',async(req,res)=>send(res,await service.roster(req.params.id,req.query)));
  router.post('/:id/preview',writes,async(req,res)=>send(res,await service.preview(req.params.id,req.body,req.auth.user.id)));
  router.post('/:id/confirm',writes,async(req,res)=>send(res,await service.confirm(req.params.id,req.body,req.auth.user.id)));
  router.get('/:id/activation-preview',async(req,res)=>send(res,await service.activationPreview(req.params.id)));
  router.post('/:id/activate',writes,async(req,res)=>send(res,await service.activate(req.params.id,req.body,req.auth.user.id)));
  return router;
}
module.exports={rosterRoutes};
