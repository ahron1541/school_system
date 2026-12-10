const { available } = require('./roster.service');
const { ApiError } = require('../../shared/middleware/error-handler');
async function protectManagedStudent(db,input,id) {
  if(!await available(db))return;
  if(id) {
    const old=(await db.query('SELECT student_no FROM students WHERE id=$1',[id])).rows[0];
    if(old && old.student_no!==input.studentNo && (await db.query('SELECT 1 FROM student_semester_records WHERE student_id=$1 LIMIT 1',[id])).rowCount) {
      throw new ApiError(409,'PERMANENT_STUDENT_NUMBER','This student number is linked to semester history and cannot be replaced through profile editing.');
    }
  }
  const current=(await db.query("SELECT m.semester_id FROM mis_semesters m JOIN semesters s ON s.id=m.semester_id WHERE m.state='CURRENT' AND s.active")).rows[0];
  if(!current)return;
  const record=id?(await db.query('SELECT * FROM student_semester_records WHERE semester_id=$1 AND student_id=$2',[current.semester_id,id])).rows[0]:null;
  if(input.active!==!!record?.enrolled) throw new ApiError(409,'MIS_ENROLLMENT_MANAGED','Current enrollment is supplied by MIS. Import a roster update instead of changing enrollment in this form.');
  if(record?.enrolled && (input.course!==record.course || input.year!==record.year_level || input.section!==record.section || (input.major!==undefined && input.major!==record.major) || (input.classification!==undefined && input.classification!==record.classification))) {
    throw new ApiError(409,'MIS_ACADEMICS_MANAGED','Current academic details are supplied by MIS. Import the correction; RFID, photo and personal-profile editing remain available.');
  }
}
async function protectLegacyActivation(db,id) {
  if(!await available(db))return;
  if((await db.query("SELECT 1 FROM mis_semesters WHERE semester_id=$1 OR state='CURRENT' LIMIT 1",[id])).rowCount) {
    throw new ApiError(409,'MIS_ACTIVATION_REQUIRED','Use MIS semester activation and review the masterlist first. Archived semesters cannot be reactivated here.');
  }
}
module.exports={protectManagedStudent,protectLegacyActivation};
