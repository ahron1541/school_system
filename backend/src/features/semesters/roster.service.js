const { randomUUID, createHash } = require('node:crypto');
const { ApiError } = require('../../shared/middleware/error-handler');
const { parseRoster, period, exact } = require('./roster-validation');
const fail = (status, code, message) => { throw new ApiError(status, code, message); };
const normalize = text => text.normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('en');
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
async function available(db) {
  return !!(await db.query("SELECT to_regclass('mis_semesters') AS present")).rows[0].present;
}
async function audit(db, actor, action, target) {
  await db.query('INSERT INTO audit_logs(id,actor_id,action,target_id) VALUES($1,$2,$3,$4)', [randomUUID(),actor,action,target]);
}
async function lock(db) {
  await db.query('SELECT pg_advisory_xact_lock(7914002)');
  // Serializes legacy student edits/registration with import and activation.
  await db.query('LOCK TABLE students IN SHARE ROW EXCLUSIVE MODE');
}
async function state(db, id) {
  const semester = (await db.query('SELECT s.*,m.term,m.academic_year,m.validation_deadline,m.state,m.revision,m.complete_roster FROM semesters s JOIN mis_semesters m ON m.semester_id=s.id WHERE s.id=$1',[id])).rows[0];
  if (!semester) fail(404,'SEMESTER_NOT_FOUND','Choose an MIS-managed semester.');
  const students = (await db.query('SELECT id,student_no,full_name,course,major,year_level,section,classification,active,updated_at FROM students ORDER BY id')).rows;
  const records = (await db.query('SELECT * FROM student_semester_records WHERE semester_id=$1 ORDER BY student_id',[id])).rows;
  const current = (await db.query('SELECT id,name FROM semesters WHERE active')).rows[0] || null;
  return { semester, students, records, current };
}
function editable(semester) {
  if (semester.state === 'ARCHIVED') fail(409,'ARCHIVED_SEMESTER','Archived masterlists are read-only.');
}
function review(rows, mode, snapshot) {
  const byNumber = new Map(snapshot.students.map(s=>[s.student_no,s]));
  const studentsById = new Map(snapshot.students.map(s=>[s.id,s]));
  const byId = new Map(snapshot.records.map(r=>[r.student_id,r]));
  const included = new Set(rows.map(r=>r.student_number));
  const changes = rows.map(row=>{
    const student = byNumber.get(row.student_number), old = student && byId.get(student.id);
    if (student && normalize(student.full_name) !== normalize(row.full_name)) {
      fail(409,'IDENTITY_CONFLICT','Student '+row.student_number+' has a different recorded name. Verify the identity and correct the source or existing profile before importing.');
    }
    // A blank major must not erase an existing one or carry it into a different program.
    const major = row.major || (old?.course === row.program ? old.major : student?.course === row.program ? student.major : '') || '';
    if (!row.major && student && student.course !== row.program && student.major) {
      fail(409,'ACADEMIC_CONFLICT','Student '+row.student_number+': program changed with a blank major. Verify the academic details before importing.');
    }
    const changed = !old || !old.enrolled || old.course !== row.program || old.major !== major || old.year_level !== row.year_level || old.section !== row.section || old.classification !== row.classification;
    return { ...row, major, studentId:student?.id || null, change: !student?'new':changed?'update':'unchanged' };
  });
  const removals = mode === 'complete' ? snapshot.records.filter(r=>r.enrolled && !included.has(studentsById.get(r.student_id)?.student_no)).map(r=>({
    studentId:r.student_id, student_number:studentsById.get(r.student_id).student_no, full_name:r.full_name, change:'remove',
  })) : [];
  return { changes, removals, summary:{
    rows:rows.length, newStudents:changes.filter(r=>r.change==='new').length,
    existingStudents:changes.filter(r=>r.change!=='new').length,
    updated:changes.filter(r=>r.change==='update').length, unchanged:changes.filter(r=>r.change==='unchanged').length,
    removals:removals.length,
  }};
}
async function syncCurrent(db, id) {
  await db.query('UPDATE students SET active=false,updated_at=now() WHERE active AND NOT EXISTS(SELECT 1 FROM student_semester_records r WHERE r.semester_id=$1 AND r.student_id=students.id AND r.enrolled)',[id]);
  await db.query('UPDATE students s SET active=true,course=r.course,major=r.major,year_level=r.year_level,section=r.section,classification=r.classification,updated_at=now() FROM student_semester_records r WHERE r.semester_id=$1 AND r.student_id=s.id AND r.enrolled',[id]);
}
function createRosterService(db) {
  async function list() {
    if (!await available(db)) return { enabled:false, semesters:[], warningsEnabled:false };
    const semesters = (await db.query("SELECT s.id,s.name,s.active,m.term,m.academic_year,m.validation_deadline::text,m.revision,m.complete_roster,COALESCE(m.state,CASE WHEN s.active THEN 'LEGACY_CURRENT' ELSE 'LEGACY' END) AS state,(SELECT count(*)::int FROM student_semester_records r WHERE r.semester_id=s.id AND r.enrolled) AS students FROM semesters s LEFT JOIN mis_semesters m ON m.semester_id=s.id ORDER BY s.created_at DESC,s.id")).rows;
    return { enabled:true, semesters, warningsEnabled:false };
  }
  async function create(body,actor) {
    const input = period(body);
    try { return await db.transaction(async client=>{
      await client.query('SELECT pg_advisory_xact_lock(7914002)');
      const id=randomUUID(), name=input.term+' / A.Y. '+input.academicYear;
      await client.query('INSERT INTO semesters(id,name,created_by) VALUES($1,$2,$3)',[id,name,actor]);
      await client.query('INSERT INTO mis_semesters(semester_id,term,academic_year,validation_deadline) VALUES($1,$2,$3,$4)',[id,input.term,input.academicYear,input.validationDeadline]);
      await audit(client,actor,'MIS_SEMESTER_CREATED',id);
      return {id,name};
    }); } catch(error) { if(error.code==='23505') fail(409,'SEMESTER_EXISTS','This academic period already exists. Existing periods are not automatically relabeled or merged.'); throw error; }
  }
  async function preview(id,body,actor) {
    exact(body,['csv','mode']);
    if (!['complete','update'].includes(body.mode)) fail(422,'INVALID_MODE','Choose a complete masterlist or add/update mode.');
    const rows=parseRoster(body.csv);
    return db.transaction(async client=>{
      await lock(client);
      const snapshot=await state(client,id);
      editable(snapshot.semester);
      if (!snapshot.semester.complete_roster && body.mode!=='complete') fail(409,'COMPLETE_ROSTER_REQUIRED','The first import must be a complete MIS masterlist.');
      const result=review(rows,body.mode,snapshot), token=randomUUID();
      await client.query('DELETE FROM mis_import_previews WHERE confirmed_at IS NULL AND (actor_id=$1 OR expires_at<now())',[actor]);
      await client.query('INSERT INTO mis_import_previews(id,semester_id,actor_id,mode,rows,fingerprint,summary) VALUES($1,$2,$3,$4,$5,$6,$7)',[token,id,actor,body.mode,JSON.stringify(rows),hash(snapshot),result.summary]);
      return {previewId:token,...result,expiresInMinutes:15};
    });
  }
  async function confirm(id,body,actor) {
    exact(body,['previewId','acknowledge']);
    if (!isId(body.previewId) || body.acknowledge!==true) fail(422,'CONFIRM_REQUIRED','Review the roster and explicitly confirm its changes.');
    return db.transaction(async client=>{
      await lock(client);
      const saved=(await client.query('SELECT *,expires_at>now() AS valid FROM mis_import_previews WHERE id=$1 AND semester_id=$2 AND actor_id=$3 FOR UPDATE',[body.previewId,id,actor])).rows[0];
      if (!saved) fail(404,'PREVIEW_NOT_FOUND','Preview not found for this account. Preview the file again.');
      if (saved.confirmed_at) return {...saved.result,replayed:true};
      if (!saved.valid) fail(409,'PREVIEW_EXPIRED','The preview expired. Preview the file again.');
      const snapshot=await state(client,id); editable(snapshot.semester);
      if(hash(snapshot)!==saved.fingerprint) fail(409,'PREVIEW_STALE','Student or semester records changed. Preview again before confirming.');
      const result=review(saved.rows,saved.mode,snapshot);
      const rows=result.changes.map(row=>({...row,studentId:row.studentId||randomUUID()}));
      const payload=JSON.stringify(rows);
      await client.query('INSERT INTO students(id,student_no,full_name,course,major,year_level,section,classification,active) SELECT x."studentId",x.student_number,x.full_name,x.program,x.major,x.year_level,x.section,x.classification,false FROM jsonb_to_recordset($1::jsonb) AS x("studentId" uuid,student_number text,full_name text,program text,major text,year_level text,section text,classification text,change text) WHERE x.change=\'new\'',[payload]);
      if(saved.mode==='complete') await client.query('UPDATE student_semester_records SET enrolled=false,updated_at=now() WHERE semester_id=$1 AND enrolled',[id]);
      await client.query("INSERT INTO student_semester_records(semester_id,student_id,full_name,course,major,year_level,section,classification,enrolled,source) SELECT $1,x.\"studentId\",x.full_name,x.program,x.major,x.year_level,x.section,x.classification,true,'MIS' FROM jsonb_to_recordset($2::jsonb) AS x(\"studentId\" uuid,full_name text,program text,major text,year_level text,section text,classification text) ON CONFLICT(semester_id,student_id) DO UPDATE SET full_name=EXCLUDED.full_name,course=EXCLUDED.course,major=EXCLUDED.major,year_level=EXCLUDED.year_level,section=EXCLUDED.section,classification=EXCLUDED.classification,enrolled=true,source='MIS',updated_at=now()",[id,payload]);
      await client.query("UPDATE mis_semesters SET revision=revision+1,complete_roster=complete_roster OR $2 WHERE semester_id=$1",[id,saved.mode==='complete']);
      if(snapshot.semester.active) await syncCurrent(client,id);
      await client.query('UPDATE mis_import_previews SET confirmed_at=now(),result=$2,rows=\'[]\'::jsonb WHERE id=$1',[saved.id,result.summary]);
      await audit(client,actor,'MIS_ROSTER_IMPORTED',JSON.stringify({semesterId:id,mode:saved.mode,...result.summary}));
      return result.summary;
    });
  }
  async function activationPreview(id) {
    return db.transaction(async client=>{
      await lock(client);
      const snapshot=await state(client,id);
      if(snapshot.semester.state!=='DRAFT' || !snapshot.semester.complete_roster) fail(409,'NOT_READY','Choose a draft with a confirmed complete masterlist.');
      const enrolled=new Set(snapshot.records.filter(r=>r.enrolled).map(r=>r.student_id));
      if(!enrolled.size) fail(409,'EMPTY_ROSTER','An empty masterlist cannot be activated.');
      const legacy=snapshot.current && !(await client.query('SELECT 1 FROM mis_semesters WHERE semester_id=$1',[snapshot.current.id])).rowCount;
      if(!snapshot.current && snapshot.students.some(s=>s.active)) fail(409,'LEGACY_PERIOD_REQUIRED','Existing active students have no current semester. Verify and set their actual semester in the existing settings before activation.');
      return { fingerprint:hash(snapshot), previous:snapshot.current, legacySnapshot:!!legacy,
        enrolled:enrolled.size, notInRoster:snapshot.students.filter(s=>s.active&&!enrolled.has(s.id)).map(s=>({student_number:s.student_no,full_name:s.full_name})),
        deadline:snapshot.semester.validation_deadline, warningsEnabled:false };
    });
  }
  async function activate(id,body,actor) {
    exact(body,['fingerprint','acknowledge','confirmLegacySnapshot']);
    if(body.acknowledge!==true || typeof body.fingerprint!=='string' || !/^[a-f0-9]{64}$/.test(body.fingerprint)) fail(422,'CONFIRM_REQUIRED','Preview and confirm semester activation.');
    return db.transaction(async client=>{
      await lock(client);
      const snapshot=await state(client,id);
      if(snapshot.semester.active) return {id,alreadyActive:true};
      if(snapshot.semester.state!=='DRAFT'||!snapshot.semester.complete_roster||!snapshot.records.some(r=>r.enrolled)) fail(409,'NOT_READY','Only a draft with a complete masterlist can be activated.');
      if(hash(snapshot)!==body.fingerprint) fail(409,'PREVIEW_STALE','Records changed. Review activation again.');
      if(!snapshot.current && snapshot.students.some(s=>s.active)) fail(409,'LEGACY_PERIOD_REQUIRED','Verify the existing enrollment period before activation.');
      if(snapshot.current) {
        const managed=(await client.query('SELECT 1 FROM mis_semesters WHERE semester_id=$1',[snapshot.current.id])).rowCount;
        if(!managed) {
          if(body.confirmLegacySnapshot!==true) fail(422,'LEGACY_CONFIRM_REQUIRED','Confirm that the existing current enrollment belongs to the displayed previous semester.');
          await client.query("INSERT INTO student_semester_records(semester_id,student_id,full_name,course,major,year_level,section,classification,enrolled,source) SELECT $1,id,full_name,course,major,year_level,section,classification,active,'LEGACY_SNAPSHOT' FROM students WHERE active ON CONFLICT DO NOTHING",[snapshot.current.id]);
          await audit(client,actor,'LEGACY_ROSTER_SNAPSHOTTED',snapshot.current.id);
        }
      }
      await client.query("UPDATE mis_semesters SET state='ARCHIVED',revision=revision+1 WHERE state='CURRENT'");
      await client.query('UPDATE semesters SET active=false WHERE active');
      await client.query('UPDATE semesters SET active=true WHERE id=$1',[id]);
      await client.query("UPDATE mis_semesters SET state='CURRENT',revision=revision+1 WHERE semester_id=$1",[id]);
      await syncCurrent(client,id);
      await audit(client,actor,'MIS_SEMESTER_ACTIVATED',id);
      return {id,alreadyActive:false};
    });
  }
  async function roster(id,query) {
    if(Object.keys(query).some(k=>!['page','search'].includes(k)) || Object.values(query).some(v=>typeof v!=='string') || (query.page && !/^[1-9]\d{0,5}$/.test(query.page)) || (query.search && query.search.length>120)) fail(422,'INVALID_FILTER','Invalid archive filters.');
    const search='%'+(query.search||'').replace(/[\\%_]/g,'\\$&')+'%';
    return db.transaction(async client=>{
      await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
      const from=' FROM student_semester_records r JOIN students s ON s.id=r.student_id WHERE r.semester_id=$1 AND (r.full_name ILIKE $2 OR s.student_no ILIKE $2)';
      const total=+(await client.query('SELECT count(*)'+from,[id,search])).rows[0].count;
      const pages=Math.max(1,Math.ceil(total/20)),page=Math.min(+(query.page||1),pages);
      const items=(await client.query('SELECT r.*,s.student_no'+from+' ORDER BY r.full_name,r.student_id LIMIT 20 OFFSET $3',[id,search,(page-1)*20])).rows;
      return {items,total,page,pages};
    });
  }
  return {list,create,preview,confirm,activationPreview,activate,roster};
}
function isId(value) { return typeof value==='string' && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value); }
module.exports={createRosterService,available,isId};
