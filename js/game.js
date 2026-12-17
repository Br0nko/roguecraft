'use strict';
// Spiellogik: Run-Zustand, Runden, Kampf, KI, Sichtfeld.

const MAP_W = 64, MAP_H = 30, FOV_R = 8;
let RUN = null;

const idx = (x, y) => y * MAP_W + x;
const inBounds = (x, y) => x >= 0 && y >= 0 && x < MAP_W && y < MAP_H;
const tileAt = (x, y) => inBounds(x, y) ? RUN.map.tiles[idx(x, y)] : TILE.WALL;
const isWall = (x, y) => tileAt(x, y) === TILE.WALL;
const entityAt = (x, y) => RUN.entities.find(e => e.hp > 0 && e.x === x && e.y === y) || null;
const isFree = (x, y) => !isWall(x, y) && !entityAt(x, y);
const isVisible = (x, y) => inBounds(x, y) && RUN.visible[idx(x, y)] === 1;
const enemies = () => RUN.entities.filter(e => e.faction === 'enemy' && e.hp > 0);
// Verstohlene Gegner sieht man nur aus nächster Nähe oder kurz nachdem sie angegriffen haben
const canSee = e => isVisible(e.x, e.y) && (!(e.data && e.data.stealthy) || cheb(e, RUN.player) <= 2 || e.revealed > 0);
const visibleEnemies = () => enemies().filter(canSee);
const enemiesNear = (c, r) => enemies().filter(e => cheb(c, e) <= r);
const allies = () => RUN.entities.filter(e => e.faction === 'hero' && e.kind !== 'player' && e.hp > 0);
const roll = r => RUN.rng.int(r[0], r[1]);
const xpNeeded = lvl => 20 * lvl + 5 * lvl * lvl;
// Sichtlinie: dieselbe Bresenham-Linie wie lineCells, ohne Start- und Endfeld – aber ohne Hilfsobjekte (wird sehr oft gefragt)
function hasLos(a, b) {
  let x0 = a.x, y0 = a.y;
  const x1 = b.x, y1 = b.y, dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy, first = true;
  for (;;) {
    if (x0 === x1 && y0 === y1) return true;
    if (!first && isWall(x0, y0)) return false;
    first = false;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}
const tal = id => RUN.player.talents[id] || 0;
const hasElite = (e, id) => !!(e.elite && e.elite.includes(id));
// Boss, Mini-Boss oder rarer (seltener) Gegner: keine Elite-Verwandlung, kein Einfrieren, kein Wiedergänger, immun gegen Betäubung und Furcht
const isBossLike = e => !!(e && (e.boss || e.miniboss || e.rare));
// Gemeinsame Schwellen: Hinrichten (Zusatzschaden gegen geschwächte Ziele) und kritische Gesundheit (Notfall-Retter)
const EXECUTE_HP = 0.35, CRITICAL_HP = 0.25;
const ENEMY_LOW_HP = 0.3;   // Gegner: Flucht, Raserei, M+-Affix Wütend
const OOC_REGEN = 10;       // außerhalb des Kampfes: max. Gesundheit / OOC_REGEN pro Runde (vor regenMult) – nach CALM_TURNS ruhigen Runden
const OOC_SLOW = 30, CALM_TURNS = 3;   // davor (gerade erst aus dem Kampf): langsamer
const OOC_CAP = 0.6;   // Held: schnelle Erholung nur bis 60 % der max. Gesundheit, darüber langsam (OOC_SLOW)
const FEAR_BREAK = 0.15;    // direkter Schaden ab diesem Anteil der max. Gesundheit beendet Furcht (wie im MMO)
// Anteil der Gegnergruppen auf Boss-Ebenen
const BOSS_FLOOR_PACKS = 0.6;
// Schilde: Obergrenze beim Addieren (Anteil max. Gesundheit) · Gottesschild gilt als unverwundbar
const SHIELD_CAP = 0.5, SHIELD_INVULN = 99999;
// Gift und Blutungen (Zwerg: halbe Dauer · Blutgier: blutende Gegner)
const POISON_IDS = ['poison', 'blades', 'deadlypoison'], BLEED_IDS = ['bleed', 'rake', 'rend', 'deepwound'];

// Wert einer Fähigkeit inkl. Talent-Modifikatoren (cd, range)
function abilityStat(id, key) {
  let v = ABILITIES[id][key] || 0;
  for (const [tid, rank] of Object.entries(RUN.player.talents)) {
    const m = TALENTS[tid].mods;
    if (m && m.ability === id && m[key]) v += m[key] * (TALENTS[tid].hero ? Math.min(rank, 1) : rank);   // Heldentalente: Rang II hat eigene Wirkung
  }
  const sm = key === 'cd' && playerSpec(RUN.player) && playerSpec(RUN.player).cdMods;   // Spezialisierung (Täuschung: Verschwinden)
  if (sm && sm[id] && v > 0) v += sm[id];
  // Allgemeine Verkürzungen – Zeitraffer (Heldenweg), Ungeduld (Pakt), Sanduhr (legendär) – nie unter 1 Runde.
  // Nur Talente der Fähigkeit selbst (mods, z. B. Eiskälte) dürfen eine Abklingzeit ganz aufheben.
  if (key === 'cd' && v > 0) {
    if (tal('p_time')) v = Math.round(v * (tal('p_time') >= 2 ? 0.55 : 0.7));
    if (tal('p_arcane')) v += 1;   // Arkaner Fluss (Heldenweg)
    if (pactOn('frenzy')) v -= 1;
    if (sch('aoe', 6) && isAoeAbility(id)) v -= 1;   // Fläche 6 (Talent-Schule)
    if (tal('g_aftershock') && isAoeAbility(id)) v -= 1;   // Nachbeben (Talent)
    if (legendItem('hourglass')) v -= 1;
    v = Math.max(1, v);
  }
  return Math.max(0, v);
}

function log(text, cls = '') {
  text = String(text).replace(/ ?\[\]/g, '');   // Gamepad-Modus: Aktion ohne Knopf → leere Tastenangabe weglassen
  RUN.log.push({ text, cls });
  if (RUN.log.length > 150) RUN.log.shift();
  (RUN.turnLog ||= []).push({ text, cls });   // für den Kampf-Rückblick (recordTurn)
}

// Kampf-Rückblick: je Runde Gesundheit und Meldungen – die letzten RECENT_TURNS für den Abschlussbildschirm („Letzte Runden“)
const RECENT_TURNS = 20;
function recordTurn() {
  const r = RUN, p = r.player, s = r.stats, rec = (s.recent ||= []);
  const ev = (r.turnLog || []).filter(l => l.cls !== 'info' && l.cls !== 'zone').slice(-10);
  r.turnLog = [];
  const last = rec[rec.length - 1];
  if (last && last.turn === r.turn) { last.hp = Math.max(0, p.hp); last.ev.push(...ev); last.ev = last.ev.slice(-10); return; }
  rec.push({ turn: r.turn, depth: r.depth, hp0: last ? last.hp : p.hp, hp: Math.max(0, p.hp), max: p.maxHp, ev });
  if (rec.length > RECENT_TURNS) rec.shift();
}

// Chronik des Runs für den Todesbildschirm (Ebenen, Bosse, besondere Funde …) · kind: Symbol in der Chronik (CHRONICLE_ICONS)
function chronicle(text, color = '', kind = '') {
  const s = RUN.stats;
  (s.timeline ||= []).push({ turn: RUN.turn, depth: RUN.depth, text, color, kind });
  if (s.timeline.length > 40) s.timeline.splice(1, 1);
}

// Schwebende Texte über Kreaturen (Schaden, Heilung, Hinweise) – in den Einstellungen abschaltbar
// RUN.headless (Bot-Messung): ohne Anzeige – Schwebetexte und Blitze würden nie gezeichnet und sammelten sich nur an
function floater(e, text, color, big = false) {
  if (!Settings.floaters || RUN.headless) return;
  const now = performance.now();
  const stacked = RUN.floaters.filter(f => f.x === e.x && f.y === e.y && now - f.born < 350).length;
  RUN.floaters.push({ x: e.x, y: e.y, text, color, big, born: now, off: stacked * 13 });
}

function flashLine(a, b, color) {
  if (RUN.headless) return;
  RUN.flashes.push({ cells: lineCells(a.x, a.y, b.x, b.y).slice(1), color, born: performance.now() });
}

function flashCells(cells, color) {
  if (RUN.headless) return;
  RUN.flashes.push({ cells, color, born: performance.now(), all: true });
}

// ---------------------------------------------------------------- Run-Aufbau

// opts: { difficulty, daily, dailyMod } – siehe modes.js · pet: Begleittier des Jägers (PET_TYPES)
function newRun(classId, name, seedStr, raceId = 'human', opts = {}) {
  const cls = CLASSES.find(c => c.id === classId);
  seedStr = (seedStr || '').trim().toUpperCase() || Math.random().toString(36).slice(2, 8).toUpperCase();
  const p = {
    id: 0, kind: 'player', faction: 'hero', name, cls, glyph: '@', color: cls.color,
    x: 0, y: 0, level: 1, xp: 0, hp: cls.hp, maxHp: cls.hp, atk: [...cls.atk], armor: cls.armor, crit: cls.crit,
    speed: 100, res: cls.res.start, resMax: cls.res.max, combo: 0, effects: [], cds: {}, lastDir: [1, 0],
    potions: { heal: 2, mana: cls.res.kind === 'mana' ? 1 : 0 }, gold: 0, regenAcc: 0,
    resRegen: cls.res.regen || 0, dodge: cls.dodge || 0, talents: {}, talentPoints: 0, talentChoices: null, heroPicks: {}, heroOffer: null, keyPicks: {}, keyOffer: null, keyLost: [], assaCrit: true, feralBar: true, slotMig: true, slotEnchant: {}, slotGem: {},
    spell: 0, ap: 0, haste: 0, vers: 0, victory: 0,
    equip: Object.fromEntries(SLOT_ORDER.map(s => [s, null])), bag: [], bagSize: BAG_SIZE, bagUpgrades: 0,
    consumables: {}, race: raceId, goldMult: 1, xpMult: 1, potionMult: 1, potionRank: { heal: 0, mana: 0 }, luck: 0, fovBonus: 0,
    attrs: { ...cls.attrs }, gearAttrs: {}, attrBonus: null, hpRegen: 0, regenMult: 1, blessings: [],
    petType: cls.petType || (cls.pet ? (PET_TYPES[opts.pet] && PET_TYPES[opts.pet].hunter ? opts.pet : 'wolf') : null),
    hotbar: Array(HOTBAR_SIZE).fill(null),
  };
  RUN = {
    seedStr, rng: makeRng(hashSeed(seedStr)), depth: 0, player: p, pet: null, ally: null, entities: [p], items: [],
    log: [], turn: 0, target: null, floaters: [], flashes: [], over: false, deathShown: false,
    nextId: 1, dirty: true, batch: false, stairsSealed: false, bossName: '', pendingSwap: [], trial: null,
    stats: { kills: 0, gold: 0, dmgDone: 0, dmgTaken: 0, bosses: 0, elites: 0, potionsFloor: 0, noPotionBoss: false,
      epicChests: 0, epicItems: 0, shrines: 0, rescues: 0, trials: 0, keyTalents: 0, crafted: 0, enchanted: 0, gems: 0, potionRank: 0,
      timeline: [], dmgBy: {} },
  };
  initMode(opts);
  Meta.applyStart(p, opts);
  p.bagSize = Math.min(BAG_MAX, p.bagSize);   // Taschen: höchstens BAG_MAX Plätze (Vermächtnis + Händler)
  // Startwaffe: eine einfache graue Waffe der Klasse, damit der Vergleich mit Funden von Anfang an funktioniert.
  // Wird immer ausgewürfelt (gleicher Seed, gleicher Dungeon) – eine Erbstück-Waffe aus dem Vermächtnis hat aber Vorrang.
  // Mit einem Schildhand-Erbstück ist sie einhändig (gleich viele Zufallszahlen – der Dungeon zum Seed bleibt gleich)
  const weapon = genItem(1, 0, { slot: 'weapon', rarity: 0, oneHand: !!p.equip.offhand && !p.cls.ranged });
  if (!p.equip.weapon) {
    p.equip.weapon = weapon;
    applyItem(p, weapon, 1);
    Codex.findItem(weapon);
  }
  refreshAttrs(p);
  for (const id of Object.keys(p.consumables)) if (p.consumables[id]) { if (!CONSUMABLES[id].passive) hotbarAutoAssign(p, { kind: 'cons', id }); Codex.findStack(id); }
  for (const id of Object.keys(p.potions)) if (p.potions[id]) Codex.findStack(id);
  if (cls.pet) RUN.pet = makePet(p, 0, 0);
  // Früher Start (Vermächtnis): still aufsteigen, dann eine Sammelzeile
  if (p.headstart) {
    RUN.headstarting = true;
    for (let i = 0; i < p.headstart; i++) gainXp(xpNeeded(p.level) - p.xp);
    RUN.headstarting = false;
    log(T`Früher Start: Ihr beginnt auf Stufe ${p.level}.`, 'epic');
  }
  // Erklärt gleich die Einführung (erstes Abenteuer mit Hinweisen), genügt im Log die Ebenenzeile
  if (!Settings.tutorial || Tutorial.shown.has('intro')) log(T`Willkommen, ${name}. Findet die Treppe (>) und steigt immer tiefer hinab.`, 'epic');
  if (!Settings.tutorial) log(T`Handbuch: Taste ${keyOf('help')}.`, 'info');   // mit Hinweisen erklärt das die Einführung
  descend();
}

// Begleittiere: Der Jäger wählt beim Start eines der Tiere (hunter), der Hexenmeister beschwört seinen Leerwandler.
// hp/atk: Faktor auf die Grundwerte · armor: Rüstung · speed: Tempo · taunt: zieht Gegner in der Nähe auf sich
const PET_TYPES = {
  wolf:       { hunter: true, name: 'Wolf', glyph: 'w', color: '#abd473', hp: 1.25, atk: 1.1, armor: 1, speed: 120, desc: 'Ausgewogen: flink und bissig.',   // Balance 2026-12-05: hp 1 → 1.25, Tempo 110 → 120, atk 1 → 1.1 (BG0/DT1: −13 Punkte gegenüber Falke/Bär; zum Großteil Bot: Tier hing im Gang hinter dem Jäger)
    ability: { name: 'Reißen', cd: 6, desc: 'Alle 6 Runden: ein Biss, der das Ziel 3 Runden bluten lässt.' } },
  bear:       { hunter: true, name: 'Bär', glyph: 'u', color: '#c08a50', hp: 1.5, atk: 0.75, armor: 3, speed: 100, taunt: true, desc: 'Zäh und gepanzert, beißt schwächer. Gegner im Umkreis von 2 Feldern greifen bevorzugt ihn an.',
    ability: { name: 'Knurren', cd: 8, desc: 'Alle 8 Runden: zieht Gegner im Umkreis von 2 Feldern auf sich und erleidet 3 Runden lang 30% weniger Schaden.' } },
  hawk:       { hunter: true, name: 'Falke', glyph: 'h', color: '#e0d080', hp: 0.7, atk: 1.3, armor: 0, speed: 140, desc: 'Sehr schnell und gefährlich, verträgt aber wenig.',
    ability: { name: 'Sturzflug', cd: 6, desc: 'Alle 6 Runden: stürzt auf ein Ziel bis 4 Felder entfernt – 150% Schaden.' } },
  voidwalker: { name: 'Leerwandler', glyph: 'l', color: '#8788ee', hp: 1.35, atk: 0.6,   // Balance: 1,6 → 1,35 (Hexenmeister über alle Messungen klar vorn)
    armor: 3, speed: 100, taunt: true, desc: 'Zäh. Gegner im Umkreis von 2 Feldern greifen bevorzugt ihn an.',
    ability: { name: 'Leerenschild', cd: 10, desc: 'Alle 10 Runden: Sinkt Ihr unter 50% Gesundheit, erhaltet Ihr einen Schild über 15% Eurer max. Gesundheit.' } },
};
// Treue: Begleittiere steigen im Abenteuer bis Stufe 10 auf (halbe Erfahrung jedes Sieges) – je Stufe +5% Gesundheit und Schaden.
// Die Stufe gehört zum Helden (p.petLvl, p.petXp) und bleibt, auch wenn das Tier fällt.
const PET_MAX_LVL = 10, PET_LVL_BONUS = 0.05;
const petXpNeeded = lvl => 30 + lvl * 40;
function petXp(xp) {
  const p = RUN.player;
  if (!p.petType && !p.cls.petType) return;
  p.petLvl ||= 1;
  if (p.petLvl >= PET_MAX_LVL) return;
  p.petXp = (p.petXp || 0) + xp * 0.5;
  while (p.petLvl < PET_MAX_LVL && p.petXp >= petXpNeeded(p.petLvl)) {
    p.petXp -= petXpNeeded(p.petLvl);
    p.petLvl++;
    refreshPet();
    const pet = RUN.pet && RUN.pet.hp > 0 ? RUN.pet : null;
    log(T`${pet ? pet.name : T(petType(p).name)} erreicht Treue ${p.petLvl}!`, 'epic');
    if (pet) floater(pet, T`Treue ${p.petLvl}`, pet.color, true);
  }
}

// Fähigkeit des Begleittiers (automatisch) – true: der Zug ist damit verbraucht. Die Abklingzeit zählt in Runden und gehört
// dem Helden (p.petAbReady: ab dieser Runde wieder bereit) – auch ein neu gerufenes Tier wartet sie ab.
function petAbility(m, t) {
  const r = RUN, p = r.player, P = PET_TYPES[m.petType], A = P && P.ability;
  if (!A || r.turn < (p.petAbReady || 0)) return false;
  const used = () => { p.petAbReady = r.turn + A.cd; floater(m, A.name, m.color); return true; };
  if (m.petType === 'voidwalker') {
    const amount = Math.round(p.maxHp * 0.15), cur = getEffect(p, 'shield');
    if (p.hp >= p.maxHp * 0.5 || cheb(m, p) > 6 || (cur && cur.amount >= amount)) return false;   // stärkere Schilde bleiben
    addEffect(p, { id: 'shield', type: 'shield', name: A.name, amount, turns: 6 });
    log(T`${m.name} umhüllt Euch mit einem ${A.name}.`, 'heal');
    return used();
  }
  if (m.petType === 'bear') {
    const near = enemies().filter(e => cheb(e, m) <= 2);
    if (!near.length) return false;
    for (const e of near) { e.aware = true; e.taunted = m.id; }
    addEffect(m, { id: 'roar', type: 'buff', name: A.name, turns: 3 });
    log(T`${m.name} brüllt – die Gegner wenden sich ihm zu!`, 'hit');
    return used();
  }
  if (!t || t.hp <= 0) return false;
  if (m.petType === 'hawk') {
    const d = cheb(m, t);
    if (d < 2 || d > 4 || !hasLos(m, t)) return false;
    const spot = DIRS8.map(([dx, dy]) => ({ x: t.x + dx, y: t.y + dy })).filter(c => isFree(c.x, c.y) && !isLava(c.x, c.y)).sort((a, b) => cheb(a, m) - cheb(b, m))[0];
    if (!spot) return false;
    flashLine(m, spot, m.color);
    m.x = spot.x; m.y = spot.y;
    dealDamage(m, t, roll(m.atk) * 1.5, { ability: A.name, color: m.color });
    return used();
  }
  // Wolf: Reißen
  if (cheb(m, t) > 1) return false;
  const d = dealDamage(m, t, roll(m.atk), { ability: A.name, color: m.color });
  if (d > 0 && t.hp > 0) addEffect(t, { id: 'rend', type: 'dot', name: 'Blutung', dmg: Math.max(2, Math.round(2 + p.level / 3)), turns: 3, color: '#ff4040' });
  return used();
}
const HUNTER_PETS = Object.keys(PET_TYPES).filter(k => PET_TYPES[k].hunter);
const petType = owner => PET_TYPES[owner.petType] || PET_TYPES[owner.cls.petType] || PET_TYPES.wolf;

// Vermächtnis für Begleittier und Leerwandler: Gestählter Körper (+5 je Rang) und ein Viertel der Gesundheit aus Ausdauer der Erbstücke
// (Kampfgeist und Abwehrhaltung wirken in dealDamage)
const PET_HEIR_SHARE = 0.25;
// Macht des Besitzers: Tiere erhalten einen Anteil seines Waffenschadens, Begleiter von Zauberern einen Anteil seiner Zaubermacht
// (sonst wachsen sie nur mit Stufe und Tiefe – mit vollem Vermächtnis machten sie auf M+10 nur ~3% des Schadens)
const PET_ATK_SHARE = 0.25, PET_SPELL_SHARE = 0.5;
// Tiere des Jägers (Wolf, Bär, Falke): Gesundheit und Schaden – 1.0.2: 1 → 0.9 (R5: seit sich das Tier im Gang vorbeidrängt,
// lag der Jäger auf Heroisch/Mythisch 13–16 Punkte über dem Mittel)
const HUNTER_PET_MULT = 0.9;
const petOwnerPower = owner => Math.round(GEAR[owner.cls.id] && GEAR[owner.cls.id].caster ? (owner.spell || 0) * PET_SPELL_SHARE
  : ((owner.atk[0] + owner.atk[1]) / 2) * PET_ATK_SHARE);
function petLegacyHp(owner) {
  let heir = 0;
  for (const sl of SLOT_ORDER) {
    const it = owner.equip && owner.equip[sl];
    if (!it || !it.heirloom) continue;
    const s = itemStats(it, sl);
    heir += (s.sta || 0) * ATTR_RULES.hp + (s.hp || 0);
  }
  return Math.round((owner.legacyVigor || 0) + heir * PET_HEIR_SHARE);
}

function petStats(owner) {
  const P = petType(owner), lvl = owner.level, b = owner.talents.beast || 0, wb = 2 * (owner.talents.wildbites || 0);
  // Tierherrschaft (Jäger) und Dämonische Verbindung (Hexenmeister): +60% bzw. +50% · ab Ebene 10 wachsen Begleiter wie die Gegner
  // Fell der Wildnis (Set): +30%
  const m = ((SPECS[owner.spec] && SPECS[owner.spec].petMult) || 1) * (owner.talents.demonbond ? 1.5 : 1) * (1 + 0.15 * (owner.talents.wl_felsyn || 0)) * ((owner.fullSets || owner.activeSets || []).includes('wild') ? 1.3 : 1)
    * (1 + PET_LVL_BONUS * ((owner.petLvl || 1) - 1)) * (P.hunter ? HUNTER_PET_MULT : 1), L = lateScale();   // Treue (+5% je Stufe)
  const own = Math.round(petOwnerPower(owner) * P.atk);   // Macht des Besitzers (Bär weniger, Falke mehr)
  return { maxHp: Math.round((16 + lvl * 6 + b * 6) * P.hp * m * L) + petLegacyHp(owner),
    atk: [Math.max(1, Math.round((2 + (lvl >> 1) + b) * P.atk * m * L)) + wb + own, Math.max(2, Math.round((4 + lvl + b) * P.atk * m * L)) + wb + own],
    armor: P.armor + Math.floor(lvl / 3) + (P === PET_TYPES.voidwalker ? 5 * (owner.talents.voidarmor || 0) : 0) };
}

function makePet(owner, x, y) {
  const s = petStats(owner), P = petType(owner);
  return {
    id: RUN.nextId++, kind: 'pet', faction: 'hero', petType: owner.petType || owner.cls.petType || 'wolf', name: T(P.name), glyph: P.glyph, color: P.color,
    x, y, hp: s.maxHp, maxHp: s.maxHp, atk: s.atk, armor: s.armor, speed: P.speed, crit: 0.05,
    energy: 0, effects: [], data: {}, regenAcc: 0,
  };
}

// Werte des Begleiters nach Stufe/Talent anpassen; gewonnene maximale Gesundheit wird gleich mitgeheilt
function refreshPet() {
  const pet = RUN.pet;
  if (!pet || pet.hp <= 0) return;
  const s = petStats(RUN.player);
  pet.hp = Math.max(1, pet.hp + s.maxHp - pet.maxHp);   // sinkendes Maximum tötet das Tier nie still
  pet.maxHp = s.maxHp;
  pet.atk = s.atk;
  pet.armor = s.armor;
}

// Befreiter Söldner: kämpft wie ein Begleiter, Werte richten sich nach der Ebene.
// escort: kann in einer Taverne gegen eine Belohnung abgeliefert werden
function makeMercenary(x, y) {
  const d = RUN.depth, L = lateScale(), hp = Math.round((24 + d * 9) * L), baseName = RUN.rng.pick(HERO_NAMES);
  return {
    id: RUN.nextId++, kind: 'ally', escort: true, faction: 'hero', baseName, name: baseName, glyph: '@', color: '#7fc8ff',
    x, y, hp, maxHp: hp, atk: [Math.round((2 + d) * L), Math.round((4 + d * 1.6) * L)], armor: 1 + (d >> 1), speed: 100, crit: 0.06,
    energy: 0, effects: [], data: {}, regenAcc: 0,
  };
}

// Gegner wachsen pro Ebene: Gesundheit schneller als Schaden; scale gilt für Schaden, Zauber und EP
const MONSTER_HP_GROWTH = 0.22, MONSTER_ATK_GROWTH = 0.15;

// Ab Ebene 5 legen die Gegner zusätzlich exponentiell zu – irgendwann endet jeder Run. Früher und flacher als zuvor
// (ab 10 mit 9%): bis Ebene 18 fast derselbe Zuwachs, aber gleichmäßig verteilt statt als Sprung in den letzten Zonen
const LATE_DEPTH = 4, LATE_GROWTH = 1.055;
// Ab XP_LATE_CAP (Unendlich-Modus) wachsen sie noch einmal schneller
const XP_LATE_CAP = 25, ENDLESS_GROWTH = 1.03;
// Nach dem Endboss (Unendlich-Modus) gleicht POST_GROWTH den flacheren späten Zuwachs aus – Ebene 30 bleibt so schwer wie zuvor
const POST_DEPTH = 18, POST_GROWTH = 1.04;
const lateAt = depth => LATE_GROWTH ** Math.max(0, depth - LATE_DEPTH) * POST_GROWTH ** Math.max(0, depth - POST_DEPTH) * ENDLESS_GROWTH ** Math.max(0, depth - XP_LATE_CAP);
// Derselbe späte Zuwachs für Begleiter (Tier, Leerwandler, Söldner, Gefährten) – sonst fallen sie ab Ebene 10 ab
const lateScale = () => lateAt(RUN.depth);
// Erfahrung folgt dem späten Zuwachs nur bis Ebene XP_LATE_CAP (sonst explodiert die Stufe im Unendlich-Modus)
const xpLateDamp = () => lateAt(Math.min(RUN.depth, XP_LATE_CAP)) / lateAt(RUN.depth);
// Bosse: zusätzlich mehr Gesundheit und Schaden als ihre Grundwerte [Gesundheit, Schaden] – der Endboss ist ohnehin schon gefährlich
const BOSS_MULT = [1.4, 1.2], FINAL_BOSS_MULT = [1.15, 1.1];

// Schadensfaktor eines Gegners gegenüber seinen Grunddaten – wie sein Nahkampf (Ebene, Schwierigkeit, M+-Affixe, Elite, rar, Raserei);
// für Zauber, Explosionen und Brand
const atkScale = m => (m.data && m.data.atk && m.data.atk[1] ? m.atk[1] / m.data.atk[1] : m.scale || 1);

function makeMonster(data, x, y) {
  const d = RUN.depth - 1, late = lateAt(RUN.depth);
  // Mythisch+-Affixe Tyrannisch (Bosse) und Verstärkt (alle anderen)
  const bm = data.final ? FINAL_BOSS_MULT : BOSS_MULT;
  const ty = data.boss ? (affixIs('tyrannical') ? [1.4 * bm[0], 1.2 * bm[1]] : bm)
    : (affixIs('fortified') ? [1.2, 1.1] : [1, 1]);
  const s = (1 + d * MONSTER_ATK_GROWTH) * late, a = s * enemyAtkMult() * ty[1];   // Schwierigkeit & Modifikator (modes.js)
  const hp = Math.round(data.hp * (1 + d * MONSTER_HP_GROWTH) * late * enemyHpMult() * ty[0]);
  return {
    id: RUN.nextId++, kind: 'monster', faction: 'enemy', data, name: data.name, glyph: data.glyph, color: data.color,
    x, y, hp, maxHp: hp, scale: s,
    atk: [Math.max(1, Math.round(data.atk[0] * a)), Math.max(1, Math.round(data.atk[1] * a))],
    armor: (data.armor || 0) + Math.floor(d / 3), speed: data.speed || 100, crit: 0.05,
    energy: RUN.rng.int(0, 99), effects: [], aware: false, spellCd: RUN.rng.int(0, 2), boss: !!data.boss,
  };
}

// Mini-Boss der aktuellen Zone (ab Ebene 2, nicht auf Boss-Ebenen) – in einem Raum außerhalb des Startraums
function makeMiniboss(data, x, y) {
  const m = makeMonster(data, x, y);
  m.miniboss = true;
  m.xpMult = 1.5;
  return m;
}
// Mini-Boss an einer Stelle (Waffenständer): einer der Zone, sonst einer, der zur Tiefe passt – sofort aufmerksam
function spawnMinibossNear(c, why = '') {
  const r = RUN, all = Object.values(MINIBOSSES);
  const pool = all.filter(m => endlessMix() || m.zone === r.zone.id), fit = all.filter(m => r.depth >= (m.minD || 1) && r.depth <= (m.maxD || 99));
  const data = r.rng.pick(pool.length ? pool : fit.length ? fit : all), pos = freeNear(c, 4);
  if (!data || !pos) return null;
  const m = makeMiniboss(data, pos.x, pos.y);
  m.aware = true;
  r.entities.push(m);
  flashCells([pos], '#ff8040');
  log(why || T`${m.name} stürzt sich auf Euch!`, 'yell');
  floater(m, '!', '#ff8040', true);
  return m;
}
// Boss einer Boss-Ebene: bis Ebene 18 der Boss der Zone; im Unendlich-Modus einer aller Zonen (ohne den Endboss),
// aus dem Seed je Ebene – nie zweimal derselbe hintereinander
function bossFor(depth) {
  if (!(RUN.mode.endless && depth > ZONE_LAST)) return BOSSES[(depth / 3 - 1) % BOSSES.length];
  const prev = depth - 3 > ZONE_LAST ? bossFor(depth - 3) : null;
  return makeRng(hashSeed(`${RUN.seedStr}:boss:${depth}`)).pick(BOSSES.filter(b => !b.final && b !== prev));
}
function spawnMiniboss(rooms, force = false) {
  const r = RUN;
  if (!force && (r.depth < 2 || !r.rng.chance(MINIBOSS_CHANCE))) return null;
  const pool = Object.values(MINIBOSSES).filter(m => endlessMix() || m.zone === r.zone.id);   // Unendlich: aus allen Zonen
  const room = rooms.length ? r.rng.pick(rooms) : null, pos = room && freeInRoom(room);
  if (!pool.length || !pos) return null;
  const m = makeMiniboss(r.rng.pick(pool), pos.x, pos.y);
  r.entities.push(m);
  r.floor.miniboss = m.name;
  return m;
}

// Elite: 1–2 zufällige Eigenschaften, mehr Gesundheit, dreifache EP und oft eine Truhe (ELITE_CHEST), sonst ein Goldhaufen
// forced: feste Eigenschaften (Dev-Panel) statt zufälliger – sonst unverändert
function makeElite(m, forced = null) {
  if (forced) m.elite = forced.slice();
  else {
    const n = RUN.depth >= 7 && RUN.rng.chance(0.5) ? 2 : 1, pool = Object.keys(ELITE_AFFIXES);
    m.elite = [];
    while (m.elite.length < n) {
      const id = RUN.rng.pick(pool);
      if (!m.elite.includes(id)) m.elite.push(id);
    }
  }
  m.maxHp = m.hp = Math.round(m.maxHp * 2.2 * (pactOn('fortune') ? 1.2 : 1));   // Glücksritter (Pakt) – 1.0.2: 30% → 20% (R4: schwächster Pakt, −6)
  m.xpMult = 3;
  for (const id of m.elite) if (ELITE_AFFIXES[id].apply) ELITE_AFFIXES[id].apply(m);
  // Name ohne Zusatz – „Elite“ steht als Etikett daneben (Zielfenster, Sichtliste, Tooltip)
  return m;
}

// Neutrale Begegnungen: blockieren ein Feld, handeln nicht, werden von niemandem angegriffen.
// merchant: Händler · artisan: Handwerker (Schmiedekunst, Verzauberkunst, Juwelierskunst, Alchemie – je Handwerk wird jeder
// weitere Auftrag teurer) · tavern: Taverne (Mahlzeit & Bett einmal, ein Gefährte) · fisher: Angler
const NPC_TYPES = {
  merchant:  { name: 'Goblin-Händler', glyph: 'H', color: '#ffd100' },
  artisan:   { name: 'Handwerker', fname: 'Handwerkerin', glyph: 'A', color: '#ff9040' },   // nicht W – das ist der Frostwolf
  tavern:    { name: 'Gastwirt', fname: 'Gastwirtin', glyph: 'T', color: '#e0a060' },
  fisher:    { name: 'Angler', fname: 'Anglerin', glyph: 'F', color: '#5ab4e8' },
};
// Eigennamen der Personen (wie im MMO: „Name <Rang>“) – Namen werden nicht übersetzt
const NPC_NAMES = {
  merchant:  ['Fizzgrin', 'Kramsel', 'Zinkzahn', 'Gribbix', 'Nockelzank', 'Plunderwitz', 'Klimperbold'],
  artisan:   ['Brom Eisenfaust', 'Hilda Funkenschlag', 'Torvak Hammerherz', 'Gerda Ambossgrund', 'Durn Schlackenbart', 'Ulfgar Glutschmied',
              'Ilvaris Sternfeder', 'Maelis Runenhauch', 'Sorin Glimmwort', 'Yseth Lichtweber', 'Phiola Tröpfel', 'Kasimir Kolbenrot',
              'Elsbeth Sudkraut', 'Thadeus Mischwurz', 'Ophira Glanzstein', 'Belgor Facettschliff', 'Sira Funkelgrund', 'Korin Prismenhand'],
  tavern:    ['Mutter Brenhild', 'Ole Krugstein', 'Fenna Fasshahn', 'Dorm Bierbauch', 'Wilma Herdglut', 'Jost Kesselwart'],
  fisher:    ['Haldor Netzflick', 'Grete Schilfrute', 'Pim Angelhaken', 'Ole Wellenlauf', 'Marta Köderglück', 'Finn Brackwasser'],
};
// Namen von Frauen – sie tragen die weibliche Berufsbezeichnung (fname)
const NPC_FEMALE = new Set(['Hilda Funkenschlag', 'Gerda Ambossgrund', 'Maelis Runenhauch', 'Yseth Lichtweber', 'Nerya Sphärensang', 'Mutter Brenhild', 'Fenna Fasshahn',
  'Wilma Herdglut', 'Phiola Tröpfel', 'Elsbeth Sudkraut', 'Rina Destillwind', 'Ophira Glanzstein', 'Sira Funkelgrund', 'Jadeth Edelauge', 'Grete Schilfrute', 'Marta Köderglück']);
// Rang (Beruf) und Anzeige „Name <Rang>“ wie im MMO (wird überall mit esc ausgegeben)
const npcRank = e => { const t = NPC_TYPES[e.role]; return t ? T(t.fname && NPC_FEMALE.has(e.baseName) ? t.fname : t.name) : ''; };
const npcLabel = e => (NPC_TYPES[e.role] && e.baseName ? `${e.baseName} <${npcRank(e)}>` : e.name);
// Fischer: Truhen im Teich (Seltenheit 0–3), ohne Zurücklegen – je mehr gefangen, desto eher beißt die Prunktruhe an
const FISHER_POOL = [10, 3, 2, 1];

// Händler und Handwerker: fest nach jedem Boss und beim Ruhestein (items.js), nicht im Zufallspool
const CAMP_ROLES = ['merchant', 'artisan'];
// Handwerke des Handwerkers: jedes mit eigenem Auftragszähler (Preise wie früher je Person – npcMarkup in services.js)
const ARTISAN_TRADES = ['smith', 'enchanter', 'alchemist', 'jeweler'];
const makeTrades = name => Object.fromEntries(ARTISAN_TRADES.map(t => [t, { role: t, name, uses: 0, crafts: 0 }]));
// Ruhestein: ruft beide an den Ausgangspunkt – nur, wer dort nicht schon steht (kein Doppel bei mehrfachem Gebrauch)
function summonCamp(c) {
  let n = 0;
  for (const role of CAMP_ROLES) {
    if (RUN.entities.some(e => e.kind === 'npc' && e.role === role && cheb(e, c) <= 8)) continue;
    const pos = freeNear(c, 4, true);
    if (pos) { RUN.entities.push(makeNpc(role, pos.x, pos.y)); n++; }
  }
  return n;
}

const ELITE_CHEST = 0.4;

function makeNpc(role, x, y) {
  const t = NPC_TYPES[role], baseName = RUN.rng.pick(NPC_NAMES[role]);
  const npc = {
    id: RUN.nextId++, kind: 'npc', role, faction: 'neutral', name: baseName, baseName, glyph: t.glyph, color: t.color,
    x, y, hp: 1, maxHp: 1, effects: [], energy: 0, data: {},
  };
  if (role === 'merchant') npc.stock = genStock();
  if (role === 'artisan') npc.trades = makeTrades(baseName);
  if (role === 'tavern') { npc.fed = false; npc.recruited = false; }
  if (role === 'fisher') { npc.pool = FISHER_POOL.flatMap((n, tier) => Array(n).fill(tier)); npc.uses = 0; }
  return npc;
}


function freeAdjacent(c) {
  const start = RUN.rng.int(0, 7);
  for (let i = 0; i < 8; i++) {
    const [dx, dy] = DIRS8[(start + i) % 8];
    if (isFree(c.x + dx, c.y + dy) && !isLava(c.x + dx, c.y + dy)) return { x: c.x + dx, y: c.y + dy };
  }
  return null;
}

// Personen bleiben stehen und lassen sich nicht umgehen: Ihr Feld darf keinen Durchgang versperren. Prüfung im Umkreis –
// die begehbaren Nachbarfelder (ohne Wand, Lava und andere feste Gestalten) müssen untereinander verbunden bleiben,
// sonst trennt das Feld einen Weg ab (enger Gang, Tür, Lücke zwischen zwei Personen).
function keepsPassage(x, y) {
  const open = DIRS8.map(([dx, dy]) => ({ x: x + dx, y: y + dy }))
    .filter(c => inBounds(c.x, c.y) && !isWall(c.x, c.y) && !isLava(c.x, c.y) && !RUN.entities.some(e => (e.kind === 'npc' || e.kind === 'totem') && e.x === c.x && e.y === c.y));
  if (!open.length) return false;
  const seen = new Set([0]), q = [0];
  for (let h = 0; h < q.length; h++) open.forEach((c, i) => { if (!seen.has(i) && cheb(c, open[q[h]]) === 1) { seen.add(i); q.push(i); } });
  return seen.size === open.length;
}

// Freies Feld in der Nähe (wachsender Radius) – für Hinterhalte und Wellen; person: nur Felder, die keinen Durchgang versperren
function freeNear(c, maxR = 4, person = false) {
  for (let r = 1; r <= maxR; r++) {
    const cells = [];
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++)
      if (Math.max(Math.abs(dx), Math.abs(dy)) === r && isFree(c.x + dx, c.y + dy) && !isLava(c.x + dx, c.y + dy) && hasLos(c, { x: c.x + dx, y: c.y + dy })
        && (!person || (tileAt(c.x + dx, c.y + dy) !== TILE.STAIRS && keepsPassage(c.x + dx, c.y + dy))))
        cells.push({ x: c.x + dx, y: c.y + dy });
    if (cells.length) return RUN.rng.pick(cells);
  }
  return null;
}

function freeInRoom(room, person = false) {
  for (let i = 0; i < 30; i++) {
    const x = RUN.rng.int(room.x, room.x + room.w - 1), y = RUN.rng.int(room.y, room.y + room.h - 1);
    if (isFree(x, y) && !isLava(x, y) && tileAt(x, y) !== TILE.STAIRS && !RUN.items.some(it => it.x === x && it.y === y) && (!person || keepsPassage(x, y))) return { x, y };
  }
  return null;
}

// Zeitvorgabe je Ebene (wie der Schlüsselstein-Timer): Räume und Gegner bestimmen sie, ab Ebene 2.
// Wer die Treppe rechtzeitig nimmt, findet auf der nächsten Ebene eine Truhe des Herausforderers (ohne Gold, ein besserer Gegenstand)
const PAR_ROOM = 10, PAR_FOE = 5, PAR_BASE = 10, CHALLENGE_TIER = 1;
const floorPar = () => (RUN.floor && RUN.floor.par) || 0;
const parLeft = () => (floorPar() ? floorPar() - (RUN.turn - RUN.floor.turn0) : null);
function challengeCheck() {
  const left = parLeft();
  RUN.challengeWon = left !== null && left >= 0;
  if (RUN.challengeWon) RUN.stats.challenges = (RUN.stats.challenges || 0) + 1;
}
function setFloorPar(rooms) {
  const r = RUN, foes = r.entities.filter(e => e.faction === 'enemy').length;
  r.floor.par = r.depth >= 2 ? PAR_BASE + PAR_ROOM * rooms.length + PAR_FOE * foes : 0;
}
function placeChallengeChest(start) {
  if (!RUN.challengeWon) return;
  RUN.challengeWon = false;
  const pos = freeFloorNear(roomCenter(start));
  placeChest(pos, CHALLENGE_TIER);
  const it = RUN.items[RUN.items.length - 1];
  it.challenge = true;
  log(T('Ihr wart schnell genug: Eine Truhe des Herausforderers wartet am Eingang.'), 'loot');
}

function descend() {
  const r = RUN, p = r.player;
  r.depth++;
  r.zone = zoneFor(r.depth);   // ab Ebene 19 zufällig je Dreierblock (zones.js)
  // Eigener Zufall je Ebene (Seed + Ebene): gleicher Seed = gleiche Ebenen, egal wie unterschiedlich gekämpft wurde.
  // Kampf, Beute aus Truhen usw. nutzen weiter den Haupt-Zufall (main).
  const main = r.rng, floorRng = makeRng(hashSeed(`${r.seedStr}:floor:${r.depth}`));
  r.rng = floorRng;
  try { r.map = generateDungeon(MAP_W, MAP_H, r.rng, r.zone.id); } finally { r.rng = main; }
  r.explored = new Uint8Array(MAP_W * MAP_H);
  r.visible = new Uint8Array(MAP_W * MAP_H);
  r.items = []; r.entities = [p]; r.target = null; r.stairsSealed = false; r.pendingSwap = []; r.trial = null;
  r.stats.potionsFloor = 0;
  p.hpDebt = 0; p.resDebt = 0;   // neue Ebene: Zuwachs an max. Gesundheit bzw. Ressource füllt wieder mit auf (shiftPool)

  const rooms = r.map.rooms, start = rooms[0];
  // Treppe: auf Boss-Ebenen im letzten Raum (Boss-Raum), sonst in einem der drei hinteren Räume – die Route ist nicht immer gleich
  const end = r.depth % 3 === 0 || rooms.length < 5 ? rooms[rooms.length - 1] : floorRng.pick(rooms.slice(-3));
  Object.assign(p, roomCenter(start));
  r.map.stairs = roomCenter(end);
  r.map.tiles[idx(r.map.stairs.x, r.map.stairs.y)] = TILE.STAIRS;

  // Begleittiere (Leerwandler, Jägertier) kehren auf jeder neuen Ebene zurück
  if (p.cls.pet && r.depth > 1 && (!r.pet || r.pet.hp <= 0)) {
    r.pet = makePet(p, p.x, p.y);
    log(p.cls.petType === 'voidwalker' ? T`${r.pet.name} kehrt aus der Leere zurück.` : T`${r.pet.name} findet zu Euch zurück.`, 'heal');
  }
  for (const a of [r.pet, r.ally]) {
    if (!a || a.hp <= 0) continue;
    // Kein Platz direkt daneben: das nächste freie Feld in der Nähe – Begleiter gehen beim Abstieg nie verloren
    const pos = freeAdjacent(p) || freeNear(p, 6) || { x: p.x, y: p.y };
    Object.assign(a, pos); a.effects = []; r.entities.push(a);
    if (a.comp) scaleCompanion(a);   // Gefährten aus der Taverne wachsen mit der Ebene
  }
  refreshPet();   // Begleittiere wachsen ab Ebene 10 mit der Tiefe (lateScale)
  r.rng = floorRng;
  try {
    startFloor();   // Modifikator der Ebene (modes.js) – vor dem Bevölkern, er beeinflusst die Gegner
    populate(start, end);
    setupQuest(rooms);
    placeSecrets(rooms.filter(x => x !== start));   // Fallen, Geheimräume, Schlüssel (dungeon features)
    setupZone(rooms, start, end);   // Zonen-Regel: Erzadern, Lava, Eis, Risse (zones.js)
  } finally { r.rng = main; }
  setFloorPar(rooms);
  placeChallengeChest(start);
  // Effekte, die Ebenen halten: eine Ebene weniger, bei 0 vorbei – vor dem ersten Sichtfeld (Nebelpilz, Mondlicht)
  for (const ef of p.effects.filter(x => x.floors)) if (--ef.floors <= 0) { removeEffect(p, ef.id); log(T`${effName(ef.name)} schwindet.`, 'info'); }
  computeFov(); updateAwareness(); validateTarget();

  const mod = floorMod();
  refillClassSupply(p);   // Manaedelstein bzw. Gesundheitsstein
  // Pfadfinder (Talent): Treppe markiert, im zweiten Rang auch alle Truhen
  if (tal('pathfinder')) {
    r.explored[idx(r.map.stairs.x, r.map.stairs.y)] = 1;
    if (tal('pathfinder') >= 2) for (const it of r.items) if (it.type === 'chest') r.explored[idx(it.x, it.y)] = 1;
  }
  chronicle(T`Ebene ${r.depth} betreten (${r.zone.name})`, '', 'floor');
  // Eine Sammelzeile: Zone, Ebene, Modifikator, Boss bzw. Mini-Boss (die Wirkung des Modifikators steht im Tooltip der Kopfleiste)
  log([T`${r.zone.name} – Ebene ${r.depth}`, mod ? T`Modifikator: ${mod.name}` : '', r.stairsSealed ? T('Ein mächtiger Gegner wartet') : '',
    r.floor.miniboss ? T`Mini-Boss: ${r.floor.miniboss}` : ''].filter(Boolean).join(' · '), 'zone');
  if (r.pactPending) { r.pactPending = false; offerPacts(); }   // nach einem Boss: Paktwahl (pacts.js)
  UI.banner(r.zone.name, T`Ebene ${r.depth}` + (zoneRule() ? ` · ${T(zoneRule().rule)}` : '') + (mod ? ` · ${mod.name}` : ''));
  Sound.play('descend');
  r.dirty = true;
}

const FLEE_TURNS = 8;   // so lange fliehen Kobolde und Gnolle, bevor sie zurückkehren
const eliteChance = () => (0.06 + RUN.depth * 0.01) * (modIs('fortified') ? 3 : 1);

function spawnPack(room, pool, minN = 0) {
  if (!pool || !pool.length) return;   // leerer Pool: keine Gegner (Testkammer – besondere Räume ohne Wächter)
  const r = RUN, m = r.rng.weighted(pool, x => x.w);
  const n = Math.max(minN, r.rng.int(m.pack[0], m.pack[1]));
  for (let j = 0; j < n; j++) {
    const pos = freeInRoom(room);
    if (!pos) continue;
    const mon = makeMonster(m, pos.x, pos.y);
    if (r.rng.chance(eliteChance()) && !m.explode) makeElite(mon);
    r.entities.push(mon);
  }
}

function populate(start, end) {
  const r = RUN, rooms = r.map.rooms.filter(x => x !== start);
  const pool = monsterPool();   // im Unendlich-Modus aus allen Zonen
  // Boss-Ebenen: rund 60% der Gruppen – der Boss ist die Herausforderung
  const packs = Math.round((3 + Math.floor(r.depth * 0.7) + r.rng.int(0, 2)) * (modIs('swarm') ? 1.5 : 1) * (r.depth % 3 === 0 ? BOSS_FLOOR_PACKS : 1));
  for (let i = 0; i < packs; i++) spawnPack(r.rng.pick(rooms), pool);
  // Höchstens ein besonderer Einzelgegner je Ebene: Mini-Boss (nicht auf Boss-Ebenen) oder rarer Gegner
  const mb = r.depth % 3 !== 0 ? spawnMiniboss(rooms) : null;
  if (!mb) spawnRare(rooms, pool);

  if (r.depth % 3 === 0) {
    const boss = bossFor(r.depth);
    const pos = freeAdjacent(r.map.stairs) || freeInRoom(end);
    if (pos) {
      r.entities.push(makeMonster(boss, pos.x, pos.y));
      r.stairsSealed = true;
      r.bossName = boss.name;
    }
    // Blick-Boss: der Boss-Raum wird rechteckig ausgehoben (Höhlen hätten sonst keinen Platz für Säulen)
    if (boss.gaze) { for (let y = end.y; y < end.y + end.h; y++) for (let x = end.x; x < end.x + end.w; x++) if (tileAt(x, y) === TILE.WALL) r.map.tiles[idx(x, y)] = TILE.FLOOR; placePillars(end, 4); }
  }

  // Begegnungen (nie auf Boss-Ebenen): nach jedem Boss warten Händler und Handwerker im Startraum,
  // sonst steht oft eine andere Begegnung (Gastwirt oder Angler) irgendwo auf der Ebene.
  const spawnNpc = (role, room) => { const pos = freeInRoom(room, true); if (pos) r.entities.push(makeNpc(role, pos.x, pos.y)); };
  if (r.depth > 1 && r.depth % 3 === 1) {
    for (const role of CAMP_ROLES) spawnNpc(role, start);
  } else if (r.depth > 1 && r.depth % 3 !== 0 && r.rng.chance(0.75)) {
    const w = { tavern: 1.2, fisher: 0.8 };
    spawnNpc(r.rng.weighted(Object.keys(w), k => w[k]), r.rng.pick(rooms));
  }

  // Beute gibt es nur in Truhen; wertvolle Truhen werden von einer zusätzlichen Gruppe bewacht
  for (let i = r.rng.int(2, 3); i > 0; i--) {
    const room = r.rng.pick(rooms), pos = freeInRoom(room);
    if (!pos) continue;
    const tier = rollChestTier();
    placeChest(pos, tier);
    if (CHESTS[tier].guarded) spawnPack(room, pool, 2);
  }

  // Besondere Räume (rooms.js) kommen obendrauf; Orte und Begegnungen liegen nicht in ihnen
  placeSpecialRooms(rooms.filter(x => x !== end), pool);
  const plain = rooms.filter(x => x !== end && !x.kind);
  // Personen gehören nicht in Sonderräume (Gruft mit Elite, gefluteter Raum …) – ggf. in einen gewöhnlichen Raum umziehen
  for (const n of r.entities.filter(e => e.kind === 'npc' && roomKindAt(e.x, e.y))) {
    const pos = plain.length && freeInRoom(r.rng.pick(plain), true);
    if (pos) Object.assign(n, pos);
  }
  placeEvents(plain.length ? plain : rooms.filter(x => x !== end));
}

// Säulen als Deckung (Blick-Bosse): nur auf freien Feldern, deren 8 Nachbarn Boden sind – so trennen sie nie einen Weg ab;
// nicht auf der Mittelachse und nicht neben der Treppe
function placePillars(room, n) {
  const r = RUN, c = roomCenter(room), spots = [];
  for (let y = room.y + 1; y < room.y + room.h - 1; y++) for (let x = room.x + 1; x < room.x + room.w - 1; x++) {
    if (x === c.x || y === c.y || cheb({ x, y }, r.map.stairs) <= 1 || !isFree(x, y)) continue;
    if (DIRS8.every(([dx, dy]) => tileAt(x + dx, y + dy) === TILE.FLOOR)) spots.push({ x, y });
  }
  for (let i = 0; i < n && spots.length; i++) {
    const s = spots.splice(r.rng.int(0, spots.length - 1), 1)[0];
    if (DIRS8.some(([dx, dy]) => isWall(s.x + dx, s.y + dy))) { i--; continue; }   // nicht direkt neben eine andere Säule
    if (!isFree(s.x, s.y)) { i--; continue; }
    r.map.tiles[idx(s.x, s.y)] = TILE.WALL;
  }
}

function dropItem(type, at, amount) {
  RUN.items.push({ type, amount, x: at.x, y: at.y });
}

// ---------------------------------------------------------------- Sicht & Aggro

const sightRange = () => Math.max(3, FOV_R + tal('pathfinder') + RUN.player.fovBonus
  + (legendItem('oracle') ? 2 : 0) + (enchantItem('farsight') ? 1 : 0) - (pactOn('shadow') ? 1 : 0) + moonSum(RUN.player, 'sight') - (modIs('dark') ? 2 : 0)
  - (zoneIs('shadow') ? ZONE_SIGHT : 0));   // Zwielicht (Schattenreich)

function computeFov() {
  const r = RUN, p = r.player, R = sightRange();
  r.visible.fill(0);
  const mark = (x, y) => { const i = idx(x, y); r.visible[i] = 1; r.explored[i] = 1; };
  // Strahl wie lineCells(p → Ziel) ohne das Startfeld – direkt gelaufen statt als Zellen-Array
  const cast = (tx, ty) => {
    let x = p.x, y = p.y;
    const ddx = Math.abs(tx - x), ddy = -Math.abs(ty - y), sx = x < tx ? 1 : -1, sy = y < ty ? 1 : -1;
    let err = ddx + ddy;
    while (!(x === tx && y === ty)) {
      const e2 = 2 * err;
      if (e2 >= ddy) { err += ddy; x += sx; }
      if (e2 <= ddx) { err += ddx; y += sy; }
      if (!inBounds(x, y)) break;
      const dx = x - p.x, dy = y - p.y;
      if (dx * dx + dy * dy > R * R + R) break;
      mark(x, y);
      if (isWall(x, y)) break;
    }
  };
  mark(p.x, p.y);
  for (let i = -R; i <= R; i++) {
    cast(p.x + i, p.y - R); cast(p.x + i, p.y + R);
    cast(p.x - R, p.y + i); cast(p.x + R, p.y + i);
  }
}

// Gegner bemerkt Euch – und zieht seine Gruppe mit (wie ein "Pull").
function alertMonster(e) {
  if (e.aware || e.faction !== 'enemy') return;
  e.aware = true;
  floater(e, '!', '#ffd100', true);
  if (e.data.yell) log(T`${e.name} schreit: „${e.data.yell}“`, 'yell');
  if (e.boss) { Sound.play('boss'); UI.banner(e.name, e.data.yell ? `„${e.data.yell}“` : T('Boss')); }   // wie ein Raidboss: Name und Ruf
  for (const o of enemies())
    if (!o.aware && cheb(o, e) <= 3 && hasLos(o, e)) { o.aware = true; floater(o, '!', '#ffd100'); }
}

function updateAwareness() {
  const r = RUN, p = r.player, stealth = hasEffect(p, 'stealth');
  for (const e of enemies()) {
    if (e.aware || !isVisible(e.x, e.y)) continue;
    const d = cheb(e, p);
    // Zwielicht (Schattenreich): Gegner bemerken Euch erst aus kürzerer Entfernung
    if (stealth ? (d <= 1 && r.rng.chance(0.3)) : d <= (e.data.sight || 7) - (zoneIs('shadow') ? ZONE_ENEMY_SIGHT : 0)) alertMonster(e);
  }
}

function inCombat() {
  const p = RUN.player;
  return enemies().some(e => e.aware && cheb(e, p) <= 12);
}

// Behält das Ziel, solange es sichtbar ist – außer es hat Euch nicht bemerkt, während Euch ein anderer Gegner angreift.
function validateTarget() {
  const r = RUN, t = r.target;
  const vis = visibleEnemies().sort((a, b) => (b.aware - a.aware) || cheb(a, r.player) - cheb(b, r.player));
  const valid = t && t.hp > 0 && r.entities.includes(t) && canSee(t);
  if (valid && (t.aware || !vis.some(e => e.aware))) return;
  r.target = vis[0] || null;
}

function cycleTarget(dir) {
  const vis = visibleEnemies().sort((a, b) => cheb(a, RUN.player) - cheb(b, RUN.player));
  if (!vis.length) return UI.error(T('Keine Ziele in Sicht.'));
  const i = vis.indexOf(RUN.target);
  RUN.target = vis[((i < 0 ? 0 : i + dir) + vis.length) % vis.length];
  UI.refresh();
}

// ---------------------------------------------------------------- Effekte

const getEffect = (e, id) => e.effects.find(x => x.id === id);
const hasEffect = (e, id) => !!getEffect(e, id);
const removeEffect = (e, id) => { e.effects = e.effects.filter(x => x.id !== id); };

// Häufige Effekte an einer Stelle: fx('burn', { dmg, turns }) – id, Art, Name (bleibt so im Spielstand) und Farbe kommen aus FX
const FX = {
  burn: { id: 'burn', type: 'dot', name: 'Brennen', color: '#ff7a2a' },
  poison: { id: 'poison', type: 'dot', name: 'Gift', color: '#6f6' },
  slow: { id: 'slow', type: 'slow', name: 'Verlangsamt' },
  stun: { id: 'stun', type: 'stun', name: 'Betäubt' },
  freeze: { id: 'stun', type: 'stun', name: 'Eingefroren' },   // Betäubung, die (mit breakOnDamage) bei Schaden endet – root: nur festgehalten
  fear: { id: 'fear', type: 'fear', name: 'Furcht' },
  stealth: { id: 'stealth', type: 'stealth', name: 'Verstohlenheit' },
  shieldwall: { id: 'shieldwall', type: 'buff', name: 'Schildwall' },
  clearcast: { id: 'clearcast', type: 'buff', name: 'Freizaubern' },
};
const fx = (kind, o) => ({ ...FX[kind], ...o });

function addEffect(e, eff) {
  // Bosse, Mini-Bosse und rare Gegner lassen sich weder betäuben noch in die Flucht schlagen (sonst blieben angekündigte Felder liegen)
  if (isBossLike(e) && (eff.type === 'stun' || eff.type === 'fear')) { floater(e, T('Immun'), '#cccccc'); return; }
  // Treter der Flinkheit (legendär, Held oder Gefährte): keine Verlangsamung
  if (eff.type === 'slow' && legendOn(e, 'swifttread')) { floater(e, T('Immun'), '#cccccc'); return; }
  // Bosse, Mini-Bosse und rare Gegner: auch keine Verlangsamung (sonst handelten sie dauerhaft nur halb so oft)
  if (eff.type === 'slow' && isBossLike(e)) { floater(e, T('Immun'), '#cccccc'); return; }
  // Unterbrechen: Betäubung oder Furcht beendet einen laufenden Gegnerzauber
  if (e.casting && (eff.type === 'stun' || eff.type === 'fear') && !isBossLike(e)) { e.casting = null; floater(e, T('Unterbrochen'), '#ffffff'); }
  // Kontrolle 3 (Talent-Schule): Betäubung, Furcht und Verlangsamung auf Gegnern halten 1 Runde länger (Kontrolle 12: 2 Runden)
  if (e.faction === 'enemy' && eff.turns && (eff.type === 'stun' || eff.type === 'fear' || eff.type === 'slow') && sch('control', 3)) eff = { ...eff, turns: eff.turns + t3('control', 1) };
  // Schon verlangsamt: weitere Treffer der Gegner (Frostwölfe, Frostig) verlängern es nicht
  if (eff.type === 'slow' && e.kind === 'player' && RUN && RUN.enemyPhase && getEffect(e, eff.id)) return;
  // Unbeugsamkeit (Verzauberung): Betäubung, Furcht und Verlangsamung auf Euch 1 Runde kürzer (mindestens 1)
  if (e.kind === 'player' && eff.turns > 1 && (eff.type === 'stun' || eff.type === 'fear' || eff.type === 'slow') && enchantItem('unbent')) eff = { ...eff, turns: eff.turns - 1 };
  // Zwerg (Steingestalt): Gift und Blutungen halten nur halb so lange
  if (e.stoneform && eff.type === 'dot' && eff.turns && (POISON_IDS.includes(eff.id) || BLEED_IDS.includes(eff.id))) eff = { ...eff, turns: Math.ceil(eff.turns / 2) };
  // Wildwuchs (Wiederherstellung): Heilungen über Zeit auf Euch und Eure Begleiter halten 2 Runden länger
  if (eff.type === 'hot' && e.faction === 'hero' && RUN.player.spec === 'resto' && eff.turns) eff = { ...eff, turns: eff.turns + 2 };
  // Im eigenen Zug auf Euch gewirkt: zählt in diesem Zug noch nicht herunter – sonst schützte z. B. Schildwall „4 Runden“
  // nur durch 3 Gegnerphasen (Effekte der Gegner entstehen in deren Phase und laufen wie bisher)
  if (e.kind === 'player' && RUN && !RUN.enemyPhase && eff.turns) eff = { ...eff, fresh: true };
  const ex = getEffect(e, eff.id);
  if (!ex) { e.effects.push({ ...eff }); return; }
  // Schon vorhanden – Regeln beim Erneuern:
  // · Schild: die Werte addieren sich (höchstens 50% der max. Gesundheit, ein größerer bleibt erhalten), die längere Dauer gilt.
  //   Gottesschild (Unverwundbarkeit) und set (Echo des Lichts rechnet den Wert selbst) ersetzen bzw. bleiben bestehen.
  if (eff.type === 'shield') {
    if (eff.set || eff.amount >= SHIELD_INVULN || ex.amount >= SHIELD_INVULN) { if (eff.set || eff.amount >= (ex.amount || 0)) Object.assign(ex, eff); return; }
    const cap = Math.max(ex.amount || 0, Math.round((e.maxHp || 0) * SHIELD_CAP));
    Object.assign(ex, { name: eff.name, amount: Math.min(cap, (ex.amount || 0) + (eff.amount || 0)), turns: Math.max(ex.turns || 0, eff.turns || 0) });
    return;
  }
  // · Betäubung aus einer anderen Quelle (Eis, Wurzeln, Nierenhieb …): die länger haltende bleibt – bei Gleichstand die, die bei Schaden nicht endet
  //   Eine echte Betäubung ersetzt ein Festhalten (Frostnova, Wurzeln) immer, ein Festhalten nie eine laufende Betäubung
  if (eff.type === 'stun' && ex.name !== eff.name) {
    const swap = !eff.root && ex.root ? true : eff.root && !ex.root ? false
      : (eff.turns || 0) > (ex.turns || 0) || (eff.turns === ex.turns && ex.breakOnDamage && !eff.breakOnDamage);
    if (swap) e.effects[e.effects.indexOf(ex)] = { ...eff };
    return;
  }
  // · sonst gilt die längere Dauer (z. B. Flinkpilz 30 Runden gegen Eile-Elixier 10) und bei Schaden über Zeit der höhere Schaden
  const turns = ex.turns && eff.turns && !ex.floors && !eff.floors ? Math.max(ex.turns, eff.turns) : eff.turns;
  const dmg = eff.type === 'dot' ? Math.max(ex.dmg || 0, eff.dmg || 0) : eff.dmg;
  Object.assign(ex, eff, { turns }, dmg !== undefined ? { dmg } : {});
}


function tickEffects(e) {
  for (const ef of e.effects.slice()) {
    if (ef.fresh) { delete ef.fresh; continue; }   // gerade erst im eigenen Zug gewirkt (siehe addEffect): wirkt und zählt ab der nächsten Runde
    if (ef.type === 'dot') {
      // Schaden über Zeit an Gegnern stammt von der Heldenseite: dieselben Schadensboni wie direkte Treffer (dealDamage, heroDot)
      const mult = e.faction === 'enemy' && RUN.player ? 1 + 0.1 * tal('g_echo') : 1;   // Nachhall (Talent)
      const dmg = dealDamage(null, e, ef.dmg * mult, { dot: true, heroDot: e.faction === 'enemy', ability: effName(ef.name), color: ef.color });
      if (ef.id === 'corruption' && e.faction === 'enemy' && tal('wl_trance') && RUN.rng.chance(0.15)) grantClearcast(RUN.player);   // Schattentrance
      if (ef.vamp && !RUN.over) heal(RUN.player, dmg * ef.vamp, '', true);
      if (e.faction === 'enemy' && dmg > 0 && tal('c_vamp') && !RUN.over) heal(RUN.player, dmg * 0.15, '', true);   // Vampirische Berührung (Kombi)
      if (e.hp <= 0) return;
    }
    if (ef.type === 'hot' && e.hp < e.maxHp) heal(e, ef.heal * (e.kind === 'player' && tal('dr_bloom') ? 1.3 : 1), ef.name, true);   // Blühendes Leben   // Heilung über Zeit (Erneuerung, Verjüngung …)
    if (ef.floors || ef.perm) continue;   // hält Ebenen statt Runden (Mondsegen, Gerichte) bzw. bis zum Verbrauch (Schutzengel)
    if (--ef.turns <= 0) {
      removeEffect(e, ef.id);
      if (e.faction === 'enemy' && (ef.type === 'stun' || ef.type === 'fear') && e.hp > 0 && sch('control', 9)) addEffect(e, fx('slow', { turns: 3 }));   // Kontrolle 9
      if (e.kind === 'player') {
        if (ef.type === 'slow' || ef.type === 'stun') log(T('Ihr könnt Euch wieder bewegen.'), 'info');
        else if (!isBadEffect(ef)) log(T`${effName(ef.name)} schwindet.`, 'info');   // Partizipien („Verlangsamt“) ergäben falsches Deutsch
      }
    }
  }
}

function gainRes(p, n) { p.res = clamp(p.res + n, 0, p.resMax); }

// ---------------------------------------------------------------- Kampf

// Rüstung wirkt relativ zur Ebene (wie gegen höherstufige Gegner): dieselbe Rüstung schützt tiefer unten weniger.
// Höchstens ARMOR_CAP – sonst machte Stärke (Rüstung je Stärke) Krieger mit vollem Vermächtnis nahezu unverwundbar.
const ARMOR_CAP = 0.5;
function armorReduction(armor) {
  const k = 8 + 4 * RUN.depth;
  return Math.min(ARMOR_CAP, armor / (armor + k));
}

// Schadensart der Zauber (für das Kampf-Log) – körperlicher Schaden bleibt ohne Angabe
const SPELL_SCHOOLS = {
  Feuer: ['fireball', 'pyro', 'searing', 'wildfire'], Frost: ['frostnova', 'icelance'], Arkan: ['missiles', 'arcane', 'moonfire', 'arcaneblast', 'starfire'],
  Schatten: ['swp', 'corruption', 'shadowbolt', 'mindblast', 'drain', 'handofguldan'], Chaos: ['chaosbolt'],
  Heilig: ['consecrate', 'verdict', 'avenger', 'penance', 'holyshock'], Natur: ['wrathbolt', 'roots', 'lightning', 'chainlightning', 'stormstrike'],
};
// Name → Schadensart, einmal je Sprache aufgebaut (dealDamage fragt bei jedem Treffer); erste passende Schule gewinnt wie zuvor
let schoolMap = null, schoolLang = null;
function abilitySchool(name) {
  if (!name) return '';
  if (!schoolMap || schoolLang !== Settings.lang) {
    schoolMap = new Map(); schoolLang = Settings.lang;
    const label = { Feuer: T('Feuer'), Frost: T('Frost'), Arkan: T('Arkan'), Schatten: T('Schatten'), Chaos: T('Chaos'), Heilig: T('Heilig'), Natur: T('Natur') };
    for (const [school, ids] of Object.entries(SPELL_SCHOOLS)) for (const id of ids) if (ABILITIES[id] && !schoolMap.has(ABILITIES[id].name)) schoolMap.set(ABILITIES[id].name, label[school]);
  }
  return schoolMap.get(name) || '';
}

function dealDamage(src, tgt, amount, o = {}) {
  if (!tgt || tgt.hp <= 0) return 0;
  if (DEV_STATE.god && tgt.kind === 'player') return 0;   // Dev-Modus: unverwundbar
  const r = RUN;
  let dmg = amount, crit = false, ambush = false;
  r.lastCrit = false;   // für Glückstreffer und Flammenzunge (Krit des eben ausgeführten Treffers)
  // Tarnung: nur direkte Angriffe nutzen sie (keine Nebenwirkungen wie Feuerwand-Ticks)
  if (src && !o.dot && !o.proc && hasEffect(src, 'stealth')) { dmg *= 2 * (1 + 0.25 * (src.kind === 'player' ? tal('ambush') : 0)); ambush = true; removeEffect(src, 'stealth'); }
  // Erzwungener Kritischer Treffer: Kaltblütigkeit (o.crit), Scharfschütze gegen Gegner, die Euch noch nicht bemerkt haben
  // … und Schritte des Windläufers (Set): der Angriff nach einem Ausweichen
  // Sichere Krits (Windläufer, Meisterschütze) nur bei echten Angriffen – nicht bei Ticks und Nebenwirkungen
  const real = src && src.kind === 'player' && !o.dot && !o.proc && !o.noCrit;
  const wind = real && src.windCrit;
  // Talent-Schulen: Kritische Treffer 9 (jeder dritte Treffer aufs selbe Ziel) · Hinterhalt 9 (erster Treffer auf jedes Ziel)
  const unhurt = tgt.hp >= tgt.maxHp;
  const sch9 = real && tgt.faction === 'enemy' && ((sch('crit', 9) && (tgt.schHits = (tgt.schHits || 0) + 1) % 3 === 0) || (sch('ambush', 9) && !tgt.schSeen));
  if (real && tgt.faction === 'enemy') tgt.schSeen = true;
  const sure = src && src.kind === 'player' && !o.dot && (o.crit || wind || sch9 || (real && tal('h_sniper') && tgt.faction === 'enemy' && (!tgt.aware || (tal('h_sniper') >= 2 && tgt.hp > tgt.maxHp * 0.9))));
  if (wind) src.windCrit = false;
  // Fäuste des Sturmzorns (legendär): kritische Treffer 2,5-fach
  if (sure || (src && !o.dot && !o.noCrit && r.rng.chance(src.kind === 'player' ? effCrit(rawCrit(src)) : effCrit((src.crit || 0.05) + fedCrit(src) + gearCrit(src))))) { dmg *= critFactor(src, o, tgt); crit = true; if (src.kind === 'player' && !o.dot) talentOnCrit(src, o); }
  // Schaden über Zeit 6: Eure Effekte über Zeit können kritisch treffen
  if (!crit && o.heroDot && tgt.faction === 'enemy' && sch('dot', 6) && r.rng.chance(effCrit(rawCrit(r.player)))) { dmg *= critFactor(r.player, o, tgt); crit = true; }
  r.lastCrit = crit;
  // Brennende Wunden (Kombi-Talent): Krits verlängern Eure Effekte über Zeit auf dem Ziel
  if (crit && src && src.kind === 'player' && tgt.faction === 'enemy' && tal('c_burn')) for (const f of tgt.effects) if (f.type === 'dot' && f.turns) f.turns++;
  if (RUN.abHits && src && src.kind === 'player' && tgt.faction === 'enemy') RUN.abHits.add(tgt.id);   // Fläche 9: getroffene Gegner der Fähigkeit
  // o.flat: Schaden ist schon fertig verstärkt (Abprall, Reflexion, Dornen) – die Boni des Angreifers nicht noch einmal
  // Schaden über Zeit des Helden (heroDot, ohne Quelle): dieselben Boni wie seine direkten Treffer
  const as = o.flat ? null : src || (o.heroDot && tgt.faction === 'enemy' ? r.player : null);
  if (as && hasEffect(as, 'might')) dmg *= 1.1;   // Elixier der Macht
  if (as && hasEffect(as, 'wildzorn')) dmg *= 1.4;   // Zorn des Wildtiers (Begleittier)
  if (as && hasEffect(as, 'demonic')) dmg *= 1.4;   // Dämonische Stärke (Hand von Guldan, Leerwandler)
  if (as) dmg *= 1 + moonSum(as, 'dmg');   // Mondsegen bzw. -fluch
  if (as && getDish(as) === 'roast') dmg *= 1 + DISHES.roast.dmg;
  if (as && as.kind === 'player') {
    dmg *= (1 + (as.legacyDmg || 0)) * Math.max(0.5, 1 + (as.shroomDmg || 0));   // Kampfgeist (Vermächtnis), Kraft- und Mattpilze
    if (isBossLike(tgt) || tgt.elite) dmg *= 1 + 0.1 * tal('bossbane');   // Bezwinger (Talent)
    if (hasEffect(as, 'frenzy')) dmg *= 1.15;   // Kampfrausch (Talent)
    if (hasEffect(as, 'enrage')) dmg *= 1.15;   // Wutanfall (Schlüsseltalent)
    dmg *= 1 + 0.03 * tal('weapons');   // Waffenkunde
    if (as.spec === 'marks' && cheb(as, tgt) >= 5) dmg *= 1.2;   // Scharfschützentraining (Treffsicherheit)
    if (hasEffect(as, 'furyrage')) dmg *= 1.15;   // Kampfeswut (Furor) – mit Sperre nach dem Ende (FURY_ICD, specs.js) wieder 15 %
    if (as.spec === 'subtlety' && !o.dot && tgt.faction === 'enemy' && !tgt.aware) dmg *= 1.5;   // Meister der Schatten (Täuschung)
    if (as.spec === 'survival' && tgt.effects.some(f => f.type === 'dot')) dmg *= 1.1;   // Überlebenskunst (Überleben) – 1.0.2: 15% → 10%
    // Arkane Woge (Heldentalent): bei 4 Arkanen Aufladungen – nur Fähigkeiten selbst
    if (tal('h_arcsurge') && o.ability && !o.proc && !o.dot && (getEffect(as, 'arcanecharge') || {}).stacks >= 4) dmg *= tal('h_arcsurge') >= 2 ? 1.35 : 1.2;
  }
  // Sets: Berserker (wenig Gesundheit), Fährtenleser (Elite & Bosse) · Winterbiss (legendär): verlangsamte oder bewegungsunfähige Ziele
  // – für den Helden und den Gefährten (Sets gelten für beide, Legendäres für den, der es trägt)
  if (as) {
    if (setOn(as, 'berserker') && as.hp < as.maxHp * EXECUTE_HP) dmg *= 1.2;
    if (setOn(as, 'tracker') && (isBossLike(tgt) || tgt.elite)) dmg *= 1.15;
    if (!o.dot && legendOn(as, 'winterbite') && (hasEffect(tgt, 'slow') || hasEffect(tgt, 'stun'))) dmg *= 1.25;
  }
  if (o.dot && tgt.faction === 'enemy' && setActive('void')) dmg *= 1.25;   // Insignien der Leere: Schaden über Zeit
  if (as && hasEffect(as, 'crusader')) dmg *= 1.25;
  if (as && as.kind === 'player') {   // Verzauberungen, Pakte, Spezialisierung, Vielseitigkeit, Heldentalente, Talente
    dmg *= (enchantItem('focusrune') ? 1.1 : 1) * (enchantItem('brawn') ? 1.04 : 1) * (enchantItem('slayer') && (isBossLike(tgt) || tgt.elite) ? 1.1 : 1)
      * pactDealtMult() * specDamageMult(as, o) * (1 + (as.vers || 0)) * heroDealtMult(as, tgt) * talentDealtMult(as, tgt, o);
  }
  if (real) { src.ambushNext = false; src.instinctNext = false; }   // Überfall 6 und Jagdinstinkt: gelten für den nächsten echten Angriff
  // Begleiter verursachen mehr Schaden: Mentor (Talent), Schule Begleiter und Leitwolf (Kombi) gelten auch für Totems;
  // Rudelführer (Vermächtnis) und Einklang (Jäger) nur für Begleiter mit eigener Gestalt
  if (as && as.faction === 'hero' && as.kind !== 'player') dmg *= (1 + 0.1 * tal('g_mentor') + (as.kind !== 'totem' ? r.player.legacyComp || 0 : 0)) * (as === r.pet && tal('hu_bond') ? 1.12 : 1)
    * (1 + t3('pet', 0.15)) * (sch('pet', 6) && tgt === r.target ? 1.25 : 1) * (hasEffect(r.player, 'packlead') ? 1.2 : 1)
    * (as === r.pet && hasEffect(tgt, 'slow') ? 1 + 0.06 * tal('hu_trapper') : 1)   // Fallensteller (Jäger): auch das Begleittier
    * (as === r.pet ? 1 + (r.player.legacyDmg || 0) : 1);   // Kampfgeist (Vermächtnis): auch Begleittier und Leerwandler
  if (as && as.faction === 'enemy' && !isBossLike(as) && as.hp < as.maxHp * ENEMY_LOW_HP && affixIs('raging')) dmg *= 1.4;   // Mythisch+: Wütend (nicht Bosse, wie im MMO)
  if (tgt.kind === 'player') {
    dmg *= specTakenExtra(tgt) * (1 - 0.03 * tal('skin')) * (enchantItem('ward') ? 0.92 : 1) * specTakenMult(tgt) * (1 - (tgt.vers || 0) / 2) * heroTakenMult(tgt) * talentTakenMult(tgt);
    if (!o.melee) dmg *= 1 - 0.06 * tal('r_cloak');   // Schattenumhang (Schurke): Zauber, Explosionen, Flächen
    if (o.area) dmg *= 1 - 0.1 * tal('r_feint');   // Finte (Schurke): Explosionen und angekündigte Flächenangriffe
    if (o.area && enchantItem('surefoot')) dmg *= 0.9;   // Standfest (Verzauberung)
    if (!o.melee && enchantItem('arcward')) dmg *= 0.94;   // Arkanschutz (Verzauberung): Zauber, Explosionen, Flächen
    if (hasEffect(tgt, 'conquer')) dmg *= 0.8;   // Stahl des Eroberers (Set)
    dmg *= pactTakenMult();   // Sturmseele (Pakt)
  }
  if (hasEffect(tgt, 'roar')) dmg *= 0.7;   // Knurren (Bär)
  if (tgt.faction === 'hero' && tgt.kind !== 'player' && tal('pa_aura')) dmg *= 0.9;   // Aura der Hingabe: auch die Begleiter
  if (tgt.faction === 'hero' && tgt.kind !== 'player' && tal('c_guard')) dmg *= 0.8;   // Treuer Wächter (Kombi-Talent)
  if (tgt.faction === 'hero' && tgt.kind !== 'player') dmg *= 1 - 0.08 * tal('g_loyalty');   // Bande der Treue (Talent)
  if (tgt.faction === 'enemy' && hasEffect(tgt, 'warded') && isWarded(tgt)) dmg *= 0.2;   // Schutzwächter lebt
  // Bastion (Set) · Ägis (legendär): jeder vierte direkte Treffer wird abgewehrt – Held und Gefährte
  if (setOn(tgt, 'bastion')) dmg *= 0.9;
  if (!o.dot && legendOn(tgt, 'aegis') && (tgt.aegisHits = (tgt.aegisHits || 0) + 1) % 4 === 0) {
    floater(tgt, T('Abgewehrt'), '#ff8000');
    log(T`${LEGENDARIES.aegis.name} wehrt den Treffer ab!`, 'heal');
    return 0;
  }
  if (!o.dot) dmg *= 1 - armorReduction(heroArmor(tgt) * (src && src.kind === 'player' ? 1 - 0.1 * tal('g_sunder') : 1));   // Kampfrausch (Heldenweg), Rüstungsbrecher (Talent)
  let walled = 0;   // vom Schildwall verhinderter Schaden (Dornenwall)
  if (hasEffect(tgt, 'shieldwall')) { walled = dmg * 0.5; dmg *= 0.5; }
  if (hasEffect(tgt, 'stone')) dmg *= 0.9;   // Elixier der Steinhaut
  dmg *= 1 - moonSum(tgt, 'taken');   // Mondschild bzw. Mondbann
  if (getDish(tgt) === 'stew') dmg *= 1 - DISHES.stew.taken;
  if (tgt.kind === 'player') dmg *= (1 - (tgt.legacyWard || 0)) * (1 + (tgt.shroomTaken || 0));   // Abwehrhaltung (Vermächtnis), Weichpilz
  else if (tgt === r.pet) dmg *= 1 - (r.player.legacyWard || 0);   // … auch für Begleittier und Leerwandler
  dmg = Math.max(1, Math.round(dmg));

  let absorbed = 0;
  // Erst der Schild (Eisbarriere, Wall …), dann das Manaschild auf den Rest – sonst zahlte man Mana für Schaden, den der Schild trüge
  const sh = getEffect(tgt, 'shield');
  let shieldAbs = 0;
  if (hasEffect(tgt, 'divine')) { shieldAbs = dmg; absorbed += dmg; dmg = 0; }   // Gottesschild: unverwundbar (ein vorhandener Schild bleibt unberührt)
  else if (sh) {
    shieldAbs = Math.min(sh.amount, dmg);
    sh.amount -= shieldAbs; dmg -= shieldAbs; absorbed += shieldAbs;
    if (sh.amount <= 0) removeEffect(tgt, 'shield');
  }
  if (tgt.kind === 'player' && tal('manashield') && dmg > 0) {
    const m = Math.min(Math.round(dmg * 0.4), Math.floor(tgt.res));
    tgt.res -= m; dmg -= m; absorbed += m;
  }
  // Seelenband (Heldentalent) und Seelenverbindung (Hexenmeister): einen Teil des Schadens nimmt das Begleittier
  const bond = (tal('h_soulbond') ? (tal('h_soulbond') >= 2 ? 0.2 : 0.1) : 0) + (tal('wl_link') ? 0.2 : 0);
  if (tgt.kind === 'player' && dmg > 1 && bond && r.pet && r.pet.hp > 0) {
    const share = Math.min(Math.round(dmg * bond), r.pet.hp - 1);
    if (share > 0) { r.pet.hp -= share; dmg -= share; absorbed += share; floater(r.pet, String(share), '#ff9a5a'); }
  }
  if (!o.dot) {
    const st = getEffect(tgt, 'stun');
    if (st && st.breakOnDamage) removeEffect(tgt, 'stun');
    if (dmg >= (tgt.maxHp || 0) * FEAR_BREAK && hasEffect(tgt, 'fear')) removeEffect(tgt, 'fear');
  }
  tgt.hp -= dmg;
  if (dmg > 0) tgt.hitTurn = r.turn;   // Regenerierend (Elite): unter Beschuss langsamer
  if (tgt.faction === 'enemy' && dmg > 0) addThreat(tgt, src && src.faction === 'hero' ? src : o.heroDot ? r.player : null, dmg);   // Bedrohung
  if (tgt.dummy) Dev.onDummyHit(tgt, dmg);
  if (src && src.kind === 'player' && dmg > (r.stats.maxHit || 0)) r.stats.maxHit = dmg;
  // Notfall-Retter bei kritischer Gesundheit (je einmal pro Ebene) – höchstens einer pro Treffer, die übrigen bleiben für später
  const critical = tgt.kind === 'player' && tgt.hp > 0 && tgt.hp < tgt.maxHp * CRITICAL_HP;
  let rescued = false;
  // Zweiter Atem (Talent): 25% zurück
  if (critical && tal('secondwind') && !r.floor.secondWind) {
    rescued = true;
    r.floor.secondWind = true;
    heal(tgt, tgt.maxHp * 0.25, TALENTS.secondwind.name);
    floater(tgt, TALENTS.secondwind.name, '#7fe07f', true);
  }
  // Bollwerk 9 (Talent-Schule): Schild über 25% der max. Gesundheit
  if (critical && !rescued && sch('bulwark', 9) && !r.floor.bulwarkSave) {
    rescued = true;
    r.floor.bulwarkSave = true;
    addEffect(tgt, { id: 'shield', type: 'shield', name: T(SCHOOLS.bulwark.name), amount: Math.round(tgt.maxHp * 0.25), turns: 8 });
    floater(tgt, T(SCHOOLS.bulwark.name) + '!', SCHOOLS.bulwark.color, true);
  }
  // Letztes Aufgebot (Heldentalent): sofort Schildwall
  if (critical && !rescued && tal('h_laststand') && !r.floor.lastStand && !hasEffect(tgt, 'shieldwall')) {
    rescued = true;
    r.floor.lastStand = true;
    addEffect(tgt, fx('shieldwall', { turns: 4 + 2 * tal('unstoppable') }));
    floater(tgt, TALENTS.h_laststand.name, HERO_COLOR, true);
    log(T`${TALENTS.h_laststand.name}: Ihr reißt den Schild hoch!`, 'heal');
    if (tal('h_laststand') >= 2) heal(tgt, tgt.maxHp * 0.25, TALENTS.h_laststand.name);
  }
  // Schmerzunterdrückung (Schlüsseltalent): 4 Runden −40% erlittener Schaden
  if (critical && !rescued && tal('pr_painsup') && !r.floor.painSup) {
    rescued = true;
    r.floor.painSup = true;
    addEffect(tgt, { id: 'painsup', type: 'buff', name: 'Schmerzunterdrückung', turns: 4 });
    floater(tgt, TALENTS.pr_painsup.name, KEY_COLOR, true);
  }
  // Erdschild (Schlüsseltalent): Treffer heilen 3% – höchstens einmal pro Runde
  if (tgt.kind === 'player' && tgt.hp > 0 && dmg > 0 && tal('sh_earthshield') && src && src.faction === 'enemy' && tgt.earthShieldTurn !== r.turn) {
    tgt.earthShieldTurn = r.turn;
    heal(tgt, tgt.maxHp * 0.03, TALENTS.sh_earthshield.name, true);
  }

  if (tgt.kind === 'player') {
    r.stats.dmgTaken += dmg;
    // Erlittener Schaden je Quelle (für den Abschlussbildschirm)
    if (dmg > 0) { const by = r.stats.takenBy ||= {}, k = src && src.name ? src.name : o.ability || T('Sonstiges'); by[k] = (by[k] || 0) + dmg; r.stats.lastHitDmg = dmg; }
    if (tgt.cls.res.onHurt && dmg > 0 && src && src.faction === 'enemy' && !o.dot) gainRes(tgt, tgt.cls.res.onHurt);
    // Letzter Treffer (für die Statistik der Todesursachen) · großer Schaden lässt die Karte wackeln
    if (dmg > 0) { r.stats.lastHitKey = src && src.data ? src.data.key : null; r.stats.lastHitElite = !!(src && (src.elite || src.rare)); }
    if (dmg >= tgt.maxHp * 0.15) UI.shake();
  }
  // Schadensaufschlüsselung: nach Fähigkeit (Spieler) bzw. nach Begleiter
  // Schaden über Zeit an Gegnern (heroDot) zählt für den Helden – sonst fehlte bei Priester und Hexenmeister der Großteil
  const heroDot = !src && o.heroDot && tgt.faction === 'enemy';
  if (((src && src.faction === 'hero') || heroDot) && tgt.faction === 'enemy' && dmg > 0) {
    const key = heroDot || src.kind === 'player' ? (o.ability || T('Standardangriff')) : src.name;
    const by = (r.stats.dmgBy ||= {});
    by[key] = (by[key] || 0) + dmg;
  }
  if ((src && src.kind === 'player') || heroDot) {
    r.stats.dmgDone += dmg;
  }
  // Rudelgeist: jeder Treffer des Begleittiers (auch Krallenhieb, Sturzflug) bringt Fokus
  if (src && src.kind === 'pet' && dmg > 0 && !o.dot && tal('spirit')) gainRes(r.player, 6);
  if (src && src.faction === 'enemy') src.revealed = 2;
  if (tgt.faction === 'enemy') alertMonster(tgt);

  if (dmg > 0 && !o.dot) Sound.play(tgt.kind === 'player' ? 'hurt' : src && src.kind === 'player' ? (crit ? 'crit' : 'hit') : 'hit');
  const color = tgt.kind === 'player' ? '#ff4a4a' : tgt.faction === 'hero' ? '#ff9a5a' : (crit ? '#ffe14a' : (o.color || '#ffffff'));
  floater(tgt, dmg > 0 ? (crit ? dmg + '!' : String(dmg)) : T('Absorbiert'), color, crit);
  // Getroffenes Feld blitzt kurz auf (rot = Ihr oder Eure Begleiter)
  if (dmg > 0 && !o.dot && !r.headless) r.flashes.push({ cells: [{ x: tgt.x, y: tgt.y }], color: tgt.faction === 'hero' ? '#ff2020' : (crit ? '#ffe14a' : (o.color || '#ffffff')), born: performance.now(), fill: true });

  const you = tgt.kind === 'player', tn = tgt.name, ab = o.ability;
  let msg;
  if (o.dot) msg = you ? T`Ihr erleidet ${dmg} Schaden durch ${ab}.` : T`${tn} erleidet ${dmg} Schaden durch ${ab}.`;
  else if (src && src.kind === 'player') msg = ab ? T`${ab} trifft ${tn} für ${dmg}.` : T`Ihr trefft ${tn} für ${dmg}.`;   // Fähigkeit als Subjekt: grammatisch richtig für jeden Namen (der/die/das)
  else if (src) {
    if (ab) msg = you ? T`${src.name} wirkt ${ab} und trifft Euch für ${dmg}.` : T`${src.name} wirkt ${ab} und trifft ${tn} für ${dmg}.`;
    else msg = you ? T`${src.name} trifft Euch für ${dmg}.` : T`${src.name} trifft ${tn} für ${dmg}.`;
  } else msg = you ? T`${ab} trifft Euch für ${dmg}.` : T`${ab} trifft ${tn} für ${dmg}.`;
  // Schadensart wie im MMO-Kampflog – Fähigkeiten des Helden und Zauber der Gegner (spell.school)
  const sp = src && src.data && src.data.spell, school = abilitySchool(ab) || (sp && sp.school && sp.name === ab ? T(sp.school) : '');
  if (school && dmg > 0) msg += ` (${school})`;
  if (crit) msg += T(' (Kritisch)');
  if (ambush) msg += T(' (Hinterhalt)');
  if (absorbed) msg += T` (${absorbed} absorbiert)`;
  log(msg, tgt.faction === 'hero' ? 'bad' : (crit ? 'crit' : 'hit'));

  // Hinrichtung 9: eine Fähigkeit, die einen angeschlagenen Gegner tötet, ist sofort wieder bereit · Blutdurst (Kombi): Heilung
  if (tgt.hp <= 0 && tgt.faction === 'enemy' && src && src.kind === 'player') {
    const before = tgt.hp + dmg;
    if (sch('execute', 9) && o.ability && !o.dot && before < tgt.maxHp * execHp()) { const id = abilityIdByName(o.ability); if (id && src.cds[id]) { delete src.cds[id]; floater(src, T('Bereit!'), SCHOOLS.execute.color); } }
    if (tal('c_blood') && before < tgt.maxHp * execHp()) heal(src, src.maxHp * 0.1, '', true);
  }
  if (tgt.hp <= 0) kill(tgt);
  // Verzauberungen der Ausrüstung (proc: von einer Verzauberung ausgelöst – keine Kettenreaktionen)
  if (src && src.kind === 'player' && !o.dot && !o.proc && tgt.faction === 'enemy') {
    specOnHit(src, tgt, dmg, crit, o);   // Signatur-Passive der Spezialisierung
    onEnchantHit(tgt, dmg);
    if (dmg > 0 && legendItem('bloodstone')) heal(src, dmg * 0.08, '', true);   // Blutstein des Vampirfürsten
    if (tgt.hp > 0 && legendItem('winterbite')) addEffect(tgt, fx('slow', { turns: 2 }));   // Winterbiss
    if (tgt.hp > 0 && o.ability && tal('g_shackle') && RUN.rng.chance(0.1 * tal('g_shackle'))) addEffect(tgt, fx('slow', { turns: 2 }));   // Fesselnde Schläge
    if (tgt.hp > 0 && !o.ability && tal('g_hamstring') && RUN.rng.chance(0.15 * tal('g_hamstring'))) addEffect(tgt, fx('slow', { turns: 2 }));   // Kniesehne (Standardangriffe)
    if (tgt.hp > 0 && aoeHit(src, o) && tal('g_shockwave') && RUN.rng.chance(0.1 * tal('g_shockwave'))) addEffect(tgt, fx('slow', { turns: 2 }));   // Druckwelle
  }
  // Lebensdurst (Heldenweg) und Vampirhunger (Pakt)
  if (src && src.kind === 'player' && !o.dot && !o.proc && dmg > 0 && tgt.faction === 'enemy' && (tal('p_thirst') || pactOn('vampire')))
    heal(src, dmg * ([0, 0.06, 0.1][tal('p_thirst')] + (pactOn('vampire') ? 0.04 : 0)), '', true);
  // Schule Lebensraub: 3% (unter 35% Gesundheit mit Stufe 9 doppelt) · Talente: Geistbande (Jäger) 2%, Blutraserei (Krieger) 1% je Rang,
  // Wütende Regeneration (Krieger) unter 50% Gesundheit 1% je Rang
  if (src && src.kind === 'player' && !o.dot && !o.proc && dmg > 0 && tgt.faction === 'enemy') {
    const pct = t3('leech', 0.03) * (sch('leech', 9) && src.hp < src.maxHp * EXECUTE_HP ? 2 : 1) + 0.02 * tal('hu_spiritbond') + 0.01 * tal('w_bloodcraze')
      + (src.hp < src.maxHp * 0.5 ? 0.01 * tal('w_regen') : 0);
    if (pct > 0) heal(src, dmg * pct, '', true);
  }
  // Dornenwall (Heldentalent): Nahkampf-Angreifer erleiden, was der Schildwall verhindert hat
  if (walled >= 1 && tgt.kind === 'player' && tal('h_thornwall') && src && src.faction === 'enemy' && src.hp > 0 && o.melee)
    dealDamage(tgt, src, walled * tal('h_thornwall'), { ability: TALENTS.h_thornwall.name, flat: true, noCrit: true, proc: true, color: HERO_COLOR });
  // Dornenhaut (Talent): Nahkampf-Angreifer erleiden Schaden
  if (tgt.kind === 'player' && tal('g_thorns') && src && src.faction === 'enemy' && src.hp > 0 && o.melee)
    dealDamage(tgt, src, (2 + tgt.level / 4) * tal('g_thorns'), { ability: TALENTS.g_thorns.name, flat: true, noCrit: true, proc: true });
  // Bollwerk 6: Nahkampf-Angreifer erleiden Schaden in Höhe der Rüstung
  if (tgt.kind === 'player' && sch('bulwark', 6) && src && src.faction === 'enemy' && src.hp > 0 && o.melee)
    dealDamage(tgt, src, Math.max(1, heroArmor(tgt) / 2), { ability: T(SCHOOLS.bulwark.name), flat: true, noCrit: true, proc: true });
  // Kopfnuss (Kombi-Talent): der erste Treffer auf einen unverletzten Gegner betäubt (Bosse sind immun)
  if (real && unhurt && tal('c_sap') && tgt.hp > 0 && tgt.faction === 'enemy') addEffect(tgt, fx('stun', { turns: 1 }));
  // Fieser Trick (Schlüsseltalent): Angriffe aus der Verstohlenheit betäuben
  if (ambush && src && src.kind === 'player' && tal('r_cheap') && tgt.hp > 0 && tgt.faction === 'enemy')   // Bosse und Mini-Bosse sind immun (addEffect)
    addEffect(tgt, fx('stun', { turns: 2 }));
  // Legendäres am Gefährten: eigene Treffer (Blutstein, Winterbiss, Sturmrufer) bzw. Nahkampftreffer gegen ihn (Dornenpanzer)
  if (!o.dot && !o.proc) {
    if (src && isComp(src) && tgt.faction === 'enemy') compLegendHit(src, tgt, dmg);
    else if (isComp(tgt) && src && src.faction === 'enemy' && o.melee) compLegendHurt(tgt, src, dmg);
  }
  if (tgt.hp <= 0) return dmg;
  if (shieldAbs && tgt.kind === 'player' && tal('reflect') && src && src.hp > 0 && src.faction === 'enemy' && !o.dot)
    dealDamage(tgt, src, shieldAbs * 0.5, { ability: T('Reflektierender Schild'), flat: true, noCrit: true, proc: true, color: '#fff0a0' });   // Nebenwirkung: kein Lebensraub
  return dmg;
}

function meleeAttack(a, t) {
  if (RUN.rng.chance(0.06)) {
    floater(t, T('Verfehlt'), '#bbbbbb');
    if (a.kind === 'player') log(T`Ihr verfehlt ${t.name}.`, 'miss');
    else log(t.kind === 'player' ? T`${a.name} verfehlt Euch.` : T`${a.name} verfehlt ${t.name}.`, 'miss');
    if (t.faction === 'enemy') alertMonster(t);
    return 0;
  }
  if (t.kind === 'player' && RUN.rng.chance(effDodge(t))) {
    floater(t, T('Ausgewichen'), '#bbbbbb');
    log(T`Ihr weicht ${a.name} aus.`, 'miss');
    if (t.spec === 'combat') gainRes(t, 15);   // Klingenfluss (Kampf)
    if (setActive('windrunner')) t.windCrit = true;   // Schritte des Windläufers: der nächste Angriff trifft kritisch
    return 0;
  }
  // Treter der Flinkheit am Gefährten: +10% Ausweichen
  if (isComp(t) && legendOn(t, 'swifttread') && RUN.rng.chance(0.1)) {
    floater(t, T('Ausgewichen'), '#bbbbbb');
    log(T`${t.name} weicht ${a.name} aus.`, 'miss');
    return 0;
  }
  const dmg = dealDamage(a, t, roll(a.atk), { melee: true });   // melee: Dornen, Dornenwall, Dornenpanzer reagieren nur darauf
  if (a.kind === 'player') {
    if (a.cls.res.onHit) gainRes(a, a.cls.res.onHit + 3 * tal('fury') + (enchantItem('focus') ? 2 : 0));
    onPlayerMeleeHit(t, dmg);
  }
  if (t.kind === 'player' && dmg > 0 && t.spec === 'prot') gainRes(t, 5);   // Groll (Schutz-Krieger)
  if (t.kind === 'player' && dmg > 0 && inBearForm(t)) gainRage(t, BEAR_RAGE.hurt);   // Bärengestalt: eingesteckte Treffer bringen Wut
  // Teufelswache (Heldentalent, Dämonologie): der Leerwandler trifft auch die Gegner neben dem Ziel
  if (a === RUN.pet && dmg > 0 && tal('h_felguard'))
    for (const e of enemies().filter(e => e !== t && e.hp > 0 && cheb(e, t) <= 1)) dealDamage(a, e, dmg * 0.5 * tal('h_felguard'), { ability: TALENTS.h_felguard.name, proc: true, noCrit: true, flat: true });
  if (t.kind === 'player' && dmg > 0 && a.faction === 'enemy') chillHit(t);   // Klirrender Frost (Eiskavernen)
  if (t.kind === 'player' && dmg > 0) onEnchantHurt(a, dmg);
  if (dmg > 0 && t.hp > 0 && a.faction === 'enemy') onMonsterHit(a, t, dmg);
  return dmg;
}

// Zusatzeffekte gegnerischer Nahkampftreffer (Gift, Kälte, Elite-Eigenschaften)
function onMonsterHit(a, t, dmg) {
  const d = a.data;
  if (d.poison) addEffect(t, fx('poison', { dmg: d.poison.dmg, turns: d.poison.turns }));
  if (d.chill || hasElite(a, 'frosty')) addEffect(t, fx('slow', { turns: d.chill || 2 }));
  if (hasElite(a, 'fiery')) addEffect(t, fx('burn', { dmg: Math.max(2, Math.round(2 * atkScale(a))), turns: 3 }));
  if (hasElite(a, 'vampiric')) heal(a, dmg * 0.5, '', true);
  // Mythisch+: Nekrotisch – stapelbare Heilungsminderung
  if (affixIs('necrotic') && t.faction === 'hero' && dmg > 0) {
    const n = getEffect(t, 'necrotic'), stacks = Math.min(5, (n ? n.stacks : 0) + 1);
    if (n) { n.stacks = stacks; n.turns = 4; }
    else addEffect(t, { id: 'necrotic', type: 'necrotic', name: 'Nekrotisch', stacks, turns: 4, color: '#60c060' });
  }
  if (modIs('bloody') && t.kind === 'player' && dmg > 0)
    addEffect(t, { id: 'bleed', type: 'dot', name: 'Blutung', dmg: Math.max(1, Math.round(1 + RUN.depth / 3)), turns: 3, color: '#ff4040' });
}

// Effekte, die jeder Nahkampftreffer des Spielers auslöst (auch durch Fähigkeiten)
function onPlayerMeleeHit(t, dmg) {
  if (tal('poisonblades') && dmg > 0 && t.hp > 0)
    addEffect(t, { id: 'blades', type: 'dot', name: 'Giftklingen', dmg: 3 + Math.floor(RUN.player.level / 3), turns: 4, color: '#6f6' });
  if (dmg > 0) onEnchantMelee(t);
  specOnMelee(RUN.player, t, dmg);
  // Siegel des Befehls (Paladin: Ziel und ein angrenzender Gegner) und Flammenzunge (Schamane: bei Krit doppelt): Zusatzschaden bei jedem Nahkampftreffer
  const P = RUN.player, crit = RUN.lastCrit;
  if (tal('pa_seal') && dmg > 0) {
    const side = enemiesNear(P, 1).find(e => e !== t && e.hp > 0);
    for (const e of [t, side]) if (e && e.hp > 0) dealDamage(P, e, 2 + P.level / 3, { ability: TALENTS.pa_seal.name, color: '#ffe080', proc: true, noCrit: true });
  }
  if (tal('sh_flametongue') && dmg > 0 && t.hp > 0) dealDamage(P, t, (3 + P.level / 3) * (crit ? 2 : 1), { ability: TALENTS.sh_flametongue.name, color: '#ff9060', proc: true, noCrit: true });
  // Verkrüppelndes Gift (Schurke)
  if (tal('r_crippling') && dmg > 0 && t.hp > 0 && RUN.rng.chance(0.1 * tal('r_crippling'))) addEffect(t, fx('slow', { turns: 2 }));
  // Mahlstrom (Heldentalent): manchmal ein Blitzschlag mit halbem Schaden
  if (tal('h_maelstrom') && dmg > 0 && t.hp > 0 && RUN.rng.chance(tal('h_maelstrom') >= 2 ? 0.35 : 0.2)) {
    const p = RUN.player;
    flashLine(p, t, '#9fd0ff');
    dealDamage(p, t, (RUN.rng.int(5, 8) + p.level + p.spell) / 2, { ability: TALENTS.h_maelstrom.name, color: '#bfe0ff', proc: true });
  }
}

// Heilzauber (Blitzheilung, Heiliges Licht, Nachwachsen, Erneuerung, Machtwort: Schild): das verletzteste Ziel –
// Ihr oder ein Begleiter in 5 Feldern mit Sichtlinie (ohne Totems); bei Gleichstand Ihr. null = alle unverletzt
// (always: dann trotzdem Euch – für Schild und Heilung über Zeit)
function healTarget(p, always = false) {
  const cands = [p, ...allies().filter(a => a.kind !== 'totem' && cheb(a, p) <= 5 && hasLos(p, a))];
  const hurt = cands.filter(e => e.hp < e.maxHp).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || (a === p ? -1 : b === p ? 1 : 0));
  return hurt[0] || (always ? p : null);
}

function heal(e, amount, source, quiet = false) {
  if (hasEffect(e, 'mortal')) amount *= 0.5;   // Tödliche Wunden (Tödlicher Stoß)
  const nec = getEffect(e, 'necrotic');   // Mythisch+: Nekrotisch
  if (nec) amount *= 1 - 0.08 * nec.stacks;
  if (e.kind === 'player' && e.vers) amount *= 1 + e.vers;   // Vielseitigkeit
  if (setOn(e, 'lightbringer')) amount *= 1.2;   // Ornat des Lichtbringers (Held und Gefährte)
  if (e.kind === 'player' && enchantItem('mending')) amount *= 1.1;   // Heilfluss (Verzauberung)
  amount *= 1 + dishVal(e, 'heal');   // Kräutersuppe (Taverne)
  if (e.kind === 'player' && tal('h_treeoflife')) amount *= tal('h_treeoflife') >= 2 ? 1.5 : 1.3;   // Baum des Lebens (Heldentalent)
  if (e.kind === 'player' && tal('p_titan')) amount *= 0.8;   // Titanenblut (Heldenweg)
  if (e.kind === 'player') amount *= 1 + 0.08 * tal('g_medic') + 0.05 * tal('sh_tides');   // Feldscher (Talent), Heilende Gezeiten (Schamane)
  if (source) amount *= talentBoost(source, 'heal');   // boost-Talente (Blitzheilung, Erneuerung, Verjüngung …)
  if (e.kind === 'player' && playerSpec(e) && playerSpec(e).healMult) amount *= playerSpec(e).healMult;   // Wiederherstellung
  const n = Math.max(0, Math.min(e.maxHp - e.hp, Math.round(amount))), over = Math.round(amount) - n;
  // Echo des Lichts (Heilig): Überheilung echter Heilungen (mit Quelle – nicht Lebensraub oder Proviant) wird zum Schild;
  // ein vorhandener Schild wächst mit (nie kleiner als zuvor), höchstens 20% der Gesundheit
  if (over > 0 && source && e.kind === 'player' && e.spec === 'holy') {
    const cur = getEffect(e, 'shield'), had = cur ? cur.amount : 0;
    const amt = Math.min(Math.max(Math.round(e.maxHp * 0.2), had), had + Math.round(over * 0.5));
    if (amt > had) addEffect(e, { id: 'shield', type: 'shield', name: cur && !cur.echo ? cur.name : 'Echo des Lichts', amount: amt, turns: Math.max(6, cur ? cur.turns : 0), echo: !cur || cur.echo, set: true });
  }
  // Lebensraub 6 (Talent-Schule): Überheilung wird zum Schild – höchstens 20% der Gesundheit
  if (over > 0 && e.kind === 'player' && sch('leech', 6)) {
    const cur = getEffect(e, 'shield'), had = cur ? cur.amount : 0, cap = Math.round(e.maxHp * 0.2);
    if (had < cap) addEffect(e, { id: 'shield', type: 'shield', name: cur ? cur.name : 'Lebensraub', amount: Math.min(cap - had, over), turns: 6 });
  }
  if (n <= 0) return 0;
  e.hp += n;
  // Begleiter 9 (Talent-Schule): Heilungen auf Euch heilen auch den verletztesten Begleiter um 50%
  if (e.kind === 'player' && (sch('pet', 9) || tal('g_kinship'))) {   // Begleiter 9 · Verbundenheit (Talent)
    const a = allies().filter(x => x.kind !== 'totem' && x.hp > 0 && x.hp < x.maxHp).sort((x, y) => x.hp / x.maxHp - y.hp / y.maxHp)[0];
    if (a) heal(a, n * ((sch('pet', 9) ? 0.5 : 0) + 0.1 * tal('g_kinship')), '', true);
  }
  // Flamme des Lichts (Heldentalent, Heilig-Paladin): echte Heilungen auf Euch heilen auch die Begleiter
  if (e.kind === 'player' && source && tal('h_beacon'))
    for (const a of allies().filter(a => a.kind !== 'totem' && a.hp > 0 && a.hp < a.maxHp)) heal(a, n * 0.5 * tal('h_beacon'), '', true);
  // Heilungen des Helden (seine Fähigkeiten): Bedrohung · Klassenprüfung des Priesters
  if (e.faction === 'hero' && source && RUN && RUN.player && abilityIdByName(source)) healThreat(e, n);
  floater(e, '+' + n, '#4cff4c');
  // Kampf-Log wie im MMO: Überheilung in Klammern
  if (!quiet && e.kind === 'player') Sound.play('heal');
  if (!quiet) log((e.kind === 'player' ? T`${source} heilt Euch um ${n}.` : T`${source} heilt ${e.name} um ${n}.`) + (over > 0 ? T` (${over} Überheilung)` : ''), 'heal');
  return n;
}

// Schutzwächter gefallen: der Boss ist wieder verwundbar
function wardFallen(e) {
  const r = RUN;
  if (e.wardFor) { const b = r.entities.find(x => x.id === e.wardFor && x.hp > 0); if (b && !isWarded(b)) { removeEffect(b, 'warded'); log(T`Der Schutz um ${b.name} bricht!`, 'epic'); floater(b, T('Verwundbar!'), '#ffd100', true); } }
}

function kill(e) {
  const r = RUN;
  // Dev-Modus: die Trainingspuppe steht wieder auf, Unverwundbare sterben nicht
  if (e.dummy) { e.hp = e.maxHp; floater(e, '↺', '#d8b070'); return; }
  if (e.kind === 'player' && DEV_STATE.god) { e.hp = e.maxHp; return; }
  // Phönixgewand am Gefährten: einmal pro Ebene überleben
  if (e === r.ally && e.comp && compItems(e).some(it => it.legend === 'phoenix') && !r.floor.compPhoenixUsed) {   // (Gesundheit hier schon ≤ 0)
    r.floor.compPhoenixUsed = true;
    e.hp = Math.ceil(e.maxHp * 0.3);
    floater(e, T('Wiedergeburt!'), '#ff8000', true);
    log(T`${LEGENDARIES.phoenix.name}: ${e.name} erhebt sich aus der Asche!`, 'epic');
    return;
  }
  // Phönixgewand: einmal pro Ebene überleben
  if (e.kind === 'player' && legendItem('phoenix') && !r.floor.phoenixUsed) {
    r.floor.phoenixUsed = true;
    e.hp = Math.ceil(e.maxHp * 0.3);
    floater(e, T('Wiedergeburt!'), '#ff8000', true);
    log(T`${LEGENDARIES.phoenix.name}: Ihr erhebt Euch aus der Asche!`, 'epic');
    return;
  }
  // Schutzgeist (Heldentalent): einmal pro Ebene
  if (e.kind === 'player' && tal('h_guardspirit') && !r.floor.guardSpirit) {
    r.floor.guardSpirit = true;
    e.hp = Math.ceil(e.maxHp * (tal('h_guardspirit') >= 2 ? 0.6 : 0.3));
    floater(e, TALENTS.h_guardspirit.name, HERO_COLOR, true);
    log(T`${TALENTS.h_guardspirit.name}: Ein Licht bewahrt Euch vor dem Tod!`, 'epic');
    return;
  }
  // Ankh (Schamane): Reinkarnation – danach Abklingzeit in Ebenen
  if (e.kind === 'player' && e.consumables && consOk(e, 'ankh')) {
    (e.consReady ||= {}).ankh = RUN.depth + CONSUMABLES.ankh.cd;
    e.hp = Math.ceil(e.maxHp * 0.25);
    flashCells(DIRS8.map(([dx, dy]) => ({ x: e.x + dx, y: e.y + dy })), CONSUMABLES.ankh.color);
    floater(e, T('Reinkarnation!'), CONSUMABLES.ankh.color, true);
    log(T('Das Ankh glüht auf – die Ahnen schicken Euch zurück ins Leben!'), 'epic');
    chronicle(T('Reinkarnation durch das Ankh'), CONSUMABLES.ankh.color, 'level');
    return;
  }
  // Schutzengel (Vermächtnis): einmal pro Abenteuer – greift erst, wenn Phönixgewand, Schutzgeist und Ankh nicht mehr helfen
  // (Reihenfolge: zuerst, was sich von selbst erneuert, dann Verbrauchsgüter)
  if (e.kind === 'player' && hasEffect(e, 'guardian')) {
    removeEffect(e, 'guardian');
    e.hp = Math.ceil(e.maxHp * 0.2);
    floater(e, T('Schutzengel!'), '#ffe8a0', true);
    log(T('Schutzengel: Ihr werdet zurück ins Leben gerissen!'), 'epic');
    chronicle(T('Rettung durch den Schutzengel'), '#ffe8a0', 'level');
    return;
  }
  e.hp = 0;
  if (e.kind === 'player') { log(T('Ihr seid gestorben.'), 'bad'); r.over = true; return; }
  r.entities = r.entities.filter(x => x !== e);
  if (r.target === e) r.target = null;
  if (e.kind === 'totem') { log(T`${e.name} wird zerstört.`, 'bad'); return; }
  if (e.faction === 'hero') {
    log(T`${e.name} ist gefallen.`, 'bad');
    if (e === r.ally) {
      // Seine Ausrüstung bleibt am Todesort liegen – je Gegenstand ein freies Feld (sein Feld, dann Nachbarfelder)
      const items = e.comp ? compItems(e) : [];
      if (items.length) {
        const spots = [[0, 0], ...DIRS8].map(([dx, dy]) => ({ x: e.x + dx, y: e.y + dy }))
          .filter(c => inBounds(c.x, c.y) && !isWall(c.x, c.y) && !r.items.some(i => i.x === c.x && i.y === c.y));
        items.forEach((it, k) => { const c = spots[k] || { x: e.x, y: e.y }; r.items.push({ type: 'gear', item: it, x: c.x, y: c.y }); });
        e.gear = emptyCompGear();
        log(T`Die Ausrüstung des Gefährten bleibt liegen: ${items.map(it => `[${it.name}]`).join(', ')}.`, 'info');
      }
      r.ally = null;
      refreshSets(r.player);   // geteilte Sets mit dem Gefährten enden
    }
    return;
  }

  // Selbst gesprengt: nur aus dem Spiel nehmen (M+-Wirkungen beim Tod gelten trotzdem)
  if (e.selfDestruct) {
    if (e.faction === 'enemy') mplusOnDeath(e);
    if (e.key) { r.items.push({ type: 'key', x: e.x, y: e.y }); log(T`${e.name} lässt einen Schlüssel fallen!`, 'epic'); }   // Schlüssel geht nie verloren
    return;
  }
  r.stats.kills++;
  zoneOnKill(e);   // Unruhige Tote (Aschegrüfte)
  Codex.killMonster(e.data.key);
  if (e.faction === 'enemy') mplusOnDeath(e);
  // Beschworene Diener (Bosse rufen sie endlos): keinerlei Belohnung – weder Erfahrung noch Heilung, Abklingzeiten oder Gold,
  // sonst ließen sie sich farmen
  if (e.summoned) { log(T`${e.name} stirbt.`, 'kill'); wardFallen(e); return; }
  const xp = Math.max(1, Math.round(e.data.xp * e.scale * xpLateDamp() * (e.xpMult || 1) * r.player.xpMult * xpBuffMult() * (floorMod() ? MOD_REWARD.xp : 1)));
  const rest = getEffect(r.player, 'rested'), restBonus = rest ? xp - Math.round(xp / (1 + RESTED.xp)) : 0;   // Anteil durch „Erholt“
  log(restBonus > 0 ? T`${e.name} stirbt. (+${xp} EP, davon +${restBonus} Erholungsbonus)` : T`${e.name} stirbt. (+${xp} EP)`, 'kill');
  // Erholt hält RESTED.kills besiegte Gegner (nicht Runden)
  if (rest && --rest.kills <= 0) { removeEffect(r.player, 'rested'); log(T`${effName(rest.name)} schwindet.`, 'info'); }
  questProgress('kill');
  if (e.elite) questProgress('elite');
  companionXp(xp);   // Gefährten aus der Taverne lernen mit
  petXp(xp);         // Begleittiere: Treue
  schoolOnKill(e);   // Talent-Schulen: Hinterhalt 6, Schaden über Zeit 9
  if (enchantItem('renew')) heal(r.player, r.player.maxHp * 0.03, '', true);   // Siegesheilung (Verzauberung)
  if (legendItem('reaper')) {
    heal(r.player, r.player.maxHp * 0.08, '', true);
    gainRes(r.player, r.player.resMax * 0.08);
  }
  if (e.key) {
    r.items.push({ type: 'key', x: e.x, y: e.y });
    log(T`${e.name} lässt einen Schlüssel fallen!`, 'epic');
  }
  wardFallen(e);
  if (e.rare) onRareKilled(e);
  else if (e.miniboss) {
    // Mini-Boss: Truhe mit sicher mindestens einem raren Gegenstand
    r.stats.minibosses = (r.stats.minibosses || 0) + 1;
    Meta.count('minibosses');
    // Mini-Boss: verzierte Truhe (30% Prunktruhe) mit sicher blauer Beute und derselben Legendär-Chance wie beim raren Gegner
    // … außer dem Wächter des Waffenständers (noChest): dessen Beute ist das gewählte Teil
    if (!e.noChest) {
      const tier = r.rng.chance(0.3) ? 3 : 2;
      r.items.push({ type: 'chest', tier, boss: false, sure: 3, legend: RARE_LEGEND, x: e.x, y: e.y });
      log(T`${e.name} hinterlässt eine ${CHESTS[tier].name}!`, tier === 3 ? 'r4' : 'r3');   // „stirbt“ steht schon in der Zeile darüber
    }
    chronicle(T`Mini-Boss besiegt: ${e.name}`, '#ffb060', 'boss');
    Sound.play('boss');
  } else if (e.boss) {
    if (e.data.deathYell) log(T`${e.name} röchelt: „${e.data.deathYell}“`, 'yell');
    if (r.floor.ring) r.floor.ring = null;
    r.stairsSealed = false;
    r.stats.bosses++;
    r.pactPending = true;   // Pakte: Angebot beim Betreten der nächsten Ebene (pacts.js)
    if (r.stats.potionsFloor === 0) r.stats.noPotionBoss = true;
    if (r.floor.slamSeen && !r.floor.slamHit) r.stats.untouchedBoss = true;   // Erfolg „Unberührt“
    Meta.bossKilled(e.data.key);
    log(T`${e.name} wurde besiegt! Die Treppe ist entsiegelt – eine Prunktruhe bleibt zurück.`, 'epic');
    chronicle(T`Boss besiegt: ${e.name}`, '#ff8040', 'boss');
    placeChest(e, 3, true);
    Sound.play('bossdeath');
    onBossKilled(e);
  } else if (e.elite) {
    r.stats.elites++;
    Meta.count('elites');
    // Balance: nicht jede Elite eine Truhe – sonst kommt zu viel Ausrüstung zusammen (mehrere Elite-Gruppen je Ebene)
    if (r.rng.chance(ELITE_CHEST)) { placeChest(e, r.rng.chance(0.25) ? 2 : 1); log(T`${e.name} hinterlässt eine Truhe!`, 'r3'); }
    else dropItem('gold', e, Math.round(r.rng.int(1, 3) * (2 + r.depth) * 0.8));   // ≥ Gold gewöhnlicher Gegner (1–2 × Ebene)
  } else if (r.rng.chance(0.15)) {
    dropItem('gold', e, r.rng.int(1, 2) * r.depth);
  }
  // Siegesrausch (Talent) und Kannibalismus (Verlassener: Anteil der maximalen Gesundheit)
  const vic = r.player.maxHp * 0.03 * tal('victory') + r.player.victory + r.player.maxHp * (r.player.cannibal || 0);
  if (vic) heal(r.player, vic, '', true);
  if (tal('frenzy')) addEffect(r.player, { id: 'frenzy', type: 'buff', name: 'Kampfrausch', turns: 3 });
  // Krone des Kriegsherrn (legendär): alle Abklingzeiten −1 Runde
  if (legendItem('warlord')) for (const k in r.player.cds) if (k !== 'potion' && --r.player.cds[k] <= 0) delete r.player.cds[k];
  if (tal('g_momentum')) for (const k in r.player.cds) if (k !== 'potion' && --r.player.cds[k] <= 0) delete r.player.cds[k];   // Schwung (Talent)
  if (tal('shadowdance')) { addEffect(r.player, fx('stealth', { turns: 2 })); r.player.danced = true; }
  compLegendKill();   // Seelenernter und Krone des Kriegsherrn am Gefährten
  specOnKill(r.player, e);   // Signatur-Passive (Rudelband, Seelenernte)
  heroOnKill(e);   // Heldentalente: Blutbad, Flächenbrand, Seuche, Blutgier
  if (setActive('conqueror')) addEffect(r.player, { id: 'conquer', type: 'buff', name: 'Eroberer', turns: 2 });   // Stahl des Eroberers (Set)
  if (tal('soulhunger') && r.player.cls.res.kind === 'mana') gainRes(r.player, 4 * tal('soulhunger'));
  if (tal('dr_innervate') && r.player.cls.res.kind === 'mana') gainRes(r.player, r.player.resMax * 0.04 * tal('dr_innervate'));   // Anregen (Druide)
  if (tal('g_instinct')) r.player.instinctNext = true;   // Jagdinstinkt: der nächste Angriff
  gainXp(xp);
}

// Erfahrung aus Quests, Fallen, Begegnungen: mit denselben Boni wie Kills (Volk, Talente, Pakte, Vermächtnis, Buffs)
const scaledXp = n => Math.max(1, Math.round(n * RUN.player.xpMult * xpBuffMult()));

function gainXp(n) {
  const p = RUN.player;
  p.xp += n;
  while (p.xp >= xpNeeded(p.level)) {
    p.xp -= xpNeeded(p.level);
    p.level++;
    levelUp(p);
  }
}

function levelUp(p) {
  const c = p.cls;
  // Vorher-Werte für die Zuwachs-Zeile im Log (wie im MMO: „Ihr erhaltet …“)
  const before = { hp: p.maxHp, res: p.resMax, armor: p.armor, attrs: Object.fromEntries(ATTR_ORDER.map(k => [k, attrBase(p, k)])) };
  p.maxHp += c.hpPerLvl + ((SPECS[p.spec] && SPECS[p.spec].hpLvl) || 0);   // Wildheit: zusätzliche Gesundheit je Stufe
  for (const k of ATTR_ORDER) p.attrs[k] += c.grow[k];
  refreshAttrs(p);
  rescaleHeirlooms(p);
  p.hp = Math.min(p.maxHp, p.hp + Math.ceil(p.maxHp * 0.3));
  p.atk[1] += 1;   // den übrigen Schadenszuwachs liefern Stärke bzw. Beweglichkeit
  if (p.level % 3 === 0) p.armor += 1;
  if (c.res.perLvl) { p.resMax += c.res.perLvl; p.res += c.res.perLvl; }
  refreshPet();
  const hero = heroLevelUp(p);   // ab Stufe 20 alle 5 Stufen: Heldenwahl statt Talentpunkt, dazu Heldenkraft
  const keyLvl = isKeyLevel(p.level) && keyPool(p).length > 0;   // Stufe 4, 9, 14: Schlüsselwahl statt Talentpunkt
  if (!hero && !keyLvl) p.talentPoints++;   // Talentpunkte: der Talente-Knopf leuchtet (★) – kein Fenster mitten im Kampf
  const gains = [p.maxHp - before.hp ? `+${p.maxHp - before.hp} ${T('Gesundheit')}` : '',
    ...ATTR_ORDER.map(k => (attrBase(p, k) - before.attrs[k] ? `+${attrBase(p, k) - before.attrs[k]} ${ATTRS[k].name}` : '')),
    p.armor - before.armor ? `+${p.armor - before.armor} ${T('Rüstung')}` : '',
    c.res.kind === 'mana' && p.resMax - before.res ? `+${p.resMax - before.res} ${c.res.name}` : ''].filter(Boolean).join(', ');
  if (RUN.headstarting) return;   // Früher Start (Vermächtnis): eine Sammelzeile statt einer je Stufe (newRun)
  log(gains ? T`Ihr habt Stufe ${p.level} erreicht! (${gains})` : T`Ihr habt Stufe ${p.level} erreicht!`, 'epic');
  // Was jetzt zur Wahl steht, sagen Banner und Talente-Knopf – im Log nur der Aufstieg selbst (Heldenkraft steht im Talentfenster)
  Sound.play('level');
  flashCells([0, 1, 2, 3].map(k => ({ x: p.x, y: p.y - k })).filter(c => inBounds(c.x, c.y)), '#ffd100');   // goldene Lichtsäule („Ding!“)
  if (p.level % 5 === 0) chronicle(T`Stufe ${p.level} erreicht`, '#ffd100', 'level');
  floater(p, T`STUFE ${p.level}`, '#ffd100', true);
  const slot = c.abilities.findIndex(id => ABILITIES[id].level === p.level);
  if (slot >= 0) {
    const ab = ABILITIES[c.abilities[slot]];
    log(T`Ihr habt eine neue Fähigkeit erlernt: ${ab.name}.`, 'epic');
    UI.banner(T('Neue Fähigkeit'), !hero && !keyLvl ? `${ab.name} · ${T('+1 Talentpunkt')}` : ab.name);
  } else UI.banner(T`Stufe ${p.level}`, hero ? (heroKind(p.level) === 20 ? T('Heldentalent verfügbar') : T('Heldenweg verfügbar')) : keyLvl ? T('Schlüsseltalent verfügbar') : p.level === SPEC_LEVEL && !p.spec ? T('Spezialisierung verfügbar') : T('+1 Talentpunkt'));
}

// ---------------------------------------------------------------- Bewegung & KI

function stepTo(m, x, y) { if (m.rooted && hasEffect(m, 'stun')) return; m.x = x; m.y = y; }   // festgehalten: kein Schritt

function randomStep(m) {
  const [dx, dy] = RUN.rng.pick(DIRS8);
  if (isFree(m.x + dx, m.y + dy) && !isLava(m.x + dx, m.y + dy)) stepTo(m, m.x + dx, m.y + dy);
}

// Einen Schritt vom Bedroher weg; false, wenn in die Ecke gedrängt
function stepAwayFrom(m, t) {
  let best = null, bestD = cheb(m, t);
  for (const [dx, dy] of DIRS8) {
    const nx = m.x + dx, ny = m.y + dy;
    if (!isFree(nx, ny) || isLava(nx, ny)) continue;
    const d = Math.max(Math.abs(nx - t.x), Math.abs(ny - t.y));
    if (d > bestD) { best = { x: nx, y: ny }; bestD = d; }
  }
  if (best) stepTo(m, best.x, best.y);
  return !!best;
}

// Breitensuche vom Ziel aus; Kreaturen werden beim Suchen ignoriert, beim Schritt nicht.
function pathStep(m, gx, gy) {
  // (Eine je Runde geteilte Entfernungskarte wurde gemessen und verworfen: die vollständige Suche kostet mehr, als das Teilen spart –
  // die meisten Aufrufe haben verschiedene Ziele, und die einzelne Suche bricht am Startfeld ab.)
  const goal = idx(gx, gy), from = idx(m.x, m.y);
  const dist = new Int16Array(MAP_W * MAP_H).fill(-1);
  const q = [goal];
  dist[goal] = 0;
  for (let head = 0; head < q.length; head++) {
    const c = q[head];
    if (c === from) break;
    const cx = c % MAP_W, cy = (c / MAP_W) | 0;
    for (const [dx, dy] of DIRS8) {
      const nx = cx + dx, ny = cy + dy;
      if (!inBounds(nx, ny)) continue;
      const ni = idx(nx, ny);
      // Lava (Glutfeste Tiefe) wird umgangen wie eine Wand – außer das Ziel oder der Start liegt selbst darin
      if (dist[ni] !== -1 || isWall(nx, ny) || (isLava(nx, ny) && ni !== from)) continue;
      if (m.faction === 'hero' && outsideRing(nx, ny) && ni !== from) continue;   // Begleiter bleiben im Kreis (Endboss)
      dist[ni] = dist[c] + 1;
      q.push(ni);
    }
  }
  return pathStepWith(m, gx, gy, dist);
}
function pathStepWith(m, gx, gy, dist) {
  const cur = dist[idx(m.x, m.y)];
  if (cur < 0) return false;
  let best = null, bestD = cur, bestE = Infinity;
  for (const [dx, dy] of DIRS8) {
    const nx = m.x + dx, ny = m.y + dy;
    if (!inBounds(nx, ny) || !isFree(nx, ny)) continue;
    const d = dist[idx(nx, ny)];
    if (d < 0) continue;
    const e = (nx - gx) ** 2 + (ny - gy) ** 2;
    if (d < bestD || (d === bestD && best && e < bestE)) { best = { x: nx, y: ny }; bestD = d; bestE = e; }
  }
  if (!best) return false;
  stepTo(m, best.x, best.y);
  return true;
}

function summonMinions(m, key, n, msg) {
  let count = 0;
  for (let i = 0; i < n; i++) {
    const pos = freeNear(m, 2);
    if (!pos) break;
    const s = makeMonster(MONSTERS[key], pos.x, pos.y);
    s.aware = true; s.xpMult = 0.3; s.summoned = true;   // beschworene Diener erheben sich nicht als Wiedergänger
    RUN.entities.push(s); count++;
  }
  if (count) log(msg || T`${m.name} ruft Diener herbei!`, 'yell');
  return count;
}

// Felder eines telegraphierten Boss-Angriffs
function telegraphCells(m, slam, t) {
  const cells = [];
  if (slam.shape === 'line') {
    const dx = Math.sign(t.x - m.x), dy = Math.sign(t.y - m.y);
    for (let i = 1; i <= slam.len; i++) {
      const x = m.x + dx * i, y = m.y + dy * i;
      if (isWall(x, y)) break;
      cells.push({ x, y });
    }
  } else {
    for (let dy = -slam.r; dy <= slam.r; dy++) for (let dx = -slam.r; dx <= slam.r; dx++) {
      const x = m.x + dx, y = m.y + dy;
      if ((dx || dy) && !isWall(x, y) && hasLos(m, { x, y })) cells.push({ x, y });
    }
  }
  return cells;
}

// Blick: alle Felder in Sichtlinie zum Boss im Umkreis r – Deckung bieten nur Wände und Säulen
function gazeCells(m, r) {
  const cells = [];
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const x = m.x + dx, y = m.y + dy;
    if ((dx || dy) && inBounds(x, y) && !isWall(x, y) && hasLos(m, { x, y })) cells.push({ x, y });
  }
  return cells;
}

function resolveTelegraph(m) {
  const tg = m.telegraph;
  m.telegraph = null;
  flashCells(tg.cells, '#ff4040');
  const name = tg.name || m.data.slam.name;
  const hit = [RUN.player, ...allies()].filter(h => tg.cells.some(c => c.x === h.x && c.y === h.y));
  RUN.floor.slamSeen = true;   // Erfolg „Unberührt“: mindestens ein angekündigter Angriff, keiner davon getroffen
  if (hit.includes(RUN.player)) RUN.floor.slamHit = true;
  if (!hit.length) { log(T`${name} geht ins Leere!`, 'info'); return; }
  for (const h of hit) dealDamage(m, h, tg.dmg, { ability: name, noCrit: true, area: true, color: '#ff4040' });
}

// Boss-Sonderaktionen; true = der Zug ist damit verbraucht
function bossAct(m, t) {
  const d = m.data;
  if (m.telegraph) { resolveTelegraph(m); return true; }
  for (const [i, ph] of (d.phases || []).entries()) {
    m.phasesDone ||= [];
    if (m.phasesDone.includes(i) || m.hp > m.maxHp * ph.at) continue;
    m.phasesDone.push(i);
    if (ph.yell) log(T`${m.name} schreit: „${ph.yell}“`, 'yell');
    floater(m, T`PHASE ${i + 2}`, '#ff8040', true);
    if (ph.summon) summonMinions(m, ph.summon.key, ph.summon.n, T`${m.name} ruft Verstärkung!`);
    if (ph.heal) heal(m, m.maxHp * ph.heal, m.name);
    if (ph.enrage && !m.enraged) { m.enraged = true; m.atk = m.atk.map(v => Math.round(v * 1.5)); }
    if (ph.ward) summonWard(m, ph.ward);
    if (ph.ring) startRing(m);
    return true;
  }
  if (d.slam) {
    m.slamCd = (m.slamCd ?? 2) - 1;
    const reach = d.slam.shape === 'line' ? d.slam.len : d.slam.r + 1;
    if (m.slamCd <= 0 && cheb(m, t) <= reach) {
      m.slamCd = d.slam.cd;
      m.telegraph = { cells: telegraphCells(m, d.slam, t), dmg: roll(m.atk) * d.slam.mult };
      log(T`${m.name} holt aus: ${d.slam.name}! Verlasst die roten Felder!`, 'yell');
      floater(m, '⚠ ' + d.slam.name, '#ff4040', true);
      Sound.play('warn');
      return true;
    }
  }
  if (d.gaze) {
    m.gazeCd = (m.gazeCd ?? 3) - 1;
    if (m.gazeCd <= 0 && cheb(m, t) <= d.gaze.r && hasLos(m, t)) {
      m.gazeCd = d.gaze.cd;
      m.telegraph = { cells: gazeCells(m, d.gaze.r), dmg: roll(m.atk) * d.gaze.mult, name: d.gaze.name };
      log(T`${m.name} richtet den Blick auf Euch: ${d.gaze.name}! Geht hinter einer Säule in Deckung!`, 'yell');
      floater(m, '◉ ' + d.gaze.name, '#ff4040', true);
      Sound.play('warn');
      return true;
    }
  }
  return false;
}

// Schutzwächter: solange er lebt, erleidet sein Boss −80% Schaden (dealDamage) – er ist zäher als ein gewöhnlicher Diener
function summonWard(m, w) {
  const pos = freeNear(m, 3);
  if (!pos) return;
  const s = makeMonster(MONSTERS[w.key], pos.x, pos.y);
  Object.assign(s, { aware: true, xpMult: 0.5, summoned: true, wardFor: m.id, wardName: w.name, name: T(w.name), maxHp: Math.round(s.maxHp * 2.5) });
  s.hp = s.maxHp;
  RUN.entities.push(s);
  addEffect(m, { id: 'warded', type: 'buff', name: 'Geschützt', turns: 1, perm: true });
  log(T`${s.name} schirmt ${m.name} ab – erst den Wächter besiegen!`, 'yell');
  floater(s, '⛨', '#ffd100', true);
}
const isWarded = e => (e.boss || e.miniboss) && RUN.entities.some(w => w.wardFor === e.id && w.hp > 0);

// Schrumpfende Zone (Endboss): Mittelpunkt im Boss-Raum, alle RING_STEP Runden ein Feld enger bis RING_MIN;
// außerhalb kostet jede Runde RING_DMG der max. Gesundheit (tickRing, nach jeder Runde)
const RING_STEP = 3, RING_MIN = 3, RING_DMG = 0.08;
function startRing(m) {
  const room = RUN.map.rooms[RUN.map.rooms.length - 1], c = roomCenter(room);
  RUN.floor.ring = { x: c.x, y: c.y, r: Math.max(room.w, room.h), turn: RUN.turn, boss: m.id };
  log(T('Die Leere zieht sich zusammen – bleibt im hellen Kreis!'), 'yell');
}
function tickRing() {
  const r = RUN, g = r.floor && r.floor.ring;
  if (!g) return;
  if (!r.entities.some(e => e.id === g.boss && e.hp > 0)) { r.floor.ring = null; return; }
  if ((r.turn - g.turn) % RING_STEP === 0 && g.r > RING_MIN) g.r--;
  for (const h of [r.player, ...allies()]) if (cheb(h, g) > g.r) dealDamage(null, h, h.maxHp * RING_DMG, { dot: true, ability: T('Leerenzerfall'), color: '#c060ff' });
}
const outsideRing = (x, y) => { const g = RUN.floor && RUN.floor.ring; return !!g && Math.max(Math.abs(x - g.x), Math.abs(y - g.y)) > g.r; };

// ---------------------------------------------------------------- Bedrohung (wie im MMO)
// Gegner merken sich, wer ihnen Schaden zugefügt bzw. in ihrer Nähe geheilt hat; Tanks (Schutz-Spezialisierungen, Tank-Gefährte,
// spottende Begleittiere) erzeugen doppelte Bedrohung. Ziel ist der Held mit der höchsten Bedrohung, solange er nicht viel weiter
// weg ist als der nächste. Verschwinden löscht die Bedrohung des Helden.
const THREAT_TANK = 2, THREAT_HEAL = 0.5, THREAT_REACH = 3;
const threatMult = h => (h.kind === 'player' ? (h.spec === 'prot' || h.spec === 'protpal' || inBearForm(h) ? THREAT_TANK : 1)
  : h.comp === 'tank' || (h.kind === 'pet' && PET_TYPES[h.petType] && PET_TYPES[h.petType].taunt) ? THREAT_TANK : 1);
function addThreat(m, h, amount) {
  if (!m || m.faction !== 'enemy' || !h || h.faction !== 'hero' || h.kind === 'totem' || !(amount > 0)) return;
  (m.threat ||= {})[h.id] = (m.threat[h.id] || 0) + amount * threatMult(h);
}
// Heilung des Helden: Bedrohung bei allen aufmerksamen Gegnern in der Nähe des Geheilten
function healThreat(target, amount) { for (const m of enemies()) if (m.aware && cheb(m, target) <= 8) addThreat(m, RUN.player, amount * THREAT_HEAL); }
function threatTarget(m, nearest) {
  if (!m.threat) return nearest;
  let best = nearest, top = m.threat[nearest.id] || 0;
  for (const h of [RUN.player, ...allies().filter(a => a.kind !== 'totem')]) {
    if (h.hp <= 0 || cheb(m, h) > cheb(m, nearest) + THREAT_REACH) continue;
    const v = m.threat[h.id] || 0;
    if (v > top * 1.1) { best = h; top = v; }
  }
  return best;
}

function monsterAct(m) {
  if (m.noAct) return;   // Trainingspuppe (Dev-Modus)
  if (m.kind === 'totem') return totemAct(m);
  if (m.faction === 'hero') return petAct(m);
  const r = RUN, p = r.player, d = m.data;
  if (m.spellCd > 0) m.spellCd--;
  if (!m.aware) { m.telegraph = null; if (r.rng.chance(0.2)) randomStep(m); return; }   // angekündigte Felder verfallen (neue Vorwarnung beim Wiederentdecken)

  // Ziel: der nächste Held (Spieler, Wolf oder Söldner) – bei Gleichstand der Spieler
  let t = p;
  for (const a of allies()) if (cheb(m, a) < cheb(m, t)) t = a;
  t = threatTarget(m, t);   // … außer jemand anderes hat deutlich mehr Bedrohung erzeugt
  // Ein Tank in der Nähe zieht die Aufmerksamkeit auf sich
  // (Herausforderung durch den Befehl „Jetzt!“ wirkt bis 4 Felder, solange der Schildwall hält)
  // Bär und Leerwandler (taunt) wirken ebenso wie ein Tank
  const taunts = a => a.comp === 'tank' || (a.kind === 'pet' && PET_TYPES[a.petType] && PET_TYPES[a.petType].taunt);
  const tank = allies().find(a => taunts(a) && (cheb(m, a) <= 2 || (m.taunted === a.id && (hasEffect(a, 'shieldwall') || hasEffect(a, 'roar')) && cheb(m, a) <= 4)));
  if (tank) t = tank;
  m.tgt = t.id;   // Ziel des Ziels (Zielrahmen)
  const dist = cheb(m, t);

  // In Furcht: nur fliehen (auch Explodierende schwellen dann nicht an und explodieren nicht)
  if (hasEffect(m, 'fear')) { if (!stepAwayFrom(m, p)) randomStep(m); return; }
  // Explodierende: neben dem Ziel anschwellen, im nächsten Zug explodieren – wer wegläuft, entkommt
  if (d.explode) {
    if (m.primed) {
      flashCells(DIRS8.map(([dx, dy]) => ({ x: m.x + dx, y: m.y + dy })), m.color);
      log(T`${m.name} explodiert!`, 'yell');
      for (const h of [p, ...allies()]) if (cheb(m, h) <= 1) dealDamage(m, h, roll(d.explode.dmg) * atkScale(m), { ability: d.explode.name, noCrit: true, area: true });
      m.selfDestruct = true;   // kein Sieg des Helden: keine Beute, Heilung, Quests oder Erfolge
      if (m.hp > 0) kill(m);
      return;
    }
    if (dist <= 1) { m.primed = true; floater(m, T('schwillt an!'), '#ff5050', true); log(T`${m.name} schwillt bedrohlich an – weg da!`, 'yell'); return; }
  }

  // Fliehende geben nach einigen Runden auf und kehren in den Kampf zurück (nur einmal)
  if (d.flee && !isBossLike(m) && !m.fleeDone && m.hp < m.maxHp * ENEMY_LOW_HP) {
    if (m.fleeing === undefined) { m.fleeing = 0; log(T`${m.name} flieht!`, 'info'); floater(m, T('flieht!'), '#ffe14a', true); }
    if (++m.fleeing > FLEE_TURNS) {
      m.fleeDone = true;
      log(T`${m.name} fasst neuen Mut und kehrt zurück!`, 'bad');
    } else if (stepAwayFrom(m, t)) return;
  }

  if (hasElite(m, 'blinking') && dist > 2 && !m.rooted && r.rng.chance(0.25)) {
    const pos = freeAdjacent(t);
    if (pos) { flashLine(m, pos, '#c080ff'); stepTo(m, pos.x, pos.y); log(T`${m.name} teleportiert sich heran!`, 'bad'); return; }
  }

  if (d.enrage && !m.enraged && m.hp < m.maxHp * ENEMY_LOW_HP) {
    m.enraged = true;
    m.atk = m.atk.map(v => Math.round(v * 1.5));
    log(T`${m.name} gerät in Raserei!`, 'yell');
    floater(m, T('RASEREI'), '#ff3030', true);
  }
  if ((m.boss || m.miniboss) && bossAct(m, t)) return;   // Mini-Bosse: angekündigter Angriff wie bei Bossen

  if (d.summon) {
    m.summonCd = (m.summonCd ?? 3) - 1;
    if (m.summonCd <= 0) {
      m.summonCd = d.summon.cd;
      if (summonMinions(m, d.summon.key, d.summon.n)) return;
    }
  }

  // Heiler: den verletztesten Verbündeten in Reichweite heilen
  if (d.heal) {
    m.healCd = (m.healCd ?? 1) - 1;
    if (m.healCd <= 0) {
      const hurt = enemies().filter(e => e.hp < e.maxHp * 0.7 && cheb(e, m) <= d.heal.range && hasLos(m, e))
        .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      if (hurt) {
        m.healCd = d.heal.cd;
        flashLine(m, hurt, '#80ff80');
        heal(hurt, d.heal.amount * m.scale, m.name);
        return;
      }
    }
  }

  // Laufender Zauber (eine Runde Zauberzeit): wirkt jetzt, wenn das Ziel noch in Sicht und Reichweite ist
  if (m.casting) {
    m.casting = null;
    if (d.spell && dist <= d.spell.range + 1 && hasLos(m, t)) {
      flashLine(m, t, d.spell.color);
      const dmg = dealDamage(m, t, roll(d.spell.dmg) * atkScale(m), { ability: d.spell.name, noCrit: true });
      if (d.spell.slow && dmg > 0 && t.hp > 0) addEffect(t, fx('slow', { turns: d.spell.slow }));
      return;
    }
  }
  if (d.spell && m.spellCd <= 0 && dist > 1 && dist <= d.spell.range && hasLos(m, t)) {
    m.spellCd = d.spell.cd;
    // Normale Gegner beginnen zu zaubern (Zauberleiste) – Betäuben oder Furcht unterbricht, Deckung lässt ihn ins Leere gehen
    if (!isBossLike(m)) { m.casting = true; floater(m, '…', d.spell.color); return; }
    flashLine(m, t, d.spell.color);
    const dmg = dealDamage(m, t, roll(d.spell.dmg) * atkScale(m), { ability: d.spell.name, noCrit: true });
    if (d.spell.slow && dmg > 0 && t.hp > 0) addEffect(t, fx('slow', { turns: d.spell.slow }));
    return;
  }
  if (dist <= 1) { meleeAttack(m, t); return; }
  pathStep(m, t.x, t.y);
}

// ---------------------------------------------------------------- Totems (Schamane)
// Unbewegliche Helfer der Heldenseite: wirken jede Runde (totemAct), verschwinden nach turns Runden, bei Zerstörung oder
// beim Ebenenwechsel. Von jeder Art steht höchstens eines – ein neues ersetzt das alte. Name = Name der Fähigkeit (übersetzt).
const TOTEM_TYPES = {
  searing:       { color: '#ff7040', turns: 8 },
  healingstream: { color: '#60d0ff', turns: 8 },
  earthbind:     { color: '#c8a060', turns: 6 },
};
const totems = () => RUN.entities.filter(e => e.kind === 'totem' && e.hp > 0);
const totemTurns = (p, type) => (TOTEM_TYPES[type].turns + 2 * tal('totemfocus') + (p.spec === 'enhance' ? 3 : 0)) * (type === 'healingstream' && tal('h_cloudburst') ? 2 : 1);   // Wolkenbruch

// Gibt einen Fehlertext zurück oder nichts bei Erfolg (Rückgabe der Fähigkeit)
function placeTotem(p, type) {
  const r = RUN, def = TOTEM_TYPES[type];
  const old = totems().find(e => e.totem === type);
  if (old) r.entities = r.entities.filter(e => e !== old);
  const pos = freeAdjacent(p);
  if (!pos) { if (old) r.entities.push(old); return T('Kein Platz für ein Totem.'); }
  const hp = Math.round((5 + 2 * p.level) * (1 + 0.5 * tal('totemguard'))), turns = totemTurns(p, type);
  r.entities.push({ id: r.nextId++, kind: 'totem', totem: type, faction: 'hero', name: ABILITIES[type].name, glyph: 'Ψ', color: def.color,
    x: pos.x, y: pos.y, hp, maxHp: hp, atk: [0, 0], armor: 0, speed: 100, crit: 0, energy: 0, effects: [], data: {}, regenAcc: 0, ttl: turns, ttlMax: turns });
  r.stats.totems = (r.stats.totems || 0) + 1;
  Meta.count('totems');
  flashCells([pos], def.color);
  log(T`Ihr stellt ${ABILITIES[type].name} auf (${turns} Runden).`, 'heal');
}

function totemAct(m) {
  const r = RUN, p = r.player, col = TOTEM_TYPES[m.totem].color;
  if (m.totem === 'searing') for (let shot = 0; shot < 1 + tal('h_embers'); shot++) {   // Glutgeister (Heldentalent): zwei bzw. drei Schüsse
    const t = enemies().filter(e => cheb(e, m) <= 4 && hasLos(m, e)).sort((a, b) => cheb(a, m) - cheb(b, m))[0];
    if (t) {
      flashLine(m, t, col);
      const dmg = 2 + p.level / 2 + p.spell / 3 + 2 * tal('glowtotem');
      dealDamage(p, t, dmg, { ability: m.name, color: '#ff9060', noCrit: true, proc: true });
      if (tal('firenova')) for (const e of enemies().filter(e => e !== t && e.hp > 0 && cheb(e, t) <= 1))
        dealDamage(p, e, dmg * 0.5, { ability: TALENTS.firenova.name, color: '#ff9060', noCrit: true, proc: true });
    }
  } else if (m.totem === 'healingstream') {
    const amount = (2 + p.level / 3 + p.spell / 4) * (1 + 0.2 * tal('sh_stream')) * (p.spec === 'restosham' ? 1.5 : 1) * (tal('h_cloudburst') >= 2 ? 1.5 : 1);   // Heilende Strömung, Gezeitenwoge, Wolkenbruch
    for (const h of [p, ...allies().filter(a => a.kind !== 'totem')]) if (h.hp > 0 && h.hp < h.maxHp && cheb(h, m) <= 3) heal(h, amount, m.name, true);
    if (tal('manatide') && cheb(p, m) <= 3) gainRes(p, 2);
  } else if (m.totem === 'earthbind') {
    for (const e of enemies()) if (cheb(e, m) <= 3) addEffect(e, fx('slow', { turns: 2 }));
  }
  if (--m.ttl <= 0 && m.hp > 0) {
    r.entities = r.entities.filter(e => e !== m);
    log(T`${m.name} zerfällt.`, 'info');
  }
}

// KI für Wolf und Söldner: aktuelles Ziel des Spielers oder den nächsten bemerkenden Gegner angreifen, sonst folgen
function petAct(m) {
  const r = RUN, p = r.player, tg = r.target;
  if (m.comp === 'heal' && companionHeal(m)) return;
  // Befehl: attack (Ziel & Gegner in der Nähe) · follow (nur Gegner direkt neben Euch) · passive (kämpft nicht)
  const order = m.order || 'attack';
  let t = null;
  // Gegner in Frostnova oder Wucherwurzeln (endet bei Schaden) nur angreifen, wenn es kein anderes Ziel gibt
  const free = e => !e.effects.some(f => f.breakOnDamage);
  const near = range => enemies().filter(e => e.aware && canSee(e) && cheb(e, p) <= range).sort((a, b) => cheb(a, m) - cheb(b, m));
  if (order === 'attack') {
    const tgOk = tg && tg.hp > 0 && tg.aware && cheb(tg, m) <= 8, c = near(6);
    t = (tgOk && free(tg) ? tg : null) || c.find(free) || (tgOk ? tg : c[0]) || null;
  } else if (order === 'follow') {
    const c = near(1);
    t = c.find(free) || c[0] || null;
  }
  // Begleittiere: eigene Fähigkeit (Reißen, Knurren, Sturzflug, Leerenschild)
  if (m.kind === 'pet' && (order !== 'passive' || m.petType === 'voidwalker') && petAbility(m, t)) return;
  // Magierin und Priester kämpfen aus der Distanz
  if (t && COMPANIONS[m.comp] && COMPANIONS[m.comp].spell && cheb(m, t) <= 6 && hasLos(m, t)) return companionCast(m, t);
  if (t) { if (cheb(m, t) <= 1) meleeAttack(m, t); else if (!pathStep(m, t.x, t.y)) petSqueezePast(m, t); return; }
  if (cheb(m, p) > 2) pathStep(m, p.x, p.y);
  else if (r.rng.chance(0.15)) randomStep(m);
}

// Begleittier im Gang: Versperrt der Held den einzigen Weg zum Ziel, drängt sich das Tier an ihm vorbei (Platztausch, kostet
// den Zug des Tiers) – sonst wartete es den ganzen Kampf hinter dem Helden (Messung 2026-12-05: Wolf-Jäger −16 Punkte).
// Nur Begleittiere (Jäger, Hexenmeister kämpfen auf Distanz) und nur, wenn der Held selbst am Ziel steht (sonst bringt der
// Tausch nichts, z. B. Gefährte vorn im Gang); höchstens alle 4 Runden (kein Hin und Her, wenn der Held wieder nach vorn geht);
// nicht, wenn der Held betäubt/festgehalten ist oder das Feld des Tiers Lava oder eine Falle trägt.
const PET_SQUEEZE_CD = 4;
function petSqueezePast(m, t) {
  const r = RUN, p = r.player;
  if (m.kind !== 'pet' || cheb(m, p) !== 1 || cheb(p, t) !== 1 || cheb(m, t) <= 1) return false;
  if (r.turn - (m.squeezeAt ?? -99) < PET_SQUEEZE_CD) return false;
  if (hasEffect(p, 'stun') || hasEffect(p, 'root') || p.rooted || isLava(m.x, m.y)) return false;
  if (r.items.some(it => it.type === 'trap' && it.x === m.x && it.y === m.y)) return false;
  // Nur, wenn wirklich kein freies Feld näher ans Ziel führt (pathStep ist schon gescheitert) und der Weg über den Helden geht
  const mx = m.x, my = m.y;
  m.x = p.x; m.y = p.y; p.x = mx; p.y = my; m.squeezeAt = r.turn;
  log(T`${m.name} drängt sich an Euch vorbei.`, 'info');
  return true;
}

// Außerhalb des Kampfes: Grundregeneration + Willenskraft; im Kampf nur ein Teil der Willenskraft
// Verzauberung „Lebenskraft“ wirkt immer voll
function regen(e, combat, calm = CALM_TURNS) {
  // Mantel der Sternenwacht (legendär): 1% der max. Gesundheit pro Runde, auch im Kampf
  const star = legendOn(e, 'starwatch') ? e.maxHp * 0.01 : 0;   // Held oder Gefährte
  const spirit = e.hpRegen || 0, vit = (e.kind === 'player' ? vitalityRegen() : 0) + star;
  if (e.hp >= e.maxHp || (combat && !spirit && !vit)) { e.regenAcc = 0; return; }
  const vamp = e.kind === 'player' && !combat && pactOn('vampire') ? 0.5 : 1;   // Vampirhunger (Pakt)
  // regenMult (Troll, Druiden-Meisterschaft) gilt auch für die Grundregeneration – Willenskraft ist schon eingerechnet (stats.js)
  // Erholungsgrenze: die schnelle Erholung trägt den Helden nur bis OOC_CAP – darüber langsam (Proviant, Tränke, Taverne)
  const fast = calm >= CALM_TURNS && (e.kind !== 'player' || e.hp < e.maxHp * OOC_CAP);
  e.regenAcc += ((combat ? spirit * ATTR_RULES.combatRegen : e.maxHp / (fast ? OOC_REGEN : OOC_SLOW) * (e.regenMult || 1) + spirit) + vit) * vamp;
  while (e.regenAcc >= 1 && e.hp < e.maxHp) { e.hp++; e.regenAcc--; }
}

// ---------------------------------------------------------------- Rundenablauf

function endTurn() {
  const r = RUN, p = r.player;
  if (r.over) return afterTurn();
  r.turn++;
  refreshSets(p);   // Set-Boni nach jedem Anlegen/Ablegen nachführen
  // Reiseproviant („Proviant“): im Kampf 1% je Runde bis zum Ende der Ebene (kein Trank: Trank-Abzüge gelten nicht)
  if (hasEffect(p, 'food') && inCombat()) heal(p, Math.max(1, p.maxHp * 0.01), '', true);
  tickFirewall();
  tickConsecration();

  for (const k in p.cds) if (--p.cds[k] <= 0) delete p.cds[k];
  if (p.furyCd > 0) p.furyCd--;   // Kampfeswut-Sperre (specs.js)
  if (r.ally && r.ally.burstCd > 0) r.ally.burstCd--;   // „Jetzt!“ des Gefährten: in Runden wie Eure Abklingzeiten (nicht je Aktion)
  const combat = inCombat(), rs = p.cls.res;
  if (p.resRegen) gainRes(p, p.resRegen * (combat ? 1 : (rs.oocMult || 1)) * (enchantItem('focus') ? 1.2 : 1));
  if (rs.decay && !combat) gainRes(p, -rs.decay);
  if (inCatForm(p)) gainEnergy(p, CAT_ENERGY.regen * (combat ? 1 : CAT_ENERGY.ooc) * (enchantItem('focus') ? 1.2 : 1));   // Katzengestalt: Energie (Fokussierung wie bei der Klassenressource)
  if (inBearForm(p) && !combat) gainRage(p, -BEAR_RAGE.decay);   // Bärengestalt: Wut verfällt
  r.calm = combat ? 0 : (r.calm || 0) + 1;   // ruhige Runden in Folge: danach schnelle Erholung
  regen(p, combat, r.calm);
  for (const a of allies()) regen(a, combat, r.calm);
  tickEffects(p);
  if (r.over) return afterTurn();
  tickRooms();   // besondere Räume: Wasser verlangsamt, neu betretene Räume melden
  tickZone();    // Zonen-Regel: Lava-Schaden, Wiedergänger
  tickRing();    // Endboss: schrumpfende Zone
  if (r.over) return afterTurn();

  computeFov();
  updateAwareness();

  // Verlangsamt handeln die Gegner doppelt so oft, mit Eile nur halb so oft
  const pace = (hasEffect(p, 'slow') ? 2 : 1) * (hasEffect(p, 'haste') ? 0.9 : 1);
  // Tempo: im Kampf Chance auf eine Extraaktion – die Gegner setzen diese Runde aus (nie zweimal hintereinander)
  const extra = combat && !r.hasteLast && rawHaste(p) > 0 && r.rng.chance(effHaste(p));
  r.hasteLast = extra;
  if (extra) { floater(p, T('Tempo!'), '#ffd040'); r.stats.hasteProcs = (r.stats.hasteProcs || 0) + 1; }
  r.enemyPhase = true;   // Effekte, die jetzt auf Euch entstehen, laufen ab dem nächsten Zug (siehe addEffect)
  try {   // finally: auch nach einem Fehler nicht in der Gegnerphase hängen bleiben
    for (const m of r.entities.slice()) {
      if (m === p || m.hp <= 0 || m.faction === 'neutral') continue;
      if (m.revealed > 0) m.revealed--;
      const st = getEffect(m, 'stun');
      if (st && !st.root) { m.energy = 0; if (!(extra && m.faction === 'enemy')) tickEffects(m); continue; }
      m.rooted = !!st;   // festgehalten (Frostnova, Wucherwurzeln): handelt, bewegt sich aber nicht (stepTo)
      if (!(extra && m.faction === 'enemy')) {
        m.energy += (hasEffect(m, 'slow') ? m.speed / 2 : m.speed) * (m.faction === 'enemy' ? pace : 1);
        while (m.energy >= 100 && m.hp > 0 && !r.over) { m.energy -= 100; monsterAct(m); }
      }
      // Regenerierend (Elite): 4% je Runde, unter Beschuss (Schaden in der letzten Runde) nur 1% – Tödliche Wunden halbiert
      // (sonst wird ein durch „Anstachelnd“ aufgeblähter Elite-Gegner unbesiegbar)
      if (m.hp > 0 && hasElite(m, 'regen')) {
        const pct = (m.hitTurn >= RUN.turn - 1 ? 0.01 : 0.04) * (hasEffect(m, 'mortal') ? 0.5 : 1);
        m.hp = Math.min(m.maxHp, m.hp + Math.ceil(m.maxHp * pct));
      }
      if (m.hp > 0 && !(extra && m.faction === 'enemy')) tickEffects(m);   // Extraaktion: Gegner setzen aus, ihre Effekte auch
      if (r.over) break;
    }
  } finally { r.enemyPhase = false; }

  tickTrial();
  computeFov();
  updateAwareness();
  validateTarget();
  noticeSecrets();   // Anzeichen versteckter Fallen und Geheimtüren (modes.js)
  afterTurn();
}

// Endboss besiegt: die Wahl erscheint, sobald seine Truhe offen ist (oder sofort, force: an der Treppe)
function victoryCheck(force = false) {
  const r = RUN;
  if (!r || !r.victoryPending || r.mode.endless || r.over || G.overlay) return;
  if (!force && r.items.some(it => it.type === 'chest' && it.boss)) return;
  UI.victory();
}

function afterTurn() {
  const r = RUN;
  r.dirty = true;
  recordTurn();
  pruneHotbar(r.player);
  Codex.observe();
  Meta.check();
  if (!r.batch) UI.refresh();
  if (r.pactOffer && !r.batch && !r.over) UI.offerPact();   // öffnet sich, sobald kein anderes Fenster offen ist
  if (r.pendingSwap.length && !r.batch && !r.over) UI.checkPending();
  if (!r.batch) victoryCheck();
  if (r.over && !r.deathShown) {
    r.deathShown = true;
    const outcome = r.stats.won ? 'win' : 'dead';   // nach dem Sieg (Unendlich-Modus) zählt auch der Tod als Sieg
    Meta.endRun(outcome);
    Save.clear();
    UI.refresh();
    setTimeout(() => { if (RUN === r) UI.showDeath(outcome); }, 900);   // nur, wenn der Run noch aktuell ist (z. B. nicht nach einer Bot-Messung)
  } else if (!r.batch && !r.over && !r.headless) Save.store();
}

// ---------------------------------------------------------------- Spieleraktionen

// Betäubt (auch eingefroren): jede Aktion im Spiel verstreicht – Bewegen, Fähigkeiten, Tränke, Vorräte, Treppe
function playerStunned() {
  if (!hasEffect(RUN.player, 'stun')) return false;
  log(T('Ihr seid betäubt!'), 'bad');
  endTurn();
  return true;
}

function playerMove(dx, dy) {
  const r = RUN, p = r.player;
  if (r.over || playerStunned()) return;
  const nx = p.x + dx, ny = p.y + dy;
  const e = entityAt(nx, ny);
  if (e && e.faction === 'enemy') {
    r.target = e;
    p.danced = false;
    meleeAttack(p, e);
    if (!p.danced) removeEffect(p, 'stealth');   // Schattentanz: aus einem Kill mit diesem Schlag bleibt sie
    return endTurn();
  }
  if (e && e.kind === 'npc') {
    p.lastDir = [dx, dy];
    if (e.role === 'prisoner') return UI.openEvent(e);
    if (e.role === 'artisan') return UI.openArtisan(e);
    if (e.role === 'tavern') return UI.openTavern(e);
    if (e.role === 'fisher') return UI.openFisher(e);
    return UI.openShop(e);
  }
  if (e && e.kind === 'totem') return;   // Totems stehen fest – drumherum gehen
  if (e && e.faction === 'hero') {
    stepTo(e, p.x, p.y);   // mit Begleitern den Platz tauschen
  } else if (isWall(nx, ny)) return;
  stepTo(p, nx, ny);
  p.lastDir = [dx, dy];
  pickupItems();
  searchAround(true);   // im Vorbeigehen suchen (Spürsinn: weiter)
  if (tileAt(nx, ny) === TILE.STAIRS)
    log(r.stairsSealed ? T`Die Treppe ist versiegelt, solange ${r.bossName} lebt.` : T('Eine Treppe führt in die Tiefe.'), 'info');
  endTurn();
}

// Warten sucht nebenbei die Umgebung nach Fallen und Geheimtüren ab
function playerWait() {
  if (RUN.over) return;
  searchAround();
  endTurn();
}

// Fähigkeiten des Spielers: die vier der Klasse, ab der Spezialisierung eine fünfte (specs.js)
const abilityList = p => (inCatForm(p) ? [...CAT_ABILITIES, 'catform'] : inBearForm(p) ? [...BEAR_ABILITIES, 'bearform'] : p.spec && SPECS[p.spec] ? [...p.cls.abilities, SPECS[p.spec].ability] : p.cls.abilities);

function useAbility(slot) {
  const r = RUN, p = r.player;
  if (r.over) return;
  const id = abilityList(p)[slot];
  if (!id) return;
  const ab = ABILITIES[id];
  const err = abilityBlocker(ab, id);
  if (err) return UI.error(err);
  const iced = id === 'blink' && (getEffect(p, 'stun') || {}).name === 'Eingefroren';   // Blinzeln befreit aus dem Eis (wie im MMO)
  if (!iced && playerStunned()) return;
  const t = ab.target === 'enemy' ? r.target : null;
  // Kosten und Abklingzeit vor der Wirkung: Erstattungen und Procs währenddessen kommen dazu (statt an der vollen Leiste
  // zu verpuffen), Verkürzungen durch Krit oder Kill treffen auch diese Fähigkeit; ein Freizaubern aus dieser Wirkung gilt dem nächsten Zauber
  const pool = abPool(ab), cost = abilityCost(p, ab), cc = getEffect(p, 'clearcast'), cd = abilityStat(id, 'cd');   // cd inkl. Sanduhr, Zeitraffer, Raserei
  p[pool] -= cost;   // Mana/Wut/… bzw. Energie (Katzengestalt)
  if (cd > 0) p.cds[id] = cd + 1;
  p.danced = false;   // Schattentanz: Verstohlenheit aus einem Kill in dieser Aktion (kill)
  // Talent-Schulen: laufende Fähigkeit (Fläche), getroffene Gegner (Fläche 9), kostenloser Zauber (Klarheit 9)
  r.curAb = ab; r.abHits = new Set(); r.ccBoost = !!cc && ab.cost > 0 && !ab.res;
  const fail = ab.use(p, t);
  const hits = r.abHits.size;
  r.curAb = null; r.abHits = null; r.ccBoost = false;
  if (typeof fail === 'string') { p[pool] += cost; delete p.cds[id]; return UI.error(fail); }
  if (sch('aoe', 9) && hits >= 3 && p.cds[id] > 1) p.cds[id]--;
  if (ab.cost > 0 && (sch('free', 6) || tal('g_focus')) && r.rng.chance((sch('free', 6) ? 0.1 : 0) + 0.05 * tal('g_focus'))) grantClearcast(p);   // Klarheit 6 · Sammlung (Talent)
  if (abilitySchool(ab.name) || CAST_SOUND.includes(id)) Sound.play('cast');
  // Omen der Klarheit (Druide): ein Freizaubern wird verbraucht oder kann entstehen
  // (nur Fähigkeiten mit Kosten aus der Klassenressource – nicht der kostenlose Gestaltwechsel, nicht Energie)
  const spell = ab.cost > 0 && !ab.res;
  if (spell && cc) {
    if (getEffect(p, 'clearcast') === cc && !cc.fresh) removeEffect(p, 'clearcast');
    if (tal('c_fervor')) addEffect(p, { id: 'shield', type: 'shield', name: TALENTS.c_fervor.name, amount: Math.round(p.maxHp * 0.06) + ((getEffect(p, 'shield') || {}).amount || 0), turns: 6 });   // Inbrunst (Kombi)
  }
  else if (ab.res === 'energy' && ab.cost > 0 && tal('omen') && r.rng.chance(0.2)) { gainEnergy(p, abilityBaseCost(p, ab)); floater(p, T('Freizaubern'), '#80ff80'); }   // Omen in Katzengestalt: Energie zurück
  else if (spell && tal('omen') && r.rng.chance(0.2)) {
    addEffect(p, fx('clearcast', { turns: 10 }));
    floater(p, T('Freizaubern'), '#80ff80');
  }
  // Blinzelschlag (Magier) und Lichtflut (Priester): danach ein Freizaubern
  if (id === 'kidney' && tal('r_recovery')) gainRes(p, 10 * tal('r_recovery'));   // Schnelle Erholung (Schurke)
  if ((id === 'blink' && tal('m_blinkstrike')) || (id === 'flash' && tal('pr_surge') && r.rng.chance(0.25))) grantClearcast(p);
  specOnAbility(p, id);   // Heldentalente der Spezialisierungen (Hervorrufung, Vorbedacht, Mungobiss, Geliehene Zeit)
  // Fingerfertigkeit (Verzauberung, Hände): manchmal keine Abklingzeit
  if (cd > 0 && enchantItem('deft') && r.rng.chance(0.1)) { delete p.cds[id]; floater(p, ENCHANTS.deft.name, ENCHANTS.deft.color); }
  if (!ab.keepStealth && !p.danced) removeEffect(p, 'stealth');
  endTurn();
}

// Zauber ohne Schadensart, die trotzdem „gewirkt“ klingen (Heilungen, Schilde, Teleport)
const CAST_SOUND = ['flash', 'holylight', 'regrowth', 'renew', 'rejuv', 'pws', 'divineshield', 'blink', 'healingstream', 'earthbind', 'fearbolt', 'scream', 'riptide', 'frenzied'];
// Aus welchem Vorrat eine Fähigkeit zahlt: Energie (Katzengestalt), Wut (Bärengestalt) oder die Klassenressource
const abPool = ab => (ab.res === 'energy' ? 'energy' : ab.res === 'rage' ? 'rage' : 'res');
const abPoolName = (p, ab) => (ab.res === 'energy' ? T('Energie') : ab.res === 'rage' ? T('Wut') : p.cls.res.name);
// Kosten einer Fähigkeit – ein Freizaubern (Omen der Klarheit) macht sie kostenlos
// Sparsamkeit (Talent) und Herz des Sturms (legendär)
// Zeitraffer (Heldenweg), Gewirk des Sternenrufers (Set), Ungeduld (Pakt), Innerer Fokus (Priester), Natürliche Ruhe (Druide)
const abilityBaseCost = (p, ab) => Math.round(ab.cost * (1 - 0.1 * tal('thrift')) * (legendItem('tempest') ? 0.8 : 1) * (tal('p_time') ? 1.3 : 1)
  * ([1, 0.7, 0.5][tal('p_arcane')]) * (tal('m_arcpower') ? 1.2 : 1) * (setActive('starcaller') ? 0.9 : 1) * (pactOn('frenzy') ? 1.2 : 1)
  * (1 - t3('free', 0.15)) * (1 - 0.05 * tal('pr_focus') - 0.04 * tal('dr_serenity')));
const abilityCost = (p, ab) => (!ab.res && hasEffect(p, 'clearcast') ? 0 : abilityBaseCost(p, ab));

// Warum kann die Fähigkeit gerade nicht eingesetzt werden? null = bereit, sonst { code, text }
function abilityProblem(ab, id) {
  const r = RUN, p = r.player;
  if (ab.level && p.level < ab.level) return { code: 'level', text: T`Benötigt Stufe ${ab.level}.` };
  if (p.cds[id]) return { code: 'cd', text: T('Fähigkeit ist noch nicht bereit.') };
  if ((p[abPool(ab)] || 0) < abilityCost(p, ab)) return { code: 'res', text: T`Nicht genug ${abPoolName(p, ab)}.` };
  if (ab.target === 'enemy') {
    const t = r.target;
    if (!t || t.hp <= 0 || !canSee(t)) return { code: 'target', text: T('Ihr habt kein Ziel.') };
    const d = cheb(p, t);
    if (d > abilityStat(id, 'range')) return { code: 'range', text: T('Außer Reichweite.') };
    if (ab.minRange && d < ab.minRange) return { code: 'range', text: T('Ziel ist zu nah.') };
  }
  return null;
}

function abilityBlocker(ab, id) {
  const pr = abilityProblem(ab, id);
  return pr ? pr.text : null;
}

function usePotion(type) {
  const r = RUN, p = r.player;
  if (r.over) return;
  if (type === 'mana' && p.cls.res.kind !== 'mana') return UI.error(T('Ihr nutzt kein Mana.'));
  if (!p.potions[type]) return UI.error(T`Nichts mehr vorrätig: ${potionName(type)}.`);
  if (playerStunned()) return;
  if (p.cds.potion) return UI.error(T('Gegenstand ist noch nicht bereit.'));
  if (type === 'heal') {
    const cleansable = recipeRank('cleanse') && p.effects.some(e => e.type === 'dot' || e.type === 'slow');
    if (p.hp >= p.maxHp && !cleansable) return UI.error(T('Ihr habt bereits volle Gesundheit.'));
    heal(p, potionPower('heal'), potionName('heal'));
    // Reinigende Rezeptur (Alchemist): alle Schäden über Zeit und Verlangsamungen enden
    if (recipeRank('cleanse')) p.effects = p.effects.filter(e => e.type !== 'dot' && e.type !== 'slow');
  } else {
    if (p.res >= p.resMax) return UI.error(T('Euer Mana ist bereits voll.'));
    const n = Math.round(Math.min(p.resMax - p.res, potionPower('mana')));
    gainRes(p, n);
    floater(p, '+' + n, '#6aa8ff');
    log(T`${potionName('mana')} stellt ${n} Mana wieder her.`, 'heal');
  }
  p.potions[type]--;
  Sound.play('potion');
  r.stats.potionsFloor++;
  r.stats.potionsUsed = (r.stats.potionsUsed || 0) + 1;
  p.cds.potion = potionCooldown() + 1;
  endTurn();
}

// Ab diesem Anteil an der maximalen Gesundheit warnen Hinweise und Tutorial
const LOW_HP = EXECUTE_HP;

function potionPower(type) {
  // Ränge beim Alchemisten: je +20%
  const p = RUN.player, mult = (1 + 0.3 * tal('alchemy')) * (type === 'heal' ? p.potionMult : 1) * (1 + POTION_RANK_BONUS * potionRank(type));
  return Math.round((type === 'heal' ? p.maxHp * 0.4 + 5 : p.resMax * 0.5) * mult * potionWeak(type));
}
// Abzüge auf Heiltränke: Lebensdurst (Heldenweg), Blutschwur (Pakt) –
// zusammen höchstens auf 40%, Tränke bleiben immer spürbar
const potionWeak = (type = 'heal') => Math.max(0.4, (type === 'heal' && tal('p_thirst') ? 0.5 : 1) * (type === 'heal' && pactOn('blood') ? 0.7 : 1));
const potionCooldown = () => Math.max(1, 7 - 2 * tal('alchemy') - (enchantItem('swift') ? 2 : 0) - recipeRank('quick'));   // Schnellbrauerei (Alchemist)

// ---------------------------------------------------------------- Talente

// Bietet 3 verschiedene erlernbare Talente an; Klassentalente doppelt so wahrscheinlich.
// Talent-Schulen: Talente aus Schulen, in denen Ihr schon Ränge habt, doppelt so wahrscheinlich – eine Karte stammt immer aus einer
// noch unberührten Schule („Verlockung“). Kombi-Talente erst ab 3 Rängen in beiden Schulen.
function rollTalentChoices() {
  const p = RUN.player, ranks = schoolRanks(p);
  const pool = Object.keys(TALENTS).filter(id => {
    const t = TALENTS[id];
    return !t.hero && !t.key && (!t.cls || t.cls === p.cls.id) && (p.talents[id] || 0) < t.max && talentUsable(p, t) && comboOpen(p, t);   // Schlüsseltalente: eigene Wahl · Fähigkeit muss vorhanden sein
  });
  const known = t => !!(t.sch && t.sch.some(s => ranks[s]));
  const fresh = id => { const t = TALENTS[id]; return !!(t.sch && t.sch.every(s => !ranks[s])); };
  // Reine Wertetalente (nur apply): ab 4 erlernten Rängen halb so oft – damit die Wahl nicht nur aus Füllern besteht
  const isStat = t => t.apply && !t.boost && !t.mods && !t.pet;
  const statRanks = Object.entries(p.talents).filter(([id]) => TALENTS[id] && !TALENTS[id].hero && isStat(TALENTS[id])).reduce((s, [, n]) => s + n, 0);
  const weight = id => { const t = TALENTS[id]; return (t.w ?? (t.cls ? 2 : 1)) * (isStat(t) && statRanks >= 4 ? 0.5 : 1) * (known(t) ? 2 : 1); };
  const picks = [];
  while (picks.length < (p.masterPick ? 4 : 3) && pool.length) {   // Mythisch-Meisterschaft: 4 Karten
    const id = RUN.rng.weighted(pool, weight);
    picks.push(id);
    pool.splice(pool.indexOf(id), 1);
  }
  // Mindestens ein Klassentalent je Wahl, solange noch eines erlernbar ist: ersetzt das letzte allgemeine
  const clsLeft = pool.filter(id => TALENTS[id].cls);
  if (!picks.some(id => TALENTS[id].cls) && clsLeft.length) {
    const i = picks.length - 1;
    if (i >= 0) picks[i] = RUN.rng.weighted(clsLeft, weight);
  }
  // Verlockung: eine Karte aus einer noch unberührten Schule – ersetzt eine Karte, ohne die einzige Klassenkarte zu nehmen
  if (picks.length > 1 && !picks.some(fresh)) {
    const onlyCls = picks.filter(id => TALENTS[id].cls).length === 1;
    const i = picks.findIndex(id => !(onlyCls && TALENTS[id].cls));
    const lure = pool.filter(id => fresh(id) && !picks.includes(id) && (!onlyCls || !TALENTS[picks[i]].cls || TALENTS[id].cls));
    if (i >= 0 && lure.length) picks[i] = RUN.rng.weighted(lure, weight);
  }
  p.talentChoices = picks;
  picks.forEach(id => Codex.seeTalent(id));
  return picks;
}

const rerollCost = () => discounted(Math.round(10 * RUN.player.level * (1 - (RUN.player.rerollDiscount || 0))));

function rerollTalents() {
  const p = RUN.player;
  // Freiwurf (Vermächtnis): zuerst die kostenlosen Würfe je Abenteuer
  if (p.freeRerolls > 0) p.freeRerolls--;
  else if (p.gold < rerollCost()) return false;
  else p.gold -= rerollCost();
  rollTalentChoices();
  return true;
}

function learnTalent(id) {
  const p = RUN.player, t = TALENTS[id];
  if (!p.talentPoints || !(p.talentChoices || []).includes(id)) return;
  p.talents[id] = (p.talents[id] || 0) + 1;
  p.talentPoints--;
  Codex.learnTalent(id);
  p.talentChoices = null;
  if (t.apply) { t.apply(p); refreshAttrs(p); }
  if (t.pet) refreshPet();
  log(t.max > 1 ? T`Talent erlernt: ${t.name} (Rang ${p.talents[id]}).` : T`Talent erlernt: ${t.name}.`, 'epic');   // dazu der Toast der Talentwahl – kein Schwebetext
  RUN.dirty = true;
  Meta.check();
  UI.refresh();
}

// Was auf dieser Ebene noch bekannt herumliegt (ungeöffnete Truhen, Ausrüstung, Gold)
// Verschlossene Truhen zählen erst mit, wenn man den Schlüssel hat
const openableChest = it => it.type === 'chest' && (!it.locked || (RUN.floor && RUN.floor.key));
// Liegen gebliebene Tränke und Vorräte zählen mit, wenn sie in die Taschen passen
const floorStackFits = it => (POTION_TYPES.includes(it.type) ? roomFor(RUN.player, 'potion', it.type) > 0 : it.type === 'cons' ? roomFor(RUN.player, 'cons', it.id) > 0 : false);
const lootLeft = () => RUN.items.filter(it => RUN.explored[idx(it.x, it.y)] && (openableChest(it) || (it.type === 'gear' && !it.left && !bagFull(RUN.player)) || it.type === 'gold' || it.type === 'key' || floorStackFits(it))).length;

function tryDescend(force = false) {
  const r = RUN, p = r.player;
  if (r.over) return;
  if (tileAt(p.x, p.y) !== TILE.STAIRS) return UI.error(T('Hier gibt es keine Treppe nach unten.'));
  if (playerStunned()) return;
  if (r.stairsSealed) return UI.error(T`Die Treppe ist versiegelt, solange ${r.bossName} lebt.`);
  if (r.victoryPending && !r.mode.endless) return victoryCheck(true);   // erst die Wahl: Sieg oder Unendlichkeit
  const left = lootLeft();
  if (!force && left && Settings.confirm)
    return UI.confirmAction(T('Wirklich hinabsteigen?'), T`Ihr habt hier noch Beute liegen lassen (${left}×).`, T('Hinabsteigen'), () => tryDescend(true));
  questProgress('stairs');
  challengeCheck();
  descend();
  afterTurn();
}

function gainGold(n) {
  const p = RUN.player;
  n = Math.round(n * p.goldMult * (enchantItem('fortune') ? 1.25 : 1));
  p.gold += n; RUN.stats.gold += n;
  return n;
}

function pickupItems() {
  const r = RUN, p = r.player;
  for (const it of r.items.filter(i => i.x === p.x && i.y === p.y && i.type !== 'opened')) {
    if (it.type === 'trap') { stepOnTrap(it); continue; }
    if (it.type === 'key') {
      r.floor.key = true;
      r.items.splice(r.items.indexOf(it), 1);
      // Die verschlossene Truhe wird auf der Karte (und Minikarte) markiert und leuchtet golden
      const chest = r.items.find(i => i.type === 'chest' && i.locked);
      if (chest) r.explored[idx(chest.x, chest.y)] = 1;
      log(T('Ihr hebt einen schweren Schlüssel auf.'), 'epic');   // wo die Truhe liegt, sagt der Toast
      Sound.play('loot');
      UI.toast(T('Schlüssel gefunden'), `<span style="color:#ffd100">▣ ${T('Schatztruhe')}</span>`,
        chest ? (cheb(p, chest) <= 1 ? T('Sie leuchtet auf der Karte – direkt neben Euch.') : T`Sie leuchtet auf der Karte – ${cheb(p, chest)} Felder entfernt.`) : T('Sie liegt irgendwo auf dieser Ebene.'), '#ffd100');
      continue;
    }
    if (it.type === 'quest') {
      r.items.splice(r.items.indexOf(it), 1);
      log(T('Ihr findet die verlorene Laterne!'), 'epic');
      questProgress('lantern');
      continue;
    }
    if (it.type === 'chest' && it.locked) {
      if (!r.floor.key) { if (!r.batch) log(T('Verschlossen. Den Schlüssel trägt ein Elite-Gegner dieser Ebene.'), 'info'); continue; }
      it.locked = false; r.floor.key = false;
      log(T('Der Schlüssel passt – die Schatztruhe springt auf.'), 'epic');
    }
    if (it.type === 'chest') {
      // Volle Taschen: keine Rückfrage – Funde bleiben liegen bzw. lassen sich tauschen (Tauschdialog)
      openChest(it);
      continue;
    }
    if (it.type === 'event') { if (!it.used && !r.batch) UI.openEvent(it); continue; }
    // Glühkappe: nie von selbst – gegessen wird nur nach Bestätigung
    if (it.type === 'shroom') { if (!r.batch) UI.openShroom(it); continue; }
    // Zonen-Objekte (zones.js): Erzader abbauen, Leerenriss durchschreiten
    if (it.type === 'ore') { mineOre(it); continue; }
    if (it.type === 'gear') {
      if (!lootGear(it)) { if (!r.pendingSwap.includes(it)) r.pendingSwap.push(it); continue; }
    } else if (it.type === 'gold') {
      const n = gainGold(it.amount);
      log(T`Ihr erhaltet ${n} Gold.`, 'loot');
      floater(p, `+${n} G`, '#ffd100');
      Sound.play('coin');
    } else if (it.type === 'cons') {
      // Liegen gebliebener Vorrat (Truhe bei vollem Gürtel): tauschen oder liegen lassen
      const c = CONSUMABLES[it.id];
      if (!addConsumable(it.id)) { if (!it.left && !r.pendingSwap.includes(it)) r.pendingSwap.push(it); if (!r.batch && it.left) log(T`[${c.name}] bleibt liegen – Gürtel voll.`, 'loot'); continue; }
      log(T`Ihr erhaltet Beute: [${c.name}].`, 'loot');
    } else if (POTION_TYPES.includes(it.type)) {
      if (!addPotion(it.type)) { log(T`[${potionName(it.type)}] bleibt liegen – Taschen voll.`, 'loot'); continue; }
      log(T`Ihr erhaltet Beute: [${potionName(it.type)}].`, 'loot');
    } else continue;   // Objekte ohne Aufheben (z. B. Leerenriss) bleiben liegen
    r.items.splice(r.items.indexOf(it), 1);
  }
}
