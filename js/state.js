// Gemeinsamer Spielzustand, Zufall, Meldungen, Speichern/Laden
import { MAP_W, MAP_H, ECON, SAVE_KEY } from './data.js';

export const G = {
  S: null,              // gespeicherter Spielzustand
  speed: 1,             // Index in TIME.speeds
  tool: null,           // { kind: 'build', type } | { kind: 'path' } | { kind: 'remove' }
  sel: null,            // { kind: 'dog'|'staff'|'visitor'|'building', id }
  hover: null,          // Kachel unter der Maus
  cam: { x: 0, y: 0, z: 0.8 },
  listeners: [],
  running: false,       // läuft ein echtes Spiel (nicht nur die Vorschau im Startbild)?
};

export const rnd = (a, b) => a + Math.random() * (b - a);
export const irnd = (a, b) => Math.floor(rnd(a, b + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const nextId = () => ++G.S.nextId;

export function emit(type, data) { for (const f of G.listeners) f(type, data); }
export function on(f) { G.listeners.push(f); }

// Meldung ins Logbuch (und als Einblendung)
export function msg(text, kind = 'info', ref = null) {
  const m = { text, kind, ref, day: G.S.day, min: Math.floor(G.S.min) };
  G.S.log.unshift(m);
  if (G.S.log.length > 80) G.S.log.length = 80;
  emit('msg', m);
}

export function money(delta, why) {
  G.S.money += delta;
  if (why) {
    const k = delta < 0 ? 'out' : 'in';
    G.S.today[k][why] = (G.S.today[k][why] || 0) + Math.abs(delta);
  }
}

export function freshState() {
  return {
    version: 1, nextId: 0,
    day: 1, min: 8 * 60, abs: 8 * 60,
    money: ECON.startMoney, rep: ECON.startRep,
    map: { w: MAP_W, h: MAP_H, paths: [] },
    buildings: [], dogs: [], staff: [], visitors: [], events: [],
    stats: { adopted: 0, returned: 0, rescued: 0, postcards: 0 },
    goal: 0, log: [],
    today: { in: {}, out: {} }, yesterday: null,
    usedNames: [],
  };
}

export function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(G.S)); emit('saved'); return true; } catch (e) { return false; }
}
export function hasSave() { try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; } }
export function load() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (!s || s.version !== 1) return false;
    G.S = s; return true;
  } catch (e) { return false; }
}

export const fmtMoney = (v) => `${Math.round(v).toLocaleString('de-DE')} €`;
export const fmtTime = (min) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(Math.floor(min % 60)).padStart(2, '0')}`;
