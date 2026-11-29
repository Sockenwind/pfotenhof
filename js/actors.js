// Bewegung von Figuren entlang eines Kachelpfads (gemeinsam für Pfleger, Besucher und Hunde)
import { WALK } from './data.js';
import { isPath, isRoad, findPath } from './world.js';

// Ziel setzen; liefert false, wenn kein Weg existiert
export function goTo(a, tx, ty) {
  const p = findPath(a.x, a.y, tx, ty);
  if (!p) { a.path = []; return false; }
  a.path = p;
  return true;
}

// Bewegt a um dt Spielminuten weiter; true, wenn das Ziel erreicht ist
export function step(a, dt, slow = 1) {
  while (a.path && a.path.length && dt > 0) {
    const [tx, ty] = a.path[0];
    const cx = tx + 0.5, cy = ty + 0.5;
    const dx = cx - a.x, dy = cy - a.y, dist = Math.hypot(dx, dy);
    const minPerTile = (isPath(tx, ty) || isRoad(tx, ty) ? WALK.path : WALK.grass) * slow;
    const can = dt / minPerTile;
    if (dist > 0.001) {
      a.dir = [dx / dist, dy / dist];
      // nach rechts unten (Bildschirm) heißt: dx - dy > 0
      a.flip = (dx - dy) < -0.01;
    }
    if (can >= dist) { a.x = cx; a.y = cy; a.path.shift(); dt -= dist * minPerTile; }
    else { a.x += dx / dist * can; a.y += dy / dist * can; dt = 0; }
    a.moving = true;
  }
  if (!a.path || !a.path.length) { a.moving = false; return true; }
  return false;
}

// Hund an der Leine folgt seinem Menschen
export function follow(dog, lead) {
  const [dx, dy] = lead.dir || [1, 0];
  const tx = lead.x - dx * 0.45 + dy * 0.18, ty = lead.y - dy * 0.45 - dx * 0.18;
  dog.x += (tx - dog.x) * 0.5; dog.y += (ty - dog.y) * 0.5;
  dog.flip = lead.flip; dog.moving = lead.moving; dog.dir = lead.dir;
}
