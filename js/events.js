'use strict';
// Ereignisräume: Schrein, verfluchte Truhe, Prüfungsaltar, Goblin-Buchmacher, Verwundeter, Mondbrunnen, Klassenlehrer, gefangener Söldner.
// Alle außer dem Gefangenen liegen als { type: 'event' } auf dem Boden; der Gefangene ist ein NPC.

// w: Häufigkeit beim Verteilen auf die Ebenen · desc: Beschreibung (Kompendium, Ereignisdialog) · hint: Stichworte für die Legende
const EVENTS = {
  shrine:  { name: 'Schrein des Lichts', glyph: '‡', color: '#60e0ff', w: 3, hint: 'Max. Gesundheit opfern für einen Segen',
    desc: 'Opfert 15% Eurer max. Gesundheit für einen zufälligen Segen.' },
  cursed:  { name: 'Verfluchte Truhe', glyph: '■', color: '#d02020', w: 2, hint: 'Gute Beute, aber ein Hinterhalt',
    desc: 'Wertvolle Beute – doch beim Öffnen stürzen sich Gegner auf Euch.' },
  trial:   { name: 'Altar der Prüfung', glyph: 'Π', color: '#ffb040', w: 2, hint: 'Drei Wellen Gegner, dann eine Prunktruhe',
    desc: 'Übersteht drei Wellen (2, 3 und 4 Gegner, zuletzt ein Elite-Gegner) und erhaltet eine Prunktruhe.' },
  gamble:  { name: 'Goblin-Buchmacher', glyph: '♦', color: '#ffd100', w: 1.5, hint: 'Gold setzen, Truhe gewinnen',
    desc: 'Setzt Gold: Mit 45% Chance gewinnt Ihr eine Verzierte Truhe (selten eine Prunktruhe), sonst ist der Einsatz verloren. Bis zu drei Wetten, jede teurer als die vorige.' },
  wounded: { name: 'Verwundeter Abenteurer', glyph: '&', color: '#ff8a8a', w: 1.5, hint: 'Heiltrank gegen eine Belohnung',
    desc: 'Für einen Heiltrank gibt er Euch Gold, 2 Vorräte einer Sorte oder Erfahrung.' },
  well:    { name: 'Mondbrunnen', glyph: '≈', color: '#4a8aff', w: 2, hint: 'Mondwasser abfüllen oder einen Mondsegen trinken',
    desc: 'Abfüllen: 1 Mondwasser für später. Trinken: ein starker Mondsegen für 3 Ebenen.' },
  // Zeichen ≡ (Buch): „?“ steht für abgabebereite Quests
  mentor:  { name: 'Klassenlehrer', glyph: '≡', color: '#e0e0ff', w: 1, hint: 'Talentpunkt gegen Gold',
    desc: 'Verkauft einen zusätzlichen Talentpunkt.' },
  // w: 0 – steht nur in der Waffenkammer (rooms.js), nie zufällig auf der Ebene
  armory:  { name: 'Waffenständer', glyph: '†', color: '#c0c8d8', w: 0, hint: 'Ein starkes Teil wählen – ein Mini-Boss erscheint',
    desc: 'In der Waffenkammer: Wählt eines von drei Ausrüstungsteilen für Eure Klasse – mindestens episch, oft Set-Teile, manchmal legendär. Beim Zugreifen erscheint ein Mini-Boss – er hinterlässt keine Truhe.' },
};

// Segen eines Schreins – gilt dauerhaft für den Run. for: nur für Nahkämpfer (melee), Nicht-Zauberer (phys) oder Zauberer (caster)
// base: Wert auf Ebene 1 (desc nennt ihn) – tiefer wird der Segen stärker (blessingValue) · pct: Prozentwert (wächst langsamer)
// fmt(v): Wirkung mit dem tatsächlichen Wert · apply(p, v)
const BLESSINGS = {
  str:   { name: 'Segen der Stärke', desc: '+8 Stärke.', base: 8, for: 'melee', fmt: v => T`+${v} Stärke`, apply(p, v) { p.attrs.str += v; } },
  agi:   { name: 'Segen der Beweglichkeit', desc: '+8 Beweglichkeit.', base: 8, for: 'phys', fmt: v => T`+${v} Beweglichkeit`, apply(p, v) { p.attrs.agi += v; } },
  armor: { name: 'Segen der Standhaftigkeit', desc: '+3 Rüstung.', base: 3, fmt: v => T`+${v} Rüstung`, apply(p, v) { p.armor += v; } },
  sta:   { name: 'Segen der Lebenskraft', desc: '+6 Ausdauer.', base: 6, fmt: v => T`+${v} Ausdauer`, apply(p, v) { p.attrs.sta += v; } },
  spi:   { name: 'Segen des Geistes', desc: '+8 Willenskraft.', base: 8, fmt: v => T`+${v} Willenskraft`, apply(p, v) { p.attrs.spi += v; } },
  crit:  { name: 'Segen der Präzision', desc: '+5% kritische Trefferchance.', base: 5, pct: true, fmt: v => T`+${v}% kritische Trefferchance`, apply(p, v) { p.crit += v / 100; } },
  dodge: { name: 'Segen der Gewandtheit', desc: '+5% Ausweichen.', base: 5, pct: true, fmt: v => T`+${v}% Ausweichen`, apply(p, v) { p.dodge += v / 100; } },
  int:   { name: 'Segen der Weisheit', desc: '+10 Intelligenz.', base: 10, for: 'caster', fmt: v => T`+${v} Intelligenz`, apply(p, v) { p.attrs.int += v; } },
};
// Wert eines Segens auf dieser Ebene: +10% des Grundwerts je Ebene (Prozentwerte +5%)
const blessingValue = (b, depth = RUN.depth) => Math.round(b.base * (1 + (b.pct ? 0.05 : 0.1) * (depth - 1)) * (pactOn('ancestors') ? 2 : 1));   // Ahnenruf (Pakt)

function blessingFits(b, p) {
  const caster = !!GEAR[p.cls.id].caster;
  if (b.for === 'caster') return caster;
  if (b.for === 'phys') return !caster;
  if (b.for === 'melee') return !caster && !p.cls.ranged;
  return true;
}

// Unendlich-Modus (nach dem Sieg, ab Ebene 19): Gegner, Mini-Bosse und Bosse aller Zonen gemischt (ohne den Endboss)
const endlessMix = () => !!(RUN && RUN.mode && RUN.mode.endless && RUN.depth > ZONE_LAST);
// Gegner dieser Ebene (ohne Beschworene) – im Unendlich-Modus aus allen Zonen; die Tiefe skaliert sie (makeMonster)
const monsterPool = () => Object.values(MONSTERS).filter(m => m.w && m.minD < 99 && (endlessMix() || (RUN.depth >= m.minD && RUN.depth <= m.maxD)));

// 0–2 Ereignisse pro Ebene ab Ebene 2 (nie im Start- oder Treppenraum) · Ebene 1: genau eine gefahrlose Begegnung
function placeEvents(rooms) {
  const r = RUN;
  if (!rooms.length) return;
  if (r.depth === 1) {
    const pos = freeInRoom(r.rng.pick(rooms));
    if (pos) r.items.push({ type: 'event', ev: r.rng.pick(['well', 'wounded']), used: false, x: pos.x, y: pos.y });
    return;
  }
  const n = r.rng.weighted([0, 1, 2], k => [2, 5, 3][k]);
  for (let i = 0; i < n; i++) {
    const room = r.rng.pick(rooms), pos = freeInRoom(room);
    if (!pos) continue;
    const kind = r.rng.weighted([...Object.keys(EVENTS), 'prisoner'], k => (k === 'prisoner' ? (r.ally ? 0.5 : 2) : EVENTS[k].w));
    // Der Gefangene bleibt stehen, bis man ihn befreit – wie andere Personen nie in einem Durchgang (game.js keepsPassage)
    if (kind === 'prisoner') { const at = keepsPassage(pos.x, pos.y) ? pos : freeInRoom(room, true); if (at) r.entities.push(makePrisoner(at.x, at.y)); }
    else r.items.push({ type: 'event', ev: kind, used: false, x: pos.x, y: pos.y });
  }
}

function makePrisoner(x, y) {
  return {
    id: RUN.nextId++, kind: 'npc', role: 'prisoner', faction: 'neutral', name: 'Gefangener Söldner', glyph: '@', color: '#9a9a9a',
    x, y, hp: 1, maxHp: 1, effects: [], energy: 0, data: {},
  };
}

const shrineCost = () => Math.ceil(RUN.player.maxHp * 0.15);

// Gibt einen Fehlertext zurück oder null bei Erfolg · das Opfer senkt die maximale Gesundheit dauerhaft (bis zum Ende des Abenteuers)
function useShrine(ev) {
  const r = RUN, p = r.player, cost = shrineCost();
  if (p.maxHp - cost < 10) return T('Ihr seid zu schwach für dieses Opfer.');
  p.maxHp -= cost;
  p.hp = Math.min(p.hp, p.maxHp);
  p.shrineHpLost = (p.shrineHpLost || 0) + cost;
  const id = r.rng.pick(Object.keys(BLESSINGS).filter(k => blessingFits(BLESSINGS[k], p))), b = BLESSINGS[id], v = blessingValue(b);
  b.apply(p, v);
  refreshAttrs(p);
  ev.used = true;
  r.stats.shrines++;
  Meta.count('shrines');
  p.blessings.push({ id, v });
  Codex.find('blessings', id);
  log(T`Ihr opfert ${cost} max. Gesundheit. ${b.name}: ${b.fmt(v)}.`, 'epic');
  UI.toast(EVENTS.shrine.name, esc(b.name), esc(b.fmt(v)), EVENTS.shrine.color);
  return null;
}

// Wertvolle Beute – aber der Fluch ruft einen Hinterhalt herbei
function openCursedChest(ev) {
  const r = RUN, p = r.player, m = r.rng.weighted(monsterPool(), x => x.w);
  let n = 0;
  for (let i = r.rng.int(2, 3) + (r.depth > 6 ? 1 : 0); i > 0; i--) {
    const pos = freeNear(p, 3);
    if (!pos) break;
    const mon = makeMonster(m, pos.x, pos.y);
    mon.aware = true;
    r.entities.push(mon);
    n++;
  }
  log(n === 1 ? T('Der Fluch erwacht! Ein Gegner stürzt aus den Schatten!') : n ? T`Der Fluch erwacht! ${n} Gegner stürzen aus den Schatten!` : T('Der Fluch erwacht!'), 'yell');
  ev.used = true;
  ev.tier = r.rng.chance(0.35) ? 3 : 2;
  openChest(ev);   // macht aus dem Ereignis eine geöffnete Truhe
}

function startTrial(ev) {
  const r = RUN;
  if (r.trial) return T('Eine Prüfung läuft bereits.');   // zwei Altäre: erst die laufende beenden (sonst ginge ihre Truhe verloren)
  ev.used = true;
  r.trial = { x: ev.x, y: ev.y, wave: 0, waves: 3, ids: [] };
  log(T('Die Prüfung beginnt!'), 'yell');
  nextWave();
}

function nextWave() {
  const r = RUN, t = r.trial, last = t.wave + 1 === t.waves, all = monsterPool(), safe = all.filter(x => !x.explode);
  const m = r.rng.weighted(last && safe.length ? safe : all, x => x.w);   // letzte Welle: ein Elite-Gegner, der sich nicht selbst sprengt
  t.wave++;
  t.ids = [];
  for (let i = 1 + t.wave; i > 0; i--) {
    const pos = freeNear(t, 4);
    if (!pos) break;
    const mon = makeMonster(m, pos.x, pos.y);
    mon.aware = true;
    mon.xpMult = 0.6;
    if (t.wave === t.waves && i === 1 && !m.explode) makeElite(mon);
    r.entities.push(mon);
    t.ids.push(mon.id);
  }
  log(T`Welle ${t.wave} von ${t.waves}!`, 'yell');
  UI.banner(T('Prüfung'), T`Welle ${t.wave} von ${t.waves}`);
}

// Nach jeder Runde: ist die aktuelle Welle besiegt?
function tickTrial() {
  const r = RUN, t = r.trial;
  if (!t || r.entities.some(e => t.ids.includes(e.id))) return;
  if (t.wave < t.waves) return nextWave();
  r.trial = null;
  r.stats.trials++;
  Quests.event('trial');
  placeChest(t, 3);
  log(T('Prüfung bestanden! Eine Prunktruhe erscheint auf dem Altar.'), 'epic');
  UI.banner(T('Prüfung bestanden'), T('Prunktruhe auf dem Altar'));
}

// ---------------------------------------------------------------- Buchmacher, Verwundeter, Mondbrunnen, Klassenlehrer
// Alle geben einen Fehlertext zurück, wenn es nicht geht – sonst null

// Bis zu GAMBLE_BETS Wetten je Buchmacher (ev.bets: schon gesetzt) – jede 50% teurer als die vorige
const GAMBLE_BETS = 3;
const gambleBet = ev => Math.round(discounted(20 + RUN.depth * 10) * 1.5 ** ((ev && ev.bets) || 0));

// Einsatz: 45% Gewinn (Truhe, selten eine Prunktruhe, die Begegnung endet), sonst ist das Gold weg – bis zur dritten Wette
function playGamble(ev) {
  const r = RUN, p = r.player, bet = gambleBet(ev);
  if (p.gold < bet) return T('Ihr habt nicht genug Gold.');
  p.gold -= bet;
  ev.bets = (ev.bets || 0) + 1;
  if (ev.bets >= GAMBLE_BETS) ev.used = true;
  if (r.rng.chance(0.45)) {
    ev.used = true;
    log(T('Die Würfel fallen zu Euren Gunsten! Der Buchmacher schiebt Euch grinsend eine Truhe hin.'), 'epic');
    Meta.count('gambleWins');
    UI.toast(EVENTS.gamble.name, T('Gewonnen!'), T('Eine Truhe gehört Euch.'), '#1eff00');
    ev.type = 'chest'; ev.tier = r.rng.chance(0.2) ? 3 : 2;
    openChest(ev);
  } else {
    log(T`Pech gehabt – ${bet} Gold sind verloren.`, 'bad');
    UI.toast(EVENTS.gamble.name, T('Verloren'), T`${bet} Gold sind weg.`, '#ff6060');
  }
  return null;
}

// Einen Heiltrank abgeben – zum Dank Gold, zwei Vorräte einer Sorte oder Erfahrung
function helpWounded(ev) {
  const r = RUN, p = r.player;
  if (!p.potions.heal) return T('Ihr habt keinen Heiltrank.');
  p.potions.heal--;
  Meta.count('wounded');
  pruneHotbar(p);
  ev.used = true;
  const roll = r.rng.int(0, 2);
  const E = EVENTS.wounded, cons = roll === 1 ? r.rng.pick(lootConsumables()) : null;
  let got = 0;   // so viele Vorräte, wie Platz haben (1 oder 2)
  if (roll === 0) { const g = gainGold(40 + r.depth * 15); log(T`„Danke, Fremder!“ Er drückt Euch ${g} Gold in die Hand.`, 'epic'); UI.toast(E.name, T`+${g} Gold`, T('„Danke, Fremder!“'), E.color); }
  else if (cons && (got = addConsumable(cons, 2))) { const n = got; log(T('„Nehmt diese Vorräte – mir nützen sie nichts mehr.“'), 'epic'); UI.toast(E.name, `${n}× ${esc(CONSUMABLES[cons].name)}`, T('„Nehmt diese Vorräte.“'), E.color); }
  else { const xp = scaledXp(15 + r.depth * 10); log(T`Er erzählt Euch von den Gefahren der Tiefe. (+${xp} EP)`, 'epic'); gainXp(xp); UI.toast(E.name, T`+${xp} EP`, T('Er erzählt Euch von den Gefahren der Tiefe.'), E.color); }
  return null;
}

// Mondbrunnen beim Trinken: ein zufälliger Segen – hält MOON_FLOORS Ebenen (diese eingerechnet)
// dmg/taken/sight/xp: Wirkung – zusammengerechnet in moonSum
const MOON_BOONS = {
  moonmight:  { name: 'Mondkraft', desc: '+30% Schaden.', dmg: 0.3 },
  moonshield: { name: 'Mondschild', desc: '−30% erlittener Schaden.', taken: 0.3 },
  moonlight:  { name: 'Mondlicht', desc: '+3 Sichtweite, +15% Erfahrung.', sight: 3, xp: 0.15 },
};
const MOON_FLOORS = 3;
const moonSum = (e, k) => (e && e.effects ? Object.entries(MOON_BOONS).reduce((s, [id, B]) => s + (B[k] && hasEffect(e, id) ? B[k] : 0), 0) : 0);

// Abfüllen: ein Mondwasser für später (gibt einen Fehlertext zurück, wenn kein Platz ist)
function fillWell(ev) {
  if (roomFor(RUN.player, 'cons', 'moonwater') <= 0) return wellRoomWhy();
  addConsumable('moonwater', 1);
  ev.used = true;
  log(T('Ihr füllt eine Phiole mit silbrigem Mondwasser.'), 'epic');
  return null;
}
const wellRoomWhy = () => T('Euer Gürtel ist voll.');

// Trinken: ein starker Mondsegen für MOON_FLOORS Ebenen
function drinkWell(ev) {
  const r = RUN, p = r.player;
  ev.used = true;
  const id = r.rng.pick(Object.keys(MOON_BOONS)), B = MOON_BOONS[id];
  addEffect(p, { id, type: 'buff', name: B.name, turns: 1, floors: MOON_FLOORS });   // Namen und Texte deutsch gespeichert, übersetzt per T()
  if (B.sight) computeFov();
  Codex.find('boons', id);
  log(T`Das Wasser schimmert silbern … ${T(B.name)}: ${T(B.desc)}`, 'epic');
  UI.toast(EVENTS.well.name, esc(T(B.name)), `${esc(T(B.desc))} ${T`Für ${MOON_FLOORS} Ebenen.`}`, EVENTS.well.color);
  return null;
}

const mentorPrice = () => discounted(120 + RUN.depth * 40);   // Händlerfreund / Goldgier wie bei allen Diensten

// Eine Lehrstunde: ein zusätzlicher Talentpunkt gegen Gold
function payMentor(ev) {
  const r = RUN, p = r.player, price = mentorPrice();
  if (p.gold < price) return T('Ihr habt nicht genug Gold.');
  p.gold -= price;
  p.talentPoints++;
  ev.used = true;
  log(T`Der Klassenlehrer zeigt Euch einen neuen Kniff: +1 Talentpunkt (${price} Gold).`, 'epic');
  UI.offerTalent();
  return null;
}

function freePrisoner(e) {
  const r = RUN;
  dismissAlly();   // seine Ausrüstung kommt zurück in die Taschen
  const merc = makeMercenary(e.x, e.y);
  r.entities = r.entities.filter(x => x !== e);
  r.entities.push(merc);
  r.ally = merc;
  r.stats.rescues++;
  Meta.count('rescues');
  log(T`Ihr befreit ${merc.name}!`, 'epic');
  floater(merc, T('Befreit!'), '#7fc8ff', true);
  refreshSets(r.player);
}
