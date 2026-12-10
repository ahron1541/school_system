const {nameFields}=require('../students/name-display');
const { randomUUID } = require('node:crypto');
const { ApiError } = require('../../shared/middleware/error-handler');
const { studentView } = require('./students.validation');
const { profileName } = require('./profile.validation');
const { studentChanges } = require('./student-changes');
function createStudentService(db) {
  async function directory(query, privateAccess) {
    const allowed = ['search','course','major','year','section','classification','rfid','status','page','sortBy','sortDirection','pageSize','archiveState','archiveSemesterId'];
    if (Object.keys(query).some(k=>!allowed.includes(k)) || Object.values(query).some(v=>typeof v!=='string'||v.length>120) || (query.page && !/^[1-9]\d{0,5}$/.test(query.page))) throw new ApiError(422,'INVALID_FILTER','Invalid student filters.');
    const sorts={name:"NULLIF(btrim(s.full_name),'')",lastName:"lower(COALESCE(NULLIF(btrim(p.data->>'lastName'),''),NULLIF(btrim(s.full_name),'')))",studentNumber:"NULLIF(btrim(s.student_no),'')",program:"NULLIF(btrim(s.course),'')",yearLevel:"CASE WHEN btrim(s.year_level) ~ '^[1-4]$' THEN btrim(s.year_level)::integer END",section:"NULLIF(btrim(s.section),'')"};
    if((query.sortBy!==undefined&&!Object.hasOwn(sorts,query.sortBy))||(query.sortDirection!==undefined&&!['asc','desc'].includes(query.sortDirection))||(query.pageSize!==undefined&&!['10','20','50'].includes(query.pageSize))) throw new ApiError(422,'INVALID_FILTER','Invalid student sorting or page size.');
    const direction=query.sortDirection==='desc'?'DESC':'ASC',surnameSort=query.sortBy==='lastName';
    const tieBreakers=surnameSort?",lower(NULLIF(btrim(p.data->>'givenName'),'')) "+direction+" NULLS LAST,lower(NULLIF(btrim(p.data->>'middleName'),'')) "+direction+" NULLS LAST,s.student_no ASC":'';
    const pageSize=Number(query.pageSize||25),order=sorts[query.sortBy||'name']+' '+direction+' NULLS LAST'+tieBreakers+',s.id ASC';
    const args=[],conditions=[];
    const add=(value,sql)=>{args.push(value);conditions.push(sql.replaceAll('?',`$${args.length}`));};
    const archiveFiltered=query.archiveState!==undefined||query.archiveSemesterId!==undefined;
    if(archiveFiltered){
      if(!['listed','archived'].includes(query.archiveState)||!require('./student-archives').uuid(query.archiveSemesterId))throw new ApiError(422,'INVALID_FILTER','Select an existing semester for the archive.');
      if(!(await db.query("SELECT to_regclass('student_archives') AS table_name")).rows[0].table_name)throw new ApiError(503,'ARCHIVE_SETUP_REQUIRED','Student archive setup is pending.');
      if(!(await db.query('SELECT id FROM semesters WHERE id=$1',[query.archiveSemesterId])).rows[0])throw new ApiError(422,'INVALID_SEMESTER','Semester not found.');
      add(query.archiveSemesterId,`${query.archiveState==='listed'?'NOT ':''}EXISTS(SELECT 1 FROM student_archives a WHERE a.student_id=s.id AND a.semester_id=? AND a.restored_at IS NULL)`);
    }
    if(query.search?.trim()) add('%'+query.search.trim().replace(/[\\%_]/g,'\\$&')+'%', '(s.full_name ILIKE ? OR s.student_no ILIKE ?)');
    for(const [key,column] of Object.entries({course:'course',major:'major',year:'year_level',section:'section',classification:'classification'})) if(query[key]) add(query[key]==='__unspecified'?'':query[key],`s.${column} = ?`);
    if(query.status && !['active','inactive'].includes(query.status)) throw new ApiError(422,'INVALID_FILTER','Invalid enrollment filter.');
    if(query.rfid && !['registered','unregistered'].includes(query.rfid)) throw new ApiError(422,'INVALID_FILTER','Invalid RFID filter.');
    if(query.status) add(query.status==='active','s.active = ?');
    if(query.rfid) conditions.push(`s.rfid_uid IS ${query.rfid==='registered'?'NOT ':''}NULL`);
    const where=conditions.length?' WHERE '+conditions.join(' AND '):'';
    return db.transaction(async client=>{
      await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
      const total=Number((await client.query('SELECT count(*) FROM students s'+where,args)).rows[0].count);
      const pages=Math.max(1,Math.ceil(total/pageSize)),page=Math.min(Number(query.page||1),pages);
      const rows=(await client.query(`SELECT s.*,${nameFields},EXISTS(SELECT 1 FROM student_photos ph WHERE ph.student_id=s.id) AS has_photo${privateAccess?",p.data->>'email' AS email,p.data->>'contactNumber' AS contact_number":''} FROM students s ${privateAccess||surnameSort?'LEFT JOIN student_profiles p ON p.student_id=s.id':''}${where} ORDER BY ${order} LIMIT $${args.length+1} OFFSET $${args.length+2}`,[...args,pageSize,(page-1)*pageSize])).rows;
      const options=(await client.query('SELECT DISTINCT course,year_level,section FROM students')).rows;
      if(query.archiveState==='archived'&&rows.length){
        const archived=(await client.query('SELECT a.*,sem.name AS semester_name,u.full_name AS archived_by_name FROM student_archives a JOIN semesters sem ON sem.id=a.semester_id JOIN users u ON u.id=a.archived_by WHERE a.student_id=ANY($1::uuid[]) AND a.semester_id=$2 AND a.restored_at IS NULL',[rows.map(r=>r.id),query.archiveSemesterId])).rows;
        for(const row of rows)row.archive=archived.find(a=>a.student_id===row.id);
      }
      return {items:rows.map(row=>({...studentView(row),...(row.archive?{archive:row.archive}:{}),...(row.has_photo?{photo:'/api/students/'+row.id+'/photo?size=thumbnail'}:{}),...(privateAccess?{email:row.email||'',contactNumber:row.contact_number||''}:{})})),total,page,pages,pageSize,options:{courses:[...new Set(options.map(r=>r.course))].sort(),years:[...new Set(options.map(r=>r.year_level))].sort(),sections:[...new Set(options.map(r=>r.section))].filter(Boolean).sort()}};
    });
  }
  async function list(privateAccess = false) {
    const rows = (await db.query(`SELECT s.*,${nameFields},EXISTS(SELECT 1 FROM student_photos p WHERE p.student_id=s.id) AS has_photo${privateAccess ? ",p.data->>'email' AS email,p.data->>'contactNumber' AS contact_number" : ''} FROM students s ${privateAccess ? 'LEFT JOIN student_profiles p ON p.student_id=s.id' : ''} ORDER BY full_name LIMIT 1000`)).rows;
    return rows.map(row => ({ ...studentView(row), ...(row.has_photo ? { photo: '/api/students/' + row.id + '/photo?size=thumbnail' } : {}), ...(privateAccess ? { email: row.email || '', contactNumber: row.contact_number || '' } : {}) }));
  }
  async function read(id, privateAccess = false) {
    const { rows } = await db.query(`SELECT s.*,${nameFields},EXISTS(SELECT 1 FROM student_photos p WHERE p.student_id=s.id) AS has_photo FROM students s WHERE s.id=$1`, [id]);
    if (!rows[0]) throw new ApiError(404, 'STUDENT_NOT_FOUND', 'Student not found.');
    const result = studentView(rows[0]);
    if (privateAccess) result.profile = (await db.query('SELECT data FROM student_profiles WHERE student_id=$1', [id])).rows[0]?.data ?? null;
    return result;
  }
  async function save(input, actorId, existingId) {
    const id = existingId || randomUUID();
    try {
      return await db.transaction(async (client) => {
        await client.query('SELECT pg_advisory_xact_lock(7914002)');
        await require('../semesters/managed-records').protectManagedStudent(client,input,existingId);
        const before=existingId?(await client.query('SELECT s.*,p.data AS profile_data FROM students s LEFT JOIN student_profiles p ON p.student_id=s.id WHERE s.id=$1 FOR UPDATE OF s',[id])).rows[0]:null;
        const values = [id, input.studentNo, input.name, input.uid || null, input.course, input.year, input.section, input.active, input.major ?? null, input.classification ?? null];
        const sql = existingId ? 'UPDATE students SET student_no=$2,full_name=$3,rfid_uid=$4,course=$5,year_level=$6,section=$7,active=$8,major=COALESCE($9,major),classification=COALESCE($10,classification),updated_at=now() WHERE id=$1 RETURNING *' : "INSERT INTO students(id,student_no,full_name,rfid_uid,course,year_level,section,active,major,classification) VALUES($1,$2,$3,$4,$5,$6,$7,$8,COALESCE($9,''),COALESCE($10,'')) RETURNING *";
        const { rows } = await client.query(sql, values);
        if (!rows[0]) throw new ApiError(404, 'STUDENT_NOT_FOUND', 'Student not found.');
        if (input.profile) await client.query('INSERT INTO student_profiles(student_id,data) VALUES($1,$2) ON CONFLICT(student_id) DO UPDATE SET data=$2,updated_at=now()', [id, input.profile]);
        else if (existingId) {
          const stored = (await client.query('SELECT data FROM student_profiles WHERE student_id=$1', [id])).rows[0]?.data;
          if (stored && profileName(stored) !== input.name) throw new ApiError(409, 'PROFILE_NAME_REQUIRED', 'Edit the structured name in the student profile.');
        }
        await client.query('INSERT INTO sync_outbox(id,entity_type,entity_id,payload) VALUES($1,$2,$3,$4)', [randomUUID(), 'students', id, rows[0]]);
        await client.query('INSERT INTO audit_logs(id,actor_id,action,target_id) VALUES($1,$2,$3,$4)', [randomUUID(), actorId, existingId ? 'STUDENT_UPDATED' : 'STUDENT_CREATED', id]);
        return {...studentView(rows[0]),changes:studentChanges(before,rows[0],before?.profile_data,input.profile)};
      });
    } catch (error) {
      if (error.code === '23505') throw new ApiError(409, 'STUDENT_CONFLICT', 'Student number or RFID card is already assigned.');
      throw error;
    }
  }
  return { list, read, save, directory };
}
module.exports = { createStudentService };
