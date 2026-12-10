#include <Arduino.h>
#include <SPI.h>
#include <Ethernet.h>
#include <Adafruit_GFX.h>
#include <Adafruit_ST7789.h>
#include <Adafruit_NeoPixel.h>
#include <PN532_HSU.h>
#include <PN532.h>
#include "network/BackendSettings.h"
#include "network/AdminScannerClient.h"
#include "AdminFeedback.h"

// Authoritative Scanner 1 wiring: PN532 UART, TFT/W5500 shared SPI.
#define PN532_RX 16
#define PN532_TX 17
#define TFT_CS 21
#define TFT_DC 22
#define TFT_RST 32
#define SPI_SCK 18
#define SPI_MISO 19
#define SPI_MOSI 23
#define BUZZER_PIN 25
#define W5500_RST 26
#define W5500_CS 27
#define NEOPIXEL_PIN 13

PN532_HSU pn532hsu(Serial2, PN532_RX, PN532_TX);
PN532 nfc(pn532hsu);
Adafruit_ST7789 tft(&SPI, TFT_CS, TFT_DC, TFT_RST);
Adafruit_NeoPixel pixels(8, NEOPIXEL_PIN, NEO_GRB + NEO_KHZ800);
byte scannerMac[] = { 0x02, 0x53, 0x43, 0x41, 0x4E, 0x01 };
bool ethernetReady = false, readerReady = false;
unsigned long lastNetworkAttempt = 0, lastSeen = 0, feedbackUntil = 0, beepUntil = 0;
String lastUID, lastScreen;
bool bootAnimation = false;
uint8_t bootStep = 0, beepPhase = 0;
unsigned long lastBootFrame = 0;
const char *networkTitle = "Ethernet offline";
const char *networkDetail = "Check Ethernet cable";

void leds(uint8_t r, uint8_t g, uint8_t b) {
    pixels.fill(pixels.Color(r, g, b)); pixels.show();
}
void beep(bool success) { beepPhase = success ? 1 : 3; digitalWrite(BUZZER_PIN, LOW); beepUntil = millis() + 80; }
void tickBeep() {
    if (!beepPhase || static_cast<int32_t>(millis() - beepUntil) < 0) return;
    --beepPhase;
    digitalWrite(BUZZER_PIN, beepPhase == 1 ? LOW : HIGH);
    beepUntil = beepPhase ? millis() + 80 : 0;
}
void line(const String &text, int y, uint8_t size, uint16_t color) {
    int16_t x1, y1; uint16_t w, h;
    do {
        tft.setTextSize(size); tft.getTextBounds(text, 0, y, &x1, &y1, &w, &h);
        if (w <= tft.width() - 24 || size == 1) break;
        --size;
    } while (true);
    tft.setTextColor(color); tft.setCursor((tft.width() - w) / 2, y); tft.print(text);
}
uint16_t accent(AdminFeedback::Tone tone) {
    using AdminFeedback::Tone;
    switch (tone) {
        case Tone::White: return ST77XX_WHITE;
        case Tone::Amber: return ST77XX_YELLOW;
        case Tone::Blue: return 0x04FF;
        case Tone::Orange: return 0xFD20;
        case Tone::Green: return ST77XX_GREEN;
        default: return ST77XX_RED;
    }
}
void feedbackLeds(AdminFeedback::Tone tone) {
    using AdminFeedback::Tone;
    switch (tone) {
        case Tone::White: leds(80,80,80); break;
        case Tone::Amber: leds(50,25,0); break;
        case Tone::Blue: leds(0,40,90); break;
        case Tone::Orange: leds(90,35,0); break;
        case Tone::Green: leds(0,90,0); break;
        case Tone::Red: leds(90,0,0); break;
    }
}
void icon(AdminFeedback::Icon kind, uint16_t color) {
    using AdminFeedback::Icon;
    const int x = tft.width()/2, y = 74;
    if (kind == Icon::Processing) {
        for (int i=-1; i<=1; ++i) tft.fillCircle(x+i*19,y,5,color);
    } else if (kind == Icon::Card || kind == Icon::Reader) {
        tft.drawRoundRect(x-35,y-15,48,32,4,ST77XX_WHITE);
        for (int i=0;i<3;++i) {
            tft.drawLine(x+20+i*7,y-21-i*5,x+24+i*7,y-10,ST77XX_WHITE);
            tft.drawLine(x+24+i*7,y-10,x+24+i*7,y+6,ST77XX_WHITE);
        }
        if (kind == Icon::Reader) { tft.drawLine(x+17,y+8,x+33,y+24,color);tft.drawLine(x+33,y+8,x+17,y+24,color); }
    } else if (kind == Icon::Server || kind == Icon::Cable) {
        tft.drawRoundRect(x-30,y-24,60,44,4,ST77XX_WHITE);
        if (kind == Icon::Server) {tft.drawFastHLine(x-29,y-3,58,ST77XX_WHITE);tft.fillCircle(x-20,y-13,2,ST77XX_WHITE);}
        else {tft.drawRect(x-17,y-13,34,19,ST77XX_WHITE);for(int i=0;i<4;++i)tft.drawFastVLine(x-12+i*8,y-12,7,ST77XX_WHITE);}
        tft.fillCircle(x+24,y+16,12,ST77XX_BLACK);
        tft.drawLine(x+17,y+9,x+31,y+23,color);tft.drawLine(x+31,y+9,x+17,y+23,color);
    } else {
        tft.drawCircle(x,y,28,color);tft.drawCircle(x,y,27,color);
        if (kind == Icon::Check) {for(int i=0;i<3;++i){tft.drawLine(x-15,y+i,x-4,y+11+i,color);tft.drawLine(x-4,y+11+i,x+17,y-13+i,color);}}
        else if (kind == Icon::Cross) {for(int i=0;i<3;++i){tft.drawLine(x-13,y-13+i,x+13,y+13+i,color);tft.drawLine(x+13,y-13+i,x-13,y+13+i,color);}}
        else if (kind == Icon::Info) {tft.fillCircle(x,y-13,3,color);tft.fillRect(x-2,y-4,5,21,color);}
        else {tft.fillRect(x-2,y-16,5,22,color);tft.fillCircle(x,y+15,3,color);}
    }
}
void tickBoot() {
    if (!bootAnimation || millis()-lastBootFrame < 120) return;
    lastBootFrame = millis(); bootStep = (bootStep+1)%9;
    pixels.clear();
    for(uint8_t i=0;i<bootStep;++i) pixels.setPixelColor(i,pixels.Color(80,80,80));
    pixels.show();
    const int width=tft.width()-48;
    tft.fillRect(25,151,width-2,16,ST77XX_BLACK);
    if(bootStep) tft.fillRect(25,151,(width-2)*bootStep/8,16,ST77XX_WHITE);
}
// Service feedback during the existing hardware-settle waits; library calls remain synchronous.
void startupWait(unsigned long duration) {
    const unsigned long started=millis();
    while(millis()-started<duration) { tickBoot(); yield(); }
}
void instruction(const String &text) {
    const int columns=(tft.width()-24)/12;
    if (text.length() <= static_cast<unsigned>(columns)) { line(text,159,2,ST77XX_WHITE); return; }
    int split=text.lastIndexOf(' ',columns);
    if(split<1) split=columns;
    line(text.substring(0,split),151,2,ST77XX_WHITE);
    line(text.substring(split+(text[split]==' '?1:0)),175,2,ST77XX_WHITE);
}
void screen(const String &title, const String &detail = "", const String &uid = "", bool confirmed = false) {
    const auto view=AdminFeedback::view(title.c_str(),confirmed);
    const uint16_t color=accent(view.tone);
    String signature = title + "|" + detail + "|" + uid + "|" + String(color) + (confirmed ? "1" : "0");
    if (signature == lastScreen) return;
    lastScreen = signature;
    bootAnimation=view.boot;
    feedbackLeds(view.tone);
    tft.fillScreen(ST77XX_BLACK);
    if(view.boot) {
        line("CAVITE STATE",43,2,ST77XX_WHITE);line("UNIVERSITY",67,2,ST77XX_WHITE);
        line("IMUS CAMPUS",103,2,ST77XX_WHITE);
        tft.drawRect(24,150,tft.width()-48,18,ST77XX_WHITE);
        line(view.detail,185,2,ST77XX_WHITE);lastBootFrame=millis()-120;tickBoot();
    } else {
        tft.fillRect(0,0,tft.width(),30,color);
        tft.fillRect(0,tft.height()-28,tft.width(),28,color);
        line("CAVITE STATE UNIVERSITY",7,2,ST77XX_BLACK);
        line("IMUS CAMPUS",tft.height()-22,2,ST77XX_BLACK);
        icon(view.icon,view.tone==AdminFeedback::Tone::Blue?ST77XX_WHITE:color);
        line(view.title,116,2,view.tone==AdminFeedback::Tone::Blue?ST77XX_WHITE:color);
        if(view.uid && !uid.isEmpty()) {
            line("UID",145,1,0xBDF7);line(uid,160,2,ST77XX_WHITE);
            line(view.detail,190,1,0xBDF7);
        } else instruction(view.detail);
    }
    Serial.print("[SCANNER] "); Serial.println(title);
}
void network() {
    if (Ethernet.hardwareStatus() == EthernetNoHardware) {
        networkTitle = "W5500 not detected";
        networkDetail = "Check power and SPI wiring";
        ethernetReady = false; return;
    }
    if (Ethernet.linkStatus() != LinkON) {
        networkTitle = "No Ethernet link";
        networkDetail = "Check cable and switch port";
        ethernetReady = false; return;
    }
    if (ethernetReady) {
        int result = Ethernet.maintain();
        if (result == 1 || result == 3) {
            ethernetReady = false;
            networkTitle = "DHCP renewal failed";
            networkDetail = "Check router; retrying";
        }
        return;
    }
    if (millis() - lastNetworkAttempt < 10000) return;
    lastNetworkAttempt = millis();
    screen("Connecting Ethernet", "Requesting DHCP address");
    // Allow the router time for both DHCP offer and acknowledgement.
    ethernetReady = Ethernet.begin(scannerMac, 10000, 2000) != 0;
    lastNetworkAttempt = millis();
    networkTitle = "No DHCP address";
    networkDetail = "Check router LAN / DHCP";
    Serial.println(ethernetReady ? "[NETWORK] DHCP connected" : "[NETWORK] DHCP failed; will retry");
    if (ethernetReady) {
        Serial.print("[NETWORK] Scanner IP: "); Serial.println(Ethernet.localIP());
    }
}
void setup() {
    Serial.begin(115200); delay(1000);
    Serial.println("[FIRMWARE] ADMIN SCANNER 1 / CAPTURE UI v0.5");
    BackendSettings::begin();
    pinMode(BUZZER_PIN, OUTPUT); digitalWrite(BUZZER_PIN, HIGH);
    pixels.begin(); pixels.setBrightness(30); leds(80, 80, 80);
    pinMode(TFT_CS, OUTPUT); pinMode(W5500_CS, OUTPUT);
    digitalWrite(TFT_CS, HIGH); digitalWrite(W5500_CS, HIGH);
    SPI.begin(SPI_SCK, SPI_MISO, SPI_MOSI);
    tft.init(240, 320); tft.setRotation(3); tft.setTextWrap(false);
    screen("Starting scanner");
    nfc.begin(); readerReady = nfc.getFirmwareVersion() != 0;
    if (readerReady) { nfc.SAMConfig(); nfc.setPassiveActivationRetries(0x01); }
    Serial.println(readerReady ? "[RFID] PN532 ready" : "[RFID] PN532 unavailable; check wiring and reset");
    pinMode(W5500_RST, OUTPUT); digitalWrite(W5500_RST, LOW); startupWait(100);
    digitalWrite(W5500_RST, HIGH); startupWait(500);
    Ethernet.init(W5500_CS);
    Ethernet.begin(scannerMac, IPAddress(0,0,0,0)); startupWait(300);
    lastNetworkAttempt = millis() - 10000;
    network();
}
void loop() {
    tickBeep(); tickBoot();
    // Finish the short sound before entering a potentially blocking network call.
    if (beepPhase) { yield(); return; }
    BackendSettings::poll(ethernetReady);
    network();
    if (feedbackUntil && static_cast<int32_t>(millis() - feedbackUntil) < 0) { delay(2); return; }
    feedbackUntil = 0;
    AdminScannerClient::poll(ethernetReady);
    if (!ethernetReady) {
        screen(networkTitle, networkDetail);
        delay(20); return;
    }
    if (!readerReady) { screen("Reader unavailable", "Check PN532 wiring; reset"); delay(20); return; }
    const bool waiting = AdminScannerClient::waiting();
    screen(AdminScannerClient::status(), waiting ? "Hold one card near the reader" : "Students > Scan card");
    // Upstream copies its byte-sized reported length; validate before using it.
    uint8_t uid[255] = {}, length = 0;
    if (!nfc.readPassiveTargetID(PN532_MIFARE_ISO14443A, uid, &length, 500)) return;
    if (length != 4 && length != 7 && length != 10) { screen("Unsupported card"); feedbackUntil = millis()+1800; return; }
    String value;
    for (uint8_t i = 0; i < length; ++i) { if (uid[i] < 16) value += '0'; value += String(uid[i], HEX); }
    value.toUpperCase();
    const bool repeated = value == lastUID && millis() - lastSeen < 3000;
    lastUID = value; lastSeen = millis();
    if (repeated) return;
    screen("Checking card", "Waiting for backend", value);
    bool received = AdminScannerClient::submit(value);
    screen(AdminScannerClient::status(), received ? "Review and save in the app" : "Check the admin application", value, received);
    beep(received); feedbackUntil = millis() + 2000;
}
