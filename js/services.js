'use strict';
// Handwerker (Schmiedekunst, Verzauberkunst, Alchemie, Juwelierskunst), Taverne & Angler: Begegnungen, die gegen Gold Ausrüstung herstellen,
// aufwerten, neu würfeln, verzaubern oder mit Edelsteinen besetzen, Tränke verbessern und Gefährten vermitteln.
// Alle Preise berücksichtigen den Händlerrabatt aus dem Vermächtnis.

// Verzauberungen gehören zum Ausrüstungsplatz (p.slotEnchant[slot] = id) und bleiben beim Wechsel der Ausrüstung bestehen.
// Der Verzauberer würfelt sie zufällig aus den Verzauberungen des Platzes – neu würfeln kostet je Platz immer mehr.
// slot: auf welchem Ausrüstungsplatz die Verzauberung möglich ist
const ENCHANTS = {
  flame:     { slot: 'weapon', name: 'Feuerglut', color: '#ff8040', desc: 'Treffer verursachen zusätzlich 2 + Gegenstandsstufe/2 Feuerschaden. Fernkämpfer und Zauberer: halber Schaden.' },
  frost:     { slot: 'weapon', name: 'Frostbrand', color: '#9fe0ff', desc: '20% Chance bei einem Treffer: verlangsamt das Ziel 2 Runden.' },
  crusader:  { slot: 'weapon', name: 'Kreuzfahrer', color: '#ffe080', desc: '10% Chance bei einem Treffer: 6 Runden lang +25% Schaden.' },
  thunder:   { slot: 'weapon', name: 'Donnerschlag', color: '#80c0ff', desc: '12% Chance bei einem Treffer: Ein Blitz trifft das Ziel und einen weiteren Gegner in der Nähe (4 + Gegenstandsstufe Schaden).' },
  vision:    { slot: 'head', name: 'Spürsinn', color: '#a0ffa0', desc: 'Doppelte Chance, Fallen und Geheimtüren zu entdecken – im Vorbeigehen schon auf 2 Felder.' },
  wisdom:    { slot: 'head', name: 'Gelehrsamkeit', color: '#80b0ff', desc: '+15% Erfahrung aus besiegten Gegnern.' },
  focus:     { slot: 'head', name: 'Fokussierung', color: '#e0c0ff', desc: '+20% Regeneration Eurer Klassenressource (Wut: +2 pro Standardangriff).' },
  retaliate: { slot: 'chest', name: 'Gegenschlag', color: '#d8d8d8', desc: '25% Chance, einen Nahkampf-Angreifer 1 Runde zu betäuben.' },
  vitality:  { slot: 'chest', name: 'Vitalität', color: '#60e060', desc: '+0,3 + Gegenstandsstufe/30 Gesundheit pro Runde, auch im Kampf.' },
  bulwark:   { slot: 'chest', name: 'Wall', color: '#c0a060', desc: '15% Chance bei einem Nahkampftreffer gegen Euch: Ein Schild absorbiert 5 Runden lang 4 + Gegenstandsstufe Schaden.' },
  leech:     { slot: 'trinket', name: 'Seelensauger', color: '#e05050', desc: 'Jeder Treffer heilt Euch um 1 + Gegenstandsstufe/4 Gesundheit.' },
  fortune:   { slot: 'trinket', name: 'Glück', color: '#ffd100', desc: '+25% Gold aus Truhen und Beute.' },
  swift:     { slot: 'trinket', name: 'Schnellgriff', color: '#80ffd0', desc: 'Abklingzeit der Tränke −2 Runden.' },
  ward:      { slot: 'offhand', name: 'Schutzrune', color: '#c0d0ff', desc: '−8% erlittener Schaden.' },
  focusrune: { slot: 'offhand', name: 'Fokusrune', color: '#ffb0ff', desc: '+10% Schaden.' },
  // Hände und Füße
  precision: { slot: 'hands', name: 'Zielgenauigkeit', color: '#ffe060', desc: '+5% kritische Trefferchance.' },
  brawn:     { slot: 'hands', name: 'Kraft', color: '#ff9060', desc: '+4% Schaden.' },
  deft:      { slot: 'hands', name: 'Fingerfertigkeit', color: '#a0f0ff', desc: '10% Chance, dass eine Fähigkeit keine Abklingzeit auslöst.' },
  nimble:    { slot: 'feet', name: 'Behändigkeit', color: '#90ff90', desc: '+6% Ausweichen.' },
  rapid:     { slot: 'feet', name: 'Rasanz', color: '#ffd040', desc: '+5% Tempo.' },
  farsight:  { slot: 'feet', name: 'Weitblick', color: '#c0c0ff', desc: '+1 Sichtweite.' },
  // Erweiterung: für alle Klassen nutzbar
  berserk:   { slot: 'weapon', name: 'Berserker', color: '#ff7060', desc: '12% Chance bei einem Treffer: 5 Runden lang +10% Tempo.' },
  lifesteal: { slot: 'weapon', name: 'Lebensdiebstahl', color: '#d04060', desc: '3% Eures direkten Schadens heilen Euch.' },
  keen:      { slot: 'head', name: 'Schärfe', color: '#fff080', desc: '+10% Krit-Schaden.' },
  arcward:   { slot: 'head', name: 'Arkanschutz', color: '#b090ff', desc: '−6% Schaden durch Zauber, Explosionen und Flächen.' },
  robust:    { slot: 'chest', name: 'Robustheit', color: '#80e080', desc: '+5% max. Gesundheit.' },
  renew:     { slot: 'chest', name: 'Siegesheilung', color: '#70ffb0', desc: 'Jeder besiegte Gegner heilt Euch um 3% Eurer max. Gesundheit.' },
  slayer:    { slot: 'hands', name: 'Wucht', color: '#ff9040', desc: '+10% Schaden gegen Bosse, Mini-Bosse, rare und Elite-Gegner.' },
  swiftness: { slot: 'hands', name: 'Geschick', color: '#a0ffe0', desc: '+4% Tempo.' },
  surefoot:  { slot: 'feet', name: 'Standfest', color: '#d0b080', desc: '−10% Schaden durch Explosionen und angekündigte Flächenangriffe.' },
  trail:     { slot: 'feet', name: 'Fährte', color: '#a0d0ff', desc: '+10% Erfahrung aus besiegten Gegnern.' },
  mending:   { slot: 'trinket', name: 'Heilfluss', color: '#80ffa0', desc: '+10% erhaltene Heilung.' },
  haggle:    { slot: 'trinket', name: 'Feilschen', color: '#ffd060', desc: '−10% auf alle Preise.' },
  parry:     { slot: 'offhand', name: 'Abwehr', color: '#c0c0c0', desc: '+4% Ausweichen.' },
  unbent:    { slot: 'offhand', name: 'Unbeugsamkeit', color: '#e0c0a0', desc: 'Betäubungen, Furcht und Verlangsamungen auf Euch halten 1 Runde kürzer (mindestens 1).' },
};

const enchantsFor = slot => Object.keys(ENCHANTS).filter(id => ENCHANTS[id].slot === slot);
const slotEnchant = (slot, p = RUN && RUN.player) => (p && p.slotEnchant && p.slotEnchant[slot]) || null;

// Ist die Verzauberung aktiv? Liefert { ilvl } (Gegenstandsstufe des angelegten Teils auf dem Platz, sonst die Ebene) oder null.
// Waffenverzauberungen gehören zum Waffenplatz (Haupthand) – eine zweite Waffe in der Schildhand stapelt sie nicht.
const enchantItem = id => {
  const p = RUN && RUN.player, E = ENCHANTS[id];
  if (!p || !E || slotEnchant(E.slot, p) !== id) return null;
  const it = p.equip[E.slot];
  return { ilvl: it ? it.ilvl : RUN.depth };
};

// Regeneration durch „Lebenskraft“ (Gesundheit pro Runde)
const vitalityRegen = () => { const it = enchantItem('vitality'); return it ? 0.3 + it.ilvl / 30 : 0; };

// Rabatt aus dem Vermächtnis (Händlerfreund) auf alle Preise bei Händler, Handwerker und Taverne
const discounted = price => Math.max(1, Math.round(price * (1 - (RUN.player.discount || 0)) * (1 - repDiscount()) * (pactOn('greed') ? 1.25 : 1) * (enchantItem('haggle') ? 0.9 : 1)));   // Ruf der Zone, Goldgier (Pakt), Feilschen (Verzauberung)

// ---------------------------------------------------------------- Verzauberungs-Effekte im Kampf

// Jeder direkte Treffer des Spielers (Nahkampf, Fähigkeit, Zauber)
function onEnchantHit(t, dmg) {
  const p = RUN.player, rng = RUN.rng;
  let it = enchantItem('leech');
  if (it && dmg > 0) heal(p, 1 + Math.floor(it.ilvl / 4), '', true);
  if (enchantItem('lifesteal') && dmg > 0) heal(p, dmg * 0.03, '', true);   // Lebensdiebstahl
  if (enchantItem('berserk') && rng.chance(0.12) && !hasEffect(p, 'berserk')) {   // Berserker: +10% Tempo
    addEffect(p, { id: 'berserk', type: 'buff', name: 'Berserker', turns: 5 });
    floater(p, ENCHANTS.berserk.name, ENCHANTS.berserk.color, true);
  }
  if (t.hp <= 0) return;
  // Verlassener – Berührung des Grabes: Schattenschaden, der den Helden um denselben Betrag heilt
  if (p.grave && dmg > 0 && rng.chance(0.15)) {
    const g = dealDamage(p, t, 2 + p.level, { ability: T('Berührung des Grabes'), proc: true, noCrit: true, color: '#a070ff' });
    if (g > 0) heal(p, g, '', true);
    if (t.hp <= 0) return;
  }
  it = enchantItem('flame');
  if (it && fightsAtRange(p)) flameProc(t, it, 0.5);
  // Sturmrufer (legendär): der Treffer springt auf einen weiteren Gegner über
  if (legendItem('chain') && dmg > 0) {
    const next = visibleEnemies().find(e => e !== t && e.hp > 0 && cheb(e, t) <= 3);
    if (next) { flashLine(t.hp > 0 ? t : p, next, '#ff8000'); dealDamage(p, next, dmg * 0.5, { ability: LEGENDARIES.chain.name, flat: true, proc: true, noCrit: true, color: '#ffb060' }); }
  }
  if (t.hp <= 0) return;
  if (enchantItem('frost') && rng.chance(0.2)) addEffect(t, fx('slow', { turns: 2 }));
  if (enchantItem('crusader') && rng.chance(0.1) && !hasEffect(p, 'crusader')) {
    addEffect(p, { id: 'crusader', type: 'buff', name: 'Kreuzfahrer', turns: 6 });
    floater(p, ENCHANTS.crusader.name, ENCHANTS.crusader.color, true);
  }
  it = enchantItem('thunder');
  if (it && rng.chance(0.12)) {
    const dmgBolt = 4 + it.ilvl;
    const second = visibleEnemies().find(e => e !== t && cheb(e, t) <= 3);
    for (const e of [t, second].filter(Boolean)) {
      flashLine(p, e, ENCHANTS.thunder.color);
      dealDamage(p, e, dmgBolt, { ability: ENCHANTS.thunder.name, proc: true, noCrit: true, color: ENCHANTS.thunder.color });
    }
  }
}

// Jäger und Zauberer greifen meist aus der Ferne an – bei ihnen löst Feuerglut jeder Treffer aus (halber Schaden)
const fightsAtRange = p => !!(p.cls.ranged || GEAR[p.cls.id].caster);

function flameProc(t, it, mult = 1) {
  const dmg = Math.max(1, Math.round((2 + Math.floor(it.ilvl / 2)) * mult));
  dealDamage(RUN.player, t, dmg, { ability: ENCHANTS.flame.name, proc: true, noCrit: true, color: ENCHANTS.flame.color });
}

// Nahkampftreffer des Spielers (auch Nahkampf-Fähigkeiten)
function onEnchantMelee(t) {
  const it = enchantItem('flame');
  if (it && t.hp > 0 && !fightsAtRange(RUN.player)) flameProc(t, it);
}

// Der Spieler wurde im Nahkampf getroffen
function onEnchantHurt(attacker, dmg = 0) {
  const p = RUN.player;
  // Dornenpanzer der Brutmutter (legendär): 40% des erlittenen Nahkampfschadens zurück
  if (legendItem('thornmail') && attacker.hp > 0 && dmg > 0)
    dealDamage(p, attacker, dmg * 0.4, { ability: LEGENDARIES.thornmail.name, flat: true, noCrit: true, proc: true, color: '#ff8000' });
  if (enchantItem('retaliate') && attacker.hp > 0 && RUN.rng.chance(0.25)) {
    addEffect(attacker, fx('stun', { turns: 1 }));
    floater(attacker, ENCHANTS.retaliate.name, ENCHANTS.retaliate.color);
  } else if (p.stomp && attacker.hp > 0 && RUN.rng.chance(p.stomp)) {
    // Tauren: Kriegsdonner
    addEffect(attacker, fx('stun', { turns: 1 }));
    floater(attacker, T('Kriegsdonner'), '#c08a50');
  }
  const it = enchantItem('bulwark');
  if (it && p.hp > 0 && !hasEffect(p, 'shield') && RUN.rng.chance(0.15)) {
    addEffect(p, { id: 'shield', type: 'shield', name: 'Wall', amount: 4 + it.ilvl, turns: 5 });
    floater(p, ENCHANTS.bulwark.name, ENCHANTS.bulwark.color);
  }
}

// ---------------------------------------------------------------- Gegenstände verändern

// Ändert einen Gegenstand; ist er angelegt, werden seine Werte vorher ab- und danach wieder angerechnet
function mutateItem(item, change) {
  const p = RUN.player, worn = wornSlot(p, item);   // auch eine Waffe in der Schildhand
  if (worn) applyItem(p, item, -1, worn);
  change();
  item.name = nameItem(item);
  if (worn) applyItem(p, item, 1, worn);
}

const scaleStats = (item, f) => {
  for (const k of Object.keys(item.base)) if (item.base[k]) item.base[k] = Math.max(1, Math.round(item.base[k] * f));
  for (const a of item.affixes) a.v = Math.max(1, Math.round(a.v * f));
};

function rollAffix(item, exclude) {
  const pool = Object.keys(AFFIXES).filter(id => affixAllowed(id, item.rarity, RUN.player) && !exclude.includes(id));
  if (!pool.length) return null;
  const id = RUN.rng.weighted(pool, k => (offAttr(RUN.player.cls, k) ? OFF_ATTR_W : 1));
  return { id, v: Math.max(1, Math.round(AFFIXES[id].base(item.ilvl) * RARITIES[item.rarity].mult * (0.9 + RUN.rng.next() * 0.2))) };
}

// ---------------------------------------------------------------- Handwerker: Schmiedekunst

// Schmuck fertigt nur die Juwelierskunst
const SMITH_SLOTS = SLOT_ORDER.filter(s => s !== 'trinket');
const CRAFT_TIERS = [{ rarity: 2, mult: 1 }, { rarity: 3, mult: 2.5 }, { rarity: 4, mult: 6 }];
// Schmiede- und Juwelierskunst: beliebig viele Aufträge, jeder weitere ×SERVICE_MARKUP teurer (wie beim Verzaubern)
const npcMarkup = npc => SERVICE_MARKUP ** ((npc && (npc.role === 'jeweler' ? npc.crafts : npc.uses)) || 0);   // je Handwerk des Handwerkers (npc = sein Handwerk)
const craftPrice = (tier, npc) => discounted((60 + RUN.depth * 15) * CRAFT_TIERS[tier].mult * npcMarkup(npc));
const upgradePrice = (item, npc) => discounted((itemValue(item) * 3 + RUN.depth * 12) * npcMarkup(npc));

// Gibt einen Fehlertext zurück oder null bei Erfolg
function smithCraft(npc, slot, tier) {
  const r = RUN, p = r.player, price = craftPrice(tier, npc);
  if (!SMITH_SLOTS.includes(slot)) return T('Schmuck steht unter „Schmuck“.');
  if (p.gold < price) return T('Ihr habt nicht genug Gold.');
  if (bagFull(p)) return T('Eure Taschen sind voll.');
  const item = genItem(r.depth + 1, 0, { slot, rarity: CRAFT_TIERS[tier].rarity });
  spendGold(price);   // zählt für „Guter Kunde“
  p.bag.push(item);
  Codex.findItem(item);
  if (item.rarity === R_EPIC) { r.stats.epicItems++; r.stats.craftedEpic = (r.stats.craftedEpic || 0) + 1; }
  r.stats.crafted++;
  npc.uses = (npc.uses || 0) + 1;
  log(T`${npc.name} fertigt [${item.name}] (${price} Gold).`, 'r' + item.rarity);
  return null;
}

// Aufwerten: eine Seltenheitsstufe höher (Werte steigen, neue Zusatzwerte kommen hinzu); Episches wird stärker
function smithUpgrade(npc, item) {
  const r = RUN, p = r.player, price = upgradePrice(item, npc), wasEpic = item.rarity >= R_EPIC;
  if (p.gold < price) return T('Ihr habt nicht genug Gold.');
  spendGold(price);   // zählt für „Guter Kunde“
  mutateItem(item, () => {
    if (item.rarity < R_EPIC) {
      const old = RARITIES[item.rarity].mult;
      item.rarity++;
      item.ilvl++;
      scaleStats(item, RARITIES[item.rarity].mult / old * 1.08);
      const want = RARITIES[item.rarity].affixes + (item.slot === 'trinket' ? 1 : 0);
      while (item.affixes.length < want) {
        const a = rollAffix(item, item.affixes.map(x => x.id));
        if (!a) break;
        item.affixes.push(a);
      }
    } else {
      item.ilvl += 3;
      scaleStats(item, 1.15);
    }
  });
  if (item.rarity === R_EPIC && !wasEpic) r.stats.epicItems++;   // nur, wenn es dadurch episch wurde
  npc.uses = (npc.uses || 0) + 1;
  log(T`${npc.name} wertet [${item.name}] auf (${price} Gold).`, 'r' + item.rarity);
  return null;
}

// ---------------------------------------------------------------- Handwerker: Verzauberkunst (jede weitere Nutzung wird teurer)

const SERVICE_MARKUP = 1.5;
const rerollPrice = (npc, item) => discounted((itemValue(item) * 2 + RUN.depth * 8) * SERVICE_MARKUP ** (npc.uses || 0));
// Verzaubern bzw. neu würfeln eines Platzes: jeder Wurf auf diesem Platz macht den nächsten teurer (für den ganzen Lauf)
const slotRolls = (key, slot, p = RUN.player) => (p[key] && p[key][slot]) || 0;
const enchantPrice = slot => discounted((140 + RUN.depth * 20) * SERVICE_MARKUP ** slotRolls('enchRolls', slot));

// Zusatzwerte neu auswürfeln (gleiche Anzahl, neue Arten und Werte)
function enchanterReroll(npc, item) {
  const p = RUN.player, price = rerollPrice(npc, item);
  if (!item.affixes.length) return T('Dieser Gegenstand hat keine Zusatzwerte.');
  if (p.gold < price) return T('Ihr habt nicht genug Gold.');
  spendGold(price);   // zählt für „Guter Kunde“
  mutateItem(item, () => {
    const n = item.affixes.length, fresh = [];
    while (fresh.length < n) {
      const a = rollAffix(item, fresh.map(x => x.id));
      if (!a) break;
      fresh.push(a);
    }
    item.affixes = fresh;
  });
  npc.uses = (npc.uses || 0) + 1;
  log(T`${npc.name} würfelt [${item.name}] neu (${price} Gold).`, 'r' + item.rarity);
  return null;
}

// Platz verzaubern bzw. neu würfeln: zufällige Verzauberung des Platzes (beim Neu-Würfeln eine andere als bisher)
function enchanterEnchant(npc, slot) {
  const r = RUN, p = r.player, price = enchantPrice(slot), cur = slotEnchant(slot);
  if (p.gold < price) return T('Ihr habt nicht genug Gold.');
  const pool = enchantsFor(slot).filter(id => id !== cur);
  if (!pool.length) return T('Für diesen Platz gibt es keine Verzauberung.');
  spendGold(price);   // zählt für „Guter Kunde“
  const id = r.rng.pick(pool);
  p.slotEnchant = p.slotEnchant || {};
  p.slotEnchant[slot] = id;
  p.enchRolls = p.enchRolls || {};
  p.enchRolls[slot] = slotRolls('enchRolls', slot) + 1;
  refreshAttrs(p);   // Robustheit (max. Gesundheit)
  Codex.find('enchants', id);
  r.stats.enchanted++;
  log(T`${npc.name} verzaubert ${SLOTS[slot].name}: ${ENCHANTS[id].name} (${price} Gold).`, 'r4');
  floater(p, ENCHANTS[id].name, ENCHANTS[id].color, true);
  return null;
}

// ---------------------------------------------------------------- Taverne
// Mahlzeit & Bett: einmal pro Taverne – volle Heilung und „Erholt“ (mehr Erfahrung für eine Weile).
// Gefährten: einer pro Taverne; ersetzt einen bisherigen Söldner oder Gefährten. Wachsen mit jeder Ebene.

const RESTED = { xp: 0.25, kills: 15 };   // „Erholt“: +25% Erfahrung für die nächsten 15 besiegten Gegner
const mealPrice = () => discounted(25 + RUN.depth * 10);
const recruitPrice = () => discounted(150 + RUN.depth * 50);

// Erfahrungs-Bonus aus Buffs und Verzauberungen
const xpBuffMult = () => (hasEffect(RUN.player, 'rested') ? 1 + RESTED.xp : 1) * (enchantItem('wisdom') ? 1.15 : 1) * (enchantItem('trail') ? 1.1 : 1) * (1 + dishVal(RUN.player, 'xp')) * (1 + moonSum(RUN.player, 'xp'));   // Mondlicht

// Gerichte der Taverne: ein Effekt „wellfed“ (dish: Art), hält DISH_FLOORS Ebenen; ein neues Gericht ersetzt das alte.
// Namen und Texte bleiben deutsch gespeichert und laufen bei der Anzeige durch T().
const DISH_FLOORS = 2;
const DISHES = {
  roast: { name: 'Herzhafter Braten', desc: '+10% Schaden.', color: '#ff9060', dmg: 0.1 },
  stew:  { name: 'Kräftiger Eintopf', desc: '−10% erlittener Schaden.', color: '#d0b080', taken: 0.1 },
  fish:  { name: 'Gewürzter Fisch', desc: '+5% kritische Trefferchance.', color: '#80d0ff', crit: 0.05 },
  honey: { name: 'Honigkuchen', desc: '+10% Erfahrung.', color: '#ffd060', xp: 0.1 },
  herb:  { name: 'Kräutersuppe', desc: '+15% erhaltene Heilung.', color: '#90e070', heal: 0.15 },
  pie:   { name: 'Wildpastete', desc: '+4% Ausweichen.', color: '#c08a50', dodge: 0.04 },
  wine:  { name: 'Gewürzwein', desc: '+4% Tempo.', color: '#d05070', haste: 0.04 },
  chili: { name: 'Feuerschoten-Chili', desc: '+10% Krit-Schaden.', color: '#ff5030', critDmg: 0.1 },
};
const getDish = e => { const ef = e && e.effects && getEffect(e, 'wellfed'); return ef ? ef.dish : null; };
// Wert eines Gerichts (Feld f, z. B. 'dodge'), sofern der Träger gerade dieses Gericht gegessen hat – sonst 0
const dishVal = (e, f) => { const d = getDish(e); return d && DISHES[d] && DISHES[d][f] || 0; };
const fedCrit = e => dishVal(e, 'crit');
// kritische Trefferchance aus Verzauberungen (Präzision an den Händen) – nur der Held
const gearCrit = e => (e && e.kind === 'player' && enchantItem('precision') ? 0.05 : 0);

// Das Gericht ist zufällig (ein anderes als das gerade aktive) – welche es gibt, zeigt erst das Kompendium nach und nach
function tavernMeal(npc, dish = null) {
  const r = RUN, p = r.player, price = mealPrice();
  if (npc.fed) return T('Ihr habt hier bereits gegessen und geruht.');
  if (p.gold < price) return T('Ihr habt nicht genug Gold.');
  const old = getDish(p);
  if (!DISHES[dish]) dish = r.rng.pick(Object.keys(DISHES).filter(id => id !== old));
  const D = DISHES[dish];
  spendGold(price);   // zählt für „Guter Kunde“
  p.hp = p.maxHp;
  if (p.cls.res.kind === 'mana') p.res = p.resMax;
  p.effects = p.effects.filter(e => !['dot', 'slow', 'stun', 'fear', 'chill', 'necrotic'].includes(e.type));   // Mondsegen (über Ebenen) bleiben
  removeEffect(p, 'rested');   // neu: wieder die vollen Kills
  addEffect(p, { id: 'rested', type: 'buff', name: 'Erholt', turns: 1, perm: true, kills: RESTED.kills });
  addEffect(p, { id: 'wellfed', type: 'buff', name: D.name, dish, turns: 1, floors: DISH_FLOORS });
  Codex.find('dishes', dish);
  for (const a of allies()) a.hp = a.maxHp;
  npc.fed = true;
  log(T`${T(D.name)} und ein weiches Bett – Ihr seid satt und erholt: ${T(D.desc)} (${price} Gold)` + (old && old !== dish ? ' ' + T`Ersetzt ${T(DISHES[old].name)}.` : ''), 'info');
  floater(p, T(D.name), D.color, true);
  return null;
}

// hp/atk: Faktor auf die Söldnerwerte der Ebene · armor: zusätzliche Rüstung · spell: Fernkampfzauber · heal: Heilzauber
const COMPANIONS = {
  tank: { name: 'Krieger', role: 'Tank', color: '#c79c6e', hp: 1.5, atk: 0.7, armor: 3,
    desc: 'Viel Gesundheit und Rüstung. Gegner im Umkreis von 2 Feldern greifen bevorzugt ihn an.', gear: 'Bevorzugt Platte und Nahkampfwaffen.' },
  dps:  { name: 'Magierin', role: 'Schaden', color: '#3fc7eb', hp: 0.7, atk: 1.25, armor: 0, spell: 'Frostblitz',
    desc: 'Wirkt aus bis zu 6 Feldern Frostblitze auf Euer Ziel – hoher Schaden, verträgt aber wenig.', gear: 'Bevorzugt Stoff und Zauberwaffen.' },
  heal: { name: 'Priester', role: 'Heiler', color: '#ffffff', hp: 0.9, atk: 0.6, armor: 0, spell: 'Heiliges Feuer',
    desc: 'Heilt Euch und Eure Begleiter, sobald jemand unter 60% Gesundheit fällt. Greift sonst mit Heiligem Feuer an.', gear: 'Bevorzugt Stoff und Zauberwaffen.' },
};

// Werte eines Gefährten: Ebene, Stufe (lvl, je Stufe +8%) und seine Ausrüstung (gear: Waffe, Rüstung, Schmuck) –
// a ist optional (Vorschau in der Taverne). Dazu die Werte vollständiger Sets (Held und Gefährte teilen sie) und die Krone des Orakels.
const COMP_MAX_LVL = 10;
const COMP_GEAR_SHARE = 0.6;   // jeder Gegenstand wirkt mit 60% – drei Plätze statt einem
function companionStats(type, depth = RUN.depth, a = null) {
  // lateScale: ab Ebene 10 wachsen Gefährten wie die Gegner (game.js)
  // Fell der Wildnis (Set): +30%
  const C = COMPANIONS[type], lv = (1 + 0.08 * (((a && a.lvl) || 1) - 1)) * lateAt(depth) * (setActive('wild') ? 1.3 : 1);
  const g = { hp: 0, atk: 0, armor: 0, heal: 0, crit: 0, haste: 0 };
  const add = (b, f = 1) => { for (const k in g) g[k] += b[k] * f; };
  const items = a ? compItems(a) : [];
  for (const it of items) add(compGearBonus(type, it), COMP_GEAR_SHARE);
  if (a && a.comp) add(compStatsBonus(type, compSetStats(), 1));   // Set-Werte (gemeinsam mit dem Helden) – nicht in der Taverne-Vorschau
  if (items.some(it => it.legend === 'oracle')) g.crit += 8;
  for (const k in g) g[k] = Math.round(g[k]);
  const hp = Math.round((20 + depth * 8) * C.hp * lv) + g.hp;
  return { maxHp: hp, atk: [Math.max(1, Math.round((2 + depth) * C.atk * lv) + g.atk), Math.max(2, Math.round((4 + depth * 1.6) * C.atk * lv) + g.atk)],
    armor: 1 + (depth >> 1) + C.armor + g.armor, heal: Math.round((6 + depth * 3) * lv) + g.heal, crit: 0.06 + g.crit / 100, speed: 100 + g.haste };
}
// Werte aller vollständigen Sets (wie beim Helden), Schlüssel wie bei itemStats
function compSetStats() {
  const p = RUN && RUN.player, out = {};
  if (!p) return out;
  for (const id of p.activeSets || []) for (const [k, v] of Object.entries(setStats(id, setLevel(p, id)))) { const key = k === 'spellpow' ? 'spell' : k; out[key] = (out[key] || 0) + v; }
  return out;
}

// ---------------------------------------------------------------- Ausrüstung der Gefährten
// Alle Werte des Gegenstands zählen (Grund-, Zusatzwerte, Edelstein) – je nach Rolle unterschiedlich –, dazu passt die Art
// des Gegenstands mehr oder weniger gut zur Rolle (COMP_FIT: Faktor auf den ganzen Bonus).
const COMP_FIT = {
  tank: { plate: 1.25, mail: 1.1, leather: 0.9, cloth: 0.7, melee: 1.1, caster: 0.7, ranged: 0.8, trinket: 1 },
  dps:  { plate: 0.7, mail: 0.85, leather: 1, cloth: 1.25, melee: 0.7, caster: 1.25, ranged: 0.8, trinket: 1 },
  heal: { plate: 0.7, mail: 0.85, leather: 1, cloth: 1.25, melee: 0.8, caster: 1.2, ranged: 0.8, trinket: 1 },
};
const FIT_KINDS = ['plate', 'mail', 'leather', 'cloth'];   // Rüstungsarten (ITEM_KIND) – Schildhand-Teile tragen Gefährten nicht
// Art eines Gegenstands für die Passung: Rüstungsart, Schildhand-Art, Nah-/Zauber-/Fernkampfwaffe oder Schmuck
function compGearKind(item) {
  if (item.slot === 'trinket') return 'trinket';
  const k = ITEM_KIND[item.type];
  if (item.slot === 'weapon') return isRangedKind(k) ? 'ranged' : item.base.spell ? 'caster' : 'melee';
  return FIT_KINDS.includes(k) ? k : 'trinket';
}
const compFit = (type, item) => COMP_FIT[type][compGearKind(item)] || 1;

// Was ein Gegenstand einem Gefährten dieser Rolle bringt: { hp, atk, armor, heal, crit, haste } (ganze Zahlen, Krit/Tempo in %,
// aus den Wertungen umgerechnet)
function compGearBonus(type, item) {
  if (!item) return { hp: 0, atk: 0, armor: 0, heal: 0, crit: 0, haste: 0 };
  return compStatsBonus(type, itemStats(item), compFit(type, item));
}
// Dasselbe für eine Sammlung von Werten (s, Schlüssel wie bei itemStats) mit Passung fit
// Wertungen (Krit, Tempo, Vielseitigkeit) zählen in Prozentpunkten auf der Stufe des Helden
function compStatsBonus(type, s, fit) {
  const lvl = RUN && RUN.player ? RUN.player.level : 1;
  const v = k => (RATING_KEYS.includes(k) ? ratingToPct(k, s[k], lvl) * 100 : s[k] || 0), vers = 1 + v('vers') / 100;
  let hp, atk, armor, heal = 0;
  if (type === 'tank') {
    hp = v('sta') * 2.5 + v('hp'); atk = v('atkHi') * 0.5 + v('ap') / AP_PER_DMG + v('str') / 2; armor = v('armor');
  } else if (type === 'dps') {
    hp = v('sta') * 1.5; atk = v('spell') * 0.7 + v('int') / 2 + v('atkHi') / 4; armor = v('armor');
  } else {
    hp = v('sta') * 2; atk = v('spell') / 3; armor = v('armor'); heal = v('spell') + (v('int') + v('spi')) / 2;
  }
  const r = x => Math.round(x * fit);
  return { hp: r(hp * vers), atk: r(atk * vers), armor: r(armor), heal: r(heal * vers), crit: r(v('crit')), haste: r(v('haste')) };
}

function makeCompanion(type, x, y) {
  const C = COMPANIONS[type], s = companionStats(type), baseName = RUN.rng.pick(HERO_NAMES);
  return {
    id: RUN.nextId++, kind: 'ally', comp: type, faction: 'hero', baseName, name: `${baseName} (${C.name})`, glyph: '@', color: C.color,
    x, y, hp: s.maxHp, maxHp: s.maxHp, atk: s.atk, armor: s.armor, healAmt: s.heal, speed: s.speed, crit: s.crit,
    energy: 0, effects: [], data: {}, regenAcc: 0, depth: RUN.depth, lvl: 1, xp: 0, gear: emptyCompGear(), burstCd: 0,
  };
}

// Werte neu berechnen (Ebene, Stufe, Ausrüstung); gewonnene maximale Gesundheit wird gleich mitgeheilt
function refreshCompanion(a) {
  const s = companionStats(a.comp, RUN.depth, a);
  a.hp = Math.max(1, a.hp + s.maxHp - a.maxHp);
  Object.assign(a, { maxHp: s.maxHp, atk: s.atk, armor: s.armor, healAmt: s.heal, crit: s.crit, speed: s.speed, depth: RUN.depth });
}
const scaleCompanion = a => { if (a.depth !== RUN.depth) refreshCompanion(a); };

// Gefährten lernen mit: die Hälfte der Erfahrung jedes Sieges, bis Stufe 10
const compXpNeeded = lvl => 30 + lvl * 40;
function companionXp(xp) {
  const a = RUN.ally;
  if (!a || !a.comp || a.hp <= 0 || (a.lvl || 1) >= COMP_MAX_LVL) return;
  a.lvl = a.lvl || 1;
  a.xp = (a.xp || 0) + xp * 0.5;
  while (a.lvl < COMP_MAX_LVL && a.xp >= compXpNeeded(a.lvl)) {
    a.xp -= compXpNeeded(a.lvl);
    a.lvl++;
    refreshCompanion(a);
    log(T`${a.name} erreicht Stufe ${a.lvl}!`, 'epic');
    floater(a, T`Stufe ${a.lvl}`, a.color, true);
  }
}

// Gegenstand aus den Taschen an den Gefährten geben – auf seinen Platz; der alte dort kommt zurück in die Taschen
function giveCompanionGear(bagIdx) {
  const r = RUN, p = r.player, a = r.ally, it = p.bag[bagIdx];
  if (!a || !a.comp || !it) return;
  const g = compGear(a), s = compSlotOf(it);
  if (!s) return;   // Schildhand und Erbstücke nicht
  p.bag.splice(bagIdx, 1);
  if (g[s]) p.bag.push(g[s]);
  g[s] = it;
  refreshSets(p);   // geteilte Sets (Held + Gefährte)
  refreshCompanion(a);
  log(T`${a.name} trägt jetzt [${it.name}].`, 'info');
}

// Ausrüstung eines Platzes des Gefährten zurück in die Taschen · Fehlertext oder null
function takeCompanionGear(slot) {
  const r = RUN, p = r.player, a = r.ally;
  const g = a && a.comp ? compGear(a) : null, it = g && g[slot];
  if (!it) return null;
  if (bagFull(p)) return T('Eure Taschen sind voll.');
  p.bag.push(it);
  g[slot] = null;
  log(T`${a.name} gibt Euch [${it.name}] zurück.`, 'info');
  refreshSets(p);
  refreshCompanion(a);
  return null;
}

// Was ein Gegenstand dem Gefährten bringt (gegenüber dem Gegenstand auf demselben Platz): { hp, atk, armor, heal, crit, haste } – Krit/Tempo in %
// empty: statt item den Platz leeren (Wert des getragenen Gegenstands gegenüber „nichts“)
function companionGain(a, item, empty = false) {
  const s = compSlotOf(item), now = companionStats(a.comp, RUN.depth, a);
  const next = companionStats(a.comp, RUN.depth, { ...a, gear: { ...compGear(a), [s]: empty ? null : item } });
  return empty ? companionDiff(now, next, a) : companionDiff(next, now, a);   // Getragenes: jetzt − ohne
}
const companionDiff = (hi, lo, a) => ({ hp: hi.maxHp - lo.maxHp, atk: hi.atk[1] - lo.atk[1], armor: hi.armor - lo.armor, heal: a.comp === 'heal' ? hi.heal - lo.heal : 0,
  crit: Math.round((hi.crit - lo.crit) * 100), haste: hi.speed - lo.speed });
// Grober Gesamtwert einer Veränderung (für die Markierung „besser für den Gefährten“)
const compGainScore = g => g.hp / 4 + g.atk + g.armor + g.heal + g.crit + g.haste;

// Befehl „Jetzt!“: Sonderfähigkeit des Gefährten, danach 10 Runden Pause
const COMP_BURST_CD = 10;
const COMP_BURSTS = {
  tank: 'Schildwall: 4 Runden lang −50% erlittener Schaden; Gegner in der Nähe greifen ihn an.',
  dps:  'Eislanze: ein mächtiger Frostzauber auf Euer Ziel, der es verlangsamt.',
  heal: 'Heilende Hymne: heilt Euch und alle Begleiter kräftig.',
};
function companionBurst(a) {
  const r = RUN, p = r.player;
  if (!a || !a.comp || a.hp <= 0) return;
  if (hasEffect(p, 'stun')) return UI.error(T('Ihr seid betäubt!'));
  if (a.burstCd > 0) return UI.error(a.burstCd === 1 ? T`${a.name} braucht noch 1 Runde.` : T`${a.name} braucht noch ${a.burstCd} Runden.`);
  if (a.comp === 'tank') {
    addEffect(a, fx('shieldwall', { turns: 4 }));
    for (const e of enemies()) if (cheb(e, a) <= 3) { e.aware = true; e.taunted = a.id; }
    log(T`${a.name} hebt den Schild und fordert alle heraus!`, 'heal');
  } else if (a.comp === 'dps') {
    const t = r.target;
    if (!t || t.hp <= 0 || !canSee(t) || cheb(t, a) > 7) return UI.error(T('Kein Ziel in Reichweite des Gefährten.'));
    flashLine(a, t, '#9fe0ff');
    dealDamage(a, t, a.atk[1] * 2.5, { ability: T('Eislanze'), color: '#9fe0ff' });
    if (t.hp > 0) addEffect(t, fx('slow', { turns: 3 }));
  } else {
    for (const x of [p, ...allies().filter(h => h.kind !== 'totem')]) heal(x, a.healAmt * 2, T('Heilende Hymne'));   // Totems heilt nichts
  }
  a.burstCd = compBurstCd(a) + 1;   // endTurn zählt gleich eine Runde ab (wie bei Euren Fähigkeiten)
  endTurn();
}
// Abklingzeit der Sonderfähigkeit: Sanduhr −3, Herz des Sturms −2 (legendär am Gefährten)
const compBurstCd = a => COMP_BURST_CD - (legendOn(a, 'hourglass') ? 3 : 0) - (legendOn(a, 'tempest') ? 2 : 0);

// ---------------------------------------------------------------- Legendäres am Gefährten
// Eigener direkter Treffer: Blutstein (heilt 8%), Winterbiss (verlangsamt), Sturmrufer (springt mit 50% über)
function compLegendHit(a, t, dmg) {
  if (dmg > 0 && legendOn(a, 'bloodstone')) heal(a, dmg * 0.08, '', true);
  if (t.hp > 0 && legendOn(a, 'winterbite')) addEffect(t, fx('slow', { turns: 2 }));
  if (dmg > 0 && legendOn(a, 'chain')) {
    const next = visibleEnemies().find(e => e !== t && e.hp > 0 && cheb(e, t) <= 3);
    if (next) { flashLine(t.hp > 0 ? t : a, next, '#ff8000'); dealDamage(a, next, dmg * 0.5, { ability: LEGENDARIES.chain.name, flat: true, proc: true, noCrit: true, color: '#ffb060' }); }
  }
}
// Nahkampftreffer gegen den Gefährten: Dornenpanzer (40% zurück)
function compLegendHurt(a, attacker, dmg) {
  if (dmg > 0 && attacker.hp > 0 && legendOn(a, 'thornmail'))
    dealDamage(a, attacker, dmg * 0.4, { ability: LEGENDARIES.thornmail.name, flat: true, noCrit: true, proc: true, color: '#ff8000' });
}
// Jeder Sieg: Seelenernter (heilt 8%), Krone des Kriegsherrn (Sonderfähigkeit −1 Runde)
function compLegendKill() {
  const a = compOf();
  if (!a) return;
  if (legendOn(a, 'reaper')) heal(a, a.maxHp * 0.08, '', true);
  if (legendOn(a, 'warlord') && a.burstCd > 0) a.burstCd--;
}

// Der bisherige Begleiter (Gefährte oder Söldner) zieht weiter – seine Ausrüstung bekommt Ihr zurück (volle Taschen: am Boden)
function dismissAlly(msg = T('zieht weiter – ein neuer Begleiter schließt sich Euch an.')) {
  const r = RUN, p = r.player, a = r.ally;
  if (!a || a.hp <= 0) return;
  log(`${a.name} ${msg}`, 'info');
  for (const it of compItems(a)) {
    if (!bagFull(p)) p.bag.push(it);
    else { r.items.push({ type: 'gear', item: it, x: p.x, y: p.y }); log(T`[${it.name}] bleibt liegen – Taschen voll.`, 'loot'); }
  }
  r.entities = r.entities.filter(x => x !== a);
  r.ally = null;
  refreshSets(p);
}

function tavernRecruit(npc, type) {
  const r = RUN, p = r.player, price = recruitPrice();
  if (npc.recruited) return T('Hier ist niemand mehr, der sich Euch anschließen will.');
  if (pactOn('ancestors')) return T('Niemand will sich Euch anschließen (Ahnenruf).');
  if (p.gold < price) return T('Ihr habt nicht genug Gold.');
  const pos = freeAdjacent(p);
  if (!pos) return T('Kein Platz für Euren Gefährten.');
  spendGold(price);   // zählt für „Guter Kunde“
  // Ein hergebrachter Gefangener bleibt in der Taverne – das zählt als Abliefern (Truhe und Erfahrung)
  if (escortHere(npc)) deliverPrisoner(npc);
  dismissAlly();
  const c = makeCompanion(type, pos.x, pos.y);
  r.entities.push(c);
  r.ally = c;
  npc.recruited = true;
  r.stats.recruits = (r.stats.recruits || 0) + 1;
  log(T`${c.name} schließt sich Euch an (${price} Gold)!`, 'epic');
  chronicle(T`Gefährte angeworben: ${c.name}`, c.color, 'ally');
  floater(c, COMPANIONS[type].role, c.color, true);
  refreshSets(p);   // geteilte Sets des alten Gefährten enden
  return null;
}

// ---------------------------------------------------------------- Fischer
// Angelt Truhen aus seinem Teich (npc.pool: Seltenheitsstufen, ohne Zurücklegen) – jeder Wurf kostet mehr
const FISHER_MARKUP = 1.18;
const fisherPrice = npc => discounted(Math.round((8 + 4 * RUN.depth) * FISHER_MARKUP ** (npc.uses || 0)));
// Chance der Truhenart tier beim nächsten Wurf
const fisherChance = (npc, tier) => (npc.pool.length ? npc.pool.filter(t => t === tier).length / npc.pool.length : 0);
// Ein Wurf: zieht eine Truhe aus dem Teich und öffnet sie neben dem Helden · Fehlertext oder null
function fisherCast(npc) {
  const r = RUN, p = r.player, price = fisherPrice(npc);
  if (!npc.pool.length) return T('Der Teich ist leergefischt.');
  if (p.gold < price) return T('Ihr habt nicht genug Gold.');
  spendGold(price);   // zählt für „Guter Kunde“
  const tier = npc.pool.splice(r.rng.int(0, npc.pool.length - 1), 1)[0];
  npc.uses = (npc.uses || 0) + 1;
  npc.last = tier;
  log(T`${npc.name} zieht eine ${CHESTS[tier].name} an Land! (${price} Gold)`, 'r' + Math.min(4, tier + 1));
  const before = new Set(r.items);
  openChest({ type: 'chest', tier, x: p.x, y: p.y }, { fished: true });
  for (const i of r.items) if (!before.has(i)) i.fished = npc.id;   // was nicht in die Taschen passte, liegt jetzt am Boden
  return null;
}
// Vom Fischer Geangeltes, das noch am Boden liegt (Taschen waren voll) – Anzeige im Fenster
const fisherLeftovers = npc => RUN.items.filter(i => i.fished === npc.id).length;

// Befreiten Gefangenen in der Taverne abliefern: er bleibt dort, dafür gibt es eine wertvolle Truhe und Erfahrung
const ESCORT_RANGE = 3;
const escortXp = () => Math.round(20 + RUN.depth * 15);
const escortHere = npc => { const a = RUN.ally; return a && a.escort && a.hp > 0 && RUN.entities.includes(a) && cheb(a, npc) <= ESCORT_RANGE ? a : null; };

function deliverPrisoner(npc) {
  const r = RUN, p = r.player, a = escortHere(npc);
  if (!a) return T('Bringt den befreiten Gefangenen mit – er muss in der Nähe der Taverne sein.');
  r.entities = r.entities.filter(x => x !== a);
  r.ally = null;
  const tier = r.rng.chance(0.3) ? 3 : 2, pos = freeAdjacent(p) || { x: p.x, y: p.y };
  placeChest(pos, tier);
  r.stats.delivered = (r.stats.delivered || 0) + 1;
  const xp = scaledXp(escortXp());
  log(T`${a.name} ist in Sicherheit! ${npc.name} dankt Euch mit einer Truhe: ${CHESTS[tier].name} (+${xp} EP).`, 'r' + (tier + 1));
  chronicle(T`${a.name} sicher zur Taverne gebracht`, '#7fc8ff', 'ally');
  floater(p, `+${xp} EP`, '#ffd100', true);
  gainXp(xp);
  return null;
}

// Fernkampfzauber von Magierin und Priester
function companionCast(m, t) {
  const C = COMPANIONS[m.comp];
  flashLine(m, t, m.comp === 'dps' ? '#9fe0ff' : '#ffe080');
  dealDamage(m, t, roll(m.atk), { ability: C.spell, color: m.comp === 'dps' ? '#9fe0ff' : '#ffe080' });
}

// Priester: den verletztesten Helden in Reichweite heilen (danach 3 Aktionen Pause); true = Zug verbraucht
function companionHeal(m) {
  if (m.healCd > 0) { m.healCd--; return false; }
  const hurt = [RUN.player, ...allies().filter(h => h.kind !== 'totem')].filter(h => h.hp > 0 && h.hp < h.maxHp * 0.6 && cheb(m, h) <= 6 && hasLos(m, h))
    .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
  if (!hurt) return false;
  m.healCd = 3;
  flashLine(m, hurt, '#80ff80');
  heal(hurt, m.healAmt, m.name);
  return true;
}

// Alle Gegenstände für die Handwerke: erst die angelegten, dann die Taschen
// (ohne Erbstücke – die sind gebunden und lassen sich nicht verändern)
const serviceItems = () => {
  const p = RUN.player;
  return [...SLOT_ORDER.map(s => p.equip[s]).filter(Boolean), ...p.bag].filter(it => !it.heirloom);
};

// ---------------------------------------------------------------- Alchemie (Handwerker)
// Verbessert Heil- oder Manatrank um einen Rang und lehrt Rezepturen (RECIPES).
// Beliebig viele Aufträge – jeder weitere beim selben Handwerker kostet mehr (npcMarkup). Alles gilt bis zum Ende des Abenteuers.

const POTION_RANK_MAX = 3, POTION_RANK_BONUS = 0.2;
const POTION_RANK_PREFIX = ['', 'Großer', 'Erstklassiger', 'Erheblicher'];   // Greater, Superior, Major
const potionRank = (type, p = RUN && RUN.player) => (p && p.potionRank && p.potionRank[type]) || 0;
// Name des eigenen Tranks mit Rang (Großer Heiltrank …)
const potionName = (type, rank = potionRank(type)) => (rank ? `${T(POTION_RANK_PREFIX[rank])} ${ITEMS[type].name}` : ITEMS[type].name);
const potionUpgradePrice = (type, npc) => discounted((90 + RUN.depth * 20) * (1 + potionRank(type)) * npcMarkup(npc));

// Rezepturen: max = Ränge · base(Ebene) = Preis des ersten Rangs (jeder weitere Rang teurer) · desc: Wirkung je Rang
const RECIPES = {
  quick:   { name: 'Schnellbrauerei', icon: 'haste', max: 2, base: d => 80 + d * 20, desc: 'Abklingzeit der Tränke −1 Runde.' },
  vials:   { name: 'Große Phiolen', icon: 'heal', max: 2, base: d => 70 + d * 15, desc: '+1 Trank je Sorte tragbar.' },
  cleanse: { name: 'Reinigende Rezeptur', icon: 'food', max: 1, base: d => 100 + d * 20, desc: 'Heiltränke beenden zusätzlich alle Schäden über Zeit und Verlangsamungen.' },
  lasting: { name: 'Beständige Elixiere', icon: 'might', max: 2, base: d => 70 + d * 15, desc: 'Elixiere und Reiseproviant halten 1 Ebene länger.' },
};
const recipeRank = (id, p = RUN && RUN.player) => (p && p.recipes && p.recipes[id]) || 0;
const recipePrice = (id, npc) => discounted(RECIPES[id].base(RUN.depth) * (1 + recipeRank(id)) * npcMarkup(npc));
// Tragelimit je Trankart (Große Phiolen)
const potionMax = (p = RUN && RUN.player) => POTION_MAX + recipeRank('vials', p);
// Dauer von Elixieren und Proviant in Ebenen (Beständige Elixiere)
const elixirFloors = () => 1 + recipeRank('lasting');

// Fehlertext oder null
function alchemistRecipe(npc, id) {
  const r = RUN, p = r.player, R = RECIPES[id], price = recipePrice(id, npc);
  if (recipeRank(id) >= R.max) return T('Diese Rezeptur beherrscht Ihr bereits vollständig.');
  if (p.gold < price) return T('Ihr habt nicht genug Gold.');
  spendGold(price);   // zählt für „Guter Kunde“
  p.recipes = p.recipes || {};
  p.recipes[id] = recipeRank(id) + 1;
  npc.uses = (npc.uses || 0) + 1;
  log(T`${npc.name} lehrt Euch eine Rezeptur: ${R.name}${R.max > 1 ? T` (Rang ${p.recipes[id]})` : ''} (${price} Gold).`, 'info');
  floater(p, R.name, '#60d080', true);
  return null;
}

// Fehlertext oder null
function alchemistUpgrade(npc, type) {
  const r = RUN, p = r.player, price = potionUpgradePrice(type, npc);
  if (potionRank(type) >= POTION_RANK_MAX) return T('Dieser Trank hat bereits den höchsten Rang.');
  if (p.gold < price) return T('Ihr habt nicht genug Gold.');
  spendGold(price);   // zählt für „Guter Kunde“
  p.potionRank = p.potionRank || { heal: 0, mana: 0 };
  p.potionRank[type] = potionRank(type) + 1;
  r.stats.potionRank = Math.max(r.stats.potionRank || 0, p.potionRank[type]);
  npc.uses = (npc.uses || 0) + 1;
  log(T`${npc.name} verfeinert Eure Rezeptur: Ihr braut nun [${potionName(type)}] (${price} Gold).`, 'info');
  floater(p, potionName(type), ITEMS[type].color, true);
  return null;
}

// ---------------------------------------------------------------- Handwerker: Juwelierskunst
// Edelsteine gehören wie Verzauberungen zum Ausrüstungsplatz (alle außer der Waffe): p.slotGem[slot] = { id, sub, ilvl }.
// Der Juwelier setzt einen zufälligen Stein ein (neu würfeln behält die Gegenstandsstufe) und wertet ihn auf (+3 Gegenstandsstufe).
// Werte immer als Punkte (Attribute, Rüstung, Angriffskraft, Zaubermacht, Wertungen). Ein Stein trägt einen Wert (id) oder
// zwei (id + sub, je ein etwas kleinerer Anteil): z. B. „Scharfer Blutrubin“ = Stärke + Kritische Trefferwertung.
// stat: Schlüssel wie bei den Zusatzwerten (AFFIXES) · g: Geschlecht für das Beiwort · adj: Beiwort, wenn der Wert der zweite ist
const GEMS = {
  ruby:     { stat: 'str', name: 'Blutrubin', color: '#ff4050', adj: ['Kräftig', 'Strong'] },
  topaz:    { stat: 'agi', name: 'Sonnentopas', color: '#ffb040', adj: ['Wendig', 'Agile'] },
  sapphire: { stat: 'int', name: 'Azursaphir', color: '#4a8aff', adj: ['Weis', 'Wise'] },
  emerald:  { stat: 'sta', name: 'Smaragd', color: '#40d070', adj: ['Robust', 'Sturdy'] },
  moon:     { stat: 'spi', name: 'Mondstein', color: '#d8e8ff', adj: ['Klar', 'Clear'] },
  onyx:     { stat: 'armor', name: 'Onyx', color: '#9090a0', adj: ['Hart', 'Hard'] },
  jasper:   { stat: 'ap', name: 'Feuerjaspis', color: '#ff7040', adj: ['Wuchtig', 'Heavy'] },
  star:     { stat: 'spellpow', name: 'Sternsaphir', color: '#80a0ff', adj: ['Funkelnd', 'Sparkling'] },
  diamond:  { stat: 'crit', name: 'Diamant', color: '#f0f8ff', adj: ['Scharf', 'Keen'] },
  citrine:  { stat: 'haste', name: 'Zitrin', color: '#ffe060', adj: ['Flink', 'Quick'] },
  amethyst: { stat: 'vers', name: 'Amethyst', color: '#c070ff', adj: ['Vielseitig', 'Versatile'] },
  pearl:    { stat: 'dodge', name: 'Schattenperle', color: '#a0a0d0', adj: ['Gewandt', 'Nimble'], g: 'f' },
};
const GEM_SINGLE = 0.65, GEM_DOUBLE = 0.45, GEM_DOUBLE_CHANCE = 0.35, GEM_UP_ILVL = 3;
const gemSlots = () => SLOT_ORDER.filter(s => s !== 'weapon');
const slotGem = (slot, p = RUN && RUN.player) => (p && p.slotGem && p.slotGem[slot]) || null;
// Ein Wert eines Steins: wie ein Zusatzwert dieser Gegenstandsstufe, verkleinert
const gemStatValue = (id, ilvl, two) => Math.max(1, Math.round(AFFIXES[GEMS[id].stat].base(ilvl) * (two ? GEM_DOUBLE : GEM_SINGLE)));
// Werte eines Steins { str: 9, crit: 4 } (Schlüssel wie bei itemStats – Zaubermacht als „spell“)
function gemStats(g) {
  const out = {}, key = id => (GEMS[id].stat === 'spellpow' ? 'spell' : GEMS[id].stat);
  out[key(g.id)] = gemStatValue(g.id, g.ilvl, !!g.sub);
  if (g.sub) out[key(g.sub)] = (out[key(g.sub)] || 0) + gemStatValue(g.sub, g.ilvl, true);
  return out;
}
// Name: Beiwort des zweiten Werts + Hauptstein („Scharfer Blutrubin“, „Scharfe Schattenperle“)
function gemName(g) {
  const G = GEMS[g.id];
  if (!g.sub) return G.name;
  const en = Settings.lang === 'en', a = GEMS[g.sub].adj;
  return en ? `${a[1]} ${G.name}` : `${a[0]}${G.g === 'f' ? 'e' : 'er'} ${G.name}`;
}
const gemText = g => `${gemName(g)}: ${Object.entries(gemStats(g)).map(([k, v]) => '+' + statLabel(k === 'spell' ? 'spellpow' : k, v)).join(', ')}`;
// Würfeln: Werte, die der Klasse nichts bringen, seltener (wie bei Zusatzwerten) – reine Zauber-/Nahkampfwerte nur, wo erlaubt
function rollGem(p, ilvl, not = null) {
  const rng = RUN.rng, ids = Object.keys(GEMS).filter(id => affixAllowed(GEMS[id].stat, R_EPIC, p));
  const w = id => (offAttr(p.cls, GEMS[id].stat) ? OFF_ATTR_W : 1);
  for (let tries = 0; tries < 20; tries++) {
    const id = rng.weighted(ids, w);
    const sub = rng.chance(GEM_DOUBLE_CHANCE) ? rng.weighted(ids.filter(x => x !== id), w) : null;
    if (!not || not.id !== id || (not.sub || null) !== sub) return { id, sub, ilvl };
  }
  return { id: ids[0], sub: null, ilvl };
}
// Preise je Platz: Einsetzen/Neu würfeln und Aufwerten werden mit jedem Auftrag auf diesem Platz teurer (ganzer Lauf)
const socketPrice = slot => discounted((110 + RUN.depth * 15) * SERVICE_MARKUP ** slotRolls('gemRolls', slot));
const gemUpgradePrice = slot => { const g = slotGem(slot); return discounted((40 + (g ? g.ilvl : RUN.depth) * 8 + RUN.depth * 12) * SERVICE_MARKUP ** slotRolls('gemUps', slot)); };

// Werte aller Steine wie Set-Werte anrechnen (nur die Änderung)
function refreshGems(p) {
  const want = {};
  for (const s of gemSlots()) { const g = slotGem(s, p); if (g) for (const [k, v] of Object.entries(gemStats(g))) want[k] = (want[k] || 0) + v; }
  const had = p.gemBonus || {}, keys = new Set([...Object.keys(had), ...Object.keys(want)]);
  if ([...keys].every(k => (had[k] || 0) === (want[k] || 0))) return;
  applyItem(p, { base: had, affixes: [] }, -1, 'gem');
  applyItem(p, { base: want, affixes: [] }, 1, 'gem');
  p.gemBonus = want;
}

// Stein einsetzen bzw. neu würfeln (gleiche Gegenstandsstufe, anderer Stein)
function jewelerSocket(npc, slot) {
  const r = RUN, p = r.player, price = socketPrice(slot), cur = slotGem(slot);
  if (slot === 'weapon') return T('In Waffen lassen sich keine Edelsteine einsetzen.');
  if (p.gold < price) return T('Ihr habt nicht genug Gold.');
  spendGold(price);   // zählt für „Guter Kunde“
  const g = rollGem(p, cur ? cur.ilvl : r.depth + 1, cur);
  p.slotGem = p.slotGem || {};
  p.slotGem[slot] = g;
  p.gemRolls = p.gemRolls || {};
  p.gemRolls[slot] = slotRolls('gemRolls', slot) + 1;
  refreshGems(p);
  Codex.find('gems', g.id);
  if (g.sub) Codex.find('gems', g.sub);
  r.stats.gems = (r.stats.gems || 0) + 1;
  log(T`${npc.name} setzt in ${SLOTS[slot].name} ein: ${gemText(g)} (${price} Gold).`, 'info');
  floater(p, gemName(g), GEMS[g.id].color, true);
  return null;
}

// Stein aufwerten: Gegenstandsstufe +3
function jewelerUpgrade(npc, slot) {
  const r = RUN, p = r.player, g = slotGem(slot), price = gemUpgradePrice(slot);
  if (!g) return T('Auf diesem Platz sitzt noch kein Edelstein.');
  if (p.gold < price) return T('Ihr habt nicht genug Gold.');
  spendGold(price);   // zählt für „Guter Kunde“
  g.ilvl += GEM_UP_ILVL;
  p.gemUps = p.gemUps || {};
  p.gemUps[slot] = slotRolls('gemUps', slot) + 1;
  refreshGems(p);
  log(T`${npc.name} wertet ${gemName(g)} auf (Gegenstandsstufe ${g.ilvl}, ${price} Gold).`, 'info');
  floater(p, gemName(g), GEMS[g.id].color, true);
  return null;
}

// Schmuck herstellen (jedes weitere Stück teurer): Art mit festem Schwerpunkt, drei Seltenheiten wie bei der Schmiedekunst
const JEWELRY = [
  { noun: TRINKETS[0], focus: p => GEAR[p.cls.id].main[0] },   // Ring: Hauptattribut der Klasse
  { noun: TRINKETS[1], focus: () => 'sta' },                    // Amulett: Ausdauer
  { noun: TRINKETS[2], focus: () => 'crit' },                   // Talisman: kritische Trefferchance
];

function jewelerCraft(npc, kind, tier) {
  const r = RUN, p = r.player, price = craftPrice(tier, npc), J = JEWELRY[kind];
  if (p.gold < price) return T('Ihr habt nicht genug Gold.');
  if (bagFull(p)) return T('Eure Taschen sind voll.');
  const item = genItem(r.depth + 1, 0, { slot: 'trinket', rarity: CRAFT_TIERS[tier].rarity, noun: J.noun, affix: J.focus(p) });
  spendGold(price);   // zählt für „Guter Kunde“
  p.bag.push(item);
  Codex.findItem(item);
  if (item.rarity === R_EPIC) { r.stats.epicItems++; r.stats.craftedEpic = (r.stats.craftedEpic || 0) + 1; }
  r.stats.crafted++;
  npc.crafts = (npc.crafts || 0) + 1;
  log(T`${npc.name} fertigt [${item.name}] (${price} Gold).`, 'r' + item.rarity);
  return null;
}
