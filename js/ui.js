// Bedienoberfläche: Kopfleiste, Bauleiste, Infofenster, Meldungen
import { BUILDINGS, TRAITS, COATS, GOALS, ECON, ROLES, SKILLS, BODIES, NOISE, SPONSOR, ENERGY } from './data.js';
import { G, on, fmtMoney, fmtTime, msg } from './state.js';
import { def, byId, removeBuilding } from './world.js';
import { dogById, liveDogs, mood, moodText, ageText, match, fee, he, healthText, adoptBlock, trainingGoal, goalName, has } from './dogs.js';
import { staffById, hire, fire, taskText, salary } from './staff.js';
import { ofType } from './world.js';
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
  for (const [type, d] of Object.entries(BUILDINGS)) {
    if (d.cat !== 'bau') continue;
    const b = btn(`<img src="assets/sprites/${d.sprite}.png" alt=""><span>${d.name}</span><em>${fmtMoney(d.cost)}</em>`, `${d.name} – ${d.desc}`, () => actions.tool({ kind: 'build', type }), 'build');
    b.dataset.tool = 'build:' + type;
  }
  // Deko in einer eigenen Leiste darüber
  const deko = $('#deko-bar');
  for (const [type, d] of Object.entries(BUILDINGS)) {
    if (d.cat !== 'deko') continue;
    const b = document.createElement('button'); b.className = 'tb build'; b.dataset.tip = `${d.name} – ${d.desc}${type === 'laterne' || type === 'bank' ? '' : ' Dämpft Lärm.'}`;
    b.innerHTML = `<img src="assets/sprites/${d.sprite}.png" alt=""><span>${d.name}</span><em>${fmtMoney(d.cost)}</em>`;
    b.onclick = () => actions.tool({ kind: 'build', type }); b.dataset.tool = 'build:' + type; deko.appendChild(b);
  }
  const db = btn('<img src="assets/sprites/baum.png" alt=""><span>Deko</span><em>Bäume &amp; Co.</em>', 'Deko macht Besucher froh, bringt Spenden und dämpft Lärm.', () => deko.classList.toggle('hidden'));
  db.id = 'btn-deko';
  sep();
  btn('<i class="ico ico-path"></i><span>Weg</span><em>10 € je Feld</em>', 'Wege anlegen: Klicken und ziehen. Auf Wegen sind alle schneller unterwegs.', () => actions.tool({ kind: 'path' })).dataset.tool = 'path';
  btn('<i class="ico ico-remove"></i><span>Abreißen</span><em>50 % zurück</em>', 'Gebäude, Deko oder Wege entfernen.', () => actions.tool({ kind: 'remove' })).dataset.tool = 'remove';
  const nb = btn('<i class="ico ico-noise"></i><span>Lärm</span><em>anzeigen</em>', 'Lärm-Ansicht: Rote Flächen zeigen bellende Hunde, blaue Kreise dämpfende Pflanzen.', () => { G.showNoise = !G.showNoise; nb.classList.toggle('on', G.showNoise); });
  sep();
  btn(`<img src="assets/sprites/pfleger-b.png" alt=""><span>Team</span><em id="staff-count"></em>`, 'Dein Team: Pfleger, Tierärztin, Trainer und Vermittlerin einstellen und verwalten.', () => openPanel('team'));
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
  deko.addEventListener('mousemove', showTip);
  deko.addEventListener('mouseleave', () => tip.classList.add('hidden'));
  function showTip(e) {
    const t = e.target.closest('[data-tip]');
    if (!t) { tip.classList.add('hidden'); return; }
    tip.textContent = t.dataset.tip; tip.classList.remove('hidden');
    const r = t.getBoundingClientRect();
    tip.style.left = Math.min(window.innerWidth - tip.offsetWidth - 8, Math.max(8, r.left + r.width / 2 - tip.offsetWidth / 2)) + 'px';
    tip.style.top = (r.top - tip.offsetHeight - 8) + 'px';
  }

  document.querySelectorAll('#speed button').forEach((b) => b.onclick = () => actions.speed(+b.dataset.s));
  $('#panel').addEventListener('change', (e) => {
    const sel = e.target.closest('select[data-focus]'); if (!sel) return;
    const d = dogById(+sel.dataset.focus); if (d) { d.focus = sel.value; renderPanel(); }
  });
  $('#panel').addEventListener('click', (e) => {
    const a = e.target.closest('[data-act]'); if (!a) return;
    const id = +a.dataset.id;
    const act = a.dataset.act;
    if (act === 'close') closePanel();
    else if (act === 'dog') { G.sel = { kind: 'dog', id }; openPanel('dog', id); actions.focus('dog', id); }
    else if (act === 'visitor') { G.sel = { kind: 'visitor', id }; openPanel('visitor', id); actions.focus('visitor', id); }
    else if (act === 'staff') { G.sel = { kind: 'staff', id }; openPanel('staff', id); actions.focus('staff', id); }
    else if (act === 'hire') {
      const role = a.dataset.role || 'pfleger';
      if (G.S.money < ROLES[role].hire) return toast('Nicht genug Geld für eine neue Stelle.', 'bad');
      hire(role); openPanel('team');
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
  $('#btn-deko').classList.toggle('on', !$('#deko-bar').classList.contains('hidden'));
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
  const k = `${d.body}-${d.coat}`;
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
      const where = { kennel: 'ist im Zwinger', yard: 'tobt im Auslauf', leash: 'ist an der Leine unterwegs', toowner: 'geht zu den neuen Menschen', clinic: 'ist in der Tierklinik', training: 'trainiert gerade' }[d.state] || '';
      h = head(esc(d.name), `${esc(d.breed)} · ${(BODIES[d.body] || BODIES.mittel).name} · ${d.sex === 'w' ? 'Hündin' : 'Rüde'} · ${ageText(d)} · ${COATS[d.coat].name}`) +
        `<div class="dogtop">${portraitOf(d)}<div class="mood"><div class="lbl">Laune: <b>${moodText(m)}</b></div>${bar(m, needCls(m))}<div class="small">${esc(d.name)} ${where}. Seit ${S.day - d.arrived === 0 ? 'heute' : S.day - d.arrived + (S.day - d.arrived === 1 ? ' Tag' : ' Tagen')} im Pfotenhof.</div></div></div>` +
        `<div class="needs">` +
        `<div><span>Hunger</span>${bar(d.needs.hunger, needCls(d.needs.hunger))}</div>` +
        `<div><span>Bewegung</span>${bar(d.needs.exercise, needCls(d.needs.exercise))}</div>` +
        `<div><span>Zuneigung</span>${bar(d.needs.affection, needCls(d.needs.affection))}</div></div>` +
        `<h3>Charakter</h3><div class="chips">${d.traits.map((t) => `<span class="chip" title="${esc(TRAITS[t].desc)}">${TRAITS[t].name}</span>`).join('')}</div>` +
        `<ul class="traitdesc">${d.traits.map((t) => `<li><b>${TRAITS[t].name}:</b> ${esc(TRAITS[t].desc)}</li>`).join('')}</ul>` +
        (d.noiseIn > NOISE.hearAt ? `<p class="warnline">Es ist zu laut hier – das stresst ${esc(d.name)}. Büsche und Bäume in der Nähe dämpfen den Lärm.</p>` : '') +
        `<h3>Gesundheit</h3><p class="${d.health.known && d.health.cond === 'gesund' ? '' : 'warnline'}">${esc(healthText(d))}</p>` +
        (!d.health.known ? `<p class="small">${ofType('klinik').length && S.staff.some((x) => x.role === 'tierarzt') ? 'Die Tierärztin kümmert sich darum.' : 'Der Tierarzt aus dem Ort kommt jeden Morgen um 9 Uhr – oder du baust eine eigene Tierklinik.'}</p>` : '') +
        `<h3>Fertigkeiten</h3><div class="needs">${Object.entries(SKILLS).map(([k, sk]) => `<div><span>${sk.name}</span>${bar(d.skills[k], d.skills[k] >= 100 ? 'ok' : 'mid')}</div>`).join('')}` +
        (has(d, 'aengstlich') ? `<div><span>Vertrauen</span>${bar(d.trust, 'mid')}</div>` : '') + `</div>` +
        `<div class="focus"><label>Training: <select data-focus="${d.id}">` +
        [['auto', 'automatisch'], ...Object.entries(SKILLS).map(([k, sk]) => [k, sk.name]), ...(has(d, 'aengstlich') ? [['vertrauen', 'Vertrauen']] : [])]
          .map(([k, n]) => `<option value="${k}"${d.focus === k ? ' selected' : ''}>${n}</option>`).join('') + `</select></label>` +
        `<span class="small">${trainingGoal(d) ? 'als Nächstes: ' + goalName(trainingGoal(d)) : 'alles gelernt'}${S.staff.some((x) => x.role === 'trainer') ? '' : ' · noch kein Trainer im Team'}</span></div>` +
        `<h3>Vorgeschichte</h3><p>${esc(d.story)}</p>` +
        (d.pate ? `<p class="love">Pate: ${esc(d.pate)} (${fmtMoney(SPONSOR.perDay)} am Tag)</p>` : '') +
        `<p class="small">Schutzgebühr bei Vermittlung: ${fmtMoney(fee(d))}</p>`;
      if (G.S.visitors.some((v) => v.state === 'wait')) h += `<p class="small">Tipp: Im Fenster „Besucher“ siehst du, zu wem ${esc(d.name)} passt.</p>`;
    }
  } else if (panel.kind === 'visitor') {
    const v = visitorById(panel.id);
    if (!v) { closePanel(); return; }
    h = head(esc(v.name), 'Interessent') + `<ul class="profile">${profileText(v.profile).map((t) => `<li>${t}</li>`).join('')}</ul>`;
    const fav = v.favorite && dogById(v.favorite);
    if (v.state === 'wait') {
      h += fav ? `<p class="love">Hat sich in <b>${esc(fav.name)}</b> verguckt.</p>` : '<p>Hat sich umgesehen und wartet auf deinen Vorschlag.</p>';
      if (v.advisor) h += `<p class="small">${esc(v.advisor)} berät – die Besucher warten doppelt so lange.</p>`;
      const dogs = liveDogs().filter((d) => d.state !== 'toowner').map((d) => ({ d, ...match(d, v) })).sort((a, b) => b.score - a.score);
      h += `<h3>Welcher Hund passt?</h3><div class="matches">` + dogs.map(({ d, score, why }) => {
        const block = adoptBlock(d), ok = d.state === 'kennel' && !d.busy && !block;
        const pros = why.filter((w) => w[0] > 0).map((w) => `<li class="pro">${esc(w[1])}</li>`).join('');
        const cons = why.filter((w) => w[0] < 0).map((w) => `<li class="con">${esc(w[1])}</li>`).join('');
        return `<div class="match"><div class="mh"><a data-act="dog" data-id="${d.id}">${esc(d.name)}</a><span class="pct ${score >= 65 ? 'good' : score >= 45 ? 'mid' : 'bad'}">${score} %</span></div>${bar(score, score >= 65 ? 'ok' : score >= 45 ? 'mid' : 'low')}<ul>${pros}${cons}</ul>` +
          (ok ? `<button class="btn" data-act="adopt" data-id="${d.id}" data-v="${v.id}">${esc(d.name)} vermitteln</button>` : `<div class="small">${block ? esc(block) : 'Gerade unterwegs – später nochmal öffnen.'}</div>`) + '</div>';
      }).join('') + `</div><button class="btn ghost" data-act="decline" data-id="${v.id}">Kein passender Hund dabei</button>`;
    } else if (v.state === 'arrive' || v.state === 'browse') h += '<p>Schaut sich gerade im Tierheim um. Danach wartet die Person am Empfang auf dich.</p>';
    else h += '<p>Ist auf dem Heimweg.</p>';
  } else if (panel.kind === 'staff') {
    const s = staffById(panel.id);
    if (!s) { closePanel(); return; }
    h = head(esc(s.name), ROLES[s.role].name) + `<p>${esc(s.name)} ${taskText(s)}.</p>` +
      `<div class="needs"><div><span>Energie</span>${bar(s.energy, s.energy < ENERGY.breakAt ? 'low' : s.energy < ENERGY.tiredBelow ? 'mid' : 'ok')}</div></div>` +
      `<p class="small">${esc(ROLES[s.role].desc)}</p><p class="small">Arbeitszeit 7–19 Uhr · Lohn ${fmtMoney(salary(s))} am Tag · heute erledigt: ${s.done} Aufgaben${s.energy < ENERGY.tiredBelow ? ' · müde und langsamer' : ''}</p>` +
      `<button class="btn ghost" data-act="fire" data-id="${s.id}">Entlassen</button>`;
  } else if (panel.kind === 'team') {
    h = head('Team', `${S.staff.length} im Team · Löhne ${fmtMoney(S.staff.reduce((a, x) => a + salary(x), 0))} am Tag`) +
      `<div class="list">${S.staff.map((s) => `<div class="row"><img src="assets/sprites/${s.sprite}.png" alt=""><div><a data-act="staff" data-id="${s.id}">${esc(s.name)}</a> <span class="small">${ROLES[s.role].name}</span><div class="small">${taskText(s)}</div>${bar(s.energy, s.energy < ENERGY.breakAt ? 'low' : s.energy < ENERGY.tiredBelow ? 'mid' : 'ok')}</div></div>`).join('')}</div>` +
      `<h3>Einstellen</h3><div class="hire">${Object.entries(ROLES).map(([k, r]) => `<div class="match"><div class="mh"><b>${r.name}</b><span class="small">${fmtMoney(r.hire)} + ${fmtMoney(r.salary)}/Tag</span></div><div class="small">${esc(r.desc)}</div><button class="btn" data-act="hire" data-role="${k}">${r.name} einstellen</button></div>`).join('')}</div>` +
      (ofType('personalhaus').length ? '' : `<p class="small">Tipp: Im Personalhaus erholt sich dein Team fast dreimal so schnell.</p>`);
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
 if (b.type === 'klinik') {
      const vets = S.staff.filter((x) => x.role === 'tierarzt');
      const open = liveDogs().filter((g) => !g.health.known || g.health.cond !== 'gesund');
      h += (vets.length ? `<p>Hier arbeitet ${vets.map((x) => `<a data-act="staff" data-id="${x.id}">${esc(x.name)}</a>`).join(', ')}.</p>` : '<p class="warnline">Noch keine Tierärztin im Team.</p>') +
        (open.length ? `<p class="small">Offen: ${open.map((g) => `<a data-act="dog" data-id="${g.id}">${esc(g.name)}</a> (${esc(healthText(g))})`).join(', ')}</p>` : '<p class="small">Alle Hunde sind untersucht und gesund.</p>');
    }
    if (b.type === 'trainingsplatz') {
      const ds = G.S.dogs.filter((g) => g.field === b.id && g.state === 'training');
      h += ds.length ? `<p>Im Training: ${ds.map((g) => `<a data-act="dog" data-id="${g.id}">${esc(g.name)}</a>`).join(', ')}</p>` : '<p>Gerade leer.</p>';
      if (!S.staff.some((x) => x.role === 'trainer')) h += '<p class="warnline">Noch kein Trainer im Team.</p>';
    }
    if (b.type === 'personalhaus') {
      const ps = S.staff.filter((x) => x.task && x.task.type === 'break' && x.task.bid === b.id);
      h += ps.length ? `<p>Macht gerade Pause: ${ps.map((x) => esc(x.name)).join(', ')}</p>` : '<p>Gerade macht niemand Pause.</p>';
    }
    if (d.cat !== 'fest') h += `<button class="btn ghost" data-act="remove" data-id="${b.id}">Abreißen (${fmtMoney(Math.round(d.cost * ECON.refund))} zurück)</button>`;
  } else if (panel.kind === 'log') {
    const y = S.yesterday;
    const fin = y ? `<h3>Gestern</h3><table class="fin">${Object.entries(y.in).map(([k, v]) => `<tr><td>${k}</td><td class="in">+${fmtMoney(v)}</td></tr>`).join('')}${Object.entries(y.out).map(([k, v]) => `<tr><td>${k}</td><td class="out">−${fmtMoney(v)}</td></tr>`).join('')}</table>` : '';
    h = head('Logbuch', `${S.stats.adopted} vermittelt · ${S.stats.returned} zurückgebracht · ${S.stats.postcards} Postkarten`) + fin +
      `<h3>Meldungen</h3><div class="log">${S.log.map((m) => `<div class="lm ${m.kind}"><span>Tag ${m.day}, ${fmtTime(m.min)}</span> ${esc(m.text)}</div>`).join('')}</div>`;
  }
  if (h !== lastHtml && !(document.activeElement && document.activeElement.tagName === 'SELECT' && el.contains(document.activeElement))) {
    const scroll = el.querySelector('.scroll')?.scrollTop || 0;
    el.innerHTML = `<div class="scroll">${h}</div>`;
    el.querySelector('.scroll').scrollTop = scroll;
    lastHtml = h;
  }
  el.classList.remove('hidden');
}
