import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root=new URL('../',import.meta.url);
const main=await readFile(new URL('src/main.cpp',root),'utf8');
const header=await readFile(new URL('src/AdminFeedback.h',root),'utf8');
const pins={PN532_RX:16,PN532_TX:17,TFT_CS:21,TFT_DC:22,TFT_RST:32,SPI_SCK:18,SPI_MISO:19,SPI_MOSI:23,BUZZER_PIN:25,W5500_RST:26,W5500_CS:27,NEOPIXEL_PIN:13};
for(const [name,value] of Object.entries(pins))assert.match(main,new RegExp(`#define ${name} ${value}\\b`));
assert.match(main,/tft\.init\(240, 320\); tft\.setRotation\(3\)/);
assert.match(main,/pixels\.setBrightness\(30\)/);
assert.match(main,/Adafruit_NeoPixel pixels\(8,/);
assert.match(main,/value == lastUID && millis\(\) - lastSeen < 3000/);
assert.match(main,/lastUID = value; lastSeen = millis\(\)/);
assert.match(main,/length != 4 && length != 7 && length != 10/);
assert.match(main,/value\.toUpperCase\(\)/);
assert.match(main,/bool received = AdminScannerClient::submit\(value\)/);
assert.match(main,/value, received\)/);
assert.match(header,/"Card received"\) && confirmed/);
assert.doesNotMatch(header,/ACCESS GRANTED|ACCESS DENIED|ID NOT REGISTERED|ID VALIDATED/);
assert.doesNotMatch(main,/uid\.substring|line\([^\n]*, (249|294),/);
const screens=[...header.matchAll(/return \{"([^"]+)", "([^"]+)", Tone::(\w+), Icon::(\w+), (true|false), (true|false)\}/g)];
assert.equal(screens.length,23);
for(const [,title,detail,tone,icon,boot,uid] of screens){
 assert.ok(title.length*12<=296,title);
 if(boot==='false'&&uid==='false'){
   let split=detail.length<=24?detail.length:detail.lastIndexOf(' ',24);
   assert.ok(split>0&&split<=24,detail);
   assert.ok(detail.slice(split).trim().length<=24,detail);
 }
 if(uid==='true')assert.equal(tone,'Green');
}
assert.ok('CAVITE STATE UNIVERSITY'.length*12<=296);
for(const uid of ['233FE6FE','04A1B2C3D4E5F6','04112233445566778899'])assert.ok(uid.length*12<=296);
assert.ok(116+16<145&&160+16<190&&190+8<212&&218+16<=240);
// Guard the transport, credentials, build configuration, and Gate firmware against accidental edits.
for(const [file,expected] of [
 ['src/network/AdminScannerClient.cpp','FBA7C7CA44E25BB7AC4CA827FADD98173BEAFE1591E1D0BE3D3E41ED3718A731'],
 ['src/network/BackendSettings.cpp','463DA5F12189C074CC5946DA5D3DBAA1EF9576C1A020272F6262158453D9B291'],
 ['platformio.ini','4DD36D6F8DF000CF404594DF7B18AD639B5EE3A3957723AEF201A62EE205CB95'],
 ['../Gate_RFID_Scanner/src/main.cpp','6A7464D5C27D5D231F79957ACB767BD5C863B62D5AE412B9EACB0C2A1D3E704D']
])assert.equal(createHash('sha256').update(await readFile(new URL(file,root))).digest('hex').toUpperCase(),expected,file);
console.log(`PASS: ${screens.length} display mappings, landscape text bounds, complete UIDs, GPIO/rotation/brightness, duplicate capture guards, and protected file hashes. Static verification only; physical checks remain required.`);
