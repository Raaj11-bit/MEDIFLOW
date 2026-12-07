/*
  MediFlow - D1 Mini (ESP8266) gateway
  ------------------------------------
  Joins the router WiFi, tells the server "I'm alive" every 5 s,
  and relays PIN checks between the Pico/Mega and the server.

  Libraries needed (Arduino IDE -> Library Manager):
    - ArduinoJson  by Benoit Blanchon (version 7.x)
  Board: ESP8266 core -> "LOLIN(WEMOS) D1 R2 & mini"

  ---- Line protocol on the "link" (one command per line) ----
  Pico/Mega -> D1 Mini
    PIN:25101234               patient typed the code (dashes optional)
    DONE ok 1:2 3:1            dispensing finished: result, then slot:qty pairs
                               result = ok | fail
  D1 Mini -> Pico/Mega
    OK <chemist 0/1> 1:2 3:1   code accepted; dispense these slot:qty pairs
                               chemist=1 means something is missing -> tell patient to see chemist
    ERR <reason>               not_found | already_used | expired | locked | bad_format | offline
    CONFIRMED                  server saved the dispense result
    PONG <server 0/1>          answer to PING (link check; 1 = server reachable)
  Lines starting with "# " are debug messages and are only sent to USB.

  The D1 Mini listens on TWO links at once and answers on the one that asked:
    - Arduino Mega on pins D5 (RX) and D6 (TX), 9600 baud
    - USB Serial Monitor (115200 baud, line ending "Newline") for typing test commands
  Wire the Mega to D5/D6, NOT to the pins labelled TX/RX on the board.
*/

#include <ESP8266WiFi.h>
#include <ESP8266HTTPClient.h>
#include <WiFiClient.h>
#include <ArduinoJson.h>

// ===================== SETTINGS - EDIT THESE =====================
const char* WIFI_SSID     = "mediflow";
const char* WIFI_PASSWORD = "12345678";        // must match your router (8+ characters)

const char* SERVER_HOST   = "192.168.4.10";    // fixed IP of the master PC on the mediflow hotspot board
const int   SERVER_PORT   = 3000;

const char* MACHINE_ID    = "M1";              // must be unique per dispenser
const char* DEVICE_KEY    = "mediflow-device-key";  // same as DEVICE_KEY in server config.js

const unsigned long HEARTBEAT_MS = 5000;       // server treats a machine as online for 20 s
// =================================================================

// ---- Links to the Arduino Mega (and USB for testing) ----
#include <SoftwareSerial.h>
SoftwareSerial megaSerial(D5, D6);   // RX = D5, TX = D6
const long MEGA_BAUD = 9600;         // must match Serial1.begin() on the Mega
Stream* replyTo = &Serial;           // where the answer to the current command goes

unsigned long lastBeat = 0;
unsigned long lastStatus = 0;
unsigned long lastReconnect = 0;
unsigned long megaBytes = 0;   // every byte received from the Mega (0 = nothing ever arrived = wiring)
bool serverOk = false;
String lineBuf;
String pendingCode = "";   // code that was verified and is waiting for DONE

// ---------- helpers ----------
void debug(const String& s) { Serial.println("# " + s); }

// Shows garbage bytes safely in the Serial Monitor
String printable(const String& s) {
  String o = "";
  for (unsigned int i = 0; i < s.length(); i++) {
    char c = s[i];
    o += (c >= 32 && c <= 126) ? c : '?';
  }
  return o;
}

void ledShow(bool on) {              // D1 Mini LED is active LOW
  digitalWrite(LED_BUILTIN, on ? LOW : HIGH);
}

// POST JSON to the server. Returns HTTP status (or negative on network error).
int postJson(const char* path, const String& body, String& response) {
  WiFiClient client;
  HTTPClient http;
  String url = String("http://") + SERVER_HOST + ":" + SERVER_PORT + path;
  if (!http.begin(client, url)) return -1;
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-device-key", DEVICE_KEY);
  http.setTimeout(5000);
  int status = http.POST(body);
  if (status > 0) response = http.getString();
  http.end();
  return status;
}

String onlyDigits(const String& s) {
  String d = "";
  for (unsigned int i = 0; i < s.length(); i++) if (isDigit(s[i])) d += s[i];
  return d;
}

// ---------- WiFi ----------
void connectWifi() {
  debug(String("Connecting to WiFi: ") + WIFI_SSID);
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < 20000) {
    delay(300);
    digitalWrite(LED_BUILTIN, !digitalRead(LED_BUILTIN));  // blink while connecting
  }
  if (WiFi.status() == WL_CONNECTED) {
    debug("WiFi connected. My IP: " + WiFi.localIP().toString());
  } else {
    debug("WiFi FAILED. Check name/password, and that the router uses 2.4 GHz.");
  }
}

// ---------- server calls ----------
void sendHeartbeat() {
  if (WiFi.status() != WL_CONNECTED) { serverOk = false; ledShow(false); return; }
  String body = String("{\"machineId\":\"") + MACHINE_ID + "\"}";
  String resp;
  int status = postJson("/api/dispenser/heartbeat", body, resp);
  bool ok = (status == 200);
  static bool firstBeat = true;   // always report the first result, even if it is a failure
  if (ok != serverOk || firstBeat) {
    debug(ok ? "Server reachable" : "Server NOT reachable at " + String(SERVER_HOST) + ":" + String(SERVER_PORT) + " (code " + String(status) + ")");
  }
  firstBeat = false;
  serverOk = ok;
  ledShow(serverOk);      // LED on = WiFi + server both fine
}

void handlePin(const String& raw) {
  String digits = onlyDigits(raw);
  String body = String("{\"machineId\":\"") + MACHINE_ID + "\",\"code\":\"" + digits + "\"}";
  String resp;
  int status = postJson("/api/dispenser/verify", body, resp);

  if (status <= 0) { replyTo->println("ERR offline"); return; }

  JsonDocument doc;
  if (deserializeJson(doc, resp)) { replyTo->println("ERR bad_response"); return; }

  if (!doc["ok"].as<bool>()) {
    String reason = doc["reason"] | "unknown";
    replyTo->println("ERR " + reason);
    return;
  }

  bool chemist = doc["needsChemist"].as<bool>();
  String out = String("OK ") + (chemist ? "1" : "0");
  for (JsonObject item : doc["items"].as<JsonArray>()) {
    // only items that exist in this machine and have enough stock
    if (item["available"].as<bool>() && !item["slot"].isNull()) {
      out += " " + String(item["slot"].as<int>()) + ":" + String(item["qty"].as<int>());
    }
  }
  pendingCode = digits;     // remember which code is being dispensed
  replyTo->println(out);
}

void handleDone(const String& line) {
  if (pendingCode == "") { replyTo->println("ERR no_pending_code"); return; }

  // line looks like: DONE ok 1:2 3:1
  String rest = line.substring(5);
  rest.trim();
  int sp = rest.indexOf(' ');
  String result = (sp < 0) ? rest : rest.substring(0, sp);
  String pairs  = (sp < 0) ? "" : rest.substring(sp + 1);
  if (result != "ok") result = "fail";

  String arr = "[";
  bool first = true;
  while (pairs.length() > 0) {
    pairs.trim();
    int next = pairs.indexOf(' ');
    String token = (next < 0) ? pairs : pairs.substring(0, next);
    pairs = (next < 0) ? "" : pairs.substring(next + 1);
    int colon = token.indexOf(':');
    if (colon > 0) {
      if (!first) arr += ",";
      arr += "{\"slot\":" + String(token.substring(0, colon).toInt()) +
             ",\"qty\":"  + String(token.substring(colon + 1).toInt()) + "}";
      first = false;
    }
  }
  arr += "]";

  String body = String("{\"machineId\":\"") + MACHINE_ID + "\",\"code\":\"" + pendingCode +
                "\",\"result\":\"" + result + "\",\"dispensed\":" + arr + "}";
  String resp;
  int status = postJson("/api/dispenser/confirm", body, resp);
  if (status == 200) { replyTo->println("CONFIRMED"); pendingCode = ""; }
  else               { replyTo->println("ERR confirm_failed"); debug("confirm HTTP " + String(status) + " " + resp); }
}

// ---------- reading lines from the Pico / Serial Monitor ----------
void handleLine(String line) {
  line.trim();
  if (line.length() == 0 || line.startsWith("#")) return;
  if (line.startsWith("PIN:"))        handlePin(line.substring(4));
  else if (line.startsWith("DONE "))  handleDone(line);
  else if (line == "PING")            replyTo->println(String("PONG ") + ((serverOk && WiFi.status() == WL_CONNECTED) ? "1" : "0"));
  else                                replyTo->println("ERR unknown_command");
}

String lineBufUsb;

// Reads one port; any command found is answered on that same port.
void pump(Stream& port, String& buf, bool fromMega) {
  while (port.available()) {
    char c = port.read();
    if (fromMega) megaBytes++;
    if (c == '\n' || c == '\r') {
      if (buf.length() > 0) {
        if (fromMega) debug("from Mega: " + printable(buf));
        replyTo = &port;
        handleLine(buf);
        buf = "";
      }
    } else if (buf.length() < 120) {
      buf += c;
    }
  }
}

void readLink() {
  pump(megaSerial, lineBuf, true);    // Arduino Mega
  pump(Serial, lineBufUsb, false);    // USB Serial Monitor
}

// ---------- main ----------
void setup() {
  Serial.begin(115200);
  megaSerial.begin(MEGA_BAUD);
  pinMode(LED_BUILTIN, OUTPUT);
  ledShow(false);
  delay(500);
  debug("MediFlow D1 Mini starting, machine " + String(MACHINE_ID));
  connectWifi();
  sendHeartbeat();
}

void loop() {
  readLink();

  if (millis() - lastBeat >= HEARTBEAT_MS) {
    lastBeat = millis();
    sendHeartbeat();
  }

  // WiFi dropped: ask for a reconnect at most every 15 s (not hundreds of times per second)
  if (WiFi.status() != WL_CONNECTED && millis() - lastReconnect > 15000) {
    lastReconnect = millis();
    debug("WiFi lost, reconnecting...");
    WiFi.reconnect();
  }

  // One status line every 10 s: tells you at a glance what is working
  if (millis() - lastStatus > 10000) {
    lastStatus = millis();
    debug(String("status: wifi=") + (WiFi.status() == WL_CONNECTED ? "OK" : "DOWN") +
          " server=" + (serverOk ? "OK" : "DOWN") +
          " mega_bytes_received=" + String(megaBytes));
  }
  delay(2);
}
