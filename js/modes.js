'use strict';
// Spielmodi & Ebenen: Schwierigkeitsgrade, Ebenen-Modifikatoren, Tages-Herausforderung, seltene Gegner, Quests und der Sieg.
// RUN.mode gilt für den ganzen Run (difficulty, daily, dailyMod, endless) · RUN.floor für die aktuelle Ebene (mod, quest, turn0).

// ---------------------------------------------------------------- Schwierigkeitsgrade
// hp/atk: Faktor auf Gegnerwerte · fame: Ruhm je famePer erreichte Ebenen · win: Ruhm für den Sieg
// modFrom: ab dieser Ebene hat jede Ebene einen Modifikator (fehlt: nie) · need: Sieg auf diesem Grad schaltet ihn frei
const DIFFICULTIES = {
  // desc: ein Muster für alle – Gegner · Modifikatoren · Ruhm
  normal: { name: 'Normal', short: 'N', color: '#e8dcc0', hp: 1.7, atk: 1.5, ramp: 8, fame: 1, famePer: 2, win: 25,   // Balance: Einstieg, aber nicht zu leicht (voller Aufschlag ab Ebene 8) · 2026-12-05 atk 1.4 → 1.45 (BG0: 47%) → 1.5 (R2: 48%, Bot lässt das Tier vor)
    desc: 'Gegner +70% Gesundheit, +50% Schaden (ab Ebene 8, davor weniger) · +1 Ruhm je 2 Ebenen.' },
  heroic: { name: 'Heroisch', short: 'H', color: '#0070dd', hp: 2.35, atk: 1.85,   // Balance: realistisches Vermächtnis beim Einstieg (≈ 800 Ruhm) · 2026-12-05 2.2/1.65 → 2.3/1.72 (BG0: 46%, Ziel 35–40) → 2.35/1.78 (R2: 44%) → atk 1.85 (R5: 43%)
    fame: 1, famePer: 1, win: 25, need: 'normal',
    desc: 'Gegner +135% Gesundheit, +85% Schaden · +1 Ruhm je Ebene.' },
  mythic: { name: 'Mythisch', short: 'M', color: '#a335ee', hp: 2.85, atk: 2.08,   // Balance: Einstieg ≈ 2500 Ruhm (2026-12-01 getestet: 2.5/2.05 half den Zauberwirkern nicht, nur schwerer) · 2026-12-05 2.7/1.95 → 2.75/2 (BG0: 36%) → hp 2.85 (R1: 37%, Ziel 30–35) → atk 2.08 (R2: 38%)
    fame: 2, famePer: 1, win: 25, modFrom: 1, need: 'heroic',
    desc: 'Gegner +185% Gesundheit, +108% Schaden · Modifikatoren auf jeder Ebene · +2 Ruhm je Ebene.' },
  mplus: { name: 'Mythisch+', short: 'M+', color: '#ff8000', hp: 3.55, atk: 2.53, fame: 2, famePer: 1, win: 25, modFrom: 1, need: 'mythic',
    desc: 'Mythisch mit Stufen und zufälligen Affixen · ein Sieg schaltet die nächste Stufe frei.' },
};
const DIFF_ORDER = ['normal', 'heroic', 'mythic', 'mplus'];

// ---------------------------------------------------------------- Mythisch+
// Stufe k: Gesundheit ×MPLUS_HP^k, Schaden ×MPLUS_ATK^k (auf der Grundlage von Mythisch+), mehr Ruhm · Affixe ab +2/+4/+7/+10 (höchstens 4)
const MPLUS_HP = 1.09, MPLUS_ATK = 1.06,   // Balance: flacher, Grundwert ausgeglichen (M+10 gleich, M+15 zugänglicher)
      MPLUS_AFFIX_AT = [2, 4, 7, 10];
const MPLUS_AFFIXES = {
  tyrannical: { name: 'Tyrannisch', color: '#ff5030', desc: 'Bosse haben 40% mehr Gesundheit und verursachen 20% mehr Schaden.' },
  fortified:  { name: 'Verstärkt', color: '#c0a060', desc: 'Gegner (außer Bossen) haben 20% mehr Gesundheit und verursachen 10% mehr Schaden.' },
  raging:     { name: 'Wütend', color: '#ff4040', desc: 'Gegner (außer Bossen, Mini-Bossen und raren Gegnern) unter 30% Gesundheit verursachen 40% mehr Schaden.' },
  bursting:   { name: 'Platzend', color: '#ff9040', desc: 'Sterbende Gegner explodieren: Wer neben ihnen steht, erleidet 6% seiner max. Gesundheit als Schaden.' },
  bolstering: { name: 'Anstachelnd', color: '#ffd040', desc: 'Stirbt ein Gegner, erhalten aufmerksame Gegner im Umkreis von 4 Feldern +10% Gesundheit und Schaden.' },
  necrotic:   { name: 'Nekrotisch', color: '#60c060', desc: 'Nahkampftreffer der Gegner verringern die erhaltene Heilung 4 Runden lang um 8% je Stapel (höchstens 5).' },
};

// Anzahl der Affixe einer Stufe (0–4) · welche es sind, wird bei jedem Abenteuer neu ausgewürfelt und erst beim Start enthüllt
const mplusAffixCount = k => MPLUS_AFFIX_AT.filter(x => k >= x).length;
function rollMplusAffixes(k, rng) {
  const pool = Object.keys(MPLUS_AFFIXES).filter(a => a !== 'tyrannical' && a !== 'fortified'), out = [];
  let n = mplusAffixCount(k);
  if (n > 0) { out.push(rng.chance(0.5) ? 'tyrannical' : 'fortified'); n--; }   // genau eines von beiden (wie im MMO)
  for (; n > 0 && pool.length; n--) out.push(pool.splice(rng.int(0, pool.length - 1), 1)[0]);
  return out;
}

// Werte eines Grades (bei Mythisch+ für die Stufe k) · affixes: die ausgewürfelten des laufenden Abenteuers (sonst leer)
function diffInfo(id, k = 1, affixes = []) {
  const D = DIFFICULTIES[id] || DIFFICULTIES.normal;
  if (id !== 'mplus') return D;
  k = Math.max(1, k || 1);
  return { ...D, level: k, name: `${D.name} ${k}`, short: `M+${k}`, hp: D.hp * MPLUS_HP ** k, atk: D.atk * MPLUS_ATK ** k,
    fame: D.fame + Math.floor(k / 2), win: D.win + 5 * k, affixCount: mplusAffixCount(k), affixes };
}

// Laufendes Abenteuer: Affixe stehen in RUN.mode.affixes (ältere Spielstände würfeln sie beim ersten Zugriff aus)
function difficulty() {
  if (!RUN || !RUN.mode) return DIFFICULTIES.normal;
  const m = RUN.mode;
  if (m.difficulty === 'mplus' && !m.affixes) m.affixes = rollMplusAffixes(m.mplus || 1, RUN.rng);
  return diffInfo(m.difficulty || 'normal', m.mplus, m.affixes || []);
}
const affixIs = id => !!(RUN && RUN.mode && RUN.mode.difficulty === 'mplus' && difficulty().affixes.includes(id));

// Mythisch+: Wirkung beim Tod eines Gegners (Platzend, Anstachelnd)
function mplusOnDeath(e) {
  const r = RUN;
  // Bosse, Mini-Bosse und rare Gegner werden nicht gestärkt; beschworene Diener (z. B. Leerenfunken) stärken niemanden
  if (affixIs('bolstering') && !e.summoned) {
    let n = 0;
    for (const m of r.entities) {
      if (m === e || m.faction !== 'enemy' || m.hp <= 0 || !m.aware || isBossLike(m) || cheb(m, e) > 4) continue;
      m.maxHp = Math.round(m.maxHp * 1.1); m.hp = Math.round(m.hp * 1.1);
      m.atk = m.atk.map(v => Math.max(1, Math.round(v * 1.1)));
      floater(m, T('Gestärkt'), MPLUS_AFFIXES.bolstering.color);
      n++;
    }
    if (n) log(n === 1 ? T('Anstachelnd: Ein Gegner wird kräftiger.') : T`Anstachelnd: ${n} Gegner werden kräftiger.`, 'bad');
  }
  if (affixIs('bursting')) {
    if (!r.headless) r.flashes.push({ cells: [{ x: e.x, y: e.y }], color: MPLUS_AFFIXES.bursting.color, born: performance.now(), fill: true });
    for (const h of [r.player, ...allies()]) {
      if (h.hp > 0 && cheb(h, e) <= 1 && !r.over) dealDamage(null, h, Math.max(1, h.maxHp * 0.06), { dot: true, ability: T('Platzend'), color: MPLUS_AFFIXES.bursting.color });
    }
  }
}

// Kleines Kennzeichen hinter Heldennamen (Ehrenhalle) – nur für Heroisch, Mythisch und Mythisch+
function diffBadge(id, k) {
  const D = DIFFICULTIES[id] && diffInfo(id, k);
  if (!D || id === 'normal') return '';
  return ` <span class="diff-badge" style="color:${D.color};border-color:${D.color}" data-tip="${esc(D.name)}">${D.short}</span>`;
}

// ---------------------------------------------------------------- Ebenen-Modifikatoren
// Eine Eigenschaft für die ganze Ebene; dafür bessere Truhen und mehr Erfahrung (MOD_REWARD)
const FLOOR_MODS = {
  bloody:    { name: 'Blutig', color: '#ff5050', desc: 'Nahkampftreffer der Gegner lassen Euch 3 Runden lang bluten.' },
  fortified: { name: 'Elitär', color: '#ffb000', desc: 'Elite-Gegner sind dreimal so häufig.' },
  dark:      { name: 'Finsternis', color: '#9090b0', desc: 'Eure Sichtweite sinkt um 2.' },
  tough:     { name: 'Zäh', color: '#c08a4a', desc: 'Gegner haben 25% mehr Gesundheit.' },
  savage:    { name: 'Wild', color: '#ff7040', desc: 'Gegner verursachen 15% mehr Schaden.' },
  swarm:     { name: 'Wimmelnd', color: '#9acd32', desc: 'Deutlich mehr Gegnergruppen.' },
};
const MOD_REWARD = { xp: 1.1, luck: 1 };

const floorMod = () => (RUN && RUN.floor && RUN.floor.mod ? FLOOR_MODS[RUN.floor.mod] : null);
const modIs = id => !!(RUN && RUN.floor && RUN.floor.mod === id);

// Faktoren auf neue Gegner (Schwierigkeit × Modifikator)
// ramp: der Aufschlag des Grades wächst über die ersten Ebenen bis zur vollen Höhe (Normal: Einstieg ohne harten ersten Boss)
const diffScale = v => { const D = difficulty(); return D.ramp && RUN ? 1 + (v - 1) * Math.min(1, RUN.depth / D.ramp) : v; };
const enemyHpMult = () => diffScale(difficulty().hp) * (modIs('tough') ? 1.25 : 1);
const enemyAtkMult = () => diffScale(difficulty().atk) * (modIs('savage') ? 1.15 : 1);

// ---------------------------------------------------------------- Tages-Herausforderung
// Für alle gleich: Seed, Klasse und ein Modifikator, der auf jeder Ebene gilt – abhängig nur vom Datum
function dailyInfo(date = new Date()) {
  const ymd = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
  const h = hashSeed('DAILY' + ymd), mods = Object.keys(FLOOR_MODS);
  const modId = mods[(h >>> 8) % mods.length];
  return { day: `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6)}`, seed: 'TAG' + ymd.slice(2), cls: CLASSES[h % CLASSES.length], modId, mod: FLOOR_MODS[modId] };
}

// ---------------------------------------------------------------- Run & Ebene

function initMode(opts = {}) {
  RUN.mode = { difficulty: opts.difficulty || 'normal', daily: opts.daily || null, dailyMod: opts.dailyMod || null, endless: false };
  if (RUN.mode.difficulty === 'mplus') {
    RUN.mode.mplus = Math.max(1, opts.mplus || 1);
    // Affixe: jedes Abenteuer neu und zufällig – erst jetzt werden sie enthüllt
    RUN.mode.affixes = rollMplusAffixes(RUN.mode.mplus, RUN.rng);
    if (RUN.mode.affixes.length) log(T`Affixe dieses Abenteuers: ${RUN.mode.affixes.map(id => MPLUS_AFFIXES[id].name).join(', ')}.`, 'info');
  }
  RUN.floor = {};
}

// Beim Betreten einer Ebene, bevor sie bevölkert wird
function startFloor() {
  const r = RUN;
  let mod = null;
  if (r.mode.dailyMod) mod = r.mode.dailyMod;
  else if (difficulty().modFrom && r.depth >= difficulty().modFrom) mod = r.rng.pick(Object.keys(FLOOR_MODS));
  r.floor = { mod, quest: null, turn0: r.turn };
}

// ---------------------------------------------------------------- Seltene Gegner
// Rare Einzelgänger: dreifache Gesundheit, stärker, garantierte gute Truhe – mit etwas Glück etwas Legendäres
const RARE_TITLES = ['Grimmzahn', 'Schattenkralle', 'Knochenbrecher', 'Vielfraß', 'Eisenhaut', 'Flüsterklinge', 'Rotauge', 'Moderfaust', 'Sturmschwinge', 'Aschenherz'];
const RARE_CHANCE = 0.2, RARE_LEGEND = 0.2;

function spawnRare(rooms, pool) {
  const r = RUN;
  if (r.depth < 2 || !pool.length || !r.rng.chance(RARE_CHANCE)) return;
  const pos = freeInRoom(r.rng.pick(rooms));
  if (!pos) return;
  const m = makeMonster(r.rng.weighted(pool.filter(x => !x.explode).length ? pool.filter(x => !x.explode) : pool, x => x.w), pos.x, pos.y);   // nie selbst sprengende (Belohnung ginge verloren)
  r.entities.push(makeRare(m));
}

// Gegner zum seltenen Einzelgänger machen (auch das Dev-Panel nutzt das)
function makeRare(m) {
  m.rare = RUN.rng.pick(RARE_TITLES);
  m.maxHp = m.hp = Math.round(m.maxHp * 3);
  m.atk = m.atk.map(v => Math.round(v * 1.35));
  m.armor += 2;
  m.xpMult = 2.5;
  m.name = m.rare;   // „Benannt“ steht als Etikett daneben
  return m;
}

function onRareKilled(e) {
  const r = RUN;
  r.stats.rares = (r.stats.rares || 0) + 1;
  Meta.count('rares');
  const chest = { type: 'chest', tier: r.rng.chance(0.4) ? 3 : 2, boss: false, legend: RARE_LEGEND, x: e.x, y: e.y };
  r.items.push(chest);
  log(T`${e.name} hinterlässt eine Truhe!`, 'r4');
  chronicle(T`Rarer Gegner besiegt: ${e.rare}`, '#d0d0ff', 'boss');
}

// ---------------------------------------------------------------- Quests
// Optional, einer pro Ebene (ab Ebene 2). need: Ziel · have: Fortschritt
const FLOOR_QUESTS = {
  elites:  { name: 'Elitejagd', text: q => T`Besiegt ${q.need} Elite-Gegner` },
  kills:   { name: 'Säuberung', text: q => T`Besiegt ${q.need} Gegner auf dieser Ebene` },
  speed:   { name: 'Eilbote', text: q => T`Erreicht die Treppe in höchstens ${q.need} Runden` },
  chests:  { name: 'Schatzsucher', text: q => (q.need === 1 ? T('Öffnet die Truhe dieser Ebene') : T`Öffnet alle ${q.need} Truhen dieser Ebene`) },
  lantern: { name: 'Die verlorene Laterne', text: () => T('Findet die verlorene Laterne irgendwo auf dieser Ebene') },
};
const QUEST_CHANCE = 0.6;

const questReward = () => ({ gold: 15 + RUN.depth * 8, xp: 5 + RUN.depth * 5 });

function setupQuest(rooms) {
  const r = RUN;
  if (r.depth < 2 || !r.rng.chance(QUEST_CHANCE)) return;
  const id = r.rng.pick(Object.keys(FLOOR_QUESTS)), q = { id, need: 1, have: 0, done: false };
  if (id === 'elites') {
    // Genug Elite-Gegner sicherstellen
    // explodierende Gegner nicht (sie sprengen sich selbst – die Quest wäre unlösbar)
    const normal = r.entities.filter(e => e.kind === 'monster' && !isBossLike(e) && !e.elite && !e.data.explode);
    const hunted = () => r.entities.filter(e => e.elite && !e.data.explode).length;
    while (hunted() < 2 && normal.length) makeElite(normal.splice(r.rng.int(0, normal.length - 1), 1)[0]);
    q.need = Math.min(2, hunted());
    if (!q.need) return;
  } else if (id === 'kills') q.need = 6 + Math.floor(r.depth / 2);
  else if (id === 'speed') q.need = 140 + r.depth * 8;
  else if (id === 'chests') {
    // Gezählt werden genau die Truhen, die jetzt auf der Ebene stehen (ohne Schatzkammer) – Beute-Truhen von Gegnern nicht
    const xs = r.items.filter(it => it.type === 'chest' && !it.vault);
    xs.forEach(it => { it.questChest = true; });
    q.need = xs.length;
    if (!q.need) return;
  } else if (id === 'lantern') {
    const pos = freeInRoom(r.rng.pick(rooms.slice(1)));
    if (!pos) return;
    r.items.push({ type: 'quest', x: pos.x, y: pos.y });
  }
  r.floor.quest = q;
  log(T`Quest: ${questText(q)}.`, 'info');
  UI.questStart(q);
}

const questText = q => FLOOR_QUESTS[q.id].text(q);

// kind: 'elite' | 'kill' | 'chest' | 'lantern' | 'stairs'
function questProgress(kind) {
  const r = RUN, q = r.floor && r.floor.quest;
  if (!q || q.done) return;
  const match = { elites: 'elite', kills: 'kill', chests: 'chest', lantern: 'lantern' }[q.id];
  if (q.id === 'speed') {
    if (kind === 'stairs' && r.turn - r.floor.turn0 <= q.need) completeQuest(q);
    return;
  }
  if (kind !== match) return;
  q.have++;
  if (q.have >= q.need) completeQuest(q);
}

function completeQuest(q) {
  const r = RUN, p = r.player, rw = questReward(), xp = scaledXp(rw.xp);
  q.done = true;
  r.stats.quests = (r.stats.quests || 0) + 1;
  Meta.count('quests');
  const g = gainGold(rw.gold);
  log(T`Quest abgeschlossen: ${FLOOR_QUESTS[q.id].name}! (+${g} Gold, +${xp} EP)`, 'epic');
  floater(p, T('Quest abgeschlossen!'), '#ffd100', true);
  chronicle(T`Quest abgeschlossen: ${FLOOR_QUESTS[q.id].name}`, '#ffd100', 'quest');
  Sound.play('turnin');
  gainRep(zoneFaction(), REP_QUEST);   // Ruf bei der Fraktion der Zone
  gainXp(xp);
}

// Ist die Zeit für den Eilauftrag schon abgelaufen?
const questFailed = q => q.id === 'speed' && !q.done && RUN.turn - RUN.floor.turn0 > q.need;

// ---------------------------------------------------------------- Fallen, Geheimräume, Schlüssel
// Fallen liegen versteckt ({ type: 'trap', hidden }) – Warten sucht die Umgebung ab, die Erkenntnis-Schriftrolle zeigt alle.
// Eine entdeckte Falle wird beim Betreten entschärft. Geheimräume hinter einer Wand (RUN.floor.secret) mit Truhe.
// Verschlossene Schatztruhe: den Schlüssel trägt ein Elite-Gegner der Ebene.
const TRAPS = {
  dart:   { name: 'Pfeilfalle', color: '#d0d0d0' },
  poison: { name: 'Giftnadel', color: '#6fdf6f' },
  alarm:  { name: 'Alarmglocke', color: '#ffb000' },
};
const SEARCH_CHANCE = 0.45;

function placeSecrets(rooms) {
  const r = RUN;
  if (r.depth < 2 || !rooms.length) return;
  for (let i = r.rng.int(1, 2 + Math.floor(r.depth / 4)); i > 0; i--) {
    const pos = freeInRoom(r.rng.pick(rooms));
    if (pos) r.items.push({ type: 'trap', kind: r.rng.pick(Object.keys(TRAPS)), hidden: true, x: pos.x, y: pos.y });
  }
  if (r.rng.chance(0.3)) carveSecretRoom(r.map.rooms);
  if (r.rng.chance(0.2)) {
    let holder = r.entities.find(e => e.elite && !e.boss && !e.data.explode);   // Schlüsselträger: kein explodierender Gegner
    if (!holder) {
      const normal = r.entities.filter(e => e.kind === 'monster' && !isBossLike(e) && !e.data.explode);
      if (normal.length) holder = makeElite(r.rng.pick(normal));
    }
    const pos = freeInRoom(r.rng.pick(rooms));
    if (holder && pos) { holder.key = true; r.items.push({ type: 'chest', tier: 3, locked: true, x: pos.x, y: pos.y }); }
  }
}

// 3×3-Raum im Fels neben einem Raum; die Wand dazwischen ist die Geheimtür
function carveSecretRoom(rooms) {
  const r = RUN, t = r.map.tiles;
  const solid = (x, y) => x > 0 && y > 0 && x < MAP_W - 1 && y < MAP_H - 1 && t[idx(x, y)] === TILE.WALL;
  for (let tries = 0; tries < 40; tries++) {
    const room = r.rng.pick(rooms), c = roomCenter(room), side = r.rng.int(0, 3);
    const [dx, dy] = [[1, 0], [-1, 0], [0, 1], [0, -1]][side];
    // Von der Raummitte nach außen bis zum ersten Fels – so passt die Tür auch an unregelmäßige Höhlenräume
    const door = { x: c.x, y: c.y };
    for (let k = 0; k < 12 && t[idx(door.x, door.y)] !== TILE.WALL; k++) { door.x += dx; door.y += dy; }
    const mid = { x: door.x + dx * 2, y: door.y + dy * 2 };
    if (!solid(door.x, door.y) || t[idx(door.x - dx, door.y - dy)] === TILE.WALL) continue;
    let ok = true;
    for (let y = mid.y - 2; y <= mid.y + 2 && ok; y++) for (let x = mid.x - 2; x <= mid.x + 2; x++) {
      if (x === door.x && y === door.y) continue;
      if (!solid(x, y)) { ok = false; break; }
    }
    if (!ok) continue;
    for (let y = mid.y - 1; y <= mid.y + 1; y++) for (let x = mid.x - 1; x <= mid.x + 1; x++) t[idx(x, y)] = TILE.FLOOR;
    r.floor.secret = { x: door.x, y: door.y, found: false };
    placeChest(mid, r.rng.chance(0.15) ? 3 : 2);
    return;
  }
}

// Geheimtür öffnen (gefunden oder per Erkenntnis-Schriftrolle)
function revealSecretDoor(quiet = false) {
  const r = RUN, s = r.floor && r.floor.secret;
  if (!s || s.found) return;
  s.found = true;
  r.map.tiles[idx(s.x, s.y)] = TILE.FLOOR;
  r.dirty = true;
  if (!quiet) { log(T('Ihr entdeckt eine Geheimtür!'), 'epic'); floater(r.player, T('Geheimtür!'), '#ffd100', true); }
  r.stats.secrets = (r.stats.secrets || 0) + 1;
  Meta.count('secrets');
  Tutorial.learn('secrets');
}

// Beim Warten: Fallen und Geheimtüren im Umkreis von 2 Feldern suchen; im Vorbeigehen (passive) direkt daneben.
// Mit der Verzauberung „Spürsinn“ doppelt so erfolgreich – und im Vorbeigehen schon auf 2 Felder.
function searchAround(passive = false) {
  const r = RUN, p = r.player, keen = !!enchantItem('vision');
  const range = passive && !keen ? 1 : 2, chance = Math.min(0.95, SEARCH_CHANCE * (keen ? 2 : 1));
  for (const it of r.items) {
    if (it.type === 'trap' && it.hidden && cheb(it, p) <= range && r.rng.chance(chance)) {
      it.hidden = false;
      log(T`Ihr entdeckt eine ${TRAPS[it.kind].name}!`, 'info');
    }
  }
  const s = r.floor && r.floor.secret;
  if (s && !s.found && cheb(s, p) <= range && r.rng.chance(chance)) revealSecretDoor();
}

// Erkenntnis-Schriftrolle: alle Fallen und die Geheimtür zeigen
function revealAllSecrets() {
  for (const it of RUN.items) if (it.type === 'trap') it.hidden = false;
  revealSecretDoor(true);
}

// Auf eine Falle getreten: versteckt = sie löst aus, entdeckt = entschärft (etwas Erfahrung)
function stepOnTrap(it) {
  const r = RUN, p = r.player, tr = TRAPS[it.kind];
  r.items.splice(r.items.indexOf(it), 1);
  Tutorial.learn('traps');   // auch eine ausgelöste Falle zählt als erlebt (Hinweis folgt)
  Codex.meet('trap:' + it.kind); Codex.save();
  if (!it.hidden) {
    log(T`Ihr entschärft die ${tr.name}.`, 'info');
    Meta.count('trapsDisarmed');
    gainXp(scaledXp(4 + r.depth * 2));
    return;
  }
  Sound.play('trap');
  if (it.kind === 'dart') dealDamage(null, p, 3 + r.depth * 1.5, { ability: tr.name, noCrit: true });
  else if (it.kind === 'poison') {
    addEffect(p, fx('poison', { dmg: 2 + Math.floor(r.depth / 3), turns: 5 }));
    log(T`${tr.name}! Ihr seid vergiftet.`, 'bad');
  } else {
    const woken = enemies().filter(e => cheb(e, p) <= 15);
    for (const e of woken) alertMonster(e);
    log(woken.length === 1 ? T`${tr.name}! Ein Gegner wurde alarmiert.` : woken.length ? T`${tr.name}! ${woken.length} Gegner wurden alarmiert.` : T`${tr.name}! Niemand hat es gehört.`, 'bad');
  }
}

// Hinweis in der Seitenleiste, wenn eine unentdeckte Geheimtür bzw. eine versteckte Falle in der Nähe ist
const secretNearby = () => { const s = RUN.floor && RUN.floor.secret; return !!(s && !s.found && cheb(s, RUN.player) <= 3); };
const TRAP_NOTICE = 2;
const noticeRange = () => TRAP_NOTICE;
const trapNearby = () => RUN.items.some(it => it.type === 'trap' && it.hidden && cheb(it, RUN.player) <= noticeRange() && isVisible(it.x, it.y));

// Nach jeder Runde: Anzeichen im Kampflog – einmal je Falle bzw. einmal je Geheimtür
function noticeSecrets() {
  const r = RUN, p = r.player;
  if (r.batch || r.over) return;
  for (const it of r.items) {
    if (it.type !== 'trap' || !it.hidden || it.noticed || cheb(it, p) > noticeRange() || !isVisible(it.x, it.y)) continue;
    it.noticed = true;
    log(T('Der Boden hier wirkt seltsam … Wartet, um ihn abzusuchen.'), 'info');
  }
  const s = r.floor && r.floor.secret;
  if (s && !s.found && !s.noticed && cheb(s, p) <= 3) {
    s.noticed = true;
    log(T('Ein kühler Luftzug streift Euch – eine der Wände wirkt nicht ganz echt.'), 'info');
  }
}

// ---------------------------------------------------------------- Sieg
// Der Endboss (final) beendet das Abenteuer – auf Wunsch geht es danach unendlich weiter
function onBossKilled(e) {
  const r = RUN;
  if (!e.data.final || r.mode.endless) return;
  r.stats.won = true;
  Meta.recordWin(r);   // vor dem Zählen: erkennt, was dieser Sieg neu freischaltet (z. B. Langzeit-Quests)
  Meta.count('wins');
  chronicle(T`Sieg über ${e.name}!`, '#ffd100', 'win');
  // Die Wahl (Sieg oder Unendlichkeit) erscheint, sobald die Boss-Truhe offen ist bzw. an der Treppe (victoryCheck) –
  // gespeichert: nach einem Neuladen erscheint sie erneut
  r.victoryPending = true;
  log(T('Öffnet die Prunktruhe – danach entscheidet Ihr über Euren Sieg.'), 'epic');
}
