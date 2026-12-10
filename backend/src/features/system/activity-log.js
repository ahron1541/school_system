const { ApiError } = require('../../shared/middleware/error-handler');
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
function filters(query) {
  const fail = () => { throw new ApiError(422, 'INVALID_LOG_FILTER', 'Check the activity-log filters.'); };
  if (Object.keys(query).some(key => !['page','pageSize','action','from','to'].includes(key))) fail();
  const integer = (value, fallback, max) => {
    if (value === undefined) return fallback;
    if (typeof value !== 'string' || !/^\d+$/.test(value) || Number(value) < 1 || Number(value) > max) fail();
    return Number(value);
  };
  const page = integer(query.page, 1, 1000000), pageSize = integer(query.pageSize, 20, 100);
  const action = query.action ?? '';
  if (typeof action !== 'string' || (action && !/^[A-Z][A-Z0-9_]{0,79}$/.test(action))) fail();
  const date = value => {
    if (value === undefined || value === '') return '';
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000') || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0,10) !== value) fail();
    return value;
  };
  const from = date(query.from), to = date(query.to);
  if (from && to && from > to) fail();
  return { page, pageSize, action, from, to };
}
function reference(row) {
  // Do not expose raw audit payloads or private restriction details.
  if (uuid.test(row.target_id || '')) return row.target_id;
  if (row.action === 'GATE_ENTRY_DENIED') {
    try { const data = JSON.parse(row.target_id); return uuid.test(data.scanId || '') ? data.scanId : null; } catch { return null; }
  }
  return null;
}
async function activityLog(db, query) {
  const f = filters(query), values = [], where = [];
  const bind = value => { values.push(value); return '$' + values.length; };
  if (f.action) where.push('a.action=' + bind(f.action));
  if (f.from) where.push("a.created_at >= (" + bind(f.from) + "::date::timestamp AT TIME ZONE 'Asia/Manila')");
  if (f.to) where.push("a.created_at < ((" + bind(f.to) + "::date + 1)::timestamp AT TIME ZONE 'Asia/Manila')");
  const clause = where.length ? ' WHERE ' + where.join(' AND ') : '';
  return db.transaction(async client => {
    await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
    const total = Number((await client.query('SELECT count(*) AS total FROM audit_logs a' + clause, values)).rows[0].total);
    const totalPages = Math.max(1, Math.ceil(total / f.pageSize)), page = Math.min(f.page, totalPages);
    const rows = (await client.query('SELECT a.id,a.action,a.target_id,a.created_at,u.full_name,u.username,u.role FROM audit_logs a LEFT JOIN users u ON u.id=a.actor_id' + clause + ' ORDER BY a.created_at DESC,a.id DESC LIMIT $'+(values.length+1)+' OFFSET $'+(values.length+2),
      [...values, f.pageSize, (page-1)*f.pageSize])).rows;
    const actions = (await client.query('SELECT DISTINCT action FROM audit_logs ORDER BY action')).rows.map(row => row.action);
    return { records: rows.map(row => ({ id: row.id, action: row.action, createdAt: row.created_at,
      actor: row.full_name || (row.action === 'LOGIN_FAILED' ? 'Unidentified sign-in attempt' : 'System'),
      username: row.username || null, role: row.role || null, reference: reference(row) })),
      actions, pagination: { page, pageSize: f.pageSize, total, totalPages } };
  });
}
module.exports = { activityLog, filters, reference };
