const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { randomBytes, randomUUID } = require('node:crypto');
const { readFile, readdir } = require('node:fs/promises');
const path = require('node:path');
const { Client } = require('pg');
const { createApp } = require('../../app/app');
const { createDatabase } = require('../../database/client');
const { scanArguments, sendScan } = require('../../../scripts/record-scan');

test('scan simulator validates inputs and preserves explicitly supplied retry IDs', () => {
  const scan = scanArguments(['abcdef01', '--event-id', 'tap-1'], 'gate-01');
  assert.deepEqual(scan, { uid: 'ABCDEF01', deviceId: 'gate-01', eventId: 'tap-1' });
  assert.notEqual(scanArguments(['ABCDEF01'], 'gate-01').eventId, scanArguments(['ABCDEF01'], 'gate-01').eventId);
  for (const args of [[], ['ABCDEF01', 'extra'], ['invalid'], ['ABCDEF01', '--event-id', ''], ['ABCDEF01', '--unknown']]) {
    assert.throws(() => scanArguments(args, 'gate-01'));
  }
});

test('legacy writes fail closed; full history, pagination, totals and snapshot CSV exceed 1000 rows', async (t) => {
  assert.ok(process.env.DATABASE_URL, 'Configure DATABASE_URL and start the local database for integration tests.');
  const schema = 'test_entry_' + randomUUID().replaceAll('-', '');
  const admin = new Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 2500 });
  let db;
  let server;
  let created = false;
  t.after(async () => {
    if (server?.listening) await new Promise((resolve) => server.close(resolve));
    await db?.close();
    if (created) await admin.query('DROP SCHEMA ' + schema + ' CASCADE');
    await admin.end();
  });
  await admin.connect();
  await admin.query('CREATE SCHEMA ' + schema);
  created = true;
  const url = new URL(process.env.DATABASE_URL);
  url.searchParams.set('options', '-c search_path=' + schema);
  db = createDatabase(url.toString());
  const folder = path.join(__dirname, '../../database/migrations');
  for (const name of (await readdir(folder)).filter((name) => name.endsWith('.sql')).sort()) {
    await db.query(await readFile(path.join(folder, name), 'utf8'));
  }
  const studentId = randomUUID();
  await db.query("INSERT INTO students(id,student_no,full_name,rfid_uid,course,year_level) VALUES($1,'SCAN-TEST','Scan Test','ABCDEF01','IT','1')", [studentId]);
  const config = { deviceId: 'gate-01', deviceKey: randomBytes(32).toString('hex'), databaseUrl: url.toString() };
  async function start(database = db) {
    server = createApp(config, { db: database, log: () => {} }).listen(0, '127.0.0.1');
    await once(server, 'listening');
    config.port = server.address().port;
  }
  async function request(body, key = config.deviceKey) {
    const response = await fetch(`http://127.0.0.1:${config.port}/api/entry-logs/scan`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Device-Key': key },
      body: JSON.stringify(body), signal: AbortSignal.timeout(8000),
    });
    return { status: response.status, body: await response.json() };
  }
  async function counts() {
    return (await db.query('SELECT (SELECT count(*)::int FROM entry_logs) AS entries,(SELECT count(*)::int FROM scan_events) AS scans,(SELECT count(*)::int FROM sync_outbox) AS changes')).rows[0];
  }
  await start();
  const scan=scanArguments(['ABCDEF01'],config.deviceId);
  assert.equal((await request(scan,'')).status,401);
  assert.equal((await request(scan)).status,503,'Legacy service must fail closed');
  assert.deepEqual(await counts(),{entries:0,scans:0,changes:0});
  const {createHistoryService,csvCell}=require('./history.service');
  const history=createHistoryService(db);
  // Dedicated historical fixture, never production data.
  const fixtureDate='2030-01-02';
  await db.query(`WITH scans AS (
    INSERT INTO scan_events(id,device_id,event_id,uid,result,received_at,student_id)
    SELECT gen_random_uuid(),'gate-01','history-'||n,'ABCDEF01','{}'::jsonb,
      '2030-01-02T00:00:00Z'::timestamptz+n*interval '1 second',$1
    FROM generate_series(1,1105) n RETURNING id,received_at
  ) INSERT INTO entry_logs(id,student_id,scan_id,device_id,direction,scanned_at)
    SELECT gen_random_uuid(),$1,id,'gate-01','IN',received_at FROM scans`,[studentId]);
  const historicalId=randomUUID();
  await db.query("INSERT INTO scan_events(id,device_id,event_id,uid,result,received_at,student_id) VALUES($1,'gate-01','historical-exit','ABCDEF01','{}','2030-01-02T08:00:00Z',$2)",[historicalId,studentId]);
  await db.query("INSERT INTO entry_logs(id,student_id,scan_id,device_id,direction,scanned_at) VALUES($1,$2,$3,'gate-01','OUT','2030-01-02T08:00:00Z')",[randomUUID(),studentId,historicalId]);
  const summary=await history.summary({date:fixtureDate});
  assert.equal(summary.entries,1105);assert.equal(summary.uniqueStudents,1);assert.equal(summary.historicalExits,1);
  assert.equal(summary.bins.reduce((a,b)=>a+b,0),1105);
  const first=await history.page({date:fixtureDate});
  assert.equal(first.total,1106);assert.equal(first.items.length,25);assert.equal(first.items[0].direction,'OUT');
  const second=await history.page({date:fixtureDate,page:'2'});
  assert.ok(second.items.every(row=>!first.items.some(item=>item.id===row.id)));
  assert.equal((await history.page({date:fixtureDate,direction:'OUT'})).total,1);
  assert.equal((await history.page({date:fixtureDate,search:'Scan Test',studentId})).total,1106);
  assert.equal((await history.page({date:fixtureDate,search:'missing'})).total,0);
  for(const query of [{date:'2026-02-30'},{date:fixtureDate,limit:101},{date:fixtureDate,direction:'EXIT'},{date:fixtureDate,page:0}])
    await assert.rejects(history.page(query),error=>error.status===422||error.statusCode===422);
  let csv='',insertedDuringExport=false;await history.exportCsv({date:fixtureDate},async chunk=>{
    csv+=chunk;
    if(!insertedDuringExport){
      insertedDuringExport=true;
      const scanId=randomUUID();
      await db.query("INSERT INTO scan_events(id,device_id,event_id,uid,result,received_at,student_id) VALUES($1,'gate-01','during-export','ABCDEF01','{}','2030-01-02T09:00:00Z',$2)",[scanId,studentId]);
      await db.query("INSERT INTO entry_logs(id,student_id,scan_id,device_id,direction,scanned_at) VALUES($1,$2,$3,'gate-01','IN','2030-01-02T09:00:00Z')",[randomUUID(),studentId,scanId]);
    }
  });
  assert.equal(csv.trim().split('\r\n').length,1107);
  assert.equal((await history.summary({date:fixtureDate})).entries,1106,'Concurrent insert is visible after export, not inside its snapshot');
  assert.match(csv,/"EXIT"/);assert.ok(!csv.includes('ABCDEF01'));
  for(const value of ['=SUM(A1)','+test','-test','@test','  =test'])assert.ok(csvCell(value).startsWith('"\''));
  assert.equal((await db.query("SELECT count(*)::int n FROM entry_logs WHERE direction='OUT'")).rows[0].n,1);
});
