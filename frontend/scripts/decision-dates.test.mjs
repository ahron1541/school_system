import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {manilaDate} from '../src/features/violations/reportDates.js';
import {nextDay,suspensionErrors,suspensionTimestamp,suspensionState} from '../src/features/violations/suspensionDates.js';
const {validateIncidentDate,validateSuspensionDates}=createRequire(import.meta.url)('../../backend/src/features/violations/decision-dates.js');
test('Manila midnight, year boundary and leap day',()=>{
  assert.equal(manilaDate(new Date('2026-11-19T15:59:59Z')),'2026-11-19');
  assert.equal(manilaDate(new Date('2026-11-19T16:00:00Z')),'2026-11-20');
  assert.equal(nextDay('2026-12-31'),'2027-01-01');
  assert.equal(nextDay('2028-02-28'),'2028-02-29');
  assert.equal(suspensionTimestamp('2026-11-20'),'2026-11-19T16:00:00.000Z');
});
test('new incident dates reject past/future but allow server-default date',()=>{
  const now='2026-11-19T16:00:00Z';
  validateIncidentDate('2026-11-20',now);validateIncidentDate(null,now);
  for(const day of ['2026-11-19','2026-11-21'])assert.throws(()=>validateIncidentDate(day,now),{code:'INVALID_INCIDENT_DATE'});
});
test('suspension date limits agree on client and server',()=>{
  const now='2026-11-20T04:00:00Z',today='2026-11-20';
  for(const [start,end,valid] of [['2026-11-20','2026-11-21',true],['2026-11-25','2026-11-26',true],['2026-11-19','2026-11-21',false],['2026-11-20','2026-11-20',false],['2026-11-25','2026-11-24',false]]){
    assert.equal(Object.keys(suspensionErrors(start,end,today)).length===0,valid);
    const check=()=>validateSuspensionDates(suspensionTimestamp(start),suspensionTimestamp(end),now);
    if(valid)assert.doesNotThrow(check);else assert.throws(check,{code:'INVALID_SUSPENSION'});
  }
  for(const start of ['invalid','2026-11-20T03:00:00.000Z','2026-02-30T16:00:00.000Z'])assert.throws(()=>validateSuspensionDates(start,suspensionTimestamp('2026-11-26'),now));
});
test('scheduled, active, expired and released remain distinct at exact boundaries',()=>{
  const r={startsAt:suspensionTimestamp('2026-11-20'),endsAt:suspensionTimestamp('2026-11-21')};
  const start=Date.parse(r.startsAt),end=Date.parse(r.endsAt);
  assert.equal(suspensionState(r,start-1),'Scheduled');
  assert.equal(suspensionState(r,start),'Active');
  assert.equal(suspensionState(r,end-1),'Active');
  assert.equal(suspensionState(r,end),'Expired');
  assert.equal(suspensionState({...r,releasedAt:r.startsAt},start),'Released');
});
