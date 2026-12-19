# MEDIFLOW Patient Workflow

> **Status:** Checked against the server, patient pages and Mega/Pico source.

## 1. Registration (optional; required for RFID collection)

1. The patient opens `/register.html`.
2. They enter full name, date of birth, sex, a 10-digit phone number, optional weight, and choose a **4-digit PIN** (entered twice). An email field exists on the page, but the server does not store or send email.
3. The server creates a **MediFlow ID** such as `MF-48201573` (random, not sequential) and shows it. The patient gives the ID to the doctor.
4. The phone number is stored in the system, but the application does not send messages to it.
5. Registration is rate-limited to 10 attempts per hour from the same source address.

## 2. Collecting medicine at the dispenser

Both collection methods are available after a doctor has created a prescription.

### Method A: type the pickup code

1. The patient types the 8-digit code (`dd-mm-xxxx`, dashes not needed) on the keypad. `*` deletes a digit.
2. They press `#`. Fewer than 8 digits shows "Code needs 8 digits".
3. The LCD shows "Checking code". If accepted, the machine dispenses.
4. The code works once and expires 24 hours after it was created. Three wrong codes in a row lock the machine for 5 minutes.
5. A half-typed code is cleared after 30 seconds without a key.

### Method B: tap an RFID card

1. Staff link the patient's card to their MediFlow ID once (see the staff workflow).
2. The patient taps the card. The Mega beeps once and the LCD shows `Card 99xxxxxx` with `#=Get *=Cancel`.
3. The patient presses `#` within **15 seconds**. `*` cancels. Typing a digit switches to typing a code.
4. The server finds that patient's **newest prescription that is still waiting and not expired** and dispenses it. If the patient has several, each tap collects the next.
5. A card number cannot be typed in by hand: typing 8 digits starting with `99` is refused as a wrong code.
6. Card problems show "Card not linked" or "No prescription" and do not count toward the machine lock.

The idle screen shows `Code+# or Card` only while the Pico reports that the RFID reader is responding.

### What the patient sees while dispensing

`Dispensing... / Slot 1: 1/2`, then `Saving...`, then `Collect medicine / Thank you!`. If some medicine was out of stock or nothing could be dispensed, the LCD shows `Please visit the chemist` with 3 beeps, then the collect message if anything came out. If the result could not be saved, the last line reads `Thanks (call staff)`.

## 3. Viewing prescriptions on the web

1. The patient opens `/patient.html` and logs in with their MediFlow ID and 4-digit PIN. Five wrong PINs on one ID, or 20 from one device, lock it for 15 minutes.
2. They see up to 50 prescriptions with the doctor, medicines and status: Ready to collect, Dispensing, Collected, Expired or Not completed.
3. The **pickup code is shown only while the prescription is ready** (unused and not expired).
4. Each prescription can be downloaded as a text file. There is no separate print function beyond the browser's own.

## 4. Features not currently implemented

Patient health tracking, receiving the code by SMS or email, and cancelling a prescription are not in the software.
