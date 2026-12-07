// Patient registration: creates a "MediFlow ID" (e.g. MF-48201573).
// Self-contained: it creates its own table, so db.js does not need to change.
const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { requireRole } = require('../middleware');
const router = express.Router();

const SCHEMA = `(
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  dob TEXT NOT NULL,
  sex TEXT NOT NULL,
  phone TEXT,
  weight REAL,
  pin_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
)`;
db.exec('CREATE TABLE IF NOT EXISTS patients ' + SCHEMA);

// Upgrade from the earlier version that stored an email: keep every patient, drop the unused email column.
const cols = db.prepare('PRAGMA table_info(patients)').all().map(c => c.name);
if (cols.includes('email') && !cols.includes('phone')) {
  try {
    db.exec('BEGIN');
    db.exec('CREATE TABLE patients_new ' + SCHEMA);
    db.exec(`INSERT INTO patients_new (id, name, dob, sex, weight, pin_hash, created_at)
             SELECT id, name, dob, sex, weight, pin_hash, created_at FROM patients`);
    db.exec('DROP TABLE patients');
    db.exec('ALTER TABLE patients_new RENAME TO patients');
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
}

// Phone is only stored for now (nothing is sent or verified). Accepts 98765 43210, +91 98765 43210, 09876543210.
function normalizePhone(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return /^\d{10}$/.test(d) ? d : null;
}

// Allow at most 10 registrations per hour from one device
const attempts = new Map();
function tooMany(ip) {
  const now = Date.now();
  const list = (attempts.get(ip) || []).filter(t => now - t < 3600000);
  list.push(now);
  attempts.set(ip, list);
  return list.length > 10;
}

// Random (not sequential) so IDs cannot be guessed one after another
function newId() {
  const exists = db.prepare('SELECT 1 FROM patients WHERE id = ?');
  for (let i = 0; i < 100; i++) {
    const id = 'MF-' + String(crypto.randomInt(0, 100000000)).padStart(8, '0');
    if (!exists.get(id)) return id;
  }
  throw new Error('Could not create a free ID');
}

router.post('/register', (req, res) => {
  const fail = (status, error) => res.status(status).json({ error });
  if (tooMany(req.ip)) return fail(429, 'Too many registrations from this device. Please try again later.');

  const b = req.body || {};
  const name = String(b.name || '').trim().replace(/\s+/g, ' ');
  const phone = normalizePhone(b.phone);
  const sex = String(b.sex || '');
  const dob = String(b.dob || '');
  const pin = String(b.pin || '');
  const weight = (b.weight === '' || b.weight == null) ? null : parseFloat(b.weight);

  if (name.length < 2 || name.length > 80) return fail(400, 'Please enter your full name.');
  const d = new Date(dob + 'T00:00:00');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || isNaN(d) || d > new Date() || d.getFullYear() < 1900) return fail(400, 'Please enter a valid date of birth.');
  if (!['female', 'male', 'other'].includes(sex)) return fail(400, 'Please choose an option for sex.');
  if (!phone) return fail(400, 'Please enter a valid 10-digit phone number.');
  if (weight !== null && !(weight > 0 && weight < 400)) return fail(400, 'Weight must be between 1 and 400 kg.');
  if (!/^\d{4}$/.test(pin)) return fail(400, 'The PIN must be exactly 4 digits.');

  const id = newId();
  db.prepare('INSERT INTO patients (id, name, dob, sex, phone, weight, pin_hash, created_at) VALUES (?,?,?,?,?,?,?,?)')
    .run(id, name, dob, sex, phone, weight, bcrypt.hashSync(pin, 10), Date.now());
  res.json({ id, name });
});


// ---------------- Patient login (separate from doctor/staff login) ----------------
// Uses its own session key (req.session.patient), so a patient can never act as a doctor or staff member.
const fails = new Map();                       // "id:MF-..." or "ip:..." -> { count, until }
const DUMMY_HASH = bcrypt.hashSync('0000', 10); // so unknown IDs take as long to check as real ones

function isLocked(key) { const f = fails.get(key); return !!f && f.until > Date.now(); }
function recordFail(key, max) {
  const f = fails.get(key) || { count: 0, until: 0 };
  f.count++;
  if (f.count >= max) { f.until = Date.now() + 15 * 60000; f.count = 0; }   // lock for 15 minutes
  fails.set(key, f);
}

function needPatient(req, res, next) {
  if (!req.session.patient) return res.status(401).json({ error: 'Please log in.' });
  next();
}

router.post('/login', (req, res) => {
  const id = String(req.body?.id || '').trim().toUpperCase().slice(0, 20);
  const pin = String(req.body?.pin || '');
  const idKey = 'id:' + id, ipKey = 'ip:' + req.ip;

  if (isLocked(idKey) || isLocked(ipKey)) {
    return res.status(429).json({ error: 'Too many wrong attempts. Please wait 15 minutes and try again.' });
  }
  const p = db.prepare('SELECT id, name, pin_hash FROM patients WHERE id = ?').get(id);
  const ok = bcrypt.compareSync(pin, p ? p.pin_hash : DUMMY_HASH);
  if (!p || !ok) {
    recordFail(idKey, 5);      // 5 wrong PINs on one ID
    recordFail(ipKey, 20);     // 20 wrong tries from one device
    return res.status(401).json({ error: 'The ID or PIN is not correct.' });
  }
  fails.delete(idKey);
  req.session.patient = { id: p.id, name: p.name };
  res.json({ ok: true });
});

router.post('/logout', (req, res) => { delete req.session.patient; res.json({ ok: true }); });

// The logged-in patient's own prescriptions (matched by the Patient ID the doctor entered)
router.get('/prescriptions', needPatient, (req, res) => {
  const me = db.prepare('SELECT id, name, dob FROM patients WHERE id = ?').get(req.session.patient.id);
  if (!me) { delete req.session.patient; return res.status(401).json({ error: 'Please log in.' }); }
  const now = Date.now();
  const rows = db.prepare(`SELECT p.id, p.code, p.medicines, p.status, p.created_at, p.expires_at, u.full_name AS doctor
                           FROM prescriptions p LEFT JOIN users u ON u.id = p.doctor_id
                           WHERE UPPER(TRIM(p.patient_id)) = ? ORDER BY p.id DESC LIMIT 50`).all(me.id);
  const items = rows.map(r => {
    const ready = r.status === 'pending' && r.expires_at > now;
    return {
      id: r.id,
      date: r.created_at,
      doctor: r.doctor || '',
      medicines: JSON.parse(r.medicines),
      status: ready ? 'ready' : (r.status === 'pending' ? 'expired' : r.status),
      code: ready ? r.code : null          // the pickup code is only shown while it is still usable
    };
  });
  res.json({ patient: me, items });
});

// Download one of the logged-in patient's own prescriptions (matched by ID, so nobody else's can be fetched)
router.get('/prescriptions/:id/download', needPatient, (req, res) => {
  const rid = parseInt(req.params.id, 10);
  const me = db.prepare('SELECT id, name, dob FROM patients WHERE id = ?').get(req.session.patient.id);
  const r = me && db.prepare(`SELECT p.*, u.full_name AS doctor FROM prescriptions p LEFT JOIN users u ON u.id = p.doctor_id
                              WHERE p.id = ? AND UPPER(TRIM(p.patient_id)) = ?`).get(rid, me.id);
  if (!r) return res.status(404).json({ error: 'Prescription not found.' });
  const when = new Date(r.created_at);
  const lines = [
    'MEDIFLOW PRESCRIPTION', '---------------------',
    `Date: ${when.toLocaleString('en-GB')}`,
    `Doctor: ${r.doctor || '-'}`,
    `Patient: ${me.name}  (ID ${me.id})`,
    `Date of birth: ${me.dob}`, '',
    ...JSON.parse(r.medicines).map((m, i) =>
      `${i + 1}. ${m.name}${m.dose ? ' ' + m.dose : ''}  x${m.qty} strip${m.qty > 1 ? 's' : ''}${m.how ? '  -  ' + m.how : ''}`),
    '', 'This is a copy of your prescription from MediFlow.'
  ];
  res.set('Content-Type', 'text/plain; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="prescription-${when.toISOString().slice(0, 10)}-${r.id}.txt"`);
  res.send(lines.join('\r\n'));
});

// Doctor looks up a registered patient by MediFlow ID to fill in the prescription form
router.get('/lookup/:id', requireRole('doctor'), (req, res) => {
  const id = String(req.params.id || '').trim().toUpperCase().slice(0, 20);
  const p = db.prepare('SELECT id, name, dob, sex, weight FROM patients WHERE id = ?').get(id);
  if (!p) return res.status(404).json({ error: 'Patient not found' });
  res.json(p);
});

module.exports = router;
