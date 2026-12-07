// Uses the database built into Node.js (node:sqlite) - nothing to compile or install
const { DatabaseSync } = require('node:sqlite');
const bcrypt = require('bcryptjs');
const path = require('path');

const raw = new DatabaseSync(path.join(__dirname, 'mediflow.db'));
raw.exec('PRAGMA journal_mode = WAL');

// Small wrapper so the rest of the code stays simple
const db = {
  prepare: sql => raw.prepare(sql),
  exec: sql => raw.exec(sql),
  transaction: fn => (...args) => {
    raw.exec('BEGIN');
    try { const r = fn(...args); raw.exec('COMMIT'); return r; }
    catch (e) { raw.exec('ROLLBACK'); throw e; }
  }
};

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL,              -- 'doctor' or 'staff'
  full_name TEXT,
  last_seen INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS prescriptions (
  id INTEGER PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,       -- dd-mm-xxxx
  doctor_id INTEGER NOT NULL,
  patient_id TEXT,
  patient_name TEXT NOT NULL,
  patient_dob TEXT,
  patient_weight REAL,
  medicines TEXT NOT NULL,         -- JSON array
  status TEXT NOT NULL DEFAULT 'pending',  -- pending | dispensing | dispensed | failed
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  dispensed_at INTEGER,
  machine_id TEXT
);
CREATE TABLE IF NOT EXISTS machines (
  id TEXT PRIMARY KEY,
  name TEXT,
  last_seen INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS inventory (
  machine_id TEXT,
  slot INTEGER,
  medicine TEXT,
  qty INTEGER DEFAULT 0,
  low_threshold INTEGER DEFAULT 5,
  PRIMARY KEY (machine_id, slot)
);
CREATE TABLE IF NOT EXISTS patient_cards (
  card TEXT PRIMARY KEY,           -- 8 digits starting with 99, shown on the dispenser LCD
  patient_id TEXT UNIQUE NOT NULL, -- one card per patient
  last_code TEXT,                  -- prescription last started with this card
  linked_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS dispense_log (
  id INTEGER PRIMARY KEY,
  code TEXT,
  machine_id TEXT,
  result TEXT,
  time INTEGER
);
`);

// ---- First-run seed data ----
if (db.prepare('SELECT COUNT(*) AS n FROM users').get().n === 0) {
  const add = db.prepare('INSERT INTO users (username, password_hash, role, full_name) VALUES (?,?,?,?)');
  add.run('doctor1', bcrypt.hashSync('doctor123', 10), 'doctor', 'Dr. Demo');
  add.run('staff1', bcrypt.hashSync('staff123', 10), 'staff', 'Staff Demo');
  console.log('Created default users: doctor1/doctor123 and staff1/staff123  (change these!)');
}
if (db.prepare('SELECT COUNT(*) AS n FROM machines').get().n === 0) {
  db.prepare('INSERT INTO machines (id, name) VALUES (?,?)').run('M1', 'Dispenser 1');
  const inv = db.prepare('INSERT INTO inventory (machine_id, slot, medicine, qty, low_threshold) VALUES (?,?,?,?,?)');
  inv.run('M1', 1, 'Paracetamol 500mg', 20, 5);
  inv.run('M1', 2, 'Cetirizine 10mg', 15, 5);
  inv.run('M1', 3, 'ORS', 10, 3);
}

module.exports = db;
