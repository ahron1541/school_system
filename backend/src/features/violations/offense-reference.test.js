const {test}=require('node:test');
const assert=require('node:assert/strict');
const {offenseReference,decisionReference}=require('./offense-reference');
const {createViolationsService}=require('./violations.service');
test('reference mappings cover reused and proposed categories; custom text is never inferred',()=>{
  for(const code of ['NO_ID','LOITERING','LITTERING','HAIRCUT','SLIPPERS','UNIFORM','HAIR_COLOR','ACCESSORIES','MULTIPLE_EARRINGS','CONTACT_LENSES','HATS_CAPS','NO_UNIFORM'])assert.equal(offenseReference(code).referenceSeverity,'MINOR',code);
  for(const code of ['CYBER_BULLYING','FABRICATION','PDA','BULLYING','ANOTHER_ID','FORGERY','UNAUTHORIZED_PHONE','FOUL_LANGUAGE','HARASSMENT','GAMBLING','CAMPUS_INTERFERENCE','URINATION_DISTURBANCE','SMOKING_VAPING','ALCOHOL','WEAPONS','HACKING'])assert.equal(offenseReference(code).referenceSeverity,'MAJOR',code);
  for(const code of ['OTHER','LOST_ID','CHARGING','DISRESPECT','DRESS_CODE','PROPERTY_DAMAGE','VANDALISM','INSUBORDINATION','hair uniform ID',null])assert.equal(offenseReference(code).referenceSeverity,null,code);
  assert.equal(decisionReference({offenseCode:'NO_ID',severity:'MAJOR'}).overridesReference,true);
  assert.equal(decisionReference({offenseCode:'OTHER',severity:'MAJOR'}).overridesReference,false);
});
test('catalog enrichment is additive, read-only, and does not duplicate options or set assessment severity',async()=>{
  const rows=[{code:'NO_ID',name:'No ID Card'},{code:'OTHER',name:'Other'}];
  const service=createViolationsService({query:async sql=>{assert.match(sql,/^SELECT code,name FROM offense_types/);return {rows};}});
  const types=await service.types();
  assert.equal(types.length,rows.length);assert.equal(types[0].referenceSeverity,'MINOR');
  assert.equal(types[1].referenceSeverity,null);assert.equal(types[0].severity,undefined);
  assert.deepEqual(rows,[{code:'NO_ID',name:'No ID Card'},{code:'OTHER',name:'Other'}]);
});
