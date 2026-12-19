# MEDIFLOW System Architecture

> **Status:** Checked against the server, Mega and Pico source. Items marked **[CONFIRM]** could not be read from that source.

## 1. System overview

- A **PC** runs the local server using Node.js and Express. The application uses Node's built-in SQLite module and listens on port 3000 across the available network interfaces.
- A **control/gateway D1 Mini** (ESP8266) joins the shared Wi-Fi network and is intended to relay communication between the Mega and the server. **[CONFIRM: the D1 Mini firmware was not available for this review.]**
- A second **D1 Mini, located in the power section,** hosts the shared Wi-Fi network. **[CONFIRM]** The server does not create this network; its configuration expects an existing network, such as one provided by a router, phone hotspot or access point.
- The **Arduino Mega** is the main dispenser controller. It handles the keypad, LCD, buzzer, relay outputs and the two serial connections.
- A **Raspberry Pi Pico** handles the RFID reader and sends the card identifier to the Mega.
- Users on the same network can open the web dashboards in a browser.

## 2. Hardware and pin assignments

The pin assignments below are taken from the Mega and Pico sketches reviewed for this documentation.

### Arduino Mega

| Function | Pins |
|---|---|
| LCD 16x2, 4-bit (RS, E, D4, D5, D6, D7) | 12, 11, 5, 4, 3, 2 |
| Keypad 4x4 rows | 38, 40, 42, 44 |
| Keypad 4x4 columns | 46, 48, 50, 52 |
| Relay channels, slots 1, 2, 3 | 30, 32, 34 (active-low) |
| Buzzer (active) | 8 |
| Link to D1 Mini | Serial1: TX1 = 18, RX1 = 19, 9600 baud |
| Link from Pico | Serial2: RX2 = 17, 9600 baud (receive only) |
| USB debug | Serial, 115200 baud |

The firmware supports 3 slots (`NUM_SLOTS = 3`). The test mode that runs a slot from the keypad is switched off.

### Raspberry Pi Pico (Arduino-Pico core)

| Function | Pins |
|---|---|
| RC522 SCK, MOSI, MISO, SDA (chip select), RST | GP2, GP3, GP4, GP5, GP0 |
| RC522 power | 3.3 V |
| Serial to Mega (Serial2, TX only) | GP8 (physical pin 11) to Mega RX2 (17), 9600 baud |
| USB debug | 115200 baud |

The Pico sketch has no external libraries. It talks to the RC522 chip registers directly over SPI, so it works with clone boards that report unusual chip versions.

### Other components

| Component | Notes |
|---|---|
| D1 Mini link wiring | The Mega sketch comments describe a 1k/2k divider on Mega TX1 to D1 `D5` and a direct wire from D1 `D6` to Mega RX1. This comes from comments, not code. **[CONFIRM]** |
| Dispenser cartridges | One relay channel per slot. A 300 ms pulse starts the cartridge; its own stop switch ends one rotation (one strip). **[CONFIRM motor type and supply]** |

### Why a Pico handles the RFID reader

The RC522 clone used in this prototype is intended to communicate using 3.3 V logic, while the Mega is a 5 V board. The Pico provides the 3.3 V interface for the reader and sends its serial output to the Mega. Confirm the exact reader board and its electrical specifications before reproducing the circuit.

## 3. Network arrangement

```text
          Wi-Fi network (hosted by the power-section D1 Mini) [CONFIRM]
                              |
                 +------------+------------+
                 |                         |
      PC: server + dashboards        Control D1 Mini
      (Node.js, port 3000)                   |
                                      serial (9600)
                                             |
                                       Arduino Mega  <--- serial (9600, receive only) --- Raspberry Pi Pico --- RC522 (SPI)
                                       (keypad, LCD,
                                        buzzer, relays)
```

The diagram shows logical links, not physical layout. The Pico-to-Mega link is one-way: Pico TX to Mega RX only.

## 4. Software responsibilities

### Server (`mediflow/`)

- **Express 4** web server with `express-session` for logins, `bcryptjs` for password and PIN hashing, and Node's built-in `node:sqlite` for the `mediflow.db` file (needs Node 22.13 or newer).
- **Roles:** doctor and staff log in at `/login.html`. Patients log in separately at `/patient.html` with their MediFlow ID and 4-digit PIN. A patient session can never act as a doctor or staff member.
- **Routes:**

| Prefix | Who | Purpose |
|---|---|---|
| `/api/auth` | everyone | Doctor and staff login, logout, who am I |
| `/api/patient` | public / patient / doctor | Registration, patient login, own prescriptions, doctor patient lookup |
| `/api/prescribe`, `/api/doctor/...`, `/api/prescriptions/...` | doctor | Create prescription, summary, medicine list, download |
| `/api/staff` | staff | Status, inventory update, card link/unlink |
| `/api/dispenser` | machine (header `x-device-key`) | Heartbeat, verify, confirm |

- **Pages:** `/doctor`, `/staff` (role-protected), `/patient.html`, `/register.html`, `/login.html`.
- **Database tables:** `users`, `prescriptions`, `machines`, `inventory`, `dispense_log`, `patients`, `patient_cards`.
- **Live machine status** (`activity.js`) is kept in memory only.

### Dashboards

| Dashboard | Functions in source |
|---|---|
| Doctor | Patient ID lookup, medicine picker with stock hint, prescribe, code display, print slip, download, recent prescriptions, dispenser connected indicator |
| Staff | Doctors and machines online, low-stock banner, inventory table, update slot, **machine activity**, **patient cards**, latest 10 dispenses |
| Patient | Registration, login, prescription list with pickup code while valid, download |

The bill printer indicator on the doctor page is a placeholder and always shows "Not set up".

## 5. How a collection request moves through the system

1. The doctor prescribes. The server creates a pickup code `dd-mm-xxxx`, valid 24 hours.
2. The patient types the 8 digits and presses `#`, **or** taps a linked RFID card and presses `#`.
3. The Mega sends `PIN:<8 digits>` to the D1 Mini, which asks the server to verify it.
4. The server finds the prescription, marks it `dispensing`, and replies with the medicines and which slot holds each.
5. The D1 passes the slot list to the Mega as `OK <chemist 0/1> <slot>:<qty> ...`.
6. The Mega runs each slot once per strip, with a pause for the cartridge to finish.
7. The Mega sends `DONE ok <slot>:<qty> ...`. The server marks the prescription `dispensed`, reduces stock and logs the result.
8. Staff see stock, the log and the live machine activity.

## 6. Prototype boundaries

The mechanism is designed for solid medicine packs, such as blister strips and suitable boxed items that fit the cartridge. Bottles, tonics and liquids are outside the current design scope. MEDIFLOW is an educational prototype, not a clinically validated medical device, and it must not be used to dispense medication in real-world care.
