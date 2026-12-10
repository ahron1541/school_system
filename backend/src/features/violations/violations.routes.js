const express = require('express');
const { createViolationsService } = require('./violations.service');
const {createCaseWorkspace}=require('./case-workspace.service');
const {createDisciplinaryReports}=require('./disciplinary-reports');

function violationsRoutes(db, auth,config={}) {
  const router = express.Router();
  const workflow=require('./disciplinary-workflow').createDisciplinaryWorkflow(db,{enabled:config.disciplinaryWorkflowEnabled,extensionLimit:config.disciplinaryExtensionLimit,extensionBase:config.disciplinaryExtensionBase,enforcementEnabled:config.disciplinaryEnforcementEnabled});
  const service = createViolationsService(db,workflow);
  const workspace=createCaseWorkspace(db);
  const exportLimits=require('../../shared/middleware/report-limits').reportLimits();
  const guardRecord=record=>{const {judgment,severity,caseClassification,clearedBy,dismissalReason,...visible}=record;return visible;};
  const guardWorkflow=data=>!data.enabled?data:{enabled:true,version:data.version,status:data.status,contactState:data.contactState,originalDeadline:data.originalDeadline,effectiveDeadline:data.effectiveDeadline,visitedAt:data.visitedAt,extensionsEnabled:data.extensionsEnabled,extensionLimit:data.extensionLimit,extensionCount:data.extensionCount,canExtend:data.canExtend,events:data.events.filter(event=>event.action==='extension').map(event=>({id:event.id,action:event.action,reason:event.reason,at:event.at,author:event.author,after:{effectiveDeadline:event.after?.effectiveDeadline}}))};
  router.use(auth.requireAuth, auth.allow('ADMIN','GUARD','DISCIPLINE'));
  const catalog=require('./offense-catalog').createOffenseCatalog(db);
  router.get('/catalog',auth.allow('ADMIN','DISCIPLINE'),async(req,res)=>res.json({success:true,data:await catalog.list()}));
  router.post('/catalog',auth.allow('ADMIN','DISCIPLINE'),async(req,res)=>res.status(201).json({success:true,data:await catalog.save(null,req.body,req.auth.user.id)}));
  router.put('/catalog/:code',auth.allow('ADMIN','DISCIPLINE'),async(req,res)=>res.json({success:true,data:await catalog.save(req.params.code,req.body,req.auth.user.id)}));
  router.get('/action-notifications',auth.allow('ADMIN','DISCIPLINE'),async(req,res)=>res.json({success:true,data:await workflow.notifications(req.auth.user.id)}));
  router.post('/action-notifications/:id/read',auth.allow('DISCIPLINE'),async(req,res)=>{await workflow.readNotification(req.params.id,req.auth.user.id);res.json({success:true,data:null});});
  router.get('/:id/workflow',async(req,res)=>{const data=await workflow.get(req.params.id);res.json({success:true,data:req.auth.user.role==='GUARD'?guardWorkflow(data):data});});
  for(const action of ['office-contact','decision','complete','approve-referral','release-suspension'])router.post('/:id/'+action,auth.allow('DISCIPLINE'),async(req,res)=>res.json({success:true,data:await workflow.act(req.params.id,req.body,req.auth.user.id,action)}));
  router.post('/:id/extension',auth.allow('GUARD'),async(req,res)=>res.json({success:true,data:await workflow.act(req.params.id,req.body,req.auth.user.id,'extension')}));
  router.get('/reports/options',auth.allow('ADMIN','DISCIPLINE'),async(req,res)=>res.json({success:true,data:await createDisciplinaryReports(db).options()}));
  router.get('/reports',auth.allow('ADMIN','DISCIPLINE'),...exportLimits,async(req,res)=>res.json({success:true,data:await createDisciplinaryReports(db).report(req.query)}));
  router.get('/student/:id/comparison',auth.allow('ADMIN','DISCIPLINE'),...exportLimits,async(req,res)=>{
    const {first,second}=req.query;
    const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
    if(!uuid.test(req.params.id)||!uuid.test(first||'')||!uuid.test(second||'')||first===second)throw new (require('../../shared/middleware/error-handler').ApiError)(422,'INVALID_COMPARISON','Choose a student and two different semesters.');
    const reports=createDisciplinaryReports(db),data=[];
    const hasRoster=!!(await db.query("SELECT to_regclass('student_semester_records') AS present")).rows[0].present;
    for(const semester of [first,second]){
      const report=await reports.report({period:'all',semester,student:req.params.id});
      report.academic=hasRoster?(await db.query('SELECT course,major,year_level,section FROM student_semester_records WHERE semester_id=$1 AND student_id=$2',[semester,req.params.id])).rows[0]||null:null;
      data.push(report);
    }
    res.json({success:true,data});
  });
  router.get('/', async (req, res) => {const data=await service.list(req.query,req.auth.user.id);if(req.auth.user.role==='GUARD')data.records=data.records.map(guardRecord);res.json({ success: true, message: 'Violations retrieved.', data });});
  router.get('/summary',async(req,res)=>{
    if(Object.keys(req.query).length){
      if(req.auth.user.role!=='ADMIN')throw new (require('../../shared/middleware/error-handler').ApiError)(403,'FORBIDDEN','Administrator access required.');
      return res.json({success:true,data:{overview:await require('./overview-summary').overviewSummary(db,req.query)}});
    }
    res.json({success:true,data:await workspace.summary(req.auth.user.id)});
  });
  router.get('/student/:id',auth.allow('ADMIN','DISCIPLINE'),async(req,res)=>res.json({success:true,data:await workspace.studentCases(req.params.id,req.query)}));
  router.post('/:id/read',async(req,res)=>{await workspace.read(req.params.id,req.auth.user.id);res.json({success:true,data:null});});
  router.get('/:id/history',async(req,res)=>res.json({success:true,data:await workspace.history(req.params.id,req.query,req.auth.user.role==='GUARD')}));
  router.post('/:id/remarks',auth.allow('ADMIN','DISCIPLINE'),async(req,res)=>{const data=await workspace.remark(req.params.id,req.body,req.auth.user.id);res.status(data.duplicate?200:201).json({success:true,data});});
  router.get('/types',async(req,res)=>res.json({success:true,data:{types:await service.types(),today:new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())}}));
  router.get('/students',async(req,res)=>res.json({success:true,data:await service.students(req.query)}));
  router.get('/recent-students',async(req,res)=>res.json({success:true,data:await service.recentStudents()}));
  router.get('/:id',async(req,res)=>{const data=await service.detail(req.params.id);res.json({success:true,data:req.auth.user.role==='GUARD'?guardRecord(data):data});});
  router.get('/:id/gate-activity', auth.allow('ADMIN','DISCIPLINE'), async (req, res) => res.json({ success: true, message: 'Case gate records retrieved.', data: await service.gateActivity(req.params.id, req.query) }));
  router.post('/', auth.allow('ADMIN','GUARD','DISCIPLINE'), async (req, res) => {
    const data = await service.report(req.body, req.auth.user.id);
    res.status(data.duplicate ? 200 : 201).json({ success: true, message: 'Violation recorded.', data });
  });
  router.patch('/:id/clear', auth.allow('ADMIN','DISCIPLINE'), async (req, res) => {
    await service.clear(req.params.id, req.auth.user.id);
    res.json({ success: true, message: 'Violation cleared.', data: null });
  });
  return router;
}
module.exports = { violationsRoutes };
