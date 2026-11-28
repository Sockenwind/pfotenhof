// Bedienoberfläche: Kopfleiste, Bauleiste, Infofenster, Meldungen
import { BUILDINGS, TRAITS, COATS, GOALS, ECON } from './data.js';
import { G, on, fmtMoney, fmtTime, msg } from './state.js';
import { def, byId, removeBuilding } from './world.js';
import { dogById, liveDogs, mood, moodText, ageText, match, fee, he } from './dogs.js';
import { staffById, hire, fire, taskText } from './staff.js';
import { visitorById, waiting, profileText, adopt, decline } from './visitors.js';
import { dogImage, spr } from './render.js';

const $ = (s) => document.querySelector(s);
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const PAW = '<svg class="paw" viewBox="0 0 24 24"><ellipse cx="12" cy="16" rx="5.2" ry="4.4"/><ellipse cx="5.2" cy="10.4" rx="2.2" ry="2.8"/><ellipse cx="9.3" cy="6.2" rx="2.2" ry="2.9"/><ellipse cx="14.7" cy="6.2" rx="2.2" ry="2.9"/><ellipse cx="18.8" cy="10.4" rx="2.2" ry="2.8"/></svg>';

export function initUI(actions) {
  const bar = $('#bar');
  const btn = (html, title, onClick, cls = '') => {
    const b = document.createElement('button'); b.className = 'tb ' + cls; b.innerHTML = html; b.dataset.tip = title; b.onclick = onClick; bar.appendChild(b); return b;
  };
  const sep = () => { const s = document.createElement('span'); s.className = 'sep'; bar.appendChild(s); };
  for (const cat of ['bau', 'deko']) {
    for (const [type, d] of Object.entries(BUILDINGS)) {
      if (d.cat !== cat) continue;
      const b = btn(`<img src="assets/sprites/${d.sprite}.png" alt=""><span>${d.name}</span><em>${fmtMoney(d.cost)}</em>`, `${d.name} – ${d.desc}`, () => actions.tool({ kind: 'build', type }), 'build');
      b.dataset.tool = 'build:' + type;
    }
    sep();
  }
  btn('<i class="ico ico-path"></i><span>Weg</span><em>10 € je Feld</em>', 'Wege anlegen: Klicken und ziehen. Auf Wegen sind alle schneller unterwegs.', () => actions.tool({ kind: 'path' })).dataset.tool = 'path';
  btn('<i class="ico ico-remove"></i><span>Abreißen</span><em>50 % zurück</em>', 'Gebäude, Deko oder Wege entfernen.', () => actions.tool({ kind: 'remove' })).dataset.tool = 'remove';
  sep();
  btn(`<img src="assets/sprites/pfleger-b.png" alt=""><span>Pfleger</span><em id="staff-count"></em>`, 'Dein Team: Pfleger einstellen und verwalten.', () => openPanel('team'));
  const vb = btn(`<img src="assets/sprites/familie-a.png" alt=""><span>Besucher</span><em id="visitor-count"></em>`, 'Interessenten, die am Empfang auf eine Vermittlung warten.', () => openPanel('visitors'));
  vb.id = 'btn-visitors';
  btn('<i class="ico ico-log"></i><span>Logbuch</span><em>&nbsp;</em>', 'Alle Meldungen und die Finanzen.', () => openPanel('log'));

  // Tooltips
  const tip = $('#tip');
  bar.addEventListener('mousemove', (e) => {
    const t = e.target.closest('[data-tip]');
    if (!t) { tip.classList.add('hidden'); return; }
    tip.textContent = t.dataset.tip; tip.classList.remove('hidden');
    const r = t.getBoundingClientRect();
    tip.style.left = Math.min(window.innerWidth - tip.offsetWidth - 8, Math.max(8, r.left + r.width / 2 - tip.offsetWidth / 2)) + 'px';
    tip.style.top = (r.top - tip.offsetHeight - 8) + 'px';
  });
  bar.addEventListener('mouseleave', () => tip.classList.add('hidden'));

  document.querySelectorAll('#speed button').forEach((b) => b.onclick = () => actions.speed(+b.dataset.s));
  $('#panel').addEventListener('click', (e) => {
    const a = e.target.closest('[data-act]'); if (!a) return;
    const id = +a.dataset.id;
    const act = a.dataset.act;
    if (act === 'close') closePanel();
    else if (act === 'dog') { G.sel = { kind: 'dog', id }; openPanel('dog', id); actions.focus('dog', id); }
    else if (act === 'visitor') { G.sel = { kind: 'visitor', id }; openPanel('visitor', id); actions.focus('visitor', id); }
    else if (act === 'staff') { G.sel = { kind: 'staff', id }; openPanel('staff', id); actions.focus('staff', id); }
    else if (act === 'hire') {
      if (G.S.money < ECON.hireCost) return toast('Nicht genug Geld für eine neue Stelle.', 'bad');
      hire(); openPanel('team');
    } else if (act === 'fire') { const e2 = fire(staffById(id)); if (e2) toast(e2, 'bad'); openPanel('team'); }
    else if (act === 'adopt') {
      const v = visitorById(+a.dataset.v), d = dogById(id);
      if (!v || !d) return;
      const err = adopt(v, d); if (err) return toast(err, 'bad');
      G.sel = null; closePanel();
    } else if (act === 'decline') { const v = visitorById(id); if (v) decline(v); closePanel(); }
    else if (act === 'remove') {
      const b = byId(id); if (!b) return;
      const err = removeBuilding(b); if (err) return toast(err, 'bad');
      closePanel(); G.sel = null;
    }
  });

  on((type, m) => {
    if (type === 'msg') toast(m.text, m.kind, m.ref, actions);
    if (type === 'saved') { const s = $('#saved'); s.classList.add('on'); setTimeout(() => s.classList.remove('on'), 1200); }
    if (type === 'goal') refreshTop(true);
  });
}

// Einblendung unten links
export function toast(text, kind = 'info', ref = null, actions = null) {
  const box = $('#toasts');
  const t = document.createElement('div'); t.className = 'toast ' + kind; t.textContent = text;
  if (ref && actions) { t.classList.add('link'); t.onclick = () => { G.sel = { kind: ref.kind, id: ref.id }; openPanel(ref.kind, ref.id); actions.focus(ref.kind, ref.id); }; }
  box.prepend(t);
  while (box.children.length > 4) box.lastChild.remove();
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 500); }, kind === 'info' ? 6000 : 9000);
}

let lastTop = '';
export function refreshTop(force) {
  const S = G.S;
  const repFull = Math.floor(S.rep), half = S.rep - repFull >= 0.5;
  let paws = '';
  for (let i = 0; i < 5; i++) paws += `<span class="p ${i < repFull ? 'on' : i === repFull && half ? 'half' : ''}">${PAW}</span>`;
  const g = GOALS[S.goal];
  const dogs = liveDogs().filter((d) => d.state !== 'gone').length;
  const kennels = S.buildings.filter((b) => b.type === 'zwinger').length;
  const html = [
    `<b class="${S.money < 0 ? 'neg' : ''}">${fmtMoney(S.money)}</b>`,
    paws,
    `${dogs}/${kennels}`,
    `Tag ${S.day} · ${fmtTime(S.min)}`,
    g ? `Ziel: ${esc(g.text)}` : 'Alle Ziele erreicht!',
    `${S.stats.adopted}`,
  ];
  const key = html.join('|') + G.speed;
  if (!force && key === lastTop) return;
  lastTop = key;
  $('#st-money').innerHTML = html[0];
  $('#st-rep').innerHTML = paws; $('#st-rep').dataset.tip = `Ruf: ${S.rep.toFixed(1)} von 5 Pfoten`;
  $('#st-dogs').innerHTML = `<span class="lbl">Hunde</span> ${html[2]}`;
  $('#st-adopted').innerHTML = `<span class="lbl">Vermittelt</span> ${html[5]}`;
  $('#st-time').textContent = html[3];
  $('#goal').textContent = html[4];
  document.querySelectorAll('#speed button').forEach((b) => b.classList.toggle('on', +b.dataset.s === G.speed));
  $('#staff-count').textContent = `${S.staff.length} im Team`;
  const w = waiting().length;
  $('#visitor-count').textContent = w ? `${w} warten` : 'niemand wartet';
  $('#btn-visitors').classList.toggle('alert', w > 0);
  document.querySelectorAll('#bar [data-tool]').forEach((b) => {
    const t = G.tool, k = t ? (t.kind === 'build' ? 'build:' + t.type : t.kind) : '';
    b.classList.toggle('on', b.dataset.tool === k);
  });
}

// ---------- Infofenster ----------
let panel = null;
export function openPanel(kind, id) { panel = { kind, id }; renderPanel(); }
export function closePanel() { panel = null; $('#panel').classList.add('hidden'); G.sel = null; }
export const panelOpen = () => panel;

const bar = (v, cls = '') => `<div class="bar ${cls}"><i style="width:${Math.round(v)}%"></i></div>`;
const needCls = (v) => v < 25 ? 'low' : v < 55 ? 'mid' : 'ok';

function portrait(d) {
  const s = dogImage(d, 'sitzt'); if (!s) return '';
  try { return `<img class="portrait" src="${s.img.toDataURL()}" alt="">`; } catch (e) { return ''; }
}
const portraitCache = new Map();
function portraitOf(d) {
  const k = d.coat;
  if (!portraitCache.has(k)) portraitCache.set(k, portrait(d));
  return portraitCache.get(k);
}

let lastHtml = '';
export function renderPanel() {
  const el = $('#panel');
  if (!panel) { el.classList.add('hidden'); return; }
  let h = '';
  const S = G.S;
  const head = (title, sub = '') => `<div class="ph"><div><h2>${title}</h2>${sub ? `<div class="sub">${sub}</div>` : ''}</div><button class="x" data-act="close" title="Schließen">✕</button></div>`;
  if (panel.kind === 'dog') {
    const d = dogById(panel.id);
    if (!d || d.state === 'gone') { h = head('Vermittelt') + `<p>${d ? esc(d.name) + ' hat ein neues Zuhause gefunden.' : ''}</p>`; }
    else {
      const m = mood(d);
      const where = { kennel: 'ist im Zwinger', yard: 'tobt im Auslauf', leash: 'ist an der Leine unterwegs', toowner: 'geht zu den neuen Menschen' }[d.state] || '';
      h = head(esc(d.name), `${esc(d.breed)} · ${d.sex === 'w' ? 'Hündin' : 'Rüde'} · ${ageText(d)} · ${COATS[d.coat].name}`) +
        `<div class="dogtop">${portraitOf(d)}<div class="mood"><div class="lbl">Laune: <b>${moodText(m)}</b></div>${bar(m, needCls(m))}<div class="small">${esc(d.name)} ${where}. Seit ${S.day - d.arrived === 0 ? 'heute' : S.day - d.arrived + (S.day - d.arrived === 1 ? ' Tag' : ' Tagen')} im Pfotenhof.</div></div></div>` +
        `<div class="needs">` +
        `<div><span>Hunger</span>${bar(d.needs.hunger, needCls(d.needs.hunger))}</div>` +
        `<div><span>Bewegung</span>${bar(d.needs.exercise, needCls(d.needs.exercise))}</div>` +
        `<div><span>Zuneigung</span>${bar(d.needs.affection, needCls(d.needs.affection))}</div></div>` +
        `<h3>Charakter</h3><div class="chips">${d.traits.map((t) => `<span class="chip" title="${esc(TRAITS[t].desc)}">${TRAITS[t].name}</span>`).join('')}</div>` +
        `<ul class="traitdesc">${d.traits.map((t) => `<li><b>${TRAITS[t].name}:</b> ${esc(TRAITS[t].desc)}</li>`).join('')}</ul>` +
        `<h3>Vorgeschichte</h3><p>${esc(d.story)}</p>` +
        `<p class="small">Schutzgebühr bei Vermittlung: ${fmtMoney(fee(d))}</p>`;
    }
  } else if (panel.kind === 'visitor') {
    const v = visitorById(panel.id);
    if (!v) { closePanel(); return; }
    h = head(esc(v.name), 'Interessent') + `<ul class="profile">${profileText(v.profile).map((t) => `<li>${t}</li>`).join('')}</ul>`;
    const fav = v.favorite && dogById(v.favorite);
    if (v.state === 'wait') {
      h += fav ? `<p class="love">Hat sich in <b>${esc(fav.name)}</b> verguckt.</p>` : '<p>Hat sich umgesehen und wartet auf deinen Vorschlag.</p>';
      const dogs = liveDogs().filter((d) => d.state !== 'toowner').map((d) => ({ d, ...match(d, v) })).sort((a, b) => b.score - a.score);
      h += `<h3>Welcher Hund passt?</h3><div class="matches">` + dogs.map(({ d, score, why }) => {
        const ok = d.state === 'kennel' && !d.busy;
        const pros = why.filter((w) => w[0] > 0).map((w) => `<li class="pro">${esc(w[1])}</li>`).join('');
        const cons = why.filter((w) => w[0] < 0).map((w) => `<li class="con">${esc(w[1])}</li>`).join('');
        return `<div class="match"><div class="mh"><a data-act="dog" data-id="${d.id}">${esc(d.name)}</a><span class="pct ${score >= 65 ? 'good' : score >= 45 ? 'mid' : 'bad'}">${score} %</span></div>${bar(score, score >= 65 ? 'ok' : score >= 45 ? 'mid' : 'low')}<ul>${pros}${cons}</ul>` +
          (ok ? `<button class="btn" data-act="adopt" data-id="${d.id}" data-v="${v.id}">${esc(d.name)} vermitteln</button>` : `<div class="small">Gerade unterwegs – später nochmal öffnen.</div>`) + '</div>';
      }).join('') + `</div><button class="btn ghost" data-act="decline" data-id="${v.id}">Kein passender Hund dabei</button>`;
    } else if (v.state === 'arrive' || v.state === 'browse') h += '<p>Schaut sich gerade im Tierheim um. Danach wartet die Person am Empfang auf dich.</p>';
    else h += '<p>Ist auf dem Heimweg.</p>';
  } else if (panel.kind === 'staff') {
    const s = staffById(panel.id);
    if (!s) { closePanel(); return; }
    h = head(esc(s.name), 'Tierpflege') + `<p>${esc(s.name)} ${taskText(s)}.</p><p class="small">Arbeitszeit 7–19 Uhr · Lohn ${fmtMoney(ECON.salary)} am Tag · heute erledigt: ${s.done} Aufgaben</p>` +
      `<button class="btn ghost" data-act="fire" data-id="${s.id}">Entlassen</button>`;
  } else if (panel.kind === 'team') {
    h = head('Team', `${S.staff.length} Pfleger · Löhne ${fmtMoney(S.staff.length * ECON.salary)} am Tag`) +
      `<p class="small">Pfleger füttern, gehen Gassi, bringen Hunde in den Auslauf und kuscheln. Ein Pfleger schafft etwa drei bis vier Hunde.</p>` +
      `<div class="list">${S.staff.map((s) => `<div class="row"><img src="assets/sprites/${s.sprite}.png" alt=""><div><a data-act="staff" data-id="${s.id}">${esc(s.name)}</a><div class="small">${taskText(s)}</div></div></div>`).join('')}</div>` +
      `<button class="btn" data-act="hire">Pfleger einstellen (${fmtMoney(ECON.hireCost)}, dann ${fmtMoney(ECON.salary)} am Tag)</button>`;
  } else if (panel.kind === 'visitors') {
    const w = waiting(), others = S.visitors.filter((v) => v.state === 'arrive' || v.state === 'browse');
    h = head('Besucher', 'Interessenten im Pfotenhof') +
      (w.length ? `<h3>Warten am Empfang</h3><div class="list">${w.map((v) => `<div class="row"><img src="assets/sprites/${v.sprite}.png" alt=""><div><a data-act="visitor" data-id="${v.id}">${esc(v.name)}</a><div class="small">${profileText(v.profile).join(' · ')}</div></div></div>`).join('')}</div>` : '<p>Gerade wartet niemand. Besucher kommen zwischen 10 und 17 Uhr – je besser dein Ruf, desto mehr.</p>') +
      (others.length ? `<h3>Schauen sich um</h3><div class="list">${others.map((v) => `<div class="row"><img src="assets/sprites/${v.sprite}.png" alt=""><div><a data-act="visitor" data-id="${v.id}">${esc(v.name)}</a></div></div>`).join('')}</div>` : '');
  } else if (panel.kind === 'building') {
    const b = byId(panel.id);
    if (!b) { closePanel(); return; }
    const d = def(b);
    h = head(d.name) + `<p>${esc(d.desc)}</p>`;
    if (b.type === 'zwinger') {
      const dog = liveDogs().find((g) => g.kennel === b.id);
      h += dog ? `<p>Hier wohnt <a data-act="dog" data-id="${dog.id}">${esc(dog.name)}</a>.</p>` : '<p>Der Zwinger ist frei – bereit für einen neuen Hund.</p>';
    }
    if (b.type === 'auslauf') {
      const ds = G.S.dogs.filter((g) => g.yard === b.id && g.state === 'yard');
      h += ds.length ? `<p>Im Auslauf: ${ds.map((g) => `<a data-act="dog" data-id="${g.id}">${esc(g.name)}</a>`).join(', ')}</p>` : '<p>Gerade leer.</p>';
    }
    if (d.cat !== 'fest') h += `<button class="btn ghost" data-act="remove" data-id="${b.id}">Abreißen (${fmtMoney(Math.round(d.cost * ECON.refund))} zurück)</button>`;
  } else if (panel.kind === 'log') {
    const y = S.yesterday;
    const fin = y ? `<h3>Gestern</h3><table class="fin">${Object.entries(y.in).map(([k, v]) => `<tr><td>${k}</td><td class="in">+${fmtMoney(v)}</td></tr>`).join('')}${Object.entries(y.out).map(([k, v]) => `<tr><td>${k}</td><td class="out">−${fmtMoney(v)}</td></tr>`).join('')}</table>` : '';
    h = head('Logbuch', `${S.stats.adopted} vermittelt · ${S.stats.returned} zurückgebracht · ${S.stats.postcards} Postkarten`) + fin +
      `<h3>Meldungen</h3><div class="log">${S.log.map((m) => `<div class="lm ${m.kind}"><span>Tag ${m.day}, ${fmtTime(m.min)}</span> ${esc(m.text)}</div>`).join('')}</div>`;
  }
  if (h !== lastHtml) {
    const scroll = el.querySelector('.scroll')?.scrollTop || 0;
    el.innerHTML = `<div class="scroll">${h}</div>`;
    el.querySelector('.scroll').scrollTop = scroll;
    lastHtml = h;
  }
  el.classList.remove('hidden');
}
