// Reference only: never used for sanctions, entry decisions or counted violations.
const source = 'University presentation transcription supplied 2026-11-15; current policy confirmation pending';
const minor = ['NO_ID','LOITERING','LITTERING','HAIRCUT','SLIPPERS','UNIFORM','HAIR_COLOR','ACCESSORIES',
  'MULTIPLE_EARRINGS','CONTACT_LENSES','HATS_CAPS','NO_UNIFORM'];
const major = ['CYBER_BULLYING','FABRICATION','PDA','BULLYING','ANOTHER_ID','FORGERY',
  'UNAUTHORIZED_PHONE','FOUL_LANGUAGE','HARASSMENT','GAMBLING','CAMPUS_INTERFERENCE',
  'URINATION_DISTURBANCE','SMOKING_VAPING','ALCOHOL','WEAPONS','HACKING'];
const severityByCode = Object.freeze(Object.fromEntries([
  ...minor.map(code=>[code,'MINOR']), ...major.map(code=>[code,'MAJOR'])
]));
function offenseReference(code) {
  return {referenceSeverity:Object.hasOwn(severityByCode,code)?severityByCode[code]:null,referenceSource:source,policyReviewRequired:true};
}
function decisionReference(body) {
  const reference=offenseReference(body.offenseCode);
  return {...reference,offenseCode:body.offenseCode,assessedSeverity:body.severity,
    overridesReference:!!reference.referenceSeverity&&reference.referenceSeverity!==body.severity};
}
module.exports={offenseReference,decisionReference};
