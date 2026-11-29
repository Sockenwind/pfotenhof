// Stufe 2: Gesundheit und Tierklinik, Training, Erschöpfung, Vermittlerin, Lärm, Patenschaften, neue Grafiken.
//   node tools/server.js . 8768 &  node tools/stufe2test.js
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
  await page.click('#btn-new'); await page.waitForTimeout(300);
  await E(() => { __game.G.speed = 0; __game.S.money = 50000; });

  // 1) Neuer Hund ist ungeprüft; der Tierarzt aus dem Ort kommt um 9 Uhr
  const nd = await E(() => { const d = __game.dogs.arriveDog(); d.health = { cond: 'parasiten', ill: 'Flöhe', known: false, left: 0, lastTreat: 0 }; return { id: d.id, block: __game.dogs.adoptBlock(d), body: d.body }; });
  check(!!nd.block, `neuer Hund ist nicht vermittelbar (${nd.block})`);
  const m0 = await E(() => __game.S.money);
  await E(() => __game.advance(1440 - __game.S.min + 9 * 60 + 5));
  const ext = await E((id) => { const d = __game.dogs.dogById(id); return { known: d.health.known, left: d.health.left, cond: d.health.cond }; }, nd.id);
  check(ext.known, `externer Tierarzt hat untersucht (${JSON.stringify(ext)})`);
  check(await E(() => __game.S.money) < m0, 'externer Tierarzt kostet Geld');

  // 2) Eigene Klinik mit Tierärztin: kranker Hund wird untersucht und über mehrere Tage gesund
  const okK = await E(() => { const e = __game.canPlace('klinik', 15, 17); if (e) return e; __game.place('klinik', 15, 17); return 'ok'; });
  check(okK === 'ok', `Tierklinik gebaut (${okK})`);
  await E(() => __game.hire('tierarzt'));
  const sick = await E(() => { const k = __game.dogs.freeKennels()[0]; if (!k) { __game.place('zwinger', 13, 9); } const d = __game.dogs.arriveDog(); d.health = { cond: 'krank', ill: 'Zwingerhusten', known: false, left: 0, lastTreat: 0 }; return d.id; });
  let vetSeen = false;
  for (let i = 0; i < 40 && !vetSeen; i++) { vetSeen = await E(() => __game.S.staff.some((s) => s.role === 'tierarzt' && s.task && s.task.type === 'vet')); if (!vetSeen) await E(() => __game.advance(15)); }
  check(vetSeen, 'Tierärztin holt einen Hund in die Klinik');
  await page.waitForTimeout(100);
  await page.screenshot({ path: `${OUT}/s2_01_klinik.png` });
  await E(() => __game.advance(1440 * 4));
  const healed = await E((id) => __game.dogs.dogById(id).health, sick);
  check(healed.known && healed.cond === 'gesund', `kranker Hund ist nach einigen Tagen gesund (${JSON.stringify(healed)})`);

  // 3) Trainingsplatz und Trainer: Vertrauen für einen ängstlichen Hund, Fertigkeiten steigen
  await E(() => { __game.place('trainingsplatz', 17, 5); __game.hire('trainer'); });
  const shy = await E(() => { const d = __game.S.dogs.find((x) => x.state === 'kennel'); d.traits = ['aengstlich']; d.trust = 0; d.focus = 'vertrauen'; return d.id; });
  const sk0 = await E(() => __game.S.dogs.filter((d) => d.state !== 'gone').reduce((a, d) => a + Object.values(d.skills).reduce((x, y) => x + y, 0), 0));
  let trainSeen = false;
  for (let i = 0; i < 60 && !trainSeen; i++) { trainSeen = await E(() => __game.S.dogs.some((d) => d.state === 'training')); if (!trainSeen) await E(() => __game.advance(10)); }
  check(trainSeen, 'Hund trainiert auf dem Trainingsplatz');
  await page.waitForTimeout(100);
  await page.screenshot({ path: `${OUT}/s2_02_training.png` });
  await E(() => __game.advance(1440 * 3));
  const t1 = await E((id) => { const d = __game.dogs.dogById(id); return { traits: d.traits, trust: d.trust, braver: __game.S.stats.braver }; }, shy);
  check(t1.traits.includes('vorsichtig') && t1.braver >= 1, `ängstlicher Hund ist mutiger geworden (${JSON.stringify(t1)})`);
  const sk1 = await E(() => __game.S.dogs.filter((d) => d.state !== 'gone').reduce((a, d) => a + Object.values(d.skills).reduce((x, y) => x + y, 0), 0));
  check(sk1 > sk0, `Fertigkeiten sind gestiegen (${sk0} → ${sk1})`);

  // 4) Erschöpfung und Personalhaus
  await E(() => { __game.place('personalhaus', 2, 13); });
  await E(() => { const d = Math.floor(__game.S.abs / 1440); __game.advance(d * 1440 + 1440 + 7 * 60 + 1 - __game.S.abs); });
  await E(() => __game.advance(9 * 60));
  const br = await E(() => __game.S.staff.map((s) => [s.role, Math.round(s.energy), s.breaks || 0]));
  console.log('Personal nach 9 h:', JSON.stringify(br));
  check(br.some((x) => x[2] >= 1), 'jemand hat eine Pause gemacht');

  // 5) Vermittlerin: Besucher werden beraten
  await E(() => __game.hire('vermittler'));
  await E(() => { const b = __game.S.abs - __game.S.min; __game.advance(b + 1440 + 10 * 60 - __game.S.abs); });
  let adv = null;
  for (let i = 0; i < 80 && !adv; i++) { adv = await E(() => __game.S.visitors.find((v) => v.state === 'wait' && v.advisor)?.advisor || null); if (!adv) await E(() => __game.advance(10)); }
  check(!!adv, `wartende Besucher werden beraten (${adv})`);

  // 6) Lärm: gestresster Hund stört die Nachbarn
  const noise = await E(() => {
    const ds = __game.S.dogs.filter((d) => d.state === 'kennel');
    ds[0].needs = { hunger: 0, exercise: 0, affection: 0 }; ds[0].busy = 999;
    __game.dogs.updateNoise();
    return { out: ds[0].noiseOut, maxIn: Math.max(...ds.slice(1).map((d) => d.noiseIn || 0)) };
  });
  check(noise.out > 0.5 && noise.maxIn > 0, `Lärm wird erzeugt und gehört (${JSON.stringify(noise)})`);
  await E(() => { __game.G.showNoise = true; });
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${OUT}/s2_03_laerm.png` });
  await E(() => { __game.G.showNoise = false; const d = __game.S.dogs.find((x) => x.busy === 999); if (d) d.busy = null; });

  // 7) Patenschaft
  const pate = await E(() => {
    __game.data.SPONSOR.chance = 1;
    const v = __game.S.visitors[0] || { name: 'Frau Test' };
    __game.S.dogs.forEach((d) => { if (d.state !== 'gone') d.arrived = 1; });
    __game.dogs.trySponsor(v);
    return __game.S.dogs.filter((d) => d.pate).length;
  });
  check(pate >= 1, 'Patenschaft übernommen');

  // 8) Fenster: Hundeakte mit Gesundheit und Fertigkeiten, Team mit Rollen
  const did = await E(() => __game.S.dogs.find((d) => d.state === 'kennel').id);
  await E((id) => { __game.G.sel = { kind: 'dog', id }; __game.openPanel('dog', id); }, did);
  await page.waitForTimeout(300);
  const akte = await E(() => document.getElementById('panel').textContent);
  check(/Gesundheit/.test(akte) && /Fertigkeiten/.test(akte) && /Leinenführigkeit/.test(akte), 'Hundeakte zeigt Gesundheit und Fertigkeiten');
  await page.screenshot({ path: `${OUT}/s2_04_akte.png` });
  await page.selectOption('#panel select[data-focus]', 'kommandos');
  check(await E((id) => __game.dogs.dogById(id).focus, did) === 'kommandos', 'Trainingsschwerpunkt lässt sich wählen');
  await E(() => __game.openPanel('team')); await page.waitForTimeout(300);
  const team = await E(() => document.querySelectorAll('#panel button[data-act="hire"]').length);
  check(team === 4, 'Team-Fenster bietet vier Rollen an');
  await page.screenshot({ path: `${OUT}/s2_05_team.png` });
  await E(() => __game.closePanel());

  // 9) Alter Spielstand (Stufe 1) wird ergänzt
  const mig = await E(() => {
    const s = JSON.parse(JSON.stringify(__game.S));
    for (const d of s.dogs) { delete d.body; delete d.health; delete d.skills; delete d.focus; }
    for (const st of s.staff) { delete st.role; delete st.energy; }
    localStorage.setItem(__game.data.SAVE_KEY, JSON.stringify(s));
    const ok = __game.load();
    return ok && __game.S.dogs.every((d) => d.body && d.health && d.skills) && __game.S.staff.every((x) => x.role && x.energy !== undefined);
  });
  check(mig, 'Spielstand aus Stufe 1 wird beim Laden ergänzt');
  await E(() => { __game.G.speed = 1; });
  await page.waitForTimeout(1500);
  await E(() => { __game.G.speed = 0; });
  await page.screenshot({ path: `${OUT}/s2_06_uebersicht.png` });

  check(errs.length === 0, `keine Fehler im Browser${errs.length ? ': ' + errs.slice(0, 5).join(' | ') : ''}`);
  await browser.close();
  console.log(fails ? `\n${fails} Prüfung(en) fehlgeschlagen` : '\nAlle Prüfungen bestanden');
  process.exit(fails ? 1 : 0);
})();
