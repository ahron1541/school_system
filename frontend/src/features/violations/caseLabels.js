export const judgmentLabel=value=>['REPORTED','CONTESTED'].includes(value)?'Contested':value?value.replaceAll('_',' ').toLowerCase().replace(/^./,c=>c.toUpperCase()):'Not assigned';
export function caseStatus(row){
  if(row.status==='DISMISSED')return 'Dismissed';
  if(row.caseClassification==='NON_VIOLATION')return 'Cleared / non-violation';
  if(row.status==='ACTIVE')return row.caseClassification==='UNREVIEWED'?'Pending review':'Pending';
  return row.caseClassification==='VIOLATION'?'Completed':'Cleared';
}
