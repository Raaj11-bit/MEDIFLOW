const $ = id => document.getElementById(id);

function showError(t) { $('msg').textContent = t; }

// Talks to the server and keeps "no connection" separate from "the server answered with an error".
async function call(url, opts) {
  let r;
  try { r = await fetch(url, opts); } catch { return { net: true }; }
  let d = null;
  try { d = await r.json(); } catch { /* not JSON (for example an error page) */ }
  return { r, d };
}
function problem(x) {
  if (x.net) return 'Cannot reach the server. Check the WiFi connection and that the server is running.';
  if (x.r.status === 404) return 'The server does not have this service yet (error 404). Add the /api/patient line to server.js and restart the server.';
  return (x.d && x.d.error) || `The server returned an error (code ${x.r.status}). Look at the server window for details.`;
}

$('form').addEventListener('submit', async e => {
  e.preventDefault();
  showError('');
  const body = {
    name: $('name').value.trim(), dob: $('dob').value, sex: $('sex').value,
    phone: $('phone').value.trim(), weight: $('weight').value, pin: $('pin').value
  };
  if (body.name.length < 2) return showError('Please enter your full name.');
  if (!body.dob) return showError('Please enter your date of birth.');
  if (!body.sex) return showError('Please choose an option for sex.');
  if (!/^\d{10}$/.test(body.phone.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, ''))) return showError('Please enter a valid 10-digit phone number.');
  if (!/^\d{4}$/.test(body.pin)) return showError('The PIN must be exactly 4 digits.');
  if (body.pin !== $('pin2').value) return showError('The two PINs do not match.');

  $('go').disabled = true;
  const x = await call('/api/patient/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  $('go').disabled = false;
  if (x.net || !x.r.ok || !x.d) return showError(problem(x));
  $('hello').textContent = `Welcome, ${x.d.name}.`;
  $('pid').textContent = x.d.id;
  $('formCard').hidden = true;
  $('done').hidden = false;
  ['pin', 'pin2'].forEach(id => $(id).value = '');
  window.scrollTo(0, 0);
});

$('print').onclick = () => window.print();
