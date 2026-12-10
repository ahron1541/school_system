const express = require('express');
const { ApiError } = require('../../shared/middleware/error-handler');
const { createEntryService } = require('./entry.service');

function entryRoutes(db, config, devices, auth, gate) {
  const router = express.Router();
  const service = createEntryService(db, config, devices);
  const history=require('./history.service').createHistoryService(db);
  const scans=require('./scan-history.service').createScanHistoryService(db);
  const exportLimits=require('../../shared/middleware/report-limits').reportLimits();
  router.post('/scan', async (req, res) => {
    if(!gate) throw new ApiError(503,'GATE_UNAVAILABLE','The signed entry-only Gate service is unavailable.');
    const data = await gate.scan(require('../gate/device-security').validateGateScan(req.body));
    res.status(data.duplicate ? 200 : 201).json({ success: true, message: data.message, data });
  });
  router.get('/', auth.requireAuth, auth.allow('ADMIN','GUARD'), async (req, res) => res.json({ success: true, message: 'Gate activity retrieved.', data: await service.list(req.query.date || '') }));
  router.get('/history',auth.requireAuth,auth.allow('ADMIN','GUARD'),async(req,res)=>res.json({success:true,data:await history.page(req.query)}));
  router.get('/scan-history',auth.requireAuth,auth.allow('ADMIN','GUARD'),async(req,res)=>res.json({success:true,data:await scans.page(req.query)}));
  router.get('/scan-export',auth.requireAuth,auth.allow('ADMIN','GUARD'),...exportLimits,async(req,res,next)=>{
    try{
      require('./scan-history.service').filters(req.query);
      res.set({'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="gate-scans.csv"','Cache-Control':'no-store'});
      await scans.exportCsv(req.query,async chunk=>{
        if(res.destroyed)throw new Error('Export disconnected');
        if(!res.write(chunk))await new Promise((resolve,reject)=>{const cleanup=()=>{res.off('drain',drain);res.off('close',close);};const drain=()=>{cleanup();resolve();},close=()=>{cleanup();reject(new Error('Export disconnected'));};res.once('drain',drain);res.once('close',close);});
      });res.end();
    }catch(error){if(res.headersSent)res.destroy();else{res.removeHeader('Content-Disposition');res.removeHeader('Content-Type');next(error);}}
  });
  router.get('/summary',auth.requireAuth,auth.allow('ADMIN','GUARD'),async(req,res)=>res.json({success:true,data:await history.summary(req.query)}));
  router.get('/export',auth.requireAuth,auth.allow('ADMIN','GUARD'),...exportLimits,async(req,res,next)=>{
    try {
      require('./history.service').filters(req.query);
      res.set({'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="entry-records.csv"','Cache-Control':'no-store'});
      await history.exportCsv(req.query,async chunk=>{
        if(res.destroyed)throw new Error('Export disconnected');
        if(!res.write(chunk))await new Promise((resolve,reject)=>{
          const cleanup=()=>{res.off('drain',drain);res.off('close',close);};
          const drain=()=>{cleanup();resolve();},close=()=>{cleanup();reject(new Error('Export disconnected'));};
          res.once('drain',drain);res.once('close',close);
        });
      });res.end();
    }catch(error){if(res.headersSent)res.destroy();else{res.removeHeader('Content-Disposition');res.removeHeader('Content-Type');next(error);}}
  });
  return router;
}
module.exports = { entryRoutes };
