'use strict';
// Attribute wie in WoW: Stärke, Beweglichkeit, Ausdauer, Willenskraft, Intelligenz.
// p.attrs:     Grundwerte aus Klasse, Stufe, Volk, Talenten und Segen (mit Bruchteilen aus dem Stufenzuwachs)
// p.gearAttrs: Attribute der angelegten Ausrüstung
// Die daraus abgeleiteten Werte (Gesundheit, Schaden, Rüstung …) stehen in p.attrBonus und werden bei jeder Änderung
// als Differenz auf die Spielerwerte verrechnet – so können alle übrigen Boni weiterhin direkt dort liegen.

const ATTR_ORDER = ['str', 'agi', 'sta', 'spi', 'int'];
const ATTRS = {
  str: { name: 'Stärke', short: 'Stä', color: '#ff8a5a',
    desc: 'Erhöht den Nahkampfschaden (+1 je 4 Punkte, nicht bei Jäger und Schurke) und die Rüstung (+1 je 8 Punkte).' },
  agi: { name: 'Beweglichkeit', short: 'Bew', color: '#ffe14a',
    desc: 'Erhöht die kritische Trefferchance (je höher die Stufe, desto weniger je Punkt) und bei Jäger und Schurke den Waffenschaden (+1 je 4 Punkte).' },
  sta: { name: 'Ausdauer', short: 'Aus', color: '#7fe07f',
    desc: 'Erhöht die maximale Gesundheit (+2 je Punkt).' },
  spi: { name: 'Willenskraft', short: 'Wil', color: '#9fd8ff',
    desc: 'Regeneriert Gesundheit (+0,05 je Punkt und Runde, im Kampf ein Viertel davon). Mana-Klassen regenerieren zusätzlich Mana.' },
  int: { name: 'Intelligenz', short: 'Int', color: '#c08aff',
    desc: 'Erhöht die Zaubermacht (+1 je 5 Punkte) und bei Mana-Klassen das maximale Mana (+2 je Punkt).' },
};

// Umrechnung je Attributpunkt
const ATTR_RULES = {
  dmgPer: 4,         // 1 Waffenschaden je 4 Stärke (Jäger: Beweglichkeit)
  armorPer: 8,       // 1 Rüstung je 8 Stärke
  crit: 0.004,       // kritische Trefferchance je Beweglichkeit (Balance: 0,005 – der Schurke lag schon auf Normal an der Krit-Grenze)
  hp: 2,             // Gesundheit je Ausdauer
  regen: 0.05,       // Gesundheit pro Runde je Willenskraft (außerhalb des Kampfes)
  combatRegen: 0.25, // Anteil der Willenskraft-Regeneration im Kampf
  manaRegen: 0.03,   // Mana pro Runde je Willenskraft (Mana-Klassen)
  spellPer: 5,       // 1 Zaubermacht je 5 Intelligenz
  mana: 2,           // Mana je Intelligenz (Mana-Klassen)
};

// Wertungen (wie im MMO): Krit, Ausweichen, Tempo und Vielseitigkeit kommen von Ausrüstung und Edelsteinen als Punkte;
// je 1% braucht es mit steigender Stufe mehr Punkte – so wachsen die Prozente im Endgame nicht mehr über jede Grenze
const RATING_KEYS = ['crit', 'dodge', 'haste', 'vers'];
const RATING_RULES = {
  crit:  { base: 0.75, growth: 0.05 },   // Krit steiler als die übrigen Wertungen: die Krit-Wertung der Erbstücke trieb M+ weit über die Grenze (gemessen: Siegquoten unverändert)
  dodge: { base: 0.75, growth: 0.015 },
  haste: { base: 0.75, growth: 0.015 },
  vers:  { base: 0.75, growth: 0.015 },
};
// Punkte je 1% auf dieser Stufe · Anteil (0,05 = 5%) aus v Punkten
const ratingPerPct = (k, level) => RATING_RULES[k].base * (1 + RATING_RULES[k].growth * (Math.max(1, level || 1) - 1));
const ratingToPct = (k, v, level) => (v || 0) / ratingPerPct(k, level) / 100;

// Kritische Trefferchance aus Beweglichkeit sinkt wie im MMO mit der Stufe: ATTR_RULES.crit gilt auf der neutralen Stufe,
// darunter gibt jeder Punkt mehr, darüber weniger (sonst lagen Beweglichkeits-Klassen im Endgame weit über der Krit-Grenze)
const AGI_CRIT = { base: 0.59, growth: 0.05 };
const agiCritPer = level => ATTR_RULES.crit / (AGI_CRIT.base * (1 + AGI_CRIT.growth * (Math.max(1, level || 1) - 1)));
const curLevel = () => (typeof RUN !== 'undefined' && RUN && RUN.player ? RUN.player.level : 1);

// Hauptattribut einer Klasse (Talent „Urkraft“, Waffen)
const mainAttr = cls => (GEAR[cls.id].caster ? 'int' : cls.ranged || cls.agiDmg ? 'agi' : 'str');

// Abgeleitete Werte; exact = ohne Abrunden (für Bewertungen von Gegenständen) · level: für die Krit aus Beweglichkeit
// (Standard: Stufe des Helden, ohne Run Stufe 1)
function attrDerived(cls, a, exact = false, level = curLevel()) {
  const f = exact ? x => x : Math.floor, mana = cls.res.kind === 'mana', g = k => a[k] || 0, R = ATTR_RULES;
  return {
    atk: f(g(cls.ranged || cls.agiDmg ? 'agi' : 'str') / R.dmgPer), armor: f(g('str') / R.armorPer),
    crit: g('agi') * agiCritPer(level), hp: g('sta') * R.hp,
    hpRegen: g('spi') * R.regen, resRegen: mana ? g('spi') * R.manaRegen : 0,
    spell: f(g('int') / R.spellPer), res: mana ? g('int') * R.mana : 0,
  };
}

// 1e-9: 0,1 × 10 Stufen soll 1 ergeben, nicht 0,9999…
const attrBase = (p, k) => Math.floor(p.attrs[k] + 1e-9);
const attrTotal = (p, k) => attrBase(p, k) + (p.gearAttrs[k] || 0);
const attrTotals = p => Object.fromEntries(ATTR_ORDER.map(k => [k, attrTotal(p, k)]));

// Maximum ändern (Gesundheit bzw. Ressource): ein Zuwachs füllt mit auf – aber nur, soweit er keinen früheren Verlust ausgleicht.
// Sonst heilte ständiges Ab- und Anlegen eines Teils mit Ausdauer bzw. Intelligenz beliebig oft (Schuld je Ebene, siehe descend).
function shiftPool(p, maxKey, curKey, d) {
  const debtKey = curKey + 'Debt';
  p[maxKey] += d;
  if (d > 0) { const pay = Math.min(p[debtKey] || 0, d); p[debtKey] = (p[debtKey] || 0) - pay; p[curKey] += d - pay; }
  else if (d < 0) p[debtKey] = (p[debtKey] || 0) - d;
}

// Nach jeder Attributänderung aufrufen (Ausrüstung, Stufe, Talent, Segen, Volk)
function refreshAttrs(p) {
  const now = attrDerived(p.cls, attrTotals(p), false, p.level), old = p.attrBonus || {}, d = k => now[k] - (old[k] || 0);
  p.atk[0] += d('atk'); p.atk[1] += d('atk');
  p.armor += d('armor');
  p.crit += d('crit');
  p.spell += d('spell');
  p.resRegen += d('resRegen');
  p.hpRegen = now.hpRegen * (p.regenMult || 1);   // Troll: schnellere Regeneration
  // Katzengestalt (Druide, Wildheit): die Zaubermacht als Waffenschaden (Druidenausrüstung bringt Zaubermacht statt Angriff)
  // und dickeres Fell: +2 Rüstung, +1 je 4 Stufen
  // Bärengestalt (Wächter): ebenso Zaubermacht als Waffenschaden, dazu +4 Rüstung (+1 je 2 Stufen)
  const form = (p.effects || []).find(f => (f.id === 'catform' && p.spec === 'feral') || (f.id === 'bearform' && p.spec === 'guardian'));
  const inCat = !!form;
  const cat = inCat ? Math.floor(p.spell) : 0, dCat = cat - (p.catBonus || 0);
  if (dCat) { p.atk[0] += dCat; p.atk[1] += dCat; p.catBonus = cat; }
  const catA = !form ? 0 : form.id === 'bearform' ? 4 + Math.floor(p.level / 2) : 2 + Math.floor(p.level / 4), dCatA = catA - (p.catArmor || 0);
  if (dCatA) { p.armor += dCatA; p.catArmor = catA; }
  // Angriffskraft der Ausrüstung: je AP_PER_DMG Punkte +1 Waffenschaden
  const ap = Math.floor((p.ap || 0) / AP_PER_DMG), dAp = ap - (p.apBonus || 0);
  if (dAp) { p.atk[0] += dAp; p.atk[1] += dAp; p.apBonus = ap; }
  if (d('hp')) { shiftPool(p, 'maxHp', 'hp', d('hp')); p.hp = Math.min(p.hp, p.maxHp); }
  if (d('res')) { shiftPool(p, 'resMax', 'res', d('res')); p.res = clamp(p.res, 0, p.resMax); }
  p.attrBonus = now;
  // Wertungen der Ausrüstung → Prozent (hängt von der Stufe ab; nur der Anteil der Wertungen wird nachgeführt)
  const rb = p.ratingBonus || (p.ratingBonus = {});
  for (const k of RATING_KEYS) {
    const want = ratingToPct(k, p.ratings && p.ratings[k], p.level), dd = want - (rb[k] || 0);
    if (dd) { p[k] = (p[k] || 0) + dd; rb[k] = want; }
  }
  // Prozentualer Faktor auf die max. Gesundheit (Pakte Eisenhaut / Wissensdurst): wächst mit der übrigen Gesundheit mit
  // … dazu Robustheit (Verzauberung des Brustplatzes): +5%
  const hpPct = (p.hpPct || 0) + (p.slotEnchant && p.slotEnchant.chest === 'robust' ? 0.05 : 0);
  if (hpPct || p.pctHpBonus) {
    const want = Math.round((p.maxHp - (p.pctHpBonus || 0)) * hpPct), dd = want - (p.pctHpBonus || 0);
    if (dd) { shiftPool(p, 'maxHp', 'hp', dd); p.hp = clamp(p.hp, 1, p.maxHp); p.pctHpBonus = want; }
  }
  // Ebenso auf die max. Ressource (Gnom, Erbe des Magiers) – leere Ressourcen (Wut zu Beginn) bleiben leer
  if (p.resPct || p.pctResBonus) {
    const want = Math.round((p.resMax - (p.pctResBonus || 0)) * (p.resPct || 0)), dd = want - (p.pctResBonus || 0);
    if (dd) { if (p.res > 0 || dd < 0) shiftPool(p, 'resMax', 'res', dd); else p.resMax += dd; p.res = clamp(p.res, 0, p.resMax); p.pctResBonus = want; }
  }
}

const fmtNum = (x, digits = 1) => {
  const s = (Math.round(x * 10 ** digits) / 10 ** digits).toString();
  return Settings.lang === 'en' ? s : s.replace('.', ',');
};

// Was v Punkte eines Attributs dieser Klasse bringen, z. B. „+3 Nahkampfschaden, +2 Rüstung“
function attrEffectText(cls, k, v) {
  const d = attrDerived(cls, { [k]: v }), parts = [];
  if (k === 'str') {
    if (!cls.ranged && !cls.agiDmg) parts.push(T`+${d.atk} Nahkampfschaden`);
    parts.push(T`+${d.armor} Rüstung`);
  } else if (k === 'agi') {
    parts.push(T`+${fmtNum(d.crit * 100)}% kritische Trefferchance`);
    if (cls.ranged) parts.push(T`+${d.atk} Fernkampfschaden`);
    else if (cls.agiDmg) parts.push(T`+${d.atk} Nahkampfschaden`);   // Schurke
  } else if (k === 'sta') parts.push(T`+${d.hp} Gesundheit`);
  else if (k === 'spi') {
    parts.push(T`+${fmtNum(d.hpRegen, 2)} Gesundheit pro Runde`);
    if (d.resRegen) parts.push(T`+${fmtNum(d.resRegen, 2)} Mana pro Runde`);
  } else if (cls.res.kind === 'mana') parts.push(T`+${d.spell} Zaubermacht`, T`+${d.res} Mana`);
  else parts.push(T`+${d.spell} Zaubermacht (kaum Nutzen)`);
  return parts.join(', ');
}
