// The report API returns the complete bounded dataset, not a table page.
export function summarizeReport(records){
  const recorded=records.filter(row=>row.recordedInPeriod);
  const confirmed=recorded.filter(row=>row.status!=='DISMISSED'&&row.caseClassification==='VIOLATION');
  const legacy=recorded.filter(row=>row.status!=='DISMISSED'&&(!row.caseClassification||row.caseClassification==='LEGACY'));
  const qualifying=[...confirmed,...legacy];
  const groups=(rows,key)=>{
    const result=new Map();
    for(const row of rows){const label=key(row)||'Not specified';result.set(label,(result.get(label)||0)+1);}
    return [...result].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
  };
  const programs=groups(qualifying,row=>row.course).map(([label,count])=>({label,count,students:new Set(qualifying.filter(row=>(row.course||'Not specified')===label).map(row=>row.studentNo)).size}));
  return {metrics:[
    ['Reports recorded in period',recorded.length],
    ['Distinct students in these reports',new Set(recorded.map(row=>row.studentNo)).size],
    ['Awaiting review',recorded.filter(row=>row.caseClassification==='UNREVIEWED'&&row.status!=='DISMISSED').length],
    ['Confirmed violations',confirmed.length],
    ['Legacy counted records',legacy.length],
    ['Pending qualifying cases',qualifying.filter(row=>row.status==='ACTIVE').length],
    ['Completed / cleared qualifying cases',qualifying.filter(row=>row.status==='CLEARED').length],
    ['Contested / non-violation',recorded.filter(row=>row.caseClassification==='NON_VIOLATION'&&row.status!=='DISMISSED').length],
    ['Dismissed reports',recorded.filter(row=>row.status==='DISMISSED').length]
  ],categories:groups(qualifying,row=>row.description),judgments:groups(qualifying,row=>row.judgment||'LEGACY_NOT_ASSIGNED'),programs};
}
