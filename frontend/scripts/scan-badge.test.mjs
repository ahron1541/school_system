import test from 'node:test';
import assert from 'node:assert/strict';
import {scanBadge} from '../src/features/guard/scanBadge.js';
test('private stream uses codes and notices, without a color field',()=>{
 assert.equal(scanBadge({direction:'IN'}).tone,'green');
 assert.equal(scanBadge({direction:'IN',notices:['ID_NOT_VALIDATED']}).tone,'yellow');
 assert.equal(scanBadge({direction:'IN',notices:['ID_NOT_VALIDATED','REPORT_TO_OFFICE']}).tone,'orange');
 assert.equal(scanBadge({result:'ENTRY_REJECTED_RESTRICTION'}).label,'Access denied');
 assert.equal(scanBadge({result:'ENTRY_REJECTED_INACTIVE'}).label,'Not enrolled this semester');
 assert.equal(scanBadge({result:'ID_NOT_REGISTERED'}).label,'ID not registered');
 assert.equal(scanBadge({status:'ignored'}).label,'Already scanned');
 assert.equal(scanBadge({direction:'OUT'}).label,'Historical exit');
 assert.equal(scanBadge({message:'Access granted'}).tone,'neutral');
});
