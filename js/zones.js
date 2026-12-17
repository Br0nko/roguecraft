'use strict';
// Zonen-Eigenheiten: Jede der sechs Zonen (ZONES in data.js, je drei Ebenen) hat eine feste Regel – zusätzlich zu den
// zufälligen Ebenen-Modifikatoren. Im Unendlich-Modus (ab Ebene 19) wechselt die Zone alle drei Ebenen zufällig (aus dem Seed).

const ZONE_BLOCK = 3, ZONE_LAST = 18;   // Ebenen je Zone · letzte Ebene der festen Folge

// Zone einer Ebene: bis Ebene 18 nach ZONES, darüber je Dreierblock zufällig – nie zweimal dieselbe hintereinander.
// Gleicher Seed, gleiche Folge: jeder Block wird aus Seed und Blocknummer berechnet (kein eigener Speicherstand nötig).
function zoneFor(depth, seedStr = RUN ? RUN.seedStr : '') {
  if (depth <= ZONE_LAST) return [...ZONES].reverse().find(z => depth >= z.from);
  let prev = ZONES.length - 1;
  for (let b = 0, n = Math.floor((depth - ZONE_LAST - 1) / ZONE_BLOCK); b <= n; b++) {
    const g = makeRng(hashSeed(`${seedStr}:zone:${b}`)), pool = ZONES.map((z, i) => i).filter(i => i !== prev);
    prev = g.pick(pool);
  }
  return ZONES[prev];
}

// rule: Name der Regel · desc: Beschreibung (Kopfzeile, Kompendium) · setup(rooms): Objekte auf der Ebene verteilen
// rooms: gewöhnliche Räume ohne Start- und Treppenraum und ohne besondere Räume (rooms.js)
const ZONE_RULES = {
  mines: { rule: 'Erzadern', color: '#ffd100', desc: '2–3 Erzadern (%) je Ebene: Abbauen bringt Gold – doch der Lärm lockt alle Gegner im Umkreis von 8 Feldern an.',
    setup(rooms) {
      const r = RUN;
      for (let i = r.rng.int(2, 3); i > 0 && rooms.length; i--) { const pos = freeInRoom(r.rng.pick(rooms)); if (pos) r.items.push({ type: 'ore', x: pos.x, y: pos.y }); }
    } },
  crypts: { rule: 'Unruhige Tote', color: '#9aa0b8', desc: 'Besiegte gewöhnliche Gegner erheben sich mit 20% Chance nach 3 Runden noch einmal – als schwächerer Wiedergänger.' },
  ember: { rule: 'Lava', color: '#ff5a2a', desc: '2–3 Räume stehen fast ganz unter Lava (~) – nur schmale Pfade führen hindurch. Wer auf Lava steht, erleidet pro Runde Feuerschaden. Gegner und Begleiter meiden sie.',
    setup(rooms) {
      const r = RUN, lava = [];
      const big = rooms.filter(o => o.w >= 6 && o.h >= 5);
      // Lavaseen: 2–3 große Räume fast ganz unter Lava, nur schmale Pfade zwischen den Eingängen bleiben frei
      const lakes = [];
      for (let n = Math.min(big.length, r.rng.int(2, 3)); n > 0; n--) { const o = big.splice(r.rng.int(0, big.length - 1), 1)[0]; lavaLake(o, lava); lakes.push(o); }
      // Dazu in 1–2 weiteren Räumen ein kleiner Lavafleck (im Inneren – außen herum bleibt ein Weg)
      const rest = rooms.filter(o => !lakes.includes(o) && o.w >= 5 && o.h >= 4);
      for (let n = Math.min(rest.length, r.rng.int(1, 2)); n > 0; n--) {
        const o = rest.splice(r.rng.int(0, rest.length - 1), 1)[0], c = roomCenter(o);
        // Kleine Fläche im Rauminneren: nie am Rand (dort bleibt ein Weg außen herum), nie auf der Raummitte (dort münden die Gänge)
        let x = r.rng.int(o.x + 1, o.x + o.w - 2), y = r.rng.int(o.y + 1, o.y + o.h - 2);
        for (let k = r.rng.int(4, 7); k > 0; k--) {
          const ok = x > o.x && x < o.x + o.w - 1 && y > o.y && y < o.y + o.h - 1 && !(x === c.x && y === c.y) && tileAt(x, y) === TILE.FLOOR
            && !entityAt(x, y) && !r.items.some(it => it.x === x && it.y === y);
          if (ok && !lava.includes(idx(x, y))) lava.push(idx(x, y));
          const [dx, dy] = r.rng.pick(DIRS8.filter(d => !d[0] || !d[1]));
          x = clamp(x + dx, o.x + 1, o.x + o.w - 2); y = clamp(y + dy, o.y + 1, o.y + o.h - 2);
        }
      }
      r.floor.lava = lava;
    } },
  // Klirrender Frost: Nahkampftreffer der Gegner unterkühlen Euch (chillHit) – bei CHILL_MAX Stapeln friert Ihr 1 Runde ein
  ice: { rule: 'Klirrender Frost', color: '#a0e8ff', desc: 'Jeder Nahkampftreffer eines Gegners unterkühlt Euch (−10% Ausweichen je Stapel). Bei 3 Stapeln friert Ihr 1 Runde ein. Die Kälte verfliegt 5 Runden nach dem letzten Treffer.' },
  shadow: { rule: 'Zwielicht', color: '#b090e0', desc: 'Eure Sichtweite sinkt um 1, die der Gegner um 2.' },
  void: { rule: 'Leerenrisse', color: '#ff3cff', desc: '3 Risse (∩) je Ebene: Betretet Ihr ihren Raum, brechen Gegner aus der Leere hervor. Sind sie besiegt, schließt sich der Riss und hinterlässt eine Truhe – dafür gibt es weniger gewöhnliche Truhen.',
    setup(rooms) {
      const r = RUN, pool = rooms.slice();
      // Die Riss-Truhen ersetzen gewöhnliche Truhen dieser Räume (keine Schlüssel-, Quest- oder Raumtruhen) – nicht mehr Truhen als sonst
      const plain = r.items.filter(it => it.type === 'chest' && !it.locked && !it.vault && !it.boss && !it.questChest && rooms.some(o => inRoomCell(o, it.x, it.y)));
      for (let i = 0; i < 3 && pool.length; i++) {
        const pos = freeInRoom(pool.splice(r.rng.int(0, pool.length - 1), 1)[0]);
        if (!pos) continue;
        const old = plain.length ? plain.splice(r.rng.int(0, plain.length - 1), 1)[0] : null;
        if (old) r.items.splice(r.items.indexOf(old), 1);
        r.items.push({ type: 'rift', x: pos.x, y: pos.y, uid: r.nextId++, tier: old ? old.tier : rollChestTier() });
      }
    } },
};
const CHILL_MAX = 3, CHILL_TURNS = 5, CHILL_DODGE = 0.1, CHILL_SAFE = 3, ZONE_RISE = 0.2, ZONE_RISE_TURNS = 3, ZONE_NOISE = 8, ZONE_SIGHT = 1, ZONE_ENEMY_SIGHT = 2;
const LAVA_FILL = 0.95;   // Lavasee: Anteil der übrigen Felder (nach den freien Pfaden), der zu Lava wird

// Lavasee in einem Raum: alle Eingänge sind über schmale, freie Pfade mit der Raummitte verbunden (Breitensuche, nur gerade Schritte);
// Gegenstände und Figuren liegen nie in der Lava und bekommen ebenfalls einen Pfad. Der Rest wird größtenteils zu Lava.
function lavaLake(o, lava) {
  const r = RUN, key = (x, y) => y * MAP_W + x;
  const cells = [];
  for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) if (inRoomCell(o, x, y) && tileAt(x, y) === TILE.FLOOR) cells.push({ x, y });
  const inRoom = new Set(cells.map(c => key(c.x, c.y)));
  const DIR4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  // Eingänge: Raumfelder mit einem begehbaren Nachbarn außerhalb des Raums (Gänge, Türen)
  const doors = cells.filter(c => DIR4.some(([dx, dy]) => !inRoom.has(key(c.x + dx, c.y + dy)) && inBounds(c.x + dx, c.y + dy) && !isWall(c.x + dx, c.y + dy)));
  const busy = cells.filter(c => entityAt(c.x, c.y) || r.items.some(it => it.x === c.x && it.y === c.y));
  const c0 = roomCenter(o), center = inRoom.has(key(c0.x, c0.y)) ? c0 : cells[0];
  if (!center) return;
  // Breitensuche ab der Mitte, mit zufälliger Reihenfolge der Richtungen (krumme Pfade statt immer gleicher Kreuze)
  // Mischen nach Fisher-Yates: sort() mit Zufalls-Vergleich ruft den Zufall je nach Browser-Zustand verschieden oft ab (gleicher Seed, andere Karte)
  const prev = new Map([[key(center.x, center.y), null]]), q = [center];
  while (q.length) {
    const c = q.shift(), dirs = DIR4.slice();
    for (let i = dirs.length - 1; i > 0; i--) { const j = r.rng.int(0, i); [dirs[i], dirs[j]] = [dirs[j], dirs[i]]; }
    for (const [dx, dy] of dirs) { const k = key(c.x + dx, c.y + dy); if (inRoom.has(k) && !prev.has(k)) { prev.set(k, key(c.x, c.y)); q.push({ x: c.x + dx, y: c.y + dy }); } }
  }
  const safe = new Set([key(center.x, center.y)]);
  for (const t of [...doors, ...busy]) for (let k = key(t.x, t.y); k !== null && k !== undefined && !safe.has(k); k = prev.get(k)) safe.add(k);
  // Personen bleiben stehen und lassen sich nicht umgehen: Liegt eine auf dem Pfad (z. B. am Eingang), sperrte sie ihn – um sie
  // herum bleibt deshalb ein Ring frei, über den man an ihr vorbeikommt
  for (const e of r.entities) if (e.kind === 'npc' && inRoom.has(key(e.x, e.y)))
    for (const [dx, dy] of DIRS8) { const k = key(e.x + dx, e.y + dy); if (inRoom.has(k)) safe.add(k); }
  // Ein paar Trittsteine bleiben frei (Inseln) – der Rest wird zu Lava
  for (const c of cells) {
    const k = key(c.x, c.y);
    if (!safe.has(k) && r.rng.chance(LAVA_FILL) && !lava.includes(idx(c.x, c.y))) lava.push(idx(c.x, c.y));
  }
}

// Leerenriss: Betritt der Held seinen Raum, brechen Gegner hervor (riftOf = uid); sind alle besiegt, schließt er sich zu einer Truhe
const RIFT_SPAWN = [2, 4];
function tickRifts() {
  const r = RUN, p = r.player, room = roomAt(p.x, p.y);
  for (const it of r.items.filter(o => o.type === 'rift')) {
    if (it.uid === undefined) it.uid = r.nextId++;   // ältere Spielstände
    if (!it.open) {
      if (!room || !inRoomCell(room, it.x, it.y)) continue;
      it.open = true;
      const pool = monsterPool(), n = r.rng.int(RIFT_SPAWN[0], RIFT_SPAWN[1]) + (r.depth >= 16 ? 1 : 0);
      const spawned = [];
      for (let i = 0; i < n && pool.length; i++) {
        const pos = freeNear(it, 3);
        if (!pos) break;
        const m = makeMonster(r.rng.weighted(pool, d => d.w), pos.x, pos.y);
        Object.assign(m, { aware: true, riftOf: it.uid });
        r.entities.push(m); spawned.push(pos);
      }
      flashCells([it, ...spawned], '#ff3cff');
      const k = spawned.length;
      log(k === 1 ? T('Der Leerenriss reißt auf – ein Gegner bricht hervor!') : k ? T`Der Leerenriss reißt auf – ${k} Gegner brechen hervor!` : T('Der Leerenriss reißt auf!'), 'yell');
      floater(p, T('Leerenriss!'), '#ff3cff', true);
      Sound.play('descend');
      continue;
    }
    // Offen: geschlossen, sobald keiner seiner Gegner mehr lebt – an seiner Stelle eine Truhe
    if (r.entities.some(e => e.riftOf === it.uid && e.hp > 0)) continue;
    r.items.splice(r.items.indexOf(it), 1);
    placeChest({ x: it.x, y: it.y }, it.tier ?? rollChestTier());
    log(T('Der Leerenriss schließt sich – zurück bleibt eine Truhe.'), 'loot');
    if (isVisible(it.x, it.y)) floater({ x: it.x, y: it.y }, T('Riss geschlossen'), '#ff3cff', true);
  }
}

const zoneRule = () => (RUN && RUN.zone && ZONE_RULES[RUN.zone.id]) || null;
const zoneIs = id => !!(RUN && RUN.zone && RUN.zone.id === id);

// Lava-Felder der Ebene als Menge (die Liste in RUN.floor.lava wird gespeichert, die Menge nur zwischengehalten)
let lavaCache = { arr: null, set: null };
function isLava(x, y) {
  const arr = RUN && RUN.floor && RUN.floor.lava;
  if (!arr || !arr.length) return false;
  if (lavaCache.arr !== arr || lavaCache.set.size !== arr.length) lavaCache = { arr, set: new Set(arr) };
  return lavaCache.set.has(idx(x, y));
}
const lavaDamage = () => 3 + RUN.depth;

// Klirrender Frost (Eiskavernen): ein Stapel „Unterkühlt“ je Nahkampftreffer; voll → 1 Runde eingefroren
function chillHit(p) {
  if (!zoneIs('ice') || p.hp <= 0) return;
  // Nach dem Einfrieren (1 Runde) CHILL_SAFE Runden ohne neue Stapel – sonst frieren schnelle Rudel (Frostwölfe) Euch fast dauerhaft ein
  if ((p.chillSafe || 0) > RUN.turn) return;
  const ef = getEffect(p, 'chill');
  const n = (ef ? ef.stacks || 1 : 0) + 1;
  if (n >= CHILL_MAX) {
    removeEffect(p, 'chill');
    addEffect(p, fx('freeze', { turns: 1 }));
    p.chillSafe = RUN.turn + 1 + CHILL_SAFE;
    floater(p, T('Eingefroren!'), '#a0e8ff', true);
    log(T('Die Kälte lässt Euch erstarren – eine Runde eingefroren!'), 'bad');
    return;
  }
  if (ef) Object.assign(ef, { stacks: n, turns: CHILL_TURNS });
  else p.effects.push({ id: 'chill', type: 'chill', name: 'Unterkühlt', stacks: 1, turns: CHILL_TURNS });
  floater(p, T`Unterkühlt ×${n}`, '#a0e8ff');
}
const chillDodge = p => { const ef = p.kind === 'player' && getEffect(p, 'chill'); return ef ? CHILL_DODGE * (ef.stacks || 1) : 0; };

// Beim Betreten einer Ebene (nach populate): Objekte der Zonen-Regel verteilen, neue Zone melden
function setupZone(allRooms, start, end) {
  const r = RUN, Z = zoneRule();
  if (!Z) return;
  const rooms = allRooms.filter(o => o !== start && o !== end && !o.kind);
  if (Z.setup) Z.setup(rooms.length ? rooms : allRooms.filter(o => o !== start && o !== end));
  // Entdeckt (Kompendium, Erfolg) und beim ersten Betreten in diesem Abenteuer angekündigt
  Codex.meet('zone:' + r.zone.id); Codex.save();
  const seen = (Meta.data.lifetime.zones ||= {});
  if (!seen[r.zone.id]) { seen[r.zone.id] = 1; Meta.save(); }
  if (r.stats.zoneSeen !== r.zone.id) {
    r.stats.zoneSeen = r.zone.id;
    log(T`Zonen-Regel – ${T(Z.rule)}: ${T(Z.desc)}`, 'info');
    if (r.depth > 1) Tutorial.learn('zones');
  }
}

// Nach jeder Runde: Lava-Schaden, Leerenrisse und Wiedergänger
function tickZone() {
  const r = RUN;
  if (r.items.some(it => it.type === 'rift')) tickRifts();
  if (r.floor && r.floor.lava && r.floor.lava.length)
    for (const e of r.entities.slice()) if (e.hp > 0 && e.kind !== 'totem' && e.faction !== 'neutral' && isLava(e.x, e.y))
      dealDamage(null, e, lavaDamage(), { dot: true, ability: T('Lava'), color: '#ff5a2a' });
  const risers = r.floor && r.floor.risers;
  if (!risers || !risers.length || r.over) return;
  for (const x of risers.filter(q => r.turn >= q.at)) {
    risers.splice(risers.indexOf(x), 1);
    const data = dataByKey(x.key), pos = isFree(x.x, x.y) ? x : freeAdjacent(x);
    if (!data || !pos) continue;
    const m = makeMonster(data, pos.x, pos.y);
    Object.assign(m, { risen: true, name: T('Wiedergänger'), color: '#9aa0b8', maxHp: Math.max(1, Math.round(m.maxHp / 2)), atk: m.atk.map(v => Math.max(1, Math.round(v * 0.7))), xpMult: 0.3, aware: true });
    m.hp = m.maxHp;
    r.entities.push(m);
    if (isVisible(m.x, m.y)) { log(T`${data.name} erhebt sich als Wiedergänger!`, 'bad'); floater(m, T('Erhebt sich!'), '#9aa0b8', true); }
  }
}

// Unruhige Tote (Aschegrüfte): ein besiegter gewöhnlicher Gegner kann sich noch einmal erheben
function zoneOnKill(e) {
  const r = RUN;
  if (!zoneIs('crypts') || e.risen || isBossLike(e) || e.elite || e.dummy || e.summoned || !e.data || !e.data.key || e.data.minD >= 99) return;
  if (r.rng.chance(ZONE_RISE)) (r.floor.risers ||= []).push({ x: e.x, y: e.y, key: e.data.key, at: r.turn + ZONE_RISE_TURNS });
}

// Erzader abbauen: Gold wie eine kleine Truhe – der Lärm weckt Gegner in der Nähe
function mineOre(it) {
  const r = RUN, p = r.player;
  r.items.splice(r.items.indexOf(it), 1);
  const n = gainGold(Math.round(r.rng.int(3, 5) * (2 + r.depth) * 0.6));
  const woken = enemies().filter(e => !e.aware && cheb(e, p) <= ZONE_NOISE);
  for (const e of woken) alertMonster(e);
  log(woken.length ? T`Ihr brecht die Erzader auf: ${n} Gold. Der Lärm lockt Gegner an!` : T`Ihr brecht die Erzader auf: ${n} Gold.`, woken.length ? 'bad' : 'loot');
  floater(p, `+${n} G`, '#ffd100');
  Sound.play('loot');
}
