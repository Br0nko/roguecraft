'use strict';
// Spielstände älterer Versionen auf den heutigen Stand bringen – gesammelt an einer Stelle.
// Reihenfolge in index.html: direkt nach items.js (Codex.load in codex.js migriert schon beim Laden die besonderen Funde).
// Weitere Umstellungen bleiben bei ihren Daten, weil sie dort auch im Spiel gebraucht werden:
//   heroMigrate / keyMigrate (specs.js), Erfolge und Verlauf (meta.js), Quest-Vorlagen (quests.js), Affixe der Abenteuer (modes.js)

// ---------------------------------------------------------------- Gegenstände

// Zusatzwerte aus der Zeit vor den Attributen (Gesundheit, Waffenschaden, Zaubermacht, Mana) in heutige Werte umrechnen.
// Betrifft nur noch die besonderen Funde (und einmalig das frühere Lager); Spielstände dieser Zeit sind ohnehin ungültig.
function migrateLegacyAffixes(item) {
  if (!item || !item.affixes) return item;
  const b = item.base, add = (k, v) => { b[k] = (b[k] || 0) + v; };
  // Lebensraub, Dornen, Gesundheit pro Sieg → Tempo bzw. Vielseitigkeit (Wert neu nach Stufe und Seltenheit)
  for (const a of item.affixes) if (LEGACY_AFFIX[a.id]) {
    a.id = LEGACY_AFFIX[a.id];
    a.v = Math.max(1, Math.round(AFFIXES[a.id].base(item.ilvl) * RARITIES[item.rarity].mult));
  }
  const seen = {};
  item.affixes = item.affixes.filter(a => (seen[a.id] ? (seen[a.id].v += a.v, false) : (seen[a.id] = a, true)));
  item.affixes = item.affixes.filter(a => {
    if (a.id === 'hp') add('sta', Math.max(1, Math.round(a.v / 2)));
    else if (a.id === 'dmg') { add('atkLo', a.v); add('atkHi', a.v); }
    else if (a.id === 'spell') add('spell', a.v);
    else if (a.id === 'res') add('int', Math.max(1, Math.round(a.v / 2)));
    else return true;
    return false;
  });
  return item;
}

// Geladener Spielstand: alte Zusatzwerte an Ausrüstung und in den Taschen umwandeln – angelegte Teile werden dafür
// mit ihren alten Werten abgezogen (Lebensraub, Dornen, Gesundheit pro Sieg) und mit den neuen wieder angelegt
function migrateEquipped(p) {
  for (const it of p.bag) migrateLegacyAffixes(it);
  for (const s of SLOT_ORDER) {
    const it = p.equip[s];
    if (!it || !it.affixes.some(a => LEGACY_AFFIX[a.id])) continue;
    for (const a of it.affixes) {
      if (a.id === 'lifesteal') p.lifesteal = Math.max(0, (p.lifesteal || 0) - a.v / 100);
      if (a.id === 'thorns') p.thorns = Math.max(0, (p.thorns || 0) - a.v);
      if (a.id === 'victory') p.victory = Math.max(0, (p.victory || 0) - a.v);
    }
    const before = {};
    for (const a of it.affixes) if (!LEGACY_AFFIX[a.id]) before[a.id] = (before[a.id] || 0) + a.v;
    migrateLegacyAffixes(it);
    // nur den neu entstandenen Anteil anlegen (der Rest ist schon verrechnet)
    const fresh = { ...it, base: {}, affixes: it.affixes.map(a => ({ id: a.id, v: a.v - (before[a.id] || 0) })).filter(a => a.v > 0) };
    applyItem(p, fresh, 1, s);
    it.name = nameItem(it);
  }
}

// ---------------------------------------------------------------- Laufender Run (aus deserializeRun in save.js)

function migrateRun(r) {
  const player = r.player, entities = r.entities;
  migrateEquipped(player);
  // Ältere Stände: Schreinsegen als reine id (fester Grundwert), Schmied/Juwelier mit Einmal-Merker
  player.blessings = (player.blessings || []).map(b => (typeof b === 'string' ? { id: b, v: BLESSINGS[b] ? BLESSINGS[b].base : 0 } : b));
  for (const e of entities) {
    if (e.role === 'smith' && e.uses === undefined) e.uses = e.used ? 1 : 0;
    if (e.role === 'jeweler' && e.crafts === undefined) e.crafts = e.crafted ? 1 : 0;
    if (e.role === 'alchemist' && e.uses === undefined) e.uses = e.upgraded ? 1 : 0;
    // Schmied, Verzauberer, Alchemist und Juwelier sind im Handwerker aufgegangen: Auftragszähler übernehmen
    if (ARTISAN_TRADES.includes(e.role)) {
      const trades = makeTrades(e.baseName || e.name);
      trades[e.role].uses = e.uses || 0; trades[e.role].crafts = e.crafts || 0;
      Object.assign(e, { role: 'artisan', trades, glyph: NPC_TYPES.artisan.glyph, color: NPC_TYPES.artisan.color });
      delete e.uses; delete e.crafts; delete e.stock;
    }
    // Geänderte Kartenzeichen (Verzauberer V, Bosse mit eigenen Symbolen): immer das aktuelle Zeichen
    if (e.kind === 'npc' && NPC_TYPES[e.role]) e.glyph = NPC_TYPES[e.role].glyph;
    if (e.kind === 'npc' && NPC_NAMES[e.role] && !e.baseName) { e.baseName = NPC_NAMES[e.role][e.id % NPC_NAMES[e.role].length]; e.name = e.baseName; }   // ältere Stände: Eigenname
    if (e.miniboss && e.data) { const m = Object.values(MINIBOSSES).find(x => x.key === e.data.key); if (m) e.glyph = m.glyph; }
    if (e.boss && e.data) { const b = BOSSES.find(x => (x.key && x.key === e.data.key) || x.name === e.data.name); if (b) e.glyph = b.glyph; }
  }
  player.bagSize = Math.min(BAG_MAX, player.bagSize || BAG_SIZE);
  // Reiseproviant hieß als Effekt „Satt“ – jetzt „Proviant“ (Satt bleibt der Taverne vorbehalten)
  for (const f of player.effects || []) if (f.id === 'food') f.name = 'Proviant';
  // Entfernte Talente (z. B. „Schnelle Schüsse“, jetzt Teil von „Betäubender Schuss“): ersetzen bzw. streichen – sonst fehlte TALENTS[id]
  if (player.talents.hu_conc) { delete player.talents.hu_conc; player.talents.concuss2 = Math.max(1, player.talents.concuss2 || 0); }
  // Doppelte Talente zusammengelegt: Ränge gehen auf das gleichwertige über (bis zu dessen Höchstrang; die Werte bleiben, wie sie sind)
  const MERGED = { r_evis: 'ruthless', natpower: 'primal', divstrength: 'primal', hu_agility: 'primal',
    devotion: 'g_steadfast', hardening: 'g_steadfast', sh_earth: 'g_steadfast', g_warlore: 'veteran',
    eagle: 'pathfinder' };   // Adlerauge ging in Pfadfinder auf (+1 Sichtweite je Rang)
  for (const [old, now] of Object.entries(MERGED)) if (player.talents[old]) {
    player.talents[now] = Math.min(TALENTS[now].max, (player.talents[now] || 0) + player.talents[old]);
    delete player.talents[old];
  }
  for (const id of Object.keys(player.talents)) if (!TALENTS[id]) delete player.talents[id];
  heroMigrate(player);   // Heldentalente ab Stufe 20 nachreichen
  keyMigrate(player);   // Schlüsselstufen aus erlernten Schlüsseltalenten ableiten
  // Meucheln gibt jetzt kritische Trefferchance statt Ausweichen: ältere Stände umrechnen (sonst stimmte das Ablegen beim Wechsel nicht)
  if (player.spec === 'assassin' && !player.assaCrit) { player.dodge -= 0.06; player.crit += 0.06; }
  player.assaCrit = true;
  if (player.spec === 'feral') refreshAttrs(player);   // Katzen-Bonus nur in Gestalt (ältere Stände)
  // Wildheit: Feld 5 ist jetzt die Katzengestalt (vorher Krallenhieb) – auch in der Zusatzleiste
  if (player.spec === 'feral' && !player.feralBar) player.hotbar = (player.hotbar || []).map(s => (s && s.kind === 'ability' && s.id === 'maul' && !(player.effects || []).some(f => f.id === 'catform') ? { kind: 'ability', id: 'catform' } : s));
  player.feralBar = true;   // einmalig – danach bleibt die eigene Belegung
  for (const s of SLOT_ORDER) if (player.equip[s] === undefined) player.equip[s] = null;   // neue Plätze (Hände, Füße)
  // Verzauberungen und Edelsteine gehören jetzt zum Platz: die der angelegten Teile übernehmen (Steine mit ihrer Gegenstandsstufe),
  // den alten Edelstein-Wert abziehen (er wird unten als Platz-Wert neu angerechnet) und alle Gegenstände davon befreien
  const slotMig = !player.slotMig;
  if (slotMig) {
    player.slotEnchant = player.slotEnchant || {};
    player.slotGem = player.slotGem || {};
    for (const s of SLOT_ORDER) {
      const it = player.equip[s];
      if (!it) continue;
      if (it.enchant && ENCHANTS[it.enchant] && ENCHANTS[it.enchant].slot === s && !player.slotEnchant[s]) player.slotEnchant[s] = it.enchant;
      if (it.gem && GEMS[it.gem.id]) {
        const st = GEMS[it.gem.id].stat, key = st === 'spellpow' ? 'spell' : st, v = it.gem.v || 0;
        if (RATING_KEYS.includes(key) && !player.ratings) player[key] = (player[key] || 0) - v / 100;   // noch ältere Stände: Prozent
        else applyItem(player, { base: { [key]: v }, affixes: [] }, -1, s);
        if (s !== 'weapon' && !player.slotGem[s]) player.slotGem[s] = { id: it.gem.id, sub: null, ilvl: it.ilvl };
      }
    }
    const strip = it => { if (it) { delete it.enchant; delete it.gem; } };
    SLOT_ORDER.forEach(s => strip(player.equip[s]));
    player.bag.forEach(strip);
    if (r.ally && r.ally.comp) Object.values(compGear(r.ally)).forEach(strip);
    player.slotMig = true;
  }
  // Krit, Ausweichen, Tempo, Vielseitigkeit der Ausrüstung sind jetzt Wertungen (Punkte, Umrechnung mit der Stufe):
  // den alten Prozent-Anteil der angelegten Teile und Set-Werte abziehen und als Punkte neu anrechnen
  if (!player.ratings) {
    const sum = {};
    const add = st => { for (const k of RATING_KEYS) sum[k] = (sum[k] || 0) + (st[k] || 0); };
    for (const s of SLOT_ORDER) if (player.equip[s]) add(itemStats(player.equip[s], s));
    add(player.setBonus || {});
    for (const k of RATING_KEYS) player[k] = (player[k] || 0) - (sum[k] || 0) / 100;
    player.ratings = sum; player.ratingBonus = {};
    refreshAttrs(player);
  }
  if (slotMig) { refreshGems(player); refreshAttrs(player); }   // Platz-Edelsteine anrechnen (nach den Wertungen)
  // Gefährten tragen keine Schildhand-Teile und keine Erbstücke: zurück in die Taschen (volle Taschen: auf den Boden) –
  // auch Teile auf einem ungültigen Platz (ältere Stände)
  const ally = r.ally;
  if (ally && ally.comp) for (const [slot, it] of Object.entries(compGear(ally))) {
    if (!it || (it.slot !== 'offhand' && !it.heirloom && ['weapon', 'armor', 'trinket'].includes(slot))) continue;
    if (['weapon', 'armor', 'trinket'].includes(slot)) compGear(ally)[slot] = null; else delete compGear(ally)[slot];
    if (!bagFull(player)) player.bag.push(it); else r.items.push({ type: 'gear', item: it, x: player.x, y: player.y });
    r.log.push({ text: it.heirloom ? T`${ally.baseName || ally.name} gibt Euch [${it.name}] zurück – Erbstücke sind gebunden.` : T`${ally.baseName || ally.name} gibt Euch [${it.name}] zurück – Gefährten tragen keine Schildhand.`, cls: 'info' });
  }
}
