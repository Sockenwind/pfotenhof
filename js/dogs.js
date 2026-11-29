// Hunde: Erzeugung, Bedürfnisse, Gesundheit, Fertigkeiten, Laune, Lärm, Passung zu Interessenten
import { TRAITS, DOG_NAMES, BODIES, COATS, STORIES, NEEDS, TIME, ECON, ILLNESS, VET, SKILLS, TRAINING, NOISE, SPONSOR, BUILDINGS } from './data.js';
import { G, nextId, pick, irnd, rnd, clamp, msg, money } from './state.js';
import { ofType, center, byId } from './world.js';

export const liveDogs = () => G.S.dogs.filter((d) => d.state !== 'gone');
export const dogById = (id) => G.S.dogs.find((d) => d.id === id);
export const freeKennels = () => ofType('zwinger').filter((k) => !G.S.dogs.some((d) => d.kennel === k.id && d.state !== 'gone'));
export const has = (d, t) => d.traits.includes(t);

function newName() {
  const free = DOG_NAMES.filter((n) => !G.S.usedNames.includes(n));
  const n = free.length ? pick(free) : `${pick(DOG_NAMES)} ${irnd(2, 9)}`;
  G.S.usedNames.push(n);
  return n;
}

function rollHealth() {
  let r = Math.random();
  for (const [cond, c] of Object.entries(ILLNESS)) {
    if ((r -= c.p) < 0) return { cond, ill: c.names ? pick(c.names) : null, known: false, left: 0, lastTreat: 0 };
  }
  return { cond: 'gesund', ill: null, known: false, left: 0, lastTreat: 0 };
}

function rollSkills(ageClass) {
  const s = {};
  for (const k of Object.keys(SKILLS)) {
    if (ageClass === 'puppy') s[k] = k === 'stubenrein' ? pick([0, 0, 50]) : 0;
    else if (ageClass === 'senior') s[k] = k === 'stubenrein' ? 100 : pick([0, 50, 100, 100]);
    else s[k] = pick([0, 0, 50, 100, 100]);
  }
  return s;
}

export function makeDog(kennel, opts = {}) {
  const traits = [];
  const keys = Object.keys(TRAITS).filter((t) => TRAITS[t].gen !== false);
  const want = Math.random() < 0.55 ? 2 : (Math.random() < 0.6 ? 1 : 3);
  while (traits.length < want) {
    const t = pick(keys);
    if (traits.includes(t) || traits.includes(TRAITS[t].not)) continue;
    traits.push(t);
  }
  const r = Math.random();
  const age = r < 0.18 ? rnd(0.25, 0.9) : r < 0.82 ? rnd(1, 8.5) : rnd(9, 14);
  const [story, kind] = pick(STORIES);
  const body = pick(['klein', 'mittel', 'mittel', 'gross']);
  const ac = age < 1 ? 'puppy' : age >= 9 ? 'senior' : 'adult';
  const d = {
    id: nextId(), name: newName(), body, breed: pick(BODIES[body].breeds), age: Math.round(age * 10) / 10,
    sex: Math.random() < 0.5 ? 'm' : 'w', coat: irnd(0, COATS.length - 1), traits, story, kind,
    needs: { hunger: irnd(35, 70), exercise: irnd(30, 70), affection: irnd(25, 65) },
    health: opts.healthy ? { cond: 'gesund', ill: null, known: true, left: 0, lastTreat: 0 } : rollHealth(),
    skills: rollSkills(ac), focus: 'auto', trust: 0, pate: null,
    kennel: kennel.id, yard: null, state: 'kennel', busy: null,
    x: 0, y: 0, pose: 'sitzt', flip: false, wander: null,
    arrived: G.S.day, yardUntil: 0, stress: 0,
  };
  placeInKennel(d, kennel);
  return d;
}

// Ältere Spielstände auf den Stand von Stufe 2 bringen
export function migrateDog(d) {
  d.body ||= 'mittel';
  d.health ||= { cond: 'gesund', ill: null, known: true, left: 0, lastTreat: 0 };
  d.skills ||= { leine: 50, kommandos: 50, allein: 50, stubenrein: 100 };
  d.focus ||= 'auto'; d.trust ||= 0; d.stress ||= 0;
  if (d.pate === undefined) d.pate = null;
}

export function placeInKennel(d, k) {
  const [cx, cy] = center(k);
  d.kennel = k.id; d.state = 'kennel'; d.yard = null;
  d.x = cx - 0.15 + rnd(-0.1, 0.1); d.y = cy + 0.2; d.flip = Math.random() < 0.5;
}

export const ageText = (d) => d.age < 1 ? `${Math.round(d.age * 12)} Monate` : `${Math.floor(d.age)} Jahr${Math.floor(d.age) === 1 ? '' : 'e'}`;
export const ageClass = (d) => d.age < 1 ? 'puppy' : d.age >= 9 ? 'senior' : 'adult';
export const fee = (d) => ECON.fee[ageClass(d)];
export const he = (d) => d.sex === 'w' ? 'sie' : 'er';
export const daysHere = (d) => G.S.day - d.arrived;

// ---------- Gesundheit ----------
export function healthText(d) {
  const h = d.health;
  if (!h.known) return 'noch nicht untersucht';
  if (h.cond === 'gesund') return 'gesund';
  return `${h.ill} – noch ${h.left} Behandlung${h.left === 1 ? '' : 'en'}`;
}
export function adoptBlock(d) {
  if (!d.health.known) return 'Muss erst tierärztlich untersucht werden.';
  if (d.health.cond !== 'gesund') return `In Behandlung: ${d.health.ill}.`;
  return null;
}
export const needsExam = (d) => !d.health.known;
export const needsTreatment = (d) => d.health.known && d.health.cond !== 'gesund' && d.health.lastTreat !== G.S.day;

export function examine(d, external = false) {
  const h = d.health;
  h.known = true;
  money(-(external ? VET.externalExam : VET.exam), 'Tierarzt');
  if (h.cond === 'gesund') { msg(`${d.name} ist untersucht und kerngesund – bereit für ein neues Zuhause.`, 'good', { kind: 'dog', id: d.id }); return; }
  h.left = ILLNESS[h.cond].treat;
  msg(`Befund für ${d.name}: ${h.ill}. ${h.left} Behandlung${h.left === 1 ? '' : 'en'} nötig.`, 'warn', { kind: 'dog', id: d.id });
}

export function treat(d, external = false) {
  const h = d.health, c = ILLNESS[h.cond];
  if (!c || h.cond === 'gesund') return;
  money(-Math.round(c.cost * (external ? VET.externalFactor : 1)), 'Tierarzt');
  h.left--; h.lastTreat = G.S.day;
  if (h.left <= 0) {
    msg(`${d.name} ist wieder gesund!`, 'good', { kind: 'dog', id: d.id });
    h.cond = 'gesund'; h.ill = null; h.left = 0;
  }
}

// ---------- Training ----------
export function trainingGoal(d) {
  if (d.focus === 'vertrauen') return has(d, 'aengstlich') ? 'vertrauen' : null;
  if (d.focus !== 'auto') return d.skills[d.focus] < 100 ? d.focus : null;
  if (has(d, 'aengstlich')) return 'vertrauen';
  let best = null, bv = 100;
  for (const k of Object.keys(SKILLS)) if (d.skills[k] < bv) { bv = d.skills[k]; best = k; }
  return best;
}
export const goalName = (g) => g === 'vertrauen' ? 'Vertrauen' : SKILLS[g]?.name || '';

export function applyTraining(d, onField) {
  const g = trainingGoal(d); if (!g) return;
  d.needs.exercise = clamp(d.needs.exercise + TRAINING.exercise, 0, 100);
  d.needs.affection = clamp(d.needs.affection + TRAINING.affection, 0, 100);
  if (g === 'vertrauen') {
    d.trust = clamp(d.trust + TRAINING.trust * (onField ? 1 : 0.5), 0, 100);
    if (d.trust >= 100) {
      d.traits = d.traits.map((t) => (t === 'aengstlich' ? 'vorsichtig' : t));
      G.S.stats.braver = (G.S.stats.braver || 0) + 1;
      if (d.focus === 'vertrauen') d.focus = 'auto';
      msg(`${d.name} hat Vertrauen gefasst und ist viel mutiger geworden!`, 'good', { kind: 'dog', id: d.id });
    }
    return;
  }
  const before = d.skills[g];
  d.skills[g] = clamp(before + (onField ? TRAINING.gain : TRAINING.gainNoField), 0, 100);
  if (before < 100 && d.skills[g] >= 100) {
    G.S.stats.trained = (G.S.stats.trained || 0) + 1;
    if (d.focus === g) d.focus = 'auto';
    msg(`${d.name} beherrscht jetzt: ${SKILLS[g].name}.`, 'good', { kind: 'dog', id: d.id });
  }
}

// ---------- Laune und Bedürfnisse ----------
export function mood(d) {
  const n = d.needs;
  let m = n.hunger * 0.35 + n.exercise * 0.3 + n.affection * 0.35;
  if (Math.min(n.hunger, n.exercise, n.affection) < 20) m -= 15;
  if (has(d, 'clown')) m += 8;
  if (d.stress) m -= d.stress;
  if (d.health && d.health.cond !== 'gesund') m -= ILLNESS[d.health.cond].mood;
  return clamp(Math.round(m), 0, 100);
}
export const moodText = (m) => m >= 80 ? 'glücklich' : m >= 60 ? 'zufrieden' : m >= 40 ? 'unruhig' : m >= 20 ? 'gestresst' : 'verzweifelt';

export function decayRate(d, need) {
  let r = NEEDS.decay[need];
  const big = d.body === 'gross', small = d.body === 'klein';
  if (need === 'exercise') { if (has(d, 'energie')) r *= 1.8; if (has(d, 'couch')) r *= 0.5; if (d.age >= 9) r *= 0.75; if (big) r *= 1.15; if (small) r *= 0.85; }
  if (need === 'affection') { if (has(d, 'aengstlich')) r *= 1.5; if (has(d, 'vorsichtig')) r *= 1.2; if (d.noiseIn > NOISE.hearAt) r *= 1.3; }
  if (need === 'hunger') { if (d.age < 1) r *= 1.2; if (big) r *= 1.15; }
  return r;
}

export function tickDogs(dt) {
  const m = G.S.min % 1440, night = m >= TIME.nightFrom || m < TIME.nightUntil;
  for (const d of liveDogs()) {
    if (d.state === 'away') continue;
    for (const k of ['hunger', 'exercise', 'affection']) {
      const r = decayRate(d, k) * (night ? NEEDS.nightFactor : 1);
      d.needs[k] = clamp(d.needs[k] - r * dt / 60, 0, 100);
    }
    if (d.state === 'yard') {
      d.needs.exercise = clamp(d.needs.exercise + NEEDS.yardPerHour * dt / 60, 0, 100);
      const mates = G.S.dogs.filter((o) => o !== d && o.yard === d.yard && o.state === 'yard').length;
      if (mates) d.needs.affection = clamp(d.needs.affection + 10 * dt / 60, 0, 100);
    }
    if (d.state === 'kennel' && d.noiseIn > NOISE.hearAt && !night) d.stress = Math.min(30, (d.stress || 0) + NOISE.stressPerHour * d.noiseIn * dt / 60);
    else if (d.stress) d.stress = Math.max(0, d.stress - dt / 60 * 1.5);
    if (d.noiseOut > 0.5 && !night && Math.random() < dt * 0.04 * d.noiseOut) d.barkUntil = G.S.abs + 3;
  }
  G.noiseT = (G.noiseT || 0) - dt;
  if (G.noiseT <= 0) { G.noiseT = 10; updateNoise(); }
}

// ---------- Lärm ----------
// Jeder Hund im Zwinger gibt Lärm ab (Stress, Langeweile); Nachbarn hören ihn, Deko dämpft
export function noiseOut(d) {
  if (d.state !== 'kennel') return 0;
  let e = 0;
  const mo = mood(d);
  if (mo < 45) e += (45 - mo) / 45;
  if (has(d, 'energie') && d.needs.exercise < 40) e += 0.4;
  if (has(d, 'aengstlich') && G.S.visitors.some((v) => Math.hypot(v.x - d.x, v.y - d.y) < 2.5)) e += 0.3;
  return clamp(e, 0, 1.2);
}
function dampAt(x, y) {
  let n = 0;
  for (const b of G.S.buildings) {
    if (BUILDINGS[b.type].cat !== 'deko' || b.type === 'laterne' || b.type === 'bank') continue;
    if (Math.hypot(b.x + 0.5 - x, b.y + 0.5 - y) <= NOISE.decoRadius) n++;
  }
  return n * NOISE.decoDamp;
}
export function noiseAt(x, y, except = null) {
  let n = 0;
  for (const o of liveDogs()) {
    if (o === except || !o.noiseOut) continue;
    const dist = Math.hypot(o.x - x, o.y - y);
    if (dist < NOISE.radius) n += o.noiseOut * (1 - dist / NOISE.radius);
  }
  return Math.max(0, n - dampAt(x, y));
}
export function updateNoise() {
  const dogs = liveDogs();
  for (const d of dogs) d.noiseOut = noiseOut(d);
  for (const d of dogs) d.noiseIn = d.state === 'kennel' ? noiseAt(d.x, d.y, d) : 0;
  const e = ofType('empfang')[0];
  G.noiseReception = e ? noiseAt(e.x + 1.5, e.y + 1.5) : 0;
}

// ---------- Passung Hund ↔ Interessent: Wert 0–100 und Gründe ----------
export function match(d, v) {
  const p = v.profile, t = (x) => has(d, x), sk = d.skills || {};
  let s = 60; const why = [];
  const add = (n, text) => { s += n; why.push([n, text]); };
  const ihm = d.sex === 'w' ? 'ihr' : 'ihm';
  if (t('energie')) {
    if (p.activity === 'sportlich') add(25, 'Liebt Bewegung – passt zu sportlichen Menschen');
    if (p.activity === 'gemütlich') add(-30, 'Braucht viel mehr Bewegung, als hier möglich ist');
    if (p.time === 'wenig') add(-15, 'Wenig Zeit für ein Energiebündel');
  }
  if (t('couch')) {
    if (p.activity === 'gemütlich') add(20, 'Passt perfekt zu einem ruhigen Leben');
    if (p.activity === 'sportlich') add(-20, 'Zu gemütlich für lange Laufrunden');
  }
  if (t('aengstlich')) {
    if (p.kids) add(-25, `Kleine Kinder machen ${ihm} Angst`);
    if (p.exp === 'erfahren') add(10, 'Erfahrene Menschen geben Sicherheit'); else add(-20, 'Ängstliche Hunde brauchen Erfahrung');
    if (p.time === 'viel') add(10, 'Viel Zeit zum Vertrauen-Aufbauen');
  }
  if (t('vorsichtig')) {
    if (p.kids) add(-10, 'Braucht noch etwas Ruhe – mit kleinen Kindern ist viel los');
    if (p.exp === 'neu') add(-6, 'Ein bisschen Erfahrung wäre gut');
  }
  if (t('kinderlieb') && p.kids) add(25, 'Liebt Kinder');
  if (t('clown')) add(8, 'Bringt alle zum Lachen');
  const ac = ageClass(d);
  if (ac === 'puppy') {
    if (p.time === 'wenig') add(-25, 'Ein Welpe braucht viel Zeit'); else add(10, 'Genug Zeit für einen Welpen');
    if (p.exp === 'neu') add(-10, 'Welpenerziehung ist für Anfänger schwer');
  }
  if (ac === 'senior') {
    if (p.activity === 'gemütlich') add(15, 'Ein ruhiges Zuhause für den Lebensabend');
    if (p.activity === 'sportlich') add(-15, 'Kann nicht mehr lange laufen');
  }
  // Wohnung oder Haus
  if (p.home === 'wohnung') {
    if (d.body === 'gross') add(-15, 'Ein großer Hund braucht mehr Platz als eine Wohnung');
    if (d.body === 'klein') add(5, 'Klein genug für eine Wohnung');
    if (sk.stubenrein < 100) add(-10, 'Noch nicht stubenrein – schwierig in einer Wohnung');
  } else if (d.body === 'gross') add(5, 'Im Garten hat ein großer Hund Platz');
  // Fertigkeiten
  if (p.time === 'wenig') { if (sk.allein >= 100) add(15, 'Kann gut allein bleiben'); else add(-10, 'Kann noch nicht allein bleiben'); }
  if (p.exp === 'neu') { if (sk.kommandos >= 100) add(12, 'Beherrscht die Grundkommandos – gut für Anfänger'); else if (sk.kommandos < 50) add(-8, 'Kennt kaum Kommandos – schwer für Anfänger'); }
  if (sk.leine >= 100) add(6, 'Läuft prima an der Leine');
  else if (sk.leine < 50 && d.body === 'gross') add(v.type === 'senior' ? -15 : -8, 'Zieht kräftig an der Leine');
  const m = mood(d);
  if (m < 40) add(-10, 'Wirkt beim Kennenlernen gestresst');
  else if (m >= 75) add(5, 'Zeigt sich von der besten Seite');
  if (v.favorite === d.id) add(10, 'Liebe auf den ersten Blick');
  if (v.advisor) add(8, `Gute Beratung durch ${v.advisor}`);
  return { score: clamp(Math.round(s), 0, 100), why };
}

// ---------- Ankunft neuer Hunde ----------
export function arriveDog() {
  const free = freeKennels();
  if (!free.length) {
    msg('Ein Fundhund wurde gemeldet – aber kein Zwinger ist frei. Er kommt in ein anderes Tierheim.', 'warn');
    return null;
  }
  const d = makeDog(pick(free));
  G.S.dogs.push(d);
  G.S.stats.rescued++;
  const how = d.kind === 'fund' ? 'Fundhund' : d.kind === 'amt' ? 'Vom Veterinäramt gebracht' : 'Abgabe';
  if (d.kind === 'fund') money(ECON.foundDogPay, 'Stadt');
  msg(`Neu im Pfotenhof: ${d.name} (${d.breed}, ${ageText(d)}). ${how}: ${d.story} ${d.sex === 'w' ? 'Sie' : 'Er'} muss noch untersucht werden.`, 'dog', { kind: 'dog', id: d.id });
  return d;
}

// ---------- Patenschaften ----------
export function trySponsor(v) {
  if (Math.random() > SPONSOR.chance) return;
  const c = liveDogs().filter((d) => !d.pate && d.state !== 'toowner' && daysHere(d) >= SPONSOR.minDays).sort((a, b) => a.arrived - b.arrived)[0];
  if (!c) return;
  c.pate = v.name;
  const pl = v.name.includes('&');
  msg(`${v.name} ${pl ? 'haben' : 'hat'} keinen passenden Hund gefunden, ${pl ? 'übernehmen' : 'übernimmt'} aber eine Patenschaft für ${c.name}: ${SPONSOR.perDay} € am Tag.`, 'good', { kind: 'dog', id: c.id });
}
