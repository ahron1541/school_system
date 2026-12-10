const {ApiError}=require('../../shared/middleware/error-handler');
const manilaDate=value=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));
function validateIncidentDate(value,now){
  if(value&&value!==manilaDate(now)){
    const error=new ApiError(422,'INVALID_INCIDENT_DATE',"New reports must use today's date in Asia/Manila. Review the current date and submit again.");
    error.fields={offenseDate:error.message};
    throw error;
  }
}
function validateSuspensionDates(start,end,now){
  const valid=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T16:00:00\.000Z$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
  if(!valid(start)||!valid(end)||manilaDate(start)<manilaDate(now)||manilaDate(end)<=manilaDate(now)||end<=start){
    throw new ApiError(422,'INVALID_SUSPENSION','Choose today or a future start date, and an end date after the start date and today. Dates must use midnight in Asia/Manila.');
  }
}
module.exports={validateIncidentDate,validateSuspensionDates};
