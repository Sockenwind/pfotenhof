// Besucher: Ankunft, Rundgang, Warten am Empfang, Vermittlung, Rückgaben und Erfolgsgeschichten
import { VISITOR_TYPES, TIME, ECON, NOISE } from './data.js';
import { G, nextId, pick, irnd, msg, money, clamp } from './state.js';
import { ofType, entrance, byId, roadTile, gridW } from './world.js';
import { liveDogs, dogById, match, fee, ageClass, freeKennels, placeInKennel, he, adoptBlock, trySponsor } from './dogs.js';
import { onDuty } from './staff.js';
import { goTo, step, follow } from './actors.js';

export const visitorById = (id) => G.S.visitors.find((v) => v.id === id);
const pl = (v, one, many) => (v.name.includes('&') ? many : one);
export const waiting = () => G.S.visitors.filter((v) => v.state === 'wait');
const reception = () => ofType('empfang')[0];

function profileFor(type) {
  const w = (opts) => { const r = Math.random(); let a = 0; for (const [v, p] of opts) { a += p; if (r < a) return v; } return opts[opts.length - 1][0]; };
  if (type === 'familie') return { kids: true, activity: w([['normal', 0.5], ['sportlich', 0.25], ['gemütlich', 0.25]]), time: w([['viel', 0.5], ['wenig', 0.5]]), exp: w([['erfahren', 0.4], ['neu', 0.6]]), home: w([['haus', 0.7], ['wohnung', 0.3]]) };
  if (type === 'sportlich') return { kids: false, activity: 'sportlich', time: w([['viel', 0.55], ['wenig', 0.45]]), exp: w([['erfahren', 0.5], ['neu', 0.5]]), home: w([['haus', 0.4], ['wohnung', 0.6]]) };
  if (type === 'paar') return { kids: false, activity: w([['normal', 0.5], ['sportlich', 0.3], ['gemütlich', 0.2]]), time: w([['viel', 0.35], ['wenig', 0.65]]), exp: w([['erfahren', 0.3], ['neu', 0.7]]), home: w([['haus', 0.3], ['wohnung', 0.7]]) };
  if (type === 'student') return { kids: false, activity: w([['sportlich', 0.5], ['normal', 0.5]]), time: w([['viel', 0.6], ['wenig', 0.4]]), exp: 'neu', home: 'wohnung' };
  return { kids: false, activity: w([['gemütlich', 0.8], ['normal', 0.2]]), time: 'viel', exp: w([['erfahren', 0.75], ['neu', 0.25]]), home: w([['haus', 0.5], ['wohnung', 0.5]]) };
}

export function profileText(p) {
  return [
    p.kids ? 'mit kleinen Kindern' : 'keine Kinder',
    { sportlich: 'sehr sportlich', normal: 'mäßig aktiv', gemütlich: 'eher gemütlich' }[p.activity],
    p.time === 'viel' ? 'viel Zeit' : 'wenig Zeit (berufstätig)',
    p.exp === 'erfahren' ? 'hundeerfahren' : 'erster Hund',
    p.home === 'wohnung' ? 'Wohnung ohne Garten' : 'Haus mit Garten',
  ];
}

export function spawnVisitor() {
  const r = Math.random();
  const type = r < 0.3 ? 'familie' : r < 0.5 ? 'sportlich' : r < 0.7 ? 'senior' : r < 0.87 ? 'paar' : 'student';
  const T = VISITOR_TYPES[type];
  const used = G.S.visitors.map((v) => v.name);
  const name = pick(T.names.filter((n) => !used.includes(n)).concat(T.names));
  const [rx, ry] = roadTile(Math.random() < 0.5 ? 0 : gridW() - 1);
  const v = { id: nextId(), type, name, sprite: pick(T.sprites), profile: profileFor(type), x: rx + 0.5, y: ry + 0.5, path: [], state: 'arrive', viewed: [], favorite: null, timer: 0, patience: 0, flip: false };
  const [ex, ey] = entrance(reception());
  goTo(v, ex, ey + 1);
  G.S.visitors.push(v);
  return v;
}

function chooseFavorite(v) {
  const opts = v.viewed.map(dogById).filter((d) => d && d.state !== 'gone' && !adoptBlock(d));
  if (!opts.length) return null;
  let best = null, bw = -1;
  for (const d of opts) {
    let wgt = Math.random() * (ageClass(d) === 'puppy' ? 3 : 1) * (d.traits.includes('clown') ? 1.6 : 1);
    if (wgt > bw) { bw = wgt; best = d; }
  }
  return best.id;
}

export function tickVisitors(dt) {
  const m = G.S.min % 1440;
  // neue Besucher während der Öffnungszeit
  if (m >= TIME.visitorsFrom && m < TIME.visitorsUntil && G.S.visitors.length < 4 && liveDogs().some((d) => d.state === 'kennel')) {
    const perDay = 2 + G.S.rep * 1.2;
    if (Math.random() < perDay / (TIME.visitorsUntil - TIME.visitorsFrom) * dt) spawnVisitor();
  }
  for (const v of [...G.S.visitors]) {
    if (v.dog) { const d = dogById(v.dog); if (d && d.state === 'leash') follow(d, v); }
    switch (v.state) {
      case 'arrive':
        if (step(v, dt)) {
          v.state = 'browse';
          const ks = liveDogs().filter((d) => d.state === 'kennel').map((d) => byId(d.kennel)).filter(Boolean);
          v.route = ks.sort(() => Math.random() - 0.5).slice(0, irnd(2, 3)).map((k) => k.id);
          nextStop(v);
        }
        break;
      case 'browse':
        if (step(v, dt)) {
          if (v.timer > 0) { v.timer -= dt; break; }
          nextStop(v);
        }
        break;
      case 'wait':
        step(v, dt);
        if (!v.advisor) { const a = onDuty('vermittler')[0]; if (a) { v.advisor = a.name; v.patience *= 2; } }
        v.patience -= dt * ((G.noiseReception || 0) > NOISE.hearAt ? 1.5 : 1);
        if (v.patience <= 0 || m >= TIME.shiftEnd) {
          G.S.rep = clamp(G.S.rep - 0.05, 0, 5);
          msg(`${v.name} ${pl(v, 'hat', 'haben')} lange gewartet und ${pl(v, 'ist', 'sind')} ohne Hund gegangen.`, 'warn');
          trySponsor(v);
          leave(v);
        }
        break;
      case 'pickup':
        step(v, dt);
        break;
      case 'leave':
        if (step(v, dt)) {
          G.S.visitors = G.S.visitors.filter((x) => x !== v);
          if (v.dog) { const d = dogById(v.dog); if (d) { d.state = 'gone'; d.kennel = null; } if (G.sel && G.sel.kind === 'dog' && G.sel.id === v.dog) G.sel = null; }
          if (G.sel && G.sel.kind === 'visitor' && G.sel.id === v.id) G.sel = null;
        }
        break;
    }
  }
  // Hunde auf dem Weg zum neuen Menschen
  for (const d of G.S.dogs) {
    if (d.state !== 'toowner') continue;
    if (step(d, dt)) {
      const v = visitorById(d.owner);
      if (!v) { d.state = 'gone'; continue; }
      d.state = 'leash'; v.dog = d.id; leave(v);
    }
  }
}

function nextStop(v) {
  const id = v.route && v.route.shift();
  if (id) {
    const k = byId(id);
    const d = k && liveDogs().find((g) => g.kennel === k.id && g.state === 'kennel');
    if (k && d) {
      const [ex, ey] = entrance(k);
      goTo(v, ex, ey); v.timer = 12; v.viewed.push(d.id);
      return;
    }
    return nextStop(v);
  }
  v.favorite = chooseFavorite(v);
  v.state = 'wait'; v.patience = 240;
  const [ex, ey] = entrance(reception());
  goTo(v, ex + (Math.random() < 0.5 ? -1 : 1), ey);
  const fav = v.favorite && dogById(v.favorite);
  msg(`${v.name} ${pl(v, 'wartet', 'warten')} am Empfang${fav ? ` und ${pl(v, 'hat', 'haben')} sich in ${fav.name} verguckt` : ''}.`, 'visitor', { kind: 'visitor', id: v.id });
}

function leave(v) {
  v.state = 'leave';
  const [rx, ry] = roadTile(Math.random() < 0.5 ? 0 : gridW() - 1);
  goTo(v, rx, ry);
}

export function decline(v) {
  msg(`${v.name} ${pl(v, 'geht', 'gehen')} ohne Hund nach Hause.`);
  trySponsor(v);
  leave(v);
}

// Vermittlung: Hund geht mit
export function adopt(v, d) {
  if (d.state !== 'kennel' || d.busy) return 'Dieser Hund ist gerade unterwegs.';
  const block = adoptBlock(d); if (block) return block;
  const { score } = match(d, v);
  const f = fee(d);
  money(f, 'Schutzgebühr');
  G.S.stats.adopted++;
  G.S.rep = clamp(G.S.rep + 0.08 + 0.12 * score / 100, 0, 5);
  if (d.pate) msg(`Die Patenschaft von ${d.pate} für ${d.name} endet – mit einem Happy End.`, 'info');
  d.pate = null;
  d.state = 'toowner'; d.owner = v.id; d.pose = 'steht'; d.adoptedDay = G.S.day;
  const [ex, ey] = entrance(reception());
  goTo(d, ex + (v.x > ex + 0.5 ? 1 : -1), ey);
  v.state = 'pickup';
  const pReturn = clamp((65 - score) / 50, 0, 0.85);
  const abs = G.S.abs;
  if (Math.random() < pReturn) G.S.events.push({ at: abs + irnd(2, 5) * 1440 + irnd(9, 15) * 60, type: 'return', dog: d.id, owner: v.name, score });
  else G.S.events.push({ at: abs + irnd(3, 8) * 1440 + irnd(9, 18) * 60, type: 'postcard', dog: d.id, owner: v.name });
  msg(`${d.name} zieht zu ${v.name}! Passung ${score} %. Schutzgebühr ${f} €.`, 'good', { kind: 'dog', id: d.id });
  d.kennelWas = d.kennel; d.kennel = null;
  return null;
}

export function handleEvent(e) {
  const d = dogById(e.dog);
  if (!d) return;
  if (e.type === 'postcard') {
    G.S.stats.postcards++;
    G.S.rep = clamp(G.S.rep + 0.1, 0, 5);
    const lines = [
      `hat heute zum ersten Mal das Meer gesehen`, `schläft jetzt jede Nacht am Fußende`, `hat den Nachbarskater als besten Freund`,
      `kann jetzt Pfötchen geben`, `ist der Star im Hundepark`, `begleitet alle zum Bäcker`,
    ];
    msg(`Postkarte von ${e.owner}: „${d.name} ${pick(lines)}!“`, 'good', { kind: 'dog', id: d.id });
  } else if (e.type === 'return') {
    G.S.stats.returned++;
    G.S.rep = clamp(G.S.rep - 0.35, 0, 5);
    const k = freeKennels()[0];
    if (!k) { msg(`${e.owner} hat ${d.name} zurückgebracht – kein Zwinger frei, ${he(d)} kommt in ein Partner-Tierheim.`, 'bad'); G.S.rep = clamp(G.S.rep - 0.1, 0, 5); return; }
    d.state = 'kennel'; d.stress = 25; d.owner = null;
    d.needs = { hunger: 50, exercise: 40, affection: 20 };
    placeInKennel(d, k);
    msg(`${e.owner} hat ${d.name} zurückgebracht. Es hat nicht gepasst (Passung ${e.score} %). ${d.name} ist sehr verunsichert.`, 'bad', { kind: 'dog', id: d.id });
  }
}
