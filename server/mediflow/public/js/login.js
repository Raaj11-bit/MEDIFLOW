const $ = id => document.getElementById(id);
async function login() {
  $('msg').textContent = '';
  try {
    const r = await fetch('/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: $('u').value.trim(), password: $('p').value })
    });
    const d = await r.json();
    if (!r.ok) { $('msg').textContent = d.error || 'Sign in failed'; return; }
    location.href = d.redirect;
  } catch { $('msg').textContent = 'Cannot reach the server. Check the WiFi connection.'; }
}
$('go').onclick = login;
['u', 'p'].forEach(id => $(id).addEventListener('keydown', e => { if (e.key === 'Enter') login(); }));
