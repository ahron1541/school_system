const {nameFields}=require('../students/name-display');
const { studentView } = require('../students/students.validation');
const {gateHealth}=require('../gate/health');
const {publicFeedback}=require('./public-feedback');
const {available}=require('../violations/disciplinary-workflow');
const {applicableRestrictions}=require('../violations/entry-restrictions');
const {ApiError}=require('../../shared/middleware/error-handler');

function createGuardService(db, config, devices) {
  const scanOrder=config.gateEnabled?'se.sequence DESC':'se.received_at DESC,se.id DESC';
  async function latest(publicDisplay = false) {
    const { rows } = await db.query(`SELECT se.id AS scan_id,se.result,se.received_at,s.*,${nameFields},
      EXISTS(SELECT 1 FROM student_photos p WHERE p.student_id=s.id) AS has_photo,
      EXISTS(SELECT 1 FROM violations v WHERE v.student_id=s.id AND v.status='ACTIVE') AS has_violation,
      (SELECT p.data->>'givenName' FROM student_profiles p WHERE p.student_id=s.id) AS given_name
      FROM scan_events se LEFT JOIN students s ON s.id=se.student_id
      WHERE se.device_id=$1 ORDER BY ${scanOrder} LIMIT 1`, [config.deviceId]);
    const row = rows[0];
    const now = Date.now();
    let scan = null;
    if (row && now - new Date(row.received_at).getTime() < 12000) {
      const person = row.id ? studentView(row) : null;
      scan = {
        id: row.scan_id, status: row.result.status, message: row.result.message,
        direction: row.result.type || null, result:row.result.result,notices:row.result.notices||[],receivedAt: row.received_at,
        expiresAt: new Date(new Date(row.received_at).getTime() + 12000).toISOString(),
        person,
      };
      if (publicDisplay) {
        // Public monitor receives an allowlist, never the private scan decision or notices.
        scan = {
          id:scan.id, expiresAt:scan.expiresAt,receivedAt:scan.receivedAt,
          ...publicFeedback(scan),
          person:person?{name:row.given_name?.trim()||person.name.trim().split(/\s+/)[0],photo:person.photo,course:person.course,active:person.active}:null,
        };
      }else if(scan.result==='ENTRY_REJECTED_RESTRICTION'){
        const audit=(await db.query("SELECT target_id FROM audit_logs WHERE id=$1 AND action='GATE_ENTRY_DENIED'",[scan.id])).rows[0];
        scan.decisionRestrictions=audit?JSON.parse(audit.target_id).restrictions:[];
      }
    }
    const device = config.gateEnabled?await gateHealth(db,config.deviceId,now):devices.status();
    const semester=config.gateEnabled?(await db.query('SELECT name FROM semesters WHERE active')).rows[0]||null:null;
    const semesterConfigured=config.gateEnabled?!!semester:undefined;
    return { scan, semester,semesterConfigured,...(!publicDisplay?{enforcementEnabled:config.disciplinaryEnforcementEnabled===true}:{}),serverTime: new Date(now).toISOString(), device: { deviceId: device.deviceId, connection: device.connection, lastSeenAt: device.lastSeenAt } };
  }
  async function studentCases(studentId){
    if(!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(studentId))throw new ApiError(422,'INVALID_ID','Choose a student.');
    if(!config.disciplinaryWorkflowEnabled||!await available(db))return {enabled:false,cases:[],restrictions:[]};
    return db.transaction(async client=>{
      await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
      const now=(await client.query('SELECT now() AS at')).rows[0].at;
      const restrictions=await applicableRestrictions(client,studentId,now);
      const cases=(await client.query(`SELECT v.id,v.description,v.judgment,v.severity,v.contact_state AS "contactState",
        v.effective_deadline AS "effectiveDeadline",v.office_visited_at AS "visitedAt",v.referral_reviewed_at AS "reviewedAt",
        (SELECT count(*)::int FROM disciplinary_case_events e WHERE e.case_id=v.id AND e.action='extension') AS extensions
        FROM violations v WHERE student_id=$1 AND status='ACTIVE' AND classification<>'NON_VIOLATION'
        ORDER BY effective_deadline NULLS LAST,created_at,id LIMIT 101`,[studentId])).rows;
      const extensionLimit=config.disciplinaryExtensionLimit;
      return {enabled:true,enforcementEnabled:config.disciplinaryEnforcementEnabled===true,asOf:now,restrictions,
        more:cases.length>100,cases:cases.slice(0,100).map(row=>({...row,canExtend:config.disciplinaryExtensionBase==='later'&&Number.isInteger(extensionLimit)&&row.extensions<extensionLimit&&row.contactState==='REQUIRED'&&!row.visitedAt}))};
    });
  }
  async function dashboard() {
    const live = await latest();
    const { rows } = await db.query(`SELECT
      (SELECT count(*)::int FROM entry_logs WHERE direction='IN' AND scanned_at >= date_trunc('day',now() AT TIME ZONE 'Asia/Manila') AT TIME ZONE 'Asia/Manila') AS entries,
      (SELECT count(DISTINCT student_id)::int FROM entry_logs WHERE direction='IN' AND scanned_at >= date_trunc('day',now() AT TIME ZONE 'Asia/Manila') AT TIME ZONE 'Asia/Manila') AS "uniqueStudents",
      (SELECT count(*)::int FROM violations WHERE status='ACTIVE') AS alerts`);
    const recent = await db.query(`SELECT se.id,se.received_at AS "receivedAt",se.result->>'status' AS status,
      se.result->>'type' AS direction,se.result->>'message' AS message,se.result->>'result' AS result,s.id AS "studentId",s.full_name AS name,s.student_no AS "studentNo"
      FROM scan_events se LEFT JOIN students s ON s.id=se.student_id WHERE se.device_id=$1
      ORDER BY ${scanOrder} LIMIT 10`, [config.deviceId]);
    const extras=config.gateEnabled?{
      semester:(await db.query('SELECT id,name FROM semesters WHERE active')).rows[0]||null,
      exceptions:[],presenceTrackingRetired:true
    }:{};
    return { ...live, ...extras,totals: rows[0], recent: recent.rows, database: 'connected' };
  }
  return { latest, dashboard,studentCases };
}
module.exports = { createGuardService };
