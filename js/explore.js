'use strict';
// Automatisches Erkunden [X], Laufen und Kämpfen per Maus, Weg zur Treppe.
// Läuft Schritt für Schritt (sichtbar animiert) und bricht ab, sobald etwas Wichtiges passiert.

const Auto = {
  timer: null,
  mode: null,      // 'explore' | 'travel'
  goal: null,      // beim Laufen: { isGoal(x, y), onArrive }
  hp: 0,
  seen: null,      // beim Start sichtbare Gegner – neue Gegner beenden das Laufen

  get active() { return !!this.timer; },

  explore() {
    if (!this.canStart()) return;
    this.start('explore', null);
  },

  // Führt der einzige bekannte Weg durch Lava, fragt der erste Klick nach – ein zweiter Klick auf dasselbe Feld läuft hindurch
  lavaAsk: null,
  travel(x, y, onArrive = null) {
    if (!RUN || RUN.over) return;
    if (!knownWalkable(x, y)) return UI.error(T('Dorthin kennt Ihr keinen Weg.'));
    const isGoal = (gx, gy) => gx === x && gy === y, key = `${RUN.depth}:${x},${y}`;
    if (!bfsStep(isGoal) && bfsStep(isGoal, RUN.player, 0, true)) {
      if (this.lavaAsk !== key) { this.lavaAsk = key; return UI.error(T('Der Weg führt durch Lava – erneut klicken zum Durchqueren.')); }
      this.lavaAsk = null;
      return this.walk(isGoal, onArrive, true);
    }
    this.lavaAsk = null;
    this.walk(isGoal, onArrive);
  },

  // Bis direkt neben eine Kreatur laufen; onArrive läuft, sobald man daneben steht
  approach(e, onArrive) {
    if (cheb(e, RUN.player) <= 1) return onArrive();
    this.walk((gx, gy) => Math.max(Math.abs(gx - e.x), Math.abs(gy - e.y)) === 1, onArrive);
  },

  // Bedrohen Euch Gegner, gibt es nur einen einzelnen Schritt pro Klick – sonst läuft man automatisch
  // lavaOk: Weg darf durch Lava führen (nach der Rückfrage beim Klick)
  walk(isGoal, onArrive, lavaOk = false) {
    if (threatened()) {
      const step = this.nextStep(isGoal, 0, lavaOk);
      if (!step) return UI.error(T('Dorthin kennt Ihr keinen Weg.'));
      return playerMove(step.dx, step.dy);
    }
    this.start('travel', { isGoal, onArrive, lavaOk });
  },

  travelToStairs() {
    const s = RUN.map.stairs;
    if (!RUN.explored[idx(s.x, s.y)]) return UI.error(T('Ihr habt die Treppe noch nicht gefunden.'));
    this.travel(s.x, s.y);
  },

  // Nächster Schritt; die gerade Linie läuft vom Punkt, an dem man zu diesem Ziel aufgebrochen ist
  // (auch über mehrere Klicks hinweg) – so bleibt der Weg gerade, statt bei jedem Schritt neu abzuknicken.
  origin: null,
  nextStep(isGoal, relax = 0, lavaOk = false) {
    const p = RUN.player;
    let step = bfsStep(isGoal, this.origin || p, relax, lavaOk);
    if (step && (!this.origin || this.origin.goal !== step.goal || this.origin.depth !== RUN.depth)) {
      this.origin = { x: p.x, y: p.y, goal: step.goal, depth: RUN.depth };
      step = bfsStep(isGoal, this.origin, relax, lavaOk);
    }
    return step;
  },

  canStart() {
    if (!RUN || RUN.over) return false;
    if (threatened()) { UI.error(T('Nicht, solange Gegner Euch bedrohen.')); return false; }
    return true;
  },

  start(mode, goal) {
    this.stop();
    Object.assign(this, { mode, goal, hp: RUN.player.hp, seen: new Set(visibleEnemies().map(e => e.id)), trail: [], sights: new Set(sightKeys()) });
    this.timer = setInterval(() => this.tick(), AUTO_SPEEDS[Settings.autoSpeed] || 45);
    this.tick();
  },

  // warn: Gefahr (Angriff, Gegner, versperrter Weg) mit Fehlerton – sonst ein normaler Hinweis (Haltepunkt, alles erkundet)
  stop(msg, warn = false) {
    clearInterval(this.timer);
    this.timer = null;
    if (msg) { if (warn) UI.error(msg); else UI.info(msg); }
  },

  tick() {
    const r = RUN;
    if (!r || r.over || G.overlay || G.screen !== 'game') return this.stop();
    const p = r.player;
    // Verlust über das hinaus, was eigene Schäden über Zeit anrichten können: ein Angriff (oder eine Falle)
    const dotSum = p.effects.reduce((n, f) => n + (f.type === 'dot' ? f.dmg || 0 : 0), 0);
    if (this.hp - p.hp > dotSum) return this.stop(T('Ihr werdet angegriffen!'), true);
    this.hp = p.hp;
    if (visibleEnemies().some(e => isThreat(e) || !this.seen.has(e.id))) return this.stop(T('Gegner in Sicht.'), true);
    // Haltepunkte beim Erkunden (Einstellungen): neue Truhe, Person oder neues Ereignis in Sicht
    if (this.mode === 'explore') {
      const fresh = sightKeys().find(k => !this.sights.has(k));
      if (fresh) return this.stop(sightMsg(fresh));
    }
    const goal = this.mode === 'travel' ? this.goal.isGoal : exploreGoal;
    let step = this.nextStep(goal, 0, this.mode === 'travel' && this.goal.lavaOk);
    // Erkunden: Liegt der einzige Weg ins Unbekannte über einen Ort, Glühkappe, eine Erzader oder einen Riss, dann eben
    // darüber (dort hält man ohnehin an). Steht eine Figur im Weg, läuft man trotzdem bis davor – die Überraschung bleibt.
    if (!step && this.mode === 'explore') {
      step = this.nextStep(goal, 1) || this.nextStep(goal, 2);
      if (!step && bfsStep(goal, p, 3)) return this.stop(T('Lava versperrt den Weg ins Unerkundete.'));
    }
    const blocker = step && entityAt(p.x + step.dx, p.y + step.dy);
    if (blocker && blocker.faction !== 'hero') return this.stop(T`${blocker.name} versperrt den Weg.`, true);
    if (!step) {
      const s = r.map.stairs;
      return this.stop(this.mode === 'travel' ? (this.trail.length ? null : T('Dorthin kennt Ihr keinen Weg.'))
        : r.explored[idx(s.x, s.y)] ? T`Alles erkundet. [${keyOf('stairs')}] läuft zur Treppe.` : T('Nichts mehr zu erkunden.'));
    }
    const before = { x: p.x, y: p.y, turn: r.turn };
    playerMove(step.dx, step.dy);
    if (r.turn === before.turn) return this.stop();
    // Sicherheitsnetz: Pendeln zwischen denselben Feldern oder Endloslaufen beenden
    const key = idx(p.x, p.y);
    this.trail.push(key);
    if (this.trail.length > 400 || this.trail.slice(-8, -1).filter(k => k === key).length >= 3) return this.stop();
    if (this.mode === 'travel' && this.goal.isGoal(p.x, p.y)) {
      const arrive = this.goal.onArrive;
      this.stop();
      if (arrive && !r.over) arrive();
    }
  },
};

// Bedrohung: aufmerksamer Gegner, der nicht flieht und nicht nur über Lava herankäme
const nextTo = e => (x, y) => Math.max(Math.abs(x - e.x), Math.abs(y - e.y)) <= 1;
const isThreat = e => e.aware && !(e.fleeing !== undefined && !e.fleeDone) && !(!bfsStep(nextTo(e), RUN.player, 2) && bfsStep(nextTo(e), RUN.player, 3));
const threatened = () => visibleEnemies().some(isThreat);

// Sichtbare Dinge, bei denen das Erkunden anhalten soll (je nach Einstellung): l = Beute, n = Person, e = Ereignis
// Beute: Truhen, Ausrüstung, liegengebliebene Tränke und Vorräte, Schlüssel und Laterne (Gold sammelt das Erkunden ohnehin ein)
// Personen: alle Begegnungen (Händler, Handwerker, Taverne, Fischer, Gefangene …)
const STOP_LOOT = ['chest', 'gear', 'cons', 'key', 'quest', ...POTION_TYPES];
function sightKeys() {
  const r = RUN, keys = [];
  for (const it of r.items) {
    if (!isVisible(it.x, it.y)) continue;
    if (Settings.stopLoot && STOP_LOOT.includes(it.type)) keys.push(`l${it.x},${it.y}`);
    if (Settings.stopEvent && it.type === 'event' && !it.used) keys.push(`e${it.x},${it.y}`);
  }
  if (Settings.stopNpc) for (const e of r.entities) if (e.kind === 'npc' && isVisible(e.x, e.y)) keys.push(`n${e.id}`);
  // Besondere Räume (rooms.js) und Glühkappen zählen zu „Orte & Begegnungen“
  if (Settings.stopEvent) {
    (r.map.rooms || []).forEach((o, i) => { if (o.kind && !o.seen && isVisible(roomCenter(o).x, roomCenter(o).y)) keys.push(`r${i}`); });
    for (const it of r.items) if (AVOID_ITEMS.includes(it.type) && isVisible(it.x, it.y)) keys.push(`${it.type[0]}${it.type[1]}${it.x},${it.y}`);
  }
  return keys;
}
// Meldung beim Anhalten: bei Personen mit Namen
function sightMsg(k) {
  if (k[0] === 'n') { const e = RUN.entities.find(x => x.id === Number(k.slice(1))); return e ? T`${npcLabel(e)} in Sicht.` : T('Jemand in Sicht.'); }
  if (k[0] === 'e') { const [x, y] = k.slice(1).split(',').map(Number), it = RUN.items.find(i => i.type === 'event' && i.x === x && i.y === y);
    return it && EVENTS[it.ev] ? T`${EVENTS[it.ev].name} in Sicht.` : T('Besonderer Ort in Sicht.'); }
  // Zonen-Objekte und Pilze (Schlüssel: zwei Buchstaben der Art + Feld) – vor den Räumen prüfen („ri…“ beginnt auch mit r)
  if (k.startsWith('sh')) return T('Glühkappe in Sicht.');
  if (k.startsWith('or')) return T('Erzader in Sicht.');
  if (k[0] === 'r') { const o = RUN.map.rooms[Number(k.slice(1))]; return o && ROOM_TYPES[o.kind] ? T`Besonderer Raum in Sicht: ${ROOM_TYPES[o.kind].name}.` : T('Besonderer Ort in Sicht.'); }
  return T('Beute in Sicht.');
}

// ---------------------------------------------------------------- Maussteuerung im Run
// Links: Gegner anvisieren – Klick auf das anvisierte Ziel greift an (oder geht einen Schritt darauf zu);
//        eigene Figur = warten bzw. Treppe hinab; NPCs = hingehen und ansprechen; Felder = dorthin laufen.
// Rechts: Gegner nur anvisieren.

function clickMap(x, y, right = false) {
  const r = RUN;
  if (!r || r.over || !inBounds(x, y)) return;
  if (Auto.active) return Auto.stop();
  const p = r.player, e = entityAt(x, y);
  const bump = t => () => playerMove(Math.sign(t.x - p.x), Math.sign(t.y - p.y));
  if (e && e.faction === 'enemy' && canSee(e)) {
    if (right || r.target !== e) { r.target = e; return UI.refresh(); }
    return Auto.approach(e, bump(e));
  }
  if (right) return;
  if (x === p.x && y === p.y) return tileAt(x, y) === TILE.STAIRS ? tryDescend() : playerWait();
  if (e && e.kind === 'npc' && isVisible(x, y)) return Auto.approach(e, bump(e));
  if (cheb({ x, y }, p) === 1 && !isWall(x, y)) return playerMove(x - p.x, y - p.y);
  Auto.travel(x, y);
}

// Was ein Klick auf dieses Feld bewirkt (für Tooltip und Mauszeiger); null = nichts.
// goal: Zielprüfung des Weges (für die Wegvorschau auf der Karte)
function clickIntent(x, y) {
  const r = RUN;
  if (!r || !inBounds(x, y)) return null;
  const p = r.player, e = entityAt(x, y);
  const nextTo = t => (gx, gy) => Math.max(Math.abs(gx - t.x), Math.abs(gy - t.y)) === 1;
  if (e && e.faction === 'enemy' && canSee(e)) {
    if (r.target !== e) return { cursor: 'pointer', text: T('Klick: anvisieren') };
    const near = cheb(e, p) <= 1;
    return { cursor: 'crosshair', text: near ? T('Klick: angreifen') : T('Klick: auf das Ziel zugehen'), goal: near ? null : nextTo(e) };
  }
  if (x === p.x && y === p.y) return { cursor: 'pointer', text: tileAt(x, y) === TILE.STAIRS ? T('Klick: Treppe hinabsteigen') : T('Klick: eine Runde warten') };
  if (e && e.kind === 'npc' && isVisible(x, y)) return { cursor: 'pointer', text: T('Klick: hingehen und ansprechen'), goal: cheb(e, p) <= 1 ? null : nextTo(e) };
  if (knownWalkable(x, y)) return { cursor: 'pointer', text: threatened() ? T('Klick: einen Schritt dorthin') : T('Klick: dorthin laufen'), goal: (gx, gy) => gx === x && gy === y };
  return null;
}

// Weg, den ein Klick nehmen würde (für die Vorschau) – Schritt für Schritt wie beim echten Laufen, ohne etwas zu verändern
// Ohne Weg außen herum: der Weg durch Lava (cells.lava – die Vorschau färbt ihn rot)
function previewPath(isGoal, maxLen = 100) {
  const p = RUN.player, sx = p.x, sy = p.y, cells = [];
  const origin = { x: sx, y: sy }, lavaOk = !bfsStep(isGoal, origin) && !!bfsStep(isGoal, origin, 0, true);
  cells.lava = lavaOk;
  try {
    for (let i = 0; i < maxLen; i++) {
      const s = bfsStep(isGoal, origin, 0, lavaOk);
      if (!s) break;
      p.x += s.dx; p.y += s.dy;
      cells.push({ x: p.x, y: p.y });
      if (isGoal(p.x, p.y)) break;
    }
  } finally { p.x = sx; p.y = sy; }
  return cells;
}

// explored: 1 = gesehen, 2 = nur bekannt (Schriftrolle der Erkenntnis) – beides ist begehbar
const knownWalkable = (x, y) => inBounds(x, y) && RUN.explored[idx(x, y)] >= 1 && !isWall(x, y);
// Felder, die das automatische Laufen umgeht (außer als Ziel): unbenutzte Orte, Glühkappen und Erzadern
const AVOID_ITEMS = ['shroom', 'ore'];
const unusedEventAt = (x, y) => RUN.items.some(it => it.x === x && it.y === y && ((it.type === 'event' && !it.used) || AVOID_ITEMS.includes(it.type)));

// Lohnendes Ziel beim Erkunden: ein Feld am Rand des Unbekannten oder sichtbare Beute
function exploreGoal(x, y) {
  const r = RUN;
  // Rand des Unbekannten: unerkundete Nachbarn – oder nur per Schriftrolle bekannte, noch nie gesehene Bodenfelder
  if (r.explored[idx(x, y)] === 1 && DIRS8.some(([dx, dy]) => { const nx = x + dx, ny = y + dy; if (!inBounds(nx, ny)) return false;
    const v = r.explored[idx(nx, ny)]; return !v || (v === 2 && !isWall(nx, ny)); })) return true;
  if (r.explored[idx(x, y)] !== 1 && DIRS8.some(([dx, dy]) => inBounds(x + dx, y + dy) && !r.explored[idx(x + dx, y + dy)])) return true;
  // Beute auf erkundeten Feldern (nicht nur sichtbaren) – sonst pendelt man an Sichtkanten hin und her
  return r.explored[idx(x, y)] && r.items.some(it => it.x === x && it.y === y
    && (openableChest(it) || it.type === 'gold' || it.type === 'key' || it.type === 'quest' || (it.type === 'gear' && !bagFull(r.player)) || floorStackFits(it)));
}

// Breitensuche über bekannte, begehbare Felder; liefert den ersten Schritt zum nächsten Zielfeld ({ dx, dy, goal }).
// Gegner, NPCs und unbenutzte Ereignisse werden umgangen (Begleiter nicht – mit ihnen wird getauscht).
// Unter allen gleich kurzen Wegen wird der gewählt, der der geraden Linie von origin zum Ziel am nächsten bleibt –
// sonst läuft man (diagonal kostet so viel wie gerade) in willkürlichen Kurven.
// relax: 0 = normal · 1 = auch über unbenutzte Orte, Pilze und Erzadern · 2 = zusätzlich durch Figuren
// · 3 = zusätzlich durch Lava (nur zur Prüfung, ob es überhaupt einen Weg gäbe) · lavaOk: durch Lava, sonst wie relax
// Figuren zählen nur als Hindernis, wenn man sie gerade wahrnimmt – sonst verriete der Weg ungesehene Gegner.
// Puffer der Breitensuche (wiederverwendet statt je Suche neu angelegt)
const BFS_N = MAP_W * MAP_H, bfsDist = new Int16Array(BFS_N), bfsQueue = new Int32Array(BFS_N), bfsPass = new Int8Array(BFS_N);
function bfsStep(isGoal, origin = RUN.player, relax = 0, lavaOk = false) {
  const p = RUN.player, start = idx(p.x, p.y), N = BFS_N;
  // Einmal je Suche: Figur je Feld (wie entityAt: die erste lebende in der Liste) und Felder mit unbenutzten Orten –
  // statt für jedes Feld alle Figuren und Gegenstände zu durchsuchen
  const occ = new Map();
  for (const e of RUN.entities) if (e.hp > 0) { const i = idx(e.x, e.y); if (!occ.has(i)) occ.set(i, e); }
  const evt = new Set();
  for (const it of RUN.items) if ((it.type === 'event' && !it.used) || AVOID_ITEMS.includes(it.type)) evt.add(idx(it.x, it.y));
  const passableRaw = (x, y) => {
    if (!knownWalkable(x, y)) return false;
    if (relax < 3 && !lavaOk && isLava(x, y) && !isGoal(x, y)) return false;   // Lava nie von selbst betreten
    const e = occ.get(idx(x, y)) || null;
    if (relax < 2 && e && e.faction !== 'hero' && e !== p && (e.faction === 'enemy' ? canSee(e) : isVisible(x, y))) return false;
    return relax >= 1 || !evt.has(idx(x, y)) || isGoal(x, y);
  };
  // Begehbarkeit je Feld nur einmal berechnen (0 = noch offen, 1 = ja, 2 = nein) – ändert sich während der Suche nicht
  bfsPass.fill(0);
  const passable = (x, y) => { const i = idx(x, y); if (!bfsPass[i]) bfsPass[i] = passableRaw(x, y) ? 1 : 2; return bfsPass[i] === 1; };
  const bfs = (from, stopAt) => {
    const dist = bfsDist;
    dist.fill(-1);
    dist[from] = 0;
    let qn = 0;
    bfsQueue[qn++] = from;
    for (let h = 0; h < qn; h++) {
      const c = bfsQueue[h], cx = c % MAP_W, cy = (c / MAP_W) | 0;
      if (stopAt && c !== from && stopAt(cx, cy)) return { dist, hit: c };
      for (const [dx, dy] of DIRS8) {
        const nx = cx + dx, ny = cy + dy, ni = idx(nx, ny);
        if (!inBounds(nx, ny) || dist[ni] !== -1 || !passable(nx, ny)) continue;
        dist[ni] = dist[c] + 1;
        bfsQueue[qn++] = ni;
      }
    }
    return { dist, hit: -1 };
  };
  // 1. nächstes Zielfeld finden
  const { hit } = bfs(start, isGoal);
  if (hit < 0) return null;
  const gx = hit % MAP_W, gy = (hit / MAP_W) | 0;
  // 2. Entfernungen vom Ziel aus; erlaubt ist jeder Nachbar, der dem Ziel einen Schritt näher ist
  const { dist } = bfs(hit, null);
  const lx = gx - origin.x, ly = gy - origin.y, len = Math.hypot(lx, ly) || 1;
  const offLine = (x, y) => Math.abs((x - origin.x) * ly - (y - origin.y) * lx) / len;
  let best = null;
  for (const [dx, dy] of DIRS8) {
    const nx = p.x + dx, ny = p.y + dy;
    if (!inBounds(nx, ny) || dist[idx(nx, ny)] !== dist[start] - 1) continue;
    const score = offLine(nx, ny) + (dx && dy ? 0.01 : 0);   // bei Gleichstand lieber gerade als diagonal
    if (!best || score < best.score) best = { dx, dy, score };
  }
  return best && { dx: best.dx, dy: best.dy, goal: hit };
}
