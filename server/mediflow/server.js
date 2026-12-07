const express = require('express');
const session = require('express-session');
const os = require('os');
const path = require('path');
const config = require('./config');
require('./db');
const { requireRole } = require('./middleware');

const app = express();
app.use(express.json());
app.use(session({
  secret: config.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', maxAge: 8 * 3600 * 1000 }
}));

// API
app.use('/api/auth', require('./routes/auth'));
app.use('/api/patient', require('./routes/patients'));   // patient registration + login (public)
app.use('/api', require('./routes/prescribe'));          // doctor only
app.use('/api/staff', require('./routes/staff'));        // staff only
app.use('/api/dispenser', require('./routes/dispenser'));// device key only

// Protected pages
app.get('/doctor', requireRole('doctor', { page: true }), (req, res) => res.sendFile(path.join(__dirname, 'views/doctor.html')));
app.get('/staff', requireRole('staff', { page: true }), (req, res) => res.sendFile(path.join(__dirname, 'views/staff.html')));

// Public files (login page, css, js)
app.use(express.static(path.join(__dirname, 'public')));
app.get('/', (req, res) => {
  const u = req.session.user;
  res.redirect(u ? `/${u.role}` : '/login.html');
});

// Listen on all network interfaces so other devices on the WiFi can connect
app.listen(config.PORT, '0.0.0.0', () => {
  console.log(`\nMediFlow server running on port ${config.PORT}`);
  console.log(`WiFi expected: "${config.WIFI_SSID}"`);
  console.log(`Running from: ${__dirname}`);
  console.log('Patient registration: ON  (/register.html, /patient.html)');
  for (const list of Object.values(os.networkInterfaces())) {
    for (const n of list) if (n.family === 'IPv4' && !n.internal) console.log(`  Open on any device: http://${n.address}:${config.PORT}`);
  }
});
