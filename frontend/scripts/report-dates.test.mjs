import test from 'node:test';
import assert from 'node:assert/strict';
import {manilaDate,reportPeriod,reportAge} from '../src/features/violations/reportDates.js';
test('Manila presets include both dates and cross month/year boundaries',()=>{
 assert.equal(manilaDate(new Date('2026-12-31T16:00:00Z')),'2027-01-01');
 assert.deepEqual(reportPeriod('week','2027-01-03'),{from:'2026-12-28',to:'2027-01-03'});
 assert.deepEqual(reportPeriod('month','2026-11-10'),{from:'2026-11-01',to:'2026-11-10'});
 assert.deepEqual(reportPeriod('today','2026-11-10'),{from:'2026-11-10',to:'2026-11-10'});
 assert.equal(reportAge('bad'),'Date unavailable');
 assert.equal(reportAge('2026-11-05T01:00Z',Date.parse('2026-11-10T01:00Z')),'5 days ago');
});
