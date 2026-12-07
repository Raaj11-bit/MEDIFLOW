const db = require('./db');
const config = require('./config');

// Must be logged in with the right role. Pages redirect, API calls get JSON errors.
function requireRole(role, { page = false } = {}) {
  return (req, res, next) => {
    const u = req.session.user;
    if (!u || (role && u.role !== role)) {
      return page ? res.redirect('/login.html') : res.status(401).json({ error: 'Not allowed' });
    }
    db.prepare('UPDATE users SET last_seen = ? WHERE id = ?').run(Date.now(), u.id);
    next();
  };
}

// Dispenser (D1 Mini) must send the device key.
function requireDevice(req, res, next) {
  if (req.get('x-device-key') !== config.DEVICE_KEY) {
    return res.status(401).json({ error: 'Bad device key' });
  }
  next();
}

module.exports = { requireRole, requireDevice };
