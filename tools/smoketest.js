// Rauchtest: Start, neues Spiel, Bauen, Pfleger-Arbeit, Besucher, Vermittlung, Speichern/Laden.
//   node tools/server.js . 8768 &  node tools/smoketest.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const BASE = process.env.BASE_URL || 'http://localhost:8768';
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'OK  ' : 'FEHL'} ${what}`); if (!ok) fails++; };

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ locale: 'de-DE', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  const E = (fn, arg) => page.evaluate(fn, arg);

  await page.goto(`${BASE}/index.html`);
  await E(() => localStorage.clear()); await page.reload();
  await page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 15000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/01_start.png` });
  check(await E(() => !document.getElementById('start').classList.contains('hidden')), 'Startbild sichtbar');

  await page.click('#btn-new'); await page.waitForTimeout(400);
  const s0 = await E(() => ({ dogs: __game.S.dogs.length, staff: __game.S.staff.length, b: __game.S.buildings.length, money: __game.S.money }));
  console.log('Start:', JSON.stringify(s0));
  check(s0.dogs === 2 && s0.staff === 1 && s0.money === 3000, 'neues Spiel: 2 Hunde, 1 Pfleger, 3000 €');
  await page.screenshot({ path: `${OUT}/02_neues_spiel.png` });

  // Hund anklicken öffnet Akte
  await E(() => __game.G.speed = 0);
  const dogPos = await E(() => { const d = __game.S.dogs[0]; const c = document.getElementById('view'); const [wx, wy] = __game.iso(d.x, d.y); const g = __game.G.cam; return [(wx - g.x) * g.z + c.clientWidth / 2, (wy - g.y) * g.z + c.clientHeight / 2 - 12]; });
  await page.mouse.click(dogPos[0], dogPos[1]); await page.waitForTimeout(400);
  const panel = await E(() => document.querySelector('#panel h2')?.textContent);
  check(panel === (await E(() => __game.S.dogs[0].name)), `Klick auf Hund öffnet die Akte (${panel})`);
  await page.screenshot({ path: `${OUT}/03_hundeakte.png` });

  // Bauen mit der Maus: Zwinger über die Bauleiste, Weg ziehen, Abreißen
  await E(() => __game.closePanel());
  const scr = (x, y) => E(([x, y]) => { const c = document.getElementById('view'); const [wx, wy] = __game.iso(x, y); const g = __game.G.cam; return [(wx - g.x) * g.z + c.clientWidth / 2, (wy - g.y) * g.z + c.clientHeight / 2]; }, [x, y]);
  const nK = () => E(() => __game.S.buildings.filter((b) => b.type === 'zwinger').length);
  const k0 = await nK(), m0 = await E(() => __game.S.money);
  await page.click('#bar [data-tool="build:zwinger"]');
  let p = await scr(15, 6); await page.mouse.move(p[0], p[1]); await page.waitForTimeout(150);
  await page.screenshot({ path: `${OUT}/03b_bauvorschau.png` });
  await page.mouse.click(p[0], p[1]); await page.waitForTimeout(150);
  check(await nK() === k0 + 1 && await E(() => __game.S.money) === m0 - 800, 'Zwinger per Mausklick gebaut (−800 €)');
  check(await E(() => !__game.G.tool), 'Bauwerkzeug danach beendet');
  const p0 = await E(() => __game.S.map.paths.length);
  await page.click('#bar [data-tool="path"]');
  const a = await scr(14.5, 8.5), b2 = await scr(17.5, 8.5);
  await page.mouse.move(a[0], a[1]); await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(a[0] + (b2[0] - a[0]) * i / 12, a[1] + (b2[1] - a[1]) * i / 12);
  await page.mouse.up(); await page.keyboard.press('Escape');
  const p1 = await E(() => __game.S.map.paths.length);
  check(p1 - p0 === 4, `Weg gezogen (${p1 - p0} Felder)`);
  await page.click('#bar [data-tool="remove"]');
  p = await scr(15, 6); await page.mouse.click(p[0], p[1]); await page.waitForTimeout(100);
  check(await nK() === k0, 'Zwinger wieder abgerissen');
  await page.keyboard.press('Escape');

  // Auslauf bauen
  const ok =await E(() => { const e = __game.canPlace('auslauf', 15, 17); if (e) return e; __game.place('auslauf', 15, 17); return 'ok'; });
  check(ok === 'ok', `Auslauf gebaut (${ok})`);

  // Zeit laufen lassen: Pfleger kümmert sich, Ziel erreicht
  await E(() => __game.advance(60 * 6));
  const s1 = await E(() => ({ min: __game.S.min, goal: __game.S.goal, done: __game.S.staff[0].done, needs: __game.S.dogs.map((d) => d.needs), log: __game.S.log.slice(0, 6).map((m) => m.text) }));
  console.log('Nach 6 h:', JSON.stringify(s1, null, 1));
  check(s1.goal >= 1, 'Ziel „Auslauf“ erreicht');
  check(s1.done >= 2, `Pfleger hat Aufgaben erledigt (${s1.done})`);
  await page.screenshot({ path: `${OUT}/04_nach_6h.png` });

  // Besucher erzwingen und vermitteln
  await E(() => { __game.S.min = 11 * 60; });
  const vis = await E(() => {
    const { S } = __game;
    let tries = 0;
    while (!S.visitors.some((v) => v.state === 'wait') && tries++ < 600) __game.advance(5);
    return S.visitors.map((v) => [v.name, v.state]);
  });
  console.log('Besucher:', JSON.stringify(vis));
  const w = await E(() => __game.S.visitors.find((v) => v.state === 'wait')?.id);
  check(!!w, 'ein Besucher wartet am Empfang');
  if (w) {
    await E((id) => { __game.G.speed = 0; __game.openPanel('visitor', id); }, w); await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}/05_vermittlung.png` });
    const btn = await page.$('#panel button[data-act="adopt"]');
    check(!!btn, 'Vermitteln-Knopf vorhanden');
    if (btn) {
      const before = await E(() => __game.S.stats.adopted);
      await btn.click(); await page.waitForTimeout(200);
      await E(() => __game.advance(120));
      const after = await E(() => ({ adopted: __game.S.stats.adopted, gone: __game.S.dogs.filter((d) => d.state === 'gone').length }));
      check(after.adopted === before + 1 && after.gone >= 1, `Vermittlung durchgeführt (${JSON.stringify(after)})`);
    }
  }

  // Mehrere Tage durchlaufen
  await E(() => __game.advance(1440 * 3));
  const s2 = await E(() => ({ day: __game.S.day, money: __game.S.money, rep: __game.S.rep, dogs: __game.S.dogs.filter((d) => d.state !== 'gone').length, staffHome: __game.S.staff.map((s) => s.home) }));
  console.log('Nach 3 Tagen:', JSON.stringify(s2));
  check(s2.day >= 4, 'Tageswechsel funktioniert');

  // Speichern und laden
  await E(() => __game.save());
  const snap = await E(() => JSON.stringify({ d: __game.S.day, m: __game.S.money, n: __game.S.dogs.length }));
  await page.reload(); await page.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'));
  check(await E(() => !document.getElementById('btn-continue').classList.contains('hidden')), '„Weiterspielen“ nach Neuladen sichtbar');
  await page.click('#btn-continue'); await page.waitForTimeout(300);
  const snap2 = await E(() => JSON.stringify({ d: __game.S.day, m: __game.S.money, n: __game.S.dogs.length }));
  check(snap === snap2, 'Spielstand korrekt geladen');

  // Neues Spiel trotz Spielstand: Rückfrage im Startbild
  await E(() => document.getElementById('menu-btn').click()); await page.waitForTimeout(200);
  await page.click('#btn-new'); await page.waitForTimeout(150);
  check(await E(() => !document.getElementById('confirm-new').classList.contains('hidden')), 'Rückfrage vor neuem Spiel erscheint');
  await page.click('#btn-new-no');
  check(await E(() => document.getElementById('confirm-new').classList.contains('hidden') && __game.S.day >= 4), 'Abbrechen behält den Spielstand');
  await page.click('#btn-continue'); await page.waitForTimeout(200);

  // Abend-Ansicht
  await E(() => { __game.S.abs = Math.floor(__game.S.abs / 1440) * 1440 + 21 * 60 + 30; __game.S.min = 21 * 60 + 30; __game.G.speed = 0; });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/06_nacht.png` });

  check(errs.length === 0, `keine Fehler im Browser${errs.length ? ': ' + errs.slice(0, 5).join(' | ') : ''}`);
  await browser.close();
  console.log(fails ? `\n${fails} Prüfung(en) fehlgeschlagen` : '\nAlle Prüfungen bestanden');
  process.exit(fails ? 1 : 0);
})();
