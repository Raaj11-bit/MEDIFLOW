const express = require('express');
const db = require('../db');
const config = require('../config');
const { requireDevice } = require('../middleware');
const router = express.Router();

router.use(requireDevice);

const locks = new Map(); // machineId -> { fails, until }

// keypad may send "24101234" or "24-10-1234" - accept both
function normalizeCode(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  return digits.length === 8 ? `${digits.slice(0, 2)}-${digits.slice(2, 4)}-${digits.slice(4)}` : null;
}

// An RFID card arrives as an 8-digit number starting with 99. Prescription codes start
// with the day of the month (01-31), so the two can never be confused.
const isCard = code => code.startsWith('99');
const findCard = code => db.prepare('SELECT * FROM patient_cards WHERE card = ?').get(code.replace(/-/g, ''));

function touchMachine(id) {
  db.prepare('INSERT INTO machines (id, name, last_seen) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET last_seen=excluded.last_seen')
    .run(id, id, Date.now());
}

// D1 Mini calls this every few seconds
router.post('/heartbeat', (req, res) => {
  const id = String(req.body?.machineId || '').slice(0, 20);
  if (!id) return res.status(400).json({ error: 'machineId required' });
  touchMachine(id);
  res.json({ ok: true, serverTime: Date.now() });
});

// Patient typed a PIN on the keypad, or tapped a card
router.post('/verify', (req, res) => {
  const id = String(req.body?.machineId || '').slice(0, 20);
  if (!id) return res.status(400).json({ error: 'machineId required' });
  touchMachine(id);

  const lock = locks.get(id) || { fails: 0, until: 0 };
  if (lock.until > Date.now()) {
    return res.status(429).json({ ok: false, reason: 'locked', retryInSeconds: Math.ceil((lock.until - Date.now()) / 1000) });
  }
  const fail = (status, reason) => {
    lock.fails++;
    if (lock.fails >= config.MAX_WRONG_PINS) { lock.until = Date.now() + config.LOCKOUT_MINUTES * 60000; lock.fails = 0; }
    locks.set(id, lock);
    return res.status(status).json({ ok: false, reason });
  };

  const code = normalizeCode(req.body?.code);
  if (!code) return fail(400, 'bad_format');
  let p, card = null;
  if (isCard(code)) {
    // Card problems do not count as wrong PIN attempts
    card = findCard(code);
    if (!card) return res.status(404).json({ ok: false, reason: 'card_unknown' });
    // Newest prescription of this patient that is still waiting to be collected
    p = db.prepare(`SELECT * FROM prescriptions WHERE patient_id = ? AND status = 'pending' AND expires_at >= ?
                    ORDER BY id DESC LIMIT 1`).get(card.patient_id, Date.now());
    if (!p) return res.status(404).json({ ok: false, reason: 'no_prescription' });
  } else {
    p = db.prepare('SELECT * FROM prescriptions WHERE code = ?').get(code);
    if (!p) return fail(404, 'not_found');
    if (p.status !== 'pending') return fail(409, 'already_used');
    if (p.expires_at < Date.now()) return fail(410, 'expired');
    locks.delete(id);
  }
  const items = JSON.parse(p.medicines).map(m => {
    const row = db.prepare('SELECT slot, qty FROM inventory WHERE machine_id=? AND LOWER(medicine) LIKE ? ORDER BY qty DESC')
                  .get(id, `%${m.name.toLowerCase()}%`);
    return { ...m, slot: row?.slot ?? null, available: !!row && row.qty >= m.qty };
  });
  db.prepare("UPDATE prescriptions SET status='dispensing', machine_id=? WHERE id=?").run(id, p.id);
  if (card) db.prepare('UPDATE patient_cards SET last_code=? WHERE card=?').run(p.code, card.card);

  res.json({
    ok: true, code: p.code, patient: p.patient_name, items,
    needsChemist: items.some(i => !i.available) // dispenser shows "go to chemist"
  });
});

// Dispenser reports what it really dispensed: { machineId, code, result, dispensed:[{slot,qty}] }
router.post('/confirm', (req, res) => {
  const { machineId, result, dispensed } = req.body || {};
  let code = normalizeCode(req.body?.code);
  // The gateway may send back the card number: swap it for the prescription it started
  if (code && isCard(code)) code = findCard(code)?.last_code;
  const p = code && db.prepare('SELECT * FROM prescriptions WHERE code=?').get(code);
  if (!p || p.status !== 'dispensing' || p.machine_id !== machineId) {
    return res.status(409).json({ error: 'Nothing to confirm for this code' });
  }
  const tx = db.transaction(() => {
    for (const d of Array.isArray(dispensed) ? dispensed : []) {
      db.prepare('UPDATE inventory SET qty = MAX(0, qty - ?) WHERE machine_id=? AND slot=?')
        .run(Math.max(0, parseInt(d.qty, 10) || 0), machineId, parseInt(d.slot, 10));
    }
    db.prepare('UPDATE prescriptions SET status=?, dispensed_at=? WHERE id=?')
      .run(result === 'ok' ? 'dispensed' : 'failed', Date.now(), p.id);
    db.prepare('INSERT INTO dispense_log (code, machine_id, result, time) VALUES (?,?,?,?)')
      .run(code, machineId, String(result || 'unknown'), Date.now());
  });
  tx();
  res.json({ ok: true });
});

module.exports = router;
