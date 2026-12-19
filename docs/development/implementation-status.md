# MEDIFLOW Implementation Status

This file separates three different kinds of evidence: features present in the source code, features exercised in simulated tests, and features that still need to be confirmed on the physical prototype.

**Columns:** *In source* = present in the code reviewed in December 2026. *Simulated* = passed an automated test with stand-ins for the hardware (and a minimal stand-in for Express on the server side). *On prototype* = the developer ticks this once seen working on the real machine; it is empty because it cannot be checked from here.

## Software and firmware features

| Feature | In source | Simulated | On prototype |
|---|---|---|---|
| Doctor login and dashboard | Yes | Handlers only | [ ] |
| Prescription creation with 24 h `dd-mm-xxxx` code | Yes | Yes | [ ] |
| Patient self-registration, MediFlow ID, 4-digit PIN | Yes | Yes | [ ] |
| Patient login and prescription history, download | Yes | No | [ ] |
| Doctor looks up patient by ID | Yes | No | [ ] |
| Typed-code collection at the keypad | Yes | Yes | [ ] |
| Wrong-code lockout (3 tries, 5 minutes) | Yes | Yes | [ ] |
| RFID card tap + `#` collection | Yes | Yes | [ ] |
| Pico reads RC522 directly over SPI (no library) | Yes | Yes (simulated chip) | [ ] |
| Pico to Mega serial link | Yes | Yes | [ ] |
| Card linking and removal on staff page | Yes | Yes | [ ] |
| Dispense result sent back, stock reduced | Yes | Yes | [ ] |
| Dispense log (last 10 on staff page) | Yes | Yes | [ ] |
| Low-stock banner on staff page | Yes | No | [ ] |
| Machine activity panel | Yes | Yes | [ ] |
| Chemist message when stock is short | Yes | Yes | [ ] |
| Mega link check (PING) and LCD status | Yes | Yes | [ ] |
| Relay timing per strip (300 ms pulse, 5 s wait) | Yes | Yes | [ ] |

## Confirmed by the developer (not checkable from source)

- [x] The server runs on a PC with npm.
- [x] A D1 Mini in the power section hosts the shared Wi-Fi; a separate control D1 Mini joins it.
- [x] The Mega is the main controller; the control D1 connects it to the server.
- [x] The Pico runs the RFID reader because the reader clone works with 3.3 V logic.
- [x] Pico TX connects to Mega RX, one way.
- [x] A custom circuit stops the motor after one full 360-degree rotation; the scope is solid packs only.

## Still to confirm on the real machine

- [ ] RC522 clone model and electrical details.
- [ ] D1 Mini firmware: pins, baud rate, the requests it sends, machine ID, what it forwards when stock is short.
- [ ] Motor type and driver (the draft said servo; the firmware drives relays).
- [ ] The full chain (card or code, Mega, D1, server, motors, confirmation) working end to end.
- [ ] That the Wi-Fi arrangement works as described.

## Known gaps (details in `REVIEW-NOTES.md`)

- Loose medicine-name matching.
- No recovery for prescriptions stuck in `dispensing`.
- No sensing that a strip was delivered.
- No refill history; low-stock threshold reset on save.
- No alerts beyond the staff dashboard.
- Registration page mentions email that is never sent.
- Default accounts, device key and session secret; sessions lost on restart; HTTP only.

## Planned or conceptual (do not call implemented)

- Patient health tracking.
- Receiving the pickup code by SMS or email.
- Editing or cancelling a prescription.
- Replenishment history and stock audit trail.
- Modular dispenser interfaces for other packaging.
- Bill/thermal printer (the dashboard shows "Not set up").

## Evidence to attach

For each feature marked as working on the prototype, keep supporting evidence where possible: the relevant firmware or server file, a screenshot using demo data, a hardware photo, and a short test video or log. Also note what the test did **not** prove.

## Publication rule

Do not publish patient data, personal Wi-Fi credentials, device keys or session secrets. The dedicated MEDIFLOW access-point credentials should be included publicly only if you intentionally want the demo network to be accessible to others. Replace default device and session secrets before sharing or deploying the server. Use demo records in screenshots.
