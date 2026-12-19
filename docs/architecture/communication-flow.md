# MEDIFLOW Communication Flow

> **Status:** Checked against the server, Mega and Pico source. The D1 Mini sketch was not available, so the D1 part is derived from the Mega's protocol and the server's API and marked **[CONFIRM]**.

## 1. Communication links

| From | To | Method | Details |
|---|---|---|---|
| RC522 reader | Pico | SPI | SCK GP2, MOSI GP3, MISO GP4, SDA GP5, RST GP0, 3.3 V |
| Pico | Mega | UART, one-way | Pico GP8 (TX) to Mega RX2 (pin 17), 9600 baud, text lines |
| Mega | D1 Mini | UART, two-way | Mega Serial1 (TX1 18, RX1 19), 9600 baud, text lines |
| D1 Mini | Server | Wi-Fi, HTTP, JSON | Header `x-device-key` required **[CONFIRM D1 side]** |
| Server | Browser | HTTP, port 3000 | Dashboards and JSON API |

## 2. Pico to Mega messages

Each message is sent as a text line terminated by a newline character:

| Line | Meaning |
|---|---|
| `CARD:99xxxxxx` | A card was tapped. A card left on the reader is reported once per 1.5 seconds at most. |
| `RFID:1` | Reader is responding. Sent every 2 seconds. |
| `RFID:0` | Reader is not responding. Sent every 2 seconds. |

`99xxxxxx` is not the card's original UID. It is `99` followed by six digits generated from a hash of the card's UID. Because the result is shortened to six digits, different cards could produce the same value.

The Mega accepts only `CARD:` messages containing exactly eight digits and beginning with `99`. Other formats are ignored. The Mega treats the reader as offline if no valid line arrives for 7 seconds, and then the idle screen stops offering the card option. The Mega throws away any data received while it is busy, so a tap during dispensing is never used afterward.

## 3. Messages between the Mega and D1 Mini

| Mega sends | D1 replies | Meaning |
|---|---|---|
| `PING` | `PONG 1` or `PONG 0` | Is the D1 alive; can it reach the server |
| `PIN:25108541` | `OK <chemist 0/1> 1:2 3:1` or `ERR <reason>` | Verify a typed code. The same line carries a card: `PIN:99123456` |
| `DONE ok 1:2 3:1` or `DONE fail` | `CONFIRMED` or `ERR ...` | Report what was dispensed |

- Lines starting with `#` from the D1 are debug text and are ignored.
- In `OK`, `chemist` is 1 when part of the prescription could not be served; each `slot:qty` pair is a slot number and the number of strips.
- The Mega waits up to 10 seconds for a reply. For `DONE` it retries up to 5 times, 2 seconds apart, until it sees `CONFIRMED` or `ERR no_pending_code`.
- The Mega does not include the pickup code in the `DONE` message. The D1 Mini therefore needs to retain the code from the preceding `PIN:` message and include it in its server request. **[CONFIRM: this behavior needs to be checked in the D1 Mini firmware.]**

## 4. Server API used by the dispenser

The server exposes these routes under `/api/dispenser`. Each request must include the `x-device-key` header with the configured device key; otherwise, the server returns HTTP 401. **[CONFIRM: the D1 Mini firmware was not available to verify that it sends these requests.]**

| Route | Request body | Response |
|---|---|---|
| `POST /heartbeat` | `{ "machineId": "M1" }` | `{ ok, serverTime }` |
| `POST /verify` | `{ "machineId": "M1", "code": "25108541" }` | success: `{ ok: true, code, patient, items: [{ name, dose, qty, how, slot, available }], needsChemist }` |
| `POST /confirm` | `{ "machineId": "M1", "code": "...", "result": "ok", "dispensed": [{ "slot": 1, "qty": 2 }] }` | `{ ok: true }`, or 409 if nothing is waiting to be confirmed for that code |

- `code` may be 8 digits or `dd-mm-xxxx`, or a card number `99xxxxxx`.
- **Cards:** a code starting with `99` is treated as a card number. Prescription codes begin with the day of the month (01 to 31), so the two cannot clash. The server finds the card's patient, picks their newest prescription that is still waiting and not expired, and returns it. For `/confirm`, a card number is mapped back to the prescription that card last started.
- The machine ID is created on first contact and shown on the staff page as online while a request arrived in the last 20 seconds.

### Failure replies from `/verify`

| `reason` | HTTP | LCD text on the Mega |
|---|---|---|
| `not_found` | 404 | Wrong code |
| `already_used` | 409 | Code already used |
| `expired` | 410 | Code expired |
| `bad_format` | 400 | Enter 8 digits |
| `locked` | 429 | Locked. Wait 5min |
| `card_unknown` | 404 | Card not linked |
| `no_prescription` | 404 | No prescription |
| `offline` (produced by the D1) | - | Server offline |

Wrong typed codes count toward a lock: 3 wrong in a row lock that machine for 5 minutes. Card errors (`card_unknown`, `no_prescription`) do not count.

## 5. Error handling and known limitations

| Case | Behavior in the code |
|---|---|
| Card not readable | The Pico sends nothing. The patient can tap again or type the code. |
| Pico reader stops responding | Pico retries initialization and sends `RFID:0`; after 7 seconds the Mega hides the card option. |
| Malformed `CARD:` line | Ignored by the Mega. |
| Mega gets no reply from the D1 | LCD shows "D1 not replying / Check wires" and 2 beeps. |
| D1 reachable but server not | `PONG 0` shows "SRV OFF" on the idle screen; D1 reports `ERR offline`. **[CONFIRM D1]** |
| Server rejects the code | LCD shows the reason (table above), 2 beeps. |
| Medicine out of stock | Server flags `needsChemist`; LCD shows "Please visit the chemist" with 3 beeps. |
| Motor does not complete | **Not detected.** The Mega cannot sense a jam or an empty cartridge. |
| Result cannot be saved | Mega retries 5 times, then shows "Thanks (call staff)". The prescription stays in `dispensing`. |
| Server restarts | Sessions and machine lock state reset; the database is kept. |

## 6. Network setup

- The D1 Mini in the power section hosts the Wi-Fi network; the PC and the control D1 join it. **[CONFIRM]**
- The server listens on port 3000 on all interfaces and prints its addresses at startup.
- Do not publish the Wi-Fi password, device key or session secret. They are set in `config.js` (the device key and session secret can also come from environment variables).
