const express = require('express');
const { ApiError } = require('../../shared/middleware/error-handler');
const { validateStudent } = require('./students.validation');
const { createStudentService } = require('./students.service');
const { createStudentPhotoService } = require('./student-photo.service');

function studentsRoutes(db, auth) {
  const router = express.Router();
  const service = createStudentService(db);
  const photos = createStudentPhotoService(db);
  const archives = require('./student-archives').createStudentArchives(db);
  router.use(auth.requireAuth);
  router.param('id', (req, res, next, id) => {
    if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id)) throw new ApiError(422, 'INVALID_ID', 'Invalid student ID.');
    next();
  });
  router.get('/:id/photo', async (req, res) => res.type('image/jpeg').send(await photos.read(req.params.id, req.query.size === 'thumbnail')));
  router.put('/:id/photo', auth.allow('ADMIN','REGISTRAR'), express.raw({ type: ['image/jpeg','image/png','image/webp'], limit: '2mb', inflate: false }), async (req, res) => {
    res.json({ success: true, message: 'Student photo saved.', data: await photos.save(req.params.id, req.body, req.auth.user.id) });
  });
  const privateAccess = req => ['ADMIN', 'REGISTRAR'].includes(req.auth.user.role);
  router.get('/catalog', (req,res)=>res.json({success:true,data:require('./academic-catalog')}));
  router.get('/archive-options',auth.allow('ADMIN'),async(req,res)=>res.json({success:true,data:await archives.options()}));
  router.get('/:id/archive-history',auth.allow('ADMIN'),async(req,res)=>res.json({success:true,data:await archives.history(req.params.id)}));
  router.post('/:id/archives',auth.allow('ADMIN'),async(req,res)=>res.json({success:true,data:await archives.change(req.params.id,req.body,req.auth.user.id)}));
  router.post('/:id/archives/:archiveId/restore',auth.allow('ADMIN'),async(req,res)=>res.json({success:true,data:await archives.change(req.params.id,req.body,req.auth.user.id,req.params.archiveId)}));
  router.get('/directory', async(req,res)=>{
    if((req.query.archiveState!==undefined||req.query.archiveSemesterId!==undefined)&&req.auth.user.role!=='ADMIN')throw new ApiError(403,'FORBIDDEN','Only Administrators can view student archives.');
    res.json({success:true,data:await service.directory(req.query,privateAccess(req))});
  });
  router.get('/', async (req,res) => res.json({ success:true, message:'Students retrieved.', data:await service.list(privateAccess(req)) }));
  router.get('/:id', async (req,res) => res.json({ success:true, message:'Student retrieved.', data:await service.read(req.params.id, privateAccess(req)) }));
  async function save(req,res) {
    const input = validateStudent(req.body);
    if (req.params.id && !/^[a-f0-9-]{36}$/.test(req.params.id)) throw new ApiError(422,'INVALID_ID','Invalid student ID.');
    const data = await service.save(input,req.auth.user.id,req.params.id);
    res.status(req.params.id ? 200 : 201).json({ success:true, message:'Student saved.', data });
  }
  router.post('/',auth.allow('ADMIN','REGISTRAR'),save);
  router.put('/:id',auth.allow('ADMIN','REGISTRAR'),save);
  return router;
}
module.exports = { studentsRoutes };
