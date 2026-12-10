#pragma once
#include <string.h>

namespace AdminFeedback {
enum class Tone { White, Amber, Blue, Orange, Green, Red };
enum class Icon { Info, Card, Processing, Check, Warning, Cross, Cable, Server, Reader };
struct View { const char *title; const char *detail; Tone tone; Icon icon; bool boot; bool uid; };
inline View view(const char *status, bool confirmed = false) {
    if (!strcmp(status, "Starting scanner") || !strcmp(status, "Starting")) return {"STARTING SYSTEM", "Starting system...", Tone::White, Icon::Processing, true, false};
    if (!strcmp(status, "Open student form") || !strcmp(status, "Start scan in app")) return {"START SCAN IN APP", "Start a capture in the app", Tone::Amber, Icon::Info, false, false};
    if (!strcmp(status, "Tap RFID card")) return {"TAP AN ID", "Ready to scan", Tone::Blue, Icon::Card, false, false};
    if (!strcmp(status, "Checking card")) return {"CHECKING ID", "Please wait...", Tone::Orange, Icon::Processing, false, false};
    if (!strcmp(status, "Card received") && confirmed) return {"ID SCANNED", "Continue in the app", Tone::Green, Icon::Check, false, true};
    if (!strcmp(status, "Card already used")) return {"CARD ALREADY USED", "Please check app", Tone::Orange, Icon::Warning, false, false};
    if (!strcmp(status, "Unsupported card")) return {"UNSUPPORTED CARD", "Please use another ID", Tone::Red, Icon::Cross, false, false};
    if (!strcmp(status, "Reader unavailable")) return {"READER UNAVAILABLE", "Check reader; reset", Tone::Red, Icon::Reader, false, false};
    if (!strcmp(status, "Backend unavailable")) return {"SERVER UNAVAILABLE", "Retrying connection", Tone::Red, Icon::Server, false, false};
    if (!strcmp(status, "No Ethernet link") || !strcmp(status, "Ethernet offline")) return {"ETHERNET OFFLINE", "Check cable and switch", Tone::Amber, Icon::Cable, false, false};
    if (!strcmp(status, "W5500 not detected")) return {"W5500 NOT DETECTED", "Check power and wiring", Tone::Red, Icon::Cable, false, false};
    if (!strcmp(status, "Connecting Ethernet")) return {"CONNECTING ETHERNET", "Requesting DHCP address", Tone::Amber, Icon::Cable, false, false};
    if (!strcmp(status, "No DHCP address")) return {"NO DHCP ADDRESS", "Check router; retrying", Tone::Amber, Icon::Cable, false, false};
    if (!strcmp(status, "DHCP renewal failed")) return {"DHCP RENEWAL FAILED", "Check router; retrying", Tone::Amber, Icon::Cable, false, false};
    if (!strcmp(status, "Configure backend")) return {"CONFIGURE BACKEND", "Check address and key", Tone::Red, Icon::Server, false, false};
    if (!strcmp(status, "Check scanner key")) return {"CHECK SCANNER KEY", "Check device configuration", Tone::Red, Icon::Warning, false, false};
    if (!strcmp(status, "HTTP request rejected")) return {"REQUEST REJECTED", "Please check app", Tone::Red, Icon::Warning, false, false};
    if (!strcmp(status, "Scanner API not found")) return {"API NOT FOUND", "Check backend address", Tone::Red, Icon::Server, false, false};
    if (!strcmp(status, "Start a new scan")) return {"START NEW SCAN", "Request ended; use app", Tone::Amber, Icon::Info, false, false};
    if (!strcmp(status, "Scan request busy")) return {"SCAN REQUEST BUSY", "Please check app", Tone::Orange, Icon::Warning, false, false};
    if (!strcmp(status, "Wait, then retry")) return {"WAIT, THEN RETRY", "Too many requests", Tone::Amber, Icon::Info, false, false};
    if (!strcmp(status, "Invalid API reply")) return {"INVALID API REPLY", "Please check backend", Tone::Red, Icon::Warning, false, false};
    return {"SCAN FAILED", "Please check app", Tone::Red, Icon::Warning, false, false};
}
}
