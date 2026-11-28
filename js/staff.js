// Pfleger: Schichten, Aufgabenwahl und Abarbeitung
import { STAFF, STAFF_NAMES_MORE, NEEDS, TIME, ECON, BUILDINGS } from './data.js';
import { G, nextId, msg, money, clamp, pick } from './state.js';
import { ofType, entrance, byId, randomWalkTile, center } from './world.js';
import { liveDogs, dogById, placeInKennel } from './dogs.js';
import { goTo, step, follow } from './actors.js';

export const staffById = (id) => G.S.staff.find((s) => s.id === id);
const reception = () => ofType('empfang')[0];
const now = () => G.S.min % 1440;

export function hire(free = false) {
  const used = G.S.staff.map((s) => s.name);
  const base = STAFF[G.S.staff.length % STAFF.length];
  const name = used.includes(base.name) ? pick(STAFF_NAMES_MORE.filter((n) => !used.includes(n)).concat(['Kim'])) : base.name;
  const [ex, ey] = entrance(reception());
  const s = { id: nextId(), name, sprite: base.sprite, x: ex + 0.5, y: ey + 0.5, path: [], task: null, home: false, flip: false, done: 0, idle: 0 };
  const m = now();
  if (m < TIME.shiftStart || m >= TIME.shiftEnd) s.home = true;
  G.S.staff.push(s);
  if (!free) { money(-ECON.hireCost, 'Personal'); msg(`${name} arbeitet ab sofort im Pfotenhof.`, 'staff', { kind: 'staff', id: s.id }); }
  return s;
}

export function fire(s) {
  if (G.S.staff.length <= 1) return 'Ohne Pfleger geht es nicht.';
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
    d.busy = null;
    if (d.state === 'leash' && hard) { const k = byId(d.kennel); if (k) placeInKennel(d, k); }
  }
  s.task = null;
}

const yardLoad = (y) => G.S.dogs.filter((d) => d.yard === y.id || d.yardRes === y.id).length;

// Was ist gerade am dringendsten?
function chooseTask(s) {
  const m = now(), closing = m >= TIME.shiftEnd - 45;
  // 1) Hunde aus dem Auslauf zurückholen
  const due = G.S.dogs.filter((d) => d.state === 'yard' && !d.busy && (closing || G.S.abs >= d.yardUntil));
  if (due.length) return { type: 'fetch', dog: due[0].id, bid: due[0].yard, step: 0 };
  if (m >= TIME.shiftEnd - 20) return null;
  const W = NEEDS.want;
  let best = null, bu = 0;
  const yards = ofType('auslauf');
  for (const d of liveDogs()) {
    if (d.state !== 'kennel' || d.busy) continue;
    const k = byId(d.kennel); if (!k) continue;
    const dist = Math.hypot(k.x - s.x, k.y - s.y) * 0.004;
    const opts = [];
    if (d.needs.hunger < W.hunger) opts.push(['feed', (W.hunger - d.needs.hunger) / W.hunger * 1.3]);
    if (d.needs.exercise < W.exercise && !closing) opts.push(['move', (W.exercise - d.needs.exercise) / W.exercise]);
    if (d.needs.affection < W.affection) opts.push(['cuddle', (W.affection - d.needs.affection) / W.affection * 0.9]);
    for (const [type, u0] of opts) {
      const u = u0 - dist;
      if (u > bu) { bu = u; best = [type, d]; }
    }
  }
  if (!best) return null;
  const [type, d] = best;
  if (type === 'move') {
    const y = yards.find((y) => yardLoad(y) < (BUILDINGS.auslauf.capacity || 3));
    if (y) { d.yardRes = y.id; return { type: 'yard', dog: d.id, bid: y.id, step: 0 }; }
    if (m >= TIME.shiftEnd - 90) return null;
    return { type: 'gassi', dog: d.id, step: 0 };
  }
  return { type, dog: d.id, step: 0 };
}

function wait(s, dt) { s.task.timer -= dt; return s.task.timer <= 0; }

export function tickStaff(dt) {
  const m = now();
  for (const s of G.S.staff) {
    // Schichtbeginn
    if (s.home) {
      if (m >= TIME.shiftStart && m < TIME.shiftEnd - 30) {
        const [ex, ey] = entrance(reception());
        s.home = false; s.x = ex + 0.5; s.y = ey + 0.5; s.path = []; s.task = null;
      } else continue;
    }
    if (!s.task) {
      if (m >= TIME.shiftEnd || m < TIME.shiftStart) {
        s.task = { type: 'home', step: 0 };
      } else {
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
  if (step(s, dt) && s.idle > 30) {
    s.idle = 0;
    const [ex, ey] = entrance(reception());
    const [tx, ty] = randomWalkTile(Math.floor(s.x), Math.floor(s.y), 4);
    goTo(s, Math.random() < 0.3 ? ex : tx, Math.random() < 0.3 ? ey : ty);
  }
}

function finish(s) {
  const d = s.task.dog && dogById(s.task.dog);
  if (d) { d.busy = null; d.yardRes = null; }
  s.task = null; s.done++;
}

function runTask(s, dt) {
  const t = s.task, d = t.dog ? dogById(t.dog) : null;
  if (t.dog && (!d || d.state === 'gone')) { s.task = null; return; }
  const kennel = d && byId(d.kennel);
  const goEntrance = (b) => { const [x, y] = entrance(b); return goTo(s, x, y); };
  if (d && d.state === 'leash') follow(d, s);
  switch (t.type) {
    case 'home': {
      if (t.step === 0) { goEntrance(reception()); t.step = 1; }
      if (step(s, dt)) { s.home = true; s.task = null; }
      return;
    }
    case 'feed': {
      if (t.step === 0) {
        const kitchens = ofType('futterkueche');
        const kit = kitchens.sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0];
        t.bid = kit ? kit.id : reception().id;
        t.timer = kit ? NEEDS.kitchenTime : NEEDS.noKitchenTime;
        goEntrance(kit || reception()); t.step = 1;
      } else if (t.step === 1) { if (step(s, dt)) t.step = 2; }
      else if (t.step === 2) { if (wait(s, dt)) { s.carry = 'napf'; goEntrance(kennel); t.step = 3; } }
      else if (t.step === 3) { if (step(s, dt)) { t.timer = NEEDS.feedTime; t.step = 4; d.pose = 'steht'; } }
      else if (wait(s, dt)) {
        d.needs.hunger = clamp(d.needs.hunger + NEEDS.feed, 0, 100);
        money(-ECON.meal, 'Futter'); s.carry = null; finish(s);
      }
      return;
    }
    case 'cuddle': {
      if (t.step === 0) { goEntrance(kennel); t.step = 1; }
      else if (t.step === 1) { if (step(s, dt)) { t.timer = NEEDS.cuddleTime; t.step = 2; d.pose = 'springt'; d.poseUntil = G.S.abs + 6; } }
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
      else if (t.step === 1) { if (step(s, dt)) { d.state = 'leash'; d.pose = 'steht'; goEntrance(yard); t.step = 2; } }
      else if (t.step === 2) {
        if (step(s, dt)) {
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
      else if (t.step === 1) { if (step(s, dt)) { d.state = 'leash'; d.yard = null; d.pose = 'steht'; goEntrance(kennel); t.step = 2; } }
      else if (step(s, dt)) { placeInKennel(d, kennel); finish(s); }
      return;
    }
    case 'gassi': {
      if (t.step === 0) { goEntrance(kennel); t.step = 1; }
      else if (t.step === 1) {
        if (step(s, dt)) {
          d.state = 'leash'; d.pose = 'steht';
          const [ex, ey] = entrance(kennel);
          t.pts = [randomWalkTile(ex, ey, 7), randomWalkTile(ex, ey, 7), [ex, ey]];
          goTo(s, ...t.pts.shift()); t.step = 2;
        }
      } else if (t.step === 2) {
        if (step(s, dt, 1.15)) {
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
  }
}

export function taskText(s) {
  if (s.home) return 'hat Feierabend';
  const t = s.task; if (!t) return 'schaut nach dem Rechten';
  const d = t.dog && dogById(t.dog), n = d ? d.name : '';
  return {
    home: 'macht Feierabend', feed: `füttert ${n}`, cuddle: `kuschelt mit ${n}`, yard: `bringt ${n} in den Auslauf`,
    fetch: `holt ${n} aus dem Auslauf`, gassi: `geht mit ${n} Gassi`,
  }[t.type] || '';
}
