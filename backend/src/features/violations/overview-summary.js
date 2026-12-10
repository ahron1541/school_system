const {ApiError}=require('../../shared/middleware/error-handler');
const {periodRange}=require('./disciplinary-reports');
const {manilaDate}=require('./violations.validation');
const {countedSql}=require('./case-counting');

async function overviewSummary(db,query) {
  if(Object.keys(query).some(key=>!['period','anchor'].includes(key)))throw new ApiError(422,'INVALID_FILTER','Invalid summary filters.');
  const period=query.period||'month',range=periodRange(period,query.anchor||manilaDate());
  return db.transaction(async client=>{
    await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
    const values=[range.from,range.exclusiveEnd];
    const where=countedSql()+" AND v.created_at>=($1::date::timestamp AT TIME ZONE 'Asia/Manila') AND v.created_at<($2::date::timestamp AT TIME ZONE 'Asia/Manila')";
    const pending=Number((await client.query("SELECT count(*) FROM violations WHERE status='ACTIVE'")).rows[0].count);
    const totals=(await client.query(`SELECT count(*)::int AS reports,count(DISTINCT v.student_id)::int AS students FROM violations v WHERE ${where}`,values)).rows[0];
    // Group by stable code and custom wording, not by a potentially shared display label.
    const types=(await client.query(`SELECT v.offense_code AS code,CASE WHEN v.offense_code='OTHER' THEN v.custom_offense WHEN v.offense_code IS NULL THEN v.description ELSE '' END AS custom,
      min(v.description) AS label,count(*)::int AS count FROM violations v WHERE ${where}
      GROUP BY v.offense_code,CASE WHEN v.offense_code='OTHER' THEN v.custom_offense WHEN v.offense_code IS NULL THEN v.description ELSE '' END
      ORDER BY count DESC,code,custom NULLS LAST LIMIT 5`,values)).rows;
    const programs=(await client.query(`SELECT COALESCE(NULLIF(btrim(s.course),''),'Not specified') AS label,count(DISTINCT v.student_id)::int AS count
      FROM violations v JOIN students s ON s.id=v.student_id WHERE ${where}
      GROUP BY COALESCE(NULLIF(btrim(s.course),''),'Not specified') ORDER BY count DESC,label LIMIT 5`,values)).rows;
    return {period,range,timezone:'Asia/Manila',pending,...totals,types,programs,programBasis:'current',includedStatuses:['ACTIVE','CLEARED']};
  });
}
module.exports={overviewSummary};
