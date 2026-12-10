import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mergeChanges,saveFeedback} from '../src/features/students/saveFeedback.js';
const {studentChanges}=createRequire(import.meta.url)('../../backend/src/features/students/student-changes.js');
const original={student_no:'209900001',full_name:'Sample Student',course:'Program A',year_level:'2',section:'A',classification:'Regular',active:false,rfid_uid:null};
test('no changes, first registration, replacement and removal are distinguished',()=>{
  assert.deepEqual(studentChanges(original,{...original}),{fields:[],rfid:null});
  assert.match(saveFeedback(studentChanges(original,{...original})),/No Changes Made/);
  assert.match(saveFeedback(studentChanges(original,{...original,rfid_uid:'12345678'})),/RFID Registration Successful/);
  assert.match(saveFeedback(studentChanges({...original,rfid_uid:'12345678'},{...original,rfid_uid:'87654321'})),/RFID Updated Successfully/);
  assert.equal(studentChanges({...original,rfid_uid:'12345678'},original).rfid,'removed');
});
test('combined changes report only changed field labels, never personal values',()=>{
  const changes=studentChanges(original,{...original,course:'Program B',rfid_uid:'12345678'},{contactNumber:'111'},{contactNumber:'222'});
  const message=saveFeedback(changes);
  assert.match(message,/RFID Registration Successful/);
  assert.match(message,/Program and Contact/);
  assert.doesNotMatch(message,/Program B|111|222|Section/);
});
test('structured names avoid duplicate full-name feedback and blank fields are unchanged',()=>{
  const changes=studentChanges(original,{...original,full_name:'New Student'},{givenName:'Sample'},{givenName:'New',email:''});
  assert.deepEqual(changes.fields,['profile.givenName']);
});
test('photo retries retain confirmed changes and unknown server metadata does not claim no changes',()=>{
  const first=mergeChanges(null,{fields:['course'],rfid:'registered'});
  const retry=mergeChanges(first,{fields:[],rfid:null});
  const photo=mergeChanges(retry,{fields:['photo']});
  assert.match(saveFeedback(photo),/RFID Registration Successful/);
  assert.match(saveFeedback(photo),/Program and Photo/);
  assert.doesNotMatch(saveFeedback(mergeChanges(null,undefined)),/No Changes Made/);
});
