import {personalFields,contactFields,schoolFields,familyFields,levels,relatives} from './profile.js';
const labels={studentNo:'Student Number',name:'Full Name',course:'Program',major:'Major',year:'Year Level',section:'Section',classification:'Classification',active:'Enrollment Status',photo:'Photo','profile.medication':'Medical Information','profile.family.siblings':'Sibling Information'};
for(const [key,label] of [...personalFields,...contactFields])labels['profile.'+key]=label;
for(const [level,name] of levels)for(const [key,label] of schoolFields)labels['profile.education.'+level+'.'+key]=name+' '+label;
for(const [relative,name] of relatives)for(const [key,label] of familyFields)labels['profile.family.'+relative+'.'+key]=name+' '+label;
export function mergeChanges(previous,next){return {fields:[...new Set([...(previous?.fields||[]),...(next?.fields||[])])],rfid:next?.rfid||previous?.rfid||null,complete:previous?.complete!==false&&!!next};}
export function saveFeedback(changes){
  if(!changes || changes.complete===false)return 'Student changes saved. Detailed change confirmation is unavailable; reopen the student to verify the saved information.';
  const fields=[...new Set((changes?.fields||[]).map(key=>labels[key]).filter(Boolean))];
  const messages=[];
  if(changes?.rfid==='registered')messages.push('RFID Registration Successful. The RFID card has been successfully registered to the student.');
  if(changes?.rfid==='updated')messages.push("RFID Updated Successfully. The student's RFID assignment has been successfully updated.");
  if(changes?.rfid==='removed')messages.push('RFID Assignment Removed. The RFID card is no longer assigned to this student.');
  if(fields.length)messages.push('Student Information Updated. Successfully updated: '+new Intl.ListFormat('en',{style:'long',type:'conjunction'}).format(fields)+'.');
  return messages.join(' ')||'No Changes Made. The student information is already up to date.';
}
