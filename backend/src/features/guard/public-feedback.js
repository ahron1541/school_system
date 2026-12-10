function publicFeedback(scan){
  const assistance='Please see the Guard for assistance.';
  if(scan.direction==='IN'&&['ENTRY_RECORDED','ENTRY_RECORDED_WITH_NOTICE'].includes(scan.result)&&['ok','alert'].includes(scan.status)){
    if(scan.notices.includes('REPORT_TO_OFFICE'))return {indicator:'orange',result:'ACCESS GRANTED',message:assistance};
    if(scan.notices.includes('ID_NOT_VALIDATED'))return {indicator:'yellow',result:'ACCESS GRANTED',message:'Warning: Student ID is not validated.'};
    return {indicator:'green',result:'ACCESS GRANTED',message:'Welcome to Cavite State University!'};
  }
  if(scan.result==='ID_NOT_REGISTERED')return {indicator:'red',result:'ID NOT REGISTERED',message:assistance};
  if(scan.result==='ENTRY_REJECTED_INACTIVE')return {indicator:'red',result:'NOT ENROLLED',message:'Not enrolled in the current semester. Please see the Guard.'};
  if(scan.result==='ENTRY_REJECTED_RESTRICTION')return {indicator:'red',result:'ACCESS DENIED',message:assistance};
  if(scan.status==='ignored')return {indicator:'neutral',result:'CARD ALREADY READ',message:'Remove your card before scanning again.'};
  return {indicator:'neutral',result:scan.direction==='OUT'?'HISTORICAL EXIT':'PLEASE SEE THE GUARD',message:assistance};
}
module.exports={publicFeedback};
