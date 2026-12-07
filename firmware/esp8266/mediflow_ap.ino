/*
  MediFlow - WiFi hotspot D1 Mini (replaces a router)
  ---------------------------------------------------
  This board does nothing except host the WiFi network "mediflow".
  The master PC, doctor/staff devices and the dispenser D1 Mini all join it.

  Network it creates:
    Name      : mediflow
    Password  : (set below, 8+ characters)
    This board: 192.168.4.1
    Clients   : get 192.168.4.x automatically (DHCP)
    Master PC : set a FIXED IP 192.168.4.10 on the PC (see instructions)

  Board: ESP8266 core -> "LOLIN(WEMOS) D1 R2 & mini". No extra libraries.
  LED: blinks once per second; stays on while at least one device is connected.
*/

#include <ESP8266WiFi.h>

// ===================== SETTINGS =====================
const char* AP_SSID     = "mediflow";
const char* AP_PASSWORD = "12345678";   // 8 to 63 characters (WPA2 rejects shorter)
const int   AP_CHANNEL  = 6;            // 1, 6 or 11 are the cleanest; try another if signal is noisy
const int   AP_MAX_CLIENTS = 6;         // ESP8266 hard limit is 8; fewer is more stable
// ====================================================

IPAddress apIP(192, 168, 4, 1);
IPAddress netmask(255, 255, 255, 0);

unsigned long lastReport = 0;
int lastCount = -1;

void setup() {
  Serial.begin(115200);
  pinMode(LED_BUILTIN, OUTPUT);
  delay(300);

  WiFi.persistent(false);                 // do not wear out flash with saved WiFi settings
  WiFi.mode(WIFI_AP);
  WiFi.setSleepMode(WIFI_NONE_SLEEP);     // keep the radio always on for stable connections
  WiFi.softAPConfig(apIP, apIP, netmask);

  bool ok = WiFi.softAP(AP_SSID, AP_PASSWORD, AP_CHANNEL, false, AP_MAX_CLIENTS);
  Serial.println();
  Serial.println(ok ? "# Hotspot started" : "# Hotspot FAILED (check the password length)");
  Serial.println(String("# Name: ") + AP_SSID);
  Serial.println(String("# Address: ") + WiFi.softAPIP().toString());
}

void loop() {
  int count = WiFi.softAPgetStationNum();

  if (count != lastCount) {
    Serial.println(String("# Devices connected: ") + count);
    lastCount = count;
  }

  // LED: solid when someone is connected, slow blink when waiting
  if (count > 0) digitalWrite(LED_BUILTIN, LOW);
  else           digitalWrite(LED_BUILTIN, (millis() / 500) % 2 ? HIGH : LOW);

  delay(50);
}
