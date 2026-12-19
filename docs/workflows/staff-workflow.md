# MEDIFLOW Staff Workflow

> **Status:** Checked against the staff dashboard and server source.

## Purpose

Staff use the dashboard to manage dispenser stock, link patients' RFID cards and monitor machine activity.

## Staff dashboard (`/staff`)

1. Staff sign in with a staff account (demo account `staff1`; change its password).
2. **Summary tiles:** doctors online (seen in the last 60 seconds), machines online (seen in the last 20 seconds), and the number of low-stock slots.
3. **Low-stock banner:** a red "Reload needed" line lists every slot at or below its threshold (default 5). This warning appears only on the staff dashboard. The current software does not send email or SMS alerts, and it does not show this warning on the doctor dashboard.
4. **Inventory table:** machine, slot, medicine, quantity left and a level bar. Stock goes down automatically after the machine reports a successful dispense.
5. **Update a slot after reloading:** staff enter machine, slot number, medicine name and the new quantity, then save. Saving the update **replaces** the slot's medicine and quantity. The application does not keep a refill history. Also, saving a slot resets its low-stock threshold to 5.
6. **Machine activity:** one line per machine, refreshed every 2 seconds:

| Shown | Meaning |
|---|---|
| Idle | Waiting for a code or card |
| Checking a code | A code or card was just sent |
| Dispensing | Patient name, medicines, a progress bar and about how many seconds are left (an estimate of about 5.3 seconds per strip) |
| Finished / Failed | Result reported by the machine, shown for 15 seconds |
| Refused | Reason such as wrong code or card not linked, shown for 15 seconds |
| Locked | Too many wrong codes, with a countdown |
| Needs attention | A dispense started but no result arrived more than 60 seconds after the expected end. The machine may have lost power or Wi-Fi. |
| Offline | Nothing heard from the machine for 20 seconds |

   The activity panel stores its current state in memory, so its history is cleared when the server restarts. It does not display the exact LCD text or show what a patient is typing.
7. **Patient cards:** see below.
8. **Latest dispenses:** the last 10 results with time, code and `ok` or other result.

## Linking an RFID card to a patient

1. The patient registers and gets a MediFlow ID.
2. Staff tap the card on the dispenser. The LCD shows `Card 99xxxxxx`. Note the number and press `*` to cancel.
3. In **Patient cards**, enter the MediFlow ID and the 8-digit card number and press **Link card**.
4. Each patient can have one linked card. Linking a different card replaces the existing link. A number already linked to another patient is refused.
5. A lost card is removed with **Remove card** and the patient's ID.

## Chemist fallback

If a prescribed medicine is not stocked, or stock is lower than the quantity prescribed, the server flags the prescription and the dispenser tells the patient to visit the chemist. There is no chemist record or referral list in the software.

## Not implemented

Refill history, stock-change audit trail, and staff or doctor notifications outside the dashboard.
