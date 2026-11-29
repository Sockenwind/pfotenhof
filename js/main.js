// Start, Spielschleife und Eingabe
import { TIME, BUILDINGS, TW, TH } from './data.js';
import { G, freshState, save, load, hasSave, msg } from './state.js';
import { rebuildIndex, place, canPlace, buildingAt, togglePath, isPath, removeBuilding, inMap, ofType, entrance } from './world.js';
import { makeDog, dogById } from './dogs.js';
import * as dogsApi from './dogs.js';
import * as dataApi from './data.js';
import { hire, staffById } from './staff.js';
import { visitorById } from './visitors.js';
import { advance, newGameSetup, startEvents, migrate } from './sim.js';
import { loadAssets, initRender, resize, draw, screenToTile, hitTest, centerOn, iso } from './render.js';
import { initUI, refreshTop, openPanel, closePanel, renderPanel, panelOpen, toast } from './ui.js';

const $ = (s) => document.querySelector(s);
const canvas = $('#view');

function newGame() {
  G.S = freshState();
  rebuildIndex();
  const [k1, k2] = newGameSetup(place, hire);
  G.S.dogs.push(makeDog(k1, { healthy: true }), makeDog(k2, { healthy: true }));
  G.S.stats.rescued = 2;
  hire('pfleger', true);
  startEvents();
  msg('Willkommen im Pfotenhof! Tante Gerda hat dir ihr kleines Tierheim vererbt – mit zwei Hunden und viel Arbeit.', 'good');
  msg('Klicke auf einen Hund, um seine Akte zu sehen. Baue als Erstes einen Auslauf, damit sich die Hunde austoben können.', 'info');
  afterLoad();
  save();
}

function afterLoad() {
  rebuildIndex();
  migrate();
  const e = ofType('empfang')[0];
  if (e) centerOn(e.x + 1, e.y - 4);
  G.sel = null; G.tool = null; G.speed = 1; G.running = true;
  $('#start').classList.add('hidden');
  refreshTop(true);
}

const actions = {
  tool(t) {
    const same = G.tool && t && G.tool.kind === t.kind && G.tool.type === t.type;
    G.tool = same ? null : t;
    if (G.tool) { closePanel(); }
    refreshTop(true);
  },
  speed(i) { G.speed = i; refreshTop(true); },
  focus(kind, id) {
    const o = kind === 'dog' ? dogById(id) : kind === 'staff' ? staffById(id) : kind === 'visitor' ? visitorById(id) : null;
    if (o && !o.home) { centerOn(o.x, o.y); }
  },
};

// ---------- Eingabe ----------
let drag = null, painting = false;
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('mousedown', (e) => {
  if (e.button === 2) { if (G.tool) actions.tool(null); else drag = { x: e.clientX, y: e.clientY, cx: G.cam.x, cy: G.cam.y, moved: true }; return; }
  drag = { x: e.clientX, y: e.clientY, cx: G.cam.x, cy: G.cam.y, moved: false };
  if (G.tool && G.tool.kind === 'path') { painting = true; paintAt(e); }
});
window.addEventListener('mousemove', (e) => {
  const r = canvas.getBoundingClientRect();
  const [tx, ty] = screenToTile(e.clientX - r.left, e.clientY - r.top);
  if (G.tool && G.tool.kind === 'build') {
    const d = BUILDINGS[G.tool.type];
    G.hover = [Math.round(tx - d.w / 2), Math.round(ty - d.h / 2)];
  } else G.hover = [tx, ty];
  if (painting) { paintAt(e); return; }
  if (drag) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) > 5) drag.moved = true;
    if (drag.moved && (!G.tool || e.buttons === 2)) { G.cam.x = drag.cx - dx / G.cam.z; G.cam.y = drag.cy - dy / G.cam.z; }
  }
});
window.addEventListener('mouseup', (e) => {
  if (painting) { painting = false; drag = null; return; }
  if (drag && !drag.moved && e.target === canvas && e.button === 0) click(e);
  drag = null;
});
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const r = canvas.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top;
  const c = G.cam, before = [(sx - canvas.clientWidth / 2) / c.z + c.x, (sy - canvas.clientHeight / 2) / c.z + c.y];
  c.z = Math.max(0.35, Math.min(1.8, c.z * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
  c.x = before[0] - (sx - canvas.clientWidth / 2) / c.z; c.y = before[1] - (sy - canvas.clientHeight / 2) / c.z;
}, { passive: false });

function paintAt(e) {
  const r = canvas.getBoundingClientRect();
  const [tx, ty] = screenToTile(e.clientX - r.left, e.clientY - r.top);
  const x = Math.floor(tx), y = Math.floor(ty);
  if (!isPath(x, y) && !togglePath(x, y, true) && inMap(x, y) && !buildingAt(x, y) && G.S.money < 10) toast('Nicht genug Geld für weitere Wege.', 'bad');
}

function click(e) {
  const r = canvas.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top;
  const [tx, ty] = screenToTile(sx, sy);
  const t = G.tool;
  if (t && t.kind === 'build') {
    const d = BUILDINGS[t.type], [x, y] = G.hover;
    const bad = canPlace(t.type, x, y);
    if (bad) return toast(bad, 'bad');
    if (G.S.money < d.cost) return toast(`Nicht genug Geld: ${d.name} kostet ${d.cost} €.`, 'bad');
    place(t.type, x, y);
    if (d.cat !== 'deko' && !e.shiftKey) actions.tool(null);
    refreshTop(true);
    return;
  }
  if (t && t.kind === 'remove') {
    const x = Math.floor(tx), y = Math.floor(ty);
    const b = buildingAt(x, y);
    if (b) { const err = removeBuilding(b); if (err) toast(err, 'bad'); }
    else if (isPath(x, y)) togglePath(x, y, false);
    return;
  }
  const h = hitTest(sx, sy);
  if (h) { G.sel = { kind: h.kind, id: h.id }; openPanel(h.kind, h.id); return; }
  const b = buildingAt(Math.floor(tx), Math.floor(ty));
  if (b) { G.sel = { kind: 'building', id: b.id }; openPanel('building', b.id); return; }
  closePanel();
}

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  const k = e.key;
  if (k === ' ') { e.preventDefault(); G.speed = G.speed ? 0 : (G.lastSpeed || 1); if (G.speed) G.lastSpeed = G.speed; refreshTop(true); }
  else if (k === '1' || k === '2' || k === '3') { G.speed = +k; G.lastSpeed = G.speed; refreshTop(true); }
  else if (k === 'Escape') { if (G.tool) actions.tool(null); else closePanel(); }
  else if (k === '+' ) G.cam.z = Math.min(1.8, G.cam.z * 1.12);
  else if (k === '-') G.cam.z = Math.max(0.35, G.cam.z / 1.12);
  else keys.add(k.toLowerCase());
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
const keys = new Set();

// ---------- Schleife ----------
let last = performance.now(), uiT = 0;
function frame(t) {
  const dt = Math.min(0.1, (t - last) / 1000); last = t;
  if (G.S) {
    const pan = 700 * dt / G.cam.z;
    if (keys.has('a') || keys.has('arrowleft')) G.cam.x -= pan;
    if (keys.has('d') || keys.has('arrowright')) G.cam.x += pan;
    if (keys.has('w') || keys.has('arrowup')) G.cam.y -= pan;
    if (keys.has('s') || keys.has('arrowdown')) G.cam.y += pan;
    const sp = TIME.speeds[G.speed];
    if (sp && $('#start').classList.contains('hidden')) advance(dt * TIME.minPerSec * sp);
    draw();
    uiT += dt;
    if (uiT > 0.25) { uiT = 0; refreshTop(); if (panelOpen()) renderPanel(); }
  }
  requestAnimationFrame(frame);
}

window.addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => { if (document.hidden && G.running) save(); });

async function boot() {
  initRender(canvas);
  await loadAssets();
  initUI(actions);
  // Rückfrage im Startbild (Browser-Dialoge sind im Artefakt-Rahmen gesperrt)
  $('#btn-new').onclick = () => { if (!hasSave()) newGame(); else $('#confirm-new').classList.remove('hidden'); };
  $('#btn-new-yes').onclick = () => { $('#confirm-new').classList.add('hidden'); newGame(); };
  $('#btn-new-no').onclick = () => $('#confirm-new').classList.add('hidden');
  $('#btn-continue').onclick = () => { if (load()) afterLoad(); };
  $('#btn-continue').classList.toggle('hidden', !hasSave());
  $('#menu-btn').onclick = () => { if (!G.running) return; save(); G.speed = 0; $('#btn-continue').classList.remove('hidden'); $('#start').classList.remove('hidden'); refreshTop(true); };
  // Hintergrund für das Startbild: Vorschau eines frischen Tierheims
  G.S = freshState(); rebuildIndex();
  const [k1, k2] = newGameSetup(place, () => {}); G.S.dogs.push(makeDog(k1, { healthy: true }), makeDog(k2, { healthy: true })); rebuildIndex();
  const e0 = ofType('empfang')[0]; centerOn(e0.x + 1, e0.y - 5); G.cam.z = 0.7;
  requestAnimationFrame(frame);
  $('#loading').classList.add('hidden');
}

// Für Tests und Fehlersuche
window.__game = {
  G, get S() { return G.S; }, newGame, save, load: () => { const ok = load(); if (ok) afterLoad(); return ok; },
  advance, openPanel, closePanel, place, canPlace, hire, actions, iso, TW, TH, dogs: dogsApi, data: dataApi,
};

boot();
