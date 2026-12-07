/*
  MediFlow - Raspberry Pi Pico RFID reader
  Reads an RC522 card and sends its number to the Arduino Mega.

  Arduino IDE setup
    Board package : "Raspberry Pi Pico/RP2040/RP2350" by Earle F. Philhower
    Libraries     : none to install. The RC522 is driven directly over SPI
                    (SPI comes with the board package), so it suits clone boards.

  Wiring (RC522 -> Pico GPIO)
    SCK  -> GP2     MOSI -> GP3     MISO -> GP4
    SDA  -> GP5     RST  -> GP0     IRQ not connected
    3.3V -> 3V3(OUT), pin 36        GND  -> GND

  Pico -> Mega
    GP8 (pin 11) -> Mega pin 17 (RX2), direct
    GND          -> Mega GND

  Messages sent (one per line, 9600 baud)
    CARD:99xxxxxx   a card was tapped
    RFID:1          every 2 s, reader working
    RFID:0          every 2 s, reader not responding
*/

#include <SPI.h>

// ===================== PINS =====================
const uint8_t PIN_RST  = 0;   // change to 1 if your RST wire is on GP1
const uint8_t PIN_SCK  = 2;
const uint8_t PIN_MOSI = 3;
const uint8_t PIN_MISO = 4;
const uint8_t PIN_SS   = 5;   // marked SDA on the RC522
const uint8_t PIN_TX   = 8;   // to the Mega
// ================================================

const long LINK_BAUD = 9600;                 // must match RFID_BAUD on the Mega
const unsigned long STATUS_EVERY_MS = 2000;

const unsigned long SAME_CARD_MS = 1500;     // a card left on the reader is reported once

// ---------- RC522 registers and commands (from the chip datasheet) ----------
const byte CommandReg = 0x01, ComIrqReg = 0x04, ErrorReg = 0x06, FIFODataReg = 0x09,
           FIFOLevelReg = 0x0A, BitFramingReg = 0x0D, CollReg = 0x0E, ModeReg = 0x11,
           TxModeReg = 0x12, RxModeReg = 0x13, TxControlReg = 0x14, TxASKReg = 0x15,
           ModWidthReg = 0x24, TModeReg = 0x2A, TPrescalerReg = 0x2B, TReloadRegH = 0x2C,
           TReloadRegL = 0x2D, VersionReg = 0x37;
const byte CMD_IDLE = 0x00, CMD_TRANSCEIVE = 0x0C, CMD_SOFT_RESET = 0x0F;

unsigned long lastStatus = 0;
unsigned long lastSeen = 0;
String lastCard = "";

void sendLine(const String& line) {
  Serial2.println(line);    // to the Mega
  Serial.println(line);     // to the USB Serial Monitor
}

// ---------- RC522 driver ----------
byte spiRegister(byte address, byte value) {
  SPI.beginTransaction(SPISettings(1000000, MSBFIRST, SPI_MODE0));
  digitalWrite(PIN_SS, LOW);
  SPI.transfer(address);
  byte result = SPI.transfer(value);
  digitalWrite(PIN_SS, HIGH);
  SPI.endTransaction();
  return result;
}
void writeReg(byte reg, byte value) { spiRegister((reg << 1) & 0x7E, value); }
byte readReg(byte reg)              { return spiRegister(((reg << 1) & 0x7E) | 0x80, 0); }

void readerInit() {
  digitalWrite(PIN_RST, LOW);  delay(2);     // hardware reset
  digitalWrite(PIN_RST, HIGH); delay(50);
  writeReg(CommandReg, CMD_SOFT_RESET);      // also works if RST is not connected
  delay(50);
  writeReg(TxModeReg, 0x00);
  writeReg(RxModeReg, 0x00);
  writeReg(ModWidthReg, 0x26);
  writeReg(TModeReg, 0x80);                  // reply timeout of about 25 ms
  writeReg(TPrescalerReg, 0xA9);
  writeReg(TReloadRegH, 0x03);
  writeReg(TReloadRegL, 0xE8);
  writeReg(TxASKReg, 0x40);
  writeReg(ModeReg, 0x3D);
  writeReg(TxControlReg, readReg(TxControlReg) | 0x03);   // antenna on
}

// Reader answers on SPI and its antenna is on. Any version number is accepted,
// because clone chips report different ones.
bool readerOk() {
  byte version = readReg(VersionReg);
  if (version == 0x00 || version == 0xFF) return false;
  return (readReg(TxControlReg) & 0x03) == 0x03;
}

// Sends bytes to the card and collects the reply. Returns true only if exactly
// `expected` bytes came back without errors. lastBits = 7 for the short wake-up command.
bool transceive(const byte* data, byte len, byte lastBits, byte* reply, byte expected) {
  writeReg(CommandReg, CMD_IDLE);
  writeReg(ComIrqReg, 0x7F);                 // clear old flags
  writeReg(FIFOLevelReg, 0x80);              // empty the buffer
  for (byte i = 0; i < len; i++) writeReg(FIFODataReg, data[i]);
  writeReg(BitFramingReg, lastBits);
  writeReg(CommandReg, CMD_TRANSCEIVE);
  writeReg(BitFramingReg, lastBits | 0x80);  // start sending

  bool received = false;
  unsigned long start = millis();
  while (millis() - start < 40) {
    byte irq = readReg(ComIrqReg);
    if (irq & 0x30) { received = true; break; }   // reply finished
    if (irq & 0x01) break;                        // no card answered
  }
  writeReg(BitFramingReg, lastBits);
  if (!received || (readReg(ErrorReg) & 0x1B)) return false;
  if (readReg(FIFOLevelReg) != expected) return false;
  for (byte i = 0; i < expected; i++) reply[i] = readReg(FIFODataReg);
  return true;
}

// Checksum used by the cards (CRC_A), written to out[0], out[1]
void addCrc(const byte* data, byte len, byte* out) {
  uint16_t crc = 0x6363;
  for (byte i = 0; i < len; i++) {
    byte b = data[i] ^ (byte)(crc & 0xFF);
    b ^= (byte)(b << 4);
    crc = (crc >> 8) ^ ((uint16_t)b << 8) ^ ((uint16_t)b << 3) ^ (b >> 4);
  }
  out[0] = crc & 0xFF;
  out[1] = crc >> 8;
}

// Looks for a new card and reads its unique ID (4, 7 or 10 bytes)
bool readCardId(byte* uid, byte& size) {
  byte reply[5];
  const byte wake = 0x26;                    // REQA
  if (!transceive(&wake, 1, 7, reply, 2)) return false;

  size = 0;
  writeReg(CollReg, 0x00);
  for (byte level = 0x93; level <= 0x97; level += 2) {
    byte ask[2] = {level, 0x20};
    if (!transceive(ask, 2, 0, reply, 5)) return false;
    if ((reply[0] ^ reply[1] ^ reply[2] ^ reply[3]) != reply[4]) return false;

    byte select[9] = {level, 0x70, reply[0], reply[1], reply[2], reply[3], reply[4]};
    addCrc(select, 7, &select[7]);
    byte sak[3];
    if (!transceive(select, 9, 0, sak, 3)) return false;

    bool more = sak[0] & 0x04;               // longer ID: another round is needed
    for (byte i = more ? 1 : 0; i < 4; i++) uid[size++] = reply[i];
    if (!more) return true;
  }
  return false;
}

// Tells the card to stay quiet until it is taken away
void haltCard() {
  byte cmd[4] = {0x50, 0x00};
  addCrc(cmd, 2, &cmd[2]);
  byte unused[1];
  transceive(cmd, 4, 0, unused, 0);          // the card sends no answer to this
}

// Turns the card's unique ID into an 8-digit number: "99" + 6 digits
String cardNumber(const byte* uid, byte size) {
  uint32_t h = 2166136261UL;                 // FNV-1a hash
  for (byte i = 0; i < size; i++) {
    h ^= uid[i];
    h *= 16777619UL;
  }
  String digits = String(h % 1000000UL);
  while (digits.length() < 6) digits = "0" + digits;
  return "99" + digits;
}

void setup() {
  Serial.begin(115200);

  Serial2.setTX(PIN_TX);
  Serial2.begin(LINK_BAUD);

  SPI.setSCK(PIN_SCK);
  SPI.setTX(PIN_MOSI);
  SPI.setRX(PIN_MISO);
  SPI.begin();

  pinMode(PIN_SS, OUTPUT);
  digitalWrite(PIN_SS, HIGH);
  pinMode(PIN_RST, OUTPUT);
  readerInit();
}

void loop() {
  if (millis() - lastStatus >= STATUS_EVERY_MS) {
    lastStatus = millis();
    if (!readerOk()) readerInit();           // try to recover the reader
    sendLine(readerOk() ? "RFID:1" : "RFID:0");
    Serial.println("# chip version: 0x" + String(readReg(VersionReg), HEX));   // USB only
  }

  byte uid[10], size;
  if (readCardId(uid, size)) {
    String card = cardNumber(uid, size);
    if (card != lastCard || millis() - lastSeen >= SAME_CARD_MS) sendLine("CARD:" + card);
    lastCard = card;
    lastSeen = millis();
    haltCard();
  }
  delay(20);
}
