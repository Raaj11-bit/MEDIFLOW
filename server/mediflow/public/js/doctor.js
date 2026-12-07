const $ = id => document.getElementById(id);
const meds = [];
const stock = {};            // medicine name (lowercase) -> qty in dispensers
let doctorName = '', last = null;

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function setMsg(t, cls = '') { $('msg').textContent = t; $('msg').className = 'msg ' + cls; }
function pill(el, cls, text) { el.className = 'pill ' + cls; el.textContent = text; }
async function api(url, opts) {
  const r = await fetch(url, opts);
  if (r.status === 401) { location.href = '/login.html'; throw new Error('login'); }
  return r;
}

function renderBucket() {
  const ul = $('bucket'); ul.innerHTML = '';
  meds.forEach((m, i) => {
    const li = document.createElement('li');
    const d = document.createElement('div');
    const t = document.createElement('div'); t.className = 't'; t.textContent = `${m.name}${m.dose ? ' · ' + m.dose : ''}`;
    const s = document.createElement('div'); s.className = 's'; s.textContent = `${m.qty} strip${m.qty > 1 ? 's' : ''}${m.how ? ' · ' + m.how : ''}`;
    d.append(t, s);
    const b = document.createElement('button'); b.className = 'ghost'; b.textContent = 'Remove';
    b.setAttribute('aria-label', 'Remove ' + m.name); b.onclick = () => { meds.splice(i, 1); renderBucket(); };
    li.append(d, b); ul.appendChild(li);
  });
}

$('mname').addEventListener('input', () => {
  const v = $('mname').value.trim().toLowerCase();
  if (!v) { $('stockHint').textContent = 'Pick from the list so the machine can find it.'; return; }
  const hit = Object.keys(stock).find(k => k === v);
  $('stockHint').textContent = hit ? `In the dispenser: ${stock[hit]} left.` : 'Not found in the dispenser. The patient will be sent to the chemist for this one.';
});

$('addMed').onclick = () => {
  const name = $('mname').value.trim();
  if (!name) { setMsg('Enter a medicine name first.', 'err'); return; }
  meds.push({ name, dose: $('mdose').value.trim(), qty: parseInt($('mqty').value, 10) || 1, how: $('mhow').value.trim() });
  ['mname', 'mdose', 'mhow'].forEach(id => $(id).value = ''); $('mqty').value = 1;
  setMsg(''); renderBucket(); $('mname').focus();
};

$('prescribe').onclick = async () => {
  const patient = { id: $('pid').value.trim(), name: $('pname').value.trim(), dob: $('pdob').value, weight: $('pwt').value };
  if (!patient.name) { setMsg('Enter the patient name.', 'err'); return; }
  if (!meds.length) { setMsg('Add at least one medicine.', 'err'); return; }
  $('prescribe').disabled = true;
  try {
    const r = await api('/api/prescribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ patient, medicines: meds }) });
    const d = await r.json();
    if (!r.ok) { setMsg(d.error || 'Could not prescribe.', 'err'); return; }
    last = { code: d.code, patient, meds: meds.slice(), date: new Date() };
    $('code').textContent = d.code; $('dl').href = `/api/prescriptions/${d.code}/download`; $('result').hidden = false;
    setMsg(`Prescribed. The code is valid for ${d.expiresInHours} hours.`, 'ok');
    meds.length = 0; renderBucket(); ['pid', 'pname', 'pdob', 'pwt'].forEach(id => $(id).value = '');
    loadSummary();
  } catch (e) { if (e.message !== 'login') setMsg('Cannot reach the server.', 'err'); }
  finally { $('prescribe').disabled = false; }
};

// Printable slip (works with any printer until the thermal bill printer is added)
$('print').onclick = () => {
  if (!last) return;
  const rows = last.meds.map(m => `<tr><td>${esc(m.name)} ${esc(m.dose)}</td><td>x${m.qty}</td></tr><tr><td colspan="2" class="s">${esc(m.how)}</td></tr>`).join('');
  const w = window.open('', '_blank', 'width=380,height=600');
  if (!w) { setMsg('Allow pop-ups to print the slip.', 'err'); return; }
  w.document.write(`<!DOCTYPE html><title>Prescription ${esc(last.code)}</title><style>body{font:14px Consolas,monospace;width:280px;margin:12px}h1{font-size:16px;margin:0}.c{font-size:24px;font-weight:700;margin:8px 0}table{width:100%;border-collapse:collapse}td{padding:3px 0}.s{color:#555;font-size:12px}hr{border:0;border-top:1px dashed #000}</style>
    <h1>MediFlow</h1><div>${esc(last.date.toLocaleString())}</div><hr>
    <div>Patient: ${esc(last.patient.name)}</div><div>Doctor: ${esc(doctorName)}</div><hr>
    <table>${rows}</table><hr><div>Your code:</div><div class="c">${esc(last.code)}</div><div class="s">Enter it on the dispenser keypad.</div>`);
  w.document.close(); w.focus(); w.print();
};

async function loadSummary() {
  try {
    const d = await (await api('/api/doctor/summary')).json();
    pill($('dPill'), d.dispenserConnected ? 'ok' : '', d.dispenserConnected ? 'Connected' : 'Not connected');
    pill($('pPill'), d.printerConnected ? 'ok' : 'off', d.printerConnected ? 'Connected' : 'Not set up');
    $('today').textContent = d.patientsToday;
    const tb = $('recent'); tb.innerHTML = '';
    if (!d.recent.length) { tb.innerHTML = '<tr><td colspan="3" class="hint">No prescriptions yet.</td></tr>'; return; }
    const cls = { pending: 'warn', dispensing: 'warn', dispensed: 'ok', failed: '' };
    d.recent.forEach(p => {
      const tr = document.createElement('tr');
      [p.code, p.patient_name].forEach(v => { const td = document.createElement('td'); td.textContent = v; tr.appendChild(td); });
      const td = document.createElement('td'); const sp = document.createElement('span'); sp.className = 'pill ' + (cls[p.status] ?? 'off'); sp.textContent = p.status; td.appendChild(sp); tr.appendChild(td);
      tb.appendChild(tr);
    });
  } catch { /* keep last values */ }
}

async function loadMedicines() {
  try {
    const list = await (await api('/api/doctor/medicines')).json();
    $('medOptions').innerHTML = '';
    list.forEach(m => { stock[m.medicine.toLowerCase()] = m.qty; const o = document.createElement('option'); o.value = m.medicine; $('medOptions').appendChild(o); });
  } catch { /* optional feature */ }
}

$('logout').onclick = async () => { await fetch('/api/auth/logout', { method: 'POST' }); location.href = '/login.html'; };
(async () => { try { const me = await (await api('/api/auth/me')).json(); doctorName = me.name || me.username; $('who').textContent = doctorName; } catch {} })();
loadMedicines(); loadSummary(); setInterval(loadSummary, 5000); setInterval(loadMedicines, 30000);

// ---- Type a MediFlow ID and the patient's details fill in automatically ----
const pidInput = $('pid');
const pidHint = document.createElement('p');
pidHint.className = 'hint';
pidInput.insertAdjacentElement('afterend', pidHint);
let lookupTimer;

async function lookupPatient() {
  const id = pidInput.value.trim().toUpperCase();
  pidHint.textContent = ''; pidHint.style.color = '';
  if (!id) return;                                   // no ID is fine: walk-in patient
  if (!/^MF-\d{8}$/.test(id)) { pidHint.textContent = 'IDs look like MF-12345678.'; return; }
  pidInput.value = id;
  try {
    const r = await api('/api/patient/lookup/' + encodeURIComponent(id));
    if (r.status === 404) { pidHint.textContent = 'No patient found with this ID.'; pidHint.style.color = 'var(--bad)'; return; }
    if (!r.ok) return;
    const p = await r.json();
    $('pname').value = p.name; $('pdob').value = p.dob;
    if (p.weight && !$('pwt').value) $('pwt').value = p.weight;
    pidHint.textContent = 'Patient found. Details filled in.'; pidHint.style.color = 'var(--ok)';
  } catch { /* offline or logged out: leave the form as it is */ }
}
pidInput.addEventListener('input', () => { clearTimeout(lookupTimer); lookupTimer = setTimeout(lookupPatient, 400); });
pidInput.addEventListener('blur', lookupPatient);
