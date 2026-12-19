# MEDIFLOW Initial Design and Development Decisions

> **Status:** Working record. Technical statements were checked against the source; history and motivation come from the developer's descriptions and are marked **[CONFIRM]** where the source cannot show them.

## 1. Original problem context

The project was motivated by an operational problem observed around medicine queues in government hospitals: distributing medicines takes staff time, and the related records also need to be managed. The goal grew beyond a dispenser to digital prescriptions, patient identification, prescription storage and access, dispensing records, stock visibility and staff efficiency.

## 2. System-level concept

The workflow connects:

- Doctor-side digital prescriptions.
- Patient identification and collection, by pickup code or RFID card.
- Automatic dispensing for supported medicine packs.
- Staff-side stock monitoring, card linking and machine monitoring.
- Prescription storage and patient access.
- A chemist fallback for medicine the machine cannot supply.

## 3. Why these controllers were selected

- **Arduino Mega:** main controller; chosen for its pin count (LCD, keypad, relays, buzzer) and its spare hardware serial ports (one for the D1, one for the Pico).
- **ESP8266 D1 Mini, two boards:** one hosts the shared Wi-Fi network from the power section, the other is the gateway that joins it. **[CONFIRM]** The D1 is not 5 V tolerant, which is why the Mega's transmit line to it uses a resistor divider (from the sketch comments).
- **Raspberry Pi Pico:** runs the RC522 reader. The reader clone works at 3.3 V logic and the Pico is a 3.3 V board.

## 4. Pickup codes, patient PINs and card numbers

- Earlier idea: an eight-digit PIN. **Final in source:** `dd-mm-xxxx`, eight digits, where `dd-mm` is the day and month of creation and `xxxx` is random and never reused. Valid 24 hours, single use. It has no year.
- The patient's separate **4-digit login PIN** (for the web page) is a different thing.
- **Card numbers** are `99` plus six digits, kept apart from pickup codes because a day of the month can never be 99.

## 5. RFID data path

The RC522 is read over SPI by the Pico, with the chip driven directly instead of through a library because the board is a clone. The Pico sends `CARD:99xxxxxx` to the Mega, and the Mega sends it on as `PIN:99xxxxxx`. The server maps the card to a patient and picks that patient's newest waiting prescription. This design deliberately lets the **D1 Mini stay unchanged**: it sees a card as an ordinary 8-digit code.

## 6. Dispensing mechanism

The firmware drives one relay channel per slot. A short pulse starts the cartridge, and the cartridge's own stop switch ends one rotation (one strip). **[CONFIRM]** The developer has also described a custom motor-control circuit that stops the motor after a full 360-degree turn, and a compact servo in the prototype. A 360-degree servo was considered but not adopted because delivery would have taken about ten days against a close deadline. The firmware contains no servo control, so the actual motor type must be recorded from the final build.

This was a practical decision under a tight deadline: retain the existing mechanism, resolve its main issues and continue development rather than wait for a different component.

## 7. Packaging constraints

Designed around blister strips and rectangular boxed packs. Bottles, tonics and liquids are not supported.

## 8. Network and server setup

The server runs on a PC with `npm start` (Node.js 22.13 or newer) on port 3000. A D1 Mini in the power section hosts the Wi-Fi; the gateway D1 and the PC join it. **[CONFIRM]** Browsers on that network open the server by its address, which the server prints at startup.

## 9. Design artefacts

Keep the developer's original planning diagrams and label each as **initial concept** or **final implemented architecture**. Do not redraw an early mechanism as if it were the final build.

## 10. Possible future improvements (not yet implemented)

- Exact-name medicine matching, and a staff reset or timeout for prescriptions stuck in `dispensing`.
- Sensing that a strip really dropped.
- Refill history and stock-change audit trail.
- Low-stock alerts outside the dashboard.
- Stronger cards or a card-plus-PIN check, since basic RFID cards can be copied.
- Changing the default accounts, device key and session secret; encrypted (HTTPS) traffic; persistent sessions.
- More modular dispenser interfaces for other packaging.
