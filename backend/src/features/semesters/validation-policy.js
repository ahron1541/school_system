// Catalog terms are authoritative; exact legacy labels support existing periods.
async function validationPolicy(db, semester) {
  if (!semester) return {validationRequired:true};
  let term;
  if ((await db.query("SELECT to_regclass('mis_semesters') AS present")).rows[0].present) {
    term=(await db.query('SELECT term FROM mis_semesters WHERE semester_id=$1',[semester.id])).rows[0]?.term;
  }
  const midyear=term ? term==='Midyear' : ['midyear','midyear semester','summer semester','summer'].includes((semester.name||'').trim().toLowerCase());
  return {validationRequired:!midyear,validationExemption:midyear?'MIDYEAR':null};
}
module.exports={validationPolicy};
