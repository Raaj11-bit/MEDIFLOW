const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const router = express.Router();

const HOME = { doctor: '/doctor', staff: '/staff' };
const fails = new Map(); // ip -> { count, until }

router.post('/login', (req, res) => {
  const ip = req.ip;
  const f = fails.get(ip);
  if (f && f.until > Date.now()) return res.status(429).json({ error: 'Too many attempts. Wait a minute.' });

  const { username, password } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(String(username || ''));

  if (!user || !bcrypt.compareSync(String(password || ''), user.password_hash)) {
    const c = (f?.count || 0) + 1;
    fails.set(ip, { count: c, until: c >= 5 ? Date.now() + 60000 : 0 });
    return res.status(401).json({ error: 'Wrong ID or password' });
  }
  fails.delete(ip);
  req.session.user = { id: user.id, username: user.username, role: user.role, name: user.full_name };
  res.json({ redirect: HOME[user.role] });
});

router.post('/logout', (req, res) => req.session.destroy(() => res.json({ ok: true })));

router.get('/me', (req, res) => {
  if (!req.session.user) return res.status(401).json({ error: 'Not logged in' });
  res.json(req.session.user);
});

module.exports = router;
