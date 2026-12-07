/*
  MediFlow - Arduino Mega dispenser controller
  --------------------------------------------
  Keypad (4x4) -> PIN -> D1 Mini -> server -> list of slots to dispense.
  Each slot = one helical coil cartridge with a built-in stop switch,
  switched by one relay channel.

  Libraries (Arduino IDE -> Library Manager):
    - Keypad  by Mark Stanley, Alexander Brevig
    - LiquidCrystal (already included with the IDE)

  ---------------- WIRING ----------------
  LCD 16x2 (4-bit mode, no I2C)
    LCD RS  -> Mega 12        LCD E   -> Mega 11
    LCD D4  -> Mega 5         LCD D5  -> Mega 4
    LCD D6  -> Mega 3         LCD D7  -> Mega 2
    LCD VSS, RW, K -> GND     LCD VDD, A -> 5V (A through 220 ohm)
    LCD V0  -> middle pin of a 10k pot (contrast), pot ends to 5V and GND

  Keypad 4x4 (8 wires) 
    Rows 1-4 -> Mega 38, 40, 42, 44
    Cols 1-4 -> Mega 46, 48, 50, 52

  Raspberry Pi Pico (runs the RC522 RFID reader), Mega Serial2
    Pico GP8 -> Mega RX2 (17), direct (3.3V signal is fine for the Mega)
    Pico GND <-> Mega GND (mandatory)

  Relay board (one channel per slot)
    IN1 -> Mega 30 (slot 1)   IN2 -> Mega 32 (slot 2)   IN3 -> Mega 34 (slot 3)
    Relay board VCC -> 5V, GND -> GND
    Motor supply goes THROUGH the relay contacts (COM/NO), NOT through the Mega.

  Buzzer (active) -> Mega 8 and GND

  D1 Mini link (Mega Serial1)
    Mega TX1 (18) -> 1k resistor -> D1 pin D5, and 2k resistor from D5 to GND
                     (this voltage divider drops 5V to ~3.3V; the D1 is NOT 5V safe)
    Mega RX1 (19) <- D1 pin D6   (3.3V signal is fine for the Mega, connect directly)
    GND of Mega <-> GND of D1 Mini  (mandatory)

  ---------------- PROTOCOL (matches the D1 Mini sketch) ----------------
  Mega -> D1:  PIN:25108541        D1 -> Mega:  OK <chemist 0/1> 1:2 3:1
               DONE ok 1:2 3:1                  ERR <reason>
                                                CONFIRMED
               PING                             PONG 1 (server ok) / PONG 0 (server unreachable)
  Lines starting with "#" are debug and are ignored.
  Pico -> Mega:  CARD:99xxxxxx     (sent on to the D1 as PIN:99xxxxxx)
                 RFID:1 / RFID:0   reader status, every 2 s
*/

#include <Keypad.h>
#include <LiquidCrystal.h>

// ===================== SETTINGS - EDIT THESE =====================
const uint8_t NUM_SLOTS = 3;
const uint8_t RELAY_PINS[NUM_SLOTS] = {30, 32, 34};
const bool    RELAY_ACTIVE_LOW = true;     // most relay boards switch ON when the pin goes LOW

// Cartridge timing. A short pulse starts the motor; the cartridge's own switch
// stops it after exactly one rotation (one strip).
const unsigned long START_PULSE_MS = 300;  // short signal to start one strip (increase if it does not start)
const unsigned long FINISH_WAIT_MS = 5000; // wait for the cartridge to finish (4-5 s) before the next pulse

const long LINK_BAUD = 9600;                   // must match MEGA_BAUD in the D1 sketch
const unsigned long REPLY_TIMEOUT_MS = 10000;  // wait this long for the D1 Mini / server
const unsigned long IDLE_CLEAR_MS    = 30000;  // clear half-typed code after 30 s

const uint8_t BUZZER_PIN = 8;

const long RFID_BAUD = 9600;                   // must match LINK_BAUD in the Pico sketch
const unsigned long RFID_TIMEOUT_MS = 7000;    // reader counts as offline after this silence
const unsigned long CARD_WAIT_MS = 15000;  // forget a tapped card if # is not pressed in this time

// Staff test mode: press A, then a slot number (1-8) to run one strip.
// Anyone could use it to get free medicine, so set this to false before real use.
const bool ENABLE_TEST_MODE = false;
// =================================================================

LiquidCrystal lcd(12, 11, 5, 4, 3, 2);   // RS, E, D4, D5, D6, D7

const byte ROWS = 4, COLS = 4;
char keys[ROWS][COLS] = {
  {'1', '2', '3', 'A'},
  {'4', '5', '6', 'B'},
  {'7', '8', '9', 'C'},
  {'*', '0', '#', 'D'}
};
byte rowPins[ROWS] = {38, 40, 42, 44};
byte colPins[COLS] = {46, 48, 50, 52};
Keypad keypad = Keypad(makeKeymap(keys), rowPins, colPins, ROWS, COLS);

String input = "";
String cardCode = "";            // number of the tapped card, waiting for #
unsigned long lastKeyTime = 0;

String rfidLine = "";            // text being received from the Pico
bool rfidOnline = false;
unsigned long lastRfidOk = 0;

// Health of the chain Mega -> D1 Mini -> server, shown on the LCD
enum LinkState { LINK_UNKNOWN, LINK_NO_D1, LINK_SERVER_OFF, LINK_ONLINE };
LinkState linkState = LINK_UNKNOWN;
unsigned long lastPing = 0;
const unsigned long PING_EVERY_MS = 10000;
unsigned long rxBytes = 0;   // every byte ever received from the D1 (0 = the D1 -> Mega wire is dead)

// ---------- relays / motors ----------
void relayWrite(uint8_t slot, bool on) {          // slot is 1..NUM_SLOTS
  if (slot < 1 || slot > NUM_SLOTS) return;
  digitalWrite(RELAY_PINS[slot - 1], (on != RELAY_ACTIVE_LOW) ? HIGH : LOW);
}

// One strip = short start pulse, then wait until the cartridge has finished its rotation.
// For 2 strips this function is called twice, so the second pulse only comes after the wait.
void dispenseOneStrip(uint8_t slot) {
  relayWrite(slot, true);
  delay(START_PULSE_MS);
  relayWrite(slot, false);
  delay(FINISH_WAIT_MS);
}

// ---------- LCD helpers ----------
void show(const String& a, const String& b) {
  lcd.clear();
  lcd.setCursor(0, 0); lcd.print(a.substring(0, 16));
  lcd.setCursor(0, 1); lcd.print(b.substring(0, 16));
  // copy of the screen for the web page (USB): LCD <tab> line 1 <tab> line 2
  Serial.println("LCD\t" + a.substring(0, 16) + "\t" + b.substring(0, 16));
}

String formatCode(const String& d) {              // 25108541 -> 25-10-8541
  String s = "";
  for (unsigned int i = 0; i < d.length(); i++) {
    if (i == 2 || i == 4) s += '-';
    s += d[i];
  }
  return s;
}

String statusTitle() {
  switch (linkState) {
    case LINK_ONLINE:     return "MediFlow ONLINE";
    case LINK_SERVER_OFF: return "MediFlow SRV OFF";
    case LINK_NO_D1:      return "MediFlow NO D1";
    default:              return "MediFlow";
  }
}

void showEntry() {
  if (input.length() == 0) show(statusTitle(), rfidOnline ? "Code+# or Card" : "Enter code + #");
  else                     show("Code  #=OK *=DEL", formatCode(input));
}

void beep(int times, int ms) {
  for (int i = 0; i < times; i++) {
    digitalWrite(BUZZER_PIN, HIGH); delay(ms);
    digitalWrite(BUZZER_PIN, LOW);  delay(ms);
  }
}

void messageThenIdle(const String& a, const String& b, unsigned long ms) {
  show(a, b);
  delay(ms);
  input = "";
  showEntry();
}

// ---------- talking to the D1 Mini ----------
void flushLink() { while (Serial1.available()) { Serial1.read(); rxBytes++; } }

bool readLine(String& out, unsigned long timeoutMs) {
  unsigned long start = millis();
  String buf = "";
  while (millis() - start < timeoutMs) {
    while (Serial1.available()) {
      char c = Serial1.read();
      rxBytes++;
      if (c == '\n' || c == '\r') {
        if (buf.length() > 0) {
          if (buf.charAt(0) == '#') { buf = ""; continue; }   // debug line, skip
          out = buf;
          return true;
        }
      } else if (buf.length() < 100) {
        buf += c;
      }
    }
  }
  return false;
}

// Asks the D1 Mini "are you there, and can you reach the server?"
LinkState pingD1() {
  flushLink();
  Serial1.println("PING");
  String r;
  if (!readLine(r, 800)) {
    Serial.println("# PING: no reply (bytes received from D1 so far: " + String(rxBytes) + ")");
    return LINK_NO_D1;
  }
  Serial.println("# PING reply: " + r);          // nothing came back: wires / D1 sketch / D1 still booting
  if (r.startsWith("PONG 0")) return LINK_SERVER_OFF;  // D1 answered but cannot reach the server
  return LINK_ONLINE;
}

// Sends the result to the server (through the D1). Retries so inventory is not lost.
bool sendDone(const String& line) {
  for (int attempt = 0; attempt < 5; attempt++) {
    flushLink();
    Serial1.println(line);
    String r;
    if (readLine(r, REPLY_TIMEOUT_MS)) {
      if (r.startsWith("CONFIRMED") || r.startsWith("ERR no_pending_code")) return true;  // already saved
    }
    delay(2000);
  }
  return false;
}

String friendlyError(const String& reason) {
  if (reason == "not_found")    return "Wrong code";
  if (reason == "already_used") return "Code already used";
  if (reason == "expired")      return "Code expired";
  if (reason == "locked")       return "Locked. Wait 5min";
  if (reason == "bad_format")   return "Enter 8 digits";
  if (reason == "offline")      return "Server offline";
  if (reason == "card_unknown")    return "Card not linked";
  if (reason == "no_prescription") return "No prescription";
  return reason;
}

// ---------- main flow after a PIN is accepted ----------
void handleOk(const String& reply) {
  // reply: "OK 0 1:2 3:1"
  String rest = reply.substring(2);
  rest.trim();
  int sp = rest.indexOf(' ');
  bool chemist = rest.substring(0, sp < 0 ? rest.length() : sp).toInt() == 1;
  String pairs = (sp < 0) ? "" : rest.substring(sp + 1);

  uint8_t slots[8], qtys[8];
  uint8_t n = 0;
  while (pairs.length() > 0 && n < 8) {
    pairs.trim();
    int next = pairs.indexOf(' ');
    String token = (next < 0) ? pairs : pairs.substring(0, next);
    pairs = (next < 0) ? "" : pairs.substring(next + 1);
    int colon = token.indexOf(':');
    if (colon > 0) {
      int s = token.substring(0, colon).toInt();
      int q = token.substring(colon + 1).toInt();
      if (s >= 1 && s <= NUM_SLOTS && q >= 1) { slots[n] = s; qtys[n] = q; n++; }
    }
  }

  // Dispense every strip
  String doneLine = (n > 0) ? "DONE ok" : "DONE fail";
  for (uint8_t i = 0; i < n; i++) {
    for (uint8_t k = 1; k <= qtys[i]; k++) {
      show("Dispensing...", "Slot " + String(slots[i]) + ": " + String(k) + "/" + String(qtys[i]));
      dispenseOneStrip(slots[i]);
    }
    doneLine += " " + String(slots[i]) + ":" + String(qtys[i]);
  }

  show("Saving...", "Please wait");
  bool saved = sendDone(doneLine);

  if (chemist || n == 0) {
    show("Please visit", "the chemist");
    beep(3, 300);
    delay(5000);
  }
  if (n > 0) {
    show("Collect medicine", saved ? "Thank you!" : "Thanks (call staff)");
    delay(5000);
  }
  input = "";
  showEntry();
}

void submitPin(const String& digits) {
  show("Checking code", "Please wait...");
  flushLink();
  Serial1.println("PIN:" + digits);

  String reply;
  if (!readLine(reply, REPLY_TIMEOUT_MS)) {
    // The D1 Mini never answered. This is a wiring/D1 problem, NOT the server.
    linkState = LINK_NO_D1;
    beep(2, 150);
    messageThenIdle("D1 not replying", "Check wires", 3000);
    return;
  }
  if (reply.startsWith("OK")) {
    handleOk(reply);
  } else if (reply.startsWith("ERR")) {
    beep(2, 150);
    messageThenIdle("Cannot dispense", friendlyError(reply.substring(4)), 3000);
  } else {
    beep(2, 150);
    messageThenIdle("Unexpected reply", reply, 3000);
  }
}

// ---------- talking to the Pico (RFID) ----------
// Throws away anything received while the machine was busy, so an old tap is never used
void flushRfid() {
  while (Serial2.available()) Serial2.read();
  rfidLine = "";
}

bool isCardNumber(const String& s) {
  if (s.length() != 8 || !s.startsWith("99")) return false;
  for (unsigned int i = 0; i < s.length(); i++) if (s[i] < '0' || s[i] > '9') return false;
  return true;
}

// Never waits. Returns a card number when a complete CARD: line has arrived, otherwise ""
String readCard() {
  while (Serial2.available()) {
    char c = Serial2.read();
    if (c == '\n' || c == '\r') {
      String line = rfidLine;
      rfidLine = "";
      if (line == "RFID:1") lastRfidOk = millis();
      if (line.startsWith("CARD:") && isCardNumber(line.substring(5))) {
        lastRfidOk = millis();
        return line.substring(5);
      }
    } else if (rfidLine.length() < 20) {
      rfidLine += c;
    }
  }
  return "";
}

// ---------- staff test mode ----------
void testMode() {
  show("TEST: slot 1-8", "then it runs");
  unsigned long start = millis();
  while (millis() - start < 10000) {
    char k = keypad.getKey();
    if (k >= '1' && k <= '8') {
      uint8_t slot = k - '0';
      show("Testing slot " + String(slot), "Running...");
      dispenseOneStrip(slot);
      break;
    }
    if (k == '*' || k == '#') break;
  }
  input = "";
  showEntry();
}

// ---------- Arduino ----------
void setup() {
  Serial.begin(115200);       // USB debug only
  Serial1.begin(LINK_BAUD);   // link to the D1 Mini (must match the D1 sketch)
  Serial2.begin(RFID_BAUD);   // link from the Pico (RFID reader)

  // Make sure every motor is OFF before pins become outputs
  for (uint8_t i = 0; i < NUM_SLOTS; i++) {
    digitalWrite(RELAY_PINS[i], RELAY_ACTIVE_LOW ? HIGH : LOW);
    pinMode(RELAY_PINS[i], OUTPUT);
  }
  pinMode(BUZZER_PIN, OUTPUT);
  digitalWrite(BUZZER_PIN, LOW);

  lcd.begin(16, 2);
  show("MediFlow", "Starting...");
  Serial.println("# MediFlow Mega started");
  beep(1, 100);

  // Link self-test. The D1 Mini needs up to ~20 s to join WiFi after power-on, so keep trying.
  show("Connecting to", "gateway (D1)...");
  unsigned long t0 = millis();
  while (millis() - t0 < 30000) {
    linkState = pingD1();
    if (linkState != LINK_NO_D1) break;
    delay(500);
  }
  if (linkState == LINK_NO_D1) {
    show("D1 NO REPLY", "Check wires");
    beep(3, 200);
    delay(2000);
    // rx = 0     -> the D1 -> Mega wire (D6 -> pin 19) or GND is dead, or the D1 has the old sketch
    // rx > 0     -> bytes arrive but are garbage: baud rate mismatch or bad voltage/GND
    show("Bytes from D1:", String(rxBytes));
    delay(3000);
  } else {
    show("D1 link OK", linkState == LINK_ONLINE ? "Server OK" : "Server OFFLINE");
  }
  delay(2000);
  lastPing = millis();
  flushRfid();
  showEntry();
}

void loop() {
  // a tapped card replaces anything typed so far
  String tapped = readCard();
  if (tapped.length() > 0) {
    input = "";
    cardCode = tapped;
    lastKeyTime = millis();
    beep(1, 100);
    show("Card " + cardCode, "#=Get  *=Cancel");
  }

  char k = keypad.getKey();

  if (k) {
    lastKeyTime = millis();
    if (cardCode.length() > 0) {                  // a card is waiting
      if (k == '#') {
        String code = cardCode;
        cardCode = "";
        submitPin(code);
        flushRfid();
      } else if (k == '*') {
        cardCode = "";
        showEntry();
      } else if (k >= '0' && k <= '9') {          // typing a code instead
        cardCode = "";
        input = String(k);
        showEntry();
      }
    } else if (k >= '0' && k <= '9') {
      if (input.length() < 8) input += k;
      showEntry();
    } else if (k == '*') {
      if (input.length() > 0) input.remove(input.length() - 1);
      showEntry();
    } else if (k == '#') {
      if (input.length() != 8) {
        beep(1, 100);
        messageThenIdle("Code needs", "8 digits", 1500);
      } else if (input.startsWith("99")) {        // card numbers cannot be typed
        beep(2, 150);
        messageThenIdle("Cannot dispense", "Wrong code", 3000);
      } else {
        submitPin(input);
        flushRfid();
      }
    } else if (k == 'A' && ENABLE_TEST_MODE) {
      testMode();
      flushRfid();
    }
  }

  // show "Card" on the idle screen only while the RFID reader is reporting
  bool online = lastRfidOk > 0 && millis() - lastRfidOk < RFID_TIMEOUT_MS;
  if (online != rfidOnline) {
    rfidOnline = online;
    if (input.length() == 0 && cardCode.length() == 0) showEntry();
  }

  // quietly re-check the D1 / server link while nobody is using the machine
  if (input.length() == 0 && cardCode.length() == 0 && millis() - lastPing > PING_EVERY_MS) {
    lastPing = millis();
    LinkState now = pingD1();
    if (now != linkState) { linkState = now; showEntry(); }
  }

  // forget a half-typed code or an unused card
  bool codeIdle = input.length() > 0 && millis() - lastKeyTime > IDLE_CLEAR_MS;
  bool cardIdle = cardCode.length() > 0 && millis() - lastKeyTime > CARD_WAIT_MS;
  if (codeIdle || cardIdle) {
    input = "";
    cardCode = "";
    showEntry();
  }
}
