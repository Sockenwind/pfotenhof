// Personal: Rollen (Pfleger, Tierärztin, Trainer, Vermittlerin), Schichten, Erschöpfung, Aufgabenwahl und Abläufe
import { STAFF, STAFF_NAMES_MORE, NEEDS, TIME, ECON, BUILDINGS, ROLES, ENERGY, VET, TRAINING } from './data.js';
import { G, nextId, msg, money, clamp, pick, rnd } from './state.js';
import { ofType, entrance, byId, randomWalkTile, center } from './world.js';
import { liveDogs, dogById, placeInKennel, needsExam, needsTreatment, examine, treat, trainingGoal, applyTraining, goalName } from './dogs.js';
import { goTo, step, follow } from './actors.js';

export const staffById = (id) => G.S.staff.find((s) => s.id === id);
const reception = () => ofType('empfang')[0];
const now = () => G.S.min % 1440;
export const onDuty = (role) => G.S.staff.filter((s) => s.role === role && !s.home);

const NAMES = {
  tierarzt: ['Dr. Weiß', 'Dr. Arslan', 'Dr. Brenner', 'Dr. Okoye'],
  trainer: ['Rico', 'Bente', 'Jannis', 'Mia'],
  vermittler: ['Frau Hansen', 'Ines', 'Carla', 'Herr Polat'],
};

export function hire(role = 'pfleger', free = false) {
  const R = ROLES[role];
  const used = G.S.staff.map((s) => s.name);
  let name, sprite;
  if (role === 'pfleger') {
    const n = G.S.staff.filter((s) => s.role === 'pfleger').length;
    const base = STAFF[n % STAFF.length];
    sprite = base.sprite;
    name = used.includes(base.name) ? pick(STAFF_NAMES_MORE.filter((x) => !used.includes(x)).concat(['Kim'])) : base.name;
  } else {
    sprite = R.sprite;
    name = pick(NAMES[role].filter((x) => !used.includes(x)).concat([NAMES[role][0]]));
  }
  const [ex, ey] = entrance(reception());
  const s = { id: nextId(), name, role, sprite, x: ex + 0.5, y: ey + 0.5, path: [], task: null, home: false, flip: false, done: 0, idle: 0, energy: 100 };
  const m = now();
  if (m < TIME.shiftStart || m >= TIME.shiftEnd) s.home = true;
  G.S.staff.push(s);
  if (!free) { money(-R.hire, 'Personal'); msg(`${name} (${R.name}) arbeitet ab sofort im Pfotenhof.`, 'staff', { kind: 'staff', id: s.id }); }
  if (role === 'tierarzt' && !ofType('klinik').length) msg(`${name} braucht eine Tierklinik, um arbeiten zu können.`, 'warn');
  if (role === 'trainer' && !ofType('trainingsplatz').length) msg(`${name} trainiert ohne Trainingsplatz nur am Zwinger – das geht deutlich langsamer.`, 'warn');
  return s;
}

export function migrateStaff(s) { s.role ||= 'pfleger'; if (s.energy === undefined) s.energy = 100; }
export const salary = (s) => ROLES[s.role || 'pfleger'].salary;

export function fire(s) {
  if (s.role === 'pfleger' && G.S.staff.filter((x) => x.role === 'pfleger').length <= 1) return 'Ohne Pfleger geht es nicht.';
  releaseTask(s, true);
  G.S.staff = G.S.staff.filter((x) => x !== s);
  msg(`${s.name} hat den Pfotenhof verlassen.`, 'staff');
  return null;
}

// Aufgabe abbrechen: Hund zurück in den Zwinger
function releaseTask(s, hard) {
  const t = s.task; if (!t) return;
  const d = t.dog && dogById(t.dog);
  if (d) {
    d.busy = null; d.yardRes = null; d.fieldRes = null;
    if (hard && ['leash', 'clinic', 'training'].includes(d.state)) { const k = byId(d.kennel); if (k) placeInKennel(d, k); }
  }
  s.task = null; s.inside = false; s.carry = null;
}

const yardLoad = (y) => G.S.dogs.filter((d) => d.yard === y.id || d.yardRes === y.id).length;
const fieldLoad = (f) => G.S.dogs.filter((d) => d.field === f.id || d.fieldRes === f.id).length;
const near = (s, d) => { const k = byId(d.kennel); return k ? Math.hypot(k.x - s.x, k.y - s.y) * 0.004 : 0; };

// ---------- Aufgabenwahl je Rolle ----------
function chooseCare(s) {
  const m = now(), closing = m >= TIME.shiftEnd - 45;
  const due = G.S.dogs.filter((d) => d.state === 'yard' && !d.busy && (closing || G.S.abs >= d.yardUntil));
  if (due.length) return { type: 'fetch', dog: due[0].id, bid: due[0].yard, step: 0 };
  if (m >= TIME.shiftEnd - 20) return null;
  const W = NEEDS.want;
  let best = null, bu = 0;
  for (const d of liveDogs()) {
    if (d.state !== 'kennel' || d.busy || !byId(d.kennel)) continue;
    const dist = near(s, d), opts = [];
    if (d.needs.hunger < W.hunger) opts.push(['feed', (W.hunger - d.needs.hunger) / W.hunger * 1.3]);
    if (d.needs.exercise < W.exercise && !closing) opts.push(['move', (W.exercise - d.needs.exercise) / W.exercise]);
    if (d.needs.affection < W.affection) opts.push(['cuddle', (W.affection - d.needs.affection) / W.affection * 0.9]);
    for (const [type, u0] of opts) { const u = u0 - dist; if (u > bu) { bu = u; best = [type, d]; } }
  }
  if (!best) return null;
  const [type, d] = best;
  if (type === 'move') {
    const y = ofType('auslauf').find((y) => yardLoad(y) < (BUILDINGS.auslauf.capacity || 3));
    if (y) { d.yardRes = y.id; return { type: 'yard', dog: d.id, bid: y.id, step: 0 }; }
    if (m >= TIME.shiftEnd - 90) return null;
    return { type: 'gassi', dog: d.id, step: 0 };
  }
  return { type, dog: d.id, step: 0 };
}

function chooseVet(s) {
  const clinic = ofType('klinik')[0];
  if (!clinic || now() >= TIME.shiftEnd - 60) return null;
  const cand = liveDogs().filter((d) => d.state === 'kennel' && !d.busy && (needsExam(d) || needsTreatment(d)));
  if (!cand.length) return null;
  cand.sort((a, b) => (needsExam(b) - needsExam(a)) || (near(s, a) - near(s, b)));
  const d = cand[0];
  return { type: 'vet', dog: d.id, bid: clinic.id, exam: needsExam(d), step: 0 };
}

function chooseTrainer(s) {
  if (now() >= TIME.shiftEnd - 70) return null;
  const cand = liveDogs().filter((d) => d.state === 'kennel' && !d.busy && d.needs.hunger > 25 && trainingGoal(d) && G.S.abs >= (d.lastTrain || 0) + 240
    && (!d.health || d.health.cond !== 'verletzt'));
  if (!cand.length) return null;
  const prio = (d) => (d.focus !== 'auto' ? 2 : 0) + (trainingGoal(d) === 'vertrauen' ? 1 : 0) - near(s, d);
  cand.sort((a, b) => prio(b) - prio(a));
  const d = cand[0];
  const field = ofType('trainingsplatz').find((f) => fieldLoad(f) < (BUILDINGS.trainingsplatz.capacity || 2));
  if (field) d.fieldRes = field.id;
  return { type: 'train', dog: d.id, bid: field ? field.id : null, step: 0 };
}

function chooseTask(s) {
  if (s.energy < ENERGY.breakAt) return { type: 'break', step: 0 };
  if (s.role === 'tierarzt') return chooseVet(s);
  if (s.role === 'trainer') return chooseTrainer(s);
  if (s.role === 'vermittler') return null;
  return chooseCare(s);
}

function wait(s, dt) { s.task.timer -= dt; return s.task.timer <= 0; }

export function tickStaff(dt) {
  const m = now();
  for (const s of G.S.staff) {
    if (s.home) {
      if (m >= TIME.shiftStart && m < TIME.shiftEnd - 30) {
        const [ex, ey] = entrance(reception());
        s.home = false; s.x = ex + 0.5; s.y = ey + 0.5; s.path = []; s.task = null; s.energy = 100; s.inside = false;
      } else continue;
    }
    s.energy = clamp(s.energy - (s.task && s.task.type !== 'break' ? ENERGY.workDrain : ENERGY.idleDrain) * dt / 60, 0, 100);
    if (!s.task) {
      if (m >= TIME.shiftEnd || m < TIME.shiftStart) s.task = { type: 'home', step: 0 };
      else {
        s.task = chooseTask(s);
        if (s.task) { const d = s.task.dog && dogById(s.task.dog); if (d) d.busy = s.id; s.idle = 0; }
      }
    }
    if (!s.task) { idle(s, dt); continue; }
    runTask(s, dt);
  }
}

function idle(s, dt) {
  s.idle += dt;
  const slow = s.energy < ENERGY.tiredBelow ? 1.25 : 1;
  if (step(s, dt, slow) && s.idle > 30) {
    s.idle = 0;
    const [ex, ey] = entrance(reception());
    if (s.role === 'vermittler') { goTo(s, ex + pick([-1, 0, 1]), ey + pick([0, 1])); return; }
    const [tx, ty] = randomWalkTile(Math.floor(s.x), Math.floor(s.y), 4);
    goTo(s, Math.random() < 0.3 ? ex : tx, Math.random() < 0.3 ? ey : ty);
  }
}

function finish(s) {
  const d = s.task.dog && dogById(s.task.dog);
  if (d) { d.busy = null; d.yardRes = null; d.fieldRes = null; }
  s.task = null; s.done++; s.inside = false; s.carry = null;
}

function runTask(s, dt) {
  const t = s.task, d = t.dog ? dogById(t.dog) : null;
  if (t.dog && (!d || d.state === 'gone')) { s.task = null; s.inside = false; return; }
  const kennel = d && byId(d.kennel);
  const goEntrance = (b) => { const [x, y] = entrance(b); return goTo(s, x, y); };
  const walk = (f = 1) => step(s, dt, f * (s.energy < ENERGY.tiredBelow ? 1.25 : 1));
  if (d && d.state === 'leash') follow(d, s);
  switch (t.type) {
    case 'home': {
      if (t.step === 0) { goEntrance(reception()); t.step = 1; }
      if (walk()) { s.home = true; s.task = null; }
      return;
    }
    case 'break': {
      const house = ofType('personalhaus').sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0];
      if (t.step === 0) { t.bid = house ? house.id : null; goEntrance(house || reception()); t.step = 1; }
      else if (t.step === 1) { if (walk()) { t.step = 2; if (t.bid) s.inside = true; } }
      else {
        s.energy = clamp(s.energy + (t.bid ? ENERGY.restHouse : ENERGY.restBench) * dt / 60, 0, 100);
        if (s.energy >= 95 || now() >= TIME.shiftEnd) { s.inside = false; s.breaks = (s.breaks || 0) + 1; finish(s); s.done--; }
      }
      return;
    }
    case 'feed': {
      if (t.step === 0) {
        const kit = ofType('futterkueche').sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0];
        t.bid = kit ? kit.id : reception().id;
        t.timer = kit ? NEEDS.kitchenTime : NEEDS.noKitchenTime;
        goEntrance(kit || reception()); t.step = 1;
      } else if (t.step === 1) { if (walk()) t.step = 2; }
      else if (t.step === 2) { if (wait(s, dt)) { s.carry = 'napf'; goEntrance(kennel); t.step = 3; } }
      else if (t.step === 3) { if (walk()) { t.timer = NEEDS.feedTime; t.step = 4; d.pose = 'steht'; } }
      else if (wait(s, dt)) {
        d.needs.hunger = clamp(d.needs.hunger + NEEDS.feed, 0, 100);
        money(-ECON.meal, 'Futter'); finish(s);
      }
      return;
    }
    case 'cuddle': {
      if (t.step === 0) { goEntrance(kennel); t.step = 1; }
      else if (t.step === 1) { if (walk()) { t.timer = NEEDS.cuddleTime; t.step = 2; d.pose = 'springt'; d.poseUntil = G.S.abs + 6; } }
      else if (wait(s, dt)) {
        let gain = NEEDS.cuddle; if (d.traits.includes('aengstlich')) gain *= 0.8;
        d.needs.affection = clamp(d.needs.affection + gain, 0, 100); finish(s);
      }
      return;
    }
    case 'yard': {
      const yard = byId(t.bid);
      if (!yard) { releaseTask(s, true); return; }
      if (t.step === 0) { goEntrance(kennel); t.step = 1; }
      else if (t.step === 1) { if (walk()) { d.state = 'leash'; goEntrance(yard); t.step = 2; } }
      else if (t.step === 2) {
        if (walk()) {
          const [cx, cy] = center(yard);
          d.state = 'yard'; d.yard = yard.id; d.yardRes = null; d.yardUntil = G.S.abs + NEEDS.yardTime;
          d.x = cx + (Math.random() - 0.5); d.y = cy + (Math.random() - 0.5); d.wander = null;
          d.needs.affection = clamp(d.needs.affection + 5, 0, 100);
          finish(s);
        }
      }
      return;
    }
    case 'fetch': {
      const yard = byId(t.bid);
      if (t.step === 0) { goEntrance(yard || kennel); t.step = 1; }
      else if (t.step === 1) { if (walk()) { d.state = 'leash'; d.yard = null; goEntrance(kennel); t.step = 2; } }
      else if (walk()) { placeInKennel(d, kennel); finish(s); }
      return;
    }
    case 'gassi': {
      if (t.step === 0) { goEntrance(kennel); t.step = 1; }
      else if (t.step === 1) {
        if (walk()) {
          d.state = 'leash';
          const [ex, ey] = entrance(kennel);
          t.pts = [randomWalkTile(ex, ey, 7), randomWalkTile(ex, ey, 7), [ex, ey]];
          goTo(s, ...t.pts.shift()); t.step = 2;
        }
      } else if (t.step === 2) {
        if (walk(1.15)) {
          if (t.pts.length) goTo(s, ...t.pts.shift());
          else {
            d.needs.exercise = clamp(d.needs.exercise + NEEDS.gassi, 0, 100);
            d.needs.affection = clamp(d.needs.affection + 10, 0, 100);
            placeInKennel(d, kennel); finish(s);
          }
        }
      }
      return;
    }
    case 'vet': {
      const clinic = byId(t.bid);
      if (!clinic) { releaseTask(s, true); return; }
      if (t.step === 0) { goEntrance(kennel); t.step = 1; }
      else if (t.step === 1) { if (walk()) { d.state = 'leash'; goEntrance(clinic); t.step = 2; } }
      else if (t.step === 2) { if (walk()) { d.state = 'clinic'; s.inside = true; t.timer = t.exam ? VET.examTime : VET.treatTime; t.step = 3; } }
      else if (t.step === 3) {
        if (wait(s, dt)) {
          if (t.exam) examine(d); else treat(d);
          s.inside = false; d.state = 'leash'; goEntrance(kennel); t.step = 4;
        }
      } else if (walk()) { placeInKennel(d, kennel); finish(s); }
      return;
    }
    case 'train': {
      const field = t.bid && byId(t.bid);
      if (t.step === 0) { goEntrance(kennel); t.step = 1; }
      else if (t.step === 1) {
        if (walk()) {
          if (field) { d.state = 'leash'; goEntrance(field); t.step = 2; }
          else { t.timer = TRAINING.session; t.step = 3; d.pose = 'sitzt'; }
        }
      } else if (t.step === 2) {
        if (walk()) {
          const [cx, cy] = center(field);
          d.state = 'training'; d.field = field.id; d.fieldRes = null; d.x = cx; d.y = cy; d.wander = null;
          s.x = cx + 0.6; s.y = cy + 0.9; t.timer = TRAINING.session; t.step = 3;
        }
      } else if (t.step === 3) {
        if (wait(s, dt)) {
          applyTraining(d, !!field); d.lastTrain = G.S.abs;
          if (field) { d.state = 'leash'; d.field = null; const [ex, ey] = entrance(field); s.x = ex + 0.5; s.y = ey + 0.5; goEntrance(kennel); t.step = 4; }
          else finish(s);
        }
      } else if (walk()) { placeInKennel(d, kennel); finish(s); }
      return;
    }
  }
}

export function taskText(s) {
  if (s.home) return 'hat Feierabend';
  const t = s.task;
  if (!t) return s.role === 'vermittler' ? 'berät Besucher am Empfang' : s.role === 'tierarzt' && !ofType('klinik').length ? 'wartet auf eine Tierklinik' : 'schaut nach dem Rechten';
  const d = t.dog && dogById(t.dog), n = d ? d.name : '';
  return {
    home: 'macht Feierabend', break: 'macht Pause', feed: `füttert ${n}`, cuddle: `kuschelt mit ${n}`, yard: `bringt ${n} in den Auslauf`,
    fetch: `holt ${n} aus dem Auslauf`, gassi: `geht mit ${n} Gassi`,
    vet: t.exam ? `untersucht ${n}` : `behandelt ${n}`,
    train: d ? `trainiert mit ${n}: ${goalName(trainingGoal(d))}` : 'trainiert',
  }[t.type] || '';
}

// Externer Tierarzt aus dem Ort: kommt jeden Morgen, wenn es keine eigene Klinik mit Tierärztin gibt
export function externalVetVisit() {
  if (ofType('klinik').length && G.S.staff.some((s) => s.role === 'tierarzt')) return;
  const exams = liveDogs().filter((d) => d.state === 'kennel' && needsExam(d));
  const treats = liveDogs().filter((d) => d.state === 'kennel' && needsTreatment(d));
  if (!exams.length && !treats.length) return;
  for (const d of exams) examine(d, true);
  for (const d of treats) treat(d, true);
  msg(`Der Tierarzt aus dem Ort war da: ${exams.length} Untersuchung${exams.length === 1 ? '' : 'en'}, ${treats.length} Behandlung${treats.length === 1 ? '' : 'en'}. Eine eigene Tierklinik wäre günstiger.`, 'info');
}
