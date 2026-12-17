'use strict';
// Kompendium, Questlog und Vermächtnis.
// (Teil der Oberfläche – früher main.js; Reihenfolge in index.html beachten: Code beim Laden nutzt nur Früheres)

// ---------------------------------------------------------------- Kompendium

const zoneOf = depth => [...ZONES].reverse().find(z => depth >= z.from);

const CODEX_TABS = [['monsters', 'Gegner'], ['talents', 'Talente'], ['items', 'Vorräte'], ['gear', 'Ausrüstung'], ['stats', 'Werte'],
  ['magic', 'Magie'], ['world', 'Welt']];

// Personen, Fallen und Quests im Reiter „Welt“ (Schlüssel für T)
const NPC_INFO = {
  merchant: 'Kauft und verkauft Tränke, Elixiere, Proviant, Schriftrollen, Ausrüstung und Taschenplätze.',
  artisan: 'Schmiedet und wertet auf, verzaubert Ausrüstungsplätze, setzt Edelsteine in Plätze ein und wertet sie auf, fertigt Schmuck und verbessert Tränke – jeder weitere Auftrag kostet mehr.',
  tavern: 'Mahlzeit, Bett und ein Gefährte zum Anwerben.',
  fisher: 'Angelt gegen Gold Truhen aus dem Teich – jeder Wurf kostet mehr, gute Truhen werden wahrscheinlicher.',
};
const TRAP_INFO = { dart: 'Schaden beim Betreten.', poison: 'Vergiftet Euch einige Runden.', alarm: 'Alarmiert alle Gegner in der Nähe.' };
const QUEST_INFO = {
  elites: 'Besiegt die Elite-Gegner der Ebene.', kills: 'Besiegt eine Anzahl Gegner auf der Ebene.', speed: 'Erreicht die Treppe in einer begrenzten Zahl von Runden.',
  chests: 'Öffnet alle Truhen der Ebene.', lantern: 'Findet die verlorene Laterne (¡) irgendwo auf der Ebene.',
};

// Symbol aus einem Zeichen (für Einträge ohne eigenes Bild)
const glyphIcon = (ch, color) => `<b class="cx-gl" style="color:${color}">${esc(ch)}</b>`;

// Einträge eines Reiters: { head, note } für Zwischenüberschriften, sonst
// { key, label, color, icon|glyph, found, uncounted, count, hint, detail() }.
// key verknüpft Einträge mit dem Spiel (Taste des Kompendiums in Tooltips), hint verrät bei Unentdecktem den Fundort.
function codexEntries(tab) {
  const d = Codex.data, rows = [];
  const info = (key, label, color, icon, glyph, detail, hint = '') => rows.push({ key, label, color, icon, glyph, found: true, uncounted: true, detail, hint });
  if (tab === 'monsters') {
    let zone = null;
    for (const m of Object.values(MONSTERS).sort((a, b) => a.minD - b.minD)) {
      const z = zoneOf(Math.min(m.minD, 99));
      if (z !== zone) { rows.push({ head: z.name }); zone = z; }
      const rec = d.monsters[m.key] || {};
      rows.push({ key: m.key, label: m.name, color: m.color, glyph: m.glyph, found: !!rec.seen, count: rec.kills, detail: () => monsterDetail(m),
        hint: m.minD >= 99 ? T('Wird von anderen Gegnern beschworen.') : T`Taucht auf Ebene ${m.minD}–${m.maxD >= 99 ? '∞' : m.maxD} auf.` });
    }
    rows.push({ head: T('Mini-Bosse'), note: T`Ebenen ohne Boss, ab Ebene 2 (${Math.round(MINIBOSS_CHANCE * 100)}%)` });
    for (const m of Object.values(MINIBOSSES)) {
      const rec = d.monsters[m.key] || {}, Z = ZONES.find(z => z.id === m.zone);
      rows.push({ key: m.key, label: m.name, color: m.color, glyph: m.glyph, found: !!rec.seen, count: rec.kills, detail: () => monsterDetail(m),
        hint: T`Mini-Boss ${Z ? Z.at : ''}.` });
    }
    rows.push({ head: T('Bosse') });
    for (const b of BOSSES) {
      const rec = d.monsters[b.key] || {};
      rows.push({ key: b.key, label: b.name, color: b.color, glyph: b.glyph, found: !!rec.seen, count: rec.kills, detail: () => monsterDetail(b),
        hint: T`Wartet auf Ebene ${b.depth}.` });
    }
  } else if (tab === 'talents') {
    // Talent-Schulen: Stufen 3/6/9 – erreicht, sobald in einem Abenteuer 3 Ränge zusammenkamen
    rows.push({ head: T('Schulen'), note: T('Ränge aus Talenten einer Schule (Schlüsseltalente doppelt) schalten auf 3, 6 und 9 Rängen Boni frei.') });
    for (const [id, S] of Object.entries(SCHOOLS)) {
      const best = (d.schools || {})[id] || 0;
      rows.push({ key: 'school:' + id, label: T(S.name), color: S.color, icon: glyphIcon('✦', S.color), found: best >= SCHOOL_TIERS[0], count: best || undefined,
        detail: () => infoDetail(T(S.name), S.color, T`Talent-Schule · bisher höchstens ${best} Ränge`, T(S.strong), glyphIcon('✦', S.color),
          S.tiers.map((x, i) => `${best >= SCHOOL_TIERS[i] ? '✓' : '·'} ${SCHOOL_TIERS[i]}: ${T(x)}`)),
        hint: T('Sammelt in einem Abenteuer 3 Ränge dieser Schule.') });
    }
    for (const group of [null, ...classOrder().map(c => c.id)]) {   // Klassen in der Reihenfolge der Heldenauswahl
      const cls = CLASSES.find(c => c.id === group);
      rows.push({ head: cls ? cls.name : T('Allgemein') });
      // Spezialisierungen zuerst – von Anfang an bekannt, zum Planen
      if (cls) for (const id of specsFor(cls)) info('spec:' + id, SPECS[id].name, cls.color, iconSvg(SPECS[id].ability, cls.color), null, () => specDetail(id));
      for (const [id, t] of Object.entries(TALENTS)) {
        if ((t.cls || null) !== group || t.hero) continue;
        const rec = d.talents[id] || {};
        const color = t.key ? KEY_COLOR : (cls ? cls.color : '#e8dcc0');
        rows.push({ key: 'talent:' + id, label: t.name, color, icon: t.key ? iconSvg('t_key') : cls ? iconSvg(CLASS_ICON[cls.id], color) : iconSvg('t_general'),
          found: !!rec.seen, count: rec.learned, detail: () => talentDetail(t, cls),
          hint: t.key ? T`Schlüsseltalent – Schlüsselwahl auf Stufe ${KEY_LEVELS[0]}, ${KEY_LEVELS[1]} und ${KEY_LEVELS[2]}.` : T('Erscheint zur Wahl beim Stufenaufstieg.') });
      }
      // Heldentalente (Stufe 20, je Spezialisierung) bzw. Heldenwege (Stufe 25, alle Klassen)
      const heroIds = Object.keys(TALENTS).filter(id => TALENTS[id].hero && (TALENTS[id].cls || null) === group);
      if (heroIds.length) rows.push({ head: cls ? `${cls.name} – ${T('Heldentalente')}` : T('Heldenwege'),
        note: cls ? T`Stufe ${heroLevelList(HERO_START)}: zwei je Spezialisierung – die verworfene Karte oder Rang II kommen später.` : T`Stufe ${heroLevelList(HERO_START + HERO_STEP)}: zwei von acht werden angeboten, gewählte Wege erreichen Rang II.` });
      for (const id of heroIds) {
        const t = TALENTS[id], rec = d.talents[id] || {};
        rows.push({ key: 'talent:' + id, label: t.name, color: HERO_COLOR, icon: talentIcon({ cls: cls || CLASSES[0] }, t), found: !!rec.seen, count: rec.learned,
          detail: () => talentDetail(t, cls),
          hint: t.spec ? T`Heldentalent – ${SPECS[t.spec].name}, ab Stufe ${HERO_START}.` : T`Heldenweg – ab Stufe ${HERO_START + HERO_STEP}.` });
      }
    }
  } else if (tab === 'items') {
    for (const [head, ids] of STACK_GROUPS) {
      const potion = ITEMS[ids[0]];
      const keep = CONSUMABLES[ids[0]] && CONSUMABLES[ids[0]].keep;
      rows.push({ head: T(head), note: potion ? T`Bis zu ${potionMax()} je Sorte, ohne Taschenplatz · gemeinsame Abklingzeit ${RUN ? potionCooldown() : 7} Runden.`
        : keep ? T('Abklingzeit in Ebenen · ohne Taschenplatz') : T`Im Gürtel – zusammen bis zu ${BELT_SIZE} Stück` });
      for (const id of ids) {
        const it = ITEMS[id] || CONSUMABLES[id];
        rows.push({ key: 'stack:' + id, label: it.name, icon: iconSvg(id), color: it.color, found: !!d.items[id], detail: () => stackDetail(id, head), hint: stackSource(it) });
      }
    }
  } else if (tab === 'magic') {
    rows.push({ head: T('Schreinsegen'), note: T`${EVENTS.shrine.name}: kostet 15% der max. Gesundheit, gilt bis zum Ende des Abenteuers, stapelbar.` });
    for (const [id, b] of Object.entries(BLESSINGS))
      rows.push({ key: 'blessing:' + id, label: b.name, color: EVENTS.shrine.color, icon: iconSvg('shrine'), found: !!d.blessings[id], count: d.blessings[id],
        detail: () => blessingDetail(id), hint: T`Zufälliger Segen am ${EVENTS.shrine.name}.` });
    rows.push({ head: T('Pakte'), note: T('Nach jedem Boss, drei zur Wahl') });
    for (const [id, P] of Object.entries(PACTS))
      rows.push({ key: 'pact:' + id, label: P.name, color: P.color, icon: iconSvg('shrine', P.color), found: (d.pacts || {})[id] !== undefined, count: (d.pacts || {})[id],
        detail: () => infoDetail(P.name, P.color, T('Pakt'), '', iconSvg('shrine', P.color), [`▲ ${P.good}`, `▼ ${P.bad}`]),
        hint: T('Wird nach einem besiegten Boss angeboten.') });
    rows.push({ head: EVENTS.well.name, note: T`Beim Trinken: ein Segen für ${MOON_FLOORS} Ebenen.` });
    for (const [id, b] of Object.entries(MOON_BOONS)) {
      const col = EVENTS.well.color, kind = T('Mondsegen');
      rows.push({ key: 'boon:' + id, label: T(b.name), color: col, icon: iconSvg('well', col), found: !!(d.boons || {})[id], count: (d.boons || {})[id],
        detail: () => infoDetail(T(b.name), col, kind, T(b.desc), iconSvg('well', col), [T`Hält ${MOON_FLOORS} Ebenen`]),
        hint: T`Zufälliger Segen beim Trinken am ${EVENTS.well.name}.` });
    }
    rows.push({ head: T('Glühkappen'), note: T('Drei Sorten je Abenteuer, Farbe zufällig · dauerhaft, stapelbar') });
    for (const [id, F] of Object.entries(SHROOM_FX)) {
      const col = F.good ? '#70d090' : '#ff6060';
      rows.push({ key: 'shroom:' + id, label: `${F.good ? '▲' : '▼'} ${T(F.name)}`, color: col, icon: iconSvg('shroom', col), found: !!(d.shrooms || {})[id], count: (d.shrooms || {})[id],
        detail: () => infoDetail(T(F.name), col, F.good ? T('Pilz (Stärkung)') : T('Pilz (Schwächung)'), T(F.desc), iconSvg('shroom', col), [T('Dauerhaft für das Abenteuer · jeder weitere Pilz dieser Sorte wirkt erneut')]),
        hint: T`Wirkung einer Glühkappe in der ${ROOM_TYPES.shrooms.name}.` });
    }
    rows.push({ head: T('Gerichte'), note: T`Taverne: zufällig beim Einkehren, hält ${DISH_FLOORS} Ebenen.` });
    for (const [id, D] of Object.entries(DISHES))
      rows.push({ key: 'dish:' + id, label: T(D.name), color: D.color, icon: iconSvg('food', D.color), found: !!(d.dishes || {})[id], count: (d.dishes || {})[id],
        detail: () => infoDetail(T(D.name), D.color, T('Gericht'), T(D.desc), iconSvg('food', D.color), [T`Hält ${DISH_FLOORS} Ebenen`]), hint: T('Gericht in der Taverne.') });
    rows.push({ head: T('Verzauberungen'), note: T('Handwerker · eine je Platz, zufällig, bleibt beim Wechsel') });
    for (const s of SLOT_ORDER) for (const id of enchantsFor(s))
      rows.push({ key: 'enchant:' + id, label: ENCHANTS[id].name, color: ENCHANTS[id].color, icon: iconSvg(SLOT_ICON[s], ENCHANTS[id].color), found: !!d.enchants[id],
        count: d.enchants[id], detail: () => enchantDetail(id), hint: T`Verzauberung für: ${SLOTS[s].name}.` });
    rows.push({ head: T('Edelsteine'), note: T('Handwerker · einer je Platz außer der Waffe, zufällig') });
    for (const [id, G] of Object.entries(GEMS))
      rows.push({ key: 'gem:' + id, label: G.name, color: G.color, icon: iconSvg('gem', G.color), found: !!(d.gems || {})[id], count: (d.gems || {})[id],
        detail: () => gemDetail(id), hint: T('Beim Handwerker einsetzen lassen.') });
  } else if (tab === 'world') {
    // Nur Begegnetes ist lesbar (Codex.data.world, gesammelt in Codex.meetWorld) – Klassen, Völker und Schwierigkeitsgrade,
    // sobald sie freigeschaltet sind. Unbekanntes erscheint als „???“ mit einem kurzen Hinweis.
    const met = key => !!(d.world || {})[key];
    const wd = (key, label, color, icon, glyph, detail, found, hint) => rows.push({ key, label, color, icon, glyph, found, detail, hint });
    rows.push({ head: T('Orte & Begegnungen') });
    for (const [id, E] of Object.entries(EVENTS)) wd('event:' + id, E.name, E.color, iconSvg(id), null, () => infoDetail(E.name, E.color, T('Ort & Begegnung'), E.desc, iconSvg(id)),
      met('event:' + id), T('Ein besonderer Ort oder eine Begegnung.'));
    // Zonen mit ihrer Regel (zones.js) – entdeckt beim ersten Betreten
    rows.push({ head: T('Zonen'), note: T('Je drei Ebenen, eigene Regel · in der Unendlichkeit zufällig, Gegner aller Zonen gemischt') });
    for (const Z of ZONES) { const R = ZONE_RULES[Z.id];
      wd('zone:' + Z.id, Z.name, Z.wall, null, '#', () => infoDetail(Z.name, Z.wall, T`Zone · Ebene ${Z.from}–${Z.from + 2}`, T`${T(R.rule)}: ${T(R.desc)}`, glyphIcon('#', Z.wall)),
        met('zone:' + Z.id), T`Zone ab Ebene ${Z.from}.`); }
    // Besondere Räume (rooms.js) – entdeckt beim ersten Betreten; Glühkappen mit allen möglichen Wirkungen
    rows.push({ head: T('Besondere Räume'), note: T('Ab Ebene 2 · getönter Boden') });
    for (const [id, R] of Object.entries(ROOM_TYPES)) wd('room:' + id, R.name, R.color, iconSvg(id === 'shrooms' ? 'shroom' : 'rooms', R.color), null,
      () => infoDetail(R.name, R.color, T('Besonderer Raum'), R.desc, iconSvg(id === 'shrooms' ? 'shroom' : 'rooms', R.color),
        id === 'shrooms' ? [T('Alle möglichen Wirkungen: Kompendium → Magie → Glühkappen.')] : []),
      met('room:' + id), R.rare ? T('Sehr selten – irgendwo in der Tiefe.') : T('Ein besonderer Raum ab Ebene 2.'));
    rows.push({ head: T('Personen') });
    for (const [id, n] of Object.entries(NPC_TYPES)) wd('npc:' + id, T(n.name), n.color, null, n.glyph, () => infoDetail(T(n.name), n.color, T('Person'), T(NPC_INFO[id]), glyphIcon(n.glyph, n.color)),
      met('npc:' + id), CAMP_ROLES.includes(id) ? T('Nach jedem Boss am Start der Ebene – oder per Ruhestein.') : T('Taucht zufällig auf den Ebenen auf.'));
    wd('npc:prisoner', T('Gefangener Söldner'), '#9a9a9a', null, '@', () => infoDetail(T('Gefangener Söldner'), '#9a9a9a', T('Person'),
      T('Befreit kämpft er an Eurer Seite – in einer Taverne abgeliefert gibt es eine Truhe und Erfahrung.'), glyphIcon('@', '#9a9a9a')),
      met('npc:prisoner'), T('Taucht zufällig auf den Ebenen auf.'));
    rows.push({ head: T('Begleittiere') });
    for (const [id, P] of Object.entries(PET_TYPES)) wd('pet:' + id, P.name, P.color, null, P.glyph, () => infoDetail(P.name, P.color,
      P.hunter ? T('Begleittier des Jägers') : T('Diener des Hexenmeisters'), P.desc, glyphIcon(P.glyph, P.color),
      [T`Gesundheit ${Math.round(P.hp * 100)}% · Schaden ${Math.round(P.atk * 100)}% · Rüstung ${P.armor} · Tempo ${P.speed}%`,
        ...(P.ability ? [`${P.ability.name}: ${P.ability.desc}`] : []), T`Treue: steigt im Abenteuer bis Stufe ${PET_MAX_LVL} auf (halbe Erfahrung jedes Sieges, +${Math.round(PET_LVL_BONUS * 100)}% Gesundheit und Schaden je Stufe).`]),
      met('pet:' + id), P.hunter ? T('Begleittier des Jägers.') : T('Diener des Hexenmeisters.'));
    // Totems des Schamanen
    rows.push({ head: T('Totems'), note: T('Schamane · eines je Art') });
    for (const id of Object.keys(TOTEM_TYPES)) { const A = ABILITIES[id], col = TOTEM_TYPES[id].color;
      wd('totem:' + id, A.name, col, iconSvg(id), null, () => infoDetail(A.name, col, T('Totem des Schamanen'), A.desc, iconSvg(id),
        [T`Hält ${TOTEM_TYPES[id].turns} Runden · Gesundheit 5 + 2 × Stufe`]), met('totem:' + id), T('Totem des Schamanen.')); }
    rows.push({ head: T('Schwierigkeitsgrade'), note: T('Freischalten: ein Sieg auf dem Grad darunter') });
    for (const id of DIFF_ORDER) { const X = DIFFICULTIES[id];
      wd('diff:' + id, X.name, X.color, null, X.short, () => infoDetail(X.name, X.color, T('Schwierigkeitsgrad'), X.desc, glyphIcon(X.short, X.color),
        [id === 'mplus' ? T`Freigeschaltet bis Stufe +${Meta.mplusMax()}` : T('Freigeschaltet')]),
        Meta.diffUnlocked(id) || met('diff:' + id), X.need ? T`Freischalten: ein Sieg auf ${DIFFICULTIES[X.need].name}` : ''); }
    rows.push({ head: T('Mythisch+-Affixe'), note: T`Ab M+-Stufe ${MPLUS_AFFIX_AT.join(', ')} kommt je ein zufälliges Affix hinzu – neu ausgewürfelt bei jedem Abenteuer, gilt auf jeder Ebene.` });
    for (const [id, A] of Object.entries(MPLUS_AFFIXES)) wd('affix:' + id, A.name, A.color, null, '✦', () => infoDetail(A.name, A.color, T('Mythisch+-Affix'), A.desc, glyphIcon('✦', A.color)),
      met('maffix:' + id), T('Erscheint in Mythisch+.'));
    rows.push({ head: T('Ebenen-Modifikatoren'), note: T('Auf jeder Ebene in Mythisch und Mythisch+ – dafür bessere Beute.') });
    for (const [id, M] of Object.entries(FLOOR_MODS)) wd('mod:' + id, M.name, M.color, null, '◆', () => infoDetail(M.name, M.color, T('Ebenen-Modifikator'), M.desc, glyphIcon('◆', M.color)),
      met('mod:' + id), T('Eigenschaft einer tieferen Ebene.'));
    rows.push({ head: T('Elite-Eigenschaften'), note: T('Ein bis zwei je Elite-Gegner') });
    for (const [id, A] of Object.entries(ELITE_AFFIXES)) wd('elite:' + id, A.name, '#ffb000', null, '★', () => infoDetail(A.name, '#ffb000', T('Elite-Eigenschaft'), A.desc, glyphIcon('★', '#ffb000')),
      met('elite:' + id), T('Eigenschaft eines Elite-Gegners.'));
    rows.push({ head: T('Fallen'), note: T('Warten sucht · Betreten entschärft') });
    for (const [id, tr] of Object.entries(TRAPS)) wd('trap:' + id, cap(tr.name), tr.color, null, '¤', () => infoDetail(cap(tr.name), tr.color, T('Falle'), T(TRAP_INFO[id]), glyphIcon('¤', tr.color)),
      met('trap:' + id), T('Versteckt auf den Ebenen.'));
    rows.push({ head: T('Ebenen-Quests'), note: T('Höchstens eine je Ebene · Gold und EP') });
    for (const [id, q] of Object.entries(FLOOR_QUESTS)) wd('quest:' + id, q.name, '#ffd100', null, '!', () => infoDetail(q.name, '#ffd100', T('Quest'), T(QUEST_INFO[id]), glyphIcon('!', '#ffd100')),
      met('quest:' + id), T('Eine freiwillige Quest einer Ebene.'));
    rows.push({ head: T('Völker') });
    for (const r of RACES) wd('race:' + r.id, r.name, iconColor(RACE_ICON[r.id]), raceIcon(r.id), null, () => infoDetail(r.name, iconColor(RACE_ICON[r.id]), T('Volk'), r.desc, raceIcon(r.id),
      [T('Freigeschaltet')]), !!Meta.data.races[r.id] || !r.cost, T`Freischalten: ${r.cost} Ruhm im Vermächtnis`);
    rows.push({ head: T('Klassen') });
    for (const c of classOrder()) wd('class:' + c.id, c.name, c.color, iconSvg(CLASS_ICON[c.id], c.color), null, () => infoDetail(c.name, c.color, c.role, c.desc,
      iconSvg(CLASS_ICON[c.id], c.color), [c.special, CLASS_UNLOCKS[c.id] ? T('Freigeschaltet') : T('Von Anfang an spielbar')]),
      Meta.classUnlocked(c.id), CLASS_UNLOCKS[c.id] ? T`Freischalten: ${T(CLASS_UNLOCKS[c.id].text)} (${Math.min(...Meta.classProgress(c.id))}/${Meta.classProgress(c.id)[1]})` : '');
  } else if (tab === 'stats') {
    rows.push({ head: T('Attribute') });
    // Attribute sind von Anfang an bekannt – sie zählen als entdeckt mit, damit der Zähler des Reiters zum Inhalt passt
    for (const k of ATTR_ORDER) rows.push({ key: 'attr:' + k, label: ATTRS[k].name, color: ATTRS[k].color, glyph: ATTRS[k].short[0], found: true, detail: () => attrDetail(k) });
    rows.push({ head: T('Zusatzwerte') });
    for (const id of Object.keys(AFFIXES).filter(id => !ATTRS[id]))
      rows.push({ key: 'affix:' + id, label: AFFIX_INFO[id][0], color: '#1eff00', glyph: '+', found: !!d.affixes[id], detail: () => affixDetail(id),
        hint: AFFIXES[id].minR ? T`Auf Gegenständen ab Seltenheit „${RARITIES[AFFIXES[id].minR].name}“.` : T('Auf Gegenständen ab Seltenheit „Selten“.') });
  } else {
    rows.push({ head: T('Seltenheiten') });
    RARITIES.forEach((R, i) => rows.push({ key: 'rarity:' + i, label: R.name, color: R.color, glyph: '■', found: !!d.rarities[i], detail: () => rarityDetail(R, i),
      hint: i === 5 ? T('Nur aus Boss- und Prunktruhen sowie Truhen rarer Gegner und Mini-Bosse.') : T('Aus Truhen – höhere Seltenheiten werden tiefer unten häufiger.') }));
    rows.push({ head: T('Legendäres') });
    for (const [id, L] of Object.entries(LEGENDARIES))
      rows.push({ key: 'legend:' + id, label: L.name, color: RARITIES[R_LEGEND].color, icon: iconSvg(SLOT_ICON[L.slot], RARITIES[R_LEGEND].color), found: !!d.legends[id],
        detail: () => infoDetail(L.name, RARITIES[R_LEGEND].color, T`Legendär · ${SLOTS[L.slot].name}`, L.desc, iconSvg(SLOT_ICON[L.slot], RARITIES[R_LEGEND].color)),
        hint: T`Legendär · ${SLOTS[L.slot].name} – aus Boss- und Prunktruhen sowie Truhen rarer Gegner und Mini-Bosse.` });
    rows.push({ head: T('Sets'), note: T('Epische Set-Teile · Dreier-Sets: Werte ab 2 Teilen') });
    for (const [id, S] of Object.entries(SETS).filter(([, x]) => !x.old)) {
      const who = CLASSES.filter(c => S.cls.includes(c.id)).map(c => c.name).join(', ');
      rows.push({ key: 'set:' + id, label: S.name, color: RARITIES[R_EPIC].color, icon: iconSvg(SLOT_ICON[S.slots[0]], RARITIES[R_EPIC].color), found: !!d.sets[id],
        detail: () => infoDetail(S.name, RARITIES[R_EPIC].color, T`Set · ${S.slots.map(s => SLOTS[s].name).join(' + ')}`, T`Set-Bonus: ${setText(id, 10)} (Gegenstandsstufe 10)`,
          iconSvg(SLOT_ICON[S.slots[0]], RARITIES[R_EPIC].color), [T`Wert nach Gegenstandsstufe: ${[5, 15].map(il => `${il} → ${setText(id, il, false)}`).join(' · ')}`,
            ...(setOneHand(id) ? [T('Die Waffe dieses Sets ist immer eine Einhandwaffe.')] : []), T`Für: ${who}`]),
        hint: T`Für: ${who}` });
    }
    rows.push({ head: T('Gegenstandstypen') });
    for (const g of gearTypeList()) rows.push({ key: 'gear:' + g.noun, label: nounName(g.noun) + (g.slot === 'weapon' ? ` (${WEAPON_HANDS[g.noun] === 2 ? T('Zweihändig') : T('Einhändig')})` : ''),
      icon: iconSvg(gearIconId(g.noun), '#e8dcc0'), color: '#e8dcc0', found: !!d.gearTypes[g.noun], detail: () => gearTypeDetail(g),
      hint: g.classes.length ? T`${SLOTS[g.slot].name} für: ${g.classes.join(', ')}` : T`${SLOTS[g.slot].name} für alle Klassen` });
  }
  return rows;
}

const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

// Fundort eines Vorrats (für Detail und Hinweis)
const stackSource = it => (it.keep ? (it.cls ? T`Fundort: Klasse ${CLASSES.find(c => c.id === it.cls).name}` : T('Fundort: alle Klassen'))
  : it.noLoot ? T`Fundort: am ${EVENTS.well.name} abfüllen` : T('Fundort: Truhen, Händler'));

// Besondere Funde (episch & legendär) für die Ehrenhalle: { name, color, rarity, item, cls, depth, date, detail() }
function notableFinds() {
  const list = [];
  for (const n of Codex.data.notable) {
    const cls = CLASSES.find(c => c.id === n.cls) || CLASSES.find(c => c.name === n.cls);
    // Neue Einträge enthalten den Gegenstand selbst (Tooltip in jeder Sprache), alte nur fertiges HTML
    if (n.item && n.item.adj !== undefined) n.item.name = nameItem(n.item);
    if (!n.item && !n.html) continue;
    const item = n.item;
    const rarity = item ? item.rarity : n.rarity;
    list.push({ name: item ? item.name : n.name, color: RARITIES[rarity].color, rarity, item, cls, clsName: cls ? cls.name : n.cls, depth: n.depth, date: n.date,
      detail: () => (item ? itemTooltip(item, false, cls && cls.res.name) : n.html) });
  }
  return list;
}

function gearTypeList() {
  const map = new Map();
  const add = (noun, slot, cls) => {
    const e = map.get(noun) || { noun, slot, classes: [] };
    if (cls && !e.classes.includes(cls)) e.classes.push(cls);
    map.set(noun, e);
  };
  for (const c of CLASSES) {
    const g = GEAR[c.id];
    g.weapon.forEach(w => add(w[0], 'weapon', c.name));
    for (const s of ARMOR_SLOTS) add(g[s][0], s, c.name);
    add(g.offhand[0], 'offhand', c.name);
  }
  TRINKETS.forEach(t => add(t[0], 'trinket', null));
  return [...map.values()].sort((a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot));
}

// Werte eines Gegners auf einer bestimmten Ebene (Normal, ohne Modifikator) – wie makeMonster
function monsterStatsAt(m, depth) {
  const d = depth - 1, late = lateAt(depth), s = (1 + d * MONSTER_ATK_GROWTH) * late;
  return { hp: Math.round(m.hp * (1 + d * MONSTER_HP_GROWTH) * late), atk: m.atk.map(v => Math.max(1, Math.round(v * s))), armor: (m.armor || 0) + Math.floor(d / 3) };
}

// Erste Ebene, auf der ein Gegner auftaucht (Beschworene: erste Ebene ihres Beschwörers)
function firstDepth(m) {
  if (m.boss) return m.depth;
  if (m.minD < 99) return m.minD;
  const calls = [...Object.values(MONSTERS).filter(x => x.summon && x.summon.key === m.key).map(x => x.minD),
    ...BOSSES.filter(b => (b.summon && b.summon.key === m.key) || (b.phases || []).some(ph => ph.summon && ph.summon.key === m.key)).map(b => b.depth)];
  return calls.length ? Math.min(...calls) : 1;
}

function monsterDetail(m) {
  const zone = m.boss ? zoneOf(m.depth) : zoneOf(Math.min(m.minD, 99));
  const where = m.boss ? (m.final ? T`Endboss auf Ebene ${m.depth}` : T`Boss auf Ebene ${m.depth} · in der Unendlichkeit zufällig`)
    : m.miniboss ? T`Mini-Boss · Ebene ${m.minD}–${m.maxD} (${Math.round(MINIBOSS_CHANCE * 100)}%) · in der Unendlichkeit überall`
    : m.minD >= 99 ? T('Wird nur beschworen') : T`Ebene ${m.minD}–${m.maxD >= 99 ? '∞' : m.maxD} · in der Unendlichkeit überall`;
  const at = firstDepth(m), s = monsterStatsAt(m, at);
  // Einfache Eigenschaften in einer Zeile, besondere Mechaniken als Stichpunkte
  const traits = [m.speed > 100 && T('schnell'), m.speed < 100 && T('langsam'), m.pack && m.pack[1] > 1 && T`Gruppen ${m.pack[0]}–${m.pack[1]}`,
    m.flee && T('flieht bei wenig Gesundheit'), m.stealthy && T('verstohlen'), m.chill && T('Treffer verlangsamen'), m.poison && T('giftig')].filter(Boolean);
  const extra = [];
  if (m.spell) extra.push(T`Zauber: ${m.spell.name} (Reichweite ${m.spell.range})` + (m.spell.slow ? ' · ' + T('verlangsamt') : ''));
  if (m.heal) extra.push(T`Heilt alle ${m.heal.cd} Runden einen Verbündeten`);
  if (m.explode) extra.push(T`${m.explode.name}: explodiert eine Runde nach dem Anschwellen – Abstand halten!`);
  if (m.summon) extra.push(T`Beschwört alle ${m.summon.cd} Runden ${m.summon.n}× ${MONSTERS[m.summon.key].name}`);
  if (m.slam) extra.push(T`${m.slam.name}: rote Felder verlassen!`);
  for (const ph of m.phases || []) {
    const what = [ph.summon && T`ruft ${ph.summon.n}× ${MONSTERS[ph.summon.key].name}`, ph.heal && T('heilt sich'), ph.enrage && T('Raserei')].filter(Boolean).join(', ');
    extra.push(T`Bei ${Math.round(ph.at * 100)}% Gesundheit: ${what}`);
  }
  if (m.enrage) extra.push(T('Raserei unter 30% Gesundheit (+50% Schaden)'));
  return `<div class="cx-head"><span class="cx-glyph" style="color:${m.color}">${esc(m.glyph)}</span>` +
    `<div><div class="tt-title" style="color:${m.color}">${esc(m.name)}</div><div class="tt-line muted">${esc(zone.name)} · ${where}</div></div></div>` +
    `<table class="cd-stats"><tr><th colspan="2" class="muted">${T`Auf Ebene ${at}`}</th></tr><tr><td>${T('Gesundheit')}</td><td>${s.hp}</td></tr>` +
    `<tr><td>${T('Schaden')}</td><td>${s.atk[0]}–${s.atk[1]}</td></tr><tr><td>${T('Rüstung')}</td><td>${s.armor}</td></tr><tr><td>${T('Erfahrung')}</td><td>${m.xp}</td></tr>` +
    // Wie oft schon besiegt (über alle Abenteuer, aus dem Kompendium)
    `<tr><td>${T('Besiegt')}</td><td>${((Codex.data.monsters || {})[m.key] || {}).kills || 0}</td></tr></table>` +
    (traits.length ? `<div class="cx-traits">${esc(traits.join(' · '))}</div>` : '') +
    (extra.length ? '<ul class="cx-list">' + extra.map(x => `<li>${esc(x)}</li>`).join('') + '</ul>' : '') +
    (m.yell ? `<div class="cx-yell">„${esc(m.yell)}“</div>` : '');
}

function talentDetail(t, cls) {
  if (t.hero) return infoDetail(t.name, HERO_COLOR, t.spec ? T`Heldentalent · ${cls.name} – ${SPECS[t.spec].name} · ab Stufe ${HERO_START}` : T`Heldenweg · Alle Klassen · ab Stufe ${HERO_START + HERO_STEP}`, t.desc,
    talentIcon({ cls: cls || CLASSES[0] }, t), [t.desc2 ? T`Rang II: ${t.desc2}` : '',
      t.spec ? T`Stufe ${heroLevelList(HERO_START)}: eine Karte der Spezialisierung oder Rang II einer gewählten.` : T`Stufe ${heroLevelList(HERO_START + HERO_STEP)}: einer von zwei angebotenen Wegen oder Rang II eines gewählten.`].filter(Boolean));
  const ranks = t.max >= 99 ? T('beliebig oft wählbar') : t.max > 1 ? T`${t.max} Ränge` : T('einmalig');
  const color = t.key ? KEY_COLOR : (cls ? cls.color : '#e8dcc0');
  return infoDetail(t.name, color, `${cls ? cls.name : T('Alle Klassen')} · ${ranks}${t.key ? ' · ' + T`Schlüsseltalent (Wahl auf Stufe ${KEY_LEVELS.join(', ')})` : ''}`, t.desc,
    t.key ? iconSvg('t_key') : cls ? iconSvg(CLASS_ICON[cls.id], color) : iconSvg('t_general'));
}

// Allgemeiner Kompendium-Eintrag: Titel, Unterzeile, Beschreibung, optional Symbol und Stichpunkte
function infoDetail(title, color, sub, desc, icon = null, lines = []) {
  return `<div class="cx-head">${icon ? `<span class="cx-icon">${icon}</span>` : ''}` +
    `<div><div class="tt-title" style="color:${color}">${esc(title)}</div><div class="tt-line muted">${esc(sub)}</div></div></div>` +
    `<div class="tt-desc">${esc(desc)}</div>` + (lines.length ? `<ul class="cx-list">${lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : '');
}

// Spezialisierung: Vorteil und fünfte Fähigkeit
function specDetail(id) {
  const S = SPECS[id], cls = CLASSES.find(c => c.id === S.cls), A = ABILITIES[S.ability];
  // Gestalten (Katze, Bär): auch die Fähigkeiten der eigenen Leiste
  return infoDetail(S.name, cls.color, T`Spezialisierung · ${cls.name} · ab Stufe ${SPEC_LEVEL}`, S.desc, iconSvg(S.ability, cls.color),
    [A, ...(FORM_ABILITIES[S.ability] || []).map(id => ABILITIES[id])].map(a => T`Fähigkeit: ${a.name} – ${a.desc}`));
}

function rarityDetail(R, i) {
  if (i === HEIRLOOM) return infoDetail(R.name, R.color, T('Seltenheit'), T('Aus dem Vermächtnis (Ruhm): Jeder neue Held startet damit, passend zur Klasse.'),
    glyphIcon('■', R.color), [T('Gegenstandsstufe = Heldenstufe – die Werte wachsen mit.'), T('Rang 1–3: Werte wie Gewöhnlich, Selten und Rar, ohne Zusatzwerte.'),
      T('Rang 4 (nach einem Sieg auf Heroisch): wie Episch plus ein Zusatzwert · Rang 5 (nach Mythisch): wie Legendär plus zwei – je Platz verschieden.'),
      T('Plätze: Waffe (Einhand oder Zweihand), Schildhand (bei manchen Klassen eine zweite Waffe), Kopf, Brust, Hände, Füße, Schmuck.'),
      T('Gebunden: nicht verkaufbar, nicht beim Handwerker aufwertbar – der Rang steigt im Vermächtnis. Verzauberung und Edelstein des Platzes wirken auch mit Erbstück.'), T('Bei „Bereit“ einzeln an- und abwählbar; die Tages-Herausforderung startet ohne.')]);
  const extras = R.affixes === 0 ? T('keine Zusatzwerte') : R.affixes === 1 ? T('1 Zusatzwert') : T`${R.affixes} Zusatzwerte`;
  return infoDetail(R.name, R.color, T('Seltenheit'), T`Werte ${Math.round(R.mult * 100)}% · ${extras} (Schmuck +1) · Verkaufswert ${RARITY_VALUE[i]}× Grundwert`,
    glyphIcon('■', R.color), i === 5 ? [T('Dazu ein einzigartiger Effekt.')] : []);
}

// Tränke, Schriftrollen und Elixiere (Gruppenname als Schlüssel für T)
const STACK_GROUPS = [['Tränke', ['heal', 'mana']], ['Schriftrollen', ['tele', 'map', 'fire']], ['Elixiere', ['might', 'stone', 'haste']],
  ['Sonstiges', ['food', 'bomb', 'moonwater']], ['Wiederverwendbar', ['recall', 'managem', 'healthstone', 'ankh']]];

function stackDetail(id, group) {
  const it = ITEMS[id] || CONSUMABLES[id];
  const desc = id === 'heal' ? T('Stellt 40% Eurer max. Gesundheit +5 wieder her.')
    : id === 'mana' ? T('Stellt bis zu 50% Eures maximalen Manas wieder her.') : it.desc;
  const lines = [stackSource(it)];
  if (ITEMS[id]) lines.push(T`Der Handwerker verbessert ihn um einen Rang (bis ${POTION_RANK_MAX}): je +${Math.round(POTION_RANK_BONUS * 100)}% Wirkung – ${POTION_RANK_PREFIX.slice(1).map(x => T(x)).join(', ')}.`);
  return infoDetail(it.name, it.color, T(group), desc, iconSvg(id), lines);
}

// Edelstein: Wert je Gegenstandsstufe – allein und als zweiter Wert eines Steins (Beiwort)
function gemDetail(id) {
  const G = GEMS[id], ex = Object.keys(GEMS).find(x => x !== id);
  return infoDetail(G.name, G.color, T('Edelstein'), T`Der Juwelier setzt einen zufälligen Stein in einen Platz außer der Waffe: +${statLabel(G.stat, '…')}.`, iconSvg('gem', G.color),
    [T`Wert nach Gegenstandsstufe: ${[10, 20, 30, 40].map(il => `${il} → +${gemStatValue(id, il, false)}`).join(' · ')}`,
      T`Mit zwei Werten (z. B. ${gemName({ id, sub: ex })}) je Wert etwas weniger: ${[10, 20, 30, 40].map(il => `${il} → +${gemStatValue(id, il, true)}`).join(' · ')}`,
      T`Als zweiter Wert heißt er „${gemName({ id: ex, sub: id })}“.`,
      T('Der Stein gehört zum Platz und bleibt beim Wechsel der Ausrüstung. Neu würfeln behält seine Gegenstandsstufe, Aufwerten erhöht sie um 3.')]);
}

// Schreinsegen: Wirkung und für welche Klassen
function blessingDetail(id) {
  const b = BLESSINGS[id], classes = CLASSES.filter(c => blessingFits(b, { cls: c }));
  return infoDetail(b.name, EVENTS.shrine.color, T('Schreinsegen'), b.desc, iconSvg('shrine'),
    [T`Wert nach Ebene: ${[1, 5, 10, 15].map(d => `${d} → ${b.fmt(blessingValue(b, d))}`).join(' · ')}`,
      classes.length === CLASSES.length ? T('Für alle Klassen') : T`Für: ${classes.map(c => c.name).join(', ')}`]);
}

function enchantDetail(id) {
  const en = ENCHANTS[id];
  return infoDetail(en.name, en.color, T`Verzauberung · ${SLOTS[en.slot].name}`, en.desc, iconSvg(SLOT_ICON[en.slot], en.color),
    [T('Gehört zum Platz und bleibt beim Wechsel der Ausrüstung. Der Verzauberer würfelt sie zufällig; neu würfeln kostet je Platz immer mehr.')]);
}

function gearTypeDetail(g) {
  const hands = g.slot === 'weapon' ? WEAPON_HANDS[g.noun] : 0;
  const lines = [];
  if (hands === 2) lines.push(T`Zweihand: ${Math.round((TWO_HAND_MULT - 1) * 100)}% stärkere Grundwerte, belegt aber auch die Schildhand (außer Bögen und Armbrüsten beim Jäger).`);
  if (hands === 1) {
    // Beidhändig: Krieger und Schurke, dazu Verstärkungs-Schamanen (canDualWield)
    const dw = CLASSES.filter(c => (DUAL_WIELD.includes(c.id) || c.id === 'shaman') && GEAR[c.id].weapon.some(w => w[0] === g.noun))
      .map(c => (DUAL_WIELD.includes(c.id) ? c.name : `${c.name} (${SPECS.enhance.name})`));
    lines.push(T('Einhand: lässt die Schildhand frei (Schild, Zauberbuch …).'));
    if (dw.length) lines.push(T`${dw.join(', ')}: auch in der Schildhand führbar – mit ${Math.round(OFFHAND_DMG * 100)}% des Waffenschadens, übrige Werte voll.`);
  }
  return infoDetail(nounName(g.noun), '#e8dcc0', SLOTS[g.slot].name + (hands ? ' · ' + (hands === 2 ? T('Zweihändig') : T('Einhändig')) : ''),
    g.classes.length ? T`Für: ${g.classes.join(', ')}` : T('Für alle Klassen'), iconSvg(gearIconId(g.noun), '#e8dcc0'), lines);
}

function attrDetail(k) {
  const a = ATTRS[k];
  return infoDetail(a.name, a.color, T('Attribut'), a.desc, glyphIcon(a.short, a.color),
    [T`Als Zusatzwert: „… ${AFFIXES[k].suffix}“`, T`Startwerte: ${CLASSES.map(c => `${c.name} ${c.attrs[k]}`).join(' · ')}`]);
}

function affixDetail(id) {
  const [name, desc] = AFFIX_INFO[id];
  return infoDetail(name, '#1eff00', T('Zusatzwert'), desc, glyphIcon('+', '#1eff00'), [T`Namenszusatz: „… ${AFFIXES[id].suffix}“`]);
}

// Reiter, in dem ein Eintrag steht (für Verknüpfungen aus dem Spiel)
const codexTabOf = key => (CODEX_TABS.find(([id]) => codexEntries(id).some(r => r.key === key)) || [null])[0];
function openCodexKey(key) {
  const tab = codexTabOf(key);
  if (tab) openCodex(tab, key);
}

// Ein- und ausgeklappte Gruppen bleiben für die Sitzung erhalten
const cxCollapsed = new Set();

// key: Eintrag, der gleich ausgewählt wird (z. B. der anvisierte Gegner oder ein Gegenstand aus einem Tooltip)
function openCodex(tab = 'monsters', key = null) {
  const d = Codex.data;
  // Beim ersten Öffnen nach dem Update gilt alles bereits Entdeckte als gesehen (sonst wäre alles „neu“)
  // (nur im Speicher – gesichert wird das erst zusammen mit der nächsten echten Änderung; ein bloßer Blick schreibt nichts)
  let marked = 0;
  if (!d.viewedInit) {
    for (const [id] of CODEX_TABS) for (const r of codexEntries(id)) if (r.key && r.found && !r.uncounted && !d.viewed[r.key]) { d.viewed[r.key] = 1; marked++; }
    d.viewedInit = true;
  }
  // Reiter „Welt“ zählt seit dem Update mit: bereits Bekanntes (freigeschaltete Klassen, Völker, Grade) nicht als „neu“ zeigen
  if (!d.worldInit) {
    for (const r of codexEntries('world')) if (r.key && r.found && !d.viewed[r.key]) { d.viewed[r.key] = 1; marked++; }
    d.worldInit = true;
  }
  if (marked) Codex.dirty = true;
  const isNew = r => r.found && !r.uncounted && r.key && !r.key.startsWith('attr:') && !d.viewed[r.key];   // Attribute: von Anfang an bekannt
  groupedListWindow({
    title: T('Kompendium'), tabs: CODEX_TABS, tab, key, collapsed: cxCollapsed, rows: codexEntries, foundFilter: true, isNew,
    seen: r => { d.viewed[r.key] = 1; Codex.dirty = true; Codex.saveSoon(); },
    // Verweis ins Handbuch (Personen, Orte, Fallen, Quests …), sobald der Handbuch-Eintrag bekannt ist
    crossLink: cur => { const g = cx2guide(cur.key); return g ? { act: 'gd:' + g, label: T('Im Handbuch') } : null; },
    onCross: a => openChild(() => openGuide('mech', a.slice(3))),
    isClose: e => e.code === 'Escape' || toggleKey('codex', e.code),
    flags: { codex: true },   // die Kompendium-Taste schließt hier, statt einen Eintrag zu öffnen
    reopen: openCodex,
  });
}

// ---------------------------------------------------------------- Questlog
// Links die Liste (Ebenen-Quest der aktuellen Ebene und die drei Langzeit-Quests), rechts Aufgabe, Fortschritt und Belohnung.
// Zeichen wie in WoW: ! laufend · ? abgabebereit · ✓ erledigt · ✗ gescheitert. Enter gibt ab, X legt ab und tauscht.
function openQuestLog(sel = null) {
  const inRun = () => !!(RUN && !RUN.over && G.screen === 'game');
  // Langzeit-Quests noch gesperrt: nur die Ebenen-Quest (falls vorhanden), sonst nur die Meldung
  if (!Quests.open() && !(inRun() && RUN.floor && RUN.floor.quest)) return UI.error(Quests.lockText());
  let msg = Quests.open() ? Quests.nextSlotText() : T`Langzeit-Quests – ${Quests.lockText()}`, msgBad = false;
  const dn = detailNav('.ql-detail');   // → Beschreibung lesen (↑ ↓ scrollen), ← zurück
  const rows = () => {
    const out = [], fq = inRun() && RUN.floor && RUN.floor.quest;
    if (fq) {
      const failed = questFailed(fq), rw = questReward();
      out.push({ group: T('Diese Ebene'), floor: true, mark: fq.done ? '✓' : failed ? '✗' : '?', cls: fq.done ? 'up' : failed ? 'down' : 'muted',
        name: FLOOR_QUESTS[fq.id].name, text: questText(fq) + '.', lore: questLore(true, fq.id),
        prog: fq.done ? T('Abgeschlossen') : failed ? T('Gescheitert – die Zeit ist abgelaufen.')
          : fq.id === 'speed' ? ((n => (n === 1 ? T('Noch 1 Runde') : T`Noch ${n} Runden`))(Math.max(0, fq.need - (RUN.turn - RUN.floor.turn0)))) : `${fq.have}/${fq.need}`,
        reward: T`${rw.gold} Gold, ${rw.xp} EP` });
    }
    Quests.list().forEach((q, i) => out.push({ group: T('Langzeit-Quests'), i, q, ready: Quests.ready(q), mark: '?', cls: Quests.ready(q) ? 'gold' : 'muted',
      name: Quests.name(q), text: Quests.text(q) + '.', lore: questLore(false, q.id), prog: `${q.have}/${q.need}`, reward: Quests.rewardText(q) }));
    return out;
  };
  const turnIn = () => {
    const r = rows()[sel];
    if (!r || r.floor || !r.ready) return;
    const text = Quests.turnIn(r.i);
    if (!text) return;
    msg = T`Quest abgegeben: ${r.name} – ${text}.`; msgBad = false;
    Sound.play('turnin');
    if (RUN && !RUN.over) { log(msg, 'epic'); UI.refresh(); }
    if (G.screen === 'menu') renderMenu();
    draw();
  };
  const swap = () => {
    const r = rows()[sel];
    if (!r || r.floor || r.ready) return;
    if (!Quests.canSwap(r.i)) { msg = T('Tauschen geht erst wieder nach dem nächsten beendeten Abenteuer.'); msgBad = true; return draw(); }
    const doIt = () => { Quests.swap(r.i); };
    if (!Settings.confirm) { doIt(); msg = T('Quest getauscht.'); msgBad = false; return draw(); }
    confirmBox(T`${r.name} tauschen?`, T('Der Fortschritt geht verloren, der Platz bekommt eine neue Quest. Das geht einmal je beendetem Abenteuer.'), T('Tauschen'),
      () => { doIt(); openQuestLog(sel); }, () => { closeOverlay(); openQuestLog(sel); });
  };
  const draw = mode => {
    const list = rows();
    sel = clamp(sel, 0, Math.max(0, list.length - 1));
    const cur = list[sel];
    const head = (r, k) => (k === 0 || list[k - 1].group !== r.group ? `<div class="cx-group">${r.group}</div>` : '');
    const listHtml = list.map((r, k) => head(r, k) +
      `<div class="shop-row ${k === sel ? 'sel' : ''}" data-act="r${k}"><span class="row-ic"><b class="ql-mark ${r.cls}">${r.mark}</b></span>` +
      `<div><span class="${r.ready ? 'gold' : ''}">${esc(r.name)}</span></div>` +
      `<b class="price ${r.ready || r.mark === '✓' ? 'up' : 'muted'}">${r.ready ? T('abgabebereit') : esc(r.prog)}</b></div>`).join('');
    const pct = cur && cur.q ? Math.round(100 * cur.q.have / cur.q.need) : 0;
    const detail = !cur ? '' : `<div class="cx-head"><span class="cx-icon"><b class="ql-mark ${cur.cls}">${cur.mark}</b></span><div><div class="tt-title">${esc(cur.name)}</div>` +
      `<div class="tt-line muted">${cur.floor ? T('Ebenen-Quest') : T('Langzeit-Quest')}${cur.lore ? ` · ${T`von ${esc(cur.lore[0])}`}` : ''}</div></div></div>` +
      (cur.lore ? `<div class="tt-desc ql-lore">${esc(cur.lore[1])}</div>` : '') +
      `<div class="tt-cmp">${T('Aufgabe')}</div><div class="tt-line">${esc(cur.text)}</div>` +
      `<div class="tt-cmp">${T('Fortschritt')}</div><div class="tt-line ${cur.ready ? 'up' : ''}">${esc(cur.prog)}</div>` +
      (cur.q ? `<div class="ql-bar"><span style="width:${pct}%"></span></div>` : '') +
      `<div class="tt-cmp">${T('Belohnung')}</div><div class="tt-line gold">${esc(cur.reward)}</div>`;
    const canTurn = cur && !cur.floor && cur.ready, canSwap = cur && !cur.floor && !cur.ready && Quests.canSwap(cur.i);
    const restore = keepScroll();
    $('overlay-box').innerHTML = `<h2>${T('Questlog')}</h2>` +
      `<div class="legacy-head"><span class="muted">${T`Abgegeben: ${Quests.state().done || 0}`}</span></div>` +
      `<div class="inv legacy-inv"><div class="inv-col"><div class="shop-list legacy-list">${listHtml}</div></div>` +
      `<div class="inv-col"><div class="inv-detail ql-detail">${detail}</div></div></div>` +
      `<p class="legacy-msg center ${msgBad ? 'down' : 'up'}">${esc(msg)}</p>` +
      `<div class="ov-btns">${cur && !cur.floor ? `<button class="btn primary ${canTurn ? '' : 'disabled'}" data-act="turnin">${T('Abgeben')} <kbd>Enter</kbd></button>` +
        `<button class="btn ${canSwap ? '' : 'disabled'}" data-act="swap"${canSwap ? '' : ` data-tip="${esc(`<div class="tt-why">${cur.ready ? T('Abgabebereite Quests lassen sich nicht tauschen.') : T('Tauschen geht erst wieder nach dem nächsten beendeten Abenteuer.')}</div>`)}"`}>${T('Tauschen')} <kbd>X</kbd></button>` : ''}` +
      `${closeBtn()}</div>` +
      keyHelp([KH.sel(), KH.detail(), KH.close()], KH_DETAIL(false));   // Enter und X stehen auf den Knöpfen (keine Reiter)
    $('overlay-box').classList.add('wide', 'svcwin', 'cxwin');
    restore(mode);
    dn.mark();
  };
  const pick = i => { sel = i; msg = ''; dn.off(); };
  openOverlay('', e => {
    const c = e.code, n = rows().length;
    if (dn.key(e)) return;
    if (c === 'Escape' || toggleKey('quests', c)) return closeOverlay();   // auch aus dem Hauptmenü geöffnet
    if (isUp(c)) { e.preventDefault(); pick(Math.max(0, sel - 1)); return draw('follow'); }
    if (isDown(c)) { e.preventDefault(); pick(Math.min(n - 1, sel + 1)); return draw('follow'); }
    if (c === 'Home' || c === 'End') { e.preventDefault(); pick(c === 'Home' ? 0 : n - 1); return draw('follow'); }
    if (c === 'Enter') { e.preventDefault(); return turnIn(); }
    if (c === 'KeyX') { e.preventDefault(); return swap(); }
  }, {
    close: closeOverlay, turnin: turnIn, swap,
    dbl: a => { if (a[0] === 'r') { pick(Number(a.slice(1))); turnIn(); } },
    '*': a => { if (a[0] === 'r') { pick(Number(a.slice(1))); draw(); } },
  }, undefined, { reopen: () => openQuestLog(sel), padBack: 'close' });   // Gamepad: Back öffnet und schließt das Questlog
  // Beim ersten Öffnen (sel = null) zuerst eine abgabebereite Quest markieren – bei der Rückkehr bleibt die Auswahl
  if (sel === null) { const k = rows().findIndex(r => r.ready); sel = Math.max(0, k); }
  draw();
  Tutorial.win('questlog');
}

// ---------------------------------------------------------------- Vermächtnis (Meta-Fortschritt)

// Reiter: Verbesserungen, Völker und Erbstücke (alles mit Ruhm), Meisterschaft
const LEGACY_TABS = [['upgrades', 'Verbesserungen'], ['races', 'Völker'], ['heirlooms', 'Erbstücke'], ['mastery', 'Meisterschaft']];

// Was ein Erbstück je Platz mitbringt (siehe heirloomBase, items.js) – „wächst mit der Stufe“ steht einmal im Kopf des Reiters
const HEIRLOOM_DESC = {
  weapon: 'Schaden und Hauptattribut · Einhand oder Zweihand (Zweihand ab Rang 4 zusätzlich mit den Zusatzwerten der Schildhand)',
  offhand: 'Schild, Zauberfokus, Köcher oder Parierdolch · Krieger und Schurke: auch zweite Waffe',
  head: 'Rüstung und Ausdauer',
  chest: 'Rüstung und Ausdauer',
  hands: 'Rüstung und Hauptattribut',
  feet: 'Rüstung und Ausdauer',
  trinket: 'Hauptattribut und Ausdauer',
};

// Rang-Punkte, z. B. ●●○○○
const rankPips = (n, max) => `<span class="pips">${'●'.repeat(Math.min(n, max))}<span class="muted">${'○'.repeat(Math.max(0, max - n))}</span></span>`;

// sel: zuerst gewählte Zeile (z. B. nach einer Rückfrage wieder dieselbe)
function openLegacy(tab = 'upgrades', sel = 0) {
  let msg = '';
  // Einmalige Hinweise (Meta.load): Schatzkammer wurde zu Ruhm · neues Vermächtnis, alter Ausbau erstattet
  const conv = Meta.data.goldToFame, back = Meta.data.legacyRefund;
  let notice = [conv ? T`Die Schatzkammer gibt es nicht mehr: ${conv.gold} Gold wurden zu ${conv.fame} Ruhm.` : '',
    back ? T`Neues Vermächtnis: ${back} Ruhm wurden erstattet – verteilt ihn neu.` : ''].filter(Boolean).join(' · ');
  if (Meta.data.stashRefund || conv || back) { delete Meta.data.stashRefund; delete Meta.data.goldToFame; delete Meta.data.legacyRefund; Meta.save(); }
  const rows = () => {
    if (tab === 'upgrades') {
      // Voll ausgebaute Verbesserungen ans Ende · das Ewige Vermächtnis (Paragon) erst, wenn alles andere voll ist
      return UPGRADES.filter(u => !u.infinite || Meta.upgradesMaxed()).map(u => {
        const n = Meta.data.upgrades[u.id] || 0, max = u.infinite ? 0 : u.max;
        return { kind: 'upgrade', id: u.id, group: u.group, name: u.name, icon: iconSvg(u.icon), pips: u.infinite ? `<small class="gold">${T`Rang ${n}`}</small>` : rankPips(n, max), desc: u.desc,
          rank: n, max, now: n ? u.now(n) : '', next: u.infinite || n < max ? u.now(n + 1) : '',
          owned: !u.infinite && n >= max, price: Meta.upgradePrice(u), cur: 'fame' };
      }).sort((a, b) => UPGRADE_GROUPS.indexOf(a.group) - UPGRADE_GROUPS.indexOf(b.group) || a.owned - b.owned);   // je Gruppe: voll Ausgebautes ans Ende
    }
    if (tab === 'heirlooms') {
      // Rang 1–5 je Platz: Werte wie Gewöhnlich … Legendär, ab Rang 4 feste Zusatzwerte – wachsen mit der Stufe.
      // Rang 4/5 erst nach einem Sieg auf Heroisch/Mythisch.
      return HEIRLOOMS.map(h => {
        const n = Meta.data.heirlooms[h.slot] || 0, max = h.cost.length;
        const R = k => { const bonus = (HEIRLOOM_BONUS[h.slot] || []).slice(0, Math.max(0, k - 3)).map(id => T(AFFIX_INFO[id][0]));
          return T`Werte wie „${RARITIES[HEIRLOOM_RANK_RARITY[k - 1]].name}“` + (bonus.length ? ' + ' + bonus.join(', ') : ''); };
        const lock = Meta.heirloomLocked(h);
        return { kind: 'heirloom', id: h.slot, name: T`Erbstück: ${SLOTS[h.slot].name}`, icon: iconSvg(SLOT_ICON[h.slot], RARITIES[HEIRLOOM].color), pips: rankPips(n, max),
          desc: T(HEIRLOOM_DESC[h.slot]), rank: n, max, now: n ? R(n) : '', next: n < max ? R(n + 1) : '',
          lock: lock ? T`Erst nach einem Sieg auf ${DIFFICULTIES[lock].name}.` : '',
          owned: n >= max, price: Meta.heirloomPrice(h), cur: 'fame' };
      }).sort((a, b) => a.owned - b.owned);
    }
    // Meisterschaft: nichts zu kaufen – Siege je Klasse und Grad schalten frei
    if (tab === 'mastery') return classOrder().map(c => {
      const n = MASTERY_DIFFS.filter(d => Meta.mastery(c.id, d)).length;
      // Zeile kompakt: je Grad ✓/○ – die Einzelheiten stehen im Detailfeld
      const marks = masteryRewards(c.id).map(x => `<span class="${x.ok ? '' : 'muted'}" style="${x.ok ? `color:${x.D.color}` : ''}">${x.ok ? '✓' : '○'} ${esc(x.D.short)}</span>`).join(' ');
      return { kind: 'mastery', id: c.id, name: c.name, icon: iconSvg(CLASS_ICON[c.id], c.color), color: c.color, n, owned: n >= 3, price: 0, cur: 'fame',
        descHtml: `<small>${marks}</small>` };
    });
    // Der Mensch steht als Startvolk mit in der Liste, damit sich alle Völker vergleichen lassen
    return RACES.map(r => ({ kind: 'race', id: r.id, name: r.name, icon: raceIcon(r.id), desc: r.desc, start: !r.cost,
      owned: !!Meta.data.races[r.id], price: r.cost, cur: 'fame' })).sort((a, b) => a.owned - b.owned);
  };
  const have = () => Meta.data.fame;   // alles kostet Ruhm
  const priceTxt = (r, v = r.price) => T`${v} Ruhm`;
  // Kaufen (bei eingeschalteten Rückfragen erst bestätigen)
  const buy = () => {
    const row = rows()[sel];
    if (!row || row.owned || row.kind === 'mastery') return;
    if (row.lock || have(row) < row.price) { msg = ''; return draw(); }   // der Grund steht schon im Detailfeld
    const doBuy = () => {
      if (row.kind === 'race') Meta.buyRace(row.id); else if (row.kind === 'heirloom') Meta.buyHeirloom(row.id); else Meta.buyUpgrade(row.id);
      if (G.screen === 'menu') renderMenu();
      // Voll Ausgebautes rutscht ans Ende der Gruppe: die Auswahl folgt der Zeile (ein zweites Enter träfe sonst etwas anderes)
      sel = Math.max(0, rows().findIndex(r => r.kind === row.kind && r.id === row.id));
    };
    if (!Settings.confirm) { doBuy(); return draw(); }
    const up = row.rank > 0;   // schon freigeschaltet: aufwerten
    confirmBox(up ? T`${row.name} aufwerten?` : T`${row.name} freischalten?`, T`Kostet ${priceTxt(row)}.`, up ? T('Aufwerten') : T('Freischalten'),
      () => { doBuy(); openLegacy(tab, sel); }, () => { closeOverlay(); openLegacy(tab, sel); });
  };
  const draw = mode => {
    const list = rows();
    sel = clamp(sel, 0, Math.max(0, list.length - 1));
    const cur = list[sel], can = cur && !cur.owned && !cur.lock && have(cur) >= cur.price;
    const tabs = tabStrip(LEGACY_TABS, tab);
    // Kopfzeile: Fortschritt links, nur die Währung dieses Reiters rechts
    const fin = UPGRADES.filter(u => !u.infinite), ranks = fin.reduce((s, u) => s + (Meta.data.upgrades[u.id] || 0), 0), maxRanks = fin.reduce((s, u) => s + u.max, 0);
    const hRanks = HEIRLOOMS.reduce((t, h) => t + (Meta.data.heirlooms[h.slot] || 0), 0), hMax = HEIRLOOMS.reduce((t, h) => t + h.cost.length, 0);
    const progress = tab === 'upgrades' ? T`Ränge ${ranks}/${maxRanks}` : tab === 'races' ? T`Völker ${RACES.filter(r => Meta.data.races[r.id]).length}/${RACES.length}`
      : tab === 'heirlooms' ? T`Erbstück-Ränge ${hRanks}/${hMax}` : T`Meisterschaften ${masteryCount(Meta.data)}/${CLASSES.length * 3}`;
    const wallet = tab === 'mastery' ? '' : `${T('Ruhm:')} <b class="gold">${Meta.data.fame}</b> <small class="muted">${T`(insgesamt ${Meta.data.totalFame})`}</small>`;
    // Preis: bezahlbar golden, sonst rot wie in den Läden (was noch fehlt, steht im Detailfeld); Volles bzw. Freigeschaltetes mit ✓
    const price = r => (r.kind === 'mastery' ? `<b class="price ${r.owned ? 'up' : 'muted'}">${r.n}/3</b>` : r.owned ? `<b class="price up">${r.start ? T('Startvolk') : '✓'}</b>`
      : r.lock ? `<b class="price muted">${LOCK_SVG} ${priceTxt(r)}</b>`
      : `<b class="price ${have(r) >= r.price ? 'gold' : 'poor'}">${priceTxt(r)}</b>`);
    // Detailfeld rechts (wie Kompendium und Dienste): Wirkung jetzt und nächster Rang, Preis und was fehlt
    const detail = r => {
      if (!r) return '';
      const head = `<div class="cx-head">${r.icon ? `<span class="cx-icon">${r.icon}</span>` : ''}<div><div class="tt-title" style="color:${r.color || 'var(--text)'}">${esc(r.name)}</div>` +
        `${r.group ? `<div class="tt-line muted">${esc(T(r.group))}</div>` : ''}</div></div>`;
      if (r.kind === 'mastery') {
        // Belohnungen je Grad, dazu Siege mit der Klasse und was als Nächstes fehlt
        const rw = masteryRewards(r.id), wins = Object.values(Meta.classWins()[r.id] || {}).reduce((s, v) => s + v, 0), nx = rw.find(x => !x.ok);
        return head + rw.map(x => `<div class="tt-line ${x.ok ? '' : 'muted'}">${x.ok ? '✓' : '○'} <b style="color:${x.D.color}">${esc(x.D.name)}:</b> ` +
          `${esc(x.name)}${x.d === 'normal' ? ' – ' + esc(x.desc) : ''}${x.d === 'mythic' ? ` <small>(${esc(x.extra)})</small>` : ''}</div>`).join('') +
          `<div class="tt-cmp">${T`Siege mit dieser Klasse: ${wins}`}</div>` +
          `<div class="tt-line ${nx ? '' : 'up'}">${nx ? T`Nächster: ein Sieg auf ${nx.D.name}` : T('Alle Meisterschaften errungen')}</div>`;
      }
      let h = head + (r.max ? `<div class="tt-line">${T`Rang ${r.rank}/${r.max}`} ${r.pips}</div>` : '') + `<div class="tt-desc">${esc(r.desc)}</div>`;
      if (r.now) h += `<div class="tt-cmp">${T('Jetzt:')}</div><div class="tt-line up">${esc(r.now)}</div>`;
      if (r.next) h += `<div class="tt-cmp">${T('Nächster Rang:')}</div><div class="tt-line">${esc(r.next)}</div>`;
      if (r.owned) h += `<div class="tt-line up">${r.start ? T('Startvolk') : r.max ? T('Voll ausgebaut') : T('Freigeschaltet')}</div>`;
      else if (r.price) h += `<div class="tt-cmp">${T('Preis:')} <b class="gold">${priceTxt(r)}</b></div>` +
        (r.lock ? `<div class="tt-why">${LOCK_SVG} ${esc(r.lock)}</div>` : have(r) < r.price ? `<div class="tt-why">${T`Es fehlen ${priceTxt(r, r.price - have(r))}.`}</div>` : '');
      return h;
    };
    // Zwischenüberschrift vor der ersten Zeile einer Gruppe (nur Anzeige, nicht wählbar)
    const groupHead = (r, k) => (r.group && (k === 0 || list[k - 1].group !== r.group) ? `<div class="cx-group">${T(r.group)}</div>` : '');
    const list_ = list.map((r, k) => groupHead(r, k) +
      `<div class="shop-row ${k === sel ? 'sel' : ''} ${r.owned ? 'owned' : ''}" data-act="r${k}"${r.kind === 'race' ? ` data-cx="race:${r.id}"` : ''}>` +
      `<span class="row-ic">${r.icon}</span>` +
      `<div><span style="color:${r.color || 'var(--text)'}">${esc(r.name)}</span>${r.pips ? ' ' + r.pips : ''}</div>` +
      price(r) + '</div>').join('');
    const btnLabel = cur && (cur.kind === 'mastery' || cur.owned) ? ''   // Gekauftes: steht schon in Liste (✓) und Detail
      : cur && ((cur.kind === 'heirloom' && Meta.data.heirlooms[cur.id]) || (cur.kind === 'upgrade' && Meta.data.upgrades[cur.id])) ? T`Aufwerten (${priceTxt(cur)})`
      : cur ? T`Freischalten (${priceTxt(cur)})` : '';
    const help = keyHelp([KH.sel(), KH.detail(), KH.tab(), KH.close()], KH_DETAIL());
    const restore = keepScroll();
    $('overlay-box').innerHTML = `<h2>${T('Vermächtnis')}</h2><div class="cx-tabs">${tabs}</div>` +
      `<div class="legacy-head"><span class="muted">${progress}</span><span>${wallet}</span></div>` +
      `<div class="inv legacy-inv"><div class="inv-col"><div class="shop-list legacy-list">${list_}</div></div>` +
      `<div class="inv-col"><div class="inv-detail lg-detail">${detail(cur)}</div></div></div>` +
      `<p class="legacy-msg center ${msg ? 'down' : 'up'}">${esc(msg || notice)}</p>` +
      `<div class="ov-btns">${btnLabel ? `<button class="btn primary ${can ? '' : 'disabled'}" data-act="buy">${btnLabel} <kbd>Enter</kbd></button>` : ''}` +
      (tab === 'upgrades' && Meta.data.legacySpent ? `<button class="btn" data-act="refund">${T`Zurücksetzen (+${Meta.data.legacySpent} Ruhm)`} <kbd>X</kbd></button>` : '') +
      (tab !== 'mastery' ? `<button class="btn" data-act="fame">${T('Woher kommt Ruhm?')} <kbd>I</kbd></button>` : '') + `${closeBtn()}</div>` +
      help;
    $('overlay-box').classList.add('wide', 'svcwin', 'cxwin');
    restore(mode);
    dn.mark();
  };
  const dn = detailNav('.lg-detail');   // → Beschreibung lesen (↑ ↓ scrollen), ← zurück
  const pick = i => { sel = i; msg = ''; notice = ''; dn.off(); };
  // Alles zurücksetzen: immer mit Rückfrage – der gesamte ausgegebene Ruhm (auch Ewiges Vermächtnis) kommt zurück
  const refund = () => {
    const spent = Meta.data.legacySpent || 0;
    if (tab !== 'upgrades' || !spent) return;
    confirmBox(T('Vermächtnis zurücksetzen?'), T`Alle Verbesserungen (auch das Ewige Vermächtnis) werden entfernt, Ihr erhaltet ${spent} Ruhm zurück und könnt neu verteilen.`, T('Zurücksetzen'),
      () => { Meta.refundUpgrades(); if (G.screen === 'menu') renderMenu(); openLegacy(tab, 0); }, () => { closeOverlay(); openLegacy(tab, sel); });
  };
  // Jeder Reiter merkt sich seine Auswahl (wie alle Listenfenster)
  const selBy = {};
  const setTab = id => { selBy[tab] = sel; tab = id; pick(selBy[id] || 0); draw('reset'); revealRow($('overlay-box').querySelector('.legacy-list .sel')); Tutorial.win('legacy:' + tab); };
  const step = dir => { setTab(cycleTab(LEGACY_TABS, tab, dir)); };
  openOverlay('', e => {
    const c = e.code, n = rows().length;
    if (dn.key(e)) return;
    if (c === 'Escape') return closeOverlay();
    if (c === 'Tab') { e.preventDefault(); return step(e.shiftKey ? -1 : 1); }
    if (c === 'KeyI' && tab !== 'mastery') return openChild(() => openGuide('mech', 'legacy'));   // „Woher kommt Ruhm?“ – Handbuch-Eintrag
    if (isUp(c)) { e.preventDefault(); pick(Math.max(0, sel - 1)); return draw('follow'); }
    if (isDown(c)) { e.preventDefault(); pick(Math.min(n - 1, sel + 1)); return draw('follow'); }
    if (c === 'Home' || c === 'End') { e.preventDefault(); pick(c === 'Home' ? 0 : n - 1); return draw('follow'); }
    if (c === 'Enter') { e.preventDefault(); buy(); }
    if (c === 'KeyX') { e.preventDefault(); refund(); }
  }, {
    buy, refund, close: closeOverlay,
    fame: () => openChild(() => openGuide('mech', 'legacy')),   // Handbuch „Vermächtnis & Ruhm“ – Esc führt hierher zurück
    // Doppelklick kauft
    dbl: a => { if (a[0] === 'r') { pick(Number(a.slice(1))); buy(); } },
    '*': a => { if (a.startsWith('t:')) return setTab(a.slice(2)); if (a[0] === 'r') { pick(Number(a.slice(1))); draw(); } },
  }, undefined, { reopen: () => openLegacy(tab, sel) });
  draw();
  Tutorial.win('legacy:' + tab);
}
