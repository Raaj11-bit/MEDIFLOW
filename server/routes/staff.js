const express = require('express');
const db = require('../db');
const config = require('../config');
const { requireRole } = require('../middleware');
const router = express.Router();

router.use(requireRole('staff'));

router.get('/status', (req, res) => {
  const now = Date.now();
  const doctors = db.prepare("SELECT full_name, username, last_seen FROM users WHERE role='doctor'").all()
    .map(d => ({ name: d.full_name || d.username, online: now - d.last_seen < config.DOCTOR_ONLINE_SECONDS * 1000 }));
  const machines = db.prepare('SELECT id, name, last_seen FROM machines').all()
    .map(m => ({ id: m.id, name: m.name, online: now - m.last_seen < config.ONLINE_SECONDS * 1000 }));
  const inventory = db.prepare('SELECT * FROM inventory ORDER BY machine_id, slot').all()
    .map(i => ({ ...i, low: i.qty <= i.low_threshold }));
  const log = db.prepare('SELECT code, machine_id, result, time FROM dispense_log ORDER BY id DESC LIMIT 10').all();
  res.json({ doctors, machines, inventory, log });
});

// Staff sets/refills a slot after loading a cartridge
router.post('/inventory', (req, res) => {
  const { machine_id, slot, medicine, qty, low_threshold } = req.body || {};
  const s = parseInt(slot, 10), q = parseInt(qty, 10);
  if (!machine_id || !medicine || !(s >= 1) || !(q >= 0)) return res.status(400).json({ error: 'machine, slot, medicine and qty required' });
  db.prepare(`INSERT INTO inventory (machine_id, slot, medicine, qty, low_threshold) VALUES (?,?,?,?,?)
              ON CONFLICT(machine_id, slot) DO UPDATE SET medicine=excluded.medicine, qty=excluded.qty, low_threshold=excluded.low_threshold`)
    .run(String(machine_id), s, String(medicine).slice(0, 60), q, parseInt(low_threshold, 10) || 5);
  res.json({ ok: true });
});

// ---- RFID cards ----
const cleanId = v => String(v || '').trim().toUpperCase().slice(0, 20);

// Link a card to a patient. A patient's old card is replaced.
router.post('/card', (req, res) => {
  const card = String(req.body?.card || '').replace(/\D/g, '');
  const pid = cleanId(req.body?.patient_id);
  if (!/^99\d{6}$/.test(card)) return res.status(400).json({ error: 'Card number is 8 digits starting with 99 (shown on the dispenser).' });
  const patient = db.prepare('SELECT name FROM patients WHERE id = ?').get(pid);
  if (!patient) return res.status(404).json({ error: 'Patient ID not found.' });
  const owner = db.prepare('SELECT patient_id FROM patient_cards WHERE card = ?').get(card);
  if (owner && owner.patient_id !== pid) return res.status(409).json({ error: `This card number is already linked to ${owner.patient_id}.` });
  db.transaction(() => {
    db.prepare('DELETE FROM patient_cards WHERE patient_id = ?').run(pid);
    db.prepare('INSERT INTO patient_cards (card, patient_id, linked_at) VALUES (?,?,?)').run(card, pid, Date.now());
  })();
  res.json({ ok: true, name: patient.name });
});

// Remove a patient's card (lost card)
router.post('/card/remove', (req, res) => {
  const r = db.prepare('DELETE FROM patient_cards WHERE patient_id = ?').run(cleanId(req.body?.patient_id));
  if (!r.changes) return res.status(404).json({ error: 'No card is linked to this patient ID.' });
  res.json({ ok: true });
});

module.exports = router;
