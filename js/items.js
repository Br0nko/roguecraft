'use strict';
// Beute & Ausrüstung: Seltenheiten, Gegenstandsgenerierung, Anlegen, Taschen.
// Beute ist "persönlich": Waffen- und Rüstungstypen passen immer zur gespielten Klasse.

const BAG_SIZE = 12;

const SLOTS = {
  weapon:  { name: 'Waffe', glyph: ')' },
  offhand: { name: 'Schildhand', glyph: '(' },
  head:    { name: 'Kopf', glyph: '^' },
  chest:   { name: 'Brust', glyph: '[' },
  hands:   { name: 'Hände', glyph: '{' },
  feet:    { name: 'Füße', glyph: '_' },
  trinket: { name: 'Schmuck', glyph: '"' },
};
const SLOT_ORDER = ['weapon', 'offhand', 'head', 'chest', 'hands', 'feet', 'trinket'];
// Rüstungsteile (Platz „Rüstung“ der Gefährten, Schmied, Sockel …)
const ARMOR_SLOTS = ['head', 'chest', 'hands', 'feet'];
// Hände und Füße je Rüstungsart – Mehrzahl-Wörter (Genus 'p', graue Endung -e)
const HANDS_FEET = {
  plate: { hands: ['Panzerhandschuhe', 'p'], feet: ['Plattenstiefel', 'p'] },
  cloth: { hands: ['Handschuhe', 'p'], feet: ['Sandalen', 'p'] },
  leather: { hands: ['Lederhandschuhe', 'p'], feet: ['Lederstiefel', 'p'] },
  mail: { hands: ['Kettenhandschuhe', 'p'], feet: ['Kettenstiefel', 'p'] },
};

// mult: Stärke der Werte · affixes: Anzahl Zusatzwerte · w: Grundgewicht beim Auswürfeln (Legendär nie zufällig, siehe genLegendary)
// Seltenheitsstufen als Namen (Index in RARITIES) – statt nackter Zahlen im Code; Erbstücke: HEIRLOOM
const R_POOR = 0, R_COMMON = 1, R_UNCOMMON = 2, R_RARE = 3, R_EPIC = 4, R_LEGEND = 5;
// Verkaufswert je Seltenheit (Vielfaches des Grundwerts; Erbstücke unverkäuflich) – auch für die Anzeige im Kompendium
const RARITY_VALUE = [0.5, 1, 2, 4, 8, 16, 0];
const CHEST_GREY_W = 6;   // Gewicht von „Schlecht“ in Truhen (sonst 18)
const RARITIES = [
  { name: 'Schlecht', color: '#9d9d9d', mult: 0.7, affixes: 0, w: 18 },
  { name: 'Gewöhnlich', color: '#ffffff', mult: 1, affixes: 0, w: 40 },
  { name: 'Selten', color: '#1eff00', mult: 1.15, affixes: 1, w: 30 },
  { name: 'Rar', color: '#0070dd', mult: 1.3, affixes: 2, w: 5 },
  { name: 'Episch', color: '#a335ee', mult: 1.5, affixes: 3, w: 1.5 },
  { name: 'Legendär', color: '#ff8000', mult: 1.7, affixes: 3, w: 0 },
  { name: 'Erbstück', color: '#00ccff', mult: 1, affixes: 0, w: 0 },   // nur aus dem Vermächtnis (siehe Erbstücke)
];

// Nomen mit Genus (für die Adjektivendung grauer Gegenstände) · main: Attribute, die Waffen dieser Klasse tragen
// hybrid: Nahkämpfer, dessen Fähigkeiten auch mit Zaubermacht wachsen (Intelligenz darf auf seine Ausrüstung)
// offhand: [Nomen, Genus, Art] – shield (Rüstung & Ausdauer), focus (Zaubermacht & Intelligenz), quiver (Schaden & Beweglichkeit), parry (Ausweichen & Beweglichkeit)
const GEAR = {
  warrior: { armor: 1.05, main: ['str'], weapon: [['Langschwert', 'n'], ['Streitaxt', 'f'], ['Kriegshammer', 'm', 2], ['Breitschwert', 'n'], ['Zweihänder', 'm', 2]], head: ['Plattenhelm', 'm'], chest: ['Brustplatte', 'f'], offhand: ['Schild', 'm', 'shield'] },
  mage:    { armor: 0.5, caster: true, main: ['int'], weapon: [['Stab', 'm', 2], ['Zauberstab', 'm'], ['Kristallstab', 'm', 2]], head: ['Kapuze', 'f'], chest: ['Robe', 'f'], offhand: ['Zauberbuch', 'n', 'focus'] },
  rogue:   { armor: 0.9, main: ['agi', 'str'], weapon: [['Dolch', 'm'], ['Kurzschwert', 'n'], ['Klinge', 'f']], head: ['Lederkappe', 'f'], chest: ['Lederwams', 'n'], offhand: ['Parierdolch', 'm', 'parry'] },
  hunter:  { armor: 0.9, main: ['agi'], weapon: [['Langbogen', 'm', 2], ['Armbrust', 'f', 2], ['Kurzbogen', 'm', 2]], head: ['Kettenhaube', 'f'], chest: ['Kettenhemd', 'n'], offhand: ['Köcher', 'm', 'quiver'] },
  priest:  { armor: 0.5, caster: true, main: ['int'], weapon: [['Streitkolben', 'm'], ['Zepter', 'n'], ['Stab', 'm', 2]], head: ['Kapuze', 'f'], chest: ['Robe', 'f'], offhand: ['Reliquie', 'f', 'focus'] },
  paladin: { armor: 1.05, hybrid: true, main: ['str', 'int'], weapon: [['Streithammer', 'm', 2], ['Langschwert', 'n'], ['Streitkolben', 'm']], head: ['Plattenhelm', 'm'], chest: ['Brustplatte', 'f'], offhand: ['Schild', 'm', 'shield'] },
  warlock: { armor: 0.5, caster: true, main: ['int'], weapon: [['Zauberstab', 'm'], ['Ritualdolch', 'm'], ['Stab', 'm', 2]], head: ['Kapuze', 'f'], chest: ['Robe', 'f'], offhand: ['Schädel', 'm', 'focus'] },
  druid:   { armor: 0.8, caster: true, main: ['int'], weapon: [['Stab', 'm', 2], ['Kristallstab', 'm', 2], ['Streitkolben', 'm']], head: ['Lederkappe', 'f'], chest: ['Lederwams', 'n'], offhand: ['Götze', 'm', 'focus'] },
  shaman:  { armor: 0.95, hybrid: true, main: ['str', 'int'], weapon: [['Streitkolben', 'm'], ['Streitaxt', 'f'], ['Stab', 'm', 2]], head: ['Kettenhaube', 'f'], chest: ['Kettenhemd', 'n'], offhand: ['Schild', 'm', 'shield'] },
};
// Hände und Füße nach Rüstungsart der Klasse
for (const [cls, kind] of Object.entries({ warrior: 'plate', paladin: 'plate', mage: 'cloth', priest: 'cloth', warlock: 'cloth', rogue: 'leather', druid: 'leather', hunter: 'mail', shaman: 'mail' }))
  Object.assign(GEAR[cls], HANDS_FEET[kind]);

// ---------------------------------------------------------------- Einhand, Zweihand, Beidhändigkeit
// Waffen mit drittem Eintrag 2 sind Zweihänder: stärkere Werte (TWO_HAND_MULT), belegen aber auch die Schildhand –
// außer beim Jäger, dessen Köcher zum Bogen gehört. Krieger und Schurke führen auf Wunsch eine zweite Einhandwaffe
// in der Schildhand; deren Waffenschaden zählt zur Hälfte (OFFHAND_DMG), ihre übrigen Werte voll.
const TWO_HAND_MULT = 1.5, OFFHAND_DMG = 0.5, DUAL_WIELD = ['warrior', 'rogue'];
const WEAPON_HANDS = {};
for (const g of Object.values(GEAR)) for (const w of g.weapon) WEAPON_HANDS[w[0]] = w[2] || 1;
const handsOf = item => (item && item.slot === 'weapon' ? item.hands || WEAPON_HANDS[item.type] || 1 : 0);
// Schamane: Beidhändigkeit erst mit der Spezialisierung Verstärkung
const canDualWield = p => DUAL_WIELD.includes(p.cls.id) || p.spec === 'enhance';
const blocksOffhand = (p, item) => handsOf(item) === 2 && !p.cls.ranged;
const wornSlot = (p, item) => (item ? SLOT_ORDER.find(s => p.equip[s] === item) || null : null);
// Plätze, auf die ein Gegenstand passt: Einhandwaffen bei Beidhändern auch in die Schildhand
const slotsFor = (p, item) => (item.slot === 'weapon' && canDualWield(p) && handsOf(item) === 1 ? ['weapon', 'offhand'] : [item.slot]);
const handsName = item => (isRangedKind(ITEM_KIND[item.type]) ? T('Distanz') : handsOf(item) === 2 ? T('Zweihändig') : T('Einhändig'));

// ---------------------------------------------------------------- Legendäre Gegenstände & Sets
// Legendär: fester Name, einzigartiger Effekt (Abfrage über legendItem) – nur aus Boss-, Prunk- und Truhen seltener Gegner
const LEGENDARIES = {
  chain:     { slot: 'weapon', name: 'Sturmrufer', desc: 'Jeder direkte Treffer springt mit 50% Schaden auf einen weiteren Gegner in der Nähe über.', flavor: 'Wo er trifft, folgt der Donner.' },
  reaper:    { slot: 'weapon', name: 'Seelenernter', desc: 'Jeder besiegte Gegner stellt 8% Eurer max. Gesundheit und Eurer Ressource wieder her.', flavor: 'Jede Ernte macht die Klinge hungriger.' },
  oracle:    { slot: 'head', name: 'Krone des Orakels', desc: '+2 Sichtweite und +8% kritische Trefferchance.', flavor: 'Sie zeigt, was hinter der nächsten Ecke lauert – meistens.' },
  phoenix:   { slot: 'chest', name: 'Phönixgewand', desc: 'Einmal pro Ebene: überlebt tödlichen Schaden mit 30% Gesundheit.', flavor: 'Aus der Asche, wieder und wieder.' },
  hourglass: { slot: 'trinket', name: 'Sanduhr der Zeitlosen', desc: 'Abklingzeit aller Fähigkeiten −1 Runde.', flavor: 'Der Sand rinnt nach oben, wenn niemand hinsieht.' },
  aegis:     { slot: 'offhand', name: 'Ägis der Ewigen Wacht', desc: 'Jeder vierte Treffer gegen Euch wird vollständig abgewehrt.', flavor: 'Kein Wächter schläft, solange sie getragen wird.' },
  // Erweiterung (die Chance auf einen legendären Fund bleibt gleich – genLegendary wählt nur unter mehr Möglichkeiten)
  warlord:   { slot: 'head', name: 'Krone des Kriegsherrn', desc: 'Jeder besiegte Gegner verkürzt alle Abklingzeiten um 1 Runde.', flavor: 'Schwer ist das Haupt, das sie trägt – leicht der Sieg.' },
  thornmail: { slot: 'chest', name: 'Dornenpanzer der Brutmutter', desc: 'Nahkampf-Angreifer erleiden 40% des Schadens, den sie Euch zufügen.', flavor: 'Die Brut hat ihre Mutter nie vergessen.' },
  starwatch: { slot: 'chest', name: 'Mantel der Sternenwacht', desc: 'Ihr regeneriert auch im Kampf 1% Eurer max. Gesundheit pro Runde.', flavor: 'Gewebt aus Nächten, in denen niemand schlief.' },
  bloodstone:{ slot: 'trinket', name: 'Blutstein des Vampirfürsten', desc: '8% Eures direkten Schadens heilen Euch.', flavor: 'Er pocht noch immer, warm und durstig.' },
  tempest:   { slot: 'trinket', name: 'Herz des Sturms', desc: 'Fähigkeiten kosten 20% weniger.', flavor: 'Es schlägt im Takt eines fernen Gewitters.' },
  // Hände und Füße (je eines)
  stormfists:{ slot: 'hands', name: 'Fäuste des Sturmzorns', desc: '+50% Krit-Schaden.', flavor: 'Für Hände, die keine Geduld kennen.' },
  swifttread:{ slot: 'feet', name: 'Treter der Flinkheit', desc: 'Ihr könnt nicht verlangsamt werden. +10% Ausweichen.', flavor: 'Wer sie trägt, kommt an, bevor er losgeht.' },
  winterbite:{ slot: 'weapon', name: 'Winterbiss', desc: 'Direkte Treffer verlangsamen 2 Runden. +25% Schaden gegen verlangsamte oder bewegungsunfähige Ziele.', flavor: 'Ihr Kuss ist kälter als jedes Grab.' },
};

// Legendäre Waffen wirken nur in der Haupthand (wie Waffenverzauberungen) – sonst wirkten zwei zugleich
const legendItem = id => {
  if (!RUN) return null;
  const eq = RUN.player.equip;
  if (LEGENDARIES[id] && LEGENDARIES[id].slot === 'weapon') return eq.weapon && eq.weapon.legend === id ? eq.weapon : null;
  return Object.values(eq).find(i => i && i.legend === id) || null;
};

// ---------------------------------------------------------------- Ausrüstung der Gefährten (Plätze; Werte in services.js)
// Drei Plätze: Waffe (nur Waffen – keine Schildhand-Teile wie Schild, Fokus, Köcher), Rüstung (Kopf, Brust, Hände oder Füße), Schmuck
const COMP_SLOTS = ['weapon', 'armor', 'trinket'];
const COMP_SLOT_NAMES = { weapon: 'Waffe', armor: 'Rüstung', trinket: 'Schmuck' };
const COMP_SLOT_ICON = { weapon: 'weapon', armor: 'chest', trinket: 'trinket' };
// Platz am Gefährten – null: passt nicht (Schildhand-Teile; geprüft über den Platz, also jede Schildhand-Art) und Erbstücke
// (gebunden, wachsen nur am Helden mit)
const compSlotOf = item => (item.slot === 'offhand' || item.heirloom ? null : item.slot === 'weapon' ? 'weapon' : item.slot === 'trinket' ? 'trinket' : 'armor');
const emptyCompGear = () => ({ weapon: null, armor: null, trinket: null });
// Plätze eines Gefährten – ältere Spielstände (ein einzelner Gegenstand) werden dabei umgestellt
function compGear(a) {
  if (!a.gear) a.gear = emptyCompGear();
  else if (a.gear.slot) { const it = a.gear; a.gear = emptyCompGear(); a.gear[compSlotOf(it)] = it; }
  return a.gear;
}
const compItems = a => (a && a.gear ? Object.values(compGear(a)).filter(Boolean) : []);
// Lebender Gefährte aus der Taverne (sonst null) · ist e dieser Gefährte?
const compOf = () => (RUN && RUN.ally && RUN.ally.comp && RUN.ally.hp > 0 ? RUN.ally : null);
const isComp = e => !!e && e === compOf();
// Legendärer Effekt für den Helden bzw. den Gefährten (wer das Teil trägt)
const legendOn = (e, id) => !!e && (e.kind === 'player' ? !!legendItem(id) : isComp(e) && compItems(e).some(it => it.legend === id));
// Set-Wirkung: vollständige Sets gelten für Held und Gefährten
const setOn = (e, id) => !!e && (e.kind === 'player' || isComp(e)) && setActive(id);
// Legendäres, das am Gefährten anders wirkt (sonst gilt die normale Beschreibung)
const COMP_LEGEND_TEXT = {
  hourglass: 'Abklingzeit seiner Sonderfähigkeit „Jetzt!“ −3 Runden.',
  tempest: 'Abklingzeit seiner Sonderfähigkeit „Jetzt!“ −2 Runden.',
  warlord: 'Jeder besiegte Gegner verkürzt seine Sonderfähigkeit um 1 Runde.',
  oracle: '+8% kritische Trefferchance.',
  reaper: 'Jeder besiegte Gegner heilt ihn um 8%.',
  phoenix: 'Einmal pro Ebene: Bei tödlichem Schaden überlebt er mit 30% Gesundheit.',
  aegis: 'Jeder vierte Treffer gegen ihn wird vollständig abgewehrt.',
  thornmail: 'Nahkampf-Angreifer erleiden 40% des Schadens, den sie ihm zufügen.',
  starwatch: 'Er regeneriert auch im Kampf 1% seiner max. Gesundheit pro Runde.',
  bloodstone: '8% seines direkten Schadens heilen ihn.',
  stormfists: 'Sein Krit-Schaden steigt um 50%.',
  swifttread: 'Er kann nicht verlangsamt werden. +10% Ausweichen gegen Nahkampfangriffe.',
};
const compLegendText = id => T(COMP_LEGEND_TEXT[id] || (LEGENDARIES[id] && LEGENDARIES[id].desc) || '');

// Waffenständer: mindestens episch – je Teil 20% legendär (passend zum Platz), sonst episch mit 40% Set-Chance
// (zählt erst beim Nehmen als legendärer Fund, siehe openArmory)
const ARMORY_LEGEND = 0.2, ARMORY_SET = 0.4;
function armoryItem(slot, ilvl = RUN.depth + 1) {
  const r = RUN;
  if (r.rng.chance(ARMORY_LEGEND)) {
    const ids = Object.keys(LEGENDARIES).filter(id => LEGENDARIES[id].slot === slot);
    if (ids.length) { const it = genItem(ilvl, 0, { slot, rarity: 5 }); it.legend = r.rng.pick(ids); it.name = nameItem(it); return it; }
  }
  return genItem(ilvl, 0, { slot, rarity: 4, setChance: ARMORY_SET });
}

function genLegendary(ilvl) {
  const id = RUN.rng.pick(Object.keys(LEGENDARIES));
  const it = genItem(ilvl, 0, { slot: LEGENDARIES[id].slot, rarity: 5 });
  it.legend = id;
  it.name = nameItem(it);
  RUN.stats.legendaries = (RUN.stats.legendaries || 0) + 1;
  return it;
}

// ---------------------------------------------------------------- Erbstücke
// Mit Ruhm im Vermächtnis gekauft (Rang 1–3 je Platz, siehe HEIRLOOMS in meta.js). Jeder neue Held startet damit;
// Gegenstandsstufe = Heldenstufe, die Werte wachsen bei jedem Stufenaufstieg mit. Rang 1–3 hat die Grundwerte von
// Gewöhnlich, Selten und Rar – ohne Zusatzwerte (gemessen: alle auf Rang 3 ≈ +1 Ebene im Schnitt).
// Gebunden: nicht verkaufbar und nicht aufwertbar. Verzauberung und Edelstein gehören zum Platz und wirken auch mit Erbstück.
// Rang 4/5 (nach Siegen auf Heroisch/Mythisch): Werte wie Episch/Legendär plus feste Zusatzwerte je Platz (HEIRLOOM_BONUS:
// Rang 4 der erste, Rang 5 beide). Die zweite Waffe in der Schildhand zählt als Schildhand.
const HEIRLOOM = 6, HEIRLOOM_RANK_RARITY = [1, 2, 3, 4, 5], HEIRLOOM_RANGED_DMG = 1.5;
// Schild-Erbstück des Kriegers: Ausdauer und Zusatzwerte etwas schwächer – mit Schild war der Krieger im Endgame (M+) klar vorn,
// auf Normal (ohne Erbstücke) aber im Mittelfeld
const HEIRLOOM_SHIELD_WARRIOR = 0.6;   // 2026-12-05 0.7 → 0.6 (R2: Krieger M+10 70% gegenüber Mittel 53); 0.45 getestet (R4): ohne Wirkung
// Zaubermacht der Erbstück-Waffe und -Schildhand des Hexenmeisters: ohne Erbstücke im Mittelfeld, mit ihnen (M+) klar hinten
// (R3: M+10 33% gegenüber Mittel 52)
const HEIRLOOM_SPELL_WARLOCK = 1.4;
const heirSpellMult = cls => (cls.id === 'warlock' ? HEIRLOOM_SPELL_WARLOCK : 1);
const HEIRLOOM_BONUS = { weapon: ['crit', 'haste'], offhand: ['vers', 'dodge'], head: ['haste', 'crit'], chest: ['vers', 'sta'],
  hands: ['crit', 'sta'], feet: ['dodge', 'haste'], trinket: ['crit', 'vers'] };
// bonusSlot: ein Platz oder mehrere (Zweihänder: Waffe + Schildhand)
function heirloomAffixes(bonusSlot, rank, ilvl, mult = 1) {
  const m = RARITIES[HEIRLOOM_RANK_RARITY[rank - 1]].mult * mult;
  return [].concat(bonusSlot).flatMap(s => (HEIRLOOM_BONUS[s] || []).slice(0, Math.max(0, rank - 3)))
    .map(id => ({ id, v: Math.max(1, Math.round(AFFIXES[id].base(ilvl) * m)) }));
}
// Welche Zusatzwerte ein Erbstück trägt: die zweite Waffe die der Schildhand; ein Zweihänder (Nahkampf und Zauber, nicht
// Fernkampf – der Köcher bleibt dort frei) zusätzlich die der Schildhand, die er belegt (sonst wäre Waffe + Schild klar stärker)
// Faktor des Krieger-Schilds (nur das Schild selbst, nicht der Zweihänder mit Schildhand-Werten)
const heirShieldMult = (cls, slot) => (cls.id === 'warrior' && slot === 'offhand' ? HEIRLOOM_SHIELD_WARRIOR : 1);
const heirloomBonusSlots = (cls, slot, hands, off) => (off ? 'offhand' : slot === 'weapon' && hands === 2 && !cls.ranged ? ['weapon', 'offhand'] : slot);
// Erste Waffenart der Klasse mit hands Händen (ohne Angabe: die erste überhaupt)
const heirloomWeaponNoun = (cls, hands) => { const ws = GEAR[cls.id].weapon; return (hands && ws.find(w => (w[2] || 1) === hands)) || ws[0]; };

// Grundwerte wie bei genItem, aber ohne Zufall (Seeds bleiben gleich): gewählte Waffenart und erstes Hauptattribut der Klasse
function heirloomBase(cls, slot, rank, ilvl, hands) {
  const g = GEAR[cls.id], m = RARITIES[HEIRLOOM_RANK_RARITY[rank - 1]].mult, base = {};
  if (slot === 'offhand') {
    const kind = g.offhand[2];
    if (kind === 'shield') { base.armor = Math.max(1, Math.round((1 + ilvl * 0.4) * m)); base.sta = Math.round(ilvl * 0.3 * m * heirShieldMult(cls, slot)); }
    else if (kind === 'focus') { base.spell = Math.max(1, Math.round((0.5 + ilvl * 0.4) * m * heirSpellMult(cls))); base.int = Math.round(ilvl * 0.3 * m); }
    else if (kind === 'quiver') { base.atkHi = Math.max(1, Math.round(ilvl * 0.35 * m)); base.agi = Math.round(ilvl * 0.3 * m); }
    else { base.dodge = Math.max(1, Math.round((2 + ilvl * 0.2) * m)); base.agi = Math.round(ilvl * 0.3 * m); }
  } else if (slot === 'weapon') {
    const mw = m * ((hands || heirloomWeaponNoun(cls)[2] || 1) === 2 ? TWO_HAND_MULT : 1);
    const ra = cls.ranged ? HEIRLOOM_RANGED_DMG : 1;   // Fernkampf (Jäger): mehr Waffenschaden – skalierte im Endgame am schwächsten
    if (g.caster) { base.atkHi = Math.round(ilvl * 0.5 * mw); base.spell = Math.max(1, Math.round((1 + ilvl * 0.8) * mw * heirSpellMult(cls))); }
    else { base.atkLo = Math.round(ilvl * 0.5 * mw * ra); base.atkHi = Math.max(1, Math.round((1 + ilvl) * mw * ra)); }
    if (g.hybrid) base.spell = Math.max(1, Math.round((0.5 + ilvl * 0.4) * mw));   // Hybride (Paladin, Schamane): Fähigkeiten wachsen auch mit Zaubermacht
    base[g.main[0]] = Math.max(1, Math.round((1 + ilvl * 0.35) * mw));
  } else if (ARMOR_SLOTS.includes(slot)) {
    Object.assign(base, armorBase(g, slot, ilvl, m));
  } else {
    // Schmuck hat sonst nur Zusatzwerte – als Erbstück Hauptattribut und Ausdauer
    base[g.main[0]] = Math.max(1, Math.round((1 + ilvl * 0.4) * m));
    base.sta = Math.max(1, Math.round(ilvl * 0.35 * m));
  }
  return base;
}

// Erbstück für Klasse cls auf Stufe lvl (ohne uid – auch als Vorschau in der Klassenwahl)
// hands: Waffenart (1/2) · offWeapon: zweite Waffe für die Schildhand (Einhand, Zusatzwerte wie Schildhand)
function heirloomItem(cls, slot, rank, lvl, hands = 0, offWeapon = false) {
  const g = GEAR[cls.id], noun = slot === 'weapon' ? heirloomWeaponNoun(cls, offWeapon ? 1 : hands) : slot === 'trinket' ? TRINKETS[0] : g[slot];
  const h = slot === 'weapon' ? noun[2] || 1 : 0;
  const item = { uid: 0, slot, type: noun[0], genus: noun[1], adj: 0, epic: 0, rarity: HEIRLOOM, ilvl: lvl,
    base: heirloomBase(cls, slot, rank, lvl, h), affixes: heirloomAffixes(heirloomBonusSlots(cls, slot, h, offWeapon), rank, lvl, heirShieldMult(cls, slot)), heirloom: rank };
  if (slot === 'weapon') item.hands = h;
  if (offWeapon) item.heirOff = true;
  item.name = nameItem(item);
  return item;
}

// Stufe der Erbstücke: Heldenstufe + Meisterhafte Ausrüstung
const heirLevel = p => p.level + (p.ilvlBonus || 0);

function makeHeirloom(p, slot, rank, hands = 0, offWeapon = false) {
  const item = heirloomItem(p.cls, slot, rank, heirLevel(p), hands, offWeapon);
  item.uid = RUN.nextId++;
  return item;
}

// Nach einem Stufenaufstieg: alle Erbstücke (angelegt oder in den Taschen) auf die neue Stufe bringen
function rescaleHeirlooms(p) {
  for (const it of [...SLOT_ORDER.map(s => p.equip[s]), ...p.bag]) {
    const lv = heirLevel(p);
    if (!it || !it.heirloom || it.ilvl === lv) continue;
    mutateItem(it, () => {
      it.ilvl = lv;
      it.base = heirloomBase(p.cls, it.slot, it.heirloom, lv, it.hands);
      it.affixes = heirloomAffixes(heirloomBonusSlots(p.cls, it.slot, it.hands, it.heirOff), it.heirloom, lv, heirShieldMult(p.cls, it.slot));
    });
  }
}

// Sets aus zwei Teilen: epische Gegenstände sind manchmal Set-Teile; beide angelegt = Bonus.
// stats: [Zusatzwert, Faktor] – Wert wie ein epischer Zusatzwert auf der Stufe des schwächeren Teils (wächst also mit) · fx: eigene Wirkung (im Code per setActive)
// cls: nur diese Klassen finden Teile des Sets – jede Klasse hat für jeden Platz mindestens ein Set.
// old: frühere reine Werte-Sets – keine neuen Teile mehr (vorhandene wirken weiter); es bleiben die neun Sets mit eigener Wirkung.
// Waffe + Schildhand in einem Set: der Waffenteil ist immer eine Einhandwaffe (sonst ließe sich das Set nie vervollständigen).
const SETS = {
  guardian: { old: true, name: 'Rüstung des Wächters', suffix: 'des Wächters', slots: ['head', 'chest'], stats: [['armor', 1], ['sta', 1]], cls: ['warrior', 'paladin'] },
  storm:    { old: true, name: 'Insignien des Sturms', suffix: 'des Sturms', slots: ['weapon', 'trinket'], stats: [['crit', 1], ['haste', 1]],
    cls: ['warrior', 'rogue', 'hunter', 'paladin', 'shaman'] },
  arcanist: { old: true, name: 'Werkzeug des Arkanisten', suffix: 'des Arkanisten', slots: ['weapon', 'offhand'], stats: [['spellpow', 1.5], ['int', 1]],
    cls: ['mage', 'priest', 'warlock', 'druid', 'paladin', 'shaman'] },
  shadow:   { old: true, name: 'Gewand der Schatten', suffix: 'der Schatten', slots: ['chest', 'trinket'], stats: [['dodge', 1], ['agi', 1]], cls: ['rogue', 'hunter', 'druid'] },
  seer:     { old: true, name: 'Gewänder des Sehers', suffix: 'des Sehers', slots: ['head', 'chest'], stats: [['spellpow', 1], ['sta', 1]], cls: ['mage', 'priest', 'warlock'] },
  gladiator:{ old: true, name: 'Rüstung des Gladiators', suffix: 'des Gladiators', slots: ['head', 'chest'], stats: [['ap', 1], ['vers', 1]],
    cls: ['warrior', 'rogue', 'hunter', 'paladin', 'shaman'] },
  balance:  { old: true, name: 'Siegel des Gleichgewichts', suffix: 'des Gleichgewichts', slots: ['weapon', 'trinket'], stats: [['vers', 1], ['sta', 1]],
    cls: ['warrior', 'mage', 'rogue', 'hunter', 'priest', 'paladin', 'warlock', 'druid', 'shaman'] },
  ranger:   { old: true, name: 'Riemenzeug des Waldläufers', suffix: 'des Waldläufers', slots: ['chest', 'trinket'], stats: [['ap', 1], ['agi', 1]], cls: ['hunter', 'rogue'] },
  // mit eigener Wirkung
  berserker:{ name: 'Rüstzeug des Berserkers', suffix: 'des Berserkers', slots: ['weapon', 'head'], stats: [['ap', 1.5]], fx: 'Unter 35% Gesundheit +20% Schaden.',
    cls: ['warrior', 'rogue', 'hunter', 'paladin', 'shaman'] },
  bastion:  { name: 'Wehr der Bastion', suffix: 'der Bastion', slots: ['offhand', 'chest'], stats: [['armor', 1.5]], fx: '−10% erlittener Schaden.',
    cls: ['warrior', 'paladin', 'shaman'] },
  wild:     { name: 'Fell der Wildnis', suffix: 'der Wildnis', slots: ['head', 'trinket'], stats: [['sta', 1.5]], fx: 'Begleittiere, Leerwandler und Gefährten haben 30% mehr Gesundheit und Schaden.',
    cls: ['hunter', 'druid', 'shaman'] },
  lightbringer: { name: 'Ornat des Lichtbringers', suffix: 'des Lichtbringers', slots: ['chest', 'offhand'], stats: [['spi', 1.5]], fx: '+20% erhaltene Heilung.',
    cls: ['priest', 'paladin', 'druid', 'shaman', 'mage', 'warlock'] },
  void:     { name: 'Insignien der Leere', suffix: 'der Leere', slots: ['weapon', 'trinket'], stats: [['spellpow', 1.5]], fx: 'Schaden über Zeit +25%.',
    cls: ['mage', 'warlock', 'priest', 'druid'] },
  tracker:  { name: 'Ausrüstung des Fährtenlesers', suffix: 'des Fährtenlesers', slots: ['offhand', 'chest'], stats: [['crit', 1.5]], fx: '+15% Schaden gegen Bosse, Mini-Bosse, rare und Elite-Gegner.',
    cls: ['rogue', 'hunter'] },
  // Hände und Füße: Dreier-Sets mit gestuftem Bonus – ab 2 Teilen die Werte, mit allen 3 Teilen zusätzlich die Wirkung
  conqueror:{ name: 'Stahl des Eroberers', suffix: 'des Eroberers', slots: ['chest', 'hands', 'feet'], stats: [['armor', 1], ['str', 1]],
    fx: 'Nach jedem besiegten Gegner 2 Runden lang −20% erlittener Schaden.', cls: ['warrior', 'paladin', 'shaman'] },
  windrunner:{ name: 'Schritte des Windläufers', suffix: 'des Windläufers', slots: ['hands', 'feet', 'trinket'], stats: [['haste', 1], ['agi', 1]],
    fx: 'Nach jedem Ausweichen trifft Euer nächster Angriff kritisch.', cls: ['rogue', 'hunter', 'druid', 'warrior', 'paladin'] },
  starcaller:{ name: 'Gewirk des Sternenrufers', suffix: 'des Sternenrufers', slots: ['head', 'hands', 'feet'], stats: [['spellpow', 1], ['int', 1]],
    fx: 'Fähigkeiten kosten 10% weniger.', cls: ['mage', 'priest', 'warlock', 'druid', 'shaman', 'paladin'] },
  pilgrim:  { old: true, name: 'Pfad des Pilgers', suffix: 'des Pilgers', slots: ['feet', 'trinket'], stats: [['sta', 1], ['vers', 1]],
    cls: ['warrior', 'mage', 'rogue', 'hunter', 'priest', 'paladin', 'warlock', 'druid', 'shaman'] },
};
// Früher 30% – aber nur für Plätze, für die die Klasse ein Set hatte (im Schnitt 78%). Jetzt hat jede Klasse für jeden Platz eines,
// deshalb 23,5%: Der Anteil der Set-Teile unter den epischen Gegenständen bleibt gleich.
const SET_CHANCE = 0.235;
const SET_MULT = 1.5;   // wie Episch (RARITIES[4].mult)
const setOneHand = id => SETS[id].slots.includes('weapon') && SETS[id].slots.includes('offhand');

// Werte eines Sets auf Gegenstandsstufe ilvl: { Zusatzwert: Wert }
function setStats(id, ilvl) {
  const out = {};
  for (const [k, f] of SETS[id].stats) out[k] = Math.max(1, Math.round(AFFIXES[k].base(ilvl) * SET_MULT * f));
  return out;
}
// Text der Set-Werte, z. B. „+12 Rüstung, +9 Ausdauer“ (mit Wirkung)
// Dreier-Sets: Werte ab 2 Teilen, Wirkung mit allen Teilen („Mit 3 Teilen: …“)
function setText(id, ilvl, fx = true) {
  const S = SETS[id], parts = Object.entries(setStats(id, ilvl)).map(([k, v]) => '+' + statLabel(k, v));
  const tiered = S.slots.length > 2;
  return (tiered ? T('Ab 2 Teilen: ') : '') + parts.join(', ') + (fx && S.fx ? '. ' + (tiered ? T`Mit ${S.slots.length} Teilen: ` : '') + S.fx : '');
}
// Set-Stufen für den Tooltip: [[Teile, Text], …] – Werte ab 2 Teilen, die Wirkung mit allen (Zweier-Sets: eine Stufe)
function setTiers(id, ilvl) {
  const S = SETS[id], stats = Object.entries(setStats(id, ilvl)).map(([k, v]) => '+' + statLabel(k, v)).join(', ');
  if (S.slots.length > 2) return [[2, stats], ...(S.fx ? [[S.slots.length, S.fx]] : [])];
  return [[2, stats + (S.fx ? '. ' + S.fx : '')]];
}
// Set-Teil für Platz s: beim Helden angelegt oder vom Gefährten getragen (Sets teilen sich Held und Gefährte)
const setPiece = (p, id, s) => (p.equip[s] && p.equip[s].set === id ? p.equip[s] : compItems(compOf()).find(it => it.set === id && it.slot === s) || null);
const setCount = (p, id) => SETS[id].slots.filter(s => setPiece(p, id, s)).length;
// Stufe der Set-Werte: das schwächste vorhandene Teil
const setLevel = (p, id) => Math.min(...SETS[id].slots.map(s => setPiece(p, id, s)).filter(Boolean).map(it => it.ilvl));
// Trägt der Gefährte Teile dieses Sets?
const setShared = id => compItems(compOf()).some(it => it.set === id);

// Sets mit Werten (Held und Gefährte zusammen): ab 2 Teilen · Sets mit Wirkung: alle Teile
const activeSets = p => Object.keys(SETS).filter(id => setCount(p, id) >= 2);
const fullSets = p => Object.keys(SETS).filter(id => setCount(p, id) === SETS[id].slots.length);
const setActive = id => !!(RUN && RUN.player.fullSets && RUN.player.fullSets.includes(id));

// Set-Boni nachführen: als „unsichtbarer Gegenstand“ über applyItem (Attribute, Angriffskraft, Tempo … wie bei Ausrüstung).
// p.setBonus: zuletzt angewendete Werte (ältere Spielstände: gleiche Schlüssel, nur feste Zahlen)
function refreshSets(p) {
  const ids = activeSets(p), want = {};
  for (const id of ids) {
    for (const [k, v] of Object.entries(setStats(id, setLevel(p, id)))) { const key = k === 'spellpow' ? 'spell' : k; want[key] = (want[key] || 0) + v; }
  }
  const had = p.setBonus || {};
  const fxBefore = (p.fullSets || []).join(), full = fullSets(p);
  p.activeSets = ids;
  p.fullSets = full;
  if (full.length && RUN) RUN.stats.setComplete = true;
  if (fxBefore !== full.join() && RUN) { if (RUN.pet) refreshPet(); if (RUN.ally && RUN.ally.comp) refreshCompanion(RUN.ally); }   // Fell der Wildnis
  const keys = new Set([...Object.keys(had), ...Object.keys(want)]);
  if ([...keys].every(k => (had[k] || 0) === (want[k] || 0))) return;
  applyItem(p, { base: had, affixes: [] }, -1, 'set');
  applyItem(p, { base: want, affixes: [] }, 1, 'set');
  p.setBonus = want;
}
const TRINKETS = [['Ring', 'm'], ['Amulett', 'n'], ['Talisman', 'm']];
const GREY_ADJ = ['Rostig', 'Abgenutzt', 'Zerschlissen', 'Brüchig'];
const ADJ_END = { m: 'er', f: 'e', n: 'es', p: 'e' };   // p: Mehrzahl (Handschuhe, Stiefel)
const EPIC_SUFFIX = ['der Verdammnis', 'des Sternenfalls', 'der Aschekönige', 'des Ewigen Zorns', 'der Gefallenen', 'des Schattenmondes'];

// Zusatzwerte. base(ilvl) wird mit der Seltenheit skaliert. minR: erst ab dieser Seltenheit.
// phys: keine reinen Zauberer · caster: nur Zauberer und Hybride (Paladin) · regen: nur Energie-/Fokus-Klassen
// Hauptattribute (Stärke, Beweglichkeit, Intelligenz) gibt es für alle Klassen – fremde seltener (OFF_ATTR_W), siehe offAttr
const AFFIXES = {
  str:      { base: il => 2 + il * 0.7, suffix: 'der Stärke' },
  agi:      { base: il => 2 + il * 0.7, suffix: 'der Beweglichkeit' },
  // Balance (Messung mit Spielstilen): Schadenswerte waren gegenüber Rüstung und Ausdauer zu schwach – Ausrüstung nach Schaden
  // verlor klar gegen Ausrüstung nach Überleben. Offensive Zusatzwerte wachsen daher etwas schneller, Rüstung und Ausdauer etwas langsamer.
  sta:      { base: il => 2 + il * 0.5, suffix: 'der Ausdauer' },
  spi:      { base: il => 2 + il * 0.6, suffix: 'der Willenskraft' },
  int:      { base: il => 2 + il * 0.8, suffix: 'der Intelligenz' },
  armor:    { base: il => 1 + il * 0.35, suffix: 'der Wehr' },
  crit:     { base: il => 2 + il * 0.35, suffix: 'des Falken' },
  dodge:    { base: il => 2 + il * 0.25, suffix: 'des Affen' },
  regen:    { base: il => 1 + il * 0.15, suffix: 'des Eifers', regen: true },
  ap:       { base: il => 3 + il * 1.05, suffix: 'der Macht', phys: true },
  spellpow: { base: il => 1 + il * 0.26, suffix: 'der Zauberei', caster: true },
  haste:    { base: il => 2 + il * 0.24, suffix: 'der Schnelligkeit' },
  vers:     { base: il => 1 + il * 0.15, suffix: 'der Vielseitigkeit', minR: 2 },
};
// Angriffskraft je Waffenschaden · Gewicht fremder Hauptattribute beim Auswürfeln
const AP_PER_DMG = 4, OFF_ATTR_W = 1 / 3;
// Ausweichen und Tempo: bis SOFT wirkt der Wert voll, darüber nähert er sich CAP immer langsamer an –
// so bringt jeder weitere Punkt etwas, nur zunehmend weniger (statt einer harten Grenze)
const DODGE_SOFT = 0.30, DODGE_CAP = 0.60, HASTE_SOFT = 0.20, HASTE_CAP = 0.40, CRIT_SOFT = 0.50, CRIT_CAP = 0.75;
const softCap = (raw, soft, cap) => (raw <= soft ? raw : soft + (cap - soft) * (1 - Math.exp(-(raw - soft) / (cap - soft))));
// Gesammelte Werte des Helden inkl. Verzauberungen (Behändigkeit, Rasanz) und Treter der Flinkheit (legendär) – vor der weichen Grenze
const rawDodge = p => (p.dodge || 0) + (p.kind === 'player' && RUN ? (enchantItem('nimble') ? 0.06 : 0) + (enchantItem('parry') ? 0.04 : 0) + dishVal(p, 'dodge') + (legendItem('swifttread') ? 0.1 : 0) - chillDodge(p) + (tal('dr_prowl') && inCatForm(p) ? 0.12 : 0) : 0);   // Raubtiergeschick
const rawHaste = p => (p.haste || 0) + (p.kind === 'player' && RUN ? (enchantItem('rapid') ? 0.05 : 0) + (enchantItem('swiftness') ? 0.04 : 0)
  + (hasEffect(p, 'berserk') ? 0.1 : 0) + dishVal(p, 'haste') : 0);   // Rasanz, Geschick, Berserker (Verzauberungen), Gewürzwein (Taverne)
const effDodge = p => softCap(Math.max(0, rawDodge(p)), DODGE_SOFT, DODGE_CAP);
const effHaste = p => softCap(Math.max(0, rawHaste(p)), HASTE_SOFT, HASTE_CAP);
// kritische Trefferchance (gesammelt, inkl. Speisen und Ausrüstung) – ebenfalls weich gedeckelt
const effCrit = raw => softCap(Math.max(0, raw), CRIT_SOFT, CRIT_CAP);
// Gesammelte kritische Trefferchance des Helden – überall gleich (Kampf, Charakterfenster, Werte, Kampfschätzung):
// Grundwert, Speisen, Ausrüstung (Verzauberung) und Krone des Orakels
const rawCrit = p => (p.crit || 0.05) + fedCrit(p) + gearCrit(p) + (p.kind === 'player' && RUN && legendItem('oracle') ? 0.08 : 0) + (p.kind === 'player' && RUN && RUN.player === p ? heroCrit() + t3('crit', 0.05) : 0);   // Kampfrausch (Heldenweg)
const capNote = (soft, cap) => T`ab ${Math.round(soft * 100)}% abnehmend, höchstens ${Math.round(cap * 100)}%`;
// Zusatz für Tooltips: Grenze, über der weichen Grenze auch der gesammelte Wert
const capLine = (raw, soft, cap) => ' ' + (raw > soft ? T`Gesammelt ${fmtNum(raw * 100, 0)}% – ${capNote(soft, cap)}.` : `(${capNote(soft, cap)}).`);
// Frühere Zusatzwerte → heutige (alte Gegenstände in Spielständen und bei den besonderen Funden)
const LEGACY_AFFIX = { lifesteal: 'haste', thorns: 'vers', victory: 'vers' };

// Hauptattribut, das dieser Klasse wenig bringt (Tooltip grau, seltener auf der Beute)
function offAttr(cls, k) {
  const g = GEAR[cls.id];
  if (k === 'str') return !!g.caster || !!cls.ranged;
  if (k === 'agi') return !!g.caster;
  if (k === 'int') return !g.caster && !g.hybrid;
  return false;
}

// migrateLegacyAffixes, migrateEquipped: siehe migrate.js

// Name und Erklärung der Zusatzwerte fürs Kompendium (Attribute: siehe ATTRS)
const AFFIX_INFO = {
  str: ['Stärke', ATTRS.str.desc + ' Am meisten nutzt sie Nahkämpfern.'],
  agi: ['Beweglichkeit', ATTRS.agi.desc + ' Am meisten nutzt sie Jägern und Schurken.'],
  sta: ['Ausdauer', ATTRS.sta.desc],
  spi: ['Willenskraft', ATTRS.spi.desc],
  int: ['Intelligenz', ATTRS.int.desc + ' Am meisten nutzt sie Mana-Klassen.'],
  armor: ['Rüstung', 'Weniger erlittener Schaden (höchstens 50%). Wirkt auf tieferen Ebenen schwächer.'],
  crit: ['Kritische Trefferwertung', 'Punkte für die kritische Trefferchance (meist doppelter Schaden; ab 50% abnehmend, höchstens 75%). Je höher Eure Stufe, desto mehr Punkte braucht es für 1%.'],
  dodge: ['Ausweichwertung', 'Punkte für die Chance, Nahkampfangriffen auszuweichen (ab 30% abnehmend, höchstens 60%). Je höher Eure Stufe, desto mehr Punkte braucht es für 1%.'],
  regen: ['Energie/Fokus pro Runde', 'Mehr Energie bzw. Fokus pro Runde. Nur für Schurke und Jäger.'],
  ap: ['Angriffskraft', 'Je 4 Punkte +1 Waffenschaden. Für Nahkämpfer und Jäger.'],
  spellpow: ['Zaubermacht', 'Mehr Zauberschaden und Heilung. Für Mana-Klassen.'],
  haste: ['Tempowertung', 'Punkte für Tempo: Chance, dass die Gegner im Kampf eine Runde aussetzen (ab 20% abnehmend, höchstens 40%). Je höher Eure Stufe, desto mehr Punkte braucht es für 1%.'],
  vers: ['Vielseitigkeit', 'Punkte für Vielseitigkeit – je 1%: +1% Schaden und Heilung, −0,5% erlittener Schaden. Je höher Eure Stufe, desto mehr Punkte braucht es für 1%. Ab „Selten“.'],
};

// Wertung in Prozent auf der Stufe des Helden: „ (≈ 4,2%)“ – ohne laufenden Run nichts
const ratingNote = (k, v) => (RUN && RUN.player && v ? ` <small class="muted">(≈ ${fmtNum(ratingToPct(k, v, RUN.player.level) * 100)}%)</small>` : '');

// resName: Name der Klassenressource (für "Energie/Fokus pro Runde"); Standard ist die aktuelle Klasse
function statLabel(key, v, resName = RUN ? RUN.player.cls.res.name : '') {
  if (ATTRS[key]) return `${v} ${ATTRS[key].name}`;
  return {
    atkLo: T`${v} min. Schaden`, atkHi: T`${v} max. Schaden`, spell: T`${v} Zaubermacht`, armor: T`${v} Rüstung`,
    hp: T`${v} Gesundheit`, crit: T`${v} Kritische Trefferwertung`, dodge: T`${v} Ausweichwertung`, res: T`${v} Mana`,
    regen: T`${v} ${resName} pro Runde`, ap: T`${v} Angriffskraft`, spellpow: T`${v} Zaubermacht`, haste: T`${v} Tempowertung`, vers: T`${v} Vielseitigkeit`,
  }[key];
}

function affixAllowed(id, rar, p) {
  const a = AFFIXES[id], g = GEAR[p.cls.id], caster = !!g.caster, kind = p.cls.res;
  if (a.minR && rar < a.minR) return false;
  if (a.caster && !caster && !g.hybrid) return false;
  if (a.phys && caster) return false;
  if (a.regen && (kind.kind === 'mana' || !kind.regen)) return false;
  return true;
}

// Höhere Ebenen machen bessere Gegenstände wahrscheinlicher – je seltener, desto stärker wächst die Chance (Zuwachs je Ebene)
const RARITY_DEPTH = [0, 0, 0.05, 0.15, 0.25];
// greyW: eigenes Gewicht für „Schlecht“ (Truhen: seltener Taschenballast)
function rollRarity(minR, greyW = null) {
  const d = RUN.depth - 1;
  const pool = RARITIES.map((_, i) => i).filter(i => i >= minR);
  return RUN.rng.weighted(pool, i => (i === R_POOR && greyW !== null ? greyW : RARITIES[i].w) * (1 + (RARITY_DEPTH[i] || 0) * d));
}

// Grundwerte der Rüstungsteile (Beute und Erbstücke): Kopf und Brust Rüstung + Ausdauer, Hände Rüstung + Hauptattribut,
// Füße Rüstung + Ausdauer – Hände und Füße etwas schwächer als der Kopf
function armorBase(g, slot, ilvl, m) {
  const k = { head: [0.5, 0.3, 0.4], chest: [1, 0.45, 0.55], hands: [0.4, 0.22, 0.3], feet: [0.4, 0.22, 0.3] }[slot], base = {};
  base.armor = Math.max(1, Math.round((k[0] + ilvl * k[1]) * m * g.armor));
  if (slot === 'hands') base[g.main[0]] = Math.max(1, Math.round((1 + ilvl * k[2]) * m));
  else base.sta = Math.round(ilvl * k[2] * m);
  return base;
}

// opts.slot / opts.rarity legen Platz bzw. Seltenheit fest (z. B. beim Schmied)
function genItem(ilvl, minR = 0, opts = {}) {
  const r = RUN, p = r.player, g = GEAR[p.cls.id], rng = r.rng;
  ilvl += p.ilvlBonus || 0;   // Meisterhafte Ausrüstung (Vermächtnis): alle Gegenstände höher
  const slot = opts.slot || rng.weighted(SLOT_ORDER, s => (s === 'weapon' ? 3 : s === 'offhand' ? 1.5 : 2));
  const rar = opts.rarity ?? rollRarity(minR, opts.greyW ?? null);
  const m = RARITIES[rar].mult * (0.9 + rng.next() * 0.2);
  const base = {};
  let noun;
  // Epische Gegenstände sind manchmal Teil eines Sets (vorab entschieden: ein Set aus Waffe + Schildhand braucht eine Einhandwaffe)
  let setId = null;
  if (rar === 4 && rng.chance(opts.setChance ?? SET_CHANCE)) {   // Waffenständer: höhere Set-Chance
    const sets = Object.keys(SETS).filter(id => !SETS[id].old && SETS[id].slots.includes(slot) && SETS[id].cls.includes(p.cls.id));
    if (sets.length) setId = rng.pick(sets);
  }
  // Waffen tragen ein Hauptattribut der Klasse, Rüstungsteile Ausdauer
  if (slot === 'weapon') {
    const oneHand = opts.oneHand || (setId && setOneHand(setId)), list = oneHand ? g.weapon.filter(w => (w[2] || 1) === 1) : [];
    noun = rng.pick(list.length ? list : g.weapon);
    const mw = m * (noun[2] === 2 ? TWO_HAND_MULT : 1);   // Zweihänder: stärkere Grundwerte
    if (g.caster) { base.atkHi = Math.round(ilvl * 0.5 * mw); base.spell = Math.max(1, Math.round((1 + ilvl * 0.8) * mw)); }
    else { base.atkLo = Math.round(ilvl * 0.5 * mw); base.atkHi = Math.max(1, Math.round((1 + ilvl) * mw)); }
    // Meist ein Hauptattribut der Klasse, manchmal ein fremdes (mehr Abwechslung)
    const other = ['str', 'agi', 'int'].filter(k => !g.main.includes(k));
    base[rng.chance(0.25) ? rng.pick(other) : rng.pick(g.main)] = Math.max(1, Math.round((1 + ilvl * 0.35) * mw));
  } else if (ARMOR_SLOTS.includes(slot)) {
    noun = g[slot];
    Object.assign(base, armorBase(g, slot, ilvl, m));
  } else if (slot === 'offhand') {
    noun = g.offhand;
    const kind = g.offhand[2];
    if (kind === 'shield') { base.armor = Math.max(1, Math.round((1 + ilvl * 0.4) * m)); base.sta = Math.round(ilvl * 0.3 * m); }
    else if (kind === 'focus') { base.spell = Math.max(1, Math.round((0.5 + ilvl * 0.4) * m)); base.int = Math.round(ilvl * 0.3 * m); }
    else if (kind === 'quiver') { base.atkHi = Math.max(1, Math.round(ilvl * 0.35 * m)); base.agi = Math.round(ilvl * 0.3 * m); }
    else { base.dodge = Math.max(1, Math.round((2 + ilvl * 0.2) * m)); base.agi = Math.round(ilvl * 0.3 * m); }
  } else noun = opts.noun || rng.pick(TRINKETS);

  let n = RARITIES[rar].affixes + (slot === 'trinket' ? 1 : 0);
  const pool = Object.keys(AFFIXES).filter(id => affixAllowed(id, rar, p));
  const affixes = [];
  // opts.affix: fester erster Zusatzwert (Schmuck vom Juwelier)
  if (opts.affix && n > 0) {
    if (pool.includes(opts.affix)) pool.splice(pool.indexOf(opts.affix), 1);
    affixes.push({ id: opts.affix, v: Math.max(1, Math.round(AFFIXES[opts.affix].base(ilvl) * m)) });
    n--;
  }
  while (n-- > 0 && pool.length) {
    const id = rng.weighted(pool, k => (offAttr(p.cls, k) ? OFF_ATTR_W : 1));
    pool.splice(pool.indexOf(id), 1);
    affixes.push({ id, v: Math.max(1, Math.round(AFFIXES[id].base(ilvl) * m)) });
  }
  // Namensbestandteile bleiben gespeichert, damit der Name bei einem Sprachwechsel neu gebildet werden kann
  const item = { uid: r.nextId++, slot, type: noun[0], genus: noun[1], adj: rng.int(0, GREY_ADJ.length - 1),
    epic: rng.int(0, EPIC_SUFFIX.length - 1), rarity: rar, ilvl, base, affixes };
  if (slot === 'weapon') item.hands = noun[2] || 1;
  if (setId) item.set = setId;
  item.name = nameItem(item);
  return item;
}

// at: Platz, auf dem der Gegenstand getragen wird – eine Waffe in der Schildhand bringt nur den halben Waffenschaden
function itemStats(item, at = item.slot) {
  const s = { ...item.base };
  for (const a of item.affixes) { const k = a.id === 'spellpow' ? 'spell' : a.id; s[k] = (s[k] || 0) + a.v; }   // Zaubermacht zählt wie die Grundwerte
  if (at === 'offhand' && item.slot === 'weapon') for (const k of ['atkLo', 'atkHi']) if (s[k]) s[k] = Math.round(s[k] * OFFHAND_DMG);
  return s;
}

// Werte eines Gegenstands auf den Spieler anwenden (sign = 1) oder entfernen (sign = -1); at wie bei itemStats
function applyItem(p, item, sign, at = item.slot) {
  const s = itemStats(item, at), v = k => sign * (s[k] || 0);
  p.atk[0] += v('atkLo'); p.atk[1] += v('atkHi');
  p.armor += v('armor');
  if (v('hp')) shiftPool(p, 'maxHp', 'hp', v('hp'));   // Anlegen heilt nicht, was Ablegen genommen hat
  p.hp = clamp(p.hp, 1, p.maxHp);
  p.spell += v('spell');
  // Krit, Ausweichen, Tempo, Vielseitigkeit: Wertungspunkte – refreshAttrs rechnet sie mit der Stufe in Prozent um
  p.ratings ||= {};
  for (const k of RATING_KEYS) if (v(k)) p.ratings[k] = (p.ratings[k] || 0) + v(k);
  if (v('res')) shiftPool(p, 'resMax', 'res', v('res'));
  p.res = clamp(p.res, 0, p.resMax);
  p.resRegen += v('regen');
  p.ap = (p.ap || 0) + v('ap');
  for (const k of ATTR_ORDER) p.gearAttrs[k] = (p.gearAttrs[k] || 0) + v(k);
  refreshAttrs(p);
}

const itemValue = item => Math.round((3 + item.ilvl * 2) * RARITY_VALUE[item.rarity]);   // Erbstücke: unverkäuflich
// Händler zahlen beim Ankauf nur einen Teil des Werts (wie im MMO) – sonst wird das Verkaufen überzähliger Beute zur Hauptgoldquelle
const SELL_RATE = 0.5;
const gearSellValue = item => (itemValue(item) ? Math.max(1, Math.round(itemValue(item) * SELL_RATE)) : 0);

// Grobe Bewertung, um Verbesserungen zu markieren; Attribute zählen mit dem, was sie dieser Klasse bringen
function itemScore(item, at = item && item.slot) {
  if (!item) return 0;
  const cls = RUN.player.cls, s = itemStats(item, at), G = GEAR[cls.id], caster = !!G.caster, lvl = RUN.player.level;
  // Wertungen zählen mit dem, was sie auf der aktuellen Stufe in Prozentpunkten bringen
  const g = k => (RATING_KEYS.includes(k) ? ratingToPct(k, s[k], lvl) * 100 : s[k] || 0);
  const d = attrDerived(cls, s, true);
  return ((g('atkLo') + g('atkHi')) / 2 + d.atk) * (caster ? 0.5 : 2.5) + (g('spell') + d.spell) * (caster ? 2.5 : G.hybrid ? 1.2 : 0)
    + (g('armor') + d.armor) * 1.5 + (g('hp') + d.hp) * 0.35 + (g('crit') + d.crit * 100) * 0.8 + g('dodge') * 0.8
    + (g('res') + d.res) * 0.25 + (g('regen') + d.resRegen) * 2 + d.hpRegen * 6
    + g('ap') / AP_PER_DMG * (caster ? 0.5 : 2.5) + g('haste') * 2.5 + g('vers') * 3;
}

// Was weichen muss, wenn item auf den Platz at kommt: der bisherige Gegenstand und ggf. die andere Hand
function displacedBy(p, item, at) {
  const out = [at];
  if (at === 'weapon' && blocksOffhand(p, item)) out.push('offhand');
  if (at === 'offhand' && blocksOffhand(p, p.equip.weapon)) out.push('weapon');
  return out.filter(s => p.equip[s] && p.equip[s] !== item);
}

// Gewinn durch das Anlegen auf at (abzüglich allem, was dafür weichen muss) – grobe Bewertung (Mess-Bot, Sortierung)
const upgradeGain = (p, item, at) => itemScore(item, at) - displacedBy(p, item, at).reduce((sum, s) => sum + itemScore(p.equip[s], s), 0);

// ---------------------------------------------------------------- Echte Bewertung (Kennzeichen ▲ mit Schwert/Schild)
// Angriff und Verteidigung des Helden mit seinen tatsächlichen Werten: Fähigkeiten mit Stufe, Talenten, Spezialisierung und
// Gestalt (ABILITY_LIVE), Krit/Tempo nach den weichen Grenzen, Krit-Schaden, Vielseitigkeit, Rüstung (Tiefe), Ausweichen, Heilung.
// Ein Gegenstand wird dafür probehalber angelegt (tryEquip). Nicht eingerechnet: legendäre Wirkungen, Set-Boni, Ressource.
const POWER_SKIP = new Set(['mend', 'wrath', 'lifetap']);   // Werte des Begleittiers bzw. Kosten, kein eigener Schaden
const HEAL_RE = /Heilt|heilt|absorbiert/;
function heroPower(p) {
  let dmg = (p.atk[0] + p.atk[1]) / 2, heal = 0;   // automatischer Angriff
  for (const id of abilityList(p)) {
    const A = ABILITIES[id], f = ABILITY_LIVE[id];
    if (!A || !f || POWER_SKIP.has(id)) continue;
    let live = null;
    try { live = f(p); } catch { live = null; }
    const v = live && live[1];
    if (!v || v.lo === undefined) continue;
    const avg = (v.lo + v.hi) / 2;
    if (A.target === 'enemy') dmg += avg;
    else if (HEAL_RE.test(A.desc)) heal += avg;
    else if (/Schaden/.test(A.desc)) dmg += avg;
  }
  const vers = p.vers || 0;
  const off = dmg * (1 + effCrit(rawCrit(p)) * (critFactor(p, {}, null) - 1)) * (1 + effHaste(p)) * (1 + vers);
  const mit = (1 - armorReduction(p.armor || 0)) * (1 - effDodge(p)) * (1 - vers / 2);
  const def = (p.maxHp + 0.5 * heal * (1 + vers) + 5 * (p.hpRegen || 0)) / Math.max(0.05, mit);
  return { off, def };
}
// Gewichtung Angriff : Verteidigung je Rolle (Schutz-Spezialisierungen leben stärker von der Verteidigung)
const TANK_SPECS = new Set(['prot', 'protpal', 'guardian']);
const powerWeight = p => (TANK_SPECS.has(p.spec) ? 0.4 : 0.6);
const GEAR_EPS = 0.001;   // unter 0,1% zählt nicht als Veränderung

// Veränderung (Anteil, 0,05 = +5%) von Angriff und Verteidigung, wenn item auf at angelegt würde; score: gewichtet
function gearImpact(p, item, at) {
  const a = heroPower(p), b = tryEquip(p, item, at, () => heroPower(p));
  const off = a.off > 0 ? b.off / a.off - 1 : 0, def = a.def > 0 ? b.def / a.def - 1 : 0, w = powerWeight(p);
  return { off, def, score: w * off + (1 - w) * def };
}
// Zwischenspeicher: gilt, solange sich am Helden nichts Wertrelevantes ändert
let gearMemo = { key: '', map: new Map() };
const gearStateKey = p => [p.level, p.spec, RUN.depth, p.atk.join(), p.spell, p.armor, p.maxHp, p.crit, p.dodge, p.haste, p.vers,
  Object.values(p.talents || {}).join(), (p.effects || []).map(f => f.id).join(), SLOT_ORDER.map(s => (p.equip[s] ? p.equip[s].uid : 0)).join()].join('|');

// Bester Platz für einen Gegenstand (Einhandwaffen bei Beidhändern: Haupt- oder Schildhand)
function bestSlot(p, item) {
  const slots = slotsFor(p, item);
  if (slots.length > 1 && !p.equip.weapon) return 'weapon';
  // Legendäre und Set-Waffen wirken nur in der Haupthand – dorthin, nicht in die Schildhand
  if (slots.includes('weapon') && item.slot === 'weapon' && (item.legend || item.set)) return 'weapon';
  if (slots.length < 2) return slots[0];
  return slots.reduce((a, b) => (gearImpact(p, item, b).score > gearImpact(p, item, a).score ? b : a));
}

// Urteil über einen Gegenstand: { up, off, def, at } – up: insgesamt besser · off/def: Veränderung von Angriff/Verteidigung.
// Nie eine Verbesserung, wenn dafür die Waffe weichen müsste und der Waffenplatz leer bliebe (z. B. Schild statt Zweihänder)
function gearVerdict(item) {
  const p = RUN.player, key = gearStateKey(p);
  if (gearMemo.key !== key) gearMemo = { key, map: new Map() };
  const hit = gearMemo.map.get(item);
  if (hit) return hit;
  let v = { up: false, off: 0, def: 0, at: null };
  if (!wornSlot(p, item)) {
    const at = bestSlot(p, item), g = gearImpact(p, item, at);
    const blocked = at !== 'weapon' && displacedBy(p, item, at).includes('weapon');
    v = { up: !blocked && g.score > GEAR_EPS, off: g.off, def: g.def, at };
  }
  gearMemo.map.set(item, v);
  return v;
}
const isUpgrade = item => gearVerdict(item).up;

// Kennzeichen für Taschen, Listen und Händler: ▲ plus Schwert (mehr Angriff) und/oder Schild (mehr Verteidigung)
const UP_SWORD = '<svg class="up-ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 13L12 4l1-2 1 1-2 1-9 9M5 9l2 2M3 13l-1 1"/></svg>';
const UP_SHIELD = '<svg class="up-ic" viewBox="0 0 16 16" fill="currentColor" fill-opacity=".35" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M8 1.5l5.5 2v4c0 3.5-2.5 6-5.5 7-3-1-5.5-3.5-5.5-7v-4z"/></svg>';
function upMark(item) {
  const v = gearVerdict(item);
  if (!v.up) return '';
  const tip = v.off > GEAR_EPS && v.def > GEAR_EPS ? T('Mehr Angriff und Verteidigung') : v.off > GEAR_EPS ? T('Mehr Angriff') : T('Mehr Verteidigung');
  return `<i class="up" data-tip="${esc(tip)}">▲${v.off > GEAR_EPS ? UP_SWORD : ''}${v.def > GEAR_EPS ? UP_SHIELD : ''}</i>`;
}
// Zeile für den Tooltip-Vergleich: „Angriff +3,1% · Verteidigung −0,8%“
function impactLine(v) {
  const part = (label, x) => {
    const pct = fmtNum(Math.abs(x) * 100);
    return Math.abs(x) <= GEAR_EPS ? `<span class="muted">${label} ±0%</span>`
      : `<span class="${x > 0 ? 'up' : 'down'}">${label} ${x > 0 ? '▲ +' : '▼ −'}${pct}%</span>`;
  };
  return `<div class="tt-impact">${part(T('Angriff'), v.off)} · ${part(T('Verteidigung'), v.def)}</div>`;
}

// ---------------------------------------------------------------- Truhen
// Jeder Wurf ergibt Gold, Tränke ODER Ausrüstung (Gewichte in weights) – eine Truhe kann also
// nur Gold, nur Tränke, nur Ausrüstung oder eine Mischung enthalten.
// w: Häufigkeit der Truhe · gearMinR: Mindest-Seltenheit der Ausrüstung · guarded: von Gegnern bewacht
const CHESTS = [
  { name: 'Holztruhe', color: '#c08a50', w: 58, rolls: [1, 2], goldMult: 1, gearMinR: 0, weights: { gold: 60, potion: 7, scroll: 3, gear: 6 } },
  { name: 'Beschlagene Truhe', color: '#1eff00', w: 28, rolls: [2, 3], goldMult: 1.6, gearMinR: 1, weights: { gold: 55, potion: 7, scroll: 3, gear: 8 } },
  { name: 'Verzierte Truhe', color: '#0070dd', w: 11, rolls: [2, 4], goldMult: 2.5, gearMinR: 2, weights: { gold: 50, potion: 7, scroll: 4, gear: 11 }, guarded: true },
  { name: 'Prunktruhe', color: '#a335ee', w: 3, rolls: [3, 5], goldMult: 4, gearMinR: 3, weights: { gold: 45, potion: 7, scroll: 5, gear: 16 }, guarded: true },
];

// Tiefere Ebenen (und der Glücksbringer aus dem Vermächtnis) machen bessere Truhen wahrscheinlicher
// Ebenen mit Modifikator: +25% Chance auf bessere Truhen (luck 1 – ein Glücksbringer-Rang ist 0,4)
const rollChestTier = () => RUN.rng.weighted([0, 1, 2, 3],
  t => CHESTS[t].w * (t ? 1 + (RUN.depth - 1) * 0.08 + 0.25 * (RUN.player.luck + (floorMod() ? MOD_REWARD.luck : 0)) : 1));

// ---------------------------------------------------------------- Verbrauchsgüter
// Schriftrollen, Bomben, Elixiere und Proviant: zusammen höchstens BELT_SIZE im Gürtel (kein Taschenplatz).
// Schriftrollen und Bomben kosten keine Runde (eine je Runde) · Elixiere halten bis zum Ende der Ebene, nur eines wirkt zugleich.
// short: Kurzname für Anzeigen in der Seitenleiste
const BELT_SIZE = 4;
const FREE_USE = ['tele', 'map', 'fire', 'bomb'];   // ohne Runde
const ELIXIRS = ['might', 'stone', 'haste'];
const CONSUMABLES = {
  tele:  { name: 'Schriftrolle der Teleportation', short: 'Teleport', color: '#c8a0ff', desc: 'Teleportiert Euch an einen weit entfernten Ort dieser Ebene und heilt 20% Eurer max. Gesundheit.' },
  map:   { name: 'Schriftrolle der Erkenntnis', short: 'Erkenntnis', color: '#ffe080', desc: 'Enthüllt die Ebene samt ihrer Geheimnisse; aufgedeckte Truhen enthalten bessere Beute.' },
  fire:  { name: 'Schriftrolle der Feuerwand', short: 'Feuerwand', color: '#ff7040', desc: 'Ein Flammenring umgibt Euch 8 Runden lang – jeder angrenzende Gegner erleidet pro Runde 5 + 2 × Ebene Feuerschaden und brennt.' },
  // keep: immer genau einer dabei – wird nicht verbraucht, sondern ist danach cd Ebenen lang nicht bereit
  // (kein Taschenplatz, nicht verkäuflich, keine Beute)
  recall: { keep: true, cd: 2, name: 'Ruhestein', short: 'Ruhestein', color: '#80d0ff', desc: 'Bringt Euch zum Start dieser Ebene zurück, wo Händler und Handwerker Euch erwarten. Abklingzeit: 2 Ebenen.' },
  bomb:  { name: 'Feuerbombe', short: 'Bombe', color: '#ff6030', desc: 'Wurf aufs Ziel (Reichweite 6) – 12 + 5 × Ebene Feuerschaden an ihm und allen angrenzenden Gegnern; sie sind 1 Runde betäubt.' },
  food:  { name: 'Reiseproviant', short: 'Proviant', color: '#d0a060', desc: 'Bis zum Ende der Ebene heilt Ihr im Kampf 1% Eurer max. Gesundheit pro Runde.', fx: 'Im Kampf 1% Eurer max. Gesundheit pro Runde.' },
  // fx: Wirkung im Effekt-Tooltip (Name und Dauer stehen dort schon)
  might: { name: 'Elixier der Macht', short: 'Macht', color: '#ff6060', desc: 'Bis zum Ende der Ebene +10% Schaden.', fx: '+10% Schaden.' },
  stone: { name: 'Elixier der Steinhaut', short: 'Steinhaut', color: '#d0b080', desc: 'Bis zum Ende der Ebene −10% erlittener Schaden.', fx: '−10% erlittener Schaden.' },
  haste: { name: 'Elixier der Eile', short: 'Eile', color: '#80ffd0', desc: 'Bis zum Ende der Ebene handeln Gegner 10% seltener.', fx: 'Gegner handeln 10% seltener.' },
  // noLoot: nur am Mondbrunnen abzufüllen – nicht in Truhen, beim Händler oder als Belohnung
  moonwater: { noLoot: true, name: 'Mondwasser', short: 'Mondwasser', color: '#7fb8ff', desc: 'Stellt Gesundheit (und Mana) vollständig wieder her (keine Trank-Abklingzeit).' },
  // Klassenvorräte (cls): wie der Ruhestein dauerhaft dabei, mit Abklingzeit in Ebenen – nicht in Truhen oder beim Händler
  managem:    { cls: 'mage', keep: true, cd: 1, name: 'Manaedelstein', short: 'Edelstein', color: '#6aa8ff', desc: 'Stellt sofort 30% Eures max. Manas wieder her (keine Trank-Abklingzeit). Abklingzeit: 1 Ebene.' },
  healthstone: { cls: 'warlock', keep: true, cd: 1, name: 'Gesundheitsstein', short: 'Stein', color: '#60e060', desc: 'Stellt sofort 30% Eurer max. Gesundheit wieder her (keine Trank-Abklingzeit). Abklingzeit: 1 Ebene.' },
  // passive: wirkt von selbst (nicht auf der Schnellleiste)
  ankh: { cls: 'shaman', keep: true, cd: 3, passive: true, name: 'Ankh', short: 'Ankh', color: '#ffd060',
    desc: 'Wirkt von selbst: überlebt tödlichen Schaden mit 25% Gesundheit. Abklingzeit: 3 Ebenen.' },
};

// Was in Truhen, beim Händler und als Belohnung auftauchen kann (ohne Klassenvorräte)
const lootConsumables = () => Object.keys(CONSUMABLES).filter(id => !CONSUMABLES[id].cls && !CONSUMABLES[id].noLoot && !CONSUMABLES[id].keep);
// Dauerhafte Gegenstände (keep): p.consReady[id] = ab dieser Ebene wieder bereit · consWait: Ebenen bis dahin · consOk: jetzt nutzbar
const consWait = (p, id) => Math.max(0, ((p.consReady || {})[id] || 0) - RUN.depth);
const consOk = (p, id) => (p.consumables[id] || 0) > 0 && !consWait(p, id);

// Zu Beginn jeder Ebene: Ruhestein und Klassenvorrat genau einmal vorhanden (ältere Spielstände: Stapel auf einen kürzen);
// was gerade wieder bereit wird, meldet sich im Log
function refillClassSupply(p) {
  p.consReady ||= {};
  if (p.recallReady) { p.consReady.recall = p.recallReady; delete p.recallReady; }
  delete p.supplyOwed;
  for (const [id, c] of Object.entries(CONSUMABLES)) {
    if (!c.keep) continue;
    if (c.cls && c.cls !== p.cls.id) { p.consumables[id] = 0; continue; }
    if (p.consumables[id] !== 1) addConsumable(id, 1 - (p.consumables[id] || 0));
    if (p.consReady[id] === RUN.depth) log(T`${c.name} ist wieder bereit.`, 'info');
  }
}

// Gold bei Händlern, Handwerkern und Diensten ausgeben – zählt direkt für die Langzeit-Quest „Guter Kunde“
// (Wetten, Neu-Würfeln und Klassenlehrer zählen nicht)
function spendGold(n) {
  RUN.player.gold -= n;
  if (n > 0 && typeof Quests !== 'undefined') Quests.event('spend', n);
}

function addConsumable(id, n = 1) {
  const p = RUN.player, add = CONSUMABLES[id].keep ? n : Math.min(n, roomFor(p, 'cons', id));
  p.consumables[id] = (p.consumables[id] || 0) + add;
  if (add) { if (!CONSUMABLES[id].passive) hotbarAutoAssign(p, { kind: 'cons', id }); Codex.findStack(id); }
  return add;
}

function addPotion(type, n = 1) {
  const p = RUN.player, add = Math.min(n, roomFor(p, 'potion', type));
  p.potions[type] += add;
  if (add) Codex.findStack(type);
  return add;
}

// ---------------------------------------------------------------- Taschenplatz und Gürtel
// Jeder Ausrüstungsgegenstand belegt einen Taschenplatz; Vorräte (Schriftrollen, Elixiere …) tragt Ihr im Gürtel (BELT_SIZE Stück zusammen).
// Tränke brauchen keinen Platz – sie haben nur einen Höchstbestand (potionMax) und stehen in der Aktionsleiste.
const POTION_TYPES = ['heal', 'mana'];

function bagStacks(p) {
  return Object.keys(CONSUMABLES).filter(id => p.consumables[id] > 0 && !CONSUMABLES[id].keep).map(id => ({ kind: 'cons', id }));
}
// Was der Held immer bei sich trägt (Ruhestein): nur auf der Zusatzleiste, nicht in der Tasche
const keepStacks = p => Object.keys(CONSUMABLES).filter(id => p.consumables[id] > 0 && CONSUMABLES[id].keep).map(id => ({ kind: 'cons', id }));
const stackCount = (p, s) => (s.kind === 'potion' ? p.potions[s.id] : p.consumables[s.id]) || 0;
const stackName = s => (s.kind === 'potion' ? potionName(s.id) : CONSUMABLES[s.id].name);
const stackColor = s => (s.kind === 'potion' ? ITEMS[s.id].color : CONSUMABLES[s.id].color);
const bagUsed = p => p.bag.length;
const beltUsed = p => bagStacks(p).reduce((n, s) => n + (p.consumables[s.id] || 0), 0);
const bagFull = p => bagUsed(p) >= p.bagSize;

// Wie viele passen noch? Tränke bis zum Höchstbestand (Große Phiolen), Vorräte bis der Gürtel voll ist.
function roomFor(p, kind, id) {
  if (kind === 'potion') return Math.max(0, potionMax(p) - (p.potions[id] || 0));
  return Math.max(0, BELT_SIZE - beltUsed(p));
}

// Ganzen Stapel zerstören (Platz schaffen)
function discardStack(s) {
  const p = RUN.player;
  if (s.kind === 'potion') p.potions[s.id] = 0; else p.consumables[s.id] = 0;
  pruneHotbar(p);
  log(T`Ihr zerstört [${stackName(s)}].`, 'info');
  UI.refresh();
}

function useStack(s) {
  if (s.kind === 'potion') usePotion(s.id); else useConsumable(s.id);
}

// ---------------------------------------------------------------- Zusatzleiste
// Frei belegbar mit Fähigkeiten und allem, was Ihr bei Euch tragt (Shift+1–8 oder Klick).
// Neue Schriftrollen & Elixiere landen automatisch im ersten freien Feld; Aufgebrauchtes verschwindet wieder.
const HOTBAR_SIZE = 8;
const sameSlot = (a, b) => !!(a && b && a.kind === b.kind && a.id === b.id);

function hotbarAutoAssign(p, s) {
  if (p.hotbar.some(x => sameSlot(x, s))) return;
  const i = p.hotbar.indexOf(null);
  if (i >= 0) p.hotbar[i] = s;
}

// Aufgebrauchte Tränke, Schriftrollen und Elixiere von der Zusatzleiste nehmen
function pruneHotbar(p) {
  p.hotbar = p.hotbar.map(s => (s && s.kind !== 'ability' && !stackCount(p, s) ? null : s));
}

// Alles, was sich auf die Zusatzleiste legen lässt: Fähigkeiten und was Ihr besitzt
function hotbarOptions(p) {
  const potions = POTION_TYPES.filter(id => p.potions[id] > 0 && (id === 'heal' || p.cls.res.kind === 'mana')).map(id => ({ kind: 'potion', id }));
  return [...abilityList(p).map(id => ({ kind: 'ability', id })), ...potions, ...bagStacks(p), ...keepStacks(p)];
}

function useHotbar(i) {
  const p = RUN.player, s = p.hotbar[i];
  if (RUN.over) return;
  if (!s) return UI.openHotbarAssign(i);
  if (s.kind === 'cons') return p.consumables[s.id] ? useConsumable(s.id) : UI.error(T`Nichts mehr vorrätig: ${CONSUMABLES[s.id].name}.`);
  if (s.kind === 'potion') return usePotion(s.id);
  const at = abilityList(p).indexOf(s.id);
  if (at < 0) return UI.error(T('In dieser Gestalt nicht verfügbar.'));   // z. B. Zauber in Katzengestalt
  useAbility(at);
}

function useConsumable(id) {
  const r = RUN, p = r.player;
  if (r.over || !p.consumables[id]) return;
  const c = CONSUMABLES[id];
  if (c.passive) return UI.error(T('Das Ankh wirkt von selbst, sobald Ihr sterben würdet.'));
  if (playerStunned()) return;
  if (c.keep && consWait(p, id)) return UI.error(T`${c.name} ist noch nicht bereit – wieder auf Ebene ${p.consReady[id]}.`);
  const free = FREE_USE.includes(id);
  if (free && r.freeTurn === r.turn) return UI.error(T('Nur ein solcher Gegenstand je Runde.'));
  if (id === 'tele') {
    const far = [];
    for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++)
      if (isFree(x, y) && !isLava(x, y) && cheb({ x, y }, p) >= 15 && tileAt(x, y) !== TILE.STAIRS) far.push({ x, y });
    if (!far.length) return UI.error(T('Kein sicherer Ort gefunden.'));
    flashCells([{ x: p.x, y: p.y }], c.color);
    Object.assign(p, r.rng.pick(far));
    for (const e of enemies()) if (cheb(e, p) > 8) e.aware = false;
    heal(p, p.maxHp * 0.2, c.name, true);
    log(T('Ihr verschwindet in einem Lichtblitz – und taucht anderswo wieder auf.'), 'info');
  } else if (id === 'map') {
    for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
      if (isWall(x, y) && !DIRS8.some(([dx, dy]) => inBounds(x + dx, y + dy) && !isWall(x + dx, y + dy))) continue;
      // 2 = bekannt, aber noch nicht gesehen: begehbar für Wege, das Erkunden besucht es trotzdem noch
      if (!r.explored[idx(x, y)]) r.explored[idx(x, y)] = 2;
    }
    revealAllSecrets();
    // Aufgedeckte Truhen (die jetzt auf der Ebene stehen) bergen bessere Beute – siehe openChest
    let n = 0;
    for (const it of r.items) if (it.type === 'chest' && !it.revealed) { it.revealed = true; n++; }
    log(T('Der Grundriss der Ebene offenbart sich Euch.'), 'info');
    if (n) log(n === 1 ? T('Eine Truhe birgt nun bessere Beute.') : T`${n} Truhen bergen nun bessere Beute.`, 'loot');
  } else if (id === 'fire') {
    // Ein Flammenring um Euch: brennt einige Runden lang alle angrenzenden Gegner (siehe tickFirewall)
    addEffect(p, { id: 'firewall', type: 'buff', name: 'Feuerwand', turns: FIREWALL.turns });
    flashCells(DIRS8.map(([dx, dy]) => ({ x: p.x + dx, y: p.y + dy })), c.color);
    log(T('Ein Ring aus Flammen lodert um Euch auf.'), 'info');
  } else if (id === 'managem') {
    if (p.res >= p.resMax) return UI.error(T('Euer Mana ist bereits voll.'));
    gainRes(p, p.resMax * 0.3);
    log(T('Ihr zerdrückt den Manaedelstein – frisches Mana durchströmt Euch.'), 'info');
  } else if (id === 'moonwater') {
    const mana = p.cls.res.kind === 'mana';
    if (p.hp >= p.maxHp && (!mana || p.res >= p.resMax)) return UI.error(T('Ihr habt bereits volle Gesundheit.'));
    heal(p, p.maxHp - p.hp, c.name);
    if (mana) p.res = p.resMax;
    r.stats.potionsUsed = (r.stats.potionsUsed || 0) + 1; r.stats.potionsFloor++;   // zählt wie ein Trank (Nüchtern …)
  } else if (id === 'healthstone') {
    if (p.hp >= p.maxHp) return UI.error(T('Ihr habt bereits volle Gesundheit.'));
    heal(p, p.maxHp * 0.3, c.name);
    r.stats.potionsUsed = (r.stats.potionsUsed || 0) + 1; r.stats.potionsFloor++;   // zählt wie ein Trank (Nüchtern …)
  } else if (id === 'recall') {
    const pos = freeNear(roomCenter(r.map.rooms[0]), 3) || (isFree(roomCenter(r.map.rooms[0]).x, roomCenter(r.map.rooms[0]).y) ? roomCenter(r.map.rooms[0]) : null);
    if (!pos) return UI.error(T('Kein freier Platz am Start der Ebene.'));
    flashCells([{ x: p.x, y: p.y }], c.color);
    Object.assign(p, pos);
    log(T('Ihr kehrt zum Start der Ebene zurück.'), 'info');
    if (summonCamp(p)) log(T('Händler und Handwerker erwarten Euch.'), 'info');
  } else if (id === 'bomb') {
    const t = r.target;
    if (!t || t.hp <= 0 || !canSee(t) || cheb(t, p) > 6) return UI.error(T('Kein Ziel in Wurfweite (6 Felder).'));
    const hits = visibleEnemies().filter(e => cheb(e, t) <= 1);
    flashCells([t, ...DIRS8.map(([dx, dy]) => ({ x: t.x + dx, y: t.y + dy }))], c.color);
    for (const e of hits) {
      dealDamage(p, e, 12 + r.depth * 5, { ability: T('Feuerbombe'), color: '#ff9050', noCrit: true, proc: e !== t });   // Nebenziele ohne Treffer-Effekte
      if (e.hp > 0) addEffect(e, fx('stun', { turns: 1 }));   // Bosse u. Ä. sind immun (addEffect)
    }
  } else if (id === 'food') {
    if (hasEffect(p, 'food')) return UI.error(T('Euer Proviant wirkt noch.'));
    addEffect(p, { id: 'food', type: 'buff', name: 'Proviant', turns: 1, floors: elixirFloors() });   // Beständige Elixiere (Alchemie)
    r.stats.potionsUsed = (r.stats.potionsUsed || 0) + 1; r.stats.potionsFloor++;   // zählt wie ein Trank (Nüchtern, Asket, Ohne Netz …)
    log(T('Ihr stärkt Euch mit Reiseproviant.'), 'heal');
  } else {
    // Elixier: bis zum Ende der Ebene, nur eines zugleich (ein neues ersetzt das alte – wie im MMO)
    p.effects = p.effects.filter(e => !ELIXIRS.includes(e.id));
    addEffect(p, { id, type: 'buff', name: (c._de || c).short, turns: 1, floors: elixirFloors() });
    log(T`Ihr trinkt [${c.name}].`, 'info');   // die Wirkung steht im Effekt-Tooltip
  }
  if (c.keep) (p.consReady ||= {})[id] = r.depth + c.cd; else p.consumables[id]--;
  floater(p, c.short, c.color);
  if (free) { r.freeTurn = r.turn; computeFov(); return afterTurn(); }   // Schriftrollen und Bomben: keine Runde
  endTurn();
}

// Feuerwand: jede Runde Feuerschaden an allen angrenzenden Gegnern, die außerdem brennen
const FIREWALL = { turns: 8, dmg: d => 5 + 2 * d };
function tickFirewall() {
  const r = RUN, p = r.player;
  if (!hasEffect(p, 'firewall')) return;
  for (const e of enemies().filter(e => cheb(e, p) <= 1 && e.hp > 0)) {
    dealDamage(p, e, FIREWALL.dmg(r.depth), { ability: T('Feuerwand'), color: '#ff9050', noCrit: true, proc: true });
    if (e.hp > 0) addEffect(e, fx('burn', { dmg: 2 + Math.floor(r.depth / 3), turns: 3 }));
  }
}

// Weihe (Paladin): Bodenfeld, das jede Runde allen Gegnern darauf Heiligschaden zufügt
const CONSECRATE = { turns: 5, r: 1 };
const onConsecration = (x, y) => { const z = RUN && RUN.floor && RUN.floor.consecration; return !!(z && z.turns > 0 && Math.max(Math.abs(x - z.x), Math.abs(y - z.y)) <= CONSECRATE.r); };
function tickConsecration() {
  const r = RUN, p = r.player, z = r.floor.consecration;
  if (!z || z.turns <= 0) return;
  const dmg = (p.atk[0] + p.atk[1]) / 2 * 0.4 + p.spell * 0.4 + 1 + tal('hallowfire');
  for (const e of enemies().filter(e => e.hp > 0 && onConsecration(e.x, e.y)))
    dealDamage(p, e, dmg, { ability: ABILITIES.consecrate.name, color: '#ffe080', noCrit: true, proc: true });
  if (--z.turns <= 0) r.floor.consecration = null;
}

function placeChest(pos, tier, boss = false) {
  RUN.items.push({ type: 'chest', tier, boss, x: pos.x, y: pos.y });
}

// Freies Bodenfeld ohne Gegenstände nahe c (Abstand 1, dann 2) – sonst c selbst
function freeFloorNear(c) {
  const r = RUN;
  for (let d = 1; d <= 2; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== d) continue;
    const x = c.x + dx, y = c.y + dy;
    if (inBounds(x, y) && !isWall(x, y) && !r.items.some(i => i.x === x && i.y === y) && !entityAt(x, y)) return { x, y };
  }
  return { x: c.x, y: c.y };
}
// o.fished: vom Fischer geangelt – überzählige Ausrüstung wird auf freie Felder in der Nähe verteilt (kein Tausch-Dialog)
function openChest(it, o = {}) {
  const r = RUN, p = r.player, C = CHESTS[it.tier], rng = r.rng;
  Meta.count('chests');
  let gold = 0;
  const potions = { heal: 0, mana: 0 }, gear = [], scrolls = [];
  if (it.boss) gear.push(genItem(r.depth + 1, 3));
  if (it.sure) gear.push(genItem(r.depth, it.sure));   // Mini-Boss: sicher mindestens Rar
  if (it.revealed) gear.push(genItem(r.depth + 1, Math.min(3, C.gearMinR + 1)));   // Schriftrolle der Erkenntnis: ein Gegenstand eine Seltenheit besser
  if (it.challenge) gear.push(genItem(r.depth + 1, Math.min(3, C.gearMinR + 1)));   // Truhe des Herausforderers: ebenso (ohne Gold, s. u.)
  // Legendär: aus Truhen seltener Gegner (it.legend), sonst selten aus Boss- und Prunktruhen
  if (rng.chance(it.legend || (it.boss ? 0.1 : it.tier === 3 ? 0.04 : 0))) gear.push(genLegendary(r.depth + 1));
  for (let i = rng.int(C.rolls[0], C.rolls[1]); i > 0; i--) {
    const kind = rng.weighted(['gold', 'potion', 'scroll', 'gear'], k => C.weights[k]);
    // Gold steigt flacher mit der Tiefe (früh etwas mehr, spät weniger – gegen späte Goldberge)
    if (kind === 'gold') { const g = Math.round(rng.int(1, 3) * (4 + 0.7 * r.depth) * 0.32 * C.goldMult); if (!it.challenge) gold += g; }   // Herausforderer: kein Gold
    else if (kind === 'potion') potions[p.cls.res.kind === 'mana' && rng.chance(0.4) ? 'mana' : 'heal']++;
    else if (kind === 'scroll') scrolls.push(rng.pick(lootConsumables()));
    else gear.push(genItem(r.depth + (it.tier >= 2 ? 1 : 0), C.gearMinR, { greyW: CHEST_GREY_W }));
  }
  it.type = 'opened';
  if (it.tier === 3) r.stats.epicChests++;
  r.stats.chests = (r.stats.chests || 0) + 1;
  if (it.questChest) questProgress('chest');   // Quest „alle Truhen öffnen“: nur die Truhen der Ebene (ohne Schatzkammer)

  // Im Kampflog eine Zeile für die ganze Truhe (wie das Beute-Fenster), statt einer Zeile je Fund
  const lines = [];
  if (gold) {
    gold = gainGold(gold);
    lines.push({ text: T`${gold} Gold`, color: ITEMS.gold.color });
  }
  // Was nicht mehr passt, bleibt neben der Truhe liegen (kein Gold mehr dafür) – später aufheben
  const drop = (type, extra = {}) => { const pos = (o.fished ? freeFloorNear(it) : freeAdjacent(it)) || { x: it.x, y: it.y }, fi = { type, ...extra, x: pos.x, y: pos.y }; r.items.push(fi); return fi; };
  for (const id of scrolls) {
    const c = CONSUMABLES[id];
    if (addConsumable(id)) {
      lines.push({ text: `[${c.name}]`, color: c.color });
    } else {
      const fi = drop('cons', { id });
      if (!o.fished) { Object.assign(fi, { x: it.x, y: it.y }); r.pendingSwap.push(fi); }   // Gürtel voll: tauschen oder liegen lassen
      lines.push({ text: T`[${c.name}] (Gürtel voll)`, color: c.color });
    }
  }
  for (const type of ['heal', 'mana']) {
    if (!potions[type]) continue;
    const n = addPotion(type, potions[type]), left = potions[type] - n;
    for (let k = 0; k < left; k++) drop(type);
    lines.push({ text: left ? T`${potions[type]}× ${potionName(type)} (${left} bleibt liegen)` : `${potions[type]}× ${potionName(type)}`, color: ITEMS[type].color });
  }
  for (const item of gear) {
    const ok = lootGear({ item }, true);
    if (!ok) {
      const pos = o.fished ? freeFloorNear(it) : it;
      const floorItem = { type: 'gear', item, x: pos.x, y: pos.y };
      r.items.push(floorItem);
      if (!o.fished) r.pendingSwap.push(floorItem);
    }
    lines.push({ text: ok ? `[${item.name}]${isUpgrade(item) ? ' ▲' : ''}` : T`[${item.name}] (Taschen voll)`, color: RARITIES[item.rarity].color });
  }
  const best = Math.max(it.tier + 1, ...gear.map(g => g.rarity));
  Sound.play(gear.some(g => g.rarity === R_LEGEND) ? 'legend' : gear.some(g => g.rarity === R_EPIC) ? 'epic' : 'loot');   // wertvolle Beute klingt anders
  log(T`${C.name}: ${lines.map(l => l.text).join(', ') || T('leer')}.`, 'r' + Math.min(4, best));
  floater(p, C.name, C.color, true);
  UI.lootToast(C.name, C.color, lines);
}

// ---------------------------------------------------------------- Aktionen

// quiet: keine eigene Log-Zeile (die Truhe fasst ihren Inhalt in einer Zeile zusammen)
function lootGear(it, quiet = false) {
  const p = RUN.player, item = it.item;
  if (bagFull(p)) {
    if (!quiet) log(T`[${item.name}] bleibt liegen – Taschen voll.`, 'loot');   // Truhen melden es in ihrer Zeile
    return false;
  }
  p.bag.push(item);
  Codex.findItem(item);
  if (item.rarity === R_EPIC) RUN.stats.epicItems++;
  if (item.rarity >= R_RARE) chronicle(T`Gefunden: [${item.name}]`, RARITIES[item.rarity].color, 'loot');
  const up = isUpgrade(item);
  if (!quiet) log(up ? T`Ihr erhaltet Beute: [${item.name}] – Verbesserung!` : T`Ihr erhaltet Beute: [${item.name}].`, 'r' + item.rarity);
  if (!quiet && (item.rarity === R_EPIC || item.rarity === R_LEGEND)) Sound.play(item.rarity === R_LEGEND ? 'legend' : 'epic');
  floater(p, up ? '▲ ' + SLOTS[item.slot].name : SLOTS[item.slot].glyph, RARITIES[item.rarity].color, up);
  return true;
}

// Anlegen kostet eine Runde – im Kampf will das gut überlegt sein.
// at: Zielplatz (Standard: der beste, siehe bestSlot). Ein Zweihänder legt die Schildhand ab und umgekehrt.
function equipFromBag(i, at = null) {
  const p = RUN.player, item = p.bag[i];
  if (!item || RUN.over) return;
  if (hasEffect(p, 'stun')) return UI.error(T('Ihr seid betäubt!'));
  at = at || bestSlot(p, item);
  if (!slotsFor(p, item).includes(at)) return UI.error(T('Das passt nicht in diese Hand.'));
  const out = displacedBy(p, item, at);
  // Der Gegenstand macht einen Taschenplatz frei; alles Abgelegte braucht einen
  if (out.length > 1 && bagUsed(p) - 1 + out.length > p.bagSize) return UI.error(T('Eure Taschen sind voll.'));
  const back = out.map(s => { const o = p.equip[s]; applyItem(p, o, -1, s); p.equip[s] = null; return o; });
  p.bag.splice(i, 1);
  applyItem(p, item, 1, at);
  p.equip[at] = item;
  p.bag.splice(i, 0, ...back);
  log(at === 'offhand' && item.slot === 'weapon' ? T`Ihr nehmt [${item.name}] in die Schildhand.` : T`Ihr legt [${item.name}] an.`, 'r' + item.rarity);
  if (back.length > 1 || (back.length && back[0].slot !== item.slot)) log(T`Abgelegt: ${back.map(o => `[${o.name}]`).join(', ')}.`, 'info');
  endTurn();
}

// Probehalber auf at anlegen, fn auswerten, alles zurücksetzen (Werte-Vergleich im Charakterfenster)
function tryEquip(p, item, at, fn) {
  const out = displacedBy(p, item, at), saved = out.map(s => p.equip[s]), hp = p.hp, res = p.res;
  const debt = [p.hpDebt, p.resDebt];   // die Probe darf den Anti-Tausch-Schutz (shiftPool) nicht verändern
  out.forEach((s, k) => { applyItem(p, saved[k], -1, s); p.equip[s] = null; });
  applyItem(p, item, 1, at); p.equip[at] = item;
  const result = fn();
  applyItem(p, item, -1, at); p.equip[at] = null;
  out.forEach((s, k) => { p.equip[s] = saved[k]; applyItem(p, saved[k], 1, s); });
  p.hp = hp; p.res = res; [p.hpDebt, p.resDebt] = debt;
  return result;
}

function unequip(slot) {
  const p = RUN.player, item = p.equip[slot];
  if (!item || RUN.over) return;
  if (hasEffect(p, 'stun')) return UI.error(T('Ihr seid betäubt!'));
  if (bagFull(p)) return UI.error(T('Eure Taschen sind voll.'));
  applyItem(p, item, -1, slot);
  p.equip[slot] = null;
  p.bag.push(item);
  log(T`Ihr legt [${item.name}] ab.`, 'info');
  endTurn();
}

// Taschen sortieren: Verbesserungen zuerst, dann nach Platz, Seltenheit und Wert
function sortBag(p) {
  p.bag.sort((a, b) => (isUpgrade(b) - isUpgrade(a)) || SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot)
    || b.rarity - a.rarity || itemScore(b) - itemScore(a));
}

// Zerstören: Notlösung für Platz in den Taschen – bringt nichts ein.
function discardItem(i) {
  const p = RUN.player, item = p.bag[i];
  if (!item) return;
  p.bag.splice(i, 1);
  log(T`Ihr zerstört [${item.name}].`, 'info');
  UI.refresh();
}

// Volle Taschen: Gegenstand vom Boden gegen ein Teil in den Taschen tauschen (das alte wird zerstört).
// i: Index in bagCells() – nur die Ausrüstung (vorne)
function swapPickup(floorItem, i) {
  const r = RUN, p = r.player, cell = bagCells(p)[i];
  if (!cell || !floorItem.item || !r.items.includes(floorItem)) return;
  let oldName;
  if (!cell.item) return;   // Vorräte liegen im Gürtel – sie schaffen keinen Taschenplatz
  oldName = cell.item.name; p.bag[i] = floorItem.item;
  Codex.findItem(floorItem.item);
  r.items.splice(r.items.indexOf(floorItem), 1);
  r.pendingSwap = r.pendingSwap.filter(x => x !== floorItem);
  log(T`Ihr zerstört [${oldName}] und nehmt [${floorItem.item.name}].`, 'r' + floorItem.item.rarity);
  UI.refresh();
}

// Taschenplätze in Anzeigereihenfolge: { item } für Ausrüstung, { stack } für Tränke & Verbrauchsgüter
const bagCells = p => [...p.bag.map(item => ({ item })), ...bagStacks(p).map(stack => ({ stack }))];

function leaveItem(floorItem) {
  RUN.pendingSwap = RUN.pendingSwap.filter(x => x !== floorItem);
  floorItem.left = true;   // bewusst liegen gelassen: keine Rückfrage beim Abstieg (lootLeft)
  log(T`[${floorItem.item ? floorItem.item.name : CONSUMABLES[floorItem.id].name}] bleibt liegen.`, 'info');
}

// Voller Gürtel: einen Vorrat (ein Stück) gegen den gefundenen tauschen
function beltSwap(floorItem, oldId) {
  const r = RUN, p = r.player;
  if (!r.items.includes(floorItem) || !p.consumables[oldId]) return;
  p.consumables[oldId]--;
  pruneHotbar(p);
  addConsumable(floorItem.id);
  r.items.splice(r.items.indexOf(floorItem), 1);
  r.pendingSwap = r.pendingSwap.filter(x => x !== floorItem);
  log(T`Ihr zerstört [${CONSUMABLES[oldId].name}] und nehmt [${CONSUMABLES[floorItem.id].name}].`, 'loot');
  UI.refresh();
}

// ---------------------------------------------------------------- Händler
// Ein Händler kauft Ausrüstung zum Verkaufswert und verkauft Tränke, Ausrüstung und Taschenplatz.

const GEAR_MARKUP = 4, POTION_MAX = 5, PRUNK_DEPTH = 7;
// Taschenplätze: Vermächtnis („Große Taschen“, bis +6) und Händler (bis zu 4 Erweiterungen à +2) zählen getrennt –
// der Händler bietet seine Erweiterungen also auch mit vollem Vermächtnis an. Höchstens 12 + 6 + 8 = 26 Plätze.
const BAG_LEGACY_MAX = 6, BAG_MERCHANT_UPS = 4, BAG_UP_SLOTS = 2;
const BAG_MAX = BAG_SIZE + BAG_LEGACY_MAX + BAG_MERCHANT_UPS * BAG_UP_SLOTS;
const bagUpsLeft = p => Math.max(0, BAG_MERCHANT_UPS - (p.bagUpgrades || 0));

const potionPrice = type => (type === 'heal' ? 20 : 16) + RUN.depth * 6;
const scrollPrice = () => 30 + RUN.depth * 6;
// Verkaufswert eines Stücks aus einem Stapel: die Hälfte des Händlerpreises
const stackValue = s => (s.kind === 'potion' ? potionPrice(s.id) : scrollPrice()) >> 1;

const POTION_STOCK = 4, POTION_RISE = 1.25;
function genStock() {
  const r = RUN, p = r.player, stock = [];
  // Tränke: mehrere auf Vorrat, jeder Kauf macht den nächsten 25% teurer (Goldsenke für spätes Gold)
  stock.push({ kind: 'potion', type: 'heal', price: potionPrice('heal'), qty: POTION_STOCK });
  if (p.cls.res.kind === 'mana') stock.push({ kind: 'potion', type: 'mana', price: potionPrice('mana'), qty: POTION_STOCK });
  // Wenige, dafür bessere Stücke (mindestens ungewöhnlich und selten) – ab Ebene 7 zusätzlich ein episches als Ziel für gespartes Gold
  for (const minR of r.depth >= PRUNK_DEPTH ? [2, 3, 4] : [2, 3]) {
    const item = genItem(r.depth, minR);
    stock.push({ kind: 'gear', item, price: itemValue(item) * GEAR_MARKUP, qty: 1 });
  }
  // Zwei der drei Elixiere und Proviant (früher beim Alchemisten), dazu oft eine Schriftrolle oder Bombe
  const elixirs = ['might', 'stone', 'haste'];
  elixirs.splice(r.rng.int(0, 2), 1);
  for (const id of [...elixirs, 'food']) stock.push({ kind: 'scroll', type: id, price: scrollPrice(), qty: 1 });
  const other = lootConsumables().filter(id => !['might', 'stone', 'haste', 'food'].includes(id));
  if (r.rng.chance(0.6)) stock.push({ kind: 'scroll', type: r.rng.pick(other), price: scrollPrice(), qty: 1 });   // selten und wertvoll
  if (bagUpsLeft(p) && p.bagSize < BAG_MAX) stock.push({ kind: 'bag', price: 0, qty: 1 });
  return stock;
}

// Taschenerweiterungen werden mit jedem Kauf teurer
const bagPrice = () => 40 + 40 * RUN.player.bagUpgrades;

function stockPrice(s) { return s.buyback ? s.price : discounted(s.kind === 'bag' ? bagPrice() : s.price); }   // Rückkauf: genau der Verkaufserlös

// Rückkauf (wie im MMO): die zuletzt verkauften Stücke stehen beim selben Händler oben in den Waren – höchstens BUYBACK_MAX
const BUYBACK_MAX = 6;
function addBuyback(merchant, entry) {
  if (!merchant || !merchant.stock) return;
  const same = entry.kind !== 'gear' && merchant.stock.find(x => x.buyback && x.kind === entry.kind && x.type === entry.type);
  if (same) { same.qty++; return; }
  merchant.stock.unshift({ ...entry, qty: 1, buyback: true });
  const bb = merchant.stock.filter(x => x.buyback);
  if (bb.length > BUYBACK_MAX) merchant.stock.splice(merchant.stock.lastIndexOf(bb[bb.length - 1]), 1);
}

function stockName(s) {
  if (s.kind === 'potion') return potionName(s.type);
  if (s.kind === 'scroll') return CONSUMABLES[s.type].name;
  if (s.kind === 'bag') return T('Taschenerweiterung (+2 Plätze)');
  return s.item.name;
}

function stockColor(s) {
  if (s.kind === 'potion') return ITEMS[s.type].color;
  if (s.kind === 'scroll') return CONSUMABLES[s.type].color;
  if (s.kind === 'bag') return '#e8dcc0';
  return RARITIES[s.item.rarity].color;
}

function buyStock(merchant, idx) {
  const p = RUN.player, s = merchant.stock[idx];
  if (!s) return false;
  const price = stockPrice(s);
  if (p.gold < price) { UI.error(T('Ihr habt nicht genug Gold.')); return false; }
  if (s.kind === 'gear' && bagFull(p)) { UI.error(T('Eure Taschen sind voll.')); return false; }
  const kind = s.kind === 'potion' ? 'potion' : 'cons';
  if ((s.kind === 'potion' || s.kind === 'scroll') && roomFor(p, kind, s.type) <= 0) {
    const have = (kind === 'potion' ? p.potions[s.type] : p.consumables[s.type]) || 0;
    UI.error(kind === 'potion' ? T`Ihr könnt nicht mehr als ${potionMax()} davon tragen.` : T('Euer Gürtel ist voll.'));
    return false;
  }
  if (s.buyback) p.gold -= price;   // Rückkauf zählt nicht für „Guter Kunde“ (sonst Verkaufen/Zurückkaufen im Kreis)
  else spendGold(price);   // zählt für „Guter Kunde“
  if (s.kind === 'potion') addPotion(s.type);
  else if (s.kind === 'scroll') addConsumable(s.type);
  else if (s.kind === 'gear') { p.bag.push(s.item); Codex.findItem(s.item); }
  else { p.bagSize = Math.min(BAG_MAX, p.bagSize + BAG_UP_SLOTS); p.bagUpgrades = (p.bagUpgrades || 0) + 1; }
  // Eckige Klammern nur bei Ausrüstung
  log(T`Ihr kauft ${s.kind === 'gear' ? `[${stockName(s)}]` : stockName(s)} für ${price} Gold.`, 'loot');
  Sound.play('coin');
  if (s.kind === 'potion' && !s.buyback) s.price = Math.round(s.price * POTION_RISE);
  if (--s.qty <= 0 || (s.kind === 'bag' && (!bagUpsLeft(p) || p.bagSize >= BAG_MAX))) merchant.stock.splice(idx, 1);
  UI.refresh();
  return true;
}

function sellItem(i, merchant) {
  const p = RUN.player, item = p.bag[i];
  if (!item) return;
  if (item.heirloom) return UI.error(T('Erbstücke sind gebunden.'));
  const gold = gearSellValue(item);
  p.bag.splice(i, 1);
  p.gold += gold;   // Verkauf: kein Fund (Statistik)
  addBuyback(merchant, { kind: 'gear', item, price: gold });
  log(T`Ihr verkauft [${item.name}] für ${gold} Gold.`, 'loot');
  Sound.play('coin');
  UI.refresh();
}

// Ein Stück eines Stapels (Trank, Schriftrolle, Elixier) verkaufen
function sellStack(s, merchant) {
  const p = RUN.player, gold = stackValue(s);
  if (!stackCount(p, s)) return;
  if (s.kind === 'potion') p.potions[s.id]--; else p.consumables[s.id]--;
  pruneHotbar(p);
  p.gold += gold;   // Verkauf: kein Fund (Statistik)
  addBuyback(merchant, { kind: s.kind === 'potion' ? 'potion' : 'scroll', type: s.id, price: gold });
  log(T`Ihr verkauft [${stackName(s)}] für ${gold} Gold.`, 'loot');
  Sound.play('coin');
  UI.refresh();
}

// Durchschnittliche Gegenstandsstufe der angelegten Ausrüstung (wie im MMO)
const avgIlvl = p => { const it = SLOT_ORDER.map(s => p.equip[s]).filter(Boolean); return it.length ? Math.round(it.reduce((n, x) => n + x.ilvl, 0) / it.length) : 0; };

// ---------------------------------------------------------------- Tooltip

// Art eines Gegenstands (rechts in der zweiten Zeile, wie in WoW): Waffengattung, Rüstungsart oder Schildhand-Art
// Schlüssel: Grundtyp (item.type, steht so im Spielstand) · Wert: id der Art – angezeigt über KIND_NAME, genutzt von der Passung (services.js)
const ITEM_KIND = {
  Langschwert: 'sword', Breitschwert: 'sword', Kurzschwert: 'sword', Klinge: 'sword', 'Zweihänder': 'sword',
  Streitaxt: 'axe', Kriegshammer: 'mace', Streithammer: 'mace', Streitkolben: 'mace', Zepter: 'mace',
  Stab: 'staff', Kristallstab: 'staff', Zauberstab: 'wand', Dolch: 'dagger', Ritualdolch: 'dagger',
  Langbogen: 'bow', Kurzbogen: 'bow', Armbrust: 'crossbow',
  Plattenhelm: 'plate', Brustplatte: 'plate', Kettenhaube: 'mail', Kettenhemd: 'mail',
  Lederkappe: 'leather', Lederwams: 'leather', Kapuze: 'cloth', Robe: 'cloth',
  Panzerhandschuhe: 'plate', Plattenstiefel: 'plate', Kettenhandschuhe: 'mail', Kettenstiefel: 'mail',
  Lederhandschuhe: 'leather', Lederstiefel: 'leather', Handschuhe: 'cloth', Sandalen: 'cloth',
  Schild: 'shield', Zauberbuch: 'focus', Reliquie: 'focus', 'Schädel': 'focus', Totem: 'focus', 'Götze': 'focus',
  'Köcher': 'quiver', Parierdolch: 'parry',
};
// Anzeige rechts im Tooltip (Zauberfokus: leer – links steht „In Schildhand geführt“; Parierwaffe: „Dolch“)
const KIND_NAME = {
  sword: 'Schwert', axe: 'Axt', mace: 'Streitkolben', staff: 'Stab', wand: 'Zauberstab', dagger: 'Dolch', bow: 'Bogen', crossbow: 'Armbrust',
  plate: 'Platte', mail: 'Kette', leather: 'Leder', cloth: 'Stoff', shield: 'Schild', focus: '', quiver: 'Köcher', parry: 'Dolch',
};
const isRangedKind = k => k === 'bow' || k === 'crossbow';

// compare: Vergleich mit dem angelegten Gegenstand anzeigen (nur im laufenden Run)
// Aufbau wie in WoW: Name · Gegenstandsstufe · Platz/Art · Schaden · weiße Grundwerte · grüne Zusatzwerte · Effekte · Preis
function itemTooltip(item, compare = true, resName) {
  const R = RARITIES[item.rarity], b = item.base;
  const p = RUN && RUN.player, worn = p && wornSlot(p, item), cls = p && p.cls;
  const kind = ITEM_KIND[item.type], held = kind === 'focus';
  const left = item.slot === 'weapon' ? (worn === 'offhand' ? SLOTS.offhand.name : handsName(item)) : held ? T('In Schildhand geführt') : SLOTS[item.slot].name;
  const right = item.slot === 'trinket' ? nounName(item.type) : KIND_NAME[kind] ? T(KIND_NAME[kind]) : '';
  let h = `<div class="tt-title" style="color:${R.color}">${esc(item.name)}</div>` +
    `<div class="tt-ilvl">${T`Gegenstandsstufe ${item.ilvl}`}${Settings.colorblind ? ` <span class="muted">· ${R.name}</span>` : ''}</div>` +
    // Bindung wie im MMO: Erbstücke gehören dem ganzen Account, Legendäres und Set-Teile binden beim Aufheben
    (item.heirloom ? `<div class="tt-bind">${T('Accountgebunden')}</div>` : item.legend || item.set ? `<div class="tt-bind">${T('Beim Aufheben gebunden')}</div>` : '') +
    `<div class="tt-row"><span>${left}</span><span>${right}</span></div>`;
  if (b.atkLo !== undefined || b.atkHi) h += `<div class="tt-line">${T`${b.atkLo || 0}–${b.atkHi || 0} Schaden`}</div>`;
  if (handsOf(item) === 2 && !(p && p.cls.ranged)) h += `<div class="tt-line muted">${T('Belegt beide Hände')}</div>`;
  if (p && handsOf(item) === 1 && canDualWield(p) && worn !== 'offhand') h += `<div class="tt-line muted">${T`Auch für die Schildhand (${Math.round(OFFHAND_DMG * 100)}% Schaden)`}</div>`;
  // Fremde Hauptattribute grau – mit dem, was sie dieser Klasse wirklich bringen
  const line = (k, v, css) => {
    if (RATING_KEYS.includes(k)) return `<div class="${css}">+${statLabel(k, v, resName)}${ratingNote(k, v)}</div>`;
    if (!(cls && ATTRS[k] && offAttr(cls, k))) return `<div class="${css}">+${statLabel(k, v, resName)}</div>`;
    const use = k === 'int' && cls.res.kind !== 'mana' ? T('kaum Nutzen')
      : attrEffectText(cls, k, v).split(', ').filter(s => !/^\+0(?![,.\d])/.test(s)).join(', ') || T('kaum Nutzen');
    return `<div class="${css} tt-off">+${statLabel(k, v, resName)} <small>(${T('für Euch:')} ${use})</small></div>`;
  };
  // Weiß: Rüstung und Attribute (Grund- und Zusatzwerte zusammengefasst) · grün: Sekundärwerte
  const white = { ...b };
  const green = item.affixes.filter(a => { if (a.id !== 'armor' && !ATTRS[a.id]) return true; white[a.id] = (white[a.id] || 0) + a.v; return false; });
  for (const k of ['armor', ...ATTR_ORDER, 'spell', 'dodge', 'hp']) if (white[k]) h += line(k, white[k], 'tt-line');
  for (const a of green) h += line(a.id, a.v, 'tt-affix');
  if (item.legend) {
    h += `<div class="tt-legend">${T('Anlegen:')} ${esc(LEGENDARIES[item.legend].desc)}</div>`;
    if (item.slot === 'weapon' && RUN && RUN.player.equip.offhand === item) h += `<div class="tt-line down">${T('In der Schildhand ohne Wirkung – nur in der Haupthand.')}</div>`;
    // Abweichende Wirkung am Gefährten (Abklingzeit-Effekte wirken auf seine Sonderfähigkeit)
    if (compOf() && COMP_LEGEND_TEXT[item.legend]) h += `<div class="tt-legend muted">${T('Am Gefährten:')} ${esc(compLegendText(item.legend))}</div>`;
  }
  if (item.set) {
    // Set: beide Teile, getragene hervorgehoben (beim Helden oder beim Gefährten), und der Bonus
    const S = SETS[item.set], worn = s => RUN && !!setPiece(RUN.player, item.set, s), byComp = s => worn(s) && !(RUN.player.equip[s] && RUN.player.equip[s].set === item.set);
    const have = S.slots.filter(worn).length;
    h += `<div class="tt-set">${esc(S.name)} (${S.slots.filter(worn).length}/${S.slots.length})${RUN && setShared(item.set) ? ` <small>${T('(Held + Gefährte)')}</small>` : ''}</div>` +
      S.slots.map(s => `<div class="tt-set-part ${worn(s) ? 'on' : ''}">${SLOTS[s].name}${byComp(s) ? ` <small>· ${T('Gefährte')}</small>` : ''}</div>`).join('') +
      setTiers(item.set, item.ilvl).map(([k, txt]) => `<div class="tt-set-bonus ${have >= k ? 'on' : ''}">(${k}) ${T('Set:')} ${esc(txt)}</div>`).join('') +
      `<div class="tt-set-part muted">${S.slots.length > 2 ? T('Die Werte wachsen mit der Gegenstandsstufe (das schwächste angelegte Teil zählt).') : T('Die Werte wachsen mit der Gegenstandsstufe (das schwächere Teil zählt).')}</div>`;
  }
  if (item.legend && LEGENDARIES[item.legend].flavor) h += `<div class="tt-flavor">„${esc(LEGENDARIES[item.legend].flavor)}“</div>`;
  h += item.heirloom ? `<div class="tt-heirloom">${T`Erbstück (Rang ${item.heirloom}) · wächst mit Eurer Stufe`}</div>`
    : `<div class="tt-sell">${T`Verkaufspreis: ${gearSellValue(item)} Gold`}</div>`;   // gleicher Wortlaut wie im Verkaufsfenster
  if (!compare) return h;
  // Folgewert eines Attributs im Vergleich: Ausdauer → Gesundheit, Intelligenz → Mana (nur Mana-Klassen)
  const derivedNote = (pl, k, d) => {
    if (RATING_KEYS.includes(k)) return ratingNote(k, Math.abs(d));
    const n = k === 'sta' ? d * ATTR_RULES.hp : k === 'int' && pl.cls.res.kind === 'mana' ? d * ATTR_RULES.mana : 0;
    return n ? ` <small class="muted">(${n > 0 ? '+' : '−'}${k === 'sta' ? T`${Math.abs(n)} Gesundheit` : T`${Math.abs(n)} Mana`})</small>` : '';
  };

  if (worn) return h + `<div class="tt-line muted">${worn === 'offhand' && item.slot === 'weapon' ? T('Angelegt (Schildhand)') : T('Angelegt')}</div>`;
  // Vergleich auf dem besten Platz – mit allem, was dafür weichen müsste (z. B. Schild bei einem Zweihänder)
  const at = bestSlot(p, item), out = displacedBy(p, item, at);
  const a = itemStats(item, at), c = {};
  for (const s of out) for (const [k, v] of Object.entries(itemStats(p.equip[s], s))) c[k] = (c[k] || 0) + v;
  const diffs = [...new Set([...Object.keys(a), ...Object.keys(c)])]
    .map(k => [k, (a[k] || 0) - (c[k] || 0)]).filter(([, d]) => d !== 0);
  const names = out.map(s => `[${esc(p.equip[s].name)}]`).join(', ');
  const off = at === 'offhand' && item.slot === 'weapon';
  h += `<div class="tt-cmp">${off ? (names ? T`Schildhand, statt ${names}:` : T('In der Schildhand:')) : names ? T`Statt ${names}:` : T('Beim Anlegen:')}</div>`;
  h += diffs.length
    ? diffs.map(([k, d]) => `<div class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲ +' : '▼ −'}${statLabel(k, Math.abs(d))}${derivedNote(p, k, d)}</div>`).join('')
    : `<div class="tt-line muted">${T('Keine Veränderung')}</div>`;
  // Gesamtwirkung mit Euren echten Werten (Fähigkeiten, Talente, Grenzen) – siehe heroPower
  h += impactLine(gearVerdict(item));
  if (item.legend || item.set) h += `<div class="tt-line muted"><small>${T('Legendäre Wirkung und Set-Bonus sind darin nicht eingerechnet.')}</small></div>`;
  return h;
}
