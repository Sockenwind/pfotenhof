// Gelände: Gebäude, Wege, Begehbarkeit und Wegfindung
import { BUILDINGS, ROAD_ROWS, WALK, ECON } from './data.js';
import { G, nextId, money, msg, pick } from './state.js';

export const gridW = () => G.S.map.w;
export const gridH = () => G.S.map.h + ROAD_ROWS;          // inkl. Straße
export const isRoad = (x, y) => y >= G.S.map.h && y < gridH() && x >= 0 && x < gridW();
export const inMap = (x, y) => x >= 0 && y >= 0 && x < G.S.map.w && y < G.S.map.h;
export const inGrid = (x, y) => x >= 0 && y >= 0 && x < gridW() && y < gridH();
const key = (x, y) => y * 1000 + x;

let pathSet = new Set(), occ = new Map();   // Wegkacheln; Kachel -> Gebäude
export function rebuildIndex() {
  pathSet = new Set(G.S.map.paths.map(([x, y]) => key(x, y)));
  occ = new Map();
  for (const b of G.S.buildings) for (const [x, y] of tilesOf(b)) occ.set(key(x, y), b);
}
export const isPath = (x, y) => pathSet.has(key(x, y));
export const buildingAt = (x, y) => occ.get(key(Math.floor(x), Math.floor(y))) || null;
export const def = (b) => BUILDINGS[b.type];

export function tilesOf(b, x = b.x, y = b.y) {
  const d = BUILDINGS[b.type], t = [];
  for (let i = 0; i < d.w; i++) for (let j = 0; j < d.h; j++) t.push([x + i, y + j]);
  return t;
}
// Eingang: Kachel vor der linken unteren Seite (Mitte)
export function entrance(b, x = b.x, y = b.y) {
  const d = BUILDINGS[b.type];
  return [x + Math.floor(d.w / 2), y + d.h];
}
export const center = (b) => { const d = BUILDINGS[b.type]; return [b.x + d.w / 2, b.y + d.h / 2]; };

export function walkable(x, y) {
  if (!inGrid(x, y)) return false;
  return !occ.has(key(x, y));
}

// Kann ein Gebäude hier stehen? Liefert null oder einen Grund
export function canPlace(type, x, y) {
  const d = BUILDINGS[type], probe = { type, x, y };
  for (const [tx, ty] of tilesOf(probe)) {
    if (!inMap(tx, ty)) return 'Außerhalb des Geländes';
    if (occ.has(key(tx, ty))) return 'Hier steht schon etwas';
    if (d.cat !== 'deko' && isPath(tx, ty)) return 'Hier liegt ein Weg';
  }
  if (d.cat !== 'deko') {
    const [ex, ey] = entrance(probe);
    if (!inGrid(ex, ey) || occ.has(key(ex, ey))) return 'Der Eingang wäre versperrt';
  }
  const fp = new Set(tilesOf(probe).map(([a, b]) => key(a, b)));
  for (const b of G.S.buildings) {
    if (BUILDINGS[b.type].cat === 'deko') continue;
    const [ex, ey] = entrance(b);
    if (fp.has(key(ex, ey))) return `Versperrt den Eingang von ${BUILDINGS[b.type].name}`;
  }
  if (d.cat === 'deko' && isPath(x, y)) return 'Deko nicht auf Wege stellen';
  return null;
}

export function place(type, x, y, free = false) {
  const d = BUILDINGS[type];
  const b = { id: nextId(), type, x, y };
  if (d.alt && Math.random() < 0.5) b.alt = 1;
  G.S.buildings.push(b);
  if (!free) money(-d.cost, 'Bau');
  rebuildIndex();
  return b;
}

export function removeBuilding(b) {
  const d = def(b);
  if (d.cat === 'fest') return 'Der Empfang kann nicht abgerissen werden.';
  if (b.type === 'zwinger' && G.S.dogs.some((g) => g.kennel === b.id && g.state !== 'gone')) return 'Im Zwinger wohnt noch ein Hund.';
  if (b.type === 'auslauf' && G.S.dogs.some((g) => g.yard === b.id || g.yardRes === b.id)) return 'Im Auslauf sind gerade Hunde.';
  if (b.type === 'trainingsplatz' && G.S.dogs.some((g) => g.field === b.id || g.fieldRes === b.id)) return 'Auf dem Trainingsplatz wird gerade trainiert.';
  for (const s of G.S.staff) if (s.task && s.task.bid === b.id) return `${s.name} braucht das Gebäude gerade.`;
  G.S.buildings = G.S.buildings.filter((x) => x !== b);
  money(Math.round(d.cost * ECON.refund), 'Abriss');
  rebuildIndex();
  return null;
}

export function togglePath(x, y, on) {
  if (!inMap(x, y)) return false;
  const k = key(x, y), has = pathSet.has(k);
  if (on && !has && !occ.has(k)) {
    if (G.S.money < ECON.pathCost) return false;
    G.S.map.paths.push([x, y]); money(-ECON.pathCost, 'Bau');
  } else if (!on && has) {
    G.S.map.paths = G.S.map.paths.filter(([a, b]) => !(a === x && b === y));
  } else return false;
  rebuildIndex();
  return true;
}

// A* auf dem Kachelraster (4 Nachbarn), Wege sind schneller
export function findPath(sx, sy, tx, ty) {
  sx = Math.round(sx - 0.5); sy = Math.round(sy - 0.5);
  if (sx === tx && sy === ty) return [];
  const W = gridW(), H = gridH();
  const cost = (x, y) => (isPath(x, y) || isRoad(x, y) ? WALK.path : WALK.grass);
  const open = [[0, sx, sy]], g = new Map([[key(sx, sy), 0]]), from = new Map();
  const h = (x, y) => (Math.abs(x - tx) + Math.abs(y - ty)) * WALK.path;
  let guard = 0;
  while (open.length && guard++ < 20000) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
    const [, x, y] = open.splice(bi, 1)[0];
    if (x === tx && y === ty) {
      const out = []; let k = key(x, y);
      while (from.has(k)) { out.push([k % 1000, Math.floor(k / 1000)]); k = from.get(k); }
      return out.reverse();
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      if (!(nx === tx && ny === ty) && !walkable(nx, ny)) continue;
      const ng = g.get(key(x, y)) + cost(nx, ny);
      if (ng < (g.get(key(nx, ny)) ?? Infinity)) {
        g.set(key(nx, ny), ng); from.set(key(nx, ny), key(x, y));
        open.push([ng + h(nx, ny), nx, ny]);
      }
    }
  }
  return null;
}

// Zufällige freie Kachel (z. B. für Gassi-Runden), bevorzugt Wege
export function randomWalkTile(nearX, nearY, r = 6) {
  const opts = [];
  for (let x = Math.max(0, nearX - r); x <= Math.min(gridW() - 1, nearX + r); x++)
    for (let y = Math.max(0, nearY - r); y <= Math.min(G.S.map.h - 1, nearY + r); y++)
      if (walkable(x, y)) { opts.push([x, y]); if (isPath(x, y)) opts.push([x, y], [x, y]); }
  return opts.length ? pick(opts) : [nearX, nearY];
}

export const roadTile = (x) => [Math.max(0, Math.min(gridW() - 1, x)), G.S.map.h + 1];
export const ofType = (t) => G.S.buildings.filter((b) => b.type === t);
export const byId = (id) => G.S.buildings.find((b) => b.id === id);
export function ambience() {
  let a = 0;
  for (const b of G.S.buildings) a += BUILDINGS[b.type].ambience || 0;
  return a;
}
