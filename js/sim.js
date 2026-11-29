// Simulationsschritt: Zeit, Tageswechsel, Ereignisse, Ziele, Bewegung der Hunde im Zwinger und Auslauf
import { TIME, ECON, GOALS, BUILDINGS, VET, SPONSOR } from './data.js';
import { G, msg, money, clamp, irnd, rnd, save, emit, fmtMoney } from './state.js';
import { byId, center, ambience } from './world.js';
import { tickDogs, liveDogs, mood, arriveDog, migrateDog, updateNoise } from './dogs.js';
import { tickStaff, externalVetVisit, salary, migrateStaff } from './staff.js';
import { tickVisitors, handleEvent } from './visitors.js';

export function advance(minutes) {
  // in kleinen Schritten, damit Wege und Aufgaben sauber laufen
  while (minutes > 0) {
    const dt = Math.min(1, minutes);
    minutes -= dt;
    tick(dt);
  }
}

function tick(dt) {
  const S = G.S;
  const before = S.abs;
  S.abs += dt;
  S.min = S.abs % 1440;
  if (Math.floor(S.abs / 1440) !== Math.floor(before / 1440)) newDay();
  S.day = Math.floor(S.abs / 1440) + 1;
  const vh = VET.externalHour * 60;
  if (before % 1440 < vh && S.min >= vh) externalVetVisit();
  // geplante Ereignisse
  if (S.events.length) {
    const due = S.events.filter((e) => e.at <= S.abs);
    if (due.length) {
      S.events = S.events.filter((e) => e.at > S.abs);
      for (const e of due) e.type === 'arrive' ? arriveDog() : handleEvent(e);
    }
  }
  tickDogs(dt);
  tickStaff(dt);
  tickVisitors(dt);
  animateDogs(dt);
  checkGoal();
}

function scheduleArrivals() {
  const S = G.S, base = Math.floor(S.abs / 1440) * 1440;
  let n = (Math.random() < 0.75 ? 1 : 0) + (Math.random() < 0.25 + S.rep * 0.04 ? 1 : 0);
  for (let i = 0; i < n; i++) S.events.push({ at: base + irnd(8, 16) * 60 + irnd(0, 59), type: 'arrive' });
}

function newDay() {
  const S = G.S;
  const staffCost = S.staff.reduce((a, s) => a + salary(s), 0);
  const upkeep = S.buildings.filter((b) => BUILDINGS[b.type].cat !== 'deko').length * ECON.maintenance;
  const donations = Math.round(10 + S.rep * 25 + Math.min(ambience(), 30) * 3);
  const sponsors = liveDogs().filter((d) => d.pate).length * SPONSOR.perDay;
  money(-staffCost, 'Personal'); money(-upkeep, 'Unterhalt'); money(donations, 'Spenden');
  if (sponsors) money(sponsors, 'Patenschaften');
  for (const st of S.staff) st.done = 0;
  const sad = liveDogs().filter((d) => d.state === 'kennel' && mood(d) < 30);
  if (sad.length) S.rep = clamp(S.rep - 0.05 * sad.length, 0, 5);
  S.yesterday = S.today; S.today = { in: {}, out: {} };
  scheduleArrivals();
  const day = Math.floor(S.abs / 1440) + 1;
  msg(`Tag ${day} beginnt. Spenden ${fmtMoney(donations)}${sponsors ? `, Patenschaften ${fmtMoney(sponsors)}` : ''}, Löhne ${fmtMoney(staffCost)}, Unterhalt ${fmtMoney(upkeep)}.` + (sad.length ? ` ${sad.length} Hund${sad.length > 1 ? 'e sind' : ' ist'} unglücklich – das schadet dem Ruf.` : ''), sad.length ? 'warn' : 'info');
  if (S.money < 0) msg('Das Konto ist im Minus! Ohne Geld kannst du nichts bauen und niemanden einstellen.', 'bad');
  emit('day');
  save();
}

function checkGoal() {
  const S = G.S, g = GOALS[S.goal];
  if (g && g.done(S)) {
    money(g.reward, 'Ziele');
    msg(`Ziel erreicht: ${g.text}! Belohnung ${fmtMoney(g.reward)}.`, 'good');
    S.goal++;
    emit('goal');
  }
}

// Kleine Bewegungen: Hunde im Auslauf toben, im Zwinger wechseln sie die Haltung
function animateDogs(dt) {
  const S = G.S, m = S.min, night = m >= TIME.nightFrom || m < TIME.nightUntil;
  for (const d of liveDogs()) {
    if (d.poseUntil && S.abs < d.poseUntil) continue;
    if (d.state === 'yard' || d.state === 'training') {
      const y = byId(d.state === 'yard' ? d.yard : d.field); if (!y) continue;
      const train = d.state === 'training';
      if (!d.wander || Math.hypot(d.wander[0] - d.x, d.wander[1] - d.y) < 0.05) {
        d.wander = train ? [y.x + rnd(0.8, 2.2), y.y + rnd(0.8, 2.2)] : [y.x + rnd(0.6, 2.4), y.y + rnd(0.6, 2.4)];
        d.pause = train ? rnd(3, 8) : rnd(2, 12);
        d.pausePose = Math.random() < (train ? 0.4 : 0.15) ? (train ? 'sitzt' : 'springt') : 'steht';
      }
      if (d.pause > 0) { d.pause -= dt; d.pose = d.pausePose || 'steht'; d.moving = false; continue; }
      const dx = d.wander[0] - d.x, dy = d.wander[1] - d.y, dist = Math.hypot(dx, dy), sp = (train ? 1.3 : 0.9) * dt;
      if (dist > 0) { d.x += dx / dist * Math.min(sp, dist); d.y += dy / dist * Math.min(sp, dist); d.dir = [dx / dist, dy / dist]; d.flip = dx - dy < 0; }
      d.pose = 'steht'; d.moving = true;
    } else if (d.state === 'kennel') {
      d.moving = false;
      const busyNear = d.busy;
      if (night) d.pose = 'schlaeft';
      else if (!busyNear && Math.random() < dt / 90) {
        const mo = mood(d);
        d.pose = mo < 35 ? (Math.random() < 0.5 ? 'liegt' : 'schlaeft') : Math.random() < 0.55 ? 'sitzt' : Math.random() < 0.6 ? 'liegt' : 'steht';
        if (Math.random() < 0.3) d.flip = !d.flip;
      }
    }
  }
}

export function newGameSetup(place, hire) {
  const S = G.S;
  S.abs = 8 * 60; S.min = S.abs; S.day = 1;
  // Grundausstattung: Empfang an der Straße, zwei Zwinger mit Hunden, ein leerer, eine Futterküche
  place('empfang', 10, 20, true);
  const k1 = place('zwinger', 5, 13, true), k2 = place('zwinger', 8, 13, true);
  place('zwinger', 11, 13, true);
  place('futterkueche', 15, 12, true);
  const paths = [[16, 14]];
  for (let x = 9; x <= 11; x++) paths.push([x, 23]);
  for (let y = 16; y <= 22; y++) paths.push([9, y]);
  for (let x = 4; x <= 17; x++) paths.push([x, 15]);
  S.map.paths = paths;
  for (const [t, x, y] of [['baum', 2, 18], ['tanne', 3, 9], ['baum', 19, 8], ['busch', 14, 20], ['busch', 7, 21], ['beet', 7, 19], ['laterne', 13, 18], ['tanne', 21, 18], ['baum', 6, 4], ['busch', 17, 21], ['bank', 8, 17]])
    place(t, x, y, true);
  return [k1, k2];
}

// Ältere Spielstände ergänzen
export function migrate() {
  const S = G.S;
  for (const d of S.dogs) migrateDog(d);
  for (const s of S.staff) migrateStaff(s);
  for (const v of S.visitors) if (v.profile && !v.profile.home) v.profile.home = 'haus';
  S.stats.braver ||= 0; S.stats.trained ||= 0;
  updateNoise();
}

export function startEvents() {
  G.S.events.push({ at: 11 * 60 + 20, type: 'arrive' });
}
