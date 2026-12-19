# MEDIFLOW Doctor Workflow

> **Status:** Checked against the server and doctor dashboard source.

## Purpose

The doctor creates a digital prescription through the dashboard. The server saves it and generates a pickup code that the patient can use at the dispenser.

## Sequence in the current software

1. The doctor signs in at `/login.html` with a doctor account and is taken to `/doctor`.
2. **Patient:** the doctor types the patient's MediFlow ID (`MF-` plus 8 digits). The name, date of birth and weight fill in automatically. A patient without an ID can still be prescribed for: the doctor types the name and leaves the ID empty. An ID that does not exist is refused.
3. **Medicines:** the doctor adds one or more medicines, each with a name, dose, number of **strips** (1 to 20) and "how to take". The name box suggests the medicines currently loaded in the dispensers and shows how many are left. A medicine not in the list can still be added; the page warns that the patient will be sent to the chemist for it.
4. The doctor presses **Prescribe**. At least a patient name and one medicine are required.
5. The server stores the prescription and returns a **pickup code** in the form `dd-mm-xxxx` (day, month, four random digits). The code is valid for **24 hours** and can be used once.
6. The doctor shares the code with the patient. The dashboard can **print a slip** through the browser or **download the prescription details as a text file**. A patient who registered also sees the code on their own page while it is valid.
7. The dashboard shows the 10 most recent prescriptions and their status (`pending`, `dispensing`, `dispensed` or `failed`). It also shows the number of patients recorded that day and whether a dispenser has communicated with the server in the last 20 seconds.

## Things to know

- If the doctor enters a MediFlow ID, the registered name, date of birth and weight are saved with the prescription, replacing what was typed.
- **A patient needs a MediFlow ID entered at prescribing time to collect with an RFID card.** Typed-code collection works without an ID.
- The pickup code is not the patient's login PIN. The login PIN is a different 4-digit number the patient chooses at registration.
- A prescription cannot be edited or cancelled after it is created. The doctor only sees prescriptions they created.
- The medicine name is matched to a slot by substring, so the exact name from the suggestion list should be chosen. See `REVIEW-NOTES.md`.
- The "Bill printer" indicator is a placeholder and always shows "Not set up".
- The demo account is `doctor1`. Its default password should be changed before any use beyond local testing.

## Scope note

This is project documentation, not a clinical prescribing guide. The prototype must not be used to make real medication decisions.
