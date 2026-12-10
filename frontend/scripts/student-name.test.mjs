import {test} from 'node:test';
import assert from 'node:assert/strict';
import {studentName} from '../src/shared/lib/studentName.js';
test('surname first display does not infer or mutate identities',()=>{
 const p={name:'haein arsula cha',nameParts:{lastName:'Cha',givenName:'Haein',middleName:'Arsula'}};
 assert.equal(studentName(p),'CHA, HAEIN ARSULA');assert.equal(p.name,'haein arsula cha');
 assert.equal(studentName({name:'Ana Dela Cruz',nameParts:{lastName:'Dela Cruz',givenName:'Ana',suffix:'Jr.'}}),'DELA CRUZ, ANA JR.');
 assert.equal(studentName({name:'Legacy Full Name'}),'LEGACY FULL NAME');
});
