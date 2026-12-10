export function workspaceLabel(page,role,fallback){
  if(page==='students')return ['GUARD','DISCIPLINE'].includes(role)?'Student Records':'Student List';
  if(page==='violations')return role==='DISCIPLINE'?'Incident Reports':'Violation reports';
  if(page==='activity')return 'Gate Activity Logs';
  if(page==='logs')return 'System Activity Log';
  return fallback;
}
