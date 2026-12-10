const {ApiError}=require('../../shared/middleware/error-handler');
const {validDate,manilaDate}=require('./violations.validation');

function officeDate(value,now=new Date(),existing=null){
  const today=manilaDate(now);
  const day=validDate(value)?new Date(value+'T00:00:00Z').getUTCDay():null;
  if(!day||day>4||value<=today||existing&&value<=manilaDate(new Date(existing))){
    const error=new ApiError(422,'INVALID_OFFICE_DEADLINE','Choose a future Monday-Thursday office date later than the current deadline.');
    error.fields={officeVisitDeadline:error.message,newDeadline:error.message};
    throw error;
  }
  return new Date(value+'T17:00:00+08:00').toISOString();
}
module.exports={officeDate};
