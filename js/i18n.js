'use strict';
// Sprache & Einstellungen.
// Texte stehen im Code auf Deutsch und laufen durch T:
//   T('Fester Text')             – Schlüssel ist der Text selbst
//   T`Ihr trefft ${a} für ${b}.` – Schlüssel im Wörterbuch: 'Ihr trefft {0} für {1}.'
// Die englischen Texte stehen in lang-en.js: EN für Texte, EN_DATA für die Spieldaten.

const SETTINGS_KEY = STORE_KEYS.settings;
const AUTO_SPEEDS = { slow: 90, normal: 45, fast: 15 };   // ms pro Schritt beim automatischen Laufen

// uiScale: Größe der ganzen Oberfläche · mapFont: 'normal' | 'large' · colorblind: Seltenheit & Boss-Felder zusätzlich mit Zeichen
// confirm: Rückfragen bei riskanten Aktionen · tutorial: Hinweise beim ersten Mal · layout: Tastaturbeschriftung (Y/Z) · keys: eigene Belegung
// stopLoot/stopNpc/stopEvent: automatisches Erkunden hält an, wenn so etwas neu in Sicht kommt
// sound: Geräusche an/aus · volume: 0–1 · shake: kurzes Wackeln der Karte bei großem Schaden
const SETTING_FIELDS = ['lang', 'floaters', 'autoSpeed', 'uiScale', 'mapFont', 'colorblind', 'confirm', 'tutorial', 'layout', 'keys',
  'stopLoot', 'stopNpc', 'stopEvent', 'sound', 'volume', 'shake', 'gamepad', 'mapZoom'];
// gamepad: Gamepad-Steuerung an/aus · mapZoom: Kartenzoom (render.js mapZoom; 0 = Standard, sonst Vergrößerung gegenüber der ganzen Karte)

const Settings = {
  lang: 'de',
  floaters: true,
  autoSpeed: 'normal',
  stopLoot: true,
  stopNpc: true,
  stopEvent: true,
  sound: true,
  volume: 0.5,
  gamepad: true,
  shake: true,
  uiScale: 1,
  mapFont: 'normal',
  mapZoom: 0,
  colorblind: false,
  confirm: true,
  tutorial: true,
  layout: 'qwertz',
  keys: {},

  load() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(SETTINGS_KEY)); } catch { /* Standardwerte */ }
    if (s) for (const k of SETTING_FIELDS) if (k in s) this[k] = s[k];
    // Eigene Belegungen bleiben: liegt eine davon auf der Standardtaste einer später hinzugekommenen Aktion (L Questlog,
    // P Kampflog), weicht diese Aktion aus – nur im Arbeitsspeicher, gespeichert wird erst mit der nächsten Änderung
    const used = new Set(Object.values(this.keys || {}));
    for (const [a, alt] of Object.entries(KEY_FALLBACKS)) if (!this.keys[a] && used.has(KEY_DEFAULTS[a]) && !used.has(alt)) this.keys[a] = alt;
  },
  save() {
    if (DEV_STATE.on) return;   // Dev-Modus: nichts speichern – Dev.exit stellt die Einstellungen von vorher wieder her
    safeSet(SETTINGS_KEY, JSON.stringify(Object.fromEntries(SETTING_FIELDS.map(k => [k, this[k]]))));
  },
};

// ---------------------------------------------------------------- Tastenbelegung
// Frei belegbare Aktionen; Bewegung (Pfeile, WASD – diagonal als Tastenkombination –, Numpad) und Shift+Zahl für die Zusatzleiste bleiben fest.
const KEY_DEFAULTS = {
  ab1: 'Digit1', ab2: 'Digit2', ab3: 'Digit3', ab4: 'Digit4', ab5: 'Digit5', heal: 'KeyQ', mana: 'KeyE',
  wait: 'Space', explore: 'KeyX', stairs: 'Enter', target: 'Tab',
  char: 'KeyC', talents: 'KeyT', codex: 'KeyK', help: 'KeyH',
  quests: 'KeyL',   // Questlog (wie in WoW)
  log: 'KeyN',      // Log-Fenster („Nachrichten“)
  orders: 'KeyB',   // Befehl der Begleiter weiterschalten (Angreifen → Folgen → Passiv)
  burst: 'KeyR',    // „Jetzt!“: Sonderfähigkeit des Tavernen-Gefährten
  zoomIn: 'NumpadAdd', zoomOut: 'NumpadSubtract',   // Kartenzoom – dazu fest + und − der Hauptreihe (gameKey)
};
// Ausweichtasten, falls eine eigene Belegung schon auf der neuen Standardtaste einer anderen Aktion liegt
const KEY_FALLBACKS = { quests: 'KeyJ', log: 'KeyP', burst: 'KeyU' };
const FIXED_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Escape'];
const keyCode = a => Settings.keys[a] || KEY_DEFAULTS[a];
const actionForKey = code => Object.keys(KEY_DEFAULTS).find(a => keyCode(a) === code) || null;
// Tasten, die Fenster selbst nutzen (Anlegen E, Neu würfeln R, Zerstören X …): liegt eine Fenster-öffnende Aktion darauf,
// hat in Fenstern die Fenster-Aktion Vorrang (toggleKey) – geschlossen wird dann mit Esc
const WINDOW_KEYS = ['Enter', 'Space', 'Tab', 'Delete', 'Home', 'End', 'PageUp', 'PageDown', 'KeyF', 'KeyG', 'KeyI', 'KeyN', 'KeyO', 'KeyR', 'KeyV', 'KeyX', 'KeyY', 'KeyZ',
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap(n => ['Digit' + n, 'Numpad' + n])];   // Ziffern wählen in Fenstern direkt
const TOGGLE_ACTIONS = ['char', 'talents', 'codex', 'help', 'quests'];
const toggleKey = (a, code) => code === keyCode(a) && !WINDOW_KEYS.includes(code);

// Beschriftung einer Taste; auf QWERTZ liegen Y und Z vertauscht
function keyLabel(code) {
  if (!code) return '–';
  // Satzzeichen je Tastaturlayout (die Taste sitzt an derselben Stelle, trägt aber ein anderes Zeichen)
  const qwertz = Settings.layout === 'qwertz';
  const named = { Space: T('Leertaste'), Enter: 'Enter', Tab: 'Tab', Escape: 'Esc', Delete: T('Entf'), Backspace: '⌫', Comma: ',', Period: '.', NumpadAdd: 'Num +', NumpadSubtract: 'Num −', NumpadMultiply: 'Num *', NumpadDivide: 'Num /',
    ...(qwertz ? { Backquote: '^', Minus: 'ß', Equal: '´', Slash: '-', BracketLeft: 'Ü', BracketRight: '+', Semicolon: 'Ö', Quote: 'Ä', Backslash: '#', IntlBackslash: '<' }
      : { Backquote: '`', Minus: '-', Equal: '=', Slash: '/', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Backslash: '\\', IntlBackslash: '\\' }) };
  if (named[code]) return named[code];
  let s = code.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Numpad/, 'Num ').replace(/^Arrow/, '');
  if (Settings.layout === 'qwertz' && (s === 'Y' || s === 'Z')) s = s === 'Y' ? 'Z' : 'Y';
  return s;
}
// Gamepad-Modus (gamepad.js): der Knopf der Aktion – ohne eigenen Knopf leer (Angabe entfällt; über Start → Spielmenü)
const keyOf = a => (typeof Pad !== 'undefined' && Pad.on ? padKey(a) : keyLabel(keyCode(a)));

const T_MISSING = new Set();   // im englischen Modus fehlende Übersetzungen – hilft beim Pflegen von lang-en.js

// Schlüssel eines Template-Aufrufs je Aufrufstelle nur einmal zusammensetzen (das strings-Array ist dort immer dasselbe Objekt)
const T_KEYS = new WeakMap();
function T(strings, ...vals) {
  let key;
  if (typeof strings === 'string') key = strings;
  else if (!(key = T_KEYS.get(strings))) { key = strings.reduce((k, s, i) => k + (i ? `{${i - 1}}` : '') + s, ''); T_KEYS.set(strings, key); }
  let s = key;
  if (Settings.lang === 'en') {
    if (Object.prototype.hasOwnProperty.call(EN, key)) s = EN[key];
    else T_MISSING.add(key);
  }
  return vals.length ? s.replace(/\{(\d+)\}/g, (_, i) => vals[i]) : s;
}

// Effektnamen (Brennen, Gift …) werden intern deutsch gespeichert und erst bei der Anzeige übersetzt
const effName = n => (Settings.lang === 'en' && EN[n]) || n;

// ---------------------------------------------------------------- Spieldaten übersetzen
// Die deutschen Originalwerte werden beim ersten Umschalten in obj._de gesichert.

function translateFields(obj, en, fields) {
  if (!obj) return;
  obj._de ||= {};
  for (const f of fields) {
    if (!(f in obj._de)) obj._de[f] = obj[f];
    obj[f] = Settings.lang === 'en' && en && en[f] !== undefined ? en[f] : obj._de[f];
  }
}

function translateData() {
  const D = EN_DATA, en = Settings.lang === 'en';
  for (const c of CLASSES) {
    translateFields(c, D.classes[c.id], ['name', 'role', 'desc', 'special']);
    translateFields(c.res, { name: (D.classes[c.id] || {}).res }, ['name']);
  }
  for (const [id, a] of Object.entries(ABILITIES)) translateFields(a, D.abilities[id], ['name', 'short', 'desc']);
  for (const [key, m] of Object.entries(MONSTERS)) {
    const e = D.monsters[key] || {};
    translateFields(m, e, ['name']);
    translateFields(m.spell, { name: e.spell }, ['name']);
    translateFields(m.explode, { name: e.explode }, ['name']);
  }
  for (const b of BOSSES) {
    const e = D.bosses[b.key];
    translateFields(b, e, ['name', 'yell', 'deathYell']);
    translateFields(b.gaze, { name: e.gaze }, ['name']);
    translateFields(b.spell, { name: e.spell }, ['name']);
    translateFields(b.slam, { name: e.slam }, ['name']);
    (b.phases || []).forEach((ph, j) => translateFields(ph, { yell: e.phases[j] }, ['yell']));
  }
  for (const [id, m] of Object.entries(MINIBOSSES)) {
    const e = (D.minibosses || {})[id] || {};
    translateFields(m, e, ['name']);
    translateFields(m.spell, { name: e.spell }, ['name']);
    translateFields(m.slam, { name: e.slam }, ['name']);
  }
  for (const [id, a] of Object.entries(PACTS)) translateFields(a, (D.pacts || {})[id], ['name', 'good', 'bad']);
  for (const [id, t] of Object.entries(TALENTS)) translateFields(t, D.talents[id], ['name', 'desc', 'desc2']);
  for (const [id, a] of Object.entries(ELITE_AFFIXES)) translateFields(a, D.elite[id], ['name', 'desc']);
  for (const z of ZONES) translateFields(z, { name: D.zones[z.id], at: 'in ' + D.zones[z.id].replace(/^The /, 'the ') }, ['name', 'at']);
  for (const [id, it] of Object.entries(ITEMS)) translateFields(it, { name: D.items[id] }, ['name']);
  for (const [id, s] of Object.entries(SLOTS)) translateFields(s, { name: D.slots[id] }, ['name']);
  RARITIES.forEach((r, i) => translateFields(r, { name: D.rarities[i] }, ['name']));
  CHESTS.forEach((c, i) => translateFields(c, { name: D.chests[i] }, ['name']));
  for (const [id, c] of Object.entries(CONSUMABLES)) translateFields(c, D.consumables[id], ['name', 'short', 'desc', 'fx']);
  for (const [id, e] of Object.entries(EVENTS)) translateFields(e, D.events[id], ['name', 'desc', 'hint']);
  for (const [id, R] of Object.entries(ROOM_TYPES)) translateFields(R, (D.rooms || {})[id], ['name', 'desc']);
  for (const [id, P] of Object.entries(PET_TYPES)) {
    translateFields(P, D.pets[id], ['name', 'desc']);
    translateFields(P.ability, (D.pets[id] || {}).ability, ['name', 'desc']);
  }
  for (const [id, b] of Object.entries(BLESSINGS)) translateFields(b, D.blessings[id], ['name', 'desc']);
  for (const [id, a] of Object.entries(ATTRS)) translateFields(a, D.attrs[id], ['name', 'short', 'desc']);
  for (const r of RACES) translateFields(r, D.races[r.id], ['name', 'desc']);
  for (const u of UPGRADES) translateFields(u, D.upgrades[u.id], ['name', 'desc']);
  for (const a of ACHIEVEMENTS) translateFields(a, D.achievements[a.id], ['name', 'desc', 'title']);
  for (const [id, e] of Object.entries(ENCHANTS)) translateFields(e, D.enchants[id], ['name', 'desc']);
  for (const [id, g] of Object.entries(GEMS)) translateFields(g, D.gems && D.gems[id], ['name']);
  for (const [id, c] of Object.entries(COMPANIONS)) translateFields(c, D.companions[id], ['name', 'role', 'desc', 'spell', 'gear']);
  for (const [id, c] of Object.entries(RECIPES)) translateFields(c, D.recipes[id], ['name', 'desc']);
  for (const [id, a] of Object.entries(AFFIXES)) translateFields(a, { suffix: D.affixes[id].suffix }, ['suffix']);
  // Spezialisierungen, legendäre Gegenstände, Sets, Ebenen-Modifikatoren, Schwierigkeitsgrade, Aufträge, Fallen
  const sub = k => D[k] || {};
  for (const [id, s] of Object.entries(SPECS)) translateFields(s, sub('specs')[id], ['name', 'desc']);
  for (const [id, l] of Object.entries(LEGENDARIES)) translateFields(l, sub('legendaries')[id], ['name', 'desc', 'flavor']);
  for (const [id, s] of Object.entries(SETS)) translateFields(s, sub('sets')[id], ['name', 'suffix', 'fx']);
  for (const [id, m] of Object.entries(FLOOR_MODS)) translateFields(m, sub('mods')[id], ['name', 'desc']);
  for (const [id, d] of Object.entries(DIFFICULTIES)) translateFields(d, sub('difficulties')[id], ['name', 'desc']);
  for (const [id, a] of Object.entries(MPLUS_AFFIXES)) translateFields(a, sub('mplusAffixes')[id], ['name', 'desc']);
  for (const [id, q] of Object.entries(FLOOR_QUESTS)) translateFields(q, { name: sub('quests')[id] }, ['name']);
  for (const [id, t] of Object.entries(TRAPS)) translateFields(t, { name: sub('traps')[id] }, ['name']);
  for (const id of Object.keys(AFFIXES)) {
    AFFIX_INFO._de ||= {};
    AFFIX_INFO._de[id] ||= AFFIX_INFO[id];
    AFFIX_INFO[id] = en ? D.affixes[id].info : AFFIX_INFO._de[id];
  }
}

// Gegenstandsname aus seinen Bestandteilen (Nomen, graues Adjektiv, epischer Zusatz) in der aktuellen Sprache
function nounName(noun) { return Settings.lang === 'en' ? (EN_DATA.nouns[noun] || noun) : noun; }

function nameItem(item) {
  const en = Settings.lang === 'en', noun = nounName(item.type);
  if (item.rarity === R_POOR) {
    if (en) return `${EN_DATA.greyAdj[item.adj]} ${noun}`;
    return `${GREY_ADJ[item.adj]}${ADJ_END[item.genus]} ${noun}`;
  }
  // Legendär: fester Name des Gegenstands · Set-Teil: Name des Sets
  if (item.legend) return LEGENDARIES[item.legend].name;
  if (item.heirloom) return T`${noun} der Ahnen`;
  if (item.set) return `${noun} ${SETS[item.set].suffix}`;
  if (item.rarity === R_EPIC) return `${noun} ${(en ? EN_DATA.epicSuffix : EPIC_SUFFIX)[item.epic]}`;
  if (item.rarity >= R_UNCOMMON && item.affixes.length) return `${noun} ${AFFIXES[item.affixes[0].id].suffix}`;
  return noun;
}

// Alle Gegenstände und Kreaturen eines laufenden Runs auf die neue Sprache umbenennen
function renameRun() {
  const r = RUN;
  if (!r) return;
  const items = [...r.player.bag, ...Object.values(r.player.equip).filter(Boolean),
    ...r.items.filter(i => i.type === 'gear').map(i => i.item),
    ...r.entities.filter(e => e.stock).flatMap(e => e.stock.filter(s => s.item).map(s => s.item))];
  for (const it of items) if (it.adj !== undefined) it.name = nameItem(it);
  for (const e of r.entities) renameEntity(e);
  if (r.pet) renameEntity(r.pet);
  r.zone = zoneFor(r.depth, r.seedStr);
  if (r.stairsSealed) { const b = r.entities.find(e => e.boss); if (b) r.bossName = b.name; }
}

function renameEntity(e) {
  if (e.kind === 'monster' && e.risen) e.name = T('Wiedergänger');
  else if (e.wardName) e.name = T(e.wardName);   // Schutzwächter (Bosse)
  else if (e.kind === 'monster') e.name = e.rare || e.data.name;
  else if (NPC_TYPES[e.role]) e.name = e.baseName || T(NPC_TYPES[e.role].name);   // Eigennamen bleiben
  else if (e.role === 'prisoner') e.name = T('Gefangener Söldner');
  else if (e.kind === 'ally' && e.comp) e.name = `${e.baseName} (${COMPANIONS[e.comp].name})`;
  else if (e.kind === 'ally') e.name = e.baseName;   // befreiter Söldner: nur der Name (die Rolle steht im Begleiterfenster)
  else if (e.kind === 'pet') e.name = T((PET_TYPES[e.petType] || PET_TYPES.wolf).name);
}

// Feste Texte der Seite (index.html), die nicht von JavaScript erzeugt werden
function applyStaticTexts() {
  document.documentElement.lang = Settings.lang;
  const set = (id, text) => { const el = $(id); if (el) el.textContent = text; };
  if (!DEV_STATE.on) set('txt-class-title', T('Neues Abenteuer'));
  const tip = (id, text) => { const el = $(id); if (el) el.dataset.tip = text; };
  tip('minimap-frame', `<div class="tt-title">${T('Minikarte')}</div><div class="tt-desc">${T('Großes Feld in Klassenfarbe: Ihr · Weiß: Treppe (rot: versiegelt) · Rot: Gegner · Orange: Elite oder Boss · Grün: Verbündete · Farbig: Truhen, Ereignisse und Personen')}</div><div class="tt-click">${T('Klick: dorthin laufen')}</div>`);
  // Name, Seed & Co. der Abenteuer-Auswahl entstehen beim Zeichnen (renderClassSelect in ui-menu.js)
}

function applyLanguage() {
  translateData();
  renameRun();
  applyStaticTexts();
}

Settings.load();
