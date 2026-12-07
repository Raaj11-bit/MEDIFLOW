const express = require('express');
const crypto = require('crypto');
const db = require('../db');
const config = require('../config');
const { requireRole } = require('../middleware');
const router = express.Router();


// Code format dd-mm-xxxx, xxxx is random and never reused
function generateCode() {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const exists = db.prepare('SELECT 1 FROM prescriptions WHERE code = ?');
  for (let i = 0; i < 100; i++) {
    const code = `${dd}-${mm}-${String(crypto.randomInt(0, 10000)).padStart(4, '0')}`;
    if (!exists.get(code)) return code;
  }
  throw new Error('No free codes left for today');
}

router.post('/prescribe', requireRole('doctor'), (req, res) => {
  const { patient, medicines } = req.body || {};
  if (!patient?.name || !Array.isArray(medicines) || medicines.length === 0) {
    return res.status(400).json({ error: 'Patient name and at least one medicine are required' });
  }
  const clean = medicines.map(m => ({
    name: String(m.name || '').trim().slice(0, 60),
    dose: String(m.dose || '').trim().slice(0, 30),
    qty: Math.max(1, Math.min(20, parseInt(m.qty, 10) || 1)),
    how: String(m.how || '').trim().slice(0, 100)
  })).filter(m => m.name);
  if (clean.length === 0) return res.status(400).json({ error: 'Medicine name missing' });

  // Optional MediFlow ID: patients without one can still get a prescription.
  // If an ID is typed it must exist, and the registered details are used so the records match.
  const pid = String(patient.id || '').trim().toUpperCase().slice(0, 30);
  let pname = String(patient.name).slice(0, 80);
  let pdob = String(patient.dob || '');
  let pweight = parseFloat(patient.weight) || null;
  if (pid) {
    const reg = db.prepare('SELECT name, dob, weight FROM patients WHERE id = ?').get(pid);
    if (!reg) return res.status(400).json({ error: 'Patient ID not found. Check the ID, or leave it empty for a patient without one.' });
    pname = reg.name; pdob = reg.dob; pweight = pweight || reg.weight || null;
  }

  const now = Date.now();
  const code = generateCode();
  db.prepare(`INSERT INTO prescriptions
    (code, doctor_id, patient_id, patient_name, patient_dob, patient_weight, medicines, created_at, expires_at)
    VALUES (?,?,?,?,?,?,?,?,?)`).run(
    code, req.session.user.id,
    pid, pname,
    pdob, pweight,
    JSON.stringify(clean), now, now + config.CODE_VALID_HOURS * 3600 * 1000
  );
  res.json({ code, expiresInHours: config.CODE_VALID_HOURS });
});

router.get('/doctor/summary', requireRole('doctor'), (req, res) => {
  const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);
  const uid = req.session.user.id;
  const today = db.prepare('SELECT COUNT(*) AS n FROM prescriptions WHERE doctor_id=? AND created_at>=?').get(uid, startOfDay.getTime()).n;
  const recent = db.prepare(`SELECT code, patient_name, status, created_at FROM prescriptions
                             WHERE doctor_id=? ORDER BY id DESC LIMIT 10`).all(uid);
  const seen = db.prepare('SELECT MAX(last_seen) AS t FROM machines').get().t || 0;
  res.json({
    patientsToday: today,
    recent,
    dispenserConnected: Date.now() - seen < config.ONLINE_SECONDS * 1000,
    printerConnected: false // placeholder until the thermal printer is added
  });
});

// Plain-text prescription (PDF can be added later)
router.get('/prescriptions/:code/download', requireRole('doctor'), (req, res) => {
  const p = db.prepare(`SELECT p.*, u.full_name AS doctor FROM prescriptions p
                        JOIN users u ON u.id = p.doctor_id WHERE p.code=? AND p.doctor_id=?`)
              .get(req.params.code, req.session.user.id);
  if (!p) return res.status(404).json({ error: 'Not found' });
  const lines = [
    'MEDIFLOW PRESCRIPTION', '---------------------',
    `Code: ${p.code}`, `Date: ${new Date(p.created_at).toLocaleString()}`,
    `Doctor: ${p.doctor}`, `Patient: ${p.patient_name} (ID ${p.patient_id || '-'})`,
    `DOB: ${p.patient_dob || '-'}   Weight: ${p.patient_weight || '-'} kg`, '',
    ...JSON.parse(p.medicines).map((m, i) => `${i + 1}. ${m.name} ${m.dose}  x${m.qty}  - ${m.how}`)
  ];
  res.set('Content-Type', 'text/plain; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="prescription-${p.code}.txt"`);
  res.send(lines.join('\n'));
});

// Medicines currently loaded in the dispensers (for the doctor's picker)
router.get('/doctor/medicines', requireRole('doctor'), (req, res) => {
  res.json(db.prepare('SELECT medicine, SUM(qty) AS qty FROM inventory GROUP BY medicine ORDER BY medicine').all());
});

module.exports = router;
