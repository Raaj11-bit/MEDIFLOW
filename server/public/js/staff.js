const $ = id => document.getElementById(id);
const td = (tr, v) => { const c = document.createElement('td'); if (v instanceof Node) c.appendChild(v); else c.textContent = v; tr.appendChild(c); };

function dotList(el, items, empty) {
  el.innerHTML = '';
  if (!items.length) { el.innerHTML = `<span class="hint">${empty}</span>`; return; }
  items.forEach(i => {
    const d = document.createElement('div'), dot = document.createElement('span');
    dot.className = 'dot' + (i.online ? ' on' : '');
    d.append(dot, `${i.name} · ${i.online ? 'online' : 'offline'}`); el.appendChild(d);
  });
}

async function load() {
  try {
    const r = await fetch('/api/staff/status');
    if (r.status === 401) { location.href = '/login.html'; return; }
    const d = await r.json();

    $('nDocs').textContent = d.doctors.filter(x => x.online).length;
    $('nMacs').textContent = d.machines.filter(x => x.online).length;
    const low = d.inventory.filter(i => i.low);
    $('nLow').textContent = low.length;
    $('banner').hidden = low.length === 0;
    $('banner').textContent = low.length ? 'Reload needed: ' + low.map(i => `${i.medicine} (${i.machine_id} slot ${i.slot}, ${i.qty} left)`).join(', ') : '';

    dotList($('docs'), d.doctors, 'No doctors yet.');
    dotList($('macs'), d.machines, 'No machines yet.');

    const inv = $('inv'); inv.innerHTML = '';
    if (!d.inventory.length) inv.innerHTML = '<tr><td colspan="5" class="hint">No slots set up.</td></tr>';
    d.inventory.forEach(i => {
      const tr = document.createElement('tr');
      const bar = document.createElement('div'), fill = document.createElement('span');
      bar.className = 'bar' + (i.qty === 0 ? ' empty' : i.low ? ' low' : '');
      fill.style.width = Math.min(100, Math.round(i.qty / Math.max(20, i.qty) * 100)) + '%'; bar.appendChild(fill);
      [i.machine_id, i.slot, i.medicine, i.qty, bar].forEach(v => td(tr, v)); inv.appendChild(tr);
    });

    const log = $('log'); log.innerHTML = '';
    if (!d.log.length) log.innerHTML = '<tr><td colspan="3" class="hint">Nothing dispensed yet.</td></tr>';
    d.log.forEach(l => {
      const tr = document.createElement('tr'), p = document.createElement('span');
      p.className = 'pill ' + (l.result === 'ok' ? 'ok' : ''); p.textContent = l.result;
      td(tr, new Date(l.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })); td(tr, l.code); td(tr, p); log.appendChild(tr);
    });
  } catch { /* keep last values */ }
}

$('save').onclick = async () => {
  const body = { machine_id: $('im').value.trim(), slot: $('is').value, qty: $('iq').value, medicine: $('in').value.trim() };
  const r = await fetch('/api/staff/inventory', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json();
  $('msg').textContent = r.ok ? 'Slot saved.' : (d.error || 'Could not save.'); $('msg').className = 'msg ' + (r.ok ? 'ok' : 'err');
  if (r.ok) load();
};
async function cardAction(url, body, done) {
  const msg = (text, cls) => { $('cardMsg').textContent = text; $('cardMsg').className = 'msg ' + cls; };
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (r.status === 401) { location.href = '/login.html'; return; }
    const d = await r.json();
    if (!r.ok) return msg(d.error || 'Could not save.', 'err');
    msg(done(d), 'ok'); $('cnum').value = '';
  } catch { msg('Cannot reach the server.', 'err'); }
}
$('cardLink').onclick = () => cardAction('/api/staff/card', { patient_id: $('cpid').value, card: $('cnum').value }, d => `Card linked to ${d.name}.`);
$('cardRemove').onclick = () => cardAction('/api/staff/card/remove', { patient_id: $('cpid').value }, () => 'Card removed.');
$('logout').onclick = async () => { await fetch('/api/auth/logout', { method: 'POST' }); location.href = '/login.html'; };
load(); setInterval(load, 5000);
