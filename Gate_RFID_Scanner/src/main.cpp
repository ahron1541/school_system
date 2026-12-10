#include <Arduino.h>
#include <SPI.h>
#include <Ethernet.h>
#include <Preferences.h>
#include <ArduinoJson.h>
#include <Adafruit_GFX.h>
#include <Adafruit_ST7789.h>
#include <Adafruit_NeoPixel.h>
#include <PN532_HSU.h>
#include <PN532.h>
#include <mbedtls/md.h>
#include <esp_system.h>
#include <time.h>

constexpr uint8_t NEOPIXEL_PIN=13, PN532_RX=16, PN532_TX=17, SPI_SCK=18, SPI_MISO=19;
constexpr uint8_t TFT_CS=21, TFT_DC=22, SPI_MOSI=23, BUZZER_PIN=25, W5500_RST=26, W5500_CS=27, TFT_RST=32;
constexpr uint8_t TFT_ROTATION=3; // Also supports rotation 3 without changing layout.
constexpr uint8_t LED_BRIGHTNESS=30;
constexpr bool LED_ORDER_REVERSED=false; // Verify on the enclosure; no wiring change is needed.
constexpr uint32_t RESULT_DISPLAY_MS=2200, NOTICE_DISPLAY_MS=2800, LOADING_FRAME_MS=120;
constexpr size_t QUEUE_CAPACITY=8;
constexpr uint32_t SAME_CARD_COOLDOWN_MS=5000, REQUEST_TIMEOUT_MS=3000;
enum class State {STARTING, NETWORK_CONNECTING, READY, PROCESSING, RESULT, NETWORK_OFFLINE, SERVICE_UNAVAILABLE};
enum class Request {NONE, TIME, SCAN, HEARTBEAT};
constexpr const char *SCAN_MODE="ENTRY_ONLY_V1";
struct Event {String id,uid,occurredAt,scanMode;};
Event pending[QUEUE_CAPACITY]; size_t pendingCount=0;
Preferences settings;
Adafruit_ST7789 tft(TFT_CS,TFT_DC,TFT_RST);
Adafruit_NeoPixel pixels(8,NEOPIXEL_PIN,NEO_GRB+NEO_KHZ800);
PN532_HSU uart(Serial2); PN532 reader(uart);
EthernetClient transport;
byte mac[]={0x02,0x53,0x43,0x41,0x4E,0x02};
IPAddress backend;
IPAddress staticIp,staticGateway,staticMask;
bool staticNetwork=false;
String host,key,deviceId,serialLine,lastUid,latestFeedbackEvent;
enum class Screen {Boot, Ready, Verifying, Granted, Exit, Validation, Assistance,
  Inactive, Unregistered, Semester, Duplicate, Presence, Closed, Delayed, Review,
  Network, Connecting, Server, Authenticating, Authentication, InvalidResponse,
  Timeout, Storage, Reader, Setup, QueueFull, OfflineScan, Address, Compatibility, Count};
enum class Accent {White, Blue, Green, Yellow, Orange, Red};
enum class Icon {Loading, Card, Check, Warning, Cross};
struct ScreenSpec {const char *title,*message;Accent accent;Icon icon;};
const ScreenSpec SCREENS[]={
  {"Starting system...","",Accent::White,Icon::Loading},
  {"TAP YOUR ID","",Accent::Blue,Icon::Card},
  {"CARD DETECTED","Verifying...",Accent::Blue,Icon::Card},
  {"ACCESS GRANTED","Welcome to Cavite State University!",Accent::Green,Icon::Check},
  {"EXIT RECORDED","Thank you!",Accent::Green,Icon::Check},
  {"ACCESS GRANTED","Warning: Student ID is not validated.",Accent::Yellow,Icon::Warning},
  {"ACCESS GRANTED","Please see the Guard for assistance.",Accent::Orange,Icon::Warning},
  {"ACCESS DENIED","Enrollment inactive. Please see the Guard.",Accent::Red,Icon::Cross},
  {"ACCESS DENIED","ID NOT REGISTERED",Accent::Red,Icon::Cross},
  {"SERVICE UNAVAILABLE","Semester not configured. Please see the Guard.",Accent::Red,Icon::Warning},
  {"CARD ALREADY READ","Remove your card.",Accent::Blue,Icon::Card},
  {"CHECK REQUIRED","Please see the Guard.",Accent::Red,Icon::Warning},
  {"CHECK REQUIRED","Outside school hours. Please see the Guard.",Accent::Red,Icon::Warning},
  {"CHECK REQUIRED","Delayed scan. Please see the Guard.",Accent::Red,Icon::Warning},
  {"CHECK REQUIRED","Scan not confirmed. Please see the Guard.",Accent::Red,Icon::Warning},
  {"NETWORK UNAVAILABLE","Ethernet disconnected. Reconnecting...",Accent::Red,Icon::Warning},
  {"CONNECTING ETHERNET","Requesting network address...",Accent::White,Icon::Loading},
  {"SERVER UNAVAILABLE","Please ask the Guard for assistance.",Accent::Red,Icon::Warning},
  {"CHECKING SERVER","Please wait...",Accent::White,Icon::Loading},
  {"DEVICE AUTH ERROR","Please ask the Guard to check scanner setup.",Accent::Red,Icon::Warning},
  {"RESPONSE ERROR","Scan not confirmed. Please see the Guard.",Accent::Red,Icon::Warning},
  {"SERVER TIMEOUT","Retrying. Please see the Guard.",Accent::Red,Icon::Warning},
  {"STORAGE ERROR","Please see the Guard.",Accent::Red,Icon::Warning},
  {"READER UNAVAILABLE","Please see the Guard.",Accent::Red,Icon::Warning},
  {"SETUP REQUIRED","Please ask the Guard to configure scanner.",Accent::Red,Icon::Warning},
  {"QUEUE FULL","Not recorded. Please see the Guard.",Accent::Red,Icon::Warning},
  {"CHECK REQUIRED","Saved for review. Please see the Guard.",Accent::Red,Icon::Warning},
  {"NETWORK SETUP ERROR","No network address. Retrying...",Accent::Red,Icon::Warning},
  {"UPDATE REQUIRED","Entry-only server required. Please see the Guard.",Accent::Red,Icon::Warning}
};
static_assert(sizeof(SCREENS)/sizeof(SCREENS[0])==size_t(Screen::Count),"Every screen needs a specification");
Screen visibleScreen=Screen::Count,networkErrorScreen=Screen::Server;
bool hasBeenReady=false;
uint32_t animationAt=0;
uint8_t loadingStep=0;
uint16_t port=4000;
State state=State::STARTING; Request request=Request::NONE;
String response,requestStamp,requestSignature,nonce;
uint32_t requestStarted=0,retryAt=0,networkAt=0,heartbeatAt=0,readAt=0,beepUntil=0,resultUntil=0,lastSeen=0,lastAccepted=0;
uint32_t previousMillis=0; uint64_t uptime=0,serverBase=0,clockUptime=0;
bool clockReady=false,networkReady=false,readerReady=false,serviceReady=false,storageFault=false,modeReady=false;
int lastLink=-1;
uint32_t linkDrops=0,requestFailures=0;
String lastNetworkError="none";

uint32_t updateTime(){uint32_t now=millis();uptime+=uint32_t(now-previousMillis);previousMillis=now;return now;}
void stopBeep(uint32_t now){if(beepUntil&&static_cast<int32_t>(now-beepUntil)>=0){digitalWrite(BUZZER_PIN,HIGH);beepUntil=0;}}
void networkReport(){
  digitalWrite(TFT_CS,HIGH);
  Serial.printf("[NETWORK] Hardware=%d (3=W5500) Link=%d (1=ON,2=OFF,0=UNKNOWN) Mode=%s Address=%s\n",int(Ethernet.hardwareStatus()),int(Ethernet.linkStatus()),staticNetwork?"STATIC":"DHCP",networkReady?"ready":"not ready");
  Serial.print("[NETWORK] Scanner IP: ");Serial.println(Ethernet.localIP());
  Serial.print("[NETWORK] Gateway: ");Serial.println(Ethernet.gatewayIP());
  Serial.printf("[NETWORK] Link drops=%lu Request failures=%lu Last=%s Pending=%u Free heap=%u\n",static_cast<unsigned long>(linkDrops),static_cast<unsigned long>(requestFailures),lastNetworkError.c_str(),unsigned(pendingCount),unsigned(ESP.getFreeHeap()));
}

String number(uint64_t value) {char buffer[24];snprintf(buffer,sizeof(buffer),"%llu",static_cast<unsigned long long>(value));return String(buffer);}
String hmac(const String &text) {
  unsigned char out[32]; char hex[65];
  mbedtls_md_hmac(mbedtls_md_info_from_type(MBEDTLS_MD_SHA256),reinterpret_cast<const unsigned char*>(key.c_str()),key.length(),reinterpret_cast<const unsigned char*>(text.c_str()),text.length(),out);
  for(int i=0;i<32;i++) snprintf(hex+i*2,3,"%02x",out[i]); return String(hex);
}
String eventId(){char out[33];for(int i=0;i<4;i++)snprintf(out+i*8,9,"%08lx",static_cast<unsigned long>(esp_random()));return String(out);}
uint64_t serverNow(){return serverBase+(uptime-clockUptime);}
String isoTime(){if(!clockReady)return "";uint64_t ms=serverNow();time_t seconds=ms/1000;struct tm parts;gmtime_r(&seconds,&parts);char out[30];strftime(out,sizeof(out),"%Y-%m-%dT%H:%M:%S",&parts);return String(out)+"."+(ms%1000<100?"0":"")+(ms%1000<10?"0":"")+String(static_cast<unsigned long>(ms%1000))+"Z";}
constexpr bool due(uint32_t now,uint32_t target){return static_cast<int32_t>(now-target)>=0;}
uint32_t ipv4Number(const IPAddress &ip){return (uint32_t(ip[0])<<24)|(uint32_t(ip[1])<<16)|(uint32_t(ip[2])<<8)|ip[3];}
bool parseStatic(const String &value,IPAddress &ip,IPAddress &gateway,IPAddress &mask){
  int first=value.indexOf(' '),second=value.indexOf(' ',first+1);
  if(first<1||second<=first+1||value.indexOf(' ',second+1)>=0)return false;
  if(!ip.fromString(value.substring(0,first))||!gateway.fromString(value.substring(first+1,second))||!mask.fromString(value.substring(second+1)))return false;
  uint32_t address=ipv4Number(ip),router=ipv4Number(gateway),netmask=ipv4Number(mask),hosts=~netmask;
  if(netmask==0||hosts<3||(hosts&(hosts+1))!=0)return false;
  if(ip[0]==0||ip[0]==127||ip[0]>=224||gateway[0]==0||gateway[0]==127||gateway[0]>=224)return false;
  return address!=router&&(address&netmask)==(router&netmask)&&(address&hosts)!=0&&(address&hosts)!=hosts&&(router&hosts)!=0&&(router&hosts)!=hosts;
}
void restartNetwork(){
  transport.stop();request=Request::NONE;networkReady=false;serviceReady=false;clockReady=false;
  networkAt=0;retryAt=0;heartbeatAt=0;
  // Keep queued events and their original IDs/timestamps across reconfiguration.
}
bool readCard(uint8_t *uid,uint8_t &length){
  // Validate the PN532 frame before copying; the upstream convenience API trusts its UID length.
  uint8_t command[]={PN532_COMMAND_INLISTPASSIVETARGET,1,PN532_MIFARE_ISO14443A},buffer[64];
  if(uart.writeCommand(command,sizeof(command)))return false;
  int16_t received=uart.readResponse(buffer,sizeof(buffer),30);
  if(received<6||buffer[0]!=1)return false;
  length=buffer[5];if((length!=4&&length!=7&&length!=10)||received<6+length)return false;
  memcpy(uid,buffer+6,length);return true;
}
void beep(uint32_t now,uint32_t duration){digitalWrite(BUZZER_PIN,LOW);beepUntil=now+duration;}
struct Palette {uint16_t tft;uint8_t r,g,b;};
const Palette PALETTE[]={
  {ST77XX_WHITE,45,45,45},{0x04BF,0,0,70},{ST77XX_GREEN,0,90,0},
  {ST77XX_YELLOW,80,60,0},{0xFD20,90,28,0},{ST77XX_RED,80,0,0}
};
struct Layout {
  int width,height,margin,headerHeight,footerTop,footerHeight,iconY,titleY,messageTop;
};
Layout screenLayout(){
  int w=tft.width(),h=tft.height();
  return {w,h,4,30,h-28,24,h*3/10,h*9/20,h*11/20};
}
void textLine(const char *text,int y,uint8_t size,uint16_t color){
  while(size>1&&strlen(text)*6*size>size_t(tft.width()-16))size--;
  tft.setTextSize(size);tft.setTextColor(color);
  int16_t x1,y1;uint16_t w,h;tft.getTextBounds(text,0,0,&x1,&y1,&w,&h);
  tft.setCursor((tft.width()-int(w))/2,y);tft.print(text);
}
int wrapMessage(const char *text,char lines[4][54],int columns){
  int rows=0;columns=min(columns,53);
  while(*text&&rows<4){
    while(*text==' ')text++;
    if(!*text)break;
    int count=min(int(strlen(text)),columns);
    if(text[count]&&text[count]!=' '){int space=count;while(space>0&&text[space]!=' ')space--;if(space>0)count=space;}
    memcpy(lines[rows],text,count);lines[rows][count]='\0';rows++;text+=count;
  }
  return *text?5:rows;
}
void drawMessage(const char *message,const Layout &layout){
  char lines[4][54];uint8_t size=2;
  int rows=wrapMessage(message,lines,(layout.width-16)/(6*size));
  if(rows>3){size=1;rows=wrapMessage(message,lines,(layout.width-16)/6);}
  int lineHeight=8*size+4;
  int y=layout.messageTop+(layout.footerTop-8-layout.messageTop-rows*lineHeight)/2;
  for(int i=0;i<min(rows,4);i++)textLine(lines[i],y+i*lineHeight,size,ST77XX_WHITE);
}
void drawStatusIcon(Icon icon,const Layout &layout,uint16_t color){
  int x=layout.width/2,y=layout.iconY;
  if(icon==Icon::Loading)return;
  if(icon==Icon::Card){
    tft.drawRoundRect(x-36,y-14,51,34,4,color);tft.drawRoundRect(x-35,y-13,49,32,4,color);
    tft.drawFastHLine(x-28,y+10,16,color);
    for(int i=0;i<3;i++){
      int left=x+22+i*7,top=y-16-i*3;
      tft.drawLine(left,top,left+6,y-3,color);tft.drawLine(left+6,y-3,left,y+10+i*3,color);
    }
    return;
  }
  tft.drawCircle(x,y,25,color);tft.drawCircle(x,y,24,color);
  if(icon==Icon::Warning){tft.fillRoundRect(x-3,y-15,6,21,2,color);tft.fillCircle(x,y+14,3,color);return;}
  for(int offset=-1;offset<=1;offset++){
    if(icon==Icon::Check){tft.drawLine(x-13,y+offset,x-3,y+10+offset,color);tft.drawLine(x-3,y+10+offset,x+15,y-12+offset,color);}
    else{tft.drawLine(x-12,y-12+offset,x+12,y+12+offset,color);tft.drawLine(x-12,y+12+offset,x+12,y-12+offset,color);}
  }
}
void showScreen(Screen screen){
  if(screen==visibleScreen)return;
  visibleScreen=screen;const ScreenSpec &spec=SCREENS[size_t(screen)];
  const Palette &color=PALETTE[size_t(spec.accent)];Layout layout=screenLayout();
  pixels.clear();
  if(spec.icon==Icon::Loading){loadingStep=0;animationAt=0;pixels.setPixelColor(LED_ORDER_REVERSED?7:0,pixels.Color(color.r,color.g,color.b));}
  else pixels.fill(pixels.Color(color.r,color.g,color.b));
  pixels.show();
  // All display access is on the main loop, with Ethernet deselected first.
  digitalWrite(W5500_CS,HIGH);tft.fillScreen(ST77XX_BLACK);
  tft.fillRect(layout.margin,layout.margin,layout.width-2*layout.margin,layout.headerHeight,color.tft);
  textLine("CAVITE STATE UNIVERSITY",layout.margin+(layout.headerHeight-16)/2,2,ST77XX_BLACK);
  tft.fillRect(layout.margin,layout.footerTop,layout.width-2*layout.margin,layout.footerHeight,color.tft);
  textLine("IMUS CAMPUS",layout.footerTop+(layout.footerHeight-16)/2,2,ST77XX_BLACK);
  drawStatusIcon(spec.icon,layout,color.tft);textLine(spec.title,layout.titleY,2,color.tft);drawMessage(spec.message,layout);
  digitalWrite(TFT_CS,HIGH);
}
void animationTick(uint32_t now){
  if(visibleScreen==Screen::Count||SCREENS[size_t(visibleScreen)].icon!=Icon::Loading||!due(now,animationAt))return;
  animationAt=now+LOADING_FRAME_MS;loadingStep=loadingStep%8+1;
  pixels.clear();
  for(uint8_t i=0;i<loadingStep;i++)pixels.setPixelColor(LED_ORDER_REVERSED?7-i:i,pixels.Color(45,45,45));
  pixels.show();Layout layout=screenLayout();int width=layout.width*3/4,left=(layout.width-width)/2,y=layout.iconY-7;
  digitalWrite(W5500_CS,HIGH);tft.drawRect(left-1,y-1,width+2,16,ST77XX_WHITE);
  tft.fillRect(left,y,width,14,ST77XX_BLACK);
  // Repeating fill is indeterminate, not a measured completion percentage.
  for(uint8_t i=0;i<loadingStep;i++)tft.fillRect(left+i*(width/8)+1,y+1,width/8-2,12,ST77XX_WHITE);
  digitalWrite(TFT_CS,HIGH);
}
constexpr bool sameText(const char *a,const char *b){return *a==*b&&(!*a||sameText(a+1,b+1));}
constexpr Screen resultScreen(const char *code,const char *movement,bool validation,bool violation,bool unknownNotice){
  return sameText(code,"ENTRY_RECORDED") ?
    (sameText(movement,"ENTRY")&&!validation&&!violation&&!unknownNotice?Screen::Granted:Screen::InvalidResponse) :
    sameText(code,"EXIT_RECORDED") ?
    Screen::InvalidResponse :
    sameText(code,"ENTRY_RECORDED_WITH_NOTICE") ?
    (!sameText(movement,"ENTRY")||unknownNotice?Screen::InvalidResponse:violation?Screen::Assistance:validation?Screen::Validation:Screen::InvalidResponse) :
    !sameText(movement,"")?Screen::InvalidResponse:
    sameText(code,"ENTRY_REJECTED_INACTIVE")?Screen::Inactive:
    sameText(code,"ID_NOT_REGISTERED")?Screen::Unregistered:
    sameText(code,"SEMESTER_NOT_CONFIGURED")?Screen::Semester:
    sameText(code,"DUPLICATE_SCAN")?Screen::Duplicate:
    sameText(code,"PRESENCE_UNKNOWN")?Screen::Presence:
    sameText(code,"SESSION_CLOSED")?Screen::Closed:
    sameText(code,"DELAYED_SCAN_REVIEW")?Screen::Delayed:Screen::Review;
}
constexpr bool feedbackMatches(const char *event,const char *latest){return *latest&&sameText(event,latest);}
constexpr bool resultStatusMatches(Screen screen,const char *status){
  return screen==Screen::Granted||screen==Screen::Exit?sameText(status,"ok"):
    screen==Screen::Validation||screen==Screen::Assistance?sameText(status,"alert"):true;
}
// These checks run at compile time and add no runtime memory or work.
static_assert(resultScreen("ENTRY_RECORDED","ENTRY",false,false,false)==Screen::Granted,"Entry mapping");
static_assert(resultScreen("EXIT_RECORDED","EXIT",false,false,false)==Screen::InvalidResponse,"Entry-only never confirms exit");
static_assert(resultScreen("ENTRY_RECORDED_WITH_NOTICE","ENTRY",true,false,false)==Screen::Validation,"Validation notice");
static_assert(resultScreen("ENTRY_RECORDED_WITH_NOTICE","ENTRY",false,true,false)==Screen::Assistance,"Active notice");
static_assert(resultScreen("ENTRY_RECORDED_WITH_NOTICE","ENTRY",true,true,false)==Screen::Assistance,"Approved orange-first priority");
static_assert(resultScreen("ENTRY_REJECTED_INACTIVE","",true,true,false)==Screen::Inactive,"Denial overrides notices");
static_assert(resultScreen("ID_NOT_REGISTERED","",false,false,false)==Screen::Unregistered,"Unregistered");
static_assert(resultScreen("SEMESTER_NOT_CONFIGURED","",false,false,false)==Screen::Semester,"Configuration is not validation");
static_assert(resultScreen("DUPLICATE_SCAN","",false,false,false)==Screen::Duplicate,"Duplicate");
static_assert(resultScreen("PRESENCE_UNKNOWN","",false,false,false)==Screen::Presence,"Unknown presence");
static_assert(resultScreen("SESSION_CLOSED","",false,false,false)==Screen::Closed,"Closed session");
static_assert(resultScreen("DELAYED_SCAN_REVIEW","",false,false,false)==Screen::Delayed,"Delayed queue");
static_assert(resultScreen("UNSUPPORTED","",false,false,false)==Screen::Review,"Unknown result never grants");
static_assert(resultScreen("ENTRY_RECORDED","EXIT",false,false,false)==Screen::InvalidResponse,"Movement mismatch");
static_assert(resultScreen("EXIT_RECORDED","",false,false,false)==Screen::InvalidResponse,"Missing movement");
static_assert(resultScreen("ENTRY_RECORDED","ENTRY",true,false,false)==Screen::InvalidResponse,"Unexpected notice");
static_assert(resultScreen("ENTRY_RECORDED_WITH_NOTICE","ENTRY",false,false,false)==Screen::InvalidResponse,"Missing notice");
static_assert(resultScreen("ENTRY_RECORDED_WITH_NOTICE","ENTRY",false,false,true)==Screen::InvalidResponse,"Unknown notice");
static_assert(!resultStatusMatches(Screen::Granted,"blocked")&&!resultStatusMatches(Screen::Assistance,"blocked"),"Blocked status cannot grant");
static_assert(resultStatusMatches(Screen::Granted,"ok")&&resultStatusMatches(Screen::Validation,"alert"),"Confirmed status");
static_assert(!resultStatusMatches(Screen::Exit,""),"Missing status cannot confirm movement");
static_assert(!feedbackMatches("Juan","Maria")&&feedbackMatches("Maria","Maria"),"Newest scan owns feedback");
static_assert(!feedbackMatches("restored","")&&!feedbackMatches("old","Pedro"),"Old queue cannot replace new feedback");
static_assert(!due(2200,4000)&&due(4000,4000),"New result retains its own deadline");
static_assert(!due(0xfffffff0u,20)&&due(21,20),"Timer handles millis wrap");
void showResult(Screen screen,uint32_t now){
  state=State::RESULT;
  resultUntil=now+(screen==Screen::Granted||screen==Screen::Exit||screen==Screen::Duplicate?RESULT_DISPLAY_MS:NOTICE_DISPLAY_MS);
  showScreen(screen);
  if(screen!=Screen::Duplicate)beep(now,screen==Screen::Granted||screen==Screen::Exit?55:100);
}
bool saveQueue(){JsonDocument doc;JsonArray events=doc["events"].to<JsonArray>();for(size_t i=0;i<pendingCount;i++){JsonObject e=events.add<JsonObject>();e["id"]=pending[i].id;e["uid"]=pending[i].uid;e["time"]=pending[i].occurredAt;if(pending[i].scanMode.length())e["scanMode"]=pending[i].scanMode;}String encoded;serializeJson(doc,encoded);bool ok=settings.putString("queue",encoded)>0;if(!ok)storageFault=true;return ok;}
bool hexValue(const String &value){for(char c:value)if(!isxdigit(c))return false;return value.length()>0;}
void restoreQueue(){
  JsonDocument doc;String saved=settings.getString("queue","{\"events\":[]}");
  if(saved.length()>3072||deserializeJson(doc,saved)||!doc["events"].is<JsonArray>()||doc["events"].size()>QUEUE_CAPACITY){storageFault=true;return;}
  for(JsonVariant value:doc["events"].as<JsonArray>()){
    JsonObject e=value.as<JsonObject>();String id=e["id"]|"",uid=e["uid"]|"",time=e["time"]|"";
    if(!e["id"].is<String>()||!e["uid"].is<String>()||!e["time"].is<String>()||id.length()!=32||!hexValue(id)||!hexValue(uid)||(uid.length()!=8&&uid.length()!=14&&uid.length()!=20)||(time.length()&&time.length()!=24)){
      pendingCount=0;storageFault=true;return;
    }
    // Missing mode means legacy, never relabel an event generated by older firmware.
    if(!e["scanMode"].isUnbound()&&(!e["scanMode"].is<const char*>()||e["scanMode"].as<String>()!=SCAN_MODE)){pendingCount=0;storageFault=true;return;}
    pending[pendingCount++]={id,uid,time,e["scanMode"]|""};
  }
}
void failed(uint32_t now,const char *reason){
  requestFailures++;lastNetworkError=reason;
  Serial.printf("[NETWORK] Request failed: %s / request=%d / elapsed=%lu ms / pending=%u\n",reason,int(request),request==Request::NONE?0UL:static_cast<unsigned long>(now-requestStarted),unsigned(pendingCount));
  transport.stop();request=Request::NONE;serviceReady=false;state=State::SERVICE_UNAVAILABLE;retryAt=millis()+2000;
  networkErrorScreen=strcmp(reason,"COMPATIBILITY")==0?Screen::Compatibility:strcmp(reason,"AUTHENTICATION")==0?Screen::Authentication:
    strcmp(reason,"RESPONSE_TIMEOUT")==0?Screen::Timeout:
    strcmp(reason,"TCP_CONNECT")==0||strcmp(reason,"HTTP_STATUS")==0?Screen::Server:Screen::InvalidResponse;
  showScreen(networkErrorScreen);
}
void start(Request kind,const String &path,const String &body,uint32_t now){
  if(key.length()!=64||!backend||beepUntil)return;
  digitalWrite(TFT_CS,HIGH);transport.stop();transport.setConnectionTimeout(750);
  requestStamp=kind==Request::TIME?"":number(serverNow());
  requestSignature=hmac("POST\n"+path+"\n"+requestStamp+"\n"+body);
  if(!transport.connect(backend,port)){failed(updateTime(),"TCP_CONNECT");return;}
  String header="POST "+path+" HTTP/1.1\r\nHost: "+host+"\r\nConnection: close\r\nContent-Type: application/json\r\nX-Device-ID: "+deviceId+"\r\nX-Timestamp: "+requestStamp+"\r\nX-Signature: "+requestSignature+"\r\nContent-Length: "+String(body.length())+"\r\n\r\n";
  transport.print(header);transport.print(body);response="";request=kind;requestStarted=updateTime();
}
void finish(uint32_t now){
  int split=response.indexOf("\r\n\r\n");if(split<0){failed(now,"INCOMPLETE_HTTP");return;}
  String headers=response.substring(0,split),body=response.substring(split+4),lower=headers;lower.toLowerCase();
  int status=response.substring(9,12).toInt();int signaturePos=lower.indexOf("x-response-signature: ");
  int signatureEnd=signaturePos<0?-1:headers.indexOf("\r\n",signaturePos);
  String signature=signaturePos<0?"":headers.substring(signaturePos+22,signatureEnd<0?headers.length():signatureEnd);signature.trim();
  if(status==401)clockReady=false;
  if(signature!=hmac(requestStamp+"\n"+requestSignature+"\n"+body)){Serial.printf("[NETWORK] HTTP status: %d\n",status);failed(now,status==401||status==403?"AUTHENTICATION":"RESPONSE_SIGNATURE");return;}
  if(status<200||status>=300){Serial.printf("[NETWORK] HTTP status: %d\n",status);failed(now,status==401||status==403?"AUTHENTICATION":"HTTP_STATUS");return;}
  JsonDocument doc;if(deserializeJson(doc,body)||!doc["success"].is<bool>()||!doc["success"].as<bool>()||!doc["data"].is<JsonObject>()){failed(now,"HTTP_OR_JSON");return;}
  Request completed=request;request=Request::NONE;transport.stop();serviceReady=true;
  if(completed==Request::TIME||completed==Request::HEARTBEAT){
    modeReady=doc["data"]["scanMode"].as<String>()==SCAN_MODE;
    if(!modeReady){clockReady=false;failed(now,"COMPATIBILITY");return;}
  }
  if(completed==Request::TIME){
    if(doc["data"]["nonce"].as<String>()!=nonce||!doc["data"]["unixMs"].is<uint64_t>()){failed(now,"CLOCK_RESPONSE");return;}
    serverBase=doc["data"]["unixMs"].as<uint64_t>();clockUptime=uptime;clockReady=true;serviceReady=false;heartbeatAt=now;return;
  }
  if(completed==Request::SCAN){
    JsonObject result=doc["data"];String code=result["result"]|"";
    // A signed reply acknowledges a legacy retry, but is never fresh access feedback.
    if(pendingCount&&!pending[0].scanMode.length()){
      const bool matchingId=result["eventId"].is<const char*>()&&result["eventId"].as<String>()==pending[0].id;
      const bool cached=result["duplicate"].is<bool>()&&result["duplicate"].as<bool>()&&
        (matchingId||result["eventId"].isUnbound())&&result["status"].is<const char*>()&&result["receivedAt"].is<const char*>();
      const bool reviewed=matchingId&&code=="LEGACY_SCAN_REVIEW"&&result["status"]=="blocked"&&
        !result["eventType"].isUnbound()&&result["eventType"].isNull();
      if(!cached&&!reviewed){failed(now,"LEGACY_EVENT_RESPONSE");return;}
      Serial.println("[GATE] Legacy queued event acknowledged; no fresh access grant.");
      for(size_t i=1;i<pendingCount;i++)pending[i-1]=pending[i];pendingCount--;saveQueue();heartbeatAt=now;return;
    }
    if(result["scanMode"].as<String>()!=SCAN_MODE||result["eventType"]=="EXIT"){modeReady=false;clockReady=false;failed(now,"COMPATIBILITY");return;}
    if(!pendingCount||result["eventId"].as<String>()!=pending[0].id||!code.length()||!result["notices"].is<JsonArray>()||result["eventType"].isUnbound()||(!result["eventType"].isNull()&&!result["eventType"].is<const char*>())){failed(now,"EVENT_RESPONSE");return;}
    bool validation=false,violation=false,unknownNotice=false;
    for(JsonVariant notice:result["notices"].as<JsonArray>()){
      if(notice=="ID_NOT_VALIDATED")validation=true;
      else if(notice=="REPORT_TO_OFFICE")violation=true;
      else unknownNotice=true;
    }
    // Orange-first priority was approved; never infer suspension from these notices.
    Screen screen=resultScreen(code.c_str(),result["eventType"]|"",validation,violation,unknownNotice);
    if(screen==Screen::InvalidResponse||!resultStatusMatches(screen,result["status"]|"")){failed(now,"RESULT_CONTRACT");return;}
    Serial.printf("[GATE] Result=%s / reply=%lu ms / pending=%u\n",code.c_str(),static_cast<unsigned long>(now-requestStarted),unsigned(pendingCount));
    // Older queued/replayed events are processed normally, but cannot label the newest card.
    if(feedbackMatches(pending[0].id.c_str(),latestFeedbackEvent.c_str()))showResult(screen,now);
    for(size_t i=1;i<pendingCount;i++)pending[i-1]=pending[i];if(pendingCount)pendingCount--;saveQueue();
  }
  if(completed==Request::HEARTBEAT&&!doc["data"]["serverTime"].is<const char*>()){failed(now,"HEARTBEAT_RESPONSE");return;}
  heartbeatAt=now+5000;
}
void networkTick(uint32_t now){
  digitalWrite(TFT_CS,HIGH);
  const int link=int(Ethernet.linkStatus());
  if(link!=lastLink){if(lastLink==int(LinkON)&&link!=int(LinkON))linkDrops++;lastLink=link;Serial.printf("[NETWORK] Link=%s / hardware=%d\n",link==int(LinkON)?"ON":link==int(LinkOFF)?"OFF":"UNKNOWN",int(Ethernet.hardwareStatus()));}
  if(link!=int(LinkON)){networkReady=false;serviceReady=false;if(request!=Request::NONE)failed(now,"ETHERNET_LINK_LOST");state=State::NETWORK_OFFLINE;showScreen(Screen::Network);return;}
  if(!networkReady && due(now,networkAt)) {
    if(beepUntil)return;
    state=State::NETWORK_CONNECTING;showScreen(hasBeenReady?Screen::Connecting:Screen::Boot);animationTick(now);
    if(staticNetwork){
      if(staticIp==backend){lastNetworkError="IP_CONFLICT_CONFIG";Serial.println("[NETWORK] Scanner IP must differ from backend IP.");networkAt=now+5000;return;}
      Ethernet.begin(mac,staticIp,staticGateway,staticGateway,staticMask);networkReady=Ethernet.localIP()==staticIp;
    }else networkReady=Ethernet.begin(mac,10000,2000)!=0;
    networkAt=updateTime()+5000;
    if(networkReady){Serial.printf("[NETWORK] %s configured. Scanner IP: ",staticNetwork?"STATIC":"DHCP");Serial.println(Ethernet.localIP());}
    else{lastNetworkError="ADDRESS_FAILED";Serial.println("[NETWORK] Address setup failed; check router LAN/DHCP.");}
    return;
  }
  if(!networkReady)return;
  if(request!=Request::NONE){
    // Drain replies even while feedback is active; avoid a SPI transaction per byte.
    char buffer[128];size_t budget=1024;
    while(transport.available()&&budget){int n=transport.read(reinterpret_cast<uint8_t*>(buffer),min(sizeof(buffer),budget));if(n<=0)break;response.concat(buffer,unsigned(n));budget-=n;if(response.length()>4096){failed(now,"RESPONSE_TOO_LARGE");return;}}
    if(!transport.connected()&&!transport.available()){finish(now);return;}
    if(now-requestStarted>REQUEST_TIMEOUT_MS){failed(now,"RESPONSE_TIMEOUT");return;}return;
  }
  // DHCP maintenance may block, so never run it in the middle of a signed response.
  // Static mode must skip maintain: Ethernet retains its DHCP object after a mode change.
  if(!staticNetwork&&!beepUntil&&due(now,networkAt)){
    uint32_t began=now;int result=Ethernet.maintain();now=updateTime();networkAt=now+1000;
    if(result){Serial.printf("[NETWORK] DHCP maintenance result=%d / elapsed=%lu ms / uptime=%lu s\n",result,static_cast<unsigned long>(now-began),static_cast<unsigned long>(now/1000));}
    // The library does not expose lease expiry. Reacquire conservatively rather than keep an expired address.
    if(result==1||result==3){lastNetworkError="DHCP_MAINTENANCE";networkReady=false;serviceReady=false;return;}
  }
  if(!due(now,retryAt)||beepUntil)return;
  JsonDocument doc;String body;
  if(!clockReady||!modeReady){nonce=eventId();doc["nonce"]=nonce;serializeJson(doc,body);start(Request::TIME,"/api/gate/time",body,now);return;}
  if(pendingCount){Event &event=pending[0];doc["eventId"]=event.id;doc["deviceId"]=deviceId;doc["uid"]=event.uid;if(event.scanMode.length())doc["scanMode"]=event.scanMode;if(event.occurredAt.length())doc["occurredAt"]=event.occurredAt;else doc["occurredAt"]=nullptr;serializeJson(doc,body);start(Request::SCAN,"/api/entry-logs/scan",body,now);return;}
  if(due(now,heartbeatAt)){doc["scanMode"]=SCAN_MODE;doc["state"]=storageFault||!readerReady?"DEGRADED":"ONLINE";serializeJson(doc,body);start(Request::HEARTBEAT,"/api/gate/heartbeat",body,now);}
}
void serialTick(){
  while(Serial.available()){char c=Serial.read();if(c=='\r')continue;if(c!='\n'){if(serialLine.length()<180)serialLine+=c;continue;}String command=serialLine;serialLine="";command.trim();
    if(command.startsWith("backend set ")){String address=command.substring(12);int split=address.indexOf(':');IPAddress candidate;int p=address.substring(split+1).toInt();if(split>0&&candidate.fromString(address.substring(0,split))&&p>0&&p<65536){host=address.substring(0,split);backend=candidate;port=p;settings.putString("host",host);settings.putUShort("port",port);clockReady=false;serviceReady=false;Serial.println("[CONFIG] Backend saved.");}else Serial.println("[CONFIG] Use backend set IPv4:port");}
    else if(command.startsWith("backend key ")){String value=command.substring(12);bool valid=value.length()==64;for(char ch:value)if(!isxdigit(ch))valid=false;if(valid){key=value;settings.putString("key",key);clockReady=false;Serial.println("[CONFIG] Gate key saved (hidden).");}else Serial.println("[CONFIG] Expected 64 hexadecimal characters.");}
    else if(command=="backend show"){Serial.printf("[CONFIG] Backend: %s:%u / Device: %s / Key: %s / Pending: %u\n",host.c_str(),port,deviceId.c_str(),key.length()?"configured":"missing",unsigned(pendingCount));}
    else if(command=="backend check"){clockReady=false;retryAt=0;Serial.println("[NETWORK] Signed connection check requested.");}
    else if(command=="network show")networkReport();
    else if(command.startsWith("network static ")){
      String value=command.substring(15);IPAddress ip,gateway,mask;
      if(!parseStatic(value,ip,gateway,mask)||ip==backend){Serial.println("[CONFIG] Use network static IP GATEWAY MASK; distinct usable addresses on the same subnet are required.");continue;}
      if(settings.putString("network",value)==0){Serial.println("[CONFIG] Save failed; network unchanged.");continue;}
      staticIp=ip;staticGateway=gateway;staticMask=mask;staticNetwork=true;restartNetwork();
      Serial.println("[CONFIG] Static network saved. Ensure this IP is unused and excluded from the router DHCP pool.");
    }
    else if(command=="network dhcp"){
      if(settings.putString("network","dhcp")==0){Serial.println("[CONFIG] Save failed; network unchanged.");continue;}
      staticNetwork=false;restartNetwork();Serial.println("[CONFIG] DHCP mode saved.");
    }
    else Serial.println("[CONFIG] Commands: backend set IPv4:port | backend key KEY | backend show | backend check | network show | network static IP GATEWAY MASK | network dhcp");
  }
}
void setup(){
  Serial.begin(115200);pinMode(BUZZER_PIN,OUTPUT);digitalWrite(BUZZER_PIN,HIGH);response.reserve(4224);
  Serial.printf("[BOOT] Reset reason=%d (brownout=%d)\n",int(esp_reset_reason()),int(ESP_RST_BROWNOUT));
  pinMode(TFT_CS,OUTPUT);pinMode(W5500_CS,OUTPUT);digitalWrite(TFT_CS,HIGH);digitalWrite(W5500_CS,HIGH);
  pixels.begin();pixels.setBrightness(LED_BRIGHTNESS);pixels.clear();pixels.setPixelColor(LED_ORDER_REVERSED?7:0,pixels.Color(45,45,45));pixels.show();
  settings.begin("gate-scanner",false);host=settings.getString("host","");port=settings.getUShort("port",4000);key=settings.getString("key","");deviceId="gate-01";backend.fromString(host);restoreQueue();
  String savedNetwork=settings.getString("network","dhcp");
  staticNetwork=parseStatic(savedNetwork,staticIp,staticGateway,staticMask);
  if(savedNetwork!="dhcp"&&!staticNetwork)Serial.println("[CONFIG] Invalid saved static network; using DHCP.");
  SPI.begin(SPI_SCK,SPI_MISO,SPI_MOSI);tft.init(240,320);tft.setRotation(TFT_ROTATION);tft.setTextWrap(false);showScreen(Screen::Boot);animationTick(millis());
  Serial2.begin(115200,SERIAL_8N1,PN532_RX,PN532_TX);reader.begin();readerReady=reader.getFirmwareVersion()!=0;if(readerReady)reader.SAMConfig();
  pinMode(W5500_RST,OUTPUT);digitalWrite(W5500_RST,LOW);delay(100);digitalWrite(W5500_RST,HIGH);delay(200);
  digitalWrite(TFT_CS,HIGH);Ethernet.init(W5500_CS);Ethernet.begin(mac,IPAddress(0,0,0,0));
  Serial.println("[FIRMWARE] GATE SCANNER v1.4 / ENTRY_ONLY_V1 / rotation 3");Serial.println(readerReady?"[RFID] PN532 ready":"[RFID] PN532 unavailable");
}
void loop(){
  uint32_t now=updateTime();stopBeep(now);
  serialTick();
  networkTick(updateTime());now=updateTime();stopBeep(now);
  if(readerReady&&!storageFault&&!beepUntil&&due(now,readAt)){
    readAt=now+40;uint8_t uid[10],length=0;
    if(readCard(uid,length)){
      now=updateTime();
      char out[21];for(uint8_t i=0;i<length;i++)snprintf(out+i*2,3,"%02X",uid[i]);String current(out);
      bool same=current==lastUid;bool accept=!same || ((now-lastSeen)>800 && (now-lastAccepted)>SAME_CARD_COOLDOWN_MS);lastSeen=now;
      if(accept){lastUid=current;lastAccepted=now;beep(now,35);
        latestFeedbackEvent="";
        if(pendingCount>=QUEUE_CAPACITY){state=State::RESULT;resultUntil=now+NOTICE_DISPLAY_MS;showScreen(Screen::QueueFull);}
        else {pending[pendingCount++]={eventId(),current,isoTime(),SCAN_MODE};latestFeedbackEvent=pending[pendingCount-1].id;if(saveQueue()){state=State::PROCESSING;showScreen(networkReady&&serviceReady&&clockReady&&modeReady?Screen::Verifying:Screen::OfflineScan);}}
      }
    }
  }
  now=updateTime();stopBeep(now);
  if(storageFault)showScreen(Screen::Storage);
  else if(!readerReady)showScreen(Screen::Reader);
  else if(key.length()!=64||!backend)showScreen(Screen::Setup);
  else if(!networkReady)showScreen(lastLink==int(LinkON)?Screen::Address:Screen::Network);
  else if(!serviceReady||!clockReady||!modeReady){
    showScreen(state==State::SERVICE_UNAVAILABLE?networkErrorScreen:hasBeenReady?Screen::Authenticating:Screen::Boot);
  }
  else if(!pendingCount&&request==Request::NONE&&(state!=State::RESULT||due(now,resultUntil))){state=State::READY;hasBeenReady=true;showScreen(Screen::Ready);}
  animationTick(now);
}
