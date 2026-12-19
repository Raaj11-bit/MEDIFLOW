# MEDIFLOW Dispensing Workflow

> **Status:** Checked against the Mega, Pico and server source. Motor hardware and the D1 firmware are **[CONFIRM]**.

## 1. Hardware involved

- **Arduino Mega:** runs the whole sequence, drives the relays and shows messages on the LCD.
- **Control D1 Mini:** relays between Mega and server. **[CONFIRM]**
- **Raspberry Pi Pico with RC522:** reads cards and sends `CARD:99xxxxxx` to the Mega.
- **Relays, one per slot:** Mega pins 30, 32, 34 for slots 1 to 3; the motors are powered through the relay contacts, not through the Mega.

## 2. Identification and authorization

1. **Input.** Either the patient types 8 digits and presses `#`, or a card tap arrives from the Pico and the patient presses `#` within 15 seconds.
2. The Mega shows "Checking code" and sends `PIN:<8 digits>` to the D1 (a card goes as `PIN:99xxxxxx`).
3. The D1 Mini is expected to send the request to the server. The server checks the pickup code or card, marks the prescription as `dispensing` and returns the prescribed items with their assigned slots. **[CONFIRM: this D1 Mini behavior is inferred from the Mega protocol and server API; the D1 firmware was not available for review.]**
4. The expected D1 Mini reply is `OK <chemist> <slot>:<qty> ...` or `ERR <reason>`. **[CONFIRM against the D1 Mini firmware.]**
5. On `ERR`, the Mega shows the reason and beeps twice; nothing moves.
6. On `OK`, the Mega reads each `slot:qty` pair. A slot outside 1 to 3 or a quantity below 1 is ignored.

The Mega waits up to 10 seconds for the D1's reply and then shows "D1 not replying".

## 3. How the dispenser operates

For each slot and each strip requested:

1. Relay on for 300 ms (start pulse).
2. Relay off. The cartridge's own stop switch ends one rotation, which releases one strip.
3. Wait 5000 ms for the cartridge to finish before the next pulse.

At the configured timings, one strip takes approximately 5.3 seconds of motor-cycle time. Three strips would therefore take about 16 seconds, excluding any additional communication or user-interface delays. The LCD shows `Slot 1: 2/3` as it goes. The values `START_PULSE_MS` and `FINISH_WAIT_MS` are set at the top of the Mega sketch.

The Mega does **not** detect whether a strip actually dropped, whether a cartridge is empty or whether a motor has jammed. The dispensing process is therefore open-loop: the controller assumes the mechanism completed its cycle.

**[CONFIRM]** Motor type, supply voltage, the stop-switch circuit and cartridge geometry from the final build. The earlier draft described a compact servo; the firmware does not use servo signals.

## 4. Reporting the result and updating stock

1. The Mega shows "Saving..." and sends `DONE ok 1:2 3:1` (or `DONE fail` if nothing was dispensable).
2. The D1 passes it to the server, which marks the prescription `dispensed` (or `failed`), subtracts the dispensed quantities from stock (never below zero) and adds a line to the dispense log.
3. The Mega waits for `CONFIRMED` and retries up to 5 times.
4. The LCD shows `Collect medicine / Thank you!`. If part of the prescription was unavailable, `Please visit the chemist` is shown first, with 3 beeps.
5. After each collection the Mega discards any card taps received while it was busy, so an old tap is never used.

The server reduces stock only after it receives the dispense result. If that result cannot be saved, stock remains unchanged and the prescription can remain stuck in the `dispensing` state. See `REVIEW-NOTES.md` for details.

## 5. Supported medicine packaging

Solid medicine in blister strips and boxed items that fit a cartridge. Bottles, tonics and liquids are outside the mechanical scope.

## 6. Prototype limitations and safety

The prototype shows an engineering workflow. It is not validated for real medication handling, dosage accuracy, patient safety or clinical use.
