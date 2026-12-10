const express = require('express');
const rateLimit = require('express-rate-limit');
const { randomUUID } = require('node:crypto');
const { ApiError } = require('../../shared/middleware/error-handler');
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

function directoryInput(body, editing = false) {
  const keys = editing ? ['fullName', 'active', 'version'] : ['fullName'];
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => !keys.includes(key))) throw new ApiError(422, 'INVALID_GUARD', 'Check the guard details.');
  const name = typeof body.fullName === 'string' ? body.fullName.trim().replace(/\s+/g, ' ') : '';
  if (name.length < 2 || name.length > 120 || /[\x00-\x1f\x7f]/.test(body.fullName || '')) {
    const error = new ApiError(422, 'INVALID_GUARD', 'Enter a guard name of 2-120 characters.');
    error.fields = { fullName: error.message }; throw error;
  }
  if (editing && (typeof body.active !== 'boolean' || !Number.isSafeInteger(body.version) || body.version < 1)) throw new ApiError(422, 'INVALID_GUARD', 'Refresh the directory and try again.');
  return { fullName: name, active: body.active, version: body.version };
}

function guardDirectoryRoutes(db, auth) {
  const router = express.Router();
  router.use(auth.requireAuth, auth.allow('ADMIN', 'GUARD'));
  router.use(async (req, res, next) => {
    if (!(await db.query("SELECT to_regclass('guard_directory') AS ready")).rows[0].ready) throw new ApiError(503, 'GUARD_DIRECTORY_SETUP', 'Guard directory setup is required. Ask the administrator to complete the database update.');
    next();
  });
  const changes = rateLimit({ windowMs: 15 * 60 * 1000, limit: 60, keyGenerator: req => req.auth.user.id, standardHeaders: 'draft-8', legacyHeaders: false,
    message: { success: false, message: 'Too many directory changes. Wait before trying again.' } });
  router.get('/', async (req, res) => {
    const rows = (await db.query('SELECT id,full_name AS "fullName",active,version FROM guard_directory' + (req.auth.user.role === 'ADMIN' ? '' : ' WHERE active') + ' ORDER BY lower(full_name),id')).rows;
    res.json({ success: true, data: rows });
  });
  async function save(req, res) {
    const editing = !!req.params.id;
    if (editing && !uuid.test(req.params.id)) throw new ApiError(422, 'INVALID_GUARD', 'Invalid guard identifier.');
    const input = directoryInput(req.body, editing);
    try {
      const row = await db.transaction(async client => {
        const result = editing
          ? await client.query('UPDATE guard_directory SET full_name=$2,active=$3,version=version+1,updated_at=now() WHERE id=$1 AND version=$4 RETURNING id,full_name AS "fullName",active,version', [req.params.id, input.fullName, input.active, input.version])
          : await client.query('INSERT INTO guard_directory(id,full_name) VALUES($1,$2) RETURNING id,full_name AS "fullName",active,version', [randomUUID(), input.fullName]);
        if (!result.rows[0]) throw new ApiError(409, 'GUARD_CHANGED', 'This guard was changed elsewhere. Refresh the directory before editing again.');
        await client.query('INSERT INTO audit_logs(id,actor_id,action,target_id) VALUES($1,$2,$3,$4)', [randomUUID(), req.auth.user.id, editing ? 'GUARD_DIRECTORY_UPDATED' : 'GUARD_DIRECTORY_CREATED', result.rows[0].id]);
        return result.rows[0];
      });
      res.status(editing ? 200 : 201).json({ success: true, data: row });
    } catch (error) {
      if (error.code === '23505') throw new ApiError(409, 'GUARD_EXISTS', 'This name already exists. Edit or reactivate the existing guard.');
      throw error;
    }
  }
  router.post('/', auth.allow('ADMIN'), changes, save);
  router.patch('/:id', auth.allow('ADMIN'), changes, save);
  return router;
}
module.exports = { guardDirectoryRoutes, directoryInput };
