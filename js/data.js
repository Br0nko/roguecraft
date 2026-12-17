'use strict';
// Spieldaten: Klassen, Fähigkeiten, Monster, Bosse, Zonen, Gegenstände.
// Fähigkeiten: use(p, t) gibt einen String zurück, wenn sie fehlschlägt (keine Kosten, keine Runde).

// hp, atk, armor, crit, res.max: Grundwerte OHNE Attribute – Ausdauer, Stärke & Co. kommen obendrauf (siehe stats.js).
// attrs: Attribute auf Stufe 1 · grow: Zuwachs pro Stufe (Bruchteile sammeln sich an) · ranged: Waffenschaden über Beweglichkeit
const CLASSES = [
  {
    id: 'warrior', name: 'Krieger', color: '#c79c6e', role: 'Nahkampf · Robust',
    desc: 'Ein Meister der Waffen in schwerer Rüstung. Je wilder das Gefecht, desto verheerender seine Schläge.',
    special: 'Wut entsteht durch Schaden und verfällt außerhalb des Kampfes. Zweihänder, Waffe und Schild oder zwei Einhandwaffen.',
    hp: 24, hpPerLvl: 3, atk: [1, 4], armor: 2, crit: 0.03,   // Balance: starb auf Normal am häufigsten früh (Wut fehlt in den ersten Kämpfen) – 18 → 24
    attrs: { str: 10, agi: 6, sta: 10, spi: 4, int: 2 }, grow: { str: 1.1, agi: 0.4, sta: 1.25, spi: 0.3, int: 0.1 },
    res: { name: 'Wut', color: '#ff0000', max: 100, start: 0, regen: 0, decay: 2, onHit: 8, onHurt: 4 },
    abilities: ['heroic', 'thunder', 'charge', 'shieldwall'],
  },
  {
    id: 'mage', name: 'Magier', color: '#3fc7eb', role: 'Zauber · Zerbrechlich',
    desc: 'Ein Gelehrter der arkanen Künste. Vernichtet Gegner aus der Distanz, hält sie mit Frost auf Abstand – und verträgt selbst kaum einen Treffer.',
    special: 'Frostnova hält Gegner fest, direkter Schaden befreit sie. Ein Manaedelstein, einmal pro Ebene nutzbar.',
    hp: 18, hpPerLvl: 4, atk: [1, 3], armor: 1, crit: 0.06,   // Balance 1.0.2: 3 → 4 (R3: auf Normal/Heroisch/Mythisch die schwächste Klasse)
    attrs: { str: 2, agi: 4, sta: 6, spi: 9, int: 10 }, grow: { str: 0.1, agi: 0.2, sta: 1.15, spi: 0.9, int: 1.3 },
    res: { name: 'Mana', kind: 'mana', color: '#2f6fe0', max: 30, start: 30, regen: 0.55, oocMult: 4, perLvl: 3 },
    abilities: ['fireball', 'frostnova', 'blink', 'missiles'],
  },
  {
    id: 'rogue', name: 'Schurke', color: '#fff569', role: 'Nahkampf · Präzise', agiDmg: true,   // Waffenschaden aus Beweglichkeit (wie im MMO)
    desc: 'Ein Meuchler aus den Schatten. Wer ihn sieht, ist meist schon tot.',
    special: 'Finsterer Stoß sammelt Combopunkte (max. 5) für Finishing-Moves. Aus der Verstohlenheit doppelter Schaden. Zwei Einhandwaffen möglich.',
    hp: 18, hpPerLvl: 6, atk: [1, 4], armor: 2, crit: 0.09, dodge: 0.18,   // Balance: Nahkampf mit wenig Rüstung – lag früher hinten; 2026-11-30 Matrix: mit 7 je Stufe klar vorn (meiste Gesundheit, kaum frühe Tode) → 6
    attrs: { str: 8, agi: 12, sta: 9, spi: 3, int: 2 }, grow: { str: 1.0, agi: 1.3, sta: 1.3, spi: 0.3, int: 0.1 },
    res: { name: 'Energie', color: '#e8c81a', max: 100, start: 100, regen: 14, oocMult: 2 },
    combo: true,
    abilities: ['sinister', 'evis', 'vanish', 'kidney'],
  },
  {
    id: 'hunter', name: 'Jäger', color: '#abd473', role: 'Fernkampf · Begleiter',
    desc: 'Ein Kind der Wildnis. Während sein Begleittier die Gegner bindet, streckt der Jäger sie aus der Ferne nieder.',
    special: 'Startet mit einem Begleittier (Wolf, Bär oder Falke), das mitkämpft und mit ihm aufsteigt.',
    hp: 16, hpPerLvl: 3, atk: [0, 2], armor: 1, crit: 0.035, ranged: true,
    attrs: { str: 4, agi: 9, sta: 8, spi: 4, int: 3 }, grow: { str: 0.3, agi: 1.3, sta: 1.2, spi: 0.4, int: 0.2 },
    res: { name: 'Fokus', color: '#e8862a', max: 100, start: 100, regen: 6, oocMult: 2 },
    pet: true,
    abilities: ['arcane', 'concussive', 'mend', 'volley'],
  },
  {
    id: 'priest', name: 'Priester', color: '#ffffff', role: 'Zauber · Ausdauernd',
    desc: 'Diener von Licht und Schatten. Lässt Gegner langsam dahinsiechen, während Schilde und Heilung ihn am Leben halten.',
    special: 'Schaden über Zeit wirkt weiter, während er sich zurückzieht oder heilt.',
    hp: 16, hpPerLvl: 3, atk: [1, 3], armor: 1, crit: 0.035,   // Balance: früher zu zerbrechlich (viele Tode auf Ebene 2–6, später zu wenig Gesundheit)
    attrs: { str: 3, agi: 3, sta: 7, spi: 10, int: 9 }, grow: { str: 0.1, agi: 0.1, sta: 0.9, spi: 1.0, int: 1.2 },
    res: { name: 'Mana', kind: 'mana', color: '#2f6fe0', max: 42, start: 42, regen: 0.5, oocMult: 4, perLvl: 4 },
    abilities: ['swp', 'flash', 'pws', 'scream'],
  },
  {
    id: 'paladin', name: 'Paladin', color: '#f58cba', role: 'Nahkampf · Heilung',
    desc: 'Ein heiliger Streiter in schwerer Rüstung. Schlägt mit dem Licht zu, heilt sich selbst und hüllt sich im Notfall in einen göttlichen Schild.',
    special: 'Nahkämpfer mit Mana: Zaubermacht verstärkt Kreuzfahrerstoß, Weihe und Heilung.',
    hp: 17, hpPerLvl: 3, atk: [1, 4], armor: 2, crit: 0.03,
    attrs: { str: 9, agi: 4, sta: 9, spi: 6, int: 6 }, grow: { str: 1.0, agi: 0.2, sta: 1.2, spi: 0.5, int: 0.6 },
    res: { name: 'Mana', kind: 'mana', color: '#2f6fe0', max: 30, start: 30, regen: 0.5, oocMult: 4, perLvl: 3 },
    abilities: ['crusader', 'consecrate', 'holylight', 'divineshield'],
  },
  {
    id: 'warlock', name: 'Hexenmeister', color: '#8788ee', role: 'Zauber · Gebrechen',
    desc: 'Ein Beschwörer verbotener Mächte. Zersetzt Gegner mit Flüchen, versetzt sie in Furcht und zahlt mit dem eigenen Blut für neues Mana.',
    special: 'Ein Leerwandler kämpft mit und kehrt jede Ebene zurück. Ein Gesundheitsstein, einmal pro Ebene nutzbar.',
    hp: 16, hpPerLvl: 3, atk: [1, 3], armor: 1, crit: 0.04,
    attrs: { str: 2, agi: 3, sta: 8, spi: 7, int: 10 }, grow: { str: 0.1, agi: 0.1, sta: 1.1, spi: 0.8, int: 1.3 },
    res: { name: 'Mana', kind: 'mana', color: '#2f6fe0', max: 32, start: 32, regen: 0.5, oocMult: 4, perLvl: 3 },
    pet: true, petType: 'voidwalker',
    abilities: ['corruption', 'shadowbolt', 'lifetap', 'fearbolt'],
  },
  {
    id: 'druid', name: 'Druide', color: '#ff7d0a', role: 'Zauber · Vielseitig',
    desc: 'Ein Hüter der Natur. Wirkt Zorn und Mondfeuer aus der Distanz, heilt mit Nachwachsen und hält Gegner mit Wurzeln fest.',
    special: 'Schaden, Heilung über Zeit und Kontrolle – mit der Spezialisierung wird er zum Raubtier, Tank, Heiler oder Zauberer.',
    hp: 17, hpPerLvl: 3, atk: [1, 3], armor: 1, crit: 0.04,   // Balance: niedrigste Gesundheit aller Klassen, auf Mythisch klar hinten – 13 → 17, Ausdauer-Wachstum 0,95 → 1,1
    attrs: { str: 4, agi: 5, sta: 8, spi: 8, int: 9 }, grow: { str: 0.3, agi: 0.4, sta: 1.1, spi: 0.8, int: 1.1 },
    res: { name: 'Mana', kind: 'mana', color: '#2f6fe0', max: 34, start: 34, regen: 0.55, oocMult: 4, perLvl: 3 },
    abilities: ['wrathbolt', 'moonfire', 'regrowth', 'roots'],
  },
  {
    id: 'shaman', name: 'Schamane', color: '#0070de', role: 'Zauber · Totems',
    desc: 'Ein Rufer der Elemente. Schleudert Blitze und stellt Totems auf, die für ihn kämpfen, heilen und Gegner bremsen.',
    special: 'Totems wirken einige Runden und werden auch angegriffen – höchstens eines je Art. Ein Ankh rettet alle 3 Ebenen einmal vor dem Tod.',
    hp: 16, hpPerLvl: 3, atk: [1, 3], armor: 2, crit: 0.04,
    attrs: { str: 7, agi: 4, sta: 9, spi: 7, int: 8 }, grow: { str: 0.8, agi: 0.2, sta: 1.15, spi: 0.6, int: 0.8 },
    res: { name: 'Mana', kind: 'mana', color: '#2f6fe0', max: 32, start: 32, regen: 0.5, oocMult: 4, perLvl: 3 },
    abilities: ['lightning', 'searing', 'healingstream', 'earthbind'],
  },
];

// level: erst ab dieser Stufe verfügbar · aoe: Radius um Euch (für die Reichweitenanzeige) · aoeTarget: Radius um das Ziel
const ABILITIES = {
  // ---------- 4. Fähigkeiten (ab Stufe 3) ----------
  shieldwall: {
    name: 'Schildwall', short: 'Wall', cost: 10, cd: 14, target: 'self', level: 3,
    desc: '4 Runden lang −50% erlittener Schaden.',
    use(p) {
      addEffect(p, fx('shieldwall', { turns: 4 + 2 * tal('unstoppable') }));
      if (tal('unstoppable')) heal(p, p.maxHp * 0.2, this.name);
      log(T('Ihr hebt den Schild – Schildwall!'), 'heal');
    },
  },
  missiles: {
    name: 'Arkane Geschosse', short: 'Geschoss', cost: 14, cd: 3, target: 'enemy', range: 7, level: 3,
    desc: 'Drei Geschosse, je 3–5 (+(Stufe +Zaubermacht)/2) Arkanschaden. Fällt das Ziel, springen die übrigen auf den nächsten Gegner über.',
    use(p, t) {
      let cur = t;
      for (let i = 0; i < 3 + tal('barrage'); i++) {
        if (!cur || cur.hp <= 0) cur = visibleEnemies().filter(e => cheb(p, e) <= 7).sort((a, b) => cheb(p, a) - cheb(p, b))[0];
        if (!cur) break;
        flashLine(p, cur, '#d8a0ff');
        dealDamage(p, cur, (RUN.rng.int(3, 5) + Math.floor((p.level + p.spell) / 2)) * (1 + 0.12 * tal('m_missiles')), { ability: this.name, color: '#e0b8ff' });
      }
    },
  },
  kidney: {
    name: 'Nierenhieb', short: 'Niere', cost: 25, cd: 8, target: 'enemy', range: 1, level: 3,
    desc: 'Finishing-Move: betäubt das Ziel 1 Runde, +1 Runde je 2 Combopunkte.',
    use(p, t) {
      if (p.combo < 1) return T('Keine Combopunkte.');
      if (isBossLike(t)) return T('Bosse, Mini-Bosse und rare Gegner sind immun.');   // nichts verbrauchen
      const turns = 1 + Math.floor(p.combo / 2);
      addEffect(t, fx('stun', { turns }));
      alertMonster(t);
      p.combo = 0;
      log(turns === 1 ? T`Nierenhieb! ${t.name} ist 1 Runde betäubt.` : T`Nierenhieb! ${t.name} ist ${turns} Runden betäubt.`, 'hit');
    },
  },
  volley: {
    name: 'Salve', short: 'Salve', cost: 40, cd: 6, target: 'enemy', range: 8, level: 3, aoeTarget: 2,
    desc: '80% Waffenschaden +2 am Ziel und allen Gegnern im Umkreis von 2 Feldern darum.',
    use(p, t) {
      for (const e of visibleEnemies().filter(e => cheb(e, t) <= 2)) {
        flashLine(p, e, '#e0e0a0');
        dealDamage(p, e, roll(p.atk) * 0.8 + 2, { ability: this.name });
        if (tal('crippling') && e.hp > 0) addEffect(e, fx('slow', { turns: 2 }));
      }
    },
  },
  scream: {
    name: 'Psychischer Schrei', short: 'Schrei', cost: 15, cd: 12, target: 'none', level: 3, aoe: 2,
    desc: 'Alle Gegner im Umkreis von 2 Feldern fliehen 3 Runden lang in Furcht.',
    use(p) {
      const hits = enemiesNear(p, 2).filter(e => hasLos(p, e));
      if (!hits.length) return T('Keine Gegner in Reichweite.');
      if (hits.every(isBossLike)) return T('Bosse, Mini-Bosse und rare Gegner sind immun.');   // nichts verbrauchen
      for (const e of hits) { alertMonster(e); addEffect(e, fx('fear', { turns: 3 })); }
      log(T('Ein markerschütternder Schrei!'), 'hit');
    },
  },

  // ---------- Krieger ----------
  heroic: {
    name: 'Heldenhafter Stoß', short: 'Stoß', cost: 20, cd: 0, target: 'enemy', range: 1,
    desc: '160% Waffenschaden +2.',
    use(p, t) {
      const mult = tal('execute') && t.hp < t.maxHp * execHp() ? 3.2 : 1.6;
      const dmg = dealDamage(p, t, roll(p.atk) * mult + 2, { ability: this.name });
      if (tal('bloodrage') && dmg > 0) heal(p, dmg * 0.3, 'Blutrausch');
      onPlayerMeleeHit(t, dmg);
      const second = tal('cleave') && enemiesNear(p, 1).find(e => e !== t && e.hp > 0);
      if (second) dealDamage(p, second, (roll(p.atk) * 1.6 + 2) * 0.4 * tal('cleave'), { ability: TALENTS.cleave.name });   // Spalten: 40% je Rang
    },
  },
  thunder: {
    name: 'Donnerknall', short: 'Donner', cost: 25, cd: 5, target: 'none', aoe: () => 1 + tal('thunderclap'),
    desc: '80% Waffenschaden an allen angrenzenden Gegnern, verlangsamt sie 3 Runden.',
    use(p) {
      const adj = enemiesNear(p, 1 + tal('thunderclap')).filter(e => hasLos(p, e));
      if (!adj.length) return T('Keine Gegner in Reichweite.');
      for (const e of adj) {
        dealDamage(p, e, roll(p.atk) * 0.8, { ability: this.name });
        if (e.hp > 0) addEffect(e, fx('slow', { turns: 3 }));
        if (e.hp > 0 && tal('w_sweep')) addEffect(e, fx('stun', { turns: 1 }));   // Weitreichende Stöße
      }
    },
  },
  charge: {
    name: 'Sturmangriff', short: 'Sturm', cost: 0, cd: 8, target: 'enemy', range: 6, minRange: 2,
    desc: 'Stürmt auf das Ziel zu, betäubt es 1 Runde und erzeugt 25 Wut.',
    use(p, t) {
      let last = null;
      for (const c of lineCells(p.x, p.y, t.x, t.y).slice(1, -1)) {
        if (!isFree(c.x, c.y)) break;
        last = c;
      }
      if (!last || cheb(last, t) > 1) return T('Der Weg ist versperrt.');
      // Nie mitten in der Lava landen: lieber ein lavafreies Feld neben dem Ziel (das nächste zum Helden)
      if (isLava(last.x, last.y)) {
        last = DIRS8.map(([dx, dy]) => ({ x: t.x + dx, y: t.y + dy })).filter(c => isFree(c.x, c.y) && !isLava(c.x, c.y)).sort((a, b) => cheb(a, p) - cheb(b, p))[0];
        if (!last) return T('Neben dem Ziel ist nur Lava.');
      }
      p.x = last.x; p.y = last.y;
      addEffect(t, fx('stun', { turns: 1 + tal('charge2') }));
      gainRes(p, 25 + 10 * tal('ragebreak'));
      alertMonster(t);
      log(T`Ihr stürmt auf ${t.name} zu!`, 'hit');
      pickupItems();
    },
  },

  // ---------- Magier ----------
  fireball: {
    name: 'Feuerball', short: 'Feuer', cost: 10, cd: 0, target: 'enemy', range: 7,
    desc: '4–7 (+Stufe +Zaubermacht) Feuerschaden, danach 3 Runden lang 2 (+Stufe/3) Brandschaden pro Runde.',
    use(p, t) {
      flashLine(p, t, '#ff7a2a');
      const shatter = tal('shatter') && hasEffect(t, 'stun') ? 3 : 1;
      if (shatter > 1) log(T('Zertrümmern!'), 'crit');
      dealDamage(p, t, (RUN.rng.int(4, 7) + p.level + p.spell + 2 * tal('firepower')) * shatter, { ability: this.name, color: '#ffa04a' });
      if (tal('flamestrike')) {
        const jump = enemies().find(e => e !== t && e.hp > 0 && cheb(e, t) <= 2 && isVisible(e.x, e.y));
        if (jump) { flashLine(t, jump, '#ff7a2a'); dealDamage(p, jump, (RUN.rng.int(4, 7) + p.level + p.spell + 2 * tal('firepower')) * 0.5, { ability: TALENTS.flamestrike.name, color: '#ffa04a' }); }
      }
      const ig = tal('ignite');
      if (t.hp > 0) addEffect(t, fx('burn', { dmg: 2 + ig + Math.floor(p.level / 3), turns: 3 + 2 * ig }));
    },
  },
  frostnova: {
    name: 'Frostnova', short: 'Nova', cost: 15, cd: 7, target: 'none', aoe: 2,
    desc: '2–4 (+Stufe/2 +Zaubermacht/2) Frostschaden an allen Gegnern im Umkreis von 2 Feldern, friert sie 3 Runden lang ein. Direkter Schaden befreit sie.',
    use(p) {
      const hits = enemiesNear(p, 2).filter(e => hasLos(p, e));
      if (!hits.length) return T('Keine Gegner in Reichweite.');
      for (const e of hits) {
        dealDamage(p, e, RUN.rng.int(2, 4) + Math.floor(p.level / 2) + Math.floor(p.spell / 2), { ability: this.name, color: '#9fe0ff' });
        if (e.hp > 0) addEffect(e, fx('freeze', { turns: 3 + tal('frostgrip'), breakOnDamage: true, root: true }));   // festgehalten (113)
      }
      if (tal('h_icebarrier')) addEffect(p, { id: 'shield', type: 'shield', name: TALENTS.h_icebarrier.name, amount: Math.round(p.maxHp * (tal('h_icebarrier') >= 2 ? 0.35 : 0.2)), turns: 6 });
    },
  },
  blink: {
    name: 'Blinzeln', short: 'Blink', cost: 12, cd: 10, target: 'none',
    desc: 'Teleportiert bis zu 5 Felder in die letzte Bewegungsrichtung, auch durch Gegner. Hebt Verlangsamung und Einfrieren auf.',
    use(p) {
      const [dx, dy] = p.lastDir;
      let dest = null;
      for (let i = 1; i <= 5; i++) {
        const nx = p.x + dx * i, ny = p.y + dy * i;
        if (isWall(nx, ny)) break;
        if (isFree(nx, ny) && !isLava(nx, ny)) dest = { x: nx, y: ny };
      }
      if (!dest) return T('Kein Platz zum Blinzeln.');
      flashLine(p, dest, '#c8a0ff');
      p.x = dest.x; p.y = dest.y;
      removeEffect(p, 'slow');
      if ((getEffect(p, 'stun') || {}).name === 'Eingefroren') removeEffect(p, 'stun');
      log(T('Ihr blinzelt davon.'), 'info');
      pickupItems();
    },
  },

  // ---------- Schurke ----------
  sinister: {
    name: 'Finsterer Stoß', short: 'Stoß', cost: 35, cd: 0, target: 'enemy', range: 1,
    desc: '140% Waffenschaden +2. Erzeugt 1 Combopunkt.',
    use(p, t) {
      const dmg = dealDamage(p, t, roll(p.atk) * 1.4 + 2, { ability: this.name });
      const crit = RUN.lastCrit;   // vor onPlayerMeleeHit – dessen Zusatztreffer setzen lastCrit neu
      onPlayerMeleeHit(t, dmg);
      const extra = crit && tal('lucky') && RUN.rng.chance(0.5 * tal('lucky')) ? 1 : 0;   // Glückstreffer: wie „Siegel des Schicksals“
      if (extra) floater(p, '+2 Combo', '#ffb020');
      p.combo = Math.min(5, p.combo + 1 + extra);
    },
  },
  evis: {
    name: 'Ausweiden', short: 'Ausw.', cost: 35, cd: 0, target: 'enemy', range: 1,
    desc: 'Finishing-Move: Waffenschaden + (4 + Stufe) je Combopunkt. Genesung: heilt Euch um 5% Eurer max. Gesundheit je Combopunkt.',
    use(p, t) {
      if (p.combo < 1) return T('Keine Combopunkte.');
      const base = (roll(p.atk) + p.combo * (4 + p.level)) * (1 + 0.15 * tal('ruthless')) * (tal('r_execute') && t.hp < t.maxHp * execHp() ? 2 : 1);   // Gezielte Hinrichtung
      const dmg = dealDamage(p, t, base, { ability: this.name, crit: tal('h_coldblood') && p.combo >= (tal('h_coldblood') >= 2 ? 4 : 5) });
      onPlayerMeleeHit(t, dmg);
      if (tal('h_fanblades')) heroSplash(p, t, base * 0.5 * tal('h_fanblades'), TALENTS.h_fanblades.name);
      heal(p, p.maxHp * 0.05 * p.combo, T('Genesung'), true);   // Genesung: die einzige Selbstheilung des Schurken (sonst nur Tränke) – Balance: 3% → 5% (wenig Rüstung, Ausweichen wird in den Eiskavernen ausgehebelt)
      if (tal('relentless')) gainRes(p, 5 * p.combo);
      p.combo = 0;
    },
  },
  vanish: {
    name: 'Verschwinden', short: 'Versch.', cost: 0, cd: 15, target: 'none', keepStealth: true,
    desc: '10 Runden Verstohlenheit: Gegner verlieren Euch aus den Augen, der nächste Angriff verursacht doppelten Schaden.',
    use(p) {
      addEffect(p, fx('stealth', { turns: 10 }));
      for (const e of enemies()) { e.aware = false; if (e.threat) delete e.threat[p.id]; }   // auch die Bedrohung ist weg
      log(T('Ihr verschwindet in den Schatten.'), 'info');
    },
  },

  // ---------- Jäger ----------
  arcane: {
    name: 'Arkaner Schuss', short: 'Arkan', cost: 25, cd: 0, target: 'enemy', range: 8,
    desc: '120% Waffenschaden +3 Arkanschaden.',
    use(p, t) {
      flashLine(p, t, '#c08aff');
      const base = (roll(p.atk) * 1.2 + 3 + 2 * tal('marksman')) * (tal('headshot') && t.hp > t.maxHp * 0.8 ? 2 : 1);
      if (tal('multishot')) {
        const second = enemies().find(e => e !== t && cheb(e, t) <= 2 && isVisible(e.x, e.y));
        if (second) { flashLine(p, second, '#c08aff'); dealDamage(p, second, base * 0.6, { ability: T('Mehrfachschuss'), color: '#d8b0ff' }); }
      }
      dealDamage(p, t, base, { ability: this.name, color: '#d8b0ff' });
    },
  },
  concussive: {
    name: 'Erschütternder Schuss', short: 'Ersch.', cost: 20, cd: 5, target: 'enemy', range: 8,
    desc: '50% Waffenschaden +1, verlangsamt das Ziel 4 Runden.',
    use(p, t) {
      flashLine(p, t, '#d0d0d0');
      dealDamage(p, t, roll(p.atk) * (tal('hu_loose') ? 2.5 : 0.5) + 1, { ability: this.name });   // Lockerer Schuss
      if (t.hp > 0) addEffect(t, fx('slow', { turns: 4 }));
      if (t.hp > 0 && tal('concuss2')) addEffect(t, fx('stun', { turns: 1 }));
    },
  },
  mend: {
    name: 'Tier heilen', short: 'Tier', cost: 30, cd: 10, target: 'none',
    desc: 'Ruft Euer Begleittier herbei, falls es gefallen ist – sonst wird es um 50% seiner max. Gesundheit geheilt.',
    use(p) {
      const pet = RUN.pet;
      if (!pet || pet.hp <= 0) {
        const pos = freeAdjacent(p);
        if (!pos) return T('Kein Platz für Euer Begleittier.');
        RUN.pet = makePet(p, pos.x, pos.y);
        RUN.entities.push(RUN.pet);
        log(T`${RUN.pet.name} eilt an Eure Seite.`, 'heal');
        return;
      }
      if (pet.hp >= pet.maxHp) return T('Euer Begleittier ist unverletzt.');
      heal(pet, pet.maxHp * 0.5, this.name);
    },
  },

  // ---------- Priester ----------
  swp: {
    name: 'Schattenwort: Schmerz', short: 'Schmerz', cost: 8, cd: 0, target: 'enemy', range: 7,
    desc: '6 Runden lang 2 (+(Stufe +Zaubermacht)/2) Schattenschaden pro Runde.',
    use(p, t) {
      flashLine(p, t, '#9a6aff');
      addEffect(t, { id: 'swp', type: 'dot', name: this.name, dmg: Math.round((2 + Math.floor((p.level + p.spell) / 2) + tal('swp2')) * (1 + 0.2 * tal('h_shadowform'))), turns: 6 + 2 * tal('painbringer'), color: '#b48cff',
        vamp: tal('vampiric') ? 0.5 : 0 });
      alertMonster(t);
      log(T`${t.name} leidet unter ${this.name}.`, 'hit');
    },
  },
  flash: {
    name: 'Blitzheilung', short: 'Heilen', cost: 14, cd: 0, target: 'self',
    desc: 'Heilt das verletzteste Ziel in 5 Feldern (auch Euch) um 10 (+3 × Stufe +1,5 × Zaubermacht).',
    use(p) {
      const t = healTarget(p);
      if (!t) return T('Alle sind unverletzt.');
      heal(t, (10 + 3 * p.level + 1.5 * p.spell + 5 * tal('blessed')) * (tal('h_prayer') >= 2 ? 1.25 : 1), this.name);
      if (tal('lightwell')) addEffect(p, { id: 'lightwell', type: 'hot', name: 'Lichtbrunnen', heal: 3 + Math.floor(p.level / 3), turns: 4 });
      if (tal('h_prayer')) addEffect(p, { id: 'renew', type: 'hot', name: ABILITIES.renew.name, heal: Math.round(4 + p.level / 2 + p.spell / 2), turns: 8 });
    },
  },
  pws: {
    name: 'Machtwort: Schild', short: 'Schild', cost: 15, cd: 10, target: 'self',
    desc: 'Ein Schild um das verletzteste Ziel in 5 Feldern (auch Euch) absorbiert 10 Runden lang 12 (+2 × Stufe +1,5 × Zaubermacht) Schaden.',
    use(p) {
      const t = healTarget(p, true);
      // Disziplin: +40% · Machtwort: Barriere (Heldentalent, Rang II): +25%
      addEffect(t, { id: 'shield', type: 'shield', name: 'Machtwort: Schild', amount: Math.round((12 + 2 * p.level + 1.5 * p.spell + 6 * tal('shield2')) * (1 + 0.1 * tal('pr_shield')) * (p.spec === 'disc' ? 1.4 : 1) * (tal('h_barrier') >= 2 ? 1.25 : 1)), turns: 10 });
      log(t === p ? T('Ein heiliger Schild umgibt Euch.') : T`Ein heiliger Schild umgibt ${t.name}.`, 'heal');
    },
  },
};

// ---------- Paladin, Hexenmeister, Druide ----------
Object.assign(ABILITIES, {
  crusader: {
    name: 'Kreuzfahrerstoß', short: 'Kreuz', cost: 6, cd: 0, target: 'enemy', range: 1,
    desc: '140% Waffenschaden +2 (+Zaubermacht/2).',
    use(p, t) {
      const d = dealDamage(p, t, roll(p.atk) * 1.4 + 2 + p.spell / 2 + tal('zeal') * 2, { ability: this.name, color: '#ffe080' });
      onPlayerMeleeHit(t, d);
      if (tal('righteous') && d > 0) heal(p, d * 0.25, T('Rechtschaffenheit'), true);
      if (tal('h_artofwar') && p.cds.verdict && RUN.rng.chance(0.25 * tal('h_artofwar'))) { delete p.cds.verdict; floater(p, TALENTS.h_artofwar.name, HERO_COLOR); }
    },
  },
  // Bodenfeld: weiht 3×3 Felder um den Paladin für CONSECRATE.turns Runden (siehe tickConsecration)
  consecrate: {
    name: 'Weihe', short: 'Weihe', cost: 12, cd: 5, target: 'none', aoe: 1,
    desc: 'Weiht den Boden um Euch (3×3 Felder) für 5 Runden: Gegner darauf erleiden pro Runde 40% Waffenschaden +1 (+40% Zaubermacht) Heiligschaden.',
    use(p) {
      if (!enemiesNear(p, 1).some(e => hasLos(p, e))) return T('Keine Gegner in Reichweite.');
      RUN.floor.consecration = { x: p.x, y: p.y, turns: CONSECRATE.turns };
      log(T('Geweihter Boden flammt unter Euch auf.'), 'heal');   // erster Schaden am Ende dieser Runde (endTurn)
    },
  },
  holylight: {
    name: 'Heiliges Licht', short: 'Licht', cost: 14, cd: 3, target: 'self',
    desc: 'Heilt das verletzteste Ziel in 5 Feldern (auch Euch) um 12 (+3 × Stufe +Zaubermacht).',
    use(p) {
      const t = healTarget(p);
      if (!t) return T('Alle sind unverletzt.');
      const amount = (12 + 3 * p.level + p.spell) * (1 + 0.15 * tal('purity')) * (p.spec === 'holypal' ? 1.3 : 1);   // Lichtenergie (Heilig-Paladin)
      heal(t, amount, this.name);
      // Flamme des Glaubens: der jeweils andere (Ihr bzw. ein verletzter Begleiter) erhält die Hälfte
      const other = tal('pa_beacon') && (t === p ? allies().find(a => a.kind !== 'totem' && a.hp > 0 && a.hp < a.maxHp && cheb(a, p) <= 5) : p);
      if (other && other.hp < other.maxHp) heal(other, amount * 0.5, TALENTS.pa_beacon.name);
      if (tal('sacred')) addEffect(t, { id: 'shield', type: 'shield', name: 'Geheiligter Schild', amount: Math.round(amount * 0.5), turns: 8 });
    },
  },
  divineshield: {
    name: 'Gottesschild', short: 'Gottes', cost: 15, cd: 24, target: 'self', level: 3,
    desc: 'Macht Euch 3 Runden lang unverwundbar.',
    use(p) {
      addEffect(p, { id: 'divine', type: 'buff', name: 'Gottesschild', turns: tal('h_divineguard') >= 2 ? 5 : 3 });   // unverwundbar (dealDamage)
      if (tal('divinegrace')) heal(p, p.maxHp * 0.5, this.name);
      log(T('Göttliches Licht umgibt Euch – nichts kann Euch verletzen!'), 'heal');
    },
  },
  corruption: {
    name: 'Verderbnis', short: 'Verderb.', cost: 8, cd: 0, target: 'enemy', range: 7,
    desc: '6 Runden lang 2 (+(Stufe +Zaubermacht)/2) Schattenschaden pro Runde.',
    use(p, t) {
      flashLine(p, t, '#9a6aff');
      addEffect(t, { id: 'corruption', type: 'dot', name: this.name, dmg: 2 + Math.floor((p.level + p.spell) / 2) + tal('agony'), turns: 6, color: '#b48cff',
        vamp: tal('siphon') ? 0.3 : 0 });
      alertMonster(t);
      log(T`${t.name} leidet unter ${this.name}.`, 'hit');
    },
  },
  shadowbolt: {
    name: 'Schattenblitz', short: 'Blitz', cost: 12, cd: 0, target: 'enemy', range: 7,
    desc: '5–8 (+Stufe +Zaubermacht) Schattenschaden.',
    use(p, t) {
      flashLine(p, t, '#8a5aff');
      const dmg = RUN.rng.int(5, 8) + p.level + p.spell + 2 * tal('bane');
      dealDamage(p, t, dmg, { ability: this.name, color: '#b08aff' });
      // Verheerung: manchmal ein zweites Ziel nahe dem ersten
      const o2 = tal('wl_havoc') && RUN.rng.chance(0.3) && visibleEnemies().find(e => e !== t && e.hp > 0 && cheb(e, t) <= 2);
      if (o2) { flashLine(t, o2, '#8a5aff'); dealDamage(p, o2, dmg, { ability: TALENTS.wl_havoc.name, color: '#b08aff' }); }
      if (tal('h_backlash') && p.cds.chaosbolt && RUN.rng.chance(0.25 * tal('h_backlash'))) { delete p.cds.chaosbolt; floater(p, TALENTS.h_backlash.name, HERO_COLOR); }
    },
  },
  lifetap: {
    name: 'Aderlass', short: 'Ader', cost: 0, cd: 3, target: 'self',
    desc: 'Opfert 15% max. Gesundheit für 35% max. Mana.',
    use(p) {
      const cost = Math.ceil(p.maxHp * (0.15 - 0.03 * tal('bloodpact')));
      if (p.hp <= cost) return T('Ihr seid zu schwach für einen Aderlass.');
      if (p.res >= p.resMax) return T('Euer Mana ist bereits voll.');
      p.hp -= cost;
      gainRes(p, p.resMax * (0.35 + 0.1 * tal('darkpact')));
      floater(p, `-${cost}`, '#ff4a4a');
      log(T`Ihr opfert ${cost} Gesundheit für frisches Mana.`, 'info');
    },
  },
  fearbolt: {
    name: 'Furcht', short: 'Furcht', cost: 12, cd: 10, target: 'enemy', range: 6, level: 3,
    desc: 'Das Ziel flieht 4 Runden lang in Furcht.',
    use(p, t) {
      if (isBossLike(t)) return T('Bosse, Mini-Bosse und rare Gegner sind immun.');
      alertMonster(t);
      addEffect(t, fx('fear', { turns: 4 }));
      if (tal('soulburn')) addEffect(t, { id: 'soulburn', type: 'dot', name: 'Seelenbrand', dmg: 3 + Math.floor(p.level / 2), turns: 4, color: '#b48cff' });
      log(T`${t.name} flieht in Panik!`, 'hit');
    },
  },
  wrathbolt: {
    name: 'Zorn', short: 'Zorn', cost: 9, cd: 0, target: 'enemy', range: 7,
    desc: '4–7 (+Stufe +Zaubermacht) Naturschaden.',
    use(p, t) {
      flashLine(p, t, '#9be060');
      dealDamage(p, t, (RUN.rng.int(4, 7) + p.level + p.spell + 2 * tal('moonkin')) * (tal('sunwrath') && hasEffect(t, 'moonfire') ? 1.5 : 1), { ability: this.name, color: '#b8f080' });
    },
  },
  moonfire: {
    name: 'Mondfeuer', short: 'Mond', cost: 10, cd: 0, target: 'enemy', range: 7,
    desc: '3 (+Stufe/2 +Zaubermacht/2) Arkanschaden, danach 4 Runden lang 2 (+Stufe/2) pro Runde.',
    use(p, t) {
      flashLine(p, t, '#c0a0ff');
      // Sternenregen: auch alle Gegner neben dem Ziel
      const hits = [t, ...(tal('dr_starfall') ? enemies().filter(e => e !== t && e.hp > 0 && cheb(e, t) <= 1) : [])];
      for (const e of hits) {
        if (e !== t) flashLine(t, e, '#c0a0ff');
        dealDamage(p, e, 3 + Math.floor(p.level / 2) + p.spell / 2, { ability: this.name, color: '#d0b0ff' });
        if (e.hp > 0) addEffect(e, { id: 'moonfire', type: 'dot', name: this.name, dmg: 2 + Math.floor(p.level / 2) + tal('starlight'), turns: 4 + 2 * tal('moonglow') + (p.spec === 'balance' ? 2 : 0), color: '#c0a0ff' });   // Mondglanz (Gleichgewicht)
      }
    },
  },
  regrowth: {
    name: 'Nachwachsen', short: 'Nachw.', cost: 14, cd: 3, target: 'self',
    desc: 'Heilt das verletzteste Ziel in 5 Feldern (auch Euch) um 8 (+2 × Stufe +Zaubermacht/2), danach 4 Runden lang um 3 (+Stufe/3) pro Runde.',
    use(p) {
      const t = healTarget(p);
      if (!t) return T('Alle sind unverletzt.');
      heal(t, (8 + 2 * p.level + p.spell / 2) * (1 + 0.15 * tal('nature')), this.name);   // Zaubermacht/2: wuchs mit vollem Vermächtnis zu stark
      addEffect(t, { id: 'regrowth', type: 'hot', name: this.name, heal: 3 + tal('nature') + Math.floor(p.level / 3), turns: 4 });
    },
  },
  roots: {
    name: 'Wucherwurzeln', short: 'Wurzeln', cost: 12, cd: 8, target: 'enemy', range: 7, level: 3, aoeTarget: 1,
    desc: 'Hält das Ziel und alle angrenzenden Gegner 3 Runden lang fest. Direkter Schaden befreit sie.',
    use(p, t) {
      const xs = visibleEnemies().filter(e => cheb(e, t) <= 1);
      if (xs.every(isBossLike)) return T('Bosse, Mini-Bosse und rare Gegner sind immun.');   // nichts verbrauchen
      for (const e of xs) {
        alertMonster(e);
        addEffect(e, { id: 'stun', type: 'stun', name: 'Festgehalten', turns: 3 + tal('thornvines'), breakOnDamage: !tal('grasp'), root: true });   // zaubern und Angrenzende schlagen geht
        if (tal('grasp')) addEffect(e, { id: 'thorns', type: 'dot', name: 'Naturgriff', dmg: 2 + Math.floor(p.level / 3), turns: 3, color: '#9be060' });
      }
      log(T('Wurzeln brechen aus dem Boden!'), 'hit');
    },
  },
  // ---------- Schamane: Blitzschlag und drei Totems (Totems: siehe TOTEM_TYPES/placeTotem in game.js) ----------
  lightning: {
    name: 'Blitzschlag', short: 'Blitz', cost: 9, cd: 0, target: 'enemy', range: 7,
    desc: '5–8 (+Stufe +Zaubermacht) Naturschaden.',
    use(p, t) {
      flashLine(p, t, '#9fd0ff');
      const dmg = RUN.rng.int(5, 8) + p.level + p.spell + 3 * tal('concussion');
      dealDamage(p, t, dmg, { ability: this.name, color: '#bfe0ff' });
      // Überladung (Schlüsseltalent): manchmal ein zweiter Blitz mit halbem Schaden
      if (tal('overload') && t.hp > 0 && RUN.rng.chance(0.3)) { flashLine(p, t, '#ffffff'); dealDamage(p, t, dmg / 2, { ability: T('Überladung'), color: '#ffffff', proc: true }); }
      if (tal('h_stormcall') && p.cds.chainlightning && RUN.rng.chance(0.25 * tal('h_stormcall'))) { delete p.cds.chainlightning; floater(p, TALENTS.h_stormcall.name, HERO_COLOR); }
    },
  },
  searing: {
    name: 'Totem der Verbrennung', short: 'Verbr.', cost: 10, cd: 4, target: 'none',
    desc: 'Totem (8 Runden): feuert pro Runde auf den nächsten Gegner im Umkreis von 4 Feldern: 2 (+Stufe/2 +Zaubermacht/3) Feuerschaden.',
    use(p) {
      if (!visibleEnemies().some(e => cheb(e, p) <= 4)) return T('Keine Gegner in Reichweite.');
      return placeTotem(p, 'searing');
    },
  },
  healingstream: {
    name: 'Totem des heilenden Flusses', short: 'Heilfluss', cost: 12, cd: 6, target: 'none',
    desc: 'Totem (8 Runden): heilt Euch und Eure Begleiter im Umkreis von 3 Feldern pro Runde um 2 (+Stufe/3 +Zaubermacht/4).',
    use(p) {
      if (p.hp >= p.maxHp && !allies().some(a => a.kind !== 'totem' && a.hp < a.maxHp)) return T('Alle sind unverletzt.');
      return placeTotem(p, 'healingstream');
    },
  },
  earthbind: {
    name: 'Totem der Erdbindung', short: 'Erdbind.', cost: 10, cd: 10, target: 'none', level: 3, aoe: 3,
    desc: 'Totem (6 Runden): verlangsamt Gegner im Umkreis von 3 Feldern.',
    use(p) {
      if (!visibleEnemies().some(e => cheb(e, p) <= 3)) return T('Keine Gegner in Reichweite.');
      return placeTotem(p, 'earthbind');
    },
  },
});

// minD/maxD: Ebenen, auf denen das Monster auftaucht · w: Gewicht · pack: Gruppengröße
const MONSTERS = {
  rat:     { name: 'Tunnelratte', glyph: 'r', color: '#a68b6a', hp: 5, atk: [1, 2], armor: 0, speed: 110, xp: 3, minD: 1, maxD: 3, w: 3, pack: [2, 3] },
  kobold:  { name: 'Kobold-Buddler', glyph: 'k', color: '#d9a441', hp: 9, atk: [1, 4], armor: 1, speed: 100, xp: 6, minD: 1, maxD: 4, w: 4, pack: [1, 3] },
  kgeo:    { name: 'Kobold-Geomant', glyph: 'k', color: '#e070e0', hp: 7, atk: [1, 2], armor: 0, speed: 100, xp: 9, minD: 1, maxD: 5, w: 2, pack: [1, 1],
             spell: { name: 'Feuerblitz', school: 'Feuer', range: 5, dmg: [2, 4], cd: 3, color: '#ff7a2a' } },
  wolf:    { name: 'Grauwolf', glyph: 'w', color: '#9aa0a6', hp: 11, atk: [2, 4], armor: 1, speed: 140, xp: 9, minD: 2, maxD: 5, w: 2, pack: [1, 2] },
  gnoll:   { name: 'Gnoll-Plünderer', glyph: 'g', color: '#c08a4a', hp: 16, atk: [2, 6], armor: 2, speed: 100, xp: 13, minD: 2, maxD: 6, w: 2, pack: [1, 2] },
  skel:    { name: 'Skelettkrieger', glyph: 's', color: '#e8e4d4', hp: 18, atk: [2, 5], armor: 3, speed: 100, xp: 17, minD: 4, maxD: 9, w: 2, pack: [1, 2] },
  ghoul:   { name: 'Ghul', glyph: 'z', color: '#8fbf5a', hp: 24, atk: [3, 7], armor: 2, speed: 90, xp: 19, minD: 5, maxD: 10, w: 2, pack: [1, 2] },
  cultist: { name: 'Aschekultist', glyph: 'c', color: '#9a6ae0', hp: 15, atk: [2, 4], armor: 1, speed: 100, xp: 21, minD: 5, maxD: 10, w: 2, pack: [1, 1],
             spell: { name: 'Schattenblitz', school: 'Schatten', range: 6, dmg: [4, 7], cd: 3, color: '#a070ff' } },
  spider:  { name: 'Höhlenspinne', glyph: 'a', color: '#6aa06a', hp: 22, atk: [3, 6], armor: 2, speed: 120, xp: 22, minD: 5, maxD: 12, w: 2, pack: [1, 2],
             poison: { dmg: 2, turns: 4 } },
  ogre:    { name: 'Oger-Schläger', glyph: 'O', color: '#d08050', hp: 42, atk: [5, 10], armor: 3, speed: 80, xp: 40, minD: 7, maxD: 12, w: 2, pack: [1, 1] },
  embers:  { name: 'Glutelementar', glyph: 'E', color: '#ff6a2a', hp: 34, atk: [4, 8], armor: 2, speed: 100, xp: 36, minD: 7, maxD: 11, w: 2, pack: [1, 1],
             spell: { name: 'Glutwelle', school: 'Feuer', range: 4, dmg: [5, 9], cd: 4, color: '#ff8a2a' } },
  imp:     { name: 'Feuerwichtel', glyph: 'i', color: '#ff9a4a', hp: 14, atk: [2, 5], armor: 1, speed: 130, xp: 18, minD: 7, maxD: 11, w: 3, pack: [2, 3] },

  // ---------- Neue Mechaniken: Heiler, Explodierende, Fliehende, Unsichtbare ----------
  // heal: heilt den verletztesten Verbündeten · explode: schwillt neben dem Ziel an und explodiert in der nächsten Runde
  // flee: flieht bei wenig Gesundheit · stealthy: nur aus nächster Nähe sichtbar · chill: Treffer verlangsamen
  mystic:  { name: 'Gnoll-Mystiker', glyph: 'g', color: '#6fd36f', hp: 12, atk: [1, 3], armor: 1, speed: 100, xp: 14, minD: 3, maxD: 7, w: 1.5, pack: [1, 1],
             heal: { amount: 8, range: 5, cd: 4 } },
  plague:  { name: 'Pestbeule', glyph: 'b', color: '#9acd32', hp: 10, atk: [1, 2], armor: 0, speed: 110, xp: 10, minD: 6, maxD: 9, w: 1.5, pack: [1, 2],
             explode: { dmg: [6, 10], name: 'Pestexplosion' } },
  glutling:{ name: 'Glutling', glyph: 'e', color: '#ffaa33', hp: 9, atk: [1, 3], armor: 0, speed: 130, xp: 14, minD: 7, maxD: 12, w: 2, pack: [2, 3],
             explode: { dmg: [8, 13], name: 'Glutexplosion' } },
  frostwolf: { name: 'Frostwolf', glyph: 'W', color: '#bfe6ff', hp: 22, atk: [4, 7], armor: 2, speed: 120, xp: 30, minD: 10, maxD: 14, w: 3, pack: [2, 3], chill: 2 },   // Balance: Tempo 140 → 120 (zuvor häufigste Todesursache)
  golem:   { name: 'Eisgolem', glyph: 'G', color: '#9ec8e8', hp: 60, atk: [6, 11], armor: 7, speed: 70, xp: 50, minD: 10, maxD: 15, w: 2, pack: [1, 1] },
  weaver:  { name: 'Frostweberin', glyph: 'f', color: '#7fd0ff', hp: 24, atk: [2, 4], armor: 1, speed: 100, xp: 40, minD: 10, maxD: 15, w: 2, pack: [1, 1],
             spell: { name: 'Frostblitz', school: 'Frost', range: 6, dmg: [5, 8], cd: 3, color: '#9fe0ff', slow: 2 }, heal: { amount: 12, range: 5, cd: 5 } },
  stalker: { name: 'Schattenpirscher', glyph: 'p', color: '#9a8ab8', hp: 34, atk: [6, 11], armor: 2, speed: 110, xp: 55, minD: 13, maxD: 99, w: 3, pack: [1, 2], stealthy: true },   // Balance: Angriff 7–12 → 6–11 (häufigste Todesursache)
  voidcaller: { name: 'Leerenrufer', glyph: 'v', color: '#b070ff', hp: 30, atk: [3, 6], armor: 2, speed: 100, xp: 60, minD: 13, maxD: 99, w: 2, pack: [1, 1],
             spell: { name: 'Schattensalve', school: 'Schatten', range: 6, dmg: [6, 10], cd: 3, color: '#c080ff' }, summon: { key: 'voidspark', n: 2, cd: 7 } },
  colossus:{ name: 'Leerenkoloss', glyph: 'C', color: '#8060b8', hp: 90, atk: [9, 15], armor: 6, speed: 80, xp: 80, minD: 13, maxD: 99, w: 2, pack: [1, 1] },
  // ---------- Thron der Leere (ab Ebene 16) ----------
  devourer: { name: 'Seelenverschlinger', glyph: 'D', color: '#d050a0', hp: 70, atk: [8, 13], armor: 4, speed: 100, xp: 95, minD: 16, maxD: 99, w: 2, pack: [1, 1],
             poison: { dmg: 4, turns: 4 } },
  riftmage: { name: 'Rissmagier', glyph: 'm', color: '#ff70ff', hp: 38, atk: [3, 6], armor: 2, speed: 100, xp: 85, minD: 16, maxD: 99, w: 2, pack: [1, 2],
             spell: { name: 'Rissblitz', school: 'Arkan', range: 7, dmg: [8, 12], cd: 3, color: '#ff90ff', slow: 2 }, heal: { amount: 20, range: 5, cd: 5 } },
  // Nur beschworen (minD 99 = taucht nie von selbst auf)
  voidspark: { name: 'Leerenfunke', glyph: 'x', color: '#e080ff', hp: 8, atk: [1, 2], armor: 0, speed: 140, xp: 6, minD: 99, maxD: 0, w: 0, pack: [1, 1],
             explode: { dmg: [10, 15], name: 'Leerenentladung' } },
};
MONSTERS.kobold.flee = true;
MONSTERS.gnoll.flee = true;

// Alle 3 Ebenen ein Boss; er versiegelt die Treppe, bis er fällt. Nach dem letzten beginnt der Zyklus stärker von vorn.
// slam: telegraphierter Angriff – eine Runde Vorwarnung (rote Felder), dann Schaden auf allen markierten Feldern.
//   shape 'area' = Umkreis r um den Boss, 'line' = Strahl der Länge len in Richtung des Ziels.
// phases: einmalige Ereignisse bei Lebensanteil "at" (Diener rufen, heilen, Raserei).
//   ward: ruft einen Schutzwächter – solange er lebt, erleidet der Boss −80% Schaden · ring: schrumpfende Zone (Endboss)
// gaze: Blick – trifft alle Felder in Sichtlinie im Umkreis r (Deckung hinter Säulen); im Boss-Raum stehen dann Säulen
// deathYell: letzte Worte beim Tod
const BOSSES = [
  { name: 'Kerzenkönig Grubbel', glyph: 'Ψ', color: '#ffb000', hp: 46, atk: [3, 7], armor: 2, speed: 100, xp: 80, boss: true, enrage: true,
    spell: { name: 'Wachsflamme', school: 'Feuer', range: 5, dmg: [3, 5], cd: 4, color: '#ffcc33' },
    slam: { name: 'Wachsschwall', shape: 'area', r: 1, mult: 1.5, cd: 5 },
    phases: [{ at: 0.5, summon: { key: 'kobold', n: 2 }, yell: 'Buddler! Zu Hilfe! Rettet die Kerze!' }],
    yell: 'Wer pustet, der stirbt! MEINE Flamme!', deathYell: 'Meine … Kerze … erlischt …' },
  { name: 'Knochenfürst Varrek', glyph: 'Θ', color: '#c0e0ff', hp: 60, atk: [3, 6], armor: 3, speed: 100, xp: 160, boss: true,
    summon: { key: 'skel', n: 1, cd: 8 },   // Balance: 6 → 8 (häufigste frühe Todesursache auf Normal)
    slam: { name: 'Knochensturm', shape: 'area', r: 2, mult: 1.4, cd: 6 },
    phases: [{ at: 0.5, summon: { key: 'skel', n: 1 }, ward: { key: 'skel', name: 'Gebeinwächter' }, yell: 'Knochen zu Knochen, Staub zu Staub!' }],
    yell: 'Erhebt euch, meine Diener! Frisches Gebein für die Gruft!', deathYell: 'Die Gruft … vergisst … niemals …' },
  { name: 'Grollmaul der Verschlinger', glyph: 'Ш', color: '#ff5a3a', hp: 150, atk: [6, 12], armor: 5, speed: 90, xp: 300, boss: true, enrage: true,
    slam: { name: 'Erdstampfer', shape: 'area', r: 2, mult: 2, cd: 4 },
    gaze: { name: 'Glutblick', r: 7, mult: 1.6, cd: 6 },
    phases: [{ at: 0.5, heal: 0.15, yell: 'GROLLMAUL FRISST! GROLLMAUL STARK!' }],
    yell: 'FRISCHES FLEISCH! GROLLMAUL HUNGRIG!', deathYell: 'GROLLMAUL … NOCH … HUNGRIG …' },
  { name: 'Frostkönigin Ysira', glyph: 'Ж', color: '#a0e8ff', hp: 130, atk: [5, 9], armor: 4, speed: 100, xp: 420, boss: true,
    spell: { name: 'Frostlanze', school: 'Frost', range: 6, dmg: [5, 8], cd: 3, color: '#a0e8ff', slow: 2 },
    slam: { name: 'Frostatem', shape: 'line', len: 6, mult: 2.2, cd: 5 },
    gaze: { name: 'Eisiger Blick', r: 7, mult: 1.6, cd: 6 },
    phases: [{ at: 0.6, summon: { key: 'frostwolf', n: 2 }, yell: 'Meine Wölfe! Zerreißt sie!' },
             { at: 0.3, summon: { key: 'frostwolf', n: 2 }, yell: 'Der ewige Winter kennt keine Gnade!' }],
    yell: 'Ihr wagt es, mein Eis zu betreten?', deathYell: 'Der Frühling … wird nie … kommen …' },
  { name: 'Vaxxar der Leerenfürst', glyph: 'Ω', color: '#c060ff', hp: 170, atk: [6, 11], armor: 5, speed: 100, xp: 600, boss: true,
    summon: { key: 'voidspark', n: 2, cd: 6 },
    slam: { name: 'Leerenstrahl', shape: 'line', len: 8, mult: 2.5, cd: 4 },
    phases: [{ at: 0.3, enrage: true, ward: { key: 'riftmage', name: 'Leerenwächter' }, yell: 'Die Leere verschlingt ALLES!' }],
    yell: 'Ein weiteres Licht, das in der Leere erlischt.', deathYell: 'Auch … die Leere … ist endlich …' },
  // Endboss (final): sein Fall gewinnt das Abenteuer – danach geht es auf Wunsch unendlich weiter
  { name: 'Xal\'zor, Herz der Leere', glyph: '♥', color: '#ff3cff', hp: 260, atk: [7, 13], armor: 6, speed: 100, xp: 1000, boss: true, final: true, enrage: true,
    spell: { name: 'Nichtsflamme', school: 'Schatten', range: 7, dmg: [8, 12], cd: 3, color: '#ff60ff' },
    summon: { key: 'voidspark', n: 2, cd: 7 },
    slam: { name: 'Zerfall', shape: 'area', r: 2, mult: 2.2, cd: 4 },
    phases: [{ at: 0.66, summon: { key: 'riftmage', n: 1 }, yell: 'Diener des Risses – zu mir!' },
             { at: 0.33, summon: { key: 'devourer', n: 1 }, ring: true, yell: 'Alles endet in mir!' }],
    yell: 'Ihr seid weit gekommen, kleines Licht. Hier erlischt Ihr.', deathYell: 'Das Herz … der Leere … bricht …' },
];

// Mini-Bosse: rare Gegner zwischen Elite und Boss, zwei je Zone, mit angekündigtem Angriff (slam, wie bei Bossen)
// und sicherer Beute (Truhe mit mindestens einem raren Gegenstand). Ab Ebene 2 auf Ebenen ohne Boss mit MINIBOSS_CHANCE.
// zone: aus welcher Zone (zoneFor) – so passen sie auch im Unendlich-Modus zur aktuellen Zone.
// glyph: eigene Großbuchstaben – keine Überschneidung mit Personen (H A T F) und großen Gegnern
const MINIBOSS_CHANCE = 0.3;
const MINIBOSSES = {
  grubschlag: { zone: 'mines', name: 'Vorarbeiter Grubschlag', glyph: 'K', color: '#ffb84a', hp: 40, atk: [3, 6], armor: 2, speed: 100, xp: 45,
    slam: { name: 'Erdstoß', shape: 'area', r: 1, mult: 1.6, cd: 4 } },
  wachsauge: { zone: 'mines', name: 'Kerzenhexe Wachsauge', glyph: 'L', color: '#ffe070', hp: 26, atk: [2, 4], armor: 1, speed: 100, xp: 45,   // Balance: schon ab Ebene 2 möglich
    spell: { name: 'Wachsfunke', school: 'Feuer', range: 5, dmg: [2, 4], cd: 3, color: '#ffcc33' },
    slam: { name: 'Flammenwelle', shape: 'line', len: 5, mult: 1.8, cd: 4 } },
  morvath: { zone: 'crypts', name: 'Knochenwächter Morvath', glyph: 'M', color: '#e0e8ff', hp: 70, atk: [3, 7], armor: 4, speed: 100, xp: 80,
    slam: { name: 'Knochenring', shape: 'area', r: 2, mult: 1.5, cd: 5 } },
  sabbel: { zone: 'crypts', name: 'Grabwurm Sabbel', glyph: 'U', color: '#a0d060', hp: 60, atk: [3, 6], armor: 3, speed: 100, xp: 80,
    poison: { dmg: 2, turns: 3 }, slam: { name: 'Giftspucke', shape: 'line', len: 6, mult: 1.7, cd: 4 } },
  schlacke: { zone: 'ember', name: 'Schlackenfürst Brakk', glyph: 'B', color: '#ff7040', hp: 110, atk: [5, 9], armor: 4, speed: 90, xp: 140,
    slam: { name: 'Ascheregen', shape: 'area', r: 2, mult: 1.7, cd: 5 } },
  glutmaul: { zone: 'ember', name: 'Feuerhund Glutmaul', glyph: 'R', color: '#ff4a20', hp: 90, atk: [5, 10], armor: 3, speed: 120, xp: 140,
    slam: { name: 'Feueratem', shape: 'line', len: 5, mult: 2, cd: 4 } },
  wyrmling: { zone: 'ice', name: 'Frostwyrmling Kaltschuppe', glyph: 'Y', color: '#a8e8ff', hp: 130, atk: [6, 10], armor: 4, speed: 100, xp: 200, chill: 2,
    slam: { name: 'Eisatem', shape: 'line', len: 6, mult: 2, cd: 5 } },
  yeti: { zone: 'ice', name: 'Yeti-Häuptling Grimmfell', glyph: 'P', color: '#f0f8ff', hp: 160, atk: [7, 12], armor: 5, speed: 90, xp: 200,
    slam: { name: 'Lawine', shape: 'area', r: 2, mult: 1.8, cd: 5 } },
  nachtdorn: { zone: 'shadow', name: 'Pirscherfürst Nachtdorn', glyph: 'N', color: '#b8a0e8', hp: 150, atk: [8, 13], armor: 3, speed: 120, xp: 260,
    slam: { name: 'Klingensturm', shape: 'area', r: 1, mult: 2.2, cd: 4 } },
  vexa: { zone: 'shadow', name: 'Zwielichtseherin Vexa', glyph: 'Q', color: '#9080ff', hp: 130, atk: [5, 9], armor: 2, speed: 100, xp: 260,
    spell: { name: 'Leerenkugel', school: 'Schatten', range: 6, dmg: [6, 10], cd: 3, color: '#a080ff' },
    slam: { name: 'Zwielichtwelle', shape: 'area', r: 2, mult: 1.8, cd: 5 } },
  ozz: { zone: 'void', name: 'Rissbeschwörer Ozz', glyph: 'Z', color: '#e070ff', hp: 190, atk: [8, 13], armor: 4, speed: 100, xp: 340,
    summon: { key: 'voidspark', n: 1, cd: 7 }, slam: { name: 'Riss', shape: 'area', r: 2, mult: 2, cd: 4 } },
  faceless: { zone: 'void', name: 'Der Gesichtslose', glyph: 'X', color: '#ff50c0', hp: 230, atk: [9, 14], armor: 6, speed: 100, xp: 340,
    slam: { name: 'Wahnsinnswelle', shape: 'line', len: 8, mult: 2.2, cd: 5 } },
};
for (const [k, m] of Object.entries(MINIBOSSES)) { m.key = 'mb_' + k; m.miniboss = true; }
const minibossByKey = key => Object.values(MINIBOSSES).find(m => m.key === key) || null;

// Elite-Gegner (Champions): zufällige Zusatzeigenschaften, mehr Gesundheit, bessere Beute.
// apply wird beim Erschaffen ausgeführt; der Rest wird im Kampf über hasElite() abgefragt.
const ELITE_AFFIXES = {
  fiery:    { name: 'Feurig', desc: 'Treffer setzen das Ziel in Brand.' },
  fast:     { name: 'Schnell', desc: '+50% Tempo.', apply(m) { m.speed = Math.round(m.speed * 1.5); } },
  armored:  { name: 'Gepanzert', desc: '+5 Rüstung und +30% Gesundheit.', apply(m) { m.armor += 5; m.maxHp = m.hp = Math.round(m.maxHp * 1.3); } },
  vampiric: { name: 'Vampirisch', desc: 'Heilt sich um 50% des verursachten Schadens.' },
  frosty:   { name: 'Frostig', desc: 'Treffer verlangsamen 2 Runden.' },
  brutal:   { name: 'Brutal', desc: '+40% Schaden.', apply(m) { m.atk = m.atk.map(v => Math.round(v * 1.4)); } },
  blinking: { name: 'Teleportierend', desc: 'Teleportiert sich alle paar Runden neben sein Ziel.' },
  regen:    { name: 'Regenerierend', desc: 'Heilt pro Runde 4% seiner Gesundheit – unter Beschuss nur 1%.' },
};

// Talente: Bei jedem Stufenaufstieg wählt man 1 aus 3.
// cls: nur für diese Klasse · max: Ränge · key: Schlüsseltalent (eigene Wahl auf Stufe 4, 9, 14 – specs.js, verändert die Spielweise)
// boost: { ability, dmg | heal } – Schaden bzw. Heilung dieser Fähigkeit je Rang (game.js talentBoost)
// ab: zugehörige Fähigkeit (für Tooltips) · mods: Änderung von cd/range dieser Fähigkeit pro Rang
// apply: wird beim Erlernen jedes Rangs ausgeführt; alles andere wird im Code per tal(id) abgefragt.
const TALENTS = {
  // ---------- Allgemein ----------
  toughness: { name: 'Zähigkeit', max: 3, desc: '+4 Ausdauer (+8 max. Gesundheit).', apply(p) { p.attrs.sta += 4; } },
  primal:    { name: 'Urkraft', max: 3, desc: '+3 auf Euer Hauptattribut.',
               apply(p) { p.attrs[mainAttr(p.cls)] += 3; } },
  serenity:  { name: 'Innere Ruhe', max: 2, desc: '+5 Willenskraft.', apply(p) { p.attrs.spi += 5; } },
  weapons:   { name: 'Waffenkunde', max: 3, desc: '+1 Waffenschaden, +3% Schaden.', apply(p) { p.atk[0]++; p.atk[1]++; } },
  skin:      { name: 'Gestählte Haut', max: 3, desc: '+1 Rüstung, −3% erlittener Schaden.', apply(p) { p.armor++; } },
  precision: { name: 'Präzision', max: 3, critChance: true, desc: '+4% kritische Trefferchance.', apply(p) { p.crit += 0.04; } },
  evasion:   { name: 'Entrinnen', max: 3, desc: '+5% Ausweichen.', apply(p) { p.dodge += 0.05; } },
  victory:   { name: 'Siegesrausch', max: 2, desc: 'Jeder besiegte Gegner heilt Euch um 3% Eurer max. Gesundheit.' },
  alchemy:   { name: 'Trankkunde', max: 2, desc: 'Tränke wirken 30% stärker, ihre Abklingzeit −2 Runden.' },
  veteran:   { name: 'Veteran', max: 99, w: 0.3, desc: '+2 auf Euer Hauptattribut und +2 Ausdauer.', apply(p) { p.attrs[mainAttr(p.cls)] += 2; p.attrs.sta += 2; } },

  // ---------- Krieger ----------
  fury:        { cls: 'warrior', name: 'Unbändige Wut', max: 3, desc: 'Standardangriffe erzeugen +3 Wut.' },
  thunderclap: { cls: 'warrior', name: 'Grollender Donner', max: 1, desc: 'Donnerknall trifft Gegner im Umkreis von 2 Feldern. Abklingzeit −1 Runde.', mods: { ability: 'thunder', cd: -1 } },
  charge2:     { cls: 'warrior', name: 'Verbesserter Sturmangriff', max: 2, desc: 'Sturmangriff: Abklingzeit −2 Runden, Betäubung +1 Runde.', mods: { ability: 'charge', cd: -2 } },
  execute:     { cls: 'warrior', key: true, ab: 'heroic', name: 'Hinrichten', max: 1, desc: 'Heldenhafter Stoß verursacht gegen Ziele unter 35% Gesundheit doppelten Schaden.' },
  bloodrage:   { cls: 'warrior', key: true, ab: 'heroic', name: 'Blutrausch', max: 1, desc: 'Heldenhafter Stoß heilt Euch um 30% des verursachten Schadens.' },

  // ---------- Magier ----------
  firepower:  { cls: 'mage', ab: 'fireball', name: 'Feuermacht', max: 3, desc: 'Feuerball verursacht +2 Schaden.' },
  ignite:     { cls: 'mage', ab: 'fireball', name: 'Entzünden', max: 2, desc: 'Brennen hält 2 Runden länger und verursacht +1 Schaden pro Runde.' },
  icyveins:   { cls: 'mage', name: 'Eisige Adern', max: 2, desc: 'Frostnova: Abklingzeit −2 Runden.', mods: { ability: 'frostnova', cd: -2 } },
  intellect:  { cls: 'mage', name: 'Arkane Intelligenz', max: 3, desc: '+6 Intelligenz und +0,15 Mana pro Runde.', apply(p) { p.attrs.int += 6; p.resRegen += 0.15; } },
  shatter:    { cls: 'mage', key: true, ab: 'fireball', name: 'Zertrümmern', max: 1, desc: 'Feuerball verursacht gegen bewegungsunfähige Ziele dreifachen Schaden.' },
  manashield: { cls: 'mage', key: true, name: 'Manaschild', max: 1, desc: '40% des erlittenen Schadens werden stattdessen von Eurem Mana abgezogen.' },

  // ---------- Schurke ----------
  ruthless:     { cls: 'rogue', ab: 'evis', name: 'Rücksichtslosigkeit', max: 3, desc: 'Ausweiden verursacht +15% Schaden.' },
  lucky:        { cls: 'rogue', ab: 'sinister', name: 'Glückstreffer', max: 2, desc: 'Kritische Treffer mit Finsterer Stoß geben mit 50% Chance einen zusätzlichen Combopunkt.' },
  vigor:        { cls: 'rogue', name: 'Elan', max: 3, desc: '+2 Energie pro Runde.', apply(p) { p.resRegen += 2; } },
  prep:         { cls: 'rogue', name: 'Vorbereitung', max: 2, desc: 'Verschwinden: Abklingzeit −4 Runden.', mods: { ability: 'vanish', cd: -4 } },
  relentless:   { cls: 'rogue', key: true, ab: 'evis', name: 'Unerbittliche Stöße', max: 1, desc: 'Ausweiden erstattet 5 Energie je verbrauchtem Combopunkt.' },
  poisonblades: { cls: 'rogue', key: true, name: 'Giftklingen', max: 1, desc: 'Eure Nahkampftreffer vergiften das Ziel: 3 (+Stufe/3) Schaden pro Runde für 4 Runden.' },

  // ---------- Jäger ----------
  beast:     { cls: 'hunter', ab: 'mend', name: 'Wildes Tier', max: 3, desc: 'Euer Begleittier erhält +6 Gesundheit und +1 Schaden.', pet: true },
  marksman:  { cls: 'hunter', name: 'Scharfschütze', max: 3, desc: 'Arkaner Schuss: +2 Schaden und +1 Reichweite.', mods: { ability: 'arcane', range: 1 } },
  focusfire: { cls: 'hunter', name: 'Konzentration', max: 2, desc: '+1,5 Fokus pro Runde.', apply(p) { p.resRegen += 1.5; } },
  concuss2:  { cls: 'hunter', name: 'Betäubender Schuss', max: 1, desc: 'Erschütternder Schuss betäubt zusätzlich 1 Runde. Abklingzeit −2 Runden.', mods: { ability: 'concussive', cd: -2 } },   // enthält das frühere „Schnelle Schüsse“
  spirit:    { cls: 'hunter', key: true, name: 'Rudelgeist', max: 1, desc: 'Jeder Treffer Eures Begleittiers erzeugt 6 Fokus.' },
  multishot: { cls: 'hunter', key: true, ab: 'arcane', name: 'Mehrfachschuss', max: 1, desc: 'Arkaner Schuss trifft zusätzlich einen weiteren Gegner nahe dem Ziel (60% Schaden).' },

  // ---------- Priester ----------
  swp2:       { cls: 'priest', ab: 'swp', name: 'Dunkle Qual', max: 3, desc: 'Schattenwort: Schmerz verursacht +1 Schaden pro Runde.' },
  blessed:    { cls: 'priest', ab: 'flash', name: 'Gesegnete Heilung', max: 3, desc: 'Blitzheilung heilt um zusätzliche 5 Gesundheit.' },
  shield2:    { cls: 'priest', name: 'Verbessertes Machtwort: Schild', max: 2, desc: 'Machtwort: Schild absorbiert +6 Schaden. Abklingzeit −1 Runde.', mods: { ability: 'pws', cd: -1 } },
  meditation: { cls: 'priest', name: 'Meditation', max: 2, desc: '+0,5 Mana pro Runde.', apply(p) { p.resRegen += 0.5; } },   // Balance: Klarheit war die schwächste Priester-Schule
  vampiric:   { cls: 'priest', key: true, ab: 'swp', name: 'Vampirumarmung', max: 1, desc: 'Schattenwort: Schmerz heilt Euch um 50% des verursachten Schadens.' },
  reflect:    { cls: 'priest', key: true, ab: 'pws', name: 'Reflektierender Schild', max: 1, desc: 'Schaden, den Euer Schild absorbiert, wird zu 50% auf den Angreifer zurückgeworfen.' },

  // ---------- Paladin ----------
  zeal:       { cls: 'paladin', ab: 'crusader', name: 'Eifer', max: 3, desc: 'Kreuzfahrerstoß verursacht +2 Schaden, gegen Ziele unter 35% Gesundheit zusätzlich +15%.' },
  purity:     { cls: 'paladin', ab: 'holylight', name: 'Reinheit', max: 2, desc: 'Heiliges Licht heilt 15% mehr.' },
  consecrate2:{ cls: 'paladin', name: 'Geweihter Boden', max: 1, desc: 'Weihe: Abklingzeit −2 Runden.', mods: { ability: 'consecrate', cd: -2 } },
  righteous:  { cls: 'paladin', key: true, ab: 'crusader', name: 'Rechtschaffenheit', max: 1, desc: 'Kreuzfahrerstoß heilt Euch um 25% des verursachten Schadens.' },
  sacred:     { cls: 'paladin', key: true, ab: 'holylight', name: 'Geheiligter Schild', max: 1, desc: 'Heiliges Licht gewährt zusätzlich 8 Runden lang einen Schild über 50% der Heilung.' },

  // ---------- Hexenmeister ----------
  agony:      { cls: 'warlock', ab: 'corruption', name: 'Peinigung', max: 3, desc: 'Verderbnis verursacht +1 Schaden pro Runde.' },
  bane:       { cls: 'warlock', ab: 'shadowbolt', name: 'Unheil', max: 3, desc: 'Schattenblitz verursacht +2 Schaden; kritische Treffer damit +5% Krit-Schaden.', critBoost: { abilities: ['shadowbolt'], dmg: 0.05 } },
  felarmor:   { cls: 'warlock', name: 'Teufelsrüstung', max: 2, desc: '+10 max. Gesundheit.', apply(p) { p.maxHp += 10; p.hp += 10; } },
  darkpact:   { cls: 'warlock', ab: 'lifetap', name: 'Verbesserter Aderlass', max: 2, desc: 'Aderlass gibt 10% Eures max. Manas mehr.' },
  siphon:     { cls: 'warlock', key: true, ab: 'corruption', name: 'Lebensentzug', max: 1, desc: 'Verderbnis heilt Euch um 30% des verursachten Schadens.' },
  demonbond:  { cls: 'warlock', key: true, name: 'Dämonische Verbindung', max: 1, desc: 'Euer Leerwandler hat 50% mehr Gesundheit und Schaden.', pet: true },

  // ---------- Druide ----------
  moonkin:    { cls: 'druid', ab: 'wrathbolt', name: 'Mondzorn', max: 3, desc: 'Zorn verursacht +2 Schaden; kritische Treffer damit +5% Krit-Schaden.', critBoost: { abilities: ['wrathbolt'], dmg: 0.05 } },
  nature:     { cls: 'druid', ab: 'regrowth', name: 'Gabe der Natur', max: 3, desc: 'Nachwachsen heilt 15% mehr und 1 Gesundheit pro Runde mehr.' },
  thickhide:  { cls: 'druid', name: 'Raues Fell', max: 2, desc: '+3 Rüstung.', apply(p) { p.armor += 3; } },   // vorher identisch mit „Standhaft“
  starlight:  { cls: 'druid', ab: 'moonfire', name: 'Sternenlicht', max: 3, desc: 'Mondfeuer verursacht +1 Schaden pro Runde.' },
  omen:       { cls: 'druid', key: true, name: 'Omen der Klarheit', max: 1, desc: 'Jeder Zauber hat 20% Chance, den nächsten kostenlos zu machen (Freizaubern). In Katzengestalt erstattet er stattdessen die Energie.' },
  // ---------- Schamane ----------
  concussion: { cls: 'shaman', ab: 'lightning', name: 'Erschütterung', max: 3, desc: 'Blitzschlag verursacht +3 Schaden; kritische Treffer damit +5% Krit-Schaden.', critBoost: { abilities: ['lightning'], dmg: 0.05 } },
  glowtotem:  { cls: 'shaman', ab: 'searing', name: 'Glühende Totems', max: 3, desc: 'Das Totem der Verbrennung verursacht +2 Schaden.' },
  totemfocus: { cls: 'shaman', name: 'Totemfokus', max: 2, desc: 'Eure Totems halten 2 Runden länger.' },
  ancestral:  { cls: 'shaman', name: 'Ahnengeist', max: 2, desc: '+2 Rüstung.', apply(p) { p.armor += 2; } },
  overload:   { cls: 'shaman', key: true, ab: 'lightning', name: 'Überladung', max: 1, desc: 'Blitzschlag hat 30% Chance, ein zweites Mal mit halbem Schaden einzuschlagen.' },
  manatide:   { cls: 'shaman', key: true, ab: 'healingstream', name: 'Manaflut', max: 1, desc: 'Das Totem des heilenden Flusses stellt Euch zusätzlich 2 Mana pro Runde wieder her.' },
  // ---------- Erweiterung: allgemeine Talente ----------
  bossbane:   { name: 'Bezwinger', max: 2, desc: '+10% Schaden gegen Bosse, Mini-Bosse, rare und Elite-Gegner.' },
  secondwind: { name: 'Zweiter Atem', max: 1, desc: 'Fällt Eure Gesundheit unter 25%, heilt Ihr Euch einmal pro Ebene um 25% Eurer max. Gesundheit.' },
  treasure:   { name: 'Schatzjäger', max: 2, desc: '+15% Gold aus Truhen und Beute.', apply(p) { p.goldMult += 0.15; } },
  scholar:    { name: 'Wissbegier', max: 2, desc: '+8% Erfahrung.', apply(p) { p.xpMult += 0.08; } },
  pathfinder: { name: 'Pfadfinder', max: 2, desc: '+1 Sichtweite. Beim Betreten einer Ebene ist die Treppe markiert, im zweiten Rang auch alle Truhen.' },
  vigilance:  { name: 'Wachsamkeit', max: 2, desc: '+3% Ausweichen und +1 Rüstung.', apply(p) { p.dodge += 0.03; p.armor += 1; } },
  frenzy:     { name: 'Kampfrausch', max: 1, desc: 'Nach jedem besiegten Gegner 3 Runden lang +15% Schaden.' },
  thrift:     { name: 'Sparsamkeit', max: 2, desc: 'Fähigkeiten kosten 10% weniger Ressource.' },
  // ---------- Erweiterung: Klassentalente ----------
  cleave:      { cls: 'warrior', ab: 'heroic', name: 'Spalten', max: 2, desc: 'Heldenhafter Stoß trifft zusätzlich einen angrenzenden Gegner mit 40% Schaden.' },
  ragebreak:   { cls: 'warrior', ab: 'charge', name: 'Wutausbruch', max: 2, desc: 'Sturmangriff erzeugt +10 Wut.' },
  unstoppable: { cls: 'warrior', key: true, ab: 'shieldwall', name: 'Unaufhaltsam', max: 1, desc: 'Schildwall hält 2 Runden länger und heilt Euch um 20% Eurer max. Gesundheit.' },
  barrage:     { cls: 'mage', ab: 'missiles', name: 'Arkanes Sperrfeuer', max: 1, desc: 'Arkane Geschosse: +1 Geschoss.' },
  frostgrip:   { cls: 'mage', ab: 'frostnova', name: 'Kältegriff', max: 2, desc: 'Frostnova friert 1 Runde länger ein.' },
  mindfocus:   { cls: 'mage', name: 'Geistesfokus', max: 3, desc: '+15 max. Mana.', apply(p) { p.resMax += 15; p.res += 15; } },
  flamestrike: { cls: 'mage', key: true, ab: 'fireball', name: 'Flammenstoß', max: 1, desc: 'Feuerball springt mit 50% Schaden auf einen weiteren Gegner nahe dem Ziel über.' },
  // Klassentalent: teils Krit-Chance, teils Krit-Schaden (Balance: der Schurke erreicht die Krit-Grenze früh – reine Chance verpuffte)
  sharpblades: { cls: 'rogue', name: 'Scharfe Klingen', max: 3, critChance: true, desc: '+3% kritische Trefferchance und +8% Krit-Schaden.', apply(p) { p.crit += 0.03; } },
  ambush:      { cls: 'rogue', name: 'Hinterhalt', max: 2, desc: 'Angriffe aus der Verstohlenheit verursachen +25% Schaden.' },
  kidneyspec:  { cls: 'rogue', name: 'Nierenspezialist', max: 1, desc: 'Nierenhieb: Abklingzeit −3 Runden.', mods: { ability: 'kidney', cd: -3 } },
  shadowdance: { cls: 'rogue', key: true, name: 'Schattentanz', max: 1, desc: 'Nach jedem besiegten Gegner verursacht Euer nächster Angriff innerhalb von 2 Runden doppelten Schaden (Verstohlenheit).' },
  wildbites:   { cls: 'hunter', ab: 'mend', name: 'Wilde Bisse', max: 2, desc: 'Euer Begleittier verursacht +2 Schaden.', pet: true },
  crippling:   { cls: 'hunter', ab: 'volley', name: 'Lähmende Salve', max: 1, desc: 'Salve verlangsamt getroffene Gegner 2 Runden.' },
  vetcare:     { cls: 'hunter', name: 'Tierheilkunde', max: 2, desc: 'Tier heilen: Abklingzeit −3 Runden.', mods: { ability: 'mend', cd: -3 } },
  headshot:    { cls: 'hunter', key: true, ab: 'arcane', name: 'Kopfschuss', max: 1, desc: 'Arkaner Schuss verursacht gegen Ziele über 80% Gesundheit doppelten Schaden.' },
  faith:       { cls: 'priest', name: 'Gottesglaube', max: 3, desc: '+14 max. Gesundheit.', apply(p) { p.maxHp += 14; p.hp += 14; } },
  painbringer: { cls: 'priest', ab: 'swp', name: 'Schmerzbringer', max: 2, desc: 'Schattenwort: Schmerz hält 2 Runden länger.' },
  dread:       { cls: 'priest', name: 'Grauen', max: 1, desc: 'Psychischer Schrei: Abklingzeit −4 Runden.', mods: { ability: 'scream', cd: -4 } },
  lightwell:   { cls: 'priest', key: true, ab: 'flash', name: 'Lichtbrunnen', max: 1, desc: 'Blitzheilung heilt zusätzlich 4 Runden lang 3 (+Stufe/3) pro Runde.' },
  blessedhands:{ cls: 'paladin', name: 'Gesegnete Hände', max: 2, desc: 'Heiliges Licht: Abklingzeit −1 Runde.', mods: { ability: 'holylight', cd: -1 } },
  hallowfire:  { cls: 'paladin', ab: 'consecrate', name: 'Weihefeuer', max: 2, desc: 'Weihe verursacht +1 Schaden pro Runde.' },
  divinegrace: { cls: 'paladin', key: true, ab: 'divineshield', name: 'Göttliche Gnade', max: 1, desc: 'Gottesschild heilt Euch beim Wirken um 50% Eurer max. Gesundheit.' },
  bloodpact:   { cls: 'warlock', ab: 'lifetap', name: 'Blutpakt', max: 2, desc: 'Aderlass kostet 3% weniger Gesundheit.' },
  soulhunger:  { cls: 'warlock', name: 'Seelenhunger', max: 2, desc: 'Jeder besiegte Gegner gibt Euch 4 Mana.' },
  voidarmor:   { cls: 'warlock', name: 'Leerenpanzer', max: 2, desc: 'Euer Leerwandler erhält +5 Rüstung.', pet: true },
  soulburn:    { cls: 'warlock', key: true, ab: 'fearbolt', name: 'Seelenbrand', max: 1, desc: 'Furcht fügt dem Ziel 4 Runden lang 3 (+Stufe/2) Schattenschaden pro Runde zu.' },
  thornvines:  { cls: 'druid', ab: 'roots', name: 'Dornenranken', max: 2, desc: 'Wucherwurzeln halten 1 Runde länger.' },
  moonglow:    { cls: 'druid', ab: 'moonfire', name: 'Mondglut', max: 2, desc: 'Mondfeuer hält 2 Runden länger.' },
  sunwrath:    { cls: 'druid', key: true, ab: 'wrathbolt', name: 'Sonnenzorn', max: 1, desc: 'Zorn verursacht gegen Ziele mit Mondfeuer +50% Schaden.' },
  totemguard:  { cls: 'shaman', name: 'Totemwacht', max: 2, desc: 'Eure Totems haben +50% Gesundheit.' },
  grounding:   { cls: 'shaman', name: 'Erdung', max: 1, desc: 'Totem der Erdbindung: Abklingzeit −3 Runden.', mods: { ability: 'earthbind', cd: -3 } },
  elempower:   { cls: 'shaman', name: 'Elementarkraft', max: 3, desc: '+3 Intelligenz.', apply(p) { p.attrs.int += 3; } },
  firenova:    { cls: 'shaman', key: true, ab: 'searing', name: 'Feuernova', max: 1, desc: 'Das Totem der Verbrennung trifft auch alle Gegner angrenzend an sein Ziel (50% Schaden).' },
  grasp:      { cls: 'druid', key: true, ab: 'roots', name: 'Griff der Natur', max: 1, desc: 'Wucherwurzeln: Abklingzeit −3 Runden. Schaden befreit nicht mehr, die Ziele erleiden 3 Runden lang 2 (+Stufe/3) Naturschaden pro Runde.', mods: { ability: 'roots', cd: -3 } },
  // ---------- Erweiterung 2: allgemeine Talente ----------
  g_wounds: { name: 'Wundheilung', max: 2, desc: '+15% Gesundheitsregeneration.', apply(p) { p.regenMult = (p.regenMult || 1) + 0.15; } },
  g_finesse: { name: 'Klingenmeister', max: 2, desc: '+10% Krit-Schaden.' },
  g_sunder: { name: 'Rüstungsbrecher', max: 2, desc: 'Eure Angriffe ignorieren 10% der gegnerischen Rüstung.' },
  g_grit: { name: 'Zähes Ringen', max: 2, desc: 'Unter 35% Gesundheit: −8% erlittener Schaden.' },
  g_bloodscent: { name: 'Jagdfieber', max: 2, desc: '+6% Schaden gegen Gegner unter 35% Gesundheit.' },
  g_opener: { name: 'Erster Schlag', max: 2, desc: '+20% Schaden gegen unverletzte Gegner.' },
  g_medic: { name: 'Feldscher', max: 2, desc: '+8% erhaltene Heilung.' },
  g_fortune: { name: 'Glückskind', max: 2, critChance: true, desc: '+2% kritische Trefferchance und +2% Ausweichen.', apply(p) { p.crit += 0.02; p.dodge += 0.02; } },
  g_steadfast: { name: 'Standhaft', max: 2, desc: '+2 Rüstung und +4 max. Gesundheit.', apply(p) { p.armor += 2; p.maxHp += 4; p.hp += 4; } },
  g_thorns: { name: 'Dornenhaut', max: 2, desc: 'Nahkampf-Angreifer erleiden 2 (+Stufe/4) Schaden.' },
  g_echo: { name: 'Nachhall', max: 2, desc: '+10% Schaden über Zeit.' },
  g_mentor: { name: 'Mentor', max: 2, desc: 'Eure Begleiter verursachen 10% mehr Schaden.' },
  g_insight: { name: 'Scharfsinn', max: 3, desc: '+2 Willenskraft und +2 Intelligenz.', apply(p) { p.attrs.spi += 2; p.attrs.int += 2; } },
  g_momentum: { name: 'Schwung', max: 1, desc: 'Jeder besiegte Gegner verringert alle Abklingzeiten um 1 Runde.' },
  // Allgemeine Talente für die dünnen Schulen (Kontrolle, Fläche, Hinterhalt) – sonst waren sie für viele Klassen kaum aufzubauen
  g_shackle:   { name: 'Fesselnde Schläge', max: 2, desc: 'Eure Fähigkeiten verlangsamen das Ziel mit 10% Chance 2 Runden lang.' },
  g_tactician: { name: 'Taktiker', max: 2, desc: '+8% Schaden gegen betäubte, festgehaltene, verängstigte oder verlangsamte Gegner.' },
  g_sweep:     { name: 'Weite Hiebe', max: 2, desc: 'Flächenschaden und Treffer auf Nebenziele +8%.' },
  g_lurker:    { name: 'Lauerer', max: 2, desc: '+15% Schaden gegen Gegner, die Euch noch nicht bemerkt haben.' },
  // Allgemeine Grundlage je Schule angeglichen (etwa 6–8 Ränge): SüZ, Begleiter, Fläche, Klarheit, Kontrolle, Überfall
  g_contagion: { name: 'Ansteckung', max: 2, desc: 'Stirbt ein Gegner mit Schaden über Zeit, erleiden angrenzende Gegner 3 (+Stufe/3) Schaden.' },
  g_wither:    { name: 'Zermürbung', max: 2, desc: 'Eure Fähigkeiten verursachen gegen Gegner mit Schaden über Zeit +5% Schaden.' },
  g_loyalty:   { name: 'Bande der Treue', max: 2, desc: 'Eure Begleiter erleiden 8% weniger Schaden.' },
  g_kinship:   { name: 'Verbundenheit', max: 2, desc: 'Heilungen auf Euch heilen auch den verletztesten Begleiter um 10%.' },
  g_aftershock:{ name: 'Nachbeben', max: 1, desc: 'Flächenfähigkeiten: Abklingzeit −1 Runde.' },
  g_shockwave: { name: 'Druckwelle', max: 2, desc: 'Flächentreffer verlangsamen mit 10% Chance 2 Runden lang.' },
  g_focus:     { name: 'Sammlung', max: 2, desc: 'Fähigkeiten gewähren mit 5% Chance Freizaubern.' },
  g_hamstring: { name: 'Kniesehne', max: 2, desc: 'Standardangriffe verlangsamen das Ziel mit 15% Chance 2 Runden lang.' },
  g_instinct:  { name: 'Jagdinstinkt', max: 2, desc: 'Nach jedem besiegten Gegner verursacht Euer nächster Angriff +15% Schaden.' },
  // ---------- Erweiterung 2: warrior ----------
  w_heroic: { cls: 'warrior', name: 'Fokussierter Stoß', max: 3, desc: 'Heldenhafter Stoß verursacht 8% mehr Schaden.', ab: 'heroic', boost: { ability: 'heroic', dmg: 0.08 } },
  w_thunder: { cls: 'warrior', name: 'Donnerkraft', max: 2, desc: 'Donnerknall verursacht 15% mehr Schaden.', ab: 'thunder', boost: { ability: 'thunder', dmg: 0.15 } },
  w_wall: { cls: 'warrior', name: 'Schildmeister', max: 3, desc: 'Schildwall: Abklingzeit −2 Runden.', mods: { ability: 'shieldwall', cd: -2 } },
  w_mortal: { cls: 'warrior', name: 'Tödliche Wucht', max: 2, desc: 'Tödlicher Stoß verursacht 10% mehr Schaden.', ab: 'mortal', boost: { ability: 'mortal', dmg: 0.1 } },
  w_slam: { cls: 'warrior', name: 'Schildspezialisierung', max: 2, desc: 'Schildschlag verursacht 15% mehr Schaden.', ab: 'shieldslam', boost: { ability: 'shieldslam', dmg: 0.15 } },
  w_iron: { cls: 'warrior', name: 'Eiserner Wille', max: 3, desc: '+3 Stärke und +2 Ausdauer.', apply(p) { p.attrs.str += 3; p.attrs.sta += 2; } },
  w_sweep: { cls: 'warrior', key: true, name: 'Weitreichende Stöße', max: 1, desc: 'Donnerknall betäubt getroffene Gegner zusätzlich 1 Runde.', ab: 'thunder' },
  w_enrage: { cls: 'warrior', key: true, name: 'Wutanfall', max: 1, desc: 'Kritische Treffer geben Euch 3 Runden lang +15% Schaden (Furor: Kampfeswut hält 2 Runden länger).' },
  w_unyield: { cls: 'warrior', key: true, name: 'Unnachgiebigkeit', max: 1, desc: '−5% erlittener Schaden je angrenzendem Gegner (höchstens 20%).' },
  // ---------- Erweiterung 2: mage ----------
  m_fireball: { cls: 'mage', name: 'Großer Feuerball', max: 3, desc: 'Feuerball verursacht 8% mehr Schaden.', ab: 'fireball', boost: { ability: 'fireball', dmg: 0.08 } },
  m_missiles: { cls: 'mage', name: 'Arkane Präzision', max: 2, desc: 'Arkane Geschosse verursachen 12% mehr Schaden; kritische Treffer damit +5% Krit-Schaden.', ab: 'missiles', critBoost: { abilities: ['missiles'], dmg: 0.05 } },
  m_blink: { cls: 'mage', name: 'Schnelles Blinzeln', max: 2, desc: 'Blinzeln: Abklingzeit −2 Runden.', mods: { ability: 'blink', cd: -2 } },
  m_frostbite: { cls: 'mage', name: 'Frostbiss', max: 2, desc: 'Frostnova verursacht 20% mehr Schaden.', ab: 'frostnova', boost: { ability: 'frostnova', dmg: 0.2 } },
  m_pyro: { cls: 'mage', name: 'Feuerverstärkung', max: 2, desc: 'Pyroschlag verursacht 10% mehr Schaden; kritische Treffer damit +5% Krit-Schaden.', ab: 'pyro', boost: { ability: 'pyro', dmg: 0.1 }, critBoost: { abilities: ['pyro'], dmg: 0.05 } },
  m_lance: { cls: 'mage', name: 'Splitternde Lanze', max: 2, desc: 'Eislanze verursacht 10% mehr Schaden.', ab: 'icelance', boost: { ability: 'icelance', dmg: 0.1 } },
  m_arcpower: { cls: 'mage', key: true, name: 'Arkane Macht', max: 1, desc: 'Eure Fähigkeiten verursachen 20% mehr Schaden, kosten aber 20% mehr.' },
  m_blinkstrike: { cls: 'mage', key: true, name: 'Blinzelschlag', max: 1, desc: 'Nach Blinzeln ist Euer nächster Zauber kostenlos (Freizaubern).', ab: 'blink' },
  m_combust: { cls: 'mage', key: true, name: 'Kampfmagie', max: 1, desc: 'Kritische Treffer verringern alle Abklingzeiten um 1 Runde (einmal pro Runde).' },
  // ---------- Erweiterung 2: rogue ----------
  r_sinister: { cls: 'rogue', name: 'Verbesserter Finsterer Stoß', max: 3, desc: 'Finsterer Stoß verursacht 8% mehr Schaden; kritische Treffer damit +5% Krit-Schaden.', ab: 'sinister', boost: { ability: 'sinister', dmg: 0.08 }, critBoost: { abilities: ['sinister'], dmg: 0.05 } },
  r_mutilate: { cls: 'rogue', name: 'Gezackte Klingen', max: 2, desc: 'Verstümmeln verursacht 10% mehr Schaden.', ab: 'mutilate', boost: { ability: 'mutilate', dmg: 0.1 } },
  r_flurry: { cls: 'rogue', name: 'Wirbelnde Klingen', max: 2, desc: 'Klingenwirbel verursacht 12% mehr Schaden.', ab: 'flurry', boost: { ability: 'flurry', dmg: 0.12 } },
  r_agility: { cls: 'rogue', name: 'Gewandtheit', max: 3, desc: '+3 Beweglichkeit.', apply(p) { p.attrs.agi += 3; } },
  r_energy: { cls: 'rogue', name: 'Energiefluss', max: 1, desc: '+10 max. Energie.', apply(p) { p.resMax += 10; p.res += 10; } },
  // Verteidigung (Schule Bollwerk): der Schurke hatte dort sonst nur Ausweichen – im Endgame fehlte ihm die Verteidigungs-Option
  r_cloak: { cls: 'rogue', name: 'Schattenumhang', max: 3, desc: '−6% erlittener Schaden außer durch Nahkampf.' },
  r_feint: { cls: 'rogue', name: 'Finte', max: 2, desc: '−10% erlittener Schaden durch Flächenangriffe.' },
  r_cheap: { cls: 'rogue', key: true, name: 'Fieser Trick', max: 1, desc: 'Angriffe aus der Verstohlenheit betäuben das Ziel 2 Runden.' },
  r_opport: { cls: 'rogue', key: true, name: 'Opportunist', max: 1, desc: 'Ihr verursacht 30% mehr Schaden gegen betäubte Ziele.' },
  r_execute: { cls: 'rogue', key: true, name: 'Gezielte Hinrichtung', max: 1, desc: 'Ausweiden verursacht gegen Ziele unter 35% Gesundheit doppelten Schaden.', ab: 'evis' },
  // ---------- Erweiterung 2: hunter ----------
  hu_arcane: { cls: 'hunter', name: 'Arkane Verstärkung', max: 3, desc: 'Arkaner Schuss verursacht 8% mehr Schaden; kritische Treffer damit +5% Krit-Schaden.', ab: 'arcane', boost: { ability: 'arcane', dmg: 0.08 }, critBoost: { abilities: ['arcane'], dmg: 0.05 } },
  hu_volley: { cls: 'hunter', name: 'Sperrfeuer', max: 2, desc: 'Salve verursacht 15% mehr Schaden.', ab: 'volley', boost: { ability: 'volley', dmg: 0.15 } },
  hu_aimed: { cls: 'hunter', name: 'Ruhige Hand', max: 2, desc: 'Gezielter Schuss verursacht 10% mehr Schaden.', ab: 'aimed', boost: { ability: 'aimed', dmg: 0.1 } },
  hu_focus: { cls: 'hunter', name: 'Fokusreserve', max: 2, desc: '+15 max. Fokus.', apply(p) { p.resMax += 15; p.res += 15; } },
  hu_bond: { cls: 'hunter', key: true, name: 'Einklang', max: 1, desc: 'Solange Euer Begleittier lebt, verursachen Ihr und Euer Tier 12% mehr Schaden.' },
  hu_loose: { cls: 'hunter', key: true, name: 'Lockerer Schuss', max: 1, desc: 'Erschütternder Schuss verursacht 250% statt 50% Waffenschaden.', ab: 'concussive' },
  hu_lethal: { cls: 'hunter', key: true, name: 'Tödliche Schüsse', max: 1, desc: '+50% Krit-Schaden.' },
  hu_monkey: { cls: 'hunter', name: 'Aspekt des Affen', max: 2, desc: '+3% Ausweichen.', apply(p) { p.dodge += 0.03; } },
  hu_spiritbond: { cls: 'hunter', name: 'Geistbande', max: 2, desc: 'Eure Treffer heilen Euch um 2% des verursachten Schadens.' },
  // ---------- Erweiterung 2: priest ----------
  pr_flash: { cls: 'priest', name: 'Verbesserte Blitzheilung', max: 3, desc: 'Blitzheilung heilt 8% mehr.', ab: 'flash', boost: { ability: 'flash', heal: 0.08 } },
  pr_renew: { cls: 'priest', name: 'Verbesserte Erneuerung', max: 2, desc: 'Erneuerung heilt 15% mehr.', ab: 'renew', boost: { ability: 'renew', heal: 0.15 } },
  pr_mind: { cls: 'priest', name: 'Gedankenschärfe', max: 2, desc: 'Gedankenschlag verursacht 10% mehr Schaden; kritische Treffer damit +5% Krit-Schaden.', ab: 'mindblast', boost: { ability: 'mindblast', dmg: 0.1 }, critBoost: { abilities: ['mindblast'], dmg: 0.05 } },
  pr_spirit: { cls: 'priest', name: 'Geistesstärke', max: 3, desc: '+3 Willenskraft und +2 Intelligenz.', apply(p) { p.attrs.spi += 3; p.attrs.int += 2; } },
  pr_mana: { cls: 'priest', name: 'Tiefe Andacht', max: 2, desc: '+15 max. Mana.', apply(p) { p.resMax += 15; p.res += 15; } },
  pr_shield: { cls: 'priest', name: 'Gestärkter Schild', max: 2, desc: 'Machtwort: Schild absorbiert 10% mehr.', ab: 'pws' },
  pr_innerfire: { cls: 'priest', key: true, name: 'Inneres Feuer', max: 1, desc: '+3 Rüstung. Über 70% Mana verursacht Ihr 15% mehr Schaden.', apply(p) { p.armor += 3; } },
  pr_painsup: { cls: 'priest', key: true, name: 'Schmerzunterdrückung', max: 1, desc: 'Fällt Eure Gesundheit unter 25%, erleidet Ihr einmal pro Ebene 4 Runden lang 40% weniger Schaden.' },
  pr_surge: { cls: 'priest', key: true, name: 'Lichtflut', max: 1, desc: 'Blitzheilung macht mit 25% Chance Euren nächsten Zauber kostenlos (Freizaubern).', ab: 'flash' },
  // ---------- Erweiterung 2: paladin ----------
  pa_verdict: { cls: 'paladin', name: 'Gerechtes Urteil', max: 2, desc: 'Urteil des Templers verursacht 10% mehr Schaden.', ab: 'verdict', boost: { ability: 'verdict', dmg: 0.1 } },
  pa_avenger: { cls: 'paladin', name: 'Rächender Schild', max: 2, desc: 'Schild des Rächers verursacht 12% mehr Schaden.', ab: 'avenger', boost: { ability: 'avenger', dmg: 0.12 } },
  pa_consec: { cls: 'paladin', name: 'Heilige Glut', max: 2, desc: 'Weihe verursacht 15% mehr Schaden.', ab: 'consecrate', boost: { ability: 'consecrate', dmg: 0.15 } },
  pa_kings: { cls: 'paladin', name: 'Segen der Könige', max: 3, desc: '+2 Stärke und +2 Ausdauer.', apply(p) { p.attrs.str += 2; p.attrs.sta += 2; } },
  pa_favor: { cls: 'paladin', name: 'Göttliche Gunst', max: 1, desc: 'Gottesschild: Abklingzeit −4 Runden.', mods: { ability: 'divineshield', cd: -4 } },
  pa_wisdom: { cls: 'paladin', name: 'Weisheit', max: 2, desc: '+15 max. Mana.', apply(p) { p.resMax += 15; p.res += 15; } },
  pa_seal: { cls: 'paladin', key: true, name: 'Siegel des Befehls', max: 1, desc: 'Eure Nahkampftreffer verursachen zusätzlich 2 (+Stufe/3) Heiligschaden am Ziel und einem angrenzenden Gegner.' },
  pa_aura: { cls: 'paladin', key: true, name: 'Aura der Hingabe', max: 1, desc: 'Ihr und Eure Begleiter: −10% erlittener Schaden.' },
  pa_beacon: { cls: 'paladin', key: true, name: 'Flamme des Glaubens', max: 1, desc: 'Heiliges Licht heilt zusätzlich Euch bzw. einen verletzten Begleiter um 50% der Heilung.', ab: 'holylight' },
  // ---------- Erweiterung 2: warlock ----------
  wl_bolt: { cls: 'warlock', name: 'Schattenbeherrschung', max: 3, desc: 'Schattenblitz verursacht 8% mehr Schaden; kritische Treffer damit +5% Krit-Schaden.', ab: 'shadowbolt', boost: { ability: 'shadowbolt', dmg: 0.08 }, critBoost: { abilities: ['shadowbolt'], dmg: 0.05 } },
  wl_chaos: { cls: 'warlock', name: 'Chaosbeherrschung', max: 2, desc: 'Chaosblitz verursacht 10% mehr Schaden; kritische Treffer damit +5% Krit-Schaden.', ab: 'chaosbolt', boost: { ability: 'chaosbolt', dmg: 0.1 }, critBoost: { abilities: ['chaosbolt'], dmg: 0.05 } },
  wl_drain: { cls: 'warlock', name: 'Verbesserter Blutsauger', max: 2, desc: 'Blutsauger verursacht 12% mehr Schaden.', ab: 'drain', boost: { ability: 'drain', dmg: 0.12 } },
  wl_fear: { cls: 'warlock', name: 'Verbesserte Furcht', max: 1, desc: 'Furcht: Abklingzeit −3 Runden.', mods: { ability: 'fearbolt', cd: -3 } },
  wl_stam: { cls: 'warlock', name: 'Dämonische Ausdauer', max: 3, desc: '+3 Ausdauer und +1 Intelligenz.', apply(p) { p.attrs.sta += 3; p.attrs.int += 1; } },
  wl_corr: { cls: 'warlock', name: 'Verbesserte Verderbnis', max: 2, desc: 'Verderbnis verursacht 15% mehr Schaden.', ab: 'corruption', boost: { ability: 'corruption', dmg: 0.15 } },
  wl_trance: { cls: 'warlock', key: true, name: 'Schattentrance', max: 1, desc: 'Jeder Schadenstick von Verderbnis macht mit 15% Chance Euren nächsten Zauber kostenlos (Freizaubern).', ab: 'corruption' },
  wl_link: { cls: 'warlock', key: true, name: 'Seelenverbindung', max: 1, desc: '20% des Schadens, den Ihr erleidet, nimmt stattdessen Euer Leerwandler.' },
  wl_havoc: { cls: 'warlock', key: true, name: 'Verheerung', max: 1, desc: 'Schattenblitz trifft mit 30% Chance einen weiteren Gegner nahe dem Ziel mit vollem Schaden.', ab: 'shadowbolt' },
  // ---------- Erweiterung 2: druid ----------
  dr_moon: { cls: 'druid', name: 'Mondfokus', max: 2, desc: 'Mondfeuer verursacht 10% mehr Schaden.', ab: 'moonfire', boost: { ability: 'moonfire', dmg: 0.1 } },
  dr_regrow: { cls: 'druid', name: 'Üppiges Wachstum', max: 2, desc: 'Nachwachsen heilt 10% mehr.', ab: 'regrowth', boost: { ability: 'regrowth', heal: 0.1 } },
  dr_rejuv: { cls: 'druid', name: 'Verbesserte Verjüngung', max: 2, desc: 'Verjüngung heilt 15% mehr.', ab: 'rejuv', boost: { ability: 'rejuv', heal: 0.15 } },
  dr_claw: { cls: 'druid', name: 'Scharfe Krallen', max: 3, desc: 'Klaue verursacht 8% mehr Schaden.', ab: 'claw', boost: { ability: 'claw', dmg: 0.08 } },
  dr_maul: { cls: 'druid', name: 'Wilde Wut', max: 2, desc: 'Krallenhieb verursacht 10% mehr Schaden.', ab: 'maul', boost: { ability: 'maul', dmg: 0.1 } },
  dr_calm: { cls: 'druid', name: 'Gelassener Geist', max: 3, desc: '+3 Willenskraft und +1 Intelligenz.', apply(p) { p.attrs.spi += 3; p.attrs.int += 1; } },
  dr_starfall: { cls: 'druid', key: true, name: 'Sternenregen', max: 1, desc: 'Mondfeuer springt auf alle Gegner neben dem Ziel über – mit Sofortschaden und Schaden über Zeit.', ab: 'moonfire' },
  dr_bloom: { cls: 'druid', key: true, name: 'Blühendes Leben', max: 1, desc: '+30% erhaltene Heilung über Zeit.' },
  dr_prowl: { cls: 'druid', key: true, ab: 'catform', name: 'Raubtiergeschick', max: 1, desc: 'In Katzengestalt +12% Ausweichen.' },
  // ---------- Erweiterung 2: shaman ----------
  sh_chain: { cls: 'shaman', name: 'Verbesserter Kettenblitz', max: 2, desc: 'Kettenblitz verursacht 10% mehr Schaden.', ab: 'chainlightning', boost: { ability: 'chainlightning', dmg: 0.1 } },
  sh_storm: { cls: 'shaman', name: 'Sturmkraft', max: 2, desc: 'Sturmschlag verursacht 15% mehr Schaden; kritische Treffer damit +5% Krit-Schaden.', ab: 'stormstrike', boost: { ability: 'stormstrike', dmg: 0.15 }, critBoost: { abilities: ['stormstrike'], dmg: 0.05 } },
  sh_stream: { cls: 'shaman', name: 'Heilende Strömung', max: 2, desc: 'Das Totem des heilenden Flusses heilt 20% mehr.', ab: 'healingstream' },
  sh_mana: { cls: 'shaman', name: 'Manaquelle', max: 2, desc: '+15 max. Mana.', apply(p) { p.resMax += 15; p.res += 15; } },
  sh_totems: { cls: 'shaman', name: 'Schnelle Totems', max: 1, desc: 'Totem der Verbrennung: Abklingzeit −1 Runde.', mods: { ability: 'searing', cd: -1 } },
  sh_earthshield: { cls: 'shaman', key: true, name: 'Erdschild', max: 1, desc: 'Trifft Euch ein Gegner, heilt Ihr Euch um 3% Eurer max. Gesundheit (höchstens einmal pro Runde).' },
  sh_flametongue: { cls: 'shaman', key: true, name: 'Flammenzunge', max: 1, desc: 'Eure Nahkampftreffer verursachen zusätzlich 3 (+Stufe/3) Feuerschaden, bei kritischen Treffern doppelt so viel.' },
  sh_elemaster: { cls: 'shaman', key: true, name: 'Elementarbeherrschung', max: 1, desc: 'Kritische Treffer mit Fähigkeiten erstatten 50% ihrer Kosten (einmal pro Runde).' },
  // ---------- Erweiterung 3: Hauptschulen auffüllen – jede Klasse hat vier Hauptschulen mit je mindestens 7 Klassen-Rängen (schools.js, CLASS_SCHOOLS)
  w_bloodcraze: { cls: 'warrior', name: 'Blutraserei', max: 3, desc: 'Eure Treffer heilen Euch um 1% des verursachten Schadens.' },
  w_regen:      { cls: 'warrior', name: 'Wütende Regeneration', max: 2, desc: 'Unter 50% Gesundheit heilen Eure Treffer Euch zusätzlich um 1% des Schadens.' },
  w_brutal:     { cls: 'warrior', name: 'Brutaler Hieb', max: 2, desc: 'Eure Fähigkeiten verursachen gegen Ziele unter 35% Gesundheit +10% Schaden.' },
  pa_wrath:     { cls: 'paladin', key: true, ab: 'crusader', name: 'Hammer des Zorns', max: 1, desc: 'Kreuzfahrerstoß verursacht gegen Ziele unter 35% Gesundheit 60% mehr Schaden.' },
  pa_vengeance: { cls: 'paladin', name: 'Gerechte Vergeltung', max: 2, desc: '+10% Schaden gegen Ziele unter 35% Gesundheit.' },
  pr_focus:     { cls: 'priest', name: 'Innerer Fokus', max: 2, desc: 'Fähigkeiten kosten 5% weniger Mana und verursachen 9% mehr Schaden.' },
  m_splinter:   { cls: 'mage', ab: 'frostnova', name: 'Eisige Splitter', max: 2, desc: 'Kritische Treffer mit Frostnova und Eislanze: +10% Krit-Schaden.', critBoost: { abilities: ['frostnova', 'icelance'], dmg: 0.1 } },
  r_crippling:  { cls: 'rogue', name: 'Verkrüppelndes Gift', max: 2, desc: 'Eure Nahkampftreffer verlangsamen das Ziel mit 10% Chance 2 Runden lang.' },
  r_recovery:   { cls: 'rogue', ab: 'kidney', name: 'Schnelle Erholung', max: 2, desc: 'Nierenhieb erstattet 10 Energie.' },
  hu_aim:       { cls: 'hunter', ab: 'arcane', name: 'Zielen', max: 2, desc: 'Arkaner und Gezielter Schuss verursachen gegen unverletzte Ziele +20% Schaden.' },
  hu_trapper:   { cls: 'hunter', name: 'Fallensteller', max: 3, desc: 'Verlangsamte Gegner erleiden von Euch und Eurem Begleittier +6% Schaden.' },
  wl_ruin:      { cls: 'warlock', name: 'Ruin', max: 2, desc: '+8% Krit-Schaden.' },
  wl_felsyn:    { cls: 'warlock', name: 'Teufelssynergie', max: 2, desc: 'Euer Leerwandler hat 15% mehr Gesundheit und Schaden.', pet: true },   // Balance: Begleiter war die schwächste Hexenmeister-Schule
  dr_elune:     { cls: 'druid', ab: 'wrathbolt', name: 'Gnade Elunes', max: 2, desc: 'Kritische Treffer mit Zorn, Mondfeuer und Sternenfeuer: +10% Krit-Schaden.', critBoost: { abilities: ['wrathbolt', 'moonfire', 'starfire'], dmg: 0.1 } },
  dr_nature:    { cls: 'druid', key: true, name: 'Naturgewalt', max: 1, desc: '+20% Krit-Schaden.' },
  dr_serenity:  { cls: 'druid', name: 'Natürliche Ruhe', max: 3, desc: 'Fähigkeiten kosten 4% weniger.' },
  dr_innervate: { cls: 'druid', name: 'Anregen', max: 3, desc: 'Jeder besiegte Gegner stellt 4% Eures max. Manas wieder her.' },
  dr_survival:  { cls: 'druid', ab: 'bearform', name: 'Überlebensinstinkte', max: 2, desc: 'In Bärengestalt: −5% erlittener Schaden.' },
  dr_frenzied:  { cls: 'druid', ab: 'frenzied', name: 'Rasende Erholung', max: 2, desc: 'Rasende Regeneration heilt 20% mehr.' },
  sh_tides:     { cls: 'shaman', name: 'Heilende Gezeiten', max: 3, desc: '+5% erhaltene Heilung.' },
  sh_ancestors: { cls: 'shaman', name: 'Schutz der Ahnen', max: 3, desc: '−2% erlittener Schaden.' },
};

// Schlüssel für das Kompendium
for (const [k, m] of Object.entries(MONSTERS)) m.key = k;
BOSSES.forEach((b, i) => { b.key = 'boss' + i; b.depth = (i + 1) * 3; });

const ZONES = [
  { id: 'mines', name: 'Die Kobold-Minen', at: 'in den Kobold-Minen', from: 1, wall: '#8a6a44', floor: '#4a3c2c' },
  { id: 'crypts', name: 'Die Aschegrüfte', at: 'in den Aschegrüften', from: 4, wall: '#6a7080', floor: '#33363e' },
  { id: 'ember', name: 'Die Glutfeste Tiefe', at: 'in der Glutfesten Tiefe', from: 7, wall: '#9a4430', floor: '#45261e' },
  { id: 'ice', name: 'Die Eiskavernen', at: 'in den Eiskavernen', from: 10, wall: '#8ab8d8', floor: '#2c3e4c' },
  { id: 'shadow', name: 'Das Schattenreich', at: 'im Schattenreich', from: 13, wall: '#7a5a9a', floor: '#2a1f38' },
  { id: 'void', name: 'Der Thron der Leere', at: 'am Thron der Leere', from: 16, wall: '#b040b0', floor: '#2a1028' },
];
// Mini-Bosse: Ebenen ihrer Zone ohne Boss (für Kompendium und Werte-Anzeige) – Minen ab Ebene 2
for (const m of Object.values(MINIBOSSES)) { const Z = ZONES.find(z => z.id === m.zone); m.minD = Math.max(2, Z.from); m.maxD = Z.from + 1; }

const ITEMS = {
  heal: { name: 'Heiltrank', glyph: '!', color: '#ff4040' },
  mana: { name: 'Manatrank', glyph: '!', color: '#4a8aff' },
  gold: { name: 'Gold', glyph: '$', color: '#ffd100' },
};

const HERO_NAMES = ['Thalor', 'Brenna', 'Korvin', 'Ysolde', 'Garrik', 'Mirela', 'Dorn', 'Elyra', 'Fennick', 'Sera', 'Hrothgar', 'Lianne', 'Bromm', 'Vesna',
  'Aldren', 'Thessa', 'Morvak', 'Kaelis', 'Brunna', 'Torvin', 'Eldrin', 'Varka', 'Joryn', 'Selwyn', 'Grimnar', 'Ilsa', 'Rhonan',
  'Talwyn', 'Merrin', 'Durgan', 'Ylva', 'Corwen', 'Nessa', 'Feyra', 'Harlan', 'Liora', 'Tamsin', 'Ragnor', 'Orla', 'Kethril'];
