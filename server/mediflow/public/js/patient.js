const $ = id => document.getElementById(id);
const LABEL = { ready: ['Ready to collect', 'ok'], dispensing: ['Dispensing', 'warn'], dispensed: ['Collected', 'off'], expired: ['Expired', 'off'], failed: ['Not completed', ''] };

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

function show(which) { $('loginCard').hidden = which !== 'login'; $('history').hidden = which !== 'history'; }
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

function render(d) {
  $('who').textContent = d.patient.name;
  $('meta').textContent = `ID ${d.patient.id}`;
  const list = $('list'); list.innerHTML = '';
  if (!d.items.length) {
    list.appendChild(el('div', 'card hint', 'No prescriptions are saved under this ID yet. Tell your doctor your ID at your next visit.'));
    return;
  }
  d.items.forEach(it => {
    const card = el('div', 'rx card');
    const head = el('div', 'rx-head');
    const left = el('div');
    left.append(el('strong', '', new Date(it.date).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })),
                el('div', 's', it.doctor ? `Dr. ${it.doctor.replace(/^Dr\.?\s*/i, '')}` : ''));
    const [text, cls] = LABEL[it.status] || [it.status, 'off'];
    head.append(left, el('span', 'pill ' + cls, text));
    const ul = el('ul');
    it.medicines.forEach(m => {
      const li = el('li', '', `${m.name}${m.dose ? ' · ' + m.dose : ''} × ${m.qty} strip${m.qty > 1 ? 's' : ''}`);
      if (m.how) li.appendChild(el('div', 's', m.how));
      ul.appendChild(li);
    });
    card.append(head, ul);
    if (it.code) {
      const box = el('div', 'pickup');
      box.append(el('div', 's', 'Your pickup code for the dispenser'), el('div', 'code', it.code));
      card.appendChild(box);
    }
    const act = el('div', 'actions');
    act.style.justifyContent = 'flex-start';
    const dl = el('a', '', 'Download');
    dl.href = `/api/patient/prescriptions/${it.id}/download`;
    act.appendChild(dl); card.appendChild(act);
    list.appendChild(card);
  });
}

async function load() {
  const x = await call('/api/patient/prescriptions');
  if (!x.net && x.r.status === 401) return show('login');
  if (x.net || !x.r.ok || !x.d) { show('login'); $('msg').textContent = problem(x); return; }
  render(x.d); show('history');
}

$('form').addEventListener('submit', async e => {
  e.preventDefault();
  $('msg').textContent = '';
  const id = $('pid').value.trim(), pin = $('pin').value;
  if (!id) return $('msg').textContent = 'Please enter your MediFlow ID.';
  if (!/^\d{4}$/.test(pin)) return $('msg').textContent = 'The PIN is 4 digits.';
  $('go').disabled = true;
  const x = await call('/api/patient/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, pin }) });
  $('go').disabled = false;
  if (x.net || !x.r.ok || !x.d) { $('msg').textContent = problem(x); return; }
  $('pin').value = '';
  load();
});

$('logout').onclick = async () => { await fetch('/api/patient/logout', { method: 'POST' }); $('list').innerHTML = ''; show('login'); };
load();
