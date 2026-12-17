'use strict';
// Meta-Fortschritt über alle Runs: Ruhm (Tiefe, Siege, Erfolge, Quests) kauft dauerhafte Verbesserungen, Völker und Erbstücke.
// Gold gilt nur im laufenden Abenteuer (Händler, Handwerker) – es wird nicht mitgenommen.
// Gespeichert im localStorage; ohne Speicher gilt alles nur für die laufende Sitzung.

const META_KEY = STORE_KEYS.meta;

// Die Kennungen elf/revenant stammen aus früheren Versionen (Nachtelf/Verlassener) und bleiben für gespeicherte Daten erhalten
// Volksfähigkeiten angelehnt an WoW; Tempo/Vielseitigkeit wirken wie die Werte der Ausrüstung (Obergrenzen gelten genauso)
const RACES = [
  { id: 'human', name: 'Mensch', cost: 0, desc: '+10% Gold aus Truhen und Beute, +5% Erfahrung. Menschlicher Geist: +3% Vielseitigkeit.',
    apply(p) { p.goldMult = 1.1; p.xpMult += 0.05; p.vers = (p.vers || 0) + 0.03; } },
  { id: 'dwarf', name: 'Zwerg', cost: 40, desc: '+4 Ausdauer, +2 Rüstung. Steingestalt: Gift und Blutungen halten nur halb so lange.',
    apply(p) { p.attrs.sta += 4; p.armor += 2; p.stoneform = true; } },
  { id: 'elf', name: 'Nachtelf', cost: 60, desc: '+2 Beweglichkeit. Flinkheit: +4% Ausweichen und +2% Tempo. Nachtsicht: +1 Sichtweite.',
    apply(p) { p.attrs.agi += 2; p.dodge += 0.04; p.haste = (p.haste || 0) + 0.02; p.fovBonus += 1; } },
  { id: 'orc', name: 'Ork', cost: 60, desc: '+3 Stärke, +2 Ausdauer. Kochendes Blut: +8 Angriffskraft (Zauberer: +3 Zaubermacht).',
    apply(p) { p.attrs.str += 3; p.attrs.sta += 2; if (p.cls && GEAR[p.cls.id].caster) p.spell = (p.spell || 0) + 3; else p.ap = (p.ap || 0) + 8; } },
  { id: 'gnome', name: 'Gnom', cost: 80, desc: '+4 Intelligenz, +20% max. Ressource. Geschickte Finger: +3% Tempo.',
    apply(p) { p.attrs.int += 4; p.resPct = (p.resPct || 0) + 0.2; p.haste = (p.haste || 0) + 0.03; } },   // resPct: auf die ganze Ressource (refreshAttrs)
  { id: 'troll', name: 'Troll', cost: 80, desc: 'Regeneration: Gesundheit regeneriert 50% schneller. Berserker: +5% Tempo.',
    apply(p) { p.regenMult = (p.regenMult || 1) + 0.5; p.haste = (p.haste || 0) + 0.05; } },
  { id: 'tauren', name: 'Tauren', cost: 100, desc: '+6 Ausdauer. Kriegsdonner: 12% Chance, einen Nahkampf-Angreifer 1 Runde zu betäuben.',
    apply(p) { p.attrs.sta += 6; p.stomp = 0.12; } },
  { id: 'revenant', name: 'Verlassener', cost: 100,
    desc: 'Kannibalismus: Jeder besiegte Gegner heilt 6% Eurer max. Gesundheit. Berührung des Grabes: 15% Chance je Treffer auf 2 + Stufe Schattenschaden, der Euch um denselben Betrag heilt.',
    apply(p) { p.cannibal = 0.06; p.grave = true; } },
];

// Dauerhafte Verbesserungen, bezahlt mit Ruhm. Preise wie in Vampire Survivors: Rang n+1 kostet base · LEGACY_SCALE · (n+1),
// und jeder bereits gekaufte Rang (aller Verbesserungen) verteuert alles um LEGACY_INFLATION – die Reihenfolge entscheidet also mit.
// Ausgegebener Ruhm steht in Meta.data.legacySpent und kommt beim Zurücksetzen vollständig zurück.
// max: Zahl der Ränge · infinite: unendlich steigerbar (Paragon, eigener Preis costOf(n)), erscheint erst bei vollem Ausbau
// icon: Symbol im Vermächtnis · now(n): Wirkung bei n Rängen · desc: Wirkung eines Rangs · group: Start, Kampf, Fortschritt
const LEGACY_SCALE = 0.36, LEGACY_INFLATION = 0.02;
const UPGRADE_GROUPS = ['Start', 'Kampf', 'Fortschritt'];
const UPGRADES = [
  // ---------- Start
  { id: 'bags', group: 'Start', name: 'Große Taschen', icon: 'bag', base: 30, max: 6, desc: '+1 Taschenplatz.', now: n => T`+${n} Taschenplätze`, apply(p, n) { p.bagSize += n; } },
  { id: 'startgold', group: 'Start', name: 'Reisekasse', icon: 'coin', base: 12, max: 8, desc: '+25 Gold zu Beginn.', now: n => T`+${25 * n} Gold zu Beginn`, apply(p, n) { p.gold += 25 * n; } },
  // Alle Gegenstände (Startwaffe, Beute, Händler, Handwerk, Erbstücke) mit höherer Gegenstandsstufe – genItem liest p.ilvlBonus
  { id: 'startilvl', group: 'Start', name: 'Meisterhafte Ausrüstung', icon: 'armory', base: 50, max: 5, desc: '+1 Gegenstandsstufe für alle Gegenstände.', now: n => T`+${n} Gegenstandsstufe`, apply(p, n) { p.ilvlBonus = n; } },
  { id: 'headstart', group: 'Start', name: 'Früher Start', icon: 'talents', base: 70, max: 3, desc: '+1 Startstufe.', now: n => T`Start auf Stufe ${1 + n}`, apply(p, n) { p.headstart = n; } },
  // ---------- Kampf
  { id: 'mainstat', group: 'Kampf', name: 'Grundkraft', icon: 'might', base: 18, max: 10, desc: '+1 Hauptattribut Eurer Klasse.', now: n => T`+${n} Hauptattribut`, apply(p, n) { p.attrs[mainAttr(p.cls)] += n; } },
  { id: 'vigor', group: 'Kampf', name: 'Gestählter Körper', icon: 'stone', base: 12, max: 10, desc: '+5 max. Gesundheit (auch für Begleittier und Leerwandler).', now: n => T`+${5 * n} max. Gesundheit`, apply(p, n) { p.maxHp += 5 * n; p.hp += 5 * n; p.legacyVigor = 5 * n; } },
  { id: 'might', group: 'Kampf', name: 'Kampfgeist', icon: 'might', base: 25, max: 10, desc: '+1,5% Schaden (auch für Begleittier und Leerwandler).', now: n => T`+${fmtNum(1.5 * n)}% Schaden`, apply(p, n) { p.legacyDmg = 0.015 * n; } },
  { id: 'ward', group: 'Kampf', name: 'Abwehrhaltung', icon: 'shieldwall', base: 25, max: 10, desc: '−1% erlittener Schaden (auch für Begleittier und Leerwandler).', now: n => T`−${n}% erlittener Schaden`, apply(p, n) { p.legacyWard = 0.01 * n; } },
  { id: 'sight', group: 'Kampf', name: 'Scharfer Blick', icon: 'explore', base: 90, max: 2, desc: '+1 Sichtweite.', now: n => T`+${n} Sichtweite`, apply(p, n) { p.fovBonus += n; } },
  { id: 'haste', group: 'Kampf', name: 'Eile', icon: 'haste', base: 35, max: 5, desc: '+1% Tempo.', now: n => T`+${n}% Tempo`, apply(p, n) { p.haste = (p.haste || 0) + 0.01 * n; } },
  { id: 'nimble', group: 'Kampf', name: 'Flinke Füße', icon: 'explore', base: 35, max: 5, desc: '+1% Ausweichen.', now: n => T`+${n}% Ausweichen`, apply(p, n) { p.dodge += 0.01 * n; } },
  { id: 'precise', group: 'Kampf', name: 'Präzisionstraining', icon: 'might', base: 35, max: 5, desc: '+1% kritische Trefferchance.', now: n => T`+${n}% kritische Trefferchance`, apply(p, n) { p.crit += 0.01 * n; } },
  { id: 'critdmg', group: 'Kampf', name: 'Durchschlagskraft', icon: 'might', base: 30, max: 6, desc: '+5% Krit-Schaden.', now: n => T`+${5 * n}% Krit-Schaden`, apply(p, n) { p.legacyCritDmg = 0.05 * n; } },
  { id: 'vers', group: 'Kampf', name: 'Vielseitigkeit', icon: 'crest', base: 35, max: 5, desc: '+1% Vielseitigkeit.', now: n => T`+${n}% Vielseitigkeit`, apply(p, n) { p.vers = (p.vers || 0) + 0.01 * n; } },
  { id: 'ap', group: 'Kampf', name: 'Waffendrill', icon: 'armory', base: 25, max: 5, desc: '+2 Angriffskraft.', now: n => T`+${2 * n} Angriffskraft`, apply(p, n) { p.ap = (p.ap || 0) + 2 * n; } },
  { id: 'spell', group: 'Kampf', name: 'Arkane Kunde', icon: 'moonwater', base: 25, max: 5, desc: '+1 Zaubermacht.', now: n => T`+${n} Zaubermacht`, apply(p, n) { p.spell = (p.spell || 0) + n; } },
  { id: 'companion', group: 'Kampf', name: 'Rudelführer', icon: 'wrath', base: 25, max: 6, desc: '+5% Schaden Eurer Begleiter.', now: n => T`+${5 * n}% Schaden der Begleiter`, apply(p, n) { p.legacyComp = 0.05 * n; } },
  { id: 'guardian', group: 'Kampf', name: 'Schutzengel', icon: 'shrine', base: 250, max: 1, desc: 'Einmal pro Abenteuer: überlebt tödlichen Schaden mit 20% Gesundheit.', now: () => T('aktiv'),
    apply(p) { p.effects.push({ id: 'guardian', type: 'buff', name: 'Schutzengel', turns: 1, perm: true }); } },
  // ---------- Fortschritt
  { id: 'xp', group: 'Fortschritt', name: 'Schnelle Auffassung', icon: 'mentor', base: 20, max: 8, desc: '+5% Erfahrung.', now: n => T`+${5 * n}% Erfahrung`, apply(p, n) { p.xpMult += 0.05 * n; } },
  { id: 'reroll', group: 'Fortschritt', name: 'Würfelglück', icon: 'gamble', base: 12, max: 5, desc: '−10% Kosten für das Neu-Würfeln der Talente.', now: n => T`−${10 * n}% Würfelkosten`, apply(p, n) { p.rerollDiscount = 0.1 * n; } },
  { id: 'freeroll', group: 'Fortschritt', name: 'Freiwurf', icon: 'gamble', base: 50, max: 3, desc: '+1 kostenloses Neu-Würfeln der Talente je Abenteuer.', now: n => (n === 1 ? T('1 Freiwurf je Abenteuer') : T`${n} Freiwürfe je Abenteuer`), apply(p, n) { p.freeRerolls = n; } },
  { id: 'gold', group: 'Fortschritt', name: 'Goldgespür', icon: 'coin', base: 10, max: 10, desc: '+5% gefundenes Gold (Truhen, Beute, Quests).', now: n => T`+${5 * n}% Gold`, apply(p, n) { p.goldMult += 0.05 * n; } },
  // luck: Faktor 0,25 in rollChestTier – 0,4 je Rang = +10% bessere Truhen
  { id: 'luck', group: 'Fortschritt', name: 'Glücksbringer', icon: 'clover', base: 20, max: 10, desc: '+10% Chance auf bessere Truhen.', now: n => T`+${10 * n}% bessere Truhen`, apply(p, n) { p.luck = 0.4 * n; } },
  { id: 'discount', group: 'Fortschritt', name: 'Händlerfreund', icon: 'crest', base: 15, max: 10, desc: '−2% auf alle Preise.', now: n => T`−${2 * n}% Preise`, apply(p, n) { p.discount = 0.02 * n; } },
  { id: 'renown', group: 'Fortschritt', name: 'Ruhmsucht', icon: 'trial', base: 40, max: 10, desc: '+3% Ruhm aus Tiefe und Sieg.', now: n => T`+${3 * n}% Ruhm`, apply(p, n) { p.legacyRenown = 0.03 * n; } },
  // Paragon: übriger Ruhm fließt in einen kleinen, endlos steigerbaren Bonus (eigener Preis, ohne Teuerung)
  { id: 'paragon', group: 'Fortschritt', name: 'Ewiges Vermächtnis', icon: 'trial', infinite: true, costOf: n => 150 + 25 * n,
    desc: '+0,5% Schaden und +0,5% max. Gesundheit je Rang – unendlich steigerbar.', now: n => T`Rang ${n}: +${fmtNum(0.5 * n)}% Schaden und Gesundheit`,
    apply(p, n) { p.legacyDmg = (p.legacyDmg || 0) + 0.005 * n; const add = Math.round(p.maxHp * 0.005 * n); p.maxHp += add; p.hp += add; } },
];
// Preise des alten Vermächtnisses (bis Version 2) – nur für die einmalige Erstattung beim Laden (Meta.load)
const LEGACY_V1_COST = { potion: [25, 60], scroll: [50], bags: [40, 90], elixirs: [60, 140], startgold: [30, 70, 120], startilvl: [80, 180, 320], headstart: [90, 200],
  vigor: [20, 40, 70, 110, 160], might: [30, 70, 130], ward: [30, 70, 130], herbal: [25, 55, 100], sight: [80], guardian: [250], calm: [80], ancestors: [120],
  precise: [40, 90, 160], nimble: [40, 90, 160], slayer: [50, 110, 200], willtolive: [30, 70], reserves: [40, 90], xp: [30, 70, 130], reroll: [30, 70],
  gold: [15, 30, 50, 80, 120], luck: [40, 90, 160], discount: [30, 70, 120], bossxp: [50, 110], keen: [40, 90], renown: [80, 160, 280], wares: [70, 160] };

// Erbstücke: mit Ruhm gekauft, je Platz Rang 1–5 (cost[i] = Preis für Rang i+1). Rang 4/5 erst nach einem Sieg auf
// Heroisch bzw. Mythisch (HEIRLOOM_NEED). Erzeugt werden sie beim Start für die gewählte Klasse (makeHeirloom in items.js);
// welche mitkommen, wählt man im Schritt „Bereit“ (heirloomSelection).
const HEIRLOOMS = [
  { slot: 'weapon', cost: [70, 120, 200, 320, 480] },
  { slot: 'offhand', cost: [50, 90, 150, 250, 380] },
  { slot: 'head', cost: [50, 90, 150, 250, 380] },
  { slot: 'chest', cost: [50, 90, 150, 250, 380] },
  { slot: 'hands', cost: [50, 90, 150, 250, 380] },
  { slot: 'feet', cost: [50, 90, 150, 250, 380] },
  { slot: 'trinket', cost: [40, 80, 140, 230, 350] },
];
const HEIRLOOM_NEED = { 4: 'heroic', 5: 'mythic' };

// Wählbare Erbstücke im Schritt „Bereit“ je Klasse: id, gekaufter Platz (buy), Platz am Helden (at), Hand, Unvereinbares (clash)
function heirloomPicks(cls) {
  const ws = GEAR[cls.id].weapon, one = ws.some(w => (w[2] || 1) === 1), two = ws.some(w => w[2] === 2), dual = DUAL_WIELD.includes(cls.id);
  const offClash = cls.ranged ? [] : ['w2'];
  return [
    one && { id: 'w1', buy: 'weapon', at: 'weapon', hands: 1, clash: ['w2'] },
    two && { id: 'w2', buy: 'weapon', at: 'weapon', hands: 2, clash: ['w1', ...(cls.ranged ? [] : ['off', 'off2'])] },
    { id: 'off', buy: 'offhand', at: 'offhand', clash: [...offClash, 'off2'] },
    dual && { id: 'off2', buy: 'offhand', at: 'offhand', offWeapon: true, clash: ['w2', 'off'] },
    { id: 'head', buy: 'head', at: 'head', clash: [] },
    { id: 'chest', buy: 'chest', at: 'chest', clash: [] },
    { id: 'hands', buy: 'hands', at: 'hands', clash: [] },
    { id: 'feet', buy: 'feet', at: 'feet', clash: [] },
    { id: 'trinket', buy: 'trinket', at: 'trinket', clash: [] },
  ].filter(Boolean);
}
// Die freigeschalteten davon
const heirloomOwned = cls => heirloomPicks(cls).filter(x => Meta.data.heirlooms[x.buy]);
// Erbstück eines Eintrags (Vorschau ohne uid bzw. für den Helden)
const heirloomOf = (cls, x, lvl) => heirloomItem(cls, x.buy === 'weapon' || x.offWeapon ? 'weapon' : x.buy, Meta.data.heirlooms[x.buy], lvl, x.hands || 0, !!x.offWeapon);

// Aktive Auswahl (Liste von ids): gespeichert je Klasse (im Dev-Modus nur in G), sonst alles an – Unvereinbares wie bisher
// aufgelöst: erste Waffenart der Klasse, dazu die passende Schildhand (keine zweite Waffe)
function heirloomSelection(cls) {
  const owned = heirloomOwned(cls), ids = owned.map(x => x.id);
  const saved = (G.heirSel && G.heirSel[cls.id]) || (Meta.data.heirloomSetup || {})[cls.id];
  if (saved) {
    // Unvereinbares nie zusammen (z. B. ältere oder von Hand veränderte Stände): das zuerst Gewählte bleibt
    const sel = [];
    for (const id of saved) { const x = owned.find(o => o.id === id); if (x && !x.clash.some(c => sel.includes(c))) sel.push(id); }
    // Seit dem Speichern neu freigeschaltete Plätze (z. B. Hände, Füße) sind gleich an, sofern nichts Gewähltes entgegensteht
    // (ältere Stände ohne diese Angabe: alles außer den später hinzugekommenen Händen und Füßen galt als bekannt)
    const known = (G.heirKnown && G.heirKnown[cls.id]) || (Meta.data.heirloomKnown || {})[cls.id] || ids.filter(id => id !== 'hands' && id !== 'feet');
    for (const x of owned) if (!known.includes(x.id) && !sel.includes(x.id) && !x.hands && !x.offWeapon && !x.clash.some(c => sel.includes(c))) sel.push(x.id);
    return sel;
  }
  const firstHands = GEAR[cls.id].weapon[0][2] || 1, sel = [];
  for (const x of owned) {
    if (x.id === 'off2' || (x.hands && x.hands !== firstHands)) continue;
    if (x.clash.some(c => sel.includes(c))) continue;
    sel.push(x.id);
  }
  return sel;
}
// Umschalten: beim Einschalten fällt Unvereinbares weg
function toggleHeirloom(cls, id) {
  const picks = heirloomPicks(cls), x = picks.find(p => p.id === id);
  if (!x) return;
  let sel = heirloomSelection(cls);
  if (sel.includes(id)) sel = sel.filter(s => s !== id);
  else sel = [...sel.filter(s => !x.clash.includes(s)), id];
  (G.heirSel ||= {})[cls.id] = sel;
  const ids = heirloomOwned(cls).map(o => o.id);   // was beim Speichern freigeschaltet war (Neues später automatisch an)
  (G.heirKnown ||= {})[cls.id] = ids;
  if (!DEV_STATE.on) { (Meta.data.heirloomSetup ||= {})[cls.id] = sel; (Meta.data.heirloomKnown ||= {})[cls.id] = ids; Meta.save(); }
}

// test(run, metaData) wird nach jeder Runde geprüft · progress(metaData): [Stand, Ziel] für die Anzeige in der Ehrenhalle
const maxDepth = m => Math.max(0, ...Object.values(m.lifetime.classDepth));
// Insgesamt gesammeltes Gold (beendete Abenteuer + das laufende)
const goldEver = m => (m.lifetime.goldTotal || 0) + (RUN && !RUN.ended ? RUN.stats.gold : 0);
const ACHIEVEMENTS = [
  { id: 'firstblood', name: 'Erstes Blut', desc: 'Besiegt Euren ersten Gegner.', fame: 5, test: r => r.stats.kills >= 1 },
  { id: 'depth5', name: 'Tiefer und tiefer', desc: 'Erreicht Ebene 5.', fame: 10, test: r => r.depth >= 5, progress: m => [maxDepth(m), 5] },
  { id: 'depth10', name: 'Unter dem Eis', desc: 'Erreicht Ebene 10.', fame: 25, test: r => r.depth >= 10, progress: m => [maxDepth(m), 10] },
  { id: 'depth15', name: 'Am Rand der Leere', desc: 'Erreicht Ebene 15.', fame: 50, test: r => r.depth >= 15, progress: m => [maxDepth(m), 15] },
  { id: 'level10', name: 'Erfahrener Abenteurer', desc: 'Erreicht Stufe 10.', fame: 15, test: r => r.player.level >= 10, progress: m => [m.lifetime.maxLevel || 0, 10] },
  { id: 'boss0', name: 'Kerze aus!', desc: 'Besiegt Kerzenkönig Grubbel.', fame: 15, test: (r, m) => m.lifetime.bossKills.boss0 > 0 },
  { id: 'boss1', name: 'Staub zu Staub', desc: 'Besiegt Knochenfürst Varrek.', fame: 20, test: (r, m) => m.lifetime.bossKills.boss1 > 0 },
  { id: 'boss2', name: 'Grollmaul verstummt', desc: 'Besiegt Grollmaul den Verschlinger.', fame: 25, test: (r, m) => m.lifetime.bossKills.boss2 > 0 },
  { id: 'boss3', name: 'Tauwetter', desc: 'Besiegt Frostkönigin Ysira.', fame: 35, test: (r, m) => m.lifetime.bossKills.boss3 > 0 },
  { id: 'boss4', name: 'Licht in der Leere', desc: 'Besiegt Vaxxar den Leerenfürsten.', fame: 50, test: (r, m) => m.lifetime.bossKills.boss4 > 0 },
  { id: 'nopotion', name: 'Ohne Netz', desc: 'Besiegt einen Boss, ohne auf seiner Ebene einen Trank zu benutzen.', fame: 20, test: r => r.stats.noPotionBoss },
  { id: 'elites', name: 'Elitejäger', desc: 'Besiegt insgesamt 25 Elite-Gegner.', fame: 30, test: (r, m) => m.lifetime.elites >= 25, progress: m => [m.lifetime.elites, 25] },
  { id: 'epicchest', name: 'Prunk und Pracht', desc: 'Öffnet insgesamt 10 Prunktruhen.', fame: 20, test: (r, m) => ltRun(m, 'epicChests') >= 10, progress: m => [ltRun(m, 'epicChests'), 10] },
  { id: 'epicitem', name: 'Lila Glanz', desc: 'Findet insgesamt 20 epische Gegenstände.', fame: 20, test: (r, m) => ltRun(m, 'epicItems') >= 20, progress: m => [ltRun(m, 'epicItems'), 20] },
  { id: 'rich', name: 'Goldene Nase', desc: 'Sammelt 2500 Gold in einem einzigen Abenteuer.', fame: 20, test: r => r.stats.gold >= 2500 },
  { id: 'rescue', name: 'Befreier', desc: 'Befreit insgesamt 5 gefangene Söldner.', fame: 20, test: (r, m) => (m.lifetime.rescues || 0) >= 5, progress: m => [m.lifetime.rescues || 0, 5] },
  { id: 'escort', name: 'Sicheres Geleit', desc: 'Bringt insgesamt 3 befreite Gefangene zu einer Taverne.', fame: 25, test: (r, m) => ltRun(m, 'delivered') >= 3, progress: m => [ltRun(m, 'delivered'), 3] },
  { id: 'trial', name: 'Geprüft', desc: 'Besteht insgesamt 5 Prüfungen am Altar.', fame: 25, test: (r, m) => ltRun(m, 'trials') >= 5, progress: m => [ltRun(m, 'trials'), 5] },
  { id: 'pilgrim', name: 'Pilger', desc: 'Empfangt insgesamt 15 Schreinsegen.', fame: 25, test: (r, m) => m.lifetime.shrines >= 15, progress: m => [m.lifetime.shrines, 15] },
  { id: 'crafted', name: 'Meisterwerk', desc: 'Lasst Euch vom Handwerker insgesamt 3 epische Gegenstände herstellen.', fame: 25, test: (r, m) => ltRun(m, 'craftedEpic') >= 3, progress: m => [ltRun(m, 'craftedEpic'), 3] },
  { id: 'enchanted', name: 'Verzaubert', desc: 'Lasst insgesamt 10 Gegenstände verzaubern.', fame: 20, test: (r, m) => ltRun(m, 'enchanted') >= 10, progress: m => [ltRun(m, 'enchanted'), 10] },
  { id: 'gem', name: 'Geschliffen', desc: 'Lasst beim Handwerker insgesamt 10 Edelsteine einsetzen.', fame: 20, test: (r, m) => ltRun(m, 'gems') >= 10, progress: m => [ltRun(m, 'gems'), 10] },
  { id: 'alchemist', name: 'Meisteralchemist', desc: 'Lasst einen Trank beim Handwerker bis Rang 3 verbessern.', fame: 15, test: r => (r.stats.potionRank || 0) >= 3 },
  { id: 'banker', name: 'Schatzmeister', desc: 'Sammelt insgesamt 8000 Gold.', fame: 25, test: (r, m) => goldEver(m) >= 8000, progress: m => [goldEver(m), 8000] },
  { id: 'keytalent', slow: true, name: 'Schlüsselerlebnis', desc: 'Erlernt 10 verschiedene Schlüsseltalente.', fame: 25, test: () => keysLearned() >= 10, progress: () => [keysLearned(), 10] },
  { id: 'allclasses', slow: true, name: 'Vielseitig', desc: 'Erreicht mit jeder Klasse Ebene 5.', fame: 40,
    test: (r, m) => CLASSES.every(c => (m.lifetime.classDepth[c.id] || 0) >= 5),
    progress: m => [CLASSES.filter(c => (m.lifetime.classDepth[c.id] || 0) >= 5).length, CLASSES.length] },
  // ---------- Endboss, Schwierigkeit, Tage, Seltene, Aufträge, Beute, Geheimnisse, Spezialisierung, Gefährten ----------
  { id: 'win', name: 'Herz der Leere', desc: 'Besiegt den Endboss auf Ebene 18.', fame: 50, test: (r, m) => (m.lifetime.wins || 0) > 0 },
  { id: 'heroic9', name: 'Heldenmut', desc: 'Erreicht Ebene 9 auf Heroisch.', fame: 25, test: (r, m) => (m.lifetime.heroicDepth || 0) >= 9 || (r.mode.difficulty === 'heroic' && r.depth >= 9),
    progress: m => [m.lifetime.heroicDepth || 0, 9] },
  { id: 'mythic9', name: 'Mythos', desc: 'Erreicht Ebene 9 auf Mythisch.', fame: 40, test: (r, m) => (m.lifetime.mythicDepth || 0) >= 9 || (r.mode.difficulty === 'mythic' && r.depth >= 9),
    progress: m => [m.lifetime.mythicDepth || 0, 9] },
  { id: 'daily5', name: 'Tagwerk', desc: 'Spielt 5 Tages-Herausforderungen.', fame: 15, test: (r, m) => (m.lifetime.dailies || 0) >= 5, progress: m => [m.lifetime.dailies || 0, 5] },
  { id: 'rares', name: 'Großwildjäger', desc: 'Besiegt insgesamt 10 rare Gegner.', fame: 20, test: (r, m) => (m.lifetime.rares || 0) >= 10, progress: m => [m.lifetime.rares || 0, 10] },
  { id: 'minibosses', name: 'Kopfgeldjäger', desc: 'Besiegt insgesamt 5 Mini-Bosse.', fame: 15, test: (r, m) => (m.lifetime.minibosses || 0) >= 5, progress: m => [m.lifetime.minibosses || 0, 5] },
  { id: 'pacts3', name: 'Mit dem Teufel im Bunde', desc: 'Schließt in einem Abenteuer 3 Pakte.', fame: 15, test: r => (r.player.pacts || []).length >= 3 },
  { id: 'herotalent', name: 'Held der Tiefe', desc: `Wählt ein Heldentalent (ab Stufe ${HERO_START}).`, fame: 15, test: r => (r.stats.heroTalents || []).length > 0 },
  { id: 'questhero', name: 'Questheld', desc: 'Gebt insgesamt 10 Quests im Questlog ab.', fame: 20, test: (r, m) => (m.lifetime.longQuests || 0) >= 10, progress: m => [m.lifetime.longQuests || 0, 10] },
  { id: 'quests', name: 'Questbuch', desc: 'Schließt insgesamt 15 Ebenen-Quests ab.', fame: 20, test: (r, m) => (m.lifetime.quests || 0) >= 15, progress: m => [m.lifetime.quests || 0, 15] },
  { id: 'legend', name: 'Oranger Schimmer', desc: 'Findet insgesamt 3 legendäre Gegenstände.', fame: 30, test: (r, m) => ltRun(m, 'legendaries') >= 3, progress: m => [ltRun(m, 'legendaries'), 3] },
  { id: 'set', name: 'Wie aus einem Guss', desc: 'Tragt ein vollständiges Set.', fame: 15, test: r => !!r.stats.setComplete },
  { id: 'secrets', name: 'Hinter der Wand', desc: 'Entdeckt insgesamt 10 Geheimtüren.', fame: 20, test: (r, m) => (m.lifetime.secrets || 0) >= 10, progress: m => [m.lifetime.secrets || 0, 10] },
  { id: 'spec', name: 'Spezialist', desc: `Wählt eine Spezialisierung (ab Stufe ${SPEC_LEVEL}).`, fame: 10, test: r => !!r.player.spec },
  { id: 'companion5', name: 'Treue Gefährten', desc: 'Bringt einen Gefährten aus der Taverne auf Stufe 5.', fame: 15, test: r => !!(r.ally && r.ally.comp && (r.ally.lvl || 1) >= 5) },
  { id: 'totems', slow: true, name: 'Totemkundig', desc: 'Stellt insgesamt 30 Totems auf (Schamane).', fame: 15, test: (r, m) => (m.lifetime.totems || 0) >= 30,
    progress: m => [m.lifetime.totems || 0, 30] },
  { id: 'newclasses', slow: true, name: 'Neue Wege', desc: 'Erreicht mit Paladin, Hexenmeister und Druide jeweils Ebene 5.', fame: 30,
    test: (r, m) => ['paladin', 'warlock', 'druid'].every(id => (m.lifetime.classDepth[id] || 0) >= 5),
    progress: m => [['paladin', 'warlock', 'druid'].filter(id => (m.lifetime.classDepth[id] || 0) >= 5).length, 3] },
  // ---------- Erweiterung: Stufen, Herausforderungen, Entdeckung ----------
  { id: 'kills500', name: 'Schlächter', desc: 'Besiegt insgesamt 500 Gegner.', fame: 20, test: (r, m) => lifeKills(m) >= 500, progress: m => [lifeKills(m), 500] },
  { id: 'kills2500', name: 'Legende des Schlachtfelds', desc: 'Besiegt insgesamt 2500 Gegner.', fame: 40, test: (r, m) => lifeKills(m) >= 2500, progress: m => [lifeKills(m), 2500] },
  { id: 'untouched', name: 'Unberührt', desc: 'Besiegt einen Boss, ohne von seinem angekündigten Angriff getroffen zu werden.', fame: 25, test: r => !!r.stats.untouchedBoss },
  { id: 'bighit', name: 'Wucht', desc: 'Verursacht 250 Schaden mit einem einzigen Treffer.', fame: 20, test: r => (r.stats.maxHit || 0) >= 250 },
  { id: 'depth21', name: 'Tiefer als tief', desc: 'Erreicht Ebene 21.', fame: 40, test: r => r.depth >= 21, progress: m => [maxDepth(m), 21] },
  { id: 'speedrun', name: 'Blitzstart', desc: 'Erreicht Ebene 5 in höchstens 600 Runden.', fame: 15, test: r => r.depth >= 5 && r.turn <= 600 },
  { id: 'ascetic', name: 'Asket', desc: 'Erreicht Ebene 9 ohne Tränke, Mondwasser, Gesundheitsstein oder Proviant.', fame: 25, test: r => r.depth >= 9 && !r.stats.potionsUsed },
  { id: 'level20', name: 'Veteran der Tiefe', desc: 'Erreicht Stufe 20.', fame: 30, test: r => r.player.level >= 20, progress: m => [m.lifetime.maxLevel || 0, 20] },
  { id: 'mplus5', name: 'Mythisch+ 5', desc: 'Gewinnt ein Abenteuer auf Mythisch+ 5.', fame: 40, test: (r, m) => (m.lifetime.mplusMax || 0) >= 6 },   // echter Stand (im Dev-Modus meldet Meta.mplusMax() alles als frei)
  { id: 'mplus10', name: 'Mythisch+ 10', desc: 'Gewinnt ein Abenteuer auf Mythisch+ 10.', fame: 60, test: (r, m) => (m.lifetime.mplusMax || 0) >= 11 },
  { id: 'chests100', name: 'Truhensammler', desc: 'Öffnet insgesamt 100 Truhen.', fame: 20, test: (r, m) => (m.lifetime.chests || 0) >= 100, progress: m => [m.lifetime.chests || 0, 100] },
  { id: 'banker5000', name: 'Goldrausch', desc: 'Sammelt insgesamt 20.000 Gold.', fame: 40, test: (r, m) => goldEver(m) >= 20000, progress: m => [goldEver(m), 20000] },
  { id: 'geared', name: 'Gut gerüstet', desc: 'Tragt in jedem Platz mindestens einen raren Gegenstand.', fame: 15, test: r => fullyGeared(r.player, 3) },
  { id: 'purple', name: 'Ganz in Lila', desc: 'Tragt in jedem Platz mindestens einen epischen Gegenstand.', fame: 30, test: r => fullyGeared(r.player, 4) },
  { id: 'events', slow: true, name: 'Weltenbummler', desc: 'Erlebt jeden Ort und jede Begegnung.', fame: 20, test: () => allMet('event:', WORLD_EVENTS()), progress: () => metCount('event:', WORLD_EVENTS()) },   // ohne den Waffenständer (nur in der Waffenkammer)
  { id: 'rooms', slow: true, name: 'Kartograph', desc: 'Betretet jede Art von besonderem Raum (ohne Goldhort).', fame: 15,
    test: (r, m) => ROOM_KINDS().every(k => (m.lifetime.rooms || {})[k]), progress: m => [ROOM_KINDS().filter(k => (m.lifetime.rooms || {})[k]).length, ROOM_KINDS().length] },
  { id: 'zones', slow: true, name: 'Weltenkenner', desc: 'Betretet alle sechs Zonen.', fame: 15,
    test: (r, m) => ZONES.every(z => (m.lifetime.zones || {})[z.id]), progress: m => [ZONES.filter(z => (m.lifetime.zones || {})[z.id]).length, ZONES.length] },
  { id: 'vault', name: 'Jackpot', desc: 'Findet einen Goldhort.', fame: 15, test: (r, m) => !!(m.lifetime.rooms || {}).vault },
  { id: 'npcs', slow: true, name: 'Bekanntschaften', desc: 'Begegnet jeder Person.', fame: 15, test: () => allMet('npc:', Object.keys(NPC_TYPES)), progress: () => metCount('npc:', Object.keys(NPC_TYPES)) },
  { id: 'gourmet', slow: true, name: 'Feinschmecker', desc: 'Esst jedes Gericht der Taverne.', fame: 10, test: () => Object.keys(DISHES).every(id => (Codex.data.dishes || {})[id]),
    progress: () => [Object.keys(DISHES).filter(id => (Codex.data.dishes || {})[id]).length, Object.keys(DISHES).length] },
  { id: 'moonstruck', slow: true, name: 'Mondsüchtig', desc: 'Empfangt jeden Mondsegen.', fame: 10, test: () => moonGood().every(id => (Codex.data.boons || {})[id]),
    progress: () => [moonGood().filter(id => (Codex.data.boons || {})[id]).length, moonGood().length] },
  { id: 'gambler', name: 'Wettkönig', desc: 'Gewinnt insgesamt 3 Wetten beim Goblin-Buchmacher.', fame: 15, test: (r, m) => (m.lifetime.gambleWins || 0) >= 3, progress: m => [m.lifetime.gambleWins || 0, 3] },
  { id: 'samaritan', name: 'Samariter', desc: 'Helft insgesamt 5 verwundeten Abenteurern.', fame: 15, test: (r, m) => (m.lifetime.wounded || 0) >= 5, progress: m => [m.lifetime.wounded || 0, 5] },
  { id: 'traps20', name: 'Fallenkundig', desc: 'Entschärft insgesamt 20 Fallen.', fame: 15, test: (r, m) => (m.lifetime.trapsDisarmed || 0) >= 20, progress: m => [m.lifetime.trapsDisarmed || 0, 20] },
  { id: 'talents40', slow: true, name: 'Vielwisser', desc: 'Erlernt 40 verschiedene Talente.', fame: 25, test: () => learnedTalents() >= 40, progress: () => [learnedTalents(), 40] },
  { id: 'keymaster', slow: true, name: 'Schlüsselmeister', desc: 'Erlernt alle Schlüsseltalente einer Klasse.', fame: 25,
    test: () => CLASSES.some(c => Object.entries(TALENTS).filter(([, t]) => t.cls === c.id && t.key).every(([id]) => ((Codex.data.talents[id] || {}).learned || 0) > 0)) },
  { id: 'bestiary', slow: true, name: 'Bestiarium', desc: 'Seht jede Gegnerart, jeden Mini-Boss und jeden Boss.', fame: 40, test: () => bestiary()[0] >= bestiary()[1], progress: () => bestiary() },
  // ---------- Erweiterung: lange Ziele über viele Abenteuer
  { id: 'depth25', name: 'Ins Bodenlose', desc: 'Erreicht Ebene 25.', fame: 50, test: r => r.depth >= 25, progress: m => [maxDepth(m), 25] },
  { id: 'depth30', name: 'Abgrundwanderer', desc: 'Erreicht Ebene 30.', fame: 80, test: r => r.depth >= 30, progress: m => [maxDepth(m), 30] },
  { id: 'level30', name: 'Kriegsveteran', desc: 'Erreicht Stufe 30.', fame: 40, test: r => r.player.level >= 30, progress: m => [m.lifetime.maxLevel || 0, 30] },
  { id: 'level40', name: 'Lebende Legende', desc: 'Erreicht Stufe 40.', fame: 60, test: r => r.player.level >= 40, progress: m => [m.lifetime.maxLevel || 0, 40] },
  { id: 'heroicwin', name: 'Heroischer Sieg', desc: 'Besiegt den Endboss auf Heroisch.', fame: 40, test: () => (Meta.winsBy().heroic || 0) > 0 },
  { id: 'wins5', name: 'Wiederholungstäter', desc: 'Gewinnt insgesamt 5 Abenteuer.', fame: 40, test: () => Meta.totalWins() >= 5, progress: () => [Meta.totalWins(), 5] },
  { id: 'wins20', name: 'Unbesiegbar', desc: 'Gewinnt insgesamt 20 Abenteuer.', fame: 80, test: () => Meta.totalWins() >= 20, progress: () => [Meta.totalWins(), 20] },
  { id: 'bosses25', name: 'Bossbezwinger', desc: 'Besiegt insgesamt 25 Bosse.', fame: 30, test: (r, m) => ltRun(m, 'bosses') >= 25, progress: m => [ltRun(m, 'bosses'), 25] },
  { id: 'bossall5', name: 'Alte Bekannte', desc: 'Besiegt jeden Boss mindestens fünfmal.', fame: 50, test: (r, m) => bossesAt(m, 5) >= BOSSES.length, progress: m => [bossesAt(m, 5), BOSSES.length] },
  { id: 'kills10000', name: 'Vernichter', desc: 'Besiegt insgesamt 10.000 Gegner.', fame: 60, test: (r, m) => lifeKills(m) >= 10000, progress: m => [lifeKills(m), 10000] },
  { id: 'elites100', name: 'Elitenschreck', desc: 'Besiegt insgesamt 100 Elite-Gegner.', fame: 40, test: (r, m) => (m.lifetime.elites || 0) >= 100, progress: m => [m.lifetime.elites || 0, 100] },
  { id: 'rares40', name: 'Trophäensammler', desc: 'Besiegt insgesamt 40 rare Gegner.', fame: 40, test: (r, m) => (m.lifetime.rares || 0) >= 40, progress: m => [m.lifetime.rares || 0, 40] },
  { id: 'bighit500', name: 'Vernichtender Schlag', desc: 'Verursacht 500 Schaden mit einem einzigen Treffer.', fame: 40, test: r => (r.stats.maxHit || 0) >= 500 },
  { id: 'chests500', name: 'Schatzgräber', desc: 'Öffnet insgesamt 500 Truhen.', fame: 40, test: (r, m) => (m.lifetime.chests || 0) >= 500, progress: m => [m.lifetime.chests || 0, 500] },
  { id: 'legend10', name: 'Hüter der Legenden', desc: 'Findet insgesamt 10 legendäre Gegenstände.', fame: 50, test: (r, m) => ltRun(m, 'legendaries') >= 10, progress: m => [ltRun(m, 'legendaries'), 10] },
  { id: 'rich5000', name: 'Drachenhort', desc: 'Sammelt 5000 Gold in einem einzigen Abenteuer.', fame: 40, test: r => r.stats.gold >= 5000 },
  { id: 'banker50000', name: 'Handelsfürst', desc: 'Sammelt insgesamt 50.000 Gold.', fame: 60, test: (r, m) => goldEver(m) >= 50000, progress: m => [goldEver(m), 50000] },
  { id: 'quests50', name: 'Auftragsjäger', desc: 'Schließt insgesamt 50 Ebenen-Quests ab.', fame: 40, test: (r, m) => (m.lifetime.quests || 0) >= 50, progress: m => [m.lifetime.quests || 0, 50] },
  { id: 'questhero30', name: 'Questlegende', desc: 'Gebt insgesamt 30 Quests im Questlog ab.', fame: 50, test: (r, m) => (m.lifetime.longQuests || 0) >= 30, progress: m => [m.lifetime.longQuests || 0, 30] },
  { id: 'daily25', name: 'Pflichtbewusst', desc: 'Spielt 25 Tages-Herausforderungen.', fame: 40, test: (r, m) => (m.lifetime.dailies || 0) >= 25, progress: m => [m.lifetime.dailies || 0, 25] },
  { id: 'traps100', name: 'Fallenmeister', desc: 'Entschärft insgesamt 100 Fallen.', fame: 30, test: (r, m) => (m.lifetime.trapsDisarmed || 0) >= 100, progress: m => [m.lifetime.trapsDisarmed || 0, 100] },
  { id: 'talents100', slow: true, name: 'Allwissend', desc: 'Erlernt 100 verschiedene Talente.', fame: 50, test: () => learnedTalents() >= 100, progress: () => [learnedTalents(), 100] },
  { id: 'herorank2', name: 'Gesteigerte Macht', desc: 'Bringt ein Heldentalent oder einen Heldenweg auf Rang II.', fame: 25, test: r => heroTalentsOf(r.player).some(id => r.player.talents[id] >= 2) },
  { id: 'heropaths', slow: true, name: 'Alle Wege führen in die Tiefe', desc: 'Wählt jeden Heldenweg mindestens einmal.', fame: 50, test: () => heroPathsLearned() >= heroPathTotal(), progress: () => [heroPathsLearned(), heroPathTotal()] },
  { id: 'specwins9', name: 'Wandelbar', desc: 'Gewinnt mit 9 verschiedenen Spezialisierungen.', fame: 60, test: (r, m) => specWinCount(m) >= 9, progress: m => [specWinCount(m), 9] },
  { id: 'specwins18', name: 'Alleskönner', desc: 'Gewinnt mit allen Spezialisierungen.', fame: 100, test: (r, m) => specWinCount(m) >= Object.keys(SPECS).length, progress: m => [specWinCount(m), Object.keys(SPECS).length] },
  { id: 'schools5', slow: true, name: 'Meister der Schulen', desc: 'Erreicht in 5 verschiedenen Talent-Schulen 9 Ränge.', fame: 30,
    test: () => Object.values(Codex.data.schools || {}).filter(n => n >= 9).length >= 5, progress: () => [Math.min(5, Object.values(Codex.data.schools || {}).filter(n => n >= 9).length), 5] },
  { id: 'schoolwins', name: 'Viele Wege', desc: 'Gewinnt mit 3 verschiedenen stärksten Talent-Schulen.', fame: 40, test: (r, m) => schoolWinSet(r, m).size >= 3, progress: m => [Math.min(3, Object.keys(m.lifetime.schoolWins || {}).length), 3] },
  { id: 'keyall', slow: true, name: 'Schlüsselhüter', desc: 'Erlernt alle Schlüsseltalente.', fame: 80, test: () => keysLearned() >= keyTotal(), progress: () => [keysLearned(), keyTotal()] },
  { id: 'legacy10', slow: true, name: 'Erbe angetreten', desc: 'Kauft insgesamt 10 Ränge im Vermächtnis.', fame: 20, test: (r, m) => legacyRanks(m) >= 10, progress: m => [legacyRanks(m), 10] },
  { id: 'heirloom5', slow: true, name: 'Familienschatz', desc: 'Bringt ein Erbstück auf Rang 5.', fame: 40, test: (r, m) => Object.values(m.heirlooms || {}).some(v => v >= 5) },
  { id: 'legacyfull', slow: true, name: 'Erbe der Ewigkeit', desc: 'Kauft alle Verbesserungen des Vermächtnisses bis zum höchsten Rang (ohne Ewiges Vermächtnis).', fame: 100,
    test: (r, m) => legacyMaxed(m) >= legacyTotal(), progress: m => [legacyMaxed(m), legacyTotal()] },
  { id: 'paragon25', slow: true, name: 'Ewig während', desc: 'Bringt das Ewige Vermächtnis auf Rang 25.', fame: 60, test: (r, m) => (m.upgrades.paragon || 0) >= 25, progress: m => [m.upgrades.paragon || 0, 25] },
];

// Hilfen der langen Erfolge
// Lebenszeit-Summe plus laufendes Abenteuer (Zähler, die erst am Ende eines Abenteuers gutgeschrieben werden)
const ltRun = (m, k, stat = k) => (m.lifetime[k] || 0) + (RUN && !RUN.ended ? RUN.stats[stat] || 0 : 0);
const bossesAt = (m, n) => BOSSES.filter(b => (m.lifetime.bossKills[b.key] || 0) >= n).length;
const learnedIds = ids => ids.filter(id => ((Codex.data.talents[id] || {}).learned || 0) > 0).length;
const allPathIds = () => Object.keys(TALENTS).filter(id => TALENTS[id].hero === 25);
const heroPathsLearned = () => learnedIds(allPathIds());
const heroPathTotal = () => allPathIds().length;
const keyIds = () => Object.keys(TALENTS).filter(id => TALENTS[id].key);
const keysLearned = () => learnedIds(keyIds());
const keyTotal = () => keyIds().length;
const specWinCount = m => Object.keys(m.lifetime.specWins || {}).length;
// Siege je stärkster Talent-Schule (das laufende Abenteuer zählt nach dem Sieg schon mit)
function schoolWinSet(r, m) {
  const out = new Set(Object.keys(m.lifetime.schoolWins || {})), top = r && r.player && activeSchools(r.player)[0];
  if (r && r.stats && r.stats.won && top) out.add(top[0]);
  return out;
}
const moonGood = () => Object.keys(MOON_BOONS);   // Mondsüchtig: jeder Segen
const legacyRanks = m => UPGRADES.filter(u => !u.infinite).reduce((s, u) => s + (m.upgrades[u.id] || 0), 0);
const legacyMaxed = m => UPGRADES.filter(u => !u.infinite && (m.upgrades[u.id] || 0) >= u.max).length;
const legacyTotal = () => UPGRADES.filter(u => !u.infinite).length;

// ---------------------------------------------------------------- Ruf (wie im MMO): je Zone eine Fraktion, dauerhaft über alle Abenteuer
// Ebenen-Quests, Langzeit-Quests und Spenden in der Taverne geben Ruf; jede Rufstufe senkt die Preise in dieser Zone um 3%.
const FACTIONS = { mines: 'Bergarbeitergilde', crypts: 'Wächter der Grüfte', ember: 'Hüter der Glut', ice: 'Frostwacht', shadow: 'Zwielichtorden', void: 'Wächter der Leere' };
const REP_LEVELS = [[0, 'Neutral'], [100, 'Freundlich'], [300, 'Wohlwollend'], [700, 'Respektvoll'], [1500, 'Ehrfürchtig']];
const REP_DISCOUNT = 0.03, REP_QUEST = 20, REP_LONGQUEST = 15, REP_DONATE = 25;
const repOf = z => (Meta.data.rep || {})[z] || 0;
const repLevel = z => REP_LEVELS.reduce((k, [n], i) => (repOf(z) >= n ? i : k), 0);
const repName = z => T(REP_LEVELS[repLevel(z)][1]);
const repNext = z => REP_LEVELS[repLevel(z) + 1];
const zoneFaction = () => (RUN && RUN.zone && FACTIONS[RUN.zone.id] ? RUN.zone.id : null);
const repDiscount = () => (zoneFaction() ? REP_DISCOUNT * repLevel(zoneFaction()) : 0);
function gainRep(z, n) {
  if (!z || !FACTIONS[z] || n <= 0) return;
  const before = repLevel(z);
  (Meta.data.rep ||= {})[z] = repOf(z) + n;
  Meta.save();
  if (RUN && !RUN.ended) {
    log(T`Euer Ruf bei ${T(FACTIONS[z])} hat sich um ${n} verbessert.`, 'info');
    if (repLevel(z) > before) { log(T`${T(FACTIONS[z])}: Ihr seid jetzt ${repName(z)}! Preise in dieser Zone −${Math.round(REP_DISCOUNT * 100 * repLevel(z))}%.`, 'epic'); floater(RUN.player, repName(z), '#7fc8ff', true); }
  }
}

// Hilfen der Erweiterungs-Erfolge
function lifeKills(m) { return (m.lifetime.kills || 0) + liveKills(); }
function fullyGeared(p, minR) {
  // Erbstücke zählen mit der Seltenheit ihrer Werte (Rang 1 wie Gewöhnlich … Rang 5 wie Legendär)
  const rar = it => (it.heirloom ? HEIRLOOM_RANK_RARITY[clamp(it.heirloom, 1, 5) - 1] : it.rarity);
  return SLOT_ORDER.every(s => { const it = p.equip[s]; return it ? rar(it) >= minR : s === 'offhand' && p.equip.weapon && handsOf(p.equip.weapon) === 2; });
}
const allMet = (pre, ids) => ids.every(id => (Codex.data.world || {})[pre + id]);
const metCount = (pre, ids) => [ids.filter(id => (Codex.data.world || {})[pre + id]).length, ids.length];
const learnedTalents = () => Object.values(Codex.data.talents).filter(t => t.learned > 0).length;
function bestiary() {
  const keys = [...Object.keys(MONSTERS), ...BOSSES.map(b => b.key), ...Object.values(MINIBOSSES).map(m => m.key)];
  return [keys.filter(k => (Codex.data.monsters[k] || {}).seen).length, keys.length];
}

// ---------------------------------------------------------------- Klassenmeisterschaft
// Siege je Klasse und Grad (ohne Mythisch+). Normal: kleiner Bonus der Klasse für ALLE Helden (sammelt sich über die Klassen) ·
// Heroisch: das Erbe dieser Klasse wirkt für sie doppelt, dazu ein Talentpunkt zum Start · Mythisch: diese Klasse wählt Talente aus 4 statt 3 Karten (+ Titel als Erfolg).
// Nicht in der Tages-Herausforderung (für alle gleich).
const MASTERY_DIFFS = ['normal', 'heroic', 'mythic'];
const MASTERY = {
  warrior: { name: 'Erbe des Kriegers', desc: '+1 Rüstung.', apply(p) { p.armor += 1; } },
  mage:    { name: 'Erbe des Magiers', desc: '+5% max. Ressource.', apply(p) { p.resPct = (p.resPct || 0) + 0.05; } },
  rogue:   { name: 'Erbe des Schurken', desc: '+2% kritische Trefferchance.', apply(p) { p.crit += 0.02; } },
  hunter:  { name: 'Erbe des Jägers', desc: '+2% Ausweichen.', apply(p) { p.dodge += 0.02; } },
  priest:  { name: 'Erbe des Priesters', desc: 'Heiltränke heilen 10% mehr.', apply(p) { p.potionMult *= 1.1; } },
  paladin: { name: 'Erbe des Paladins', desc: '+8 max. Gesundheit.', apply(p) { p.maxHp += 8; p.hp += 8; } },
  warlock: { name: 'Erbe des Hexenmeisters', desc: '+1 Gesundheit pro besiegtem Gegner.', apply(p) { p.victory += 1; } },
  druid:   { name: 'Erbe des Druiden', desc: '+15% Gesundheitsregeneration.', apply(p) { p.regenMult = (p.regenMult || 1) + 0.15; } },
  shaman:  { name: 'Erbe des Schamanen', desc: '+1 Sichtweite.', apply(p) { p.fovBonus += 1; } },
};
const MASTERY_HEROIC = { name: 'Doppeltes Erbe', desc: 'Das Erbe dieser Klasse wirkt für sie doppelt, dazu ein Talentpunkt zum Start.' };
const MASTERY_MYTHIC = { name: 'Meisterwahl', desc: 'Diese Klasse wählt Talente aus 4 statt 3 Karten.' };
// Titel der Mythisch-Meisterschaft je Klasse (als Erfolg mit Titel)
const MASTERY_TITLES = { warrior: 'Waffenmeister', mage: 'Erzmagier', rogue: 'Meisterdieb', hunter: 'Meisterjäger',
  priest: 'Hohepriester', paladin: 'Hochlord', warlock: 'Dämonenfürst', druid: 'Erzdruide', shaman: 'Elementarfürst' };
const masteryOf = (m, cls, diff) => (((m.lifetime.classWins || {})[cls] || {})[diff] || 0) > 0;
const masteryCount = m => CLASSES.reduce((n, c) => n + MASTERY_DIFFS.filter(d => masteryOf(m, c.id, d)).length, 0);
for (const c of CLASSES) ACHIEVEMENTS.push({ id: 'master_' + c.id, name: `Meisterschaft: ${c.name}`, desc: `Gewinnt ein Abenteuer als ${c.name} auf Mythisch.`, fame: 40,
  test: (r, m) => masteryOf(m, c.id, 'mythic') });
ACHIEVEMENTS.push(
  { id: 'allnormal', name: 'Allrounder', desc: 'Gewinnt mit jeder Klasse ein Abenteuer auf Normal.', fame: 50, test: (r, m) => CLASSES.every(c => masteryOf(m, c.id, 'normal')),
    progress: m => [CLASSES.filter(c => masteryOf(m, c.id, 'normal')).length, CLASSES.length] },
  { id: 'grandmaster', name: 'Großmeister', desc: 'Erringt alle Meisterschaften: jede Klasse auf Normal, Heroisch und Mythisch.', fame: 100,
    test: (r, m) => masteryCount(m) >= CLASSES.length * 3, progress: m => [masteryCount(m), CLASSES.length * 3] });

// Gruppen für die Anzeige in der Ehrenhalle (Reihenfolge der Liste); nicht aufgeführte Erfolge landen in der letzten Gruppe
const WORLD_EVENTS = () => Object.keys(EVENTS).filter(k => EVENTS[k].w > 0);
const ROOM_KINDS = () => Object.keys(ROOM_TYPES).filter(k => !ROOM_TYPES[k].rare);
const ACH_GROUPS = [
  ['Tiefe & Sieg', ['depth5', 'depth10', 'depth15', 'depth21', 'depth25', 'depth30', 'win', 'heroicwin', 'wins5', 'wins20', 'level10', 'level20', 'level30', 'level40', 'speedrun', 'ascetic', 'heroic9', 'mythic9', 'mplus5', 'mplus10']],
  ['Bosse', ['boss0', 'boss1', 'boss2', 'boss3', 'boss4', 'bosses25', 'bossall5', 'nopotion', 'untouched']],
  ['Kampf', ['firstblood', 'kills500', 'kills2500', 'kills10000', 'bighit', 'bighit500', 'elites', 'elites100', 'rares', 'rares40', 'minibosses']],
  ['Schätze', ['epicchest', 'chests100', 'chests500', 'epicitem', 'legend', 'legend10', 'set', 'geared', 'purple', 'rich', 'rich5000', 'banker', 'banker5000', 'banker50000', 'crafted', 'enchanted', 'gem', 'alchemist']],
  ['Abenteuer', ['rescue', 'escort', 'companion5', 'trial', 'pilgrim', 'quests', 'quests50', 'questhero', 'questhero30', 'secrets', 'traps20', 'traps100', 'gambler', 'samaritan', 'gourmet', 'moonstruck', 'daily5', 'daily25']],
  ['Klassen', ['allclasses', 'newclasses', 'keytalent', 'keymaster', 'keyall', 'talents40', 'talents100', 'spec', 'herotalent', 'herorank2', 'heropaths', 'specwins9', 'specwins18', 'schools5', 'schoolwins', 'pacts3', 'totems']],
  ['Vermächtnis', ['legacy10', 'heirloom5', 'legacyfull', 'paragon25']],
  ['Entdeckung', ['events', 'npcs', 'zones', 'rooms', 'vault', 'bestiary']],
  ['Meisterschaft', ['allnormal', ...CLASSES.map(c => 'master_' + c.id), 'grandmaster']],
];
// Erfolge in Anzeigereihenfolge, je mit ihrer Gruppe
function achievementsGrouped() {
  const out = ACH_GROUPS.flatMap(([g, ids]) => ids.map(id => ACHIEVEMENTS.find(a => a.id === id)).filter(Boolean).map(a => ({ a, group: g })));
  const last = ACH_GROUPS[ACH_GROUPS.length - 1][0];
  for (const a of ACHIEVEMENTS) if (!out.some(x => x.a === a)) out.push({ a, group: last });
  return out;
}

// Titel: freigeschaltet mit dem Erfolg, in der Ehrenhalle wählbar und dort hinter dem Heldennamen angezeigt
const ACH_TITLES = {
  boss0: 'Kerzenlöscher', boss4: 'Lichtbringer', depth15: 'Leerenwanderer', elites: 'Elitejäger', banker: 'Schatzmeister',
  allclasses: 'Vielseitig', pilgrim: 'Pilger', escort: 'Beschützer', win: 'Bezwinger der Leere', heroic9: 'Unbeugsam',
  mythic9: 'Mythos', rares: 'Großwildjäger', quests: 'Söldner der Tiefe', questhero: 'Questheld', herotalent: 'Held der Tiefe', legend: 'Sammler', secrets: 'Spürnase', nopotion: 'Unerschütterlich',
  allnormal: 'Allrounder', grandmaster: 'Großmeister', kills2500: 'Legende des Schlachtfelds', untouched: 'Tänzer', depth21: 'Grenzgänger',
  mplus10: 'Unsterblicher der Leere', banker5000: 'Krösus', depth30: 'Abgrundwanderer', level40: 'Lebende Legende', wins20: 'Unbesiegbar', kills10000: 'Vernichter',
  banker50000: 'Handelsfürst', legend10: 'Hüter der Legenden', specwins18: 'Alleskönner', keyall: 'Schlüsselhüter', legacyfull: 'Erbe der Ewigkeit', keymaster: 'Meister der Künste', bestiary: 'Gelehrter', ...Object.fromEntries(Object.entries(MASTERY_TITLES).map(([c, t]) => ['master_' + c, t])),
};
for (const a of ACHIEVEMENTS) if (ACH_TITLES[a.id]) a.title = ACH_TITLES[a.id];
const titleName = id => { const a = ACHIEVEMENTS.find(x => x.id === id); return a && a.title ? a.title : ''; };

// Klassen: Krieger, Magier, Priester, Schurke und Jäger von Anfang an – die übrigen schalten Bedingungen frei (progress: [jetzt, Ziel])
const START_CLASSES = ['warrior', 'mage', 'priest', 'rogue', 'hunter'];
const liveKills = () => (RUN && !RUN.ended ? RUN.stats.kills : 0);
const CLASS_UNLOCKS = {
  paladin: { text: 'Erreicht Ebene 9 mit Krieger oder Priester.', progress: m => [Math.max(m.lifetime.classDepth.warrior || 0, m.lifetime.classDepth.priest || 0), 9] },
  warlock: { text: 'Erreicht Ebene 9 mit Magier.', progress: m => [m.lifetime.classDepth.mage || 0, 9] },
  druid:   { text: 'Besiegt den Endboss.', progress: m => [Math.min(1, Object.values(Meta.winsBy()).reduce((s, n) => s + (n || 0), 0)), 1] },
  shaman:  { text: 'Erreicht Ebene 12 mit Jäger oder Schurke.', progress: m => [Math.max(m.lifetime.classDepth.hunter || 0, m.lifetime.classDepth.rogue || 0), 12] },
};

const Meta = {
  data: null,

  load() {
    const d = loadStore(META_KEY, x => x && typeof x === 'object' && !Array.isArray(x));   // beschädigt: Sicherung + Hinweis, leer starten
    const base = { fame: 0, totalFame: 0, gold: 0, races: { human: true }, classes: {}, upgrades: {}, heirlooms: {}, achievements: {}, title: '',
      lifetime: { elites: 0, shrines: 0, rescues: 0, banked: 0, bossKills: {}, classDepth: {} } };
    this.data = Object.assign(base, d || {});
    this.data.lifetime = Object.assign(base.lifetime, (d && d.lifetime) || {});
    // Das Lager gibt es nicht mehr: gekaufte Ränge werden zur Alchemistenkiste (gleiche Preise), eingelagerte Gegenstände
    // bringen den damals bezahlten Preis als Gold zurück. stashRefund: einmaliger Hinweis im Vermächtnis.
    const D = this.data;
    delete D.ascSel;   // Erschwernisse gibt es nicht mehr (gespeicherte Auswahl entfernen)
    if (D.stash || D.upgrades.stash) {
      const items = D.stash || [], ranks = D.upgrades.stash || 0;
      items.forEach(migrateLegacyAffixes);
      let gold = items.reduce((s, it) => s + (50 + itemValue(it) * 4 || 0), 0);   // alte Teile ohne Werte: 0 statt NaN
      // Lager-Ränge geben den damaligen Preis als Gold zurück
      const STASH_COST = [600, 1400];
      for (let i = 0; i < ranks; i++) gold += STASH_COST[Math.min(STASH_COST.length - 1, i)];
      D.gold += gold;   // wird gleich darunter zu Ruhm
      delete D.stash; delete D.upgrades.stash;
      if (gold || ranks) D.stashRefund = { gold, ranks };
      this.save();
    }
    // Die Schatzkammer gibt es nicht mehr: vorhandenes Gold wird einmalig zu Ruhm (10 Gold = 1 Ruhm). goldToFame: Hinweis im Vermächtnis
    if (D.gold > 0) {
      const fame = Math.floor(D.gold / 10);
      D.fame += fame; D.totalFame += fame;
      D.goldToFame = { gold: D.gold, fame };
      D.gold = 0;
      this.save();
    }
    // Vermächtnis 2 (steigende Preise, Zurücksetzen): der alte Ausbau wird einmalig vollständig erstattet (legacyRefund: Hinweis)
    if (!D.legacyV2) {
      let fame = 0;
      for (const [id, n] of Object.entries(D.upgrades || {})) {
        if (id === 'paragon') for (let i = 0; i < n; i++) fame += 50 + 10 * i;
        else fame += (LEGACY_V1_COST[id] || []).slice(0, n).reduce((a, b) => a + b, 0);
      }
      D.upgrades = {}; D.legacySpent = 0; D.legacyV2 = true;
      if (fame) { D.fame += fame; D.legacyRefund = fame; }
      if (d) this.save();
    }
    // Klassenprüfungen gibt es nicht mehr: ihr Titel wird abgelegt, ihr Zähler entfällt (errungener Ruhm bleibt)
    if (/^trial_/.test(D.title || '')) D.title = '';
    delete D.lifetime.classTrials;
    // achvSeen: letzter Blick auf die Erfolge (Neu-Markierung) – bei alten Spielständen gilt alles schon Errungene als gesehen
    if (this.data.achvSeen === undefined) this.data.achvSeen = d ? Date.now() : 0;
  },

  // Summen über alle Abenteuer (nicht nur die letzten 200 im Verlauf). Ältere Spielstände übernehmen sie einmalig aus dem Verlauf.
  seedTotals() {
    const lt = this.data.lifetime, L = History.list;
    if (lt.runs !== undefined) return;
    const sum = k => L.reduce((s, e) => s + (e[k] || 0), 0);
    Object.assign(lt, { runs: L.length, deaths: L.filter(e => e.outcome === 'dead').length, kills: sum('kills'), turns: sum('turns'),
      goldTotal: sum('gold'), bosses: sum('bosses'), maxLevel: Math.max(lt.maxLevel || 0, 0, ...L.map(e => e.level)) });
    this.save();
  },

  // Siege je Schwierigkeitsgrad (Freischaltung) · ältere Spielstände übernehmen sie einmalig aus dem Verlauf
  winsBy() {
    const lt = this.data.lifetime;
    if (!lt.winsBy) {
      lt.winsBy = {}; lt.mplusMax = 0;
      for (const e of History.list.filter(x => x.outcome === 'win')) this.addWin(e.difficulty || 'normal', e.mplus);
      // nicht sofort speichern: aus dem Verlauf jederzeit wieder ableitbar – gesichert wird mit der nächsten echten Änderung
    }
    return lt.winsBy;
  },
  // Siege insgesamt (Freischaltung von Tages-Herausforderung und Langzeit-Quests) und der einheitliche Sperrtext dazu
  totalWins() { return Math.max(this.data.lifetime.wins || 0, Object.values(this.winsBy()).reduce((a, n) => a + n, 0)); },
  winLockText(n) { return n === 1 ? T`Freischalten: 1 Sieg (${Math.min(1, this.totalWins())}/1)` : T`Freischalten: ${n} Siege (${Math.min(n, this.totalWins())}/${n})`; },
  addWin(id, k) {
    const lt = this.data.lifetime;
    if (!lt.winsBy) this.winsBy();   // erst aus dem Verlauf ableiten (im Dev-Modus fragt sonst niemand vorher)
    lt.winsBy[id] = (lt.winsBy[id] || 0) + 1;
    if (id === 'mythic') lt.mplusMax = Math.max(lt.mplusMax || 0, 1);
    if (id === 'mplus') lt.mplusMax = Math.max(lt.mplusMax || 0, (k || 1) + 1);
  },
  // Ist ein Grad wählbar? Heroisch nach einem Sieg auf Normal, Mythisch nach Heroisch, Mythisch+ nach Mythisch
  diffUnlocked(id) {
    const D = DIFFICULTIES[id];
    if (!D) return false;
    if (!D.need) return true;
    return id === 'mplus' ? this.mplusMax() >= 1 : (this.winsBy()[D.need] || 0) > 0;
  },
  mplusMax() { this.winsBy(); return this.data.lifetime.mplusMax || 0; },

  // Bestwerte je Klasse und Schwierigkeit: tiefste Ebene (classDepthBy) und höchste gewonnene Mythisch+-Stufe (classMplus)
  // Ältere Spielstände übernehmen sie einmalig aus dem Verlauf (ohne Verlauf zählt das alte classDepth als Normal)
  bestBy() {
    const lt = this.data.lifetime;
    if (!lt.classDepthBy) {
      lt.classDepthBy = {}; lt.classMplus = {};
      for (const e of History.list) {
        const by = (lt.classDepthBy[e.difficulty || 'normal'] ||= {});
        by[e.cls] = Math.max(by[e.cls] || 0, e.depth || 0);
        if (e.difficulty === 'mplus' && e.outcome === 'win') lt.classMplus[e.cls] = Math.max(lt.classMplus[e.cls] || 0, e.mplus || 1);
      }
      if (!History.list.length) lt.classDepthBy.normal = { ...lt.classDepth };
      // (nicht sofort speichern – ableitbar, siehe winsBy)
    }
    return lt.classDepthBy;
  },
  classBest(cls, diff) { return (this.bestBy()[diff] || {})[cls] || 0; },
  classMplusBest(cls) { this.bestBy(); return this.data.lifetime.classMplus[cls] || 0; },

  // Klassenmeisterschaft: Siege je Klasse und Grad · ältere Spielstände übernehmen sie einmalig aus dem Verlauf
  classWins() {
    const lt = this.data.lifetime;
    if (!lt.classWins) {
      lt.classWins = {};
      for (const e of History.list) if (e.outcome === 'win' && MASTERY_DIFFS.includes(e.difficulty || 'normal')) {
        const cw = (lt.classWins[e.cls] ||= {}); cw[e.difficulty || 'normal'] = (cw[e.difficulty || 'normal'] || 0) + 1;
      }
      // (nicht sofort speichern – ableitbar, siehe winsBy)
    }
    return lt.classWins;
  },
  mastery(cls, diff) { this.classWins(); return masteryOf(this.data, cls, diff); },

  // Klassen freischalten: einmal erfüllt, bleibt die Klasse frei (data.classes)
  classUnlocked(id) { return START_CLASSES.includes(id) || !!this.data.classes[id]; },
  classProgress(id) { const u = CLASS_UNLOCKS[id]; return u ? u.progress(this.data) : [1, 1]; },
  checkClasses(quiet = false) {
    this.seedTotals();
    const fresh = CLASSES.filter(c => !this.classUnlocked(c.id) && (([have, need]) => have >= need)(this.classProgress(c.id)));
    if (!fresh.length) return;
    for (const c of fresh) this.data.classes[c.id] = Date.now();
    this.save();
    if (quiet || !RUN) return;
    for (const c of fresh) {
      (RUN.unlocks ||= []).push({ name: c.name, color: c.color });
      log(T`Neue Klasse freigeschaltet: ${c.name}!`, 'epic');
    }
    // Eine Einblendung für alle (sonst überdeckt die letzte die anderen)
    UI.toast(T('Klasse freigeschaltet'), fresh.map(c => `<span style="color:${c.color}">${esc(c.name)}</span>`).join(' · '),
      fresh.length === 1 ? T(CLASS_UNLOCKS[fresh[0].id].text) : '', fresh[0].color);
  },
  // Sieg über den Endboss: Freischaltungen vermerken und melden
  recordWin(r) {
    const id = r.mode.difficulty || 'normal', k = r.mode.mplus || 0, cls = r.player.cls;
    const before = DIFF_ORDER.filter(x => this.diffUnlocked(x)), maxBefore = this.mplusMax(), slotsBefore = Quests.slots();
    // Mythisch+: Siegesruhm nur beim ersten Sieg auf dieser Stufe (gewonnen sind alle Stufen unter der höchsten freigeschalteten)
    r.winFame = id !== 'mplus' || k >= maxBefore;
    // Klassenmeisterschaft (nicht in der Tages-Herausforderung und nicht auf Mythisch+)
    const newMastery = MASTERY_DIFFS.includes(id) && !r.mode.daily && !this.mastery(cls.id, id);
    if (MASTERY_DIFFS.includes(id) && !r.mode.daily) { const cw = (this.classWins()[cls.id] ||= {}); cw[id] = (cw[id] || 0) + 1; }
    // Siege je Spezialisierung (Erfolge „Wandelbar“, „Alleskönner“) – nicht in der Tages-Herausforderung
    if (!r.mode.daily && r.player.spec) { const sw = (this.data.lifetime.specWins ||= {}); sw[r.player.spec] = (sw[r.player.spec] || 0) + 1; }
    this.addWin(id, k);
    if (id === 'mplus') { this.bestBy(); const cm = this.data.lifetime.classMplus, c = r.player.cls.id; cm[c] = Math.max(cm[c] || 0, k); }
    this.save();
    // r.unlocks: [{ name, color }] – Einblendung jetzt, Anzeige im Sieg-Fenster und auf dem Abschlussbildschirm
    r.unlocks = (r.unlocks || []).concat(DIFF_ORDER.filter(x => x !== 'mplus' && this.diffUnlocked(x) && !before.includes(x)).map(x => ({ name: DIFFICULTIES[x].name, color: DIFFICULTIES[x].color })));
    if (Quests.slots() > slotsBefore) r.unlocks.push({ name: slotsBefore ? T`${Quests.slots()}. Quest-Platz` : T('Langzeit-Quests'), color: '#ffd100' });
    if (this.mplusMax() > maxBefore) r.unlocks.push({ name: diffInfo('mplus', this.mplusMax()).name, color: DIFFICULTIES.mplus.color });
    if (newMastery) r.unlocks.push({ name: id === 'normal' ? T(MASTERY[cls.id].name) : `${cls.name}: ${T(id === 'heroic' ? MASTERY_HEROIC.name : MASTERY_MYTHIC.name)}`, color: cls.color });
    if (r.unlocks.length) UI.toast(T('Freigeschaltet'), r.unlocks.map(u => esc(u.name)).join(' · '), '', r.unlocks[0].color);
  },

  save() {
    if (DEV_STATE.on) return;   // Dev-Modus: nichts speichern
    safeSet(META_KEY, JSON.stringify(this.data));
  },

  // Volk, gekaufte Verbesserungen und Erbstücke auf einen neuen Helden anwenden
  // opts.heirlooms === false: ohne Erbstücke · Tages-Herausforderung immer ohne (für alle gleich)
  // opts.bare: ganz ohne Vermächtnis (Meisterschaft, Verbesserungen, Erbstücke) – für vergleichbare Bot-Messungen
  applyStart(p, opts = {}) {
    const race = RACES.find(x => x.id === p.race) || RACES[0];
    race.apply(p);
    if (opts.bare) return;
    // Klassenmeisterschaft: Normal-Boni aller Klassen, Heroisch/Mythisch der eigenen (nicht in der Tages-Herausforderung)
    if (!opts.daily) {
      for (const c of CLASSES) if (this.mastery(c.id, 'normal')) MASTERY[c.id].apply(p);
      if (this.mastery(p.cls.id, 'heroic')) { MASTERY[p.cls.id].apply(p); p.talentPoints += 1; }
      if (this.mastery(p.cls.id, 'mythic')) p.masterPick = true;
    }
    for (const u of UPGRADES) {
      const n = this.data.upgrades[u.id] || 0;
      if (n) u.apply(p, n);
    }
    // Alle im Schritt „Bereit“ aktiven Erbstücke zusammen anlegen (die zweite Waffe in die Schildhand)
    if (opts.heirlooms !== false && !opts.daily) {
      const sel = heirloomSelection(p.cls);
      for (const x of heirloomPicks(p.cls).filter(x => sel.includes(x.id) && this.data.heirlooms[x.buy])) {
        const it = makeHeirloom(p, x.buy === 'weapon' || x.offWeapon ? 'weapon' : x.buy, this.data.heirlooms[x.buy], x.hands || 0, !!x.offWeapon);
        p.equip[x.at] = it;
        applyItem(p, it, 1, x.at);
        Codex.findItem(it);
      }
    }
  },

  count(key) {
    this.data.lifetime[key] = (this.data.lifetime[key] || 0) + 1; this.save();
    // Dieselben Ereignisse zählen für die Langzeit-Quests (quests.js)
    const kind = { elites: 'elite', rares: 'rare', quests: 'floorquest', chests: 'chest', rescues: 'rescue' }[key];
    if (kind) Quests.event(kind);
  },

  bossKilled(key) {
    const bk = this.data.lifetime.bossKills;
    bk[key] = (bk[key] || 0) + 1;
    this.save();
    Quests.event('boss');
  },

  check() {
    const r = RUN;
    if (!r) return;
    const cd = this.data.lifetime.classDepth, cls = r.player.cls.id;
    if ((cd[cls] || 0) < r.depth) { cd[cls] = r.depth; this.save(); }
    const by = (this.bestBy()[r.mode.difficulty || 'normal'] ||= {});
    if ((by[cls] || 0) < r.depth) { by[cls] = r.depth; this.save(); }
    const lt = this.data.lifetime;
    if ((lt.maxLevel || 0) < r.player.level) { lt.maxLevel = r.player.level; this.save(); }
    // Sammel-Erfolge (slow: zählen Kompendium, Talente, Orte …) nur alle 25 Runden und am Ende prüfen – sonst kostet jede Runde spürbar Zeit
    const full = r.ended || r.turn % 25 === 0;
    for (const a of ACHIEVEMENTS) if (!this.data.achievements[a.id] && (full || !a.slow) && a.test(r, this.data)) this.unlock(a);
    this.checkClasses();
    if (!r.ended) Quests.check(r);
  },

  unlock(a) {
    this.data.achievements[a.id] = Date.now();
    this.data.fame += a.fame;
    this.data.totalFame += a.fame;
    this.save();
    // Für den Abschlussbildschirm: in diesem Abenteuer errungen
    if (RUN) { (RUN.stats.achvs ||= []).push(a.id); RUN.stats.achvFame = (RUN.stats.achvFame || 0) + a.fame; chronicle(T`Erfolg: ${a.name}`, '#ffd100', 'achv'); }
    log(a.title ? T`Erfolg errungen: ${a.name} (+${a.fame} Ruhm, Titel „${a.title}“)` : T`Erfolg errungen: ${a.name} (+${a.fame} Ruhm)`, 'epic');
    Sound.play('achv');
    UI.achievement(a);
  },

  // Am Ende eines Runs (outcome 'dead', 'quit' oder 'win'): Ruhm gutschreiben, Eintrag in die Ehrenhalle – nur einmal
  endRun(outcome) {
    const r = RUN;
    if (!r || r.ended) return;
    r.ended = true;
    // Schwierigkeit: Ruhm für die Tiefe · Sieg über den Endboss: Siegesruhm (Mythisch+ je Stufe mehr)
    const D = difficulty();
    r.fameGained = Math.round((D.fame * Math.floor(r.depth / (D.famePer || 1)) + (outcome === 'win' && r.winFame !== false ? D.win : 0)) * (1 + (r.player.legacyRenown || 0)));   // Ruhmsucht (Vermächtnis)
    this.data.fame += r.fameGained; this.data.totalFame += r.fameGained;
    if (r.mode.daily) this.data.lifetime.dailies = (this.data.lifetime.dailies || 0) + 1;
    Quests.endRun(r);
    const lt = this.data.lifetime, add = (k, v) => { lt[k] = (lt[k] || 0) + v; };
    this.seedTotals();
    add('runs', 1); add('deaths', outcome === 'dead' ? 1 : 0);
    if (r.stats.won) { const top = activeSchools(r.player)[0]; if (top) (lt.schoolWins ||= {})[top[0]] = (lt.schoolWins[top[0]] || 0) + 1; }   // Erfolg „Viele Wege“
    add('kills', r.stats.kills); add('turns', r.turn);
    add('goldTotal', r.stats.gold); add('bosses', r.stats.bosses || 0);
    // Sammelerfolge über viele Abenteuer (ltRun zählt den laufenden Lauf bis hierher dazu)
    for (const k of ['epicChests', 'epicItems', 'trials', 'craftedEpic', 'enchanted', 'gems', 'legendaries', 'delivered']) add(k, r.stats[k] || 0);
    const dk = r.mode.difficulty + 'Depth';
    this.data.lifetime[dk] = Math.max(this.data.lifetime[dk] || 0, r.depth);
    this.save();
    this.check();
    r.historyEntry = History.add(r, outcome);
  },

  reset() {
    try { localStorage.removeItem(META_KEY); } catch { /* egal */ }
    this.load();
  },

  buyRace(id) {
    const race = RACES.find(x => x.id === id);
    if (!race || this.data.races[id] || this.data.fame < race.cost) return false;
    this.data.fame -= race.cost;
    this.data.races[id] = true;
    this.save();
    return true;
  },

  // Preis des nächsten Rangs (undefined: voll ausgebaut) – steigt mit dem Rang und mit jedem gekauften Rang insgesamt (Teuerung)
  upgradePrice(u) {
    const n = this.data.upgrades[u.id] || 0;
    if (u.infinite) return u.costOf(n);
    if (n >= u.max) return undefined;
    return Math.max(1, Math.round(u.base * LEGACY_SCALE * (n + 1) * (1 + LEGACY_INFLATION * legacyRanks(this.data))));
  },
  // Alle gewöhnlichen Verbesserungen voll ausgebaut? Dann erscheint das Ewige Vermächtnis (Paragon)
  upgradesMaxed() { return UPGRADES.every(u => u.infinite || (this.data.upgrades[u.id] || 0) >= u.max); },
  // Alles zurücksetzen: der gesamte ausgegebene Ruhm (inkl. Ewiges Vermächtnis) kommt zurück
  refundUpgrades() {
    const back = this.data.legacySpent || 0;
    if (!back && !Object.keys(this.data.upgrades).length) return 0;
    this.data.fame += back;
    this.data.legacySpent = 0;
    this.data.upgrades = {};
    this.save();
    return back;
  },

  heirloomPrice(h) { return h.cost[this.data.heirlooms[h.slot] || 0]; },
  // Nächster Rang gesperrt? Liefert den nötigen Grad (Rang 4: Sieg auf Heroisch, Rang 5: auf Mythisch) oder null
  heirloomLocked(h) {
    const need = HEIRLOOM_NEED[(this.data.heirlooms[h.slot] || 0) + 1];
    return need && !((this.winsBy()[need] || 0) > 0) ? need : null;
  },
  // Höchster derzeit kaufbarer Rang eines Platzes
  heirloomCap(h) { return [1, 2, 3, 4, 5].filter(n => n <= h.cost.length && (!HEIRLOOM_NEED[n] || (this.winsBy()[HEIRLOOM_NEED[n]] || 0) > 0)).pop(); },
  buyHeirloom(slot) {
    const h = HEIRLOOMS.find(x => x.slot === slot), price = h && this.heirloomPrice(h);
    if (price === undefined || this.data.fame < price || this.heirloomLocked(h)) return false;
    this.data.fame -= price;
    this.data.heirlooms[slot] = (this.data.heirlooms[slot] || 0) + 1;
    this.save();
    return true;
  },

  buyUpgrade(id) {
    const u = UPGRADES.find(x => x.id === id), price = u && this.upgradePrice(u);
    if (price === undefined || this.data.fame < price || (u.infinite && !this.upgradesMaxed())) return false;
    this.data.fame -= price;
    this.data.legacySpent = (this.data.legacySpent || 0) + price;
    this.data.upgrades[id] = (this.data.upgrades[id] || 0) + 1;
    this.save();
    return true;
  },
};

Meta.load();
