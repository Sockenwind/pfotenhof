// Hunde: Erzeugung, Bedürfnisse, Laune, Passung zu Interessenten
import { TRAITS, DOG_NAMES, BREEDS, COATS, STORIES, NEEDS, TIME, ECON } from './data.js';
import { G, nextId, pick, irnd, rnd, clamp, msg, money } from './state.js';
import { ofType, center } from './world.js';

export const liveDogs = () => G.S.dogs.filter((d) => d.state !== 'gone');
export const dogById = (id) => G.S.dogs.find((d) => d.id === id);
export const freeKennels = () => ofType('zwinger').filter((k) => !G.S.dogs.some((d) => d.kennel === k.id && d.state !== 'gone'));

function newName() {
  const free = DOG_NAMES.filter((n) => !G.S.usedNames.includes(n));
  const n = free.length ? pick(free) : `${pick(DOG_NAMES)} ${irnd(2, 9)}`;
  G.S.usedNames.push(n);
  return n;
}

export function makeDog(kennel) {
  const traits = [];
  const keys = Object.keys(TRAITS);
  const want = Math.random() < 0.55 ? 2 : (Math.random() < 0.6 ? 1 : 3);
  while (traits.length < want) {
    const t = pick(keys);
    if (traits.includes(t) || traits.includes(TRAITS[t].not)) continue;
    traits.push(t);
  }
  const r = Math.random();
  const age = r < 0.18 ? rnd(0.25, 0.9) : r < 0.82 ? rnd(1, 8.5) : rnd(9, 14);
  const [story, kind] = pick(STORIES);
  const coat = irnd(0, COATS.length - 1);
  const d = {
    id: nextId(), name: newName(), breed: pick(BREEDS), age: Math.round(age * 10) / 10,
    sex: Math.random() < 0.5 ? 'm' : 'w', coat, traits, story, kind,
    needs: { hunger: irnd(35, 70), exercise: irnd(30, 70), affection: irnd(25, 65) },
    kennel: kennel.id, yard: null, state: 'kennel', busy: null,
    x: 0, y: 0, pose: 'sitzt', flip: false, wander: null,
    arrived: G.S.day, yardUntil: 0,
  };
  placeInKennel(d, kennel);
  return d;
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

export function mood(d) {
  const n = d.needs;
  let m = n.hunger * 0.35 + n.exercise * 0.3 + n.affection * 0.35;
  if (Math.min(n.hunger, n.exercise, n.affection) < 20) m -= 15;
  if (d.traits.includes('clown')) m += 8;
  if (d.stress) m -= d.stress;
  return clamp(Math.round(m), 0, 100);
}
export const moodText = (m) => m >= 80 ? 'glücklich' : m >= 60 ? 'zufrieden' : m >= 40 ? 'unruhig' : m >= 20 ? 'gestresst' : 'verzweifelt';

export function decayRate(d, need) {
  let r = NEEDS.decay[need];
  if (need === 'exercise') { if (d.traits.includes('energie')) r *= 1.8; if (d.traits.includes('couch')) r *= 0.5; if (d.age >= 9) r *= 0.75; }
  if (need === 'affection' && d.traits.includes('aengstlich')) r *= 1.5;
  if (need === 'hunger' && d.age < 1) r *= 1.2;
  return r;
}

// Bedürfnisse über dt Spielminuten
export function tickDogs(dt) {
  const m = G.S.min % 1440, night = m >= TIME.nightFrom || m < TIME.nightUntil;
  for (const d of liveDogs()) {
    if (d.state === 'away') continue;
    for (const k of ['hunger', 'exercise', 'affection']) {
      let r = decayRate(d, k) * (night ? NEEDS.nightFactor : 1);
      d.needs[k] = clamp(d.needs[k] - r * dt / 60, 0, 100);
    }
    if (d.state === 'yard') {
      d.needs.exercise = clamp(d.needs.exercise + NEEDS.yardPerHour * dt / 60, 0, 100);
      const mates = G.S.dogs.filter((o) => o !== d && o.yard === d.yard && o.state === 'yard').length;
      if (mates) d.needs.affection = clamp(d.needs.affection + 10 * dt / 60, 0, 100);
    }
    if (d.stress) d.stress = Math.max(0, d.stress - dt / 60 * 1.5);
  }
}

// Passung Hund ↔ Interessent: Wert 0–100 und Gründe
export function match(d, v) {
  const p = v.profile, t = (x) => d.traits.includes(x);
  let s = 60; const why = [];
  const add = (n, text) => { s += n; why.push([n, text]); };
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
    if (p.kids) add(-25, 'Kleine Kinder machen ' + (d.sex === 'w' ? 'ihr' : 'ihm') + ' Angst');
    if (p.exp === 'erfahren') add(10, 'Erfahrene Menschen geben Sicherheit'); else add(-20, 'Ängstliche Hunde brauchen Erfahrung');
    if (p.time === 'viel') add(10, 'Viel Zeit zum Vertrauen-Aufbauen');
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
  const m = mood(d);
  if (m < 40) add(-10, 'Wirkt beim Kennenlernen gestresst');
  else if (m >= 75) add(5, 'Zeigt sich von der besten Seite');
  if (v.favorite === d.id) add(10, 'Liebe auf den ersten Blick');
  return { score: clamp(Math.round(s), 0, 100), why };
}

// Neuer Hund kommt an (Fundhund, Abgabe, Beschlagnahmung)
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
  msg(`Neu im Pfotenhof: ${d.name} (${d.breed}, ${ageText(d)}). ${how}: ${d.story}`, 'dog', { kind: 'dog', id: d.id });
  return d;
}
