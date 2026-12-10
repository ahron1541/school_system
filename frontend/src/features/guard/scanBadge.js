// Presentation only. Eligibility and recorded movement remain backend decisions.
export function scanBadge(scan){
  if(scan.result==='ID_NOT_REGISTERED')return {tone:'red',icon:'denied',label:'ID not registered'};
  if(scan.result==='ENTRY_REJECTED_INACTIVE')return {tone:'red',icon:'denied',label:'Not enrolled this semester'};
  if(scan.result==='ENTRY_REJECTED_RESTRICTION')return {tone:'red',icon:'denied',label:'Access denied'};
  if(scan.status==='ignored')return {tone:'neutral',icon:'info',label:'Already scanned'};
  if(scan.direction==='IN'){
    if(scan.notices?.includes('REPORT_TO_OFFICE'))return {tone:'orange',icon:'warning',label:'See the Guard'};
    if(scan.notices?.includes('ID_NOT_VALIDATED'))return {tone:'yellow',icon:'question',label:'ID not validated'};
    return {tone:'green',icon:'accepted',label:'Entry recorded'};
  }
  if(scan.direction==='OUT')return {tone:'neutral',icon:'info',label:'Historical exit'};
  return {tone:'neutral',icon:'info',label:'Check scan result'};
}
