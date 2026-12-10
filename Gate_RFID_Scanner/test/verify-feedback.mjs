import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const relative='Gate_RFID_Scanner/src/main.cpp';
const source=readFileSync(path.join(root,relative),'utf8').replaceAll('\r\n','\n');
const baseline=execFileSync('git',['show',`${process.argv[2]||'HEAD'}:${relative}`],{cwd:root,encoding:'utf8'}).replaceAll('\r\n','\n');
const pins={NEOPIXEL_PIN:13,PN532_RX:16,PN532_TX:17,SPI_SCK:18,SPI_MISO:19,TFT_CS:21,TFT_DC:22,SPI_MOSI:23,BUZZER_PIN:25,W5500_RST:26,W5500_CS:27,TFT_RST:32};
for(const [name,value] of Object.entries(pins))assert.match(source,new RegExp(`\\b${name}=${value}\\b`),name);
assert.match(source,/TFT_ROTATION=3;/);
assert.match(source,/LED_BRIGHTNESS=30;/);
assert.match(source,/Adafruit_NeoPixel pixels\(8,NEOPIXEL_PIN,NEO_GRB\+NEO_KHZ800\)/);

function functionText(text,name){
  const start=text.search(new RegExp(`^.*\\b${name}\\([^\\n]*\\)\\s*\\{`,'m'));
  assert.ok(start>=0,`Function ${name} exists`);
  const next=text.indexOf('\n}',start);
  const firstLine=text.slice(start,text.indexOf('\n',start));
  return firstLine.endsWith('}')?firstLine:text.slice(start,next+2);
}
const preserved=['networkReport','number','hmac','eventId','serverNow','isoTime','ipv4Number','parseStatic','restartNetwork','readCard','beep','stopBeep','hexValue','start','serialTick'];
for(const name of preserved)assert.equal(functionText(source,name),functionText(baseline,name),`${name} unchanged`);
for(const text of [
  'Serial2.begin(115200,SERIAL_8N1,PN532_RX,PN532_TX);reader.begin();readerReady=reader.getFirmwareVersion()!=0;if(readerReady)reader.SAMConfig();',
  'pinMode(W5500_RST,OUTPUT);digitalWrite(W5500_RST,LOW);delay(100);digitalWrite(W5500_RST,HIGH);delay(200);',
  'bool same=current==lastUid;bool accept=!same || ((now-lastSeen)>800 && (now-lastAccepted)>SAME_CARD_COOLDOWN_MS);lastSeen=now;',
  'Ethernet.begin(mac,staticIp,staticGateway,staticGateway,staticMask);networkReady=Ethernet.localIP()==staticIp;',
  'Ethernet.begin(mac,10000,2000)!=0;',
  'for(size_t i=1;i<pendingCount;i++)pending[i-1]=pending[i];if(pendingCount)pendingCount--;saveQueue();'
])assert.ok(source.includes(text)&&baseline.includes(text),`Preserved operation: ${text}`);
assert.equal((source.match(/delay\(/g)||[]).length,(baseline.match(/delay\(/g)||[]).length,'No added blocking delays');
const ini=readFileSync(path.join(root,'Gate_RFID_Scanner/platformio.ini'),'utf8').replaceAll('\r\n','\n');
assert.equal(ini,execFileSync('git',['show',`${process.argv[2]||'HEAD'}:Gate_RFID_Scanner/platformio.ini`],{cwd:root,encoding:'utf8'}).replaceAll('\r\n','\n'),'PlatformIO unchanged');

// Geometry model of the built-in Adafruit GFX 6x8 fixed-width font at rotation 3.
// This verifies bounds, not physical display rendering or readability.
const specs=[...source.matchAll(/\{"([^"]*)","([^"]*)",Accent::(\w+),Icon::(\w+)\}/g)];
assert.equal(specs.length,29,'All screen specs inspected');
assert.match(source,/pending\[pendingCount\+\+\]=\{id,uid,time,e\["scanMode"\]\|""\}/,'Legacy queue mode remains absent');
assert.match(source,/\{eventId\(\),current,isoTime\(\),SCAN_MODE\}/,'New events are marked at creation');
assert.match(source,/if\(!clockReady\|\|!modeReady\)/,'Compatibility before submission');
function wrap(message,columns){
  const lines=[];
  while(message.length){
    message=message.trimStart();if(!message)break;
    let count=Math.min(message.length,columns);
    if(message[count]&&message[count]!==' '){const space=message.lastIndexOf(' ',count);if(space>0)count=space;}
    lines.push(message.slice(0,count));message=message.slice(count);
  }
  return lines;
}
for(const [,title,message,accent,icon] of specs){
  const width=320,height=240,titleY=height*9/20,messageTop=height*11/20,footerTop=height-28;
  const titleSize=title.length*12<=width-16?2:1;
  assert.ok(title.length*6*titleSize<=width-16,title);
  assert.ok(titleY+8*titleSize<messageTop,title);
  let size=2,lines=wrap(message,Math.floor((width-16)/12));
  if(lines.length>3){size=1;lines=wrap(message,Math.floor((width-16)/6));}
  const lineHeight=8*size+4;
  const top=messageTop+(footerTop-8-messageTop-lines.length*lineHeight)/2;
  assert.ok(lines.length<=4&&top>=messageTop&&top+lines.length*lineHeight<=footerTop-8,`${title}: message height`);
  assert.ok(lines.every(line=>line.length*6*size<=width-16),`${title}: message width`);
  assert.ok(['White','Blue','Green','Yellow','Orange','Red'].includes(accent));
  assert.ok(['Loading','Card','Check','Warning','Cross'].includes(icon));
}
assert.ok('CAVITE STATE UNIVERSITY'.length*12<=304,'Header fits at size 2');
assert.ok(240*3/10-25>34&&240*3/10+25<240*9/20,'Icon clears header and title');
assert.match(source,/if\(screen==visibleScreen\)return;/,'No unchanged full redraw');
assert.match(source,/feedbackMatches\(pending\[0\]\.id\.c_str\(\),latestFeedbackEvent\.c_str\(\)\)/,'Newest event owns feedback');
assert.match(source,/state!=State::RESULT\|\|due\(now,resultUntil\)/,'Current result deadline controls expiry');
console.log(`PASS: ${Object.keys(pins).length} GPIOs, ${preserved.length} protected functions, initialization/queue/duplicate checks, ${specs.length} screen bounds, rotation and brightness. Physical tests still required.`);
