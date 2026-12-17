'use strict';
// Besondere Räume: einzelne Räume einer Ebene bekommen eine Art (room.kind) mit eigenem Inhalt und getöntem Boden.
// Die normale Verteilung (Gegner, Truhen, Personen, Orte) bleibt und kommt obendrauf. room.kind wird mit der Karte gespeichert.
// Start- und Treppenraum sind nie besonders – Bosse stehen also nie in einem solchen Raum.

// color: Bodentönung und Schrift · desc: Kompendium · setup(room, pool): Inhalt verteilen · rare: getrennt ausgewürfelt (Goldhort)
const ROOM_TYPES = {
  library: { name: 'Bibliothek', color: '#c8a0ff', desc: 'Auf den Pulten liegen 1–2 Schriftrollen oder andere Vorräte.',
    setup(room) {
      const r = RUN;
      for (let i = r.rng.int(1, 2); i > 0; i--) { const pos = freeInRoom(room); if (pos) r.items.push({ type: 'cons', id: r.rng.pick(lootConsumables()), x: pos.x, y: pos.y }); }
    } },
  armory: { name: 'Waffenkammer', color: '#c0c8d8', desc: 'Ein Waffenständer mit drei starken Ausrüstungsteilen – wer zugreift, ruft einen Mini-Boss herbei (ohne Truhe).',
    setup(room) {
      const r = RUN, pos = freeInRoom(room);
      if (!pos) return;
      // Drei verschiedene Plätze, passend zur Klasse – schon jetzt festgelegt (gleicher Seed, gleiche Auswahl)
      const slots = SLOT_ORDER.filter(s => s !== 'offhand' || GEAR[r.player.cls.id].offhand), picks = [];
      while (picks.length < 3 && slots.length) picks.push(slots.splice(r.rng.int(0, slots.length - 1), 1)[0]);
      r.items.push({ type: 'event', ev: 'armory', used: false, x: pos.x, y: pos.y, choices: picks.map(s => armoryItem(s)) });
    } },
  crypt: { name: 'Gruft', color: '#9aa0b8', desc: 'Eine große Gruppe Gegner mit einem Elite-Gegner bewacht eine Verzierte Truhe oder Prunktruhe.',
    setup(room, pool) {
      const r = RUN, before = new Set(r.entities);
      spawnPack(room, pool, 3);   // eine größere Gruppe (zwei Gruppen waren in der Messung zu hart)
      const fresh = r.entities.filter(e => !before.has(e) && e.kind === 'monster');
      const able = fresh.filter(e => !e.data.explode);   // nie selbst sprengende (Belohnung ginge verloren)
      if (able.length && !fresh.some(e => e.elite)) makeElite(r.rng.pick(able));
      const pos = freeInRoom(room);
      if (pos) placeChest(pos, r.rng.chance(0.35) ? 3 : 2);
    } },
  shrooms: { name: 'Pilzhöhle', color: '#70d090', desc: '3–4 Glühkappen in bis zu drei Farben; jede Farbe hat eine verborgene, dauerhafte Wirkung, die sich stapelt.',
    setup(room) {
      const r = RUN;
      for (let i = r.rng.int(3, 4); i > 0; i--) { const pos = freeInRoom(room); if (pos) r.items.push({ type: 'shroom', color: r.rng.pick(shroomState().colors), x: pos.x, y: pos.y }); }
    } },
  flooded: { name: 'Überfluteter Raum', color: '#4a8aff', desc: 'Wer im Wasser steht, ist verlangsamt – Ihr, Eure Begleiter und alle Gegner außer Bossen, Mini-Bossen und raren Gegnern. In der Mitte wartet eine Verzierte Truhe.',
    setup(room) {
      const c = roomCenter(room), free = isFree(c.x, c.y) && !RUN.items.some(it => it.x === c.x && it.y === c.y) ? c : freeInRoom(room);
      if (free) placeChest(free, 2);
    } },
  vault: { rare: true, name: 'Goldhort', color: '#ffd100', desc: 'Sehr selten: Goldhaufen und drei Truhen, darunter eine Prunktruhe. Höchstens eine je Abenteuer.',
    setup(room) {
      const r = RUN;
      const chest = tier => { const pos = freeInRoom(room); if (pos) r.items.push({ type: 'chest', tier, boss: false, vault: true, x: pos.x, y: pos.y }); };
      chest(3); chest(r.rng.int(1, 2)); chest(r.rng.int(1, 2));
      // Gold: zusammen etwa so viel wie zwei Prunktruhen der Ebene
      const piles = r.rng.int(4, 6), total = Math.round(2 * 4 * 2 * (2 + r.depth) * 0.6 * CHESTS[3].goldMult);
      for (let i = 0; i < piles; i++) { const pos = freeInRoom(room); if (pos) r.items.push({ type: 'gold', amount: Math.max(1, Math.round(total / piles)), x: pos.x, y: pos.y }); }
    } },
};
const ROOM_CHANCE = 0.6, ROOM_SECOND = 0.3, VAULT_CHANCE = 0.03;

// Raum, in dem ein Feld liegt (Gänge: null)
const roomAt = (x, y) => (RUN.map.rooms || []).find(o => inRoomCell(o, x, y)) || null;
const roomKindAt = (x, y) => { const o = roomAt(x, y); return o && o.kind && ROOM_TYPES[o.kind] ? o.kind : null; };

// Einen Raum zur Art kind machen (auch vom Dev-Panel genutzt)
function makeSpecialRoom(room, kind, pool = monsterPool()) {
  room.kind = kind; delete room.seen;
  ROOM_TYPES[kind].setup(room, pool);
}

// Beim Erzeugen einer Ebene (populate): ab Ebene 2 mit 60% ein besonderer Raum, ab Ebene 7 mit 30% ein zweiter (andere Art).
// Der Goldhort wird getrennt ausgewürfelt: 3% je Ebene ab Ebene 3, höchstens eine je Abenteuer.
function placeSpecialRooms(rooms, pool) {
  const r = RUN;
  if (r.depth < 2) return;
  const free = rooms.filter(o => !o.kind && o.w * o.h >= 24);
  const take = () => (free.length ? free.splice(r.rng.int(0, free.length - 1), 1)[0] : null);
  const kinds = Object.keys(ROOM_TYPES).filter(k => !ROOM_TYPES[k].rare);
  let n = r.rng.chance(ROOM_CHANCE) ? 1 : 0;
  if (n && r.depth >= 7 && r.rng.chance(ROOM_SECOND)) n = 2;
  for (let i = 0; i < n; i++) {
    const room = take();
    if (!room) break;
    makeSpecialRoom(room, kinds.splice(r.rng.int(0, kinds.length - 1), 1)[0], pool);
  }
  if (r.depth >= 3 && !r.stats.vault && r.rng.chance(VAULT_CHANCE)) {
    const room = take();
    if (room) { r.stats.vault = true; makeSpecialRoom(room, 'vault', pool); }
  }
}

// Nach jeder Runde: Wasser verlangsamt alle Figuren im überfluteten Raum; ein neu betretener Raum wird gemeldet
function tickRooms() {
  const r = RUN, p = r.player;
  if (!r.map || !r.map.rooms) return;
  for (const e of r.entities) {
    if (e.hp <= 0 || e.faction === 'neutral' || e.kind === 'totem' || isBossLike(e)) continue;   // Bosse, Mini-Bosse und rare Gegner nicht
    // Treter der Flinkheit: immun – nicht jede Runde erneut „Immun“ melden
    if (roomKindAt(e.x, e.y) === 'flooded' && !legendOn(e, 'swifttread')) addEffect(e, { id: 'slow', type: 'slow', name: 'Im Wasser', turns: 2 });
  }
  const room = roomAt(p.x, p.y);
  // Testkammer (Dev-Modus): Name eines gewöhnlichen Raums beim ersten Betreten
  if (room && room.name && !room.kind && !room.devSeen && r.floor && r.floor.devChamber) { room.devSeen = true; log(`🛠 ${room.name}`, 'info'); }
  if (!room || !room.kind || room.seen || !ROOM_TYPES[room.kind]) return;
  room.seen = true;
  const R = ROOM_TYPES[room.kind];
  log(T`Ihr betretet: ${R.name}.`, room.kind === 'vault' ? 'epic' : 'info');
  UI.banner(R.name, room.kind === 'vault' ? T('Gold und Truhen, so weit das Auge reicht!') : T('Besonderer Raum'));
  if (room.kind === 'vault') Sound.play('quest');
  Tutorial.learn('rooms');
  Codex.meet('room:' + room.kind); Codex.save();
  // Für die Erfolge: betretene Raumarten (über alle Abenteuer)
  const seen = (Meta.data.lifetime.rooms ||= {});
  if (!seen[room.kind]) { seen[room.kind] = 1; Meta.save(); }
}

// ---------------------------------------------------------------- Glühkappen
// Wie die Pillen in Binding of Isaac: je Abenteuer gibt es drei Sorten (Farben aus SHROOM_COLORS, per Seed gezogen),
// jede mit einer verdeckten, dauerhaften Wirkung aus dem Pool SHROOM_FX. Erst das Essen deckt sie auf; jeder weitere Pilz
// derselben Sorte gibt die Wirkung erneut (stapelt sich). Mindestens eine gute und eine schlechte Sorte sind dabei.
const SHROOM_COLORS = {
  red: ['Rote Glühkappe', '#ff6060'], blue: ['Blaue Glühkappe', '#60a8ff'], violet: ['Violette Glühkappe', '#c77dff'], green: ['Grüne Glühkappe', '#60e070'],
  yellow: ['Gelbe Glühkappe', '#ffe050'], orange: ['Orange Glühkappe', '#ff9a40'], white: ['Weiße Glühkappe', '#f0f0f0'], teal: ['Türkise Glühkappe', '#40e0d0'],
};
// good: Stärkung · desc: Wirkung eines Pilzes · fmt(n): Gesamtwirkung bei n gegessenen · apply(p): Wirkung eines Pilzes (dauerhaft)
const shroomAttr = (k, v) => p => { p.attrs[k] = Math.max(0, p.attrs[k] + v); refreshAttrs(p); };
const SHROOM_FX = {
  // Attribute: alle fünf, je einmal gut und einmal schlecht
  str_up:  { good: true, name: 'Stärkepilz', desc: '+2 Stärke.', fmt: n => T`+${2 * n} Stärke`, apply: shroomAttr('str', 2) },
  agi_up:  { good: true, name: 'Beweglichkeitspilz', desc: '+2 Beweglichkeit.', fmt: n => T`+${2 * n} Beweglichkeit`, apply: shroomAttr('agi', 2) },
  int_up:  { good: true, name: 'Geistespilz', desc: '+2 Intelligenz.', fmt: n => T`+${2 * n} Intelligenz`, apply: shroomAttr('int', 2) },
  sta_up:  { good: true, name: 'Zähpilz', desc: '+2 Ausdauer.', fmt: n => T`+${2 * n} Ausdauer`, apply: shroomAttr('sta', 2) },
  spi_up:  { good: true, name: 'Seelenpilz', desc: '+2 Willenskraft.', fmt: n => T`+${2 * n} Willenskraft`, apply: shroomAttr('spi', 2) },
  str_down: { good: false, name: 'Schwächepilz', desc: '−2 Stärke.', fmt: n => T`−${2 * n} Stärke`, apply: shroomAttr('str', -2) },
  agi_down: { good: false, name: 'Zitterpilz', desc: '−2 Beweglichkeit.', fmt: n => T`−${2 * n} Beweglichkeit`, apply: shroomAttr('agi', -2) },
  int_down: { good: false, name: 'Wirrpilz', desc: '−2 Intelligenz.', fmt: n => T`−${2 * n} Intelligenz`, apply: shroomAttr('int', -2) },
  sta_down: { good: false, name: 'Siechpilz', desc: '−2 Ausdauer.', fmt: n => T`−${2 * n} Ausdauer`, apply: shroomAttr('sta', -2) },
  spi_down: { good: false, name: 'Trübpilz', desc: '−2 Willenskraft.', fmt: n => T`−${2 * n} Willenskraft`, apply: shroomAttr('spi', -2) },
  // Weitere Stärkungen
  vital:   { good: true, name: 'Lebenspilz', desc: '+10 max. Gesundheit.', fmt: n => T`+${10 * n} max. Gesundheit`, apply(p) { p.maxHp += 10; p.hp += 10; } },
  might:   { good: true, name: 'Kraftpilz', desc: '+4% Schaden.', fmt: n => T`+${4 * n}% Schaden`, apply(p) { p.shroomDmg = (p.shroomDmg || 0) + 0.04; } },
  keen:    { good: true, name: 'Scharfpilz', desc: '+2% kritische Trefferchance.', fmt: n => T`+${2 * n}% kritische Trefferchance`, apply(p) { p.crit += 0.02; } },
  nimble:  { good: true, name: 'Flinkpilz', desc: '+2% Ausweichen.', fmt: n => T`+${2 * n}% Ausweichen`, apply(p) { p.dodge += 0.02; } },
  sight:   { good: true, name: 'Augenpilz', desc: '+1 Sichtweite.', fmt: n => T`+${n} Sichtweite`, apply(p) { p.fovBonus += 1; computeFov(); } },
  wisdom:  { good: true, name: 'Weisheitspilz', desc: '+8% Erfahrung.', fmt: n => T`+${8 * n}% Erfahrung`, apply(p) { p.xpMult += 0.08; } },
  gold:    { good: true, name: 'Goldpilz', desc: '+10% gefundenes Gold.', fmt: n => T`+${10 * n}% Gold`, apply(p) { p.goldMult += 0.1; } },
  // Weitere Schwächungen
  frail:   { good: false, name: 'Bleichpilz', desc: '−8 max. Gesundheit.', fmt: n => T`−${8 * n} max. Gesundheit`, apply(p) { const d = Math.min(8, p.maxHp - 10); p.maxHp -= d; p.hp = Math.max(1, Math.min(p.hp - d, p.maxHp)); } },
  weak:    { good: false, name: 'Mattpilz', desc: '−3% Schaden.', fmt: n => T`−${3 * n}% Schaden`, apply(p) { p.shroomDmg = (p.shroomDmg || 0) - 0.03; } },
  soft:    { good: false, name: 'Weichpilz', desc: '+4% erlittener Schaden.', fmt: n => T`+${4 * n}% erlittener Schaden`, apply(p) { p.shroomTaken = (p.shroomTaken || 0) + 0.04; } },
  fog:     { good: false, name: 'Nebelpilz', desc: '−1 Sichtweite.', fmt: n => T`−${n} Sichtweite`, apply(p) { p.fovBonus -= 1; computeFov(); } },
  clumsy:  { good: false, name: 'Tölpelpilz', desc: '−2% Ausweichen.', fmt: n => T`−${2 * n}% Ausweichen`, apply(p) { p.dodge -= 0.02; } },
};

// Sorten dieses Abenteuers: 3 Farben, jede mit einer Wirkung – mindestens eine gute und eine schlechte (r.stats: wird gespeichert)
function shroomState() {
  const r = RUN;
  const s = r.stats.shroomFx;
  // Ältere Spielstände (feste drei Farben, kurzlebige Wirkungen): neu auswürfeln
  if (!s || !s.colors || Object.values(s.map).some(id => !SHROOM_FX[id])) {
    const g = makeRng(hashSeed(r.seedStr + ':shrooms2'));
    const draw = arr => arr.splice(g.int(0, arr.length - 1), 1)[0];
    const palette = Object.keys(SHROOM_COLORS), colors = [draw(palette), draw(palette), draw(palette)];
    const good = Object.keys(SHROOM_FX).filter(k => SHROOM_FX[k].good), bad = Object.keys(SHROOM_FX).filter(k => !SHROOM_FX[k].good);
    const fx = [draw(good), draw(bad)]; fx.push(draw([...good, ...bad]));
    const map = {};
    for (const c of colors) map[c] = draw(fx);
    r.stats.shroomFx = { colors, map, known: {} };
    // Pilze, die schon auf der Ebene liegen, bekommen eine der neuen Farben
    for (const it of r.items) if (it.type === 'shroom' && !map[it.color]) it.color = colors[g.int(0, 2)];
  }
  return r.stats.shroomFx;
}
const shroomKnown = color => (shroomState().known[color] ? SHROOM_FX[shroomState().map[color]] : null);
const shroomName = color => T((SHROOM_COLORS[color] || SHROOM_COLORS.red)[0]);
const shroomColor = color => (SHROOM_COLORS[color] || SHROOM_COLORS.red)[1];

// Essen: Wirkung dauerhaft anwenden (stapelt sich), die Sorte ist danach bekannt
function eatShroom(it) {
  const r = RUN, p = r.player, s = shroomState(), id = s.map[it.color], F = SHROOM_FX[id], first = !s.known[it.color];
  r.items.splice(r.items.indexOf(it), 1);
  s.known[it.color] = true;
  F.apply(p);
  const n = ((p.shroomStacks ||= {})[id] = (p.shroomStacks[id] || 0) + 1);
  log(T`Ihr esst den Pilz: ${T(F.name)} – ${T(F.desc)}` + (n > 1 ? T` (zusammen ${F.fmt(n)})` : ''), 'epic');
  floater(p, T(F.name), F.good ? '#70d090' : '#ff6060', true);
  if (first) UI.toast(shroomName(it.color), `<span style="color:${F.good ? '#70d090' : '#ff6060'}">${esc(T(F.name))}</span>`, T(F.desc), shroomColor(it.color));
  Codex.find('shrooms', id);
  Sound.play(F.good ? 'loot' : 'hurt');
  r.stats.shrooms = (r.stats.shrooms || 0) + 1;
}
