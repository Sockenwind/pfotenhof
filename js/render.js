// Darstellung: Sprites laden, isometrische Projektion, Boden, Objekte, Gedankenblasen, Nacht
import { TW, TH, BUILDINGS, COATS, TIME, BODIES, NOISE } from './data.js';
import { G, clamp } from './state.js';
import { gridW, gridH, isPath, isRoad, inMap, canPlace, tilesOf, def, entrance } from './world.js';
import { liveDogs, mood } from './dogs.js';

export const spr = {};           // Name -> { img, w, h, ax, ay }
const dogCache = {};             // `${coat}-${pose}` -> Canvas
let canvas, ctx, night, nctx, dpr = 1;
export const hits = [];          // Klickflächen des letzten Bildes

const DOG_H = 0.46 * TW, PERSON_H = 0.98 * TW;

export async function loadAssets(base = 'assets/') {
  const man = await (await fetch(base + 'sprites.json')).json();
  await Promise.all(Object.entries(man).map(([name, m]) => new Promise((res) => {
    const img = new Image();
    img.onload = () => { spr[name] = { img, ...m }; res(); };
    img.onerror = () => res();
    img.src = `${base}sprites/${name}.png`;
  })));
}

// Hund in Fellfarbe umfärben (einmalig je Farbe und Haltung)
function dogSprite(coat, pose, body = 'mittel') {
  const k = `${body}-${coat}-${pose}`;
  if (dogCache[k]) return dogCache[k];
  const s = spr[`hund-${body}-${pose}`] || spr[`hund-mittel-${pose}`]; if (!s) return null;
  const c = document.createElement('canvas'); c.width = s.w; c.height = s.h;
  const x = c.getContext('2d'); x.drawImage(s.img, 0, 0);
  const C = COATS[coat] || COATS[0];
  if (coat) {
    const id = x.getImageData(0, 0, s.w, s.h), p = id.data;
    for (let i = 0; i < p.length; i += 4) {
      if (!p[i + 3]) continue;
      const r = p[i], g = p[i + 1], b = p[i + 2];
      const l = 0.3 * r + 0.59 * g + 0.11 * b;
      // dunkle Umrisse, Augen und Nase nicht umfärben; helle Zunge (rosa) auch nicht
      const pink = r > 180 && g < 140 && b > 100;
      if (l < 45 || pink) continue;
      let nr = l + (r - l) * C.s, ng = l + (g - l) * C.s, nb = l + (b - l) * C.s;
      nr *= C.b * (1 + C.warm); ng *= C.b; nb *= C.b * (1 - C.warm);
      p[i] = clamp(nr, 0, 255); p[i + 1] = clamp(ng, 0, 255); p[i + 2] = clamp(nb, 0, 255);
    }
    x.putImageData(id, 0, 0);
  }
  return (dogCache[k] = { img: c, w: s.w, h: s.h, ax: s.ax, ay: s.ay });
}
export function dogImage(d, pose = 'sitzt') { return dogSprite(d.coat, pose, d.body || 'mittel'); }
const dogScaleOf = (body) => { const st = spr[`hund-${body}-steht`] || spr['hund-mittel-steht']; return DOG_H * (BODIES[body] || BODIES.mittel).size / (st ? st.h : 190); };
// Haltung inkl. Laufbewegung (zwei Bilder im Wechsel) und Blickrichtung (vorne/hinten)
function dogPose(d) {
  if (d.moving) {
    const back = d.dir && d.dir[0] + d.dir[1] < -0.05;
    const frame = Math.floor(performance.now() / 160 + d.id * 0.7) % 2 ? 'laeuft' : 'steht';
    return back ? frame + '-h' : frame;
  }
  if (d.state === 'leash' || d.state === 'toowner') return 'steht';
  return d.pose || 'sitzt';
}

export function initRender(cv) {
  canvas = cv; ctx = cv.getContext('2d');
  night = document.createElement('canvas'); nctx = night.getContext('2d');
  resize();
}
export function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(canvas.clientWidth * dpr); canvas.height = Math.round(canvas.clientHeight * dpr);
  night.width = canvas.width; night.height = canvas.height;
}

// Welt (Kachelkoordinaten) -> Bildpunkte bei Zoom 1
export const iso = (x, y) => [(x - y) * TW / 2, (x + y) * TH / 2];
// Bildschirm (CSS-Pixel) <-> Welt
export function toScreen(wx, wy) {
  const c = G.cam;
  return [(wx - c.x) * c.z + canvas.clientWidth / 2, (wy - c.y) * c.z + canvas.clientHeight / 2];
}
export function screenToTile(sx, sy) {
  const c = G.cam;
  const wx = (sx - canvas.clientWidth / 2) / c.z + c.x, wy = (sy - canvas.clientHeight / 2) / c.z + c.y;
  const x = (wx / (TW / 2) + wy / (TH / 2)) / 2, y = (wy / (TH / 2) - wx / (TW / 2)) / 2;
  return [x, y];
}
export function centerOn(tx, ty) { const [wx, wy] = iso(tx, ty); G.cam.x = wx; G.cam.y = wy; }

function diamond(x, y, w = 1, h = 1) {
  const [ax, ay] = iso(x, y), [bx, by] = iso(x + w, y), [cx, cy] = iso(x + w, y + h), [dx, dy] = iso(x, y + h);
  ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(cx, cy); ctx.lineTo(dx, dy); ctx.closePath();
}
const hash = (x, y) => { let h = x * 374761393 + y * 668265263; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };

function drawGround(view) {
  const M = 8;
  const grass = ['#86b65d', '#80b058', '#8bbb62'], outside = ['#77a352', '#72a04e'];
  for (let y = -M; y < gridH() + M; y++) for (let x = -M; x < gridW() + M; x++) {
    const [cx, cy] = iso(x + 0.5, y + 0.5);
    if (cx < view.x0 - TW || cx > view.x1 + TW || cy < view.y0 - TH || cy > view.y1 + TH) continue;
    let col;
    if (isRoad(x, y)) col = '#7c8087';
    else if (inMap(x, y)) col = isPath(x, y) ? '#e2cf9e' : grass[Math.floor(hash(x, y) * 3)];
    else col = outside[Math.floor(hash(x, y) * 2)];
    ctx.beginPath(); diamond(x, y); ctx.fillStyle = col; ctx.fill();
    if (isPath(x, y)) { ctx.strokeStyle = 'rgba(150,120,70,.35)'; ctx.lineWidth = 1; ctx.stroke(); }
  }
  // Mittellinie der Straße
  const ry = G.S.map.h + 1;
  ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 2; ctx.setLineDash([14, 14]);
  ctx.beginPath(); const [a, b] = iso(-M, ry), [c, d] = iso(gridW() + M, ry); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke(); ctx.setLineDash([]);
  // Geländegrenze
  ctx.strokeStyle = 'rgba(60,90,40,.55)'; ctx.lineWidth = 2;
  ctx.beginPath(); diamond(0, 0, G.S.map.w, G.S.map.h); ctx.stroke();
}

function buildingSprite(b) {
  const d = def(b);
  return spr[b.alt && d.alt ? d.alt : d.sprite];
}

function drawBuilding(b, alpha = 1, at = null) {
  const d = BUILDINGS[b.type], s = at ? spr[d.sprite] : buildingSprite(b);
  const x = at ? at[0] : b.x, y = at ? at[1] : b.y;
  if (!s) return;
  const footW = (d.w + d.h) * TW / 2, sc = footW / (s.w * d.base);
  const [fx, fy] = iso(x + d.w, y + d.h);
  const px = fx - s.ax * sc + (d.w - d.h) * 0, py = fy - s.ay * sc + 2;
  ctx.globalAlpha = alpha;
  ctx.drawImage(s.img, px, py, s.w * sc, s.h * sc);
  ctx.globalAlpha = 1;
  if (!at) hits.push({ kind: 'building', id: b.id, x: px, y: py, w: s.w * sc, h: s.h * sc, depth: b.x + b.y + d.w + d.h - 1.5, solid: false });
}

function shadow(x, y, r) {
  const [px, py] = iso(x, y);
  ctx.fillStyle = 'rgba(30,40,20,.22)';
  ctx.beginPath(); ctx.ellipse(px, py, r, r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
}

function drawChar(kind, a, s, scale) {
  if (!s) return;
  const [px, py] = iso(a.x, a.y);
  const bob = a.moving ? Math.abs(Math.sin(performance.now() / 110 + a.id)) * 2.5 : 0;
  const w = s.w * scale, h = s.h * scale;
  shadow(a.x, a.y, w * 0.32);
  ctx.save();
  ctx.translate(px, py - bob);
  if (a.flip) ctx.scale(-1, 1);
  ctx.drawImage(s.img, -s.ax * scale, -s.ay * scale, w, h);
  ctx.restore();
  hits.push({ kind, id: a.id, x: px - w / 2, y: py - h, w, h, depth: a.x + a.y, solid: true });
  if (G.sel && G.sel.kind === kind && G.sel.id === a.id) {
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(px, py, w * 0.42, w * 0.2, 0, 0, Math.PI * 2); ctx.stroke();
  }
}

// Gedankenblase mit kleinem Symbol
function bubble(px, py, icon) {
  ctx.save(); ctx.translate(px, py);
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#3b3b3b'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(-13, -26, 26, 22, 8); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(-3, -1, 2.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.translate(0, -15);
  if (icon === 'hunger') {
    ctx.fillStyle = '#9aa3ad'; ctx.beginPath(); ctx.ellipse(0, 2, 8, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8a5a2b'; ctx.beginPath(); ctx.ellipse(0, 0, 6, 2.5, 0, 0, Math.PI * 2); ctx.fill();
  } else if (icon === 'exercise') {
    ctx.fillStyle = '#e8e23c'; ctx.beginPath(); ctx.arc(0, 0, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(-6, 0, 5, -0.9, 0.9); ctx.stroke(); ctx.beginPath(); ctx.arc(6, 0, 5, Math.PI - 0.9, Math.PI + 0.9); ctx.stroke();
  } else if (icon === 'affection') {
    ctx.fillStyle = '#e0475b'; ctx.beginPath(); ctx.moveTo(0, 5); ctx.bezierCurveTo(-9, -1, -5, -8, 0, -3); ctx.bezierCurveTo(5, -8, 9, -1, 0, 5); ctx.fill();
  } else if (icon === 'wait') {
    ctx.fillStyle = '#e07b2a'; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('!', 0, 5);
  } else if (icon === 'exam') {
    ctx.fillStyle = '#3a7cc4'; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('?', 0, 5);
  } else if (icon === 'sick') {
    ctx.fillStyle = '#2f9a55'; ctx.fillRect(-2.5, -7, 5, 14); ctx.fillRect(-7, -2.5, 14, 5);
  } else if (icon === 'bark') {
    ctx.fillStyle = '#c24a2c'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('Wuff!', 0, 3);
  } else if (icon === 'love') {
    ctx.fillStyle = '#e0475b'; ctx.beginPath(); ctx.moveTo(0, 5); ctx.bezierCurveTo(-9, -1, -5, -8, 0, -3); ctx.bezierCurveTo(5, -8, 9, -1, 0, 5); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 8px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('!', 0, 2);
  }
  ctx.restore();
}

export function needIcon(d) {
  if (d.barkUntil && G.S.abs < d.barkUntil) return 'bark';
  const n = d.needs, low = Math.min(n.hunger, n.exercise, n.affection);
  if (low < 25) return low === n.hunger ? 'hunger' : low === n.exercise ? 'exercise' : 'affection';
  if (d.health && !d.health.known) return 'exam';
  if (d.health && d.health.cond !== 'gesund') return 'sick';
  return null;
}

function darkness() {
  const m = G.S.min;
  const h = m / 60;
  if (h >= 21 || h < 5) return 0.5;
  if (h >= 18.5) return (h - 18.5) / 2.5 * 0.5;
  if (h < 7) return (1 - (h - 5) / 2) * 0.5;
  return 0;
}

export function draw() {
  const cw = canvas.clientWidth, ch = canvas.clientHeight, c = G.cam;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#6c9a4a'; ctx.fillRect(0, 0, cw, ch);
  ctx.setTransform(dpr * c.z, 0, 0, dpr * c.z, dpr * (cw / 2 - c.x * c.z), dpr * (ch / 2 - c.y * c.z));
  const view = { x0: c.x - cw / 2 / c.z, x1: c.x + cw / 2 / c.z, y0: c.y - ch / 2 / c.z, y1: c.y + ch / 2 / c.z };
  hits.length = 0;
  drawGround(view);

  // Bau-Vorschau auf dem Boden
  const tool = G.tool, hv = G.hover;
  if (tool && hv && tool.kind === 'build') {
    const d = BUILDINGS[tool.type], bad = canPlace(tool.type, hv[0], hv[1]);
    ctx.beginPath(); diamond(hv[0], hv[1], d.w, d.h); ctx.fillStyle = bad ? 'rgba(220,60,60,.45)' : 'rgba(90,220,120,.4)'; ctx.fill();
    if (d.cat !== 'deko') { const [ex, ey] = entrance({ type: tool.type, x: hv[0], y: hv[1] }); ctx.beginPath(); diamond(ex, ey); ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fill(); }
  } else if (tool && hv && (tool.kind === 'path' || tool.kind === 'remove')) {
    ctx.beginPath(); diamond(Math.floor(hv[0]), Math.floor(hv[1])); ctx.fillStyle = tool.kind === 'path' ? 'rgba(255,240,200,.5)' : 'rgba(220,60,60,.4)'; ctx.fill();
  }
  // Lärm-Ansicht
  if (G.showNoise) {
    for (const d of liveDogs()) {
      if (!d.noiseOut || d.noiseOut < 0.15) continue;
      const [px, py] = iso(d.x, d.y), rx = NOISE.radius * TW * 0.5;
      const g = ctx.createRadialGradient(px, py, 0, px, py, rx);
      g.addColorStop(0, `rgba(225,55,45,${Math.min(0.62, 0.5 * d.noiseOut)})`); g.addColorStop(0.55, `rgba(225,55,45,${Math.min(0.3, 0.22 * d.noiseOut)})`); g.addColorStop(1, 'rgba(220,60,50,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(px, py, rx, rx / 2, 0, 0, Math.PI * 2); ctx.fill();
    }
    for (const b of G.S.buildings) {
      const d = BUILDINGS[b.type];
      if (d.cat !== 'deko' || b.type === 'laterne' || b.type === 'bank') continue;
      const [px, py] = iso(b.x + 0.5, b.y + 0.5);
      ctx.strokeStyle = 'rgba(60,140,220,.55)'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.ellipse(px, py, 2.5 * TW * 0.5, 2.5 * TW * 0.25, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    }
  }
  // Auswahl eines Gebäudes
  if (G.sel && G.sel.kind === 'building') {
    const b = G.S.buildings.find((x) => x.id === G.sel.id);
    if (b) { const d = def(b); ctx.beginPath(); diamond(b.x, b.y, d.w, d.h); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke(); }
  }

  // Objekte nach Tiefe sortiert
  const list = [];
  for (const b of G.S.buildings) { const d = BUILDINGS[b.type]; list.push([b.x + b.y + d.w + d.h - 1.5, 0, b]); }
  for (const d of liveDogs()) {
    if (d.state === 'away' || d.state === 'clinic') continue;
    let depth = d.x + d.y;
    if (d.state === 'kennel' || d.state === 'yard' || d.state === 'training') {
      const b = G.S.buildings.find((x) => x.id === (d.state === 'kennel' ? d.kennel : d.state === 'yard' ? d.yard : d.field));
      if (b) { const bd = BUILDINGS[b.type]; depth = Math.max(depth, b.x + b.y + bd.w + bd.h - 1.5 + 0.01 + (d.x + d.y) * 0.001); }
    }
    list.push([depth, 1, d]);
  }
  for (const s of G.S.staff) if (!s.home && !s.inside) list.push([s.x + s.y + (s.task && s.task.type === 'train' && s.task.step === 3 ? 0.02 : 0), 2, s]);
  for (const v of G.S.visitors) list.push([v.x + v.y, 3, v]);
  list.sort((a, b) => a[0] - b[0]);
  const personScale = PERSON_H / 225;
  const bubbles = [];
  for (const [, k, o] of list) {
    if (k === 0) drawBuilding(o);
    else if (k === 1) {
      const body = o.body || 'mittel';
      drawChar('dog', o, dogSprite(o.coat, dogPose(o), body), dogScaleOf(body));
      const ic = (o.state === 'kennel' || o.state === 'yard') && needIcon(o);
      if (ic) { const [px, py] = iso(o.x, o.y); bubbles.push([px + 10, py - DOG_H * (BODIES[body] || BODIES.mittel).size - 4, ic]); }
    } else {
      drawChar(k === 2 ? 'staff' : 'visitor', o, spr[o.sprite], personScale);
      if (k === 3 && o.state === 'wait') { const [px, py] = iso(o.x, o.y); bubbles.push([px + 12, py - PERSON_H + 2, o.favorite ? 'love' : 'wait']); }
      if (k === 2 && o.carry === 'napf') { const [px, py] = iso(o.x, o.y); ctx.fillStyle = '#9aa3ad'; ctx.beginPath(); ctx.ellipse(px + (o.flip ? -12 : 12), py - PERSON_H * 0.42, 7, 3, 0, 0, Math.PI * 2); ctx.fill(); }
    }
  }
  // Bau-Vorschau als halbtransparentes Bild
  if (tool && hv && tool.kind === 'build') drawBuilding({ type: tool.type }, 0.6, hv);
  for (const [x, y, ic] of bubbles) bubble(x, y, ic);

  // Nacht
  const dk = darkness();
  if (dk > 0) {
    nctx.setTransform(1, 0, 0, 1, 0, 0);
    nctx.globalCompositeOperation = 'source-over';
    nctx.clearRect(0, 0, night.width, night.height);
    nctx.fillStyle = `rgba(15,25,70,${dk})`; nctx.fillRect(0, 0, night.width, night.height);
    nctx.globalCompositeOperation = 'destination-out';
    nctx.setTransform(dpr * c.z, 0, 0, dpr * c.z, dpr * (cw / 2 - c.x * c.z), dpr * (ch / 2 - c.y * c.z));
    for (const b of G.S.buildings) {
      const d = BUILDINGS[b.type];
      if (!d.light && b.type !== 'empfang') continue;
      const [lx, ly] = d.light ? iso(b.x + 0.5, b.y + 0.5) : iso(b.x + d.w / 2, b.y + d.h);
      const r = d.light ? TW * 1.6 : TW * 1.2;
      const g = nctx.createRadialGradient(lx, ly - 20, 0, lx, ly - 20, r);
      g.addColorStop(0, 'rgba(0,0,0,.85)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      nctx.fillStyle = g; nctx.beginPath(); nctx.arc(lx, ly - 20, r, 0, Math.PI * 2); nctx.fill();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(night, 0, 0);
  }
}

// Was liegt unter dem Mauszeiger? Figuren vor Gebäuden
export function hitTest(sx, sy) {
  const c = G.cam;
  const wx = (sx - canvas.clientWidth / 2) / c.z + c.x, wy = (sy - canvas.clientHeight / 2) / c.z + c.y;
  const chars = hits.filter((h) => h.solid && wx >= h.x && wx <= h.x + h.w && wy >= h.y && wy <= h.y + h.h).sort((a, b) => b.depth - a.depth);
  if (chars.length) return chars[0];
  return null;
}
