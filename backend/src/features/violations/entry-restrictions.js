const {ApiError}=require('../../shared/middleware/error-handler');
async function assertEnforcementReady(client,config){
  if(!config.disciplinaryEnforcementEnabled)return;
  if(!config.disciplinaryWorkflowEnabled)throw new ApiError(503,'ENFORCEMENT_UNAVAILABLE','Disciplinary workflow must be enabled.');
  // A missing migration must fail closed, never silently permit an entry.
  await client.query(`SELECT v.contact_state,v.effective_deadline,v.office_visited_at,v.referral_reviewed_at,v.classification,
    r.type,r.starts_at,r.ends_at,r.released_at FROM violations v CROSS JOIN disciplinary_restrictions r LIMIT 0`);
}
async function applicableRestrictions(client,studentId,at){
  return (await client.query(`SELECT id,case_id AS "caseId",type FROM disciplinary_restrictions
    WHERE student_id=$1 AND released_at IS NULL AND starts_at<=$2 AND ends_at>$2
    UNION ALL SELECT id,id AS "caseId",'OVERDUE_REFERRAL' AS type FROM violations
    WHERE student_id=$1 AND status='ACTIVE' AND contact_state='REQUIRED'
      AND office_visited_at IS NULL AND effective_deadline<=$2 AND referral_reviewed_at IS NOT NULL
      AND classification<>'NON_VIOLATION' ORDER BY "caseId",type,id`,[studentId,at])).rows;
}
module.exports={applicableRestrictions,assertEnforcementReady};
