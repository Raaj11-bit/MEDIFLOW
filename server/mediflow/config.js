// ---- MediFlow settings: change these in one place ----
module.exports = {
  PORT: 3000,

  // WiFi details. The SERVER CANNOT CREATE THE WIFI by itself:
  // you must set these same values on your router / phone hotspot.
  // They are here so the dispenser firmware and docs stay in sync.
  WIFI_SSID: 'mediflow',
  WIFI_PASSWORD: '12345678', // WPA2 needs at least 8 characters, so "123456" will be rejected

  // The D1 Mini must send this key in the "x-device-key" header.
  DEVICE_KEY: process.env.DEVICE_KEY || 'mediflow-device-key',

  SESSION_SECRET: process.env.SESSION_SECRET || 'change-this-secret-before-real-use',

  CODE_VALID_HOURS: 24,        // prescription code expires after this
  MAX_WRONG_PINS: 3,           // wrong attempts before a machine locks
  LOCKOUT_MINUTES: 5,
  ONLINE_SECONDS: 20,          // machine counts as connected if seen this recently
  DOCTOR_ONLINE_SECONDS: 60
};
