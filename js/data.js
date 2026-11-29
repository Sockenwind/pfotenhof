// Spieldaten: Maße, Gebäude, Charakterzüge, Namen, Geschichten. Balancing-Werte stehen gesammelt hier.

export const TW = 96, TH = 48;              // Kachelgröße (Rauten-Breite/-Höhe) bei Zoom 1
export const MAP_W = 24, MAP_H = 24;        // bebaubares Gelände
export const ROAD_ROWS = 2;                 // Straße unterhalb des Geländes (nur begehbar)
export const SAVE_KEY = 'pfotenhof.dev.save';

export const TIME = {
  minPerSec: 4,            // Spielminuten pro Sekunde bei Tempo 1
  speeds: [0, 1, 2, 4],
  shiftStart: 7 * 60, shiftEnd: 19 * 60,
  visitorsFrom: 10 * 60, visitorsUntil: 17 * 60,
  nightFrom: 21 * 60, nightUntil: 6 * 60,
};

export const WALK = { grass: 2.6, path: 1.9 };   // Spielminuten pro Kachel

export const ECON = {
  startMoney: 3000, startRep: 2,
  salary: 90,            // je Pfleger und Tag
  hireCost: 300,         // Einstellungsprämie
  meal: 2,               // Futter je Mahlzeit
  maintenance: 5,        // je Gebäude und Tag
  pathCost: 10,          // je Wegkachel
  fee: { puppy: 300, adult: 250, senior: 150 },
  foundDogPay: 40,       // Fundtierpauschale der Stadt
  refund: 0.5,           // Erstattung beim Abriss
};

export const NEEDS = {
  decay: { hunger: 5, exercise: 4, affection: 3 },     // Punkte je Spielstunde
  nightFactor: 0.4,
  want: { hunger: 60, exercise: 55, affection: 55 },  // darunter kümmert sich ein Pfleger
  feed: 65, cuddle: 40, gassi: 40, yardPerHour: 55,
  yardTime: 60, cuddleTime: 20, feedTime: 8, kitchenTime: 6, noKitchenTime: 20,
};

export const BUILDINGS = {
  zwinger:      { name: 'Zwinger', w: 2, h: 2, cost: 800, sprite: 'zwinger', base: 1, cat: 'bau', desc: 'Ein Zuhause auf Zeit für einen Hund.' },
  auslauf:      { name: 'Auslauf', w: 3, h: 3, cost: 1200, sprite: 'auslauf', base: 1, cat: 'bau', capacity: 3, desc: 'Bis zu drei Hunde toben sich hier eine Stunde lang aus.' },
  futterkueche: { name: 'Futterküche', w: 2, h: 2, cost: 1500, sprite: 'futterkueche', base: 1, cat: 'bau', desc: 'Pfleger holen hier das Futter. Ohne Küche dauert jede Fütterung länger.' },
  klinik:       { name: 'Tierklinik', w: 3, h: 3, cost: 2500, sprite: 'klinik', base: 1, cat: 'bau', desc: 'Untersuchungen und Behandlungen im eigenen Haus – günstiger und schneller als der Tierarzt aus dem Ort. Braucht eine Tierärztin.' },
  trainingsplatz: { name: 'Trainingsplatz', w: 3, h: 3, cost: 1500, sprite: 'trainingsplatz', base: 1, cat: 'bau', capacity: 2, desc: 'Hier bringt der Trainer bis zu zwei Hunden gleichzeitig etwas bei.' },
  personalhaus: { name: 'Personalhaus', w: 2, h: 2, cost: 1200, sprite: 'personalhaus', base: 1, cat: 'bau', desc: 'Müde Mitarbeiter erholen sich hier viel schneller.' },
  empfang:      { name: 'Empfang', w: 3, h: 3, cost: 0, sprite: 'empfang', base: 1, cat: 'fest', desc: 'Hier kommen Besucher und neue Hunde an.' },
  baum:    { name: 'Laubbaum', w: 1, h: 1, cost: 60, sprite: 'baum', alt: 'baum2', base: 0.66, cat: 'deko', ambience: 2, desc: 'Spendet Schatten und gute Laune.' },
  tanne:   { name: 'Tanne', w: 1, h: 1, cost: 60, sprite: 'tanne', alt: 'tanne2', base: 0.95, cat: 'deko', ambience: 2, desc: 'Immer grün.' },
  busch:   { name: 'Busch', w: 1, h: 1, cost: 40, sprite: 'busch', alt: 'busch2', base: 1, cat: 'deko', ambience: 1, desc: 'Ein bisschen Grün.' },
  bank:    { name: 'Bank', w: 1, h: 1, cost: 80, sprite: 'bank', base: 1.25, cat: 'deko', ambience: 2, desc: 'Besucher ruhen sich gern aus.' },
  beet:    { name: 'Blumenbeet', w: 1, h: 1, cost: 70, sprite: 'beet', base: 1.25, cat: 'deko', ambience: 3, desc: 'Bunt und fröhlich.' },
  laterne: { name: 'Laterne', w: 1, h: 1, cost: 90, sprite: 'laterne', base: 1, cat: 'deko', ambience: 1, light: true, desc: 'Leuchtet nachts.' },
};

export const TRAITS = {
  aengstlich: { name: 'Ängstlich', desc: 'Braucht viel Zuneigung und erfahrene Menschen ohne kleine Kinder.' },
  energie:    { name: 'Energiebündel', desc: 'Braucht fast doppelt so viel Bewegung. Ideal für sportliche Menschen.', not: 'couch' },
  couch:      { name: 'Couch-Kartoffel', desc: 'Mag es gemütlich und braucht wenig Bewegung.', not: 'energie' },
  kinderlieb: { name: 'Kinderlieb', desc: 'Liebt Kinder – ein Gewinn für jede Familie.' },
  clown:      { name: 'Clown', desc: 'Gute Laune ist ansteckend: Besucher verlieben sich schneller.' },
  vorsichtig: { name: 'Vorsichtig', desc: 'War früher ängstlich und ist dank Training mutiger geworden – braucht nur noch etwas Geduld.', gen: false },
};

export const DOG_NAMES = ['Bruno', 'Luna', 'Balu', 'Nala', 'Rocky', 'Emma', 'Paul', 'Kira', 'Sammy', 'Frieda', 'Oskar', 'Lotte',
  'Max', 'Bella', 'Charly', 'Ronja', 'Benny', 'Mila', 'Toni', 'Pepper', 'Krümel', 'Wilma', 'Socke', 'Hugo', 'Lilli', 'Fiete',
  'Rudi', 'Polly', 'Bonnie', 'Jacky', 'Momo', 'Elvis', 'Lucky', 'Fanny', 'Ole', 'Frau Müller', 'Herr Bert', 'Keks', 'Zora', 'Anton'];

export const BODIES = {
  klein: { name: 'klein', size: 0.74, breeds: ['Terrier-Mix', 'Jack-Russell-Mix', 'Dackel-Mix', 'Spitz-Mix', 'Pudel-Mix', 'Chihuahua-Mix'] },
  mittel: { name: 'mittelgroß', size: 1, breeds: ['Mischling', 'Beagle-Mix', 'Podenco-Mix', 'Collie-Mix', 'Cocker-Mix', 'Bracke-Mix'] },
  gross: { name: 'groß', size: 1.22, breeds: ['Schäferhund-Mix', 'Husky-Mix', 'Labrador-Mix', 'Hirtenhund-Mix', 'Dobermann-Mix', 'Retriever-Mix'] },
};
export const DOG_POSES = ['steht', 'laeuft', 'sitzt', 'liegt', 'steht-h', 'laeuft-h', 'springt', 'schlaeft'];

// Gesundheit: Wahrscheinlichkeit, Behandlungen, Kosten je Behandlung (in der eigenen Klinik)
export const ILLNESS = {
  gesund: { p: 0.55 },
  parasiten: { p: 0.2, names: ['Flöhe', 'Würmer', 'Ohrmilben'], treat: 1, cost: 40, mood: 5 },
  krank: { p: 0.15, names: ['Zwingerhusten', 'Magen-Darm-Infekt', 'Hautpilz'], treat: 3, cost: 60, mood: 15 },
  verletzt: { p: 0.1, names: ['verletzte Pfote', 'Biss-Wunde', 'gebrochenes Bein'], treat: 2, cost: 120, mood: 20 },
};
export const VET = { exam: 30, examTime: 30, treatTime: 30, externalFactor: 2, externalExam: 60, externalHour: 9 };

export const SKILLS = {
  leine: { name: 'Leinenführigkeit' },
  kommandos: { name: 'Grundkommandos' },
  allein: { name: 'Alleinbleiben' },
  stubenrein: { name: 'Stubenreinheit' },
};
export const TRAINING = { session: 40, gain: 35, gainNoField: 18, trust: 34, exercise: 15, affection: 10 };

export const ROLES = {
  pfleger: { name: 'Pfleger', plural: 'Pfleger', hire: 300, salary: 90, desc: 'Füttern, Gassi, Auslauf, Kuscheln. Schafft drei bis vier Hunde.' },
  tierarzt: { name: 'Tierärztin', plural: 'Tierärzte', hire: 600, salary: 160, sprite: 'tieraerztin', desc: 'Untersucht neue Hunde und behandelt kranke – braucht eine Tierklinik.' },
  trainer: { name: 'Trainer', plural: 'Trainer', hire: 400, salary: 120, sprite: 'trainer', desc: 'Bringt Hunden Leinenführigkeit, Kommandos, Alleinbleiben und Stubenreinheit bei und macht ängstliche Hunde mutiger.' },
  vermittler: { name: 'Vermittlerin', plural: 'Vermittler', hire: 400, salary: 110, sprite: 'vermittlerin', desc: 'Berät Interessenten am Empfang: Sie warten doppelt so lange, und gute Beratung senkt das Risiko einer Rückgabe.' },
};
export const ENERGY = { workDrain: 9, idleDrain: 3, breakAt: 25, restHouse: 70, restBench: 25, tiredBelow: 40 };

export const NOISE = { radius: 4.5, decoDamp: 0.12, decoRadius: 2.5, hearAt: 0.35, stressPerHour: 6 };
export const SPONSOR = { chance: 0.35, minDays: 4, perDay: 4 };

// Fellfarben: Helligkeit, Sättigung, Wärme (Rot-Verschiebung) für die Umfärbung des Hunde-Sprites
export const COATS = [
  { name: 'braun', b: 1, s: 1, warm: 0 },
  { name: 'dunkelbraun', b: 0.66, s: 0.95, warm: 0 },
  { name: 'sandfarben', b: 1.3, s: 0.65, warm: 0.05 },
  { name: 'schwarz', b: 0.42, s: 0.4, warm: 0 },
  { name: 'rotbraun', b: 0.95, s: 1.25, warm: 0.16 },
  { name: 'grau', b: 1.12, s: 0.12, warm: 0 },
];

export const STORIES = [
  ['Wurde an einem Autobahnrastplatz gefunden.', 'fund'],
  ['Lief tagelang allein durch den Stadtpark.', 'fund'],
  ['Wurde mit einem Zettel am Tor des Tierheims angebunden.', 'fund'],
  ['Saß bei Regen vor dem Supermarkt und wartete vergeblich.', 'fund'],
  ['Abgegeben wegen Umzug in eine kleine Wohnung.', 'abgabe'],
  ['Die Besitzerin musste ins Pflegeheim.', 'abgabe'],
  ['Die Familie hatte keine Zeit mehr.', 'abgabe'],
  ['Als Welpe im Internet gekauft – dann überfordert abgegeben.', 'abgabe'],
  ['Lebte an der Kette auf einem Bauernhof.', 'amt'],
  ['Aus einer Wohnung mit viel zu vielen Hunden befreit.', 'amt'],
];

export const VISITOR_TYPES = {
  familie: { sprites: ['familie-a', 'familie-b'], names: ['Familie Yilmaz', 'Familie Becker', 'Familie Nguyen', 'Familie Weber', 'Familie Schmidt', 'Familie Okafor', 'Familie Petrović', 'Familie Lange'] },
  paar: { sprites: ['paar'], names: ['Lena & Jonas', 'Aylin & Max', 'Sophie & Tim', 'Nele & Kofi'] },
  student: { sprites: ['student'], names: ['Herr Novak', 'Herr Berger', 'Herr Simsek', 'Herr Jansen'] },
  sportlich: { sprites: ['besucherin-a', 'besucherin-b'], names: ['Frau Schulz', 'Frau Hoffmann', 'Frau Krüger', 'Frau Demir', 'Frau Lindner', 'Frau Sommer'] },
  senior: { sprites: ['senior-a', 'senior-b'], names: ['Herr Wagner', 'Herr Kowalski', 'Herr Lehmann', 'Herr Brandt', 'Herr Albers', 'Herr Vogel'] },
};

export const STAFF = [
  { sprite: 'pflegerin-a', name: 'Jana' }, { sprite: 'pfleger-b', name: 'Malik' },
  { sprite: 'pfleger-c', name: 'Samir' }, { sprite: 'pflegerin-d', name: 'Lea' },
];
export const STAFF_NAMES_MORE = ['Tom', 'Anke', 'Yusuf', 'Marie', 'Ben', 'Svenja', 'Kemal', 'Nora'];

export const GOALS = [
  { text: 'Baue einen Auslauf', done: (S) => S.buildings.some((b) => b.type === 'auslauf'), reward: 300 },
  { text: 'Vermittle den ersten Hund', done: (S) => S.stats.adopted >= 1, reward: 300 },
  { text: 'Stelle einen zweiten Pfleger ein', done: (S) => S.staff.length >= 2, reward: 200 },
  { text: 'Baue eine Tierklinik', done: (S) => S.buildings.some((b) => b.type === 'klinik'), reward: 500 },
  { text: 'Stelle eine Tierärztin ein', done: (S) => S.staff.some((s) => s.role === 'tierarzt'), reward: 300 },
  { text: 'Kümmere dich um 5 Hunde gleichzeitig', done: (S) => S.dogs.filter((d) => d.state !== 'gone').length >= 5, reward: 400 },
  { text: 'Erreiche 3 Pfoten Ruf', done: (S) => S.rep >= 3, reward: 500 },
  { text: 'Baue einen Trainingsplatz und stelle einen Trainer ein', done: (S) => S.buildings.some((b) => b.type === 'trainingsplatz') && S.staff.some((s) => s.role === 'trainer'), reward: 500 },
  { text: 'Vermittle 10 Hunde', done: (S) => S.stats.adopted >= 10, reward: 800 },
  { text: 'Mache einen ängstlichen Hund mutiger', done: (S) => S.stats.braver >= 1, reward: 600 },
  { text: 'Erreiche 4 Pfoten Ruf', done: (S) => S.rep >= 4, reward: 1000 },
  { text: 'Vermittle 25 Hunde', done: (S) => S.stats.adopted >= 25, reward: 1500 },
];
