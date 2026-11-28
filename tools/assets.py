#!/usr/bin/env python3
"""Bereitet die KI-Rohbilder aus assets/raw/ zu Spielgrafiken auf.

Für jeden Eintrag in tools/assets.json:
  1. Hintergrund entfernen: alles Graue, das vom Bildrand aus erreichbar ist (inkl. weicher Schatten),
     dazu Inseln in exakt der Hintergrundfarbe (z. B. zwischen Arm und Körper).
  2. Bogen in Einzelteile zerlegen: erst nach leeren Zeilen, dann nach leeren Spalten (Lesereihenfolge).
  3. Jedes Teil zuschneiden, verkleinern und als assets/sprites/<name>.png speichern.
Zum Schluss entsteht assets/sprites.json mit Größe und Ankerpunkt (Fußpunkt) jedes Sprites.

Aufruf:  python3 tools/assets.py
"""
import json, os, sys
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW, OUT = os.path.join(ROOT, 'assets', 'raw'), os.path.join(ROOT, 'assets', 'sprites')


def background_mask(rgb):
    """Bool-Maske der Hintergrundpixel."""
    h, w, _ = rgb.shape
    border = np.concatenate([rgb[0], rgb[-1], rgb[:, 0], rgb[:, -1]]).astype(int)
    bg = np.median(border, axis=0)
    lum = rgb.mean(axis=2)
    sat = rgb.max(axis=2).astype(int) - rgb.min(axis=2).astype(int)
    bgl = bg.mean()
    # grau und ungefähr so hell wie der Hintergrund (oder etwas dunkler: Schatten, Kantenglättung)
    cand = (sat <= 24) & (lum >= bgl - 75) & (lum <= bgl + 45)
    grown = np.zeros_like(cand)
    grown[0, :] = cand[0, :]; grown[-1, :] = cand[-1, :]; grown[:, 0] = cand[:, 0]; grown[:, -1] = cand[:, -1]
    while True:
        g = grown.copy()
        g[1:, :] |= grown[:-1, :]; g[:-1, :] |= grown[1:, :]
        g[:, 1:] |= grown[:, :-1]; g[:, :-1] |= grown[:, 1:]
        g &= cand
        if (g == grown).all():
            break
        grown = g
    exact = (np.abs(rgb.astype(int) - bg).max(axis=2) <= 7)
    return grown | exact


def runs(profile, gap, minlen):
    """Zusammenhängende Bereiche mit Inhalt (Lücken < gap werden überbrückt)."""
    out, start, empty = [], None, 0
    for i, v in enumerate(list(profile) + [False] * (gap + 1)):
        if v:
            if start is None:
                start = i
            empty = 0
        elif start is not None:
            empty += 1
            if empty > gap:
                end = i - empty + 1
                if end - start >= minlen:
                    out.append((start, end))
                start, empty = None, 0
    return out


def pieces(alpha):
    """Teile in Lesereihenfolge: Zeilenbänder, darin Spalten."""
    res = []
    for y0, y1 in runs(alpha.any(axis=1), 4, 20):
        band = alpha[y0:y1]
        for x0, x1 in runs(band.any(axis=0), 6, 20):
            sub = band[:, x0:x1]
            ys = np.where(sub.any(axis=1))[0]
            res.append((x0, y0 + ys[0], x1, y0 + ys[-1] + 1))
    return res


def anchor(alpha):
    """Fußpunkt: Mitte der untersten Pixelzeilen."""
    ys = np.where(alpha.any(axis=1))[0]
    yb = ys[-1]
    xs = np.where(alpha[max(0, yb - 3):yb + 1].any(axis=0))[0]
    return float(xs.mean()), float(yb + 1)


def main():
    spec = json.load(open(os.path.join(ROOT, 'tools', 'assets.json'), encoding='utf-8'))
    os.makedirs(OUT, exist_ok=True)
    manifest = {}
    for key, s in spec.items():
        path = os.path.join(RAW, s['raw'])
        if not os.path.exists(path):
            print(f'fehlt: {s["raw"]} – übersprungen')
            continue
        img = Image.open(path).convert('RGB')
        rgb = np.asarray(img)
        mask = background_mask(rgb)
        rgba = np.dstack([rgb, np.where(mask, 0, 255).astype(np.uint8)])
        parts = pieces(rgba[:, :, 3] > 0)
        names = s['names']
        if len(parts) != len(names):
            print(f'{key}: {len(parts)} Teile gefunden, {len(names)} erwartet: {parts}')
            if len(parts) < len(names):
                sys.exit(1)
            parts = sorted(parts, key=lambda p: -(p[2] - p[0]) * (p[3] - p[1]))[:len(names)]
            parts.sort(key=lambda p: (round(p[1] / 150), p[0]))
        # ein gemeinsamer Maßstab je Bogen, damit die Teile zueinander passen
        crops = []
        for x0, y0, x1, y1 in parts:
            part = Image.fromarray(rgba[y0:y1, x0:x1], 'RGBA')
            crops.append(part.crop(part.getbbox()))
        f = min(1.0, s.get('maxw', 99999) / max(c.size[0] for c in crops), s.get('maxh', 99999) / max(c.size[1] for c in crops))
        for name, part in zip(names, crops):
            if name.startswith('_'):
                continue
            w, h = part.size
            if f < 1:
                part = part.convert('RGBa').resize((round(w * f), round(h * f)), Image.LANCZOS).convert('RGBA')
            part.save(os.path.join(OUT, name + '.png'), optimize=True)
            ax, ay = anchor(np.asarray(part)[:, :, 3] > 8)
            if s.get('anchor') == 'center':
                ax = part.size[0] / 2
            manifest[name] = {'w': part.size[0], 'h': part.size[1], 'ax': round(ax, 1), 'ay': round(ay, 1)}
            print(f'{name:16s} {part.size[0]:4d}×{part.size[1]:<4d} Anker {ax:.0f},{ay:.0f}')
    old = {}
    mpath = os.path.join(ROOT, 'assets', 'sprites.json')
    if os.path.exists(mpath):
        old = json.load(open(mpath, encoding='utf-8'))
    old.update(manifest)
    json.dump(dict(sorted(old.items())), open(mpath, 'w', encoding='utf-8'), indent=1, ensure_ascii=False)


if __name__ == '__main__':
    main()
