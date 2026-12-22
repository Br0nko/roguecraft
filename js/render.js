'use strict';
// Darstellung: ASCII-Karte im Canvas + Unit-Frames, Aktionsleiste, Minikarte und Kampflog im DOM.

const MINI = 3;
// Zellgröße und Schrift hängen von der Einstellung „Kartenschrift“ ab (setMapFont)
let CELL_W = 13, CELL_H = 20;
// Erkundetes außer Sicht: gedämpft, aber gut erkennbar (vorher 0.24 – auf dunklen Bildschirmen kaum zu sehen)
const MEMORY_ALPHA = 0.38;
let MAP_FONT = '17px Consolas, "Courier New", monospace';
let BOSS_FONT = 'bold 19px Consolas, "Courier New", monospace';
// preview: Reichweite einer Fähigkeit · path: Wegvorschau beim Überfahren der Karte ({ cells, step })
// fit: Skalierung, mit der die Karte in den freien Platz passt (fitMap) – gezeichnet wird scharf in dieser Größe
const R = { preview: null, path: null, fit: 1 };

function sizeCanvas() {
  R.dpr = window.devicePixelRatio || 1;
  R.w = MAP_W * CELL_W; R.h = MAP_H * CELL_H;
  const k = R.fit * R.dpr * (Settings.uiScale || 1);
  for (const c of [R.cvs, R.off]) { c.width = Math.round(R.w * k); c.height = Math.round(R.h * k); }
  R.cvs.style.width = Math.round(R.w * R.fit) + 'px';
  R.cvs.style.height = Math.round(R.h * R.fit) + 'px';
  R.ctx.setTransform(k, 0, 0, k, 0, 0);
  R.octx.setTransform(k, 0, 0, k, 0, 0);
  if (RUN) RUN.dirty = true;
}

// Karte einpassen (Seitenverhältnis bleibt). Standard (Settings.mapZoom 0): am PC die ganze Karte; auf Handy-Größe (PHONE_MQ)
// bleibt sie lesbar groß (mindestens CAM_COLS × CAM_ROWS Felder sichtbar – mehr als der Sichtradius).
// Kartenzoom (mapZoom, + / − auf der Karte, Tasten, Mausrad, rechter Stick): Settings.mapZoom = Vergrößerung gegenüber der
// ganzen Karte (1 = ganze Karte), je Stufe ×ZOOM_STEP – höchstens so weit, dass ZOOM_MIN_COLS × ZOOM_MIN_ROWS Felder sichtbar
// bleiben (und ZOOM_MAX_FIT, sonst wird die Zeichenfläche zu groß). Ist die Karte größer als ihr Rahmen, folgt eine Kamera dem
// Helden (followCam).
const PHONE_MQ = window.matchMedia ? matchMedia('(max-width: 700px), (max-height: 500px)') : { matches: false };
const CAM_FIT = 0.85, CAM_COLS = 25, CAM_ROWS = 17;
const ZOOM_STEP = 1.25, ZOOM_MIN_COLS = 21, ZOOM_MIN_ROWS = 13, ZOOM_MAX_FIT = 2.4;
function fitMap() {
  const wrap = R.cvs && R.cvs.parentElement;
  if (!wrap || !wrap.clientWidth || !wrap.clientHeight) return;
  const w = wrap.clientWidth - 8, h = wrap.clientHeight - 8;
  const whole = Math.max(0.3, Math.min(w / (MAP_W * CELL_W), h / (MAP_H * CELL_H)));
  const max = Math.max(whole, Math.min(ZOOM_MAX_FIT, w / (ZOOM_MIN_COLS * CELL_W), h / (ZOOM_MIN_ROWS * CELL_H)));
  const auto = PHONE_MQ.matches ? Math.min(CAM_FIT, w / (CAM_COLS * CELL_W), h / (CAM_ROWS * CELL_H)) : whole;
  const fit = clamp(Settings.mapZoom ? whole * Settings.mapZoom : auto, whole, max);
  R.zoom = { whole, max, fit };
  R.cam = fit > whole + 0.005;
  wrap.classList.toggle('cam', R.cam);
  R.camKey = null;
  if (!R.cam) R.cvs.style.transform = '';
  if (Math.abs(fit - R.fit) >= 0.005) { R.fit = fit; sizeCanvas(); }
  followCam();
  zoomButtons();
}

// Eine Zoomstufe hinein (dir > 0) oder heraus; gemerkt in den Einstellungen
function mapZoom(dir) {
  const z = R.zoom;
  if (!z) return;
  const fit = clamp(dir > 0 ? z.fit * ZOOM_STEP : z.fit / ZOOM_STEP, z.whole, z.max);
  if (Math.abs(fit - z.fit) < 0.005) return UI.info(dir > 0 ? T('Näher geht es nicht.') : T('Die ganze Karte ist zu sehen.'));
  Settings.mapZoom = fit / z.whole;
  Settings.save();
  fitMap();
}

// Knöpfe + / − auf der Karte (an den Grenzen ausgegraut). Neu gezeichnet mit der Aktionsleiste – so folgen Tooltips
// Sprache, Tastenbelegung und Gamepad-Modus.
function zoomButtons() {
  const box = $('map-zoom'), z = R.zoom;
  if (!box || !z) return;
  const tip = (t, a) => esc(`<div class="tt-title">${t}</div><div class="tt-line muted">${[keyOf(a), Pad.on ? '' : T('Mausrad')].filter(Boolean).join(' · ')}</div>`);
  const btn = (d, ch, t, a, off) => `<button data-zoom="${d}" class="${off ? 'off' : ''}" aria-label="${t}" data-tip="${tip(t, a)}">${ch}</button>`;
  const html = btn(1, '+', T('Karte vergrößern'), 'zoomIn', z.fit >= z.max - 0.005) + btn(-1, '−', T('Karte verkleinern'), 'zoomOut', z.fit <= z.whole + 0.005);
  if (box.zoomHtml !== html) { box.zoomHtml = html; box.innerHTML = html; }
}
function initZoomButtons() {
  const box = document.createElement('div');
  box.id = 'map-zoom'; box.className = 'map-zoom';
  box.addEventListener('click', e => { const b = e.target.closest('[data-zoom]'); if (b) { e.stopPropagation(); mapZoom(Number(b.dataset.zoom)); } });
  R.cvs.parentElement.appendChild(box);
  // Mausrad über der Karte: eine Stufe je Raste (kurz gesperrt, sonst springt ein Touchpad durch alle Stufen)
  let wheelAt = 0;
  R.cvs.parentElement.addEventListener('wheel', e => {
    if (e.ctrlKey || !RUN || G.overlay) return;   // Strg+Rad bleibt der Browser-Zoom
    e.preventDefault();
    const now = performance.now();
    if (now - wheelAt < 140 || !e.deltaY) return;
    wheelAt = now;
    mapZoom(e.deltaY < 0 ? 1 : -1);
  }, { passive: false });
}

// Kamera (Karte größer als ihr Rahmen): Karte so verschieben, dass der Held möglichst in der Mitte steht – an den Rändern bleibt sie bündig
function followCam() {
  if (!R.cam || !RUN) return;
  const p = RUN.player, wrap = R.cvs.parentElement, key = `${p.x},${p.y},${R.fit},${wrap.clientWidth},${wrap.clientHeight}`;
  if (key === R.camKey) return;
  R.camKey = key;
  const cw = MAP_W * CELL_W * R.fit, ch = MAP_H * CELL_H * R.fit, W = wrap.clientWidth - 8, H = wrap.clientHeight - 8;
  const axis = (pos, cell, size, view) => size <= view ? (view - size) / 2 : clamp(view / 2 - (pos + 0.5) * cell, view - size, 0);
  const tx = axis(p.x, CELL_W * R.fit, cw, W), ty = axis(p.y, CELL_H * R.fit, ch, H);
  R.cvs.style.transform = `translate(${Math.round(tx)}px, ${Math.round(ty)}px)`;
}

function setMapFont(mode) {
  const big = mode === 'large';
  CELL_W = big ? 16 : 13; CELL_H = big ? 24 : 20;
  MAP_FONT = `${big ? 21 : 17}px Consolas, "Courier New", monospace`;
  BOSS_FONT = `bold ${big ? 23 : 19}px Consolas, "Courier New", monospace`;
  R.fit = 0;   // neu einpassen
  fitMap();
  if (!R.fit) { R.fit = 1; sizeCanvas(); }
}

function initRenderer() {
  R.cvs = $('map');
  R.off = document.createElement('canvas');
  R.ctx = R.cvs.getContext('2d');
  R.octx = R.off.getContext('2d');
  sizeCanvas();
  new ResizeObserver(() => fitMap()).observe(R.cvs.parentElement);
  initZoomButtons();
  R.mini = $('minimap');
  R.mini.width = MAP_W * MINI; R.mini.height = MAP_H * MINI;
  R.mctx = R.mini.getContext('2d');
  requestAnimationFrame(frame);
}

function glyph(c, x, y, ch, color) {
  c.fillStyle = color;
  c.fillText(ch, x * CELL_W + CELL_W / 2, y * CELL_H + CELL_H / 2 + 1);
}

function itemGlyph(it) {
  if (it.type === 'chest' && it.locked) return ['▣', '#ffd100'];
  if (it.type === 'chest') return [Settings.colorblind ? String(it.tier + 1) : '■', CHESTS[it.tier].color];
  if (it.type === 'trap') return ['¤', TRAPS[it.kind].color];
  if (it.type === 'key') return ['¬', '#ffd100'];
  if (it.type === 'quest') return ['¡', '#ffe080'];
  if (it.type === 'opened') return ['□', '#5a5048'];
  if (it.type === 'event') return [EVENTS[it.ev].glyph, it.used ? '#555' : EVENTS[it.ev].color];
  if (it.type === 'gear') return [SLOTS[it.item.slot].glyph, RARITIES[it.item.rarity].color];
  if (it.type === 'cons') return ['§', CONSUMABLES[it.id].color];   // liegen gebliebener Vorrat
  if (it.type === 'shroom') return ['♣', shroomColor(it.color)];   // Glühkappe (Pilzhöhle)
  if (it.type === 'ore') return ['%', '#ffd100'];    // Erzader (Kobold-Minen)
  if (it.type === 'rift') return ['∩', '#ff3cff'];   // Leerenriss (Thron der Leere)
  return [ITEMS[it.type].glyph, ITEMS[it.type].color];
}

// Zwei Hex-Farben mischen (t = Anteil von b) – zwischengespeichert, die Karte fragt dieselben Paare für viele Felder
const MIX_CACHE = new Map();
function mixColor(a, b, t) {
  const k = a + b + t;
  let v = MIX_CACHE.get(k);
  if (v === undefined) { v = mixColorRaw(a, b, t); MIX_CACHE.set(k, v); }
  return v;
}
function mixColorRaw(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = s => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return '#' + ((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0');
}
// Dezente Anzeichen: Geheimtür (Wand kühler getönt, solange sichtbar) und versteckte Fallen (Boden rostig, nur aus der Nähe)
const SECRET_TINT = ['#a8c0d8', 0.3], TRAP_TINT = ['#b07050', 0.45], TRAP_TINT_RANGE = 3;

function drawMapLayer() {
  const r = RUN, c = R.octx, z = r.zone, p = r.player;
  c.globalAlpha = 1;
  c.fillStyle = '#000';
  c.fillRect(0, 0, R.w, R.h);
  c.font = MAP_FONT; c.textAlign = 'center'; c.textBaseline = 'middle';
  const sec = r.floor && r.floor.secret && !r.floor.secret.found ? r.floor.secret : null;
  const traps = new Set(r.items.filter(it => it.type === 'trap' && it.hidden && cheb(it, p) <= TRAP_TINT_RANGE).map(it => idx(it.x, it.y)));

  // Besondere Räume (rooms.js): Boden in der Raumfarbe getönt, Wasser als „~“
  const special = (r.map.rooms || []).filter(o => o.kind && ROOM_TYPES[o.kind]);
  const kindOf = (x, y) => { for (const o of special) if (inRoomCell(o, x, y)) return o.kind; return null; };
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    const i = idx(x, y);
    if (!r.explored[i]) continue;
    const t = r.map.tiles[i], kind = t === TILE.WALL || !special.length ? null : kindOf(x, y);
    // Sichtbares Umfeld: leicht warm hinterlegt; nur Erkundetes deutlich gedämpft
    if (r.visible[i] && t !== TILE.WALL) { c.globalAlpha = 1; c.fillStyle = 'rgba(255, 210, 140, .05)'; c.fillRect(x * CELL_W, y * CELL_H, CELL_W, CELL_H); }
    if (kind) { c.globalAlpha = r.visible[i] ? 0.13 : 0.07; c.fillStyle = ROOM_TYPES[kind].color; c.fillRect(x * CELL_W, y * CELL_H, CELL_W, CELL_H); }
    c.globalAlpha = r.visible[i] ? 1 : MEMORY_ALPHA;
    if (t === TILE.WALL) glyph(c, x, y, '#', sec && r.visible[i] && sec.x === x && sec.y === y ? mixColor(z.wall, ...SECRET_TINT) : z.wall);
    else if (t === TILE.STAIRS) glyph(c, x, y, '>', r.stairsSealed ? '#d03030' : '#ffffff');
    else if (isLava(x, y)) {   // Lava (Glutfeste Tiefe): glühender Grund
      const a = c.globalAlpha; c.globalAlpha = r.visible[i] ? 0.28 : 0.12; c.fillStyle = '#ff5a2a'; c.fillRect(x * CELL_W, y * CELL_H, CELL_W, CELL_H);
      c.globalAlpha = a; glyph(c, x, y, '~', '#ff7a3a');
    } else if (kind === 'flooded') glyph(c, x, y, '~', r.visible[i] && traps.has(i) ? mixColor('#4a8aff', ...TRAP_TINT) : '#4a8aff');
    else glyph(c, x, y, '·', r.visible[i] && traps.has(i) ? mixColor(z.floor, ...TRAP_TINT) : kind ? mixColor(z.floor, ROOM_TYPES[kind].color, 0.45) : z.floor);
    // Geweihter Boden (Paladin): goldener Schimmer auf den Feldern
    if (t !== TILE.WALL && onConsecration(x, y)) { c.globalAlpha = 1; c.fillStyle = 'rgba(255, 224, 128, .22)'; c.fillRect(x * CELL_W, y * CELL_H, CELL_W, CELL_H); }
  }
  c.globalAlpha = 1;

  // Truhen und Ereignisse bleiben auch außer Sicht auf der Karte vermerkt
  for (const it of r.items) {
    if (it.hidden) continue;   // unentdeckte Falle
    const fixed = it.type === 'chest' || it.type === 'opened' || it.type === 'event' || it.type === 'trap' || it.type === 'cons' || it.type === 'shroom' || it.type === 'ore' || it.type === 'rift' || POTION_TYPES.includes(it.type);
    const vis = isVisible(it.x, it.y);
    if (!vis && !(fixed && r.explored[idx(it.x, it.y)])) continue;
    c.fillStyle = '#000'; c.fillRect(it.x * CELL_W, it.y * CELL_H, CELL_W, CELL_H);
    c.globalAlpha = vis ? 1 : 0.4;
    // Schlüssel am Boden und – sobald Ihr ihn habt – die verschlossene Truhe: goldener Schein und Rahmen
    const lit = it.type === 'key' || (it.type === 'chest' && it.locked && r.floor.key);
    if (lit) {
      c.globalAlpha = 1;
      const cx = it.x * CELL_W + CELL_W / 2, cy = it.y * CELL_H + CELL_H / 2, g = c.createRadialGradient(cx, cy, 1, cx, cy, CELL_H * 1.3);
      g.addColorStop(0, 'rgba(255, 209, 0, .55)'); g.addColorStop(1, 'rgba(255, 209, 0, 0)');
      c.fillStyle = g; c.fillRect(cx - CELL_H * 1.3, cy - CELL_H * 1.3, CELL_H * 2.6, CELL_H * 2.6);
      c.strokeStyle = '#ffd100'; c.lineWidth = 1; c.strokeRect(it.x * CELL_W + 0.5, it.y * CELL_H + 0.5, CELL_W - 1, CELL_H - 1);
    }
    const [ch, col] = itemGlyph(it);
    glyph(c, it.x, it.y, ch, col);
  }
  c.globalAlpha = 1;

  for (const e of r.entities) {
    // NPCs (Händler, Handwerker, Taverne …) stehen fest: wie Truhen auch außer Sicht auf erkundeten Feldern vermerkt (blass)
    const seen = e.kind === 'player' || canSee(e), mem = !seen && e.kind === 'npc' && e.faction === 'neutral' && r.explored[idx(e.x, e.y)];
    if (e.hp <= 0 || (!seen && !mem)) continue;
    const px = e.x * CELL_W, py = e.y * CELL_H;
    c.fillStyle = '#000'; c.fillRect(px, py, CELL_W, CELL_H);
    // Held: dezenter Lichtschein, damit das @ auch bei kleiner Schrift sofort zu finden ist
    if (e.kind === 'player') {
      const cx = px + CELL_W / 2, cy = py + CELL_H / 2, g = c.createRadialGradient(cx, cy, 1, cx, cy, CELL_H * 1.1);
      g.addColorStop(0, 'rgba(255, 220, 140, .45)'); g.addColorStop(1, 'rgba(255, 220, 140, 0)');
      c.fillStyle = g; c.fillRect(cx - CELL_H * 1.1, cy - CELL_H * 1.1, CELL_H * 2.2, CELL_H * 2.2);
    }
    if (e.elite || e.rare) {   // Elite: goldener Rahmen · seltener Gegner: silberner Rahmen
      c.strokeStyle = e.rare ? '#d0d8ff' : '#ffb000'; c.lineWidth = 1;
      c.strokeRect(px + 0.5, py + 0.5, CELL_W - 1, CELL_H - 1);
    }
    if (e.faction === 'hero' && e.kind !== 'player') {   // Verbündete: grüne Ecke oben links (unterscheidet z. B. Wolf und Grauwolf)
      c.fillStyle = '#4cff4c';
      c.beginPath(); c.moveTo(px, py); c.lineTo(px + 5, py); c.lineTo(px, py + 5); c.fill();
    }
    c.globalAlpha = mem ? 0.4 : hasEffect(e, 'stealth') || (e.data && e.data.stealthy) ? 0.55 : 1;
    c.font = e.boss || e.miniboss || e.elite || e.rare ? BOSS_FONT : MAP_FONT;
    const col = e.kind !== 'player' && (getEffect(e, 'stun') || {}).name === 'Eingefroren' ? '#9fe0ff' : e.color;   // eisblau nur im Eis
    glyph(c, e.x, e.y, e.glyph, col);
    c.globalAlpha = 1; c.font = MAP_FONT;
    const mark = npcMark(e);
    if (mark) { c.font = 'bold 10px Consolas, monospace'; c.textAlign = 'right'; c.textBaseline = 'top'; c.lineWidth = 2; c.strokeStyle = '#000';
      c.strokeText(mark, px + CELL_W, py - 1); c.fillStyle = '#ffd100'; c.fillText(mark, px + CELL_W, py - 1);
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = MAP_FONT; }
    // Mini-Gesundheitsbalken ("Namensplakette") unter verletzten Kreaturen – bei Begleitern immer
    if (e.kind !== 'player' && e.faction !== 'neutral' && (e.hp < e.maxHp || e.faction === 'hero')) {
      const w = CELL_W - 2, bx = px + 1, by = py + CELL_H - 2;
      c.fillStyle = '#300'; c.fillRect(bx, by, w, 2);
      c.fillStyle = e.faction === 'hero' ? '#4cff4c' : '#e33';
      c.fillRect(bx, by, w * e.hp / e.maxHp, 2);
    }
  }
}

// Quest-Markierung über einer Person: ! = bietet etwas an (Gefangener) · ? = Abgabe (Taverne, solange ein Geretteter folgt)
const npcMark = e => (e.kind !== 'npc' ? '' : e.role === 'prisoner' ? '!' : e.role === 'tavern' && RUN.ally && RUN.ally.escort ? '?' : '');

function fillCell(c, x, y, color, alpha) {
  c.globalAlpha = alpha;
  c.fillStyle = color;
  c.fillRect(x * CELL_W, y * CELL_H, CELL_W, CELL_H);
}

function frame(now) {
  requestAnimationFrame(frame);
  if (!RUN || G.screen !== 'game') return;
  followCam();
  const c = R.ctx, r = RUN;
  // Ruhebild: nichts verändert und nichts pulsiert (Ziel, Ring, angekündigte Angriffe, Blitze, Schwebetexte) – das letzte Bild
  // bleibt stehen, statt 60-mal pro Sekunde dasselbe zu zeichnen (spart Akku)
  const animated = r.flashes.length || r.floaters.length || (r.floor && r.floor.ring) || (r.target && r.target.hp > 0)
    || r.entities.some(e => e.telegraph || e.primed || e.casting);
  if (!r.dirty && !animated && R.still === r && R.stillPath === R.path && R.stillPrev === R.preview && R.stillAuto === Auto.active) return;
  R.still = animated ? null : r; R.stillPath = R.path; R.stillPrev = R.preview; R.stillAuto = Auto.active;
  if (r.dirty) { drawMapLayer(); drawMinimap(); r.dirty = false; }
  c.globalAlpha = 1;
  c.drawImage(R.off, 0, 0, R.w, R.h);
  const pulse = 0.5 + 0.5 * Math.sin(now / 160);

  // Schrumpfende Zone (Endboss): sichtbare Felder außerhalb violett
  if (r.floor && r.floor.ring) for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++)
    if (r.visible[idx(x, y)] && !isWall(x, y) && outsideRing(x, y)) fillCell(c, x, y, '#a020c0', 0.16 + 0.1 * pulse);
  // Telegraphierte Boss-Angriffe: rote Felder
  for (const e of r.entities) {
    if (!e.telegraph) continue;
    for (const cell of e.telegraph.cells) fillCell(c, cell.x, cell.y, '#ff2020', 0.18 + 0.22 * pulse);
    if (Settings.colorblind) {   // zusätzlich ein Zeichen, nicht nur die Farbe
      c.globalAlpha = 0.9; c.font = MAP_FONT; c.textAlign = 'center'; c.textBaseline = 'middle';
      for (const cell of e.telegraph.cells) glyph(c, cell.x, cell.y, '×', '#ffffff');
    }
  }
  // Wegvorschau: wohin ein Klick führt (im Kampf leuchtet nur der nächste Schritt)
  const path = R.path;
  if (path && !Auto.active) path.cells.forEach((cell, i) => {
    const now1 = path.step ? i === 0 : true;
    // Weg durch Lava (nach Rückfrage begehbar): rot
    fillCell(c, cell.x, cell.y, path.cells.lava ? '#ff4020' : now1 ? '#ffd100' : '#a08a50', path.cells.lava ? 0.22 : now1 ? (path.step ? 0.4 : 0.16) : 0.1);
  });
  // Explodierende, die gleich hochgehen
  for (const e of r.entities) {
    if (!e.primed || !canSee(e)) continue;
    for (const [dx, dy] of DIRS8) if (!isWall(e.x + dx, e.y + dy)) fillCell(c, e.x + dx, e.y + dy, '#ff8020', 0.1 + 0.18 * pulse);
  }
  // Reichweitenanzeige beim Überfahren einer Fähigkeit
  const pv = R.preview;
  if (pv) {
    for (let y = pv.cy - pv.r; y <= pv.cy + pv.r; y++) for (let x = pv.cx - pv.r; x <= pv.cx + pv.r; x++) {
      if (!isVisible(x, y) || isWall(x, y)) continue;
      fillCell(c, x, y, pv.color, 0.13);
    }
  }
  c.globalAlpha = 1;

  const t = r.target;
  if (t && t.hp > 0 && canSee(t)) {
    c.strokeStyle = `rgba(255,209,0,${0.55 + 0.45 * pulse})`;
    c.lineWidth = 1.5;
    c.strokeRect(t.x * CELL_W + 0.75, t.y * CELL_H + 0.75, CELL_W - 1.5, CELL_H - 1.5);
  }

  c.textAlign = 'center'; c.textBaseline = 'middle';
  const FL = 280;
  r.flashes = r.flashes.filter(f => now - f.born < FL);
  c.font = MAP_FONT;
  for (const f of r.flashes) {
    const k = (now - f.born) / FL;
    if (f.fill) {   // Treffer: das Feld leuchtet kurz auf
      for (const cell of f.cells) if (isVisible(cell.x, cell.y)) fillCell(c, cell.x, cell.y, f.color, 0.5 * (1 - k));
      continue;
    }
    const head = f.all ? f.cells.length : Math.min(f.cells.length, Math.ceil(f.cells.length * k * 2.5));
    c.globalAlpha = 1 - k;
    for (let i = 0; i < head; i++) {
      const cell = f.cells[i];
      if (isVisible(cell.x, cell.y)) glyph(c, cell.x, cell.y, f.all || i === head - 1 ? '*' : '·', f.color);
    }
  }

  const FT = 1000;
  r.floaters = r.floaters.filter(f => now - f.born < FT);
  for (const f of r.floaters) {
    const k = (now - f.born) / FT;
    c.globalAlpha = k < 0.65 ? 1 : 1 - (k - 0.65) / 0.35;
    c.font = `bold ${f.big ? 16 : 13}px Consolas, monospace`;
    const px = f.x * CELL_W + CELL_W / 2, py = f.y * CELL_H - 2 - k * 22 - f.off;
    c.lineWidth = 3; c.strokeStyle = '#000';
    c.strokeText(f.text, px, py);
    c.fillStyle = f.color;
    c.fillText(f.text, px, py);
  }
  c.globalAlpha = 1;
}

// Minikarte: Übersicht der erkundeten Ebene mit den wichtigsten Markierungen
function drawMinimap() {
  const r = RUN, c = R.mctx, z = r.zone;
  c.fillStyle = '#000';
  c.fillRect(0, 0, R.mini.width, R.mini.height);
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    const i = idx(x, y);
    if (!r.explored[i]) continue;
    c.fillStyle = r.map.tiles[i] === TILE.WALL ? z.wall : (r.visible[i] ? '#6a5a44' : '#3a3026');
    c.fillRect(x * MINI, y * MINI, MINI, MINI);
  }
  // Besondere Räume in ihrer Farbe (nur erkundete Felder)
  for (const o of (r.map.rooms || []).filter(q => q.kind && ROOM_TYPES[q.kind])) {
    c.fillStyle = ROOM_TYPES[o.kind].color; c.globalAlpha = 0.35;
    for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) if (r.explored[idx(x, y)] && !isWall(x, y) && inRoomCell(o, x, y)) c.fillRect(x * MINI, y * MINI, MINI, MINI);
    c.globalAlpha = 1;
  }
  const dot = (x, y, color, s = MINI + 1) => { c.fillStyle = color; c.fillRect(x * MINI - 1, y * MINI - 1, s, s); };
  for (const it of r.items) {
    if (!r.explored[idx(it.x, it.y)] || (it.type !== 'chest' && it.type !== 'event')) continue;
    if (it.type === 'event' && it.used) continue;
    dot(it.x, it.y, itemGlyph(it)[1]);
  }
  const s = r.map.stairs;
  if (r.explored[idx(s.x, s.y)]) dot(s.x, s.y, r.stairsSealed ? '#d03030' : '#ffffff', MINI + 2);
  for (const e of r.entities) {
    if (e.kind === 'player') continue;
    if (e.faction === 'neutral' && r.explored[idx(e.x, e.y)]) dot(e.x, e.y, e.color);
    else if (canSee(e)) dot(e.x, e.y, e.faction === 'hero' ? '#4cff4c' : (e.boss || e.miniboss || e.elite ? '#ffb000' : '#ff3030'));
  }
  dot(r.player.x, r.player.y, r.player.color, MINI + 2);
}

// ---------------------------------------------------------------- DOM-UI

// Getragener Titel (Erfolg) hinter dem Namen – wie im MMO
const heroTitleHtml = () => { const t = Meta.data.title && titleName(Meta.data.title); return t ? ` <small class="hero-title">${esc(t)}</small>` : ''; };

function bar(cur, max, cls, label, color) {
  const pct = max > 0 ? clamp(cur / max * 100, 0, 100) : 0;
  const style = color ? `background:${color}` : '';
  return `<div class="bar ${cls}"><i style="width:${pct}%;${style}"></i><span>${label}</span></div>`;
}

// Was ein Effekt bewirkt (Tooltip beim Überfahren)
function effectTip(e, ef) {
  const you = e.kind === 'player';
  const desc = {
    might: CONSUMABLES.might.fx, stone: CONSUMABLES.stone.fx, haste: CONSUMABLES.haste.fx,
    rested: T`+${Math.round(RESTED.xp * 100)}% Erfahrung aus besiegten Gegnern.`,
    guardian: T('Einmal pro Abenteuer: überlebt tödlichen Schaden mit 20% Gesundheit.'),
    crusader: T('+25% Schaden.'), berserk: T('+10% Tempo.'), shieldwall: T('−50% erlittener Schaden.'), frenzy: T('+15% Schaden.'), divine: T('Unverwundbar.'),
    stealth: T('Unsichtbar für Gegner. Der nächste Angriff verursacht doppelten Schaden.'),
    enrage: T('+15% Schaden.'), furyrage: T('+15% Schaden.'), wildzorn: T('+40% Schaden.'), demonic: T('+40% Schaden.'),
    painsup: T('−40% erlittener Schaden.'), clearcast: T('Der nächste Zauber kostet nichts.'),
    chill: T`−${Math.round(CHILL_DODGE * 100)}% Ausweichen je Stapel – bei ${CHILL_MAX} Stapeln friert Ihr kurz ein.`,
    food: CONSUMABLES.food.fx, bearform: ABILITIES.bearform.desc, catform: ABILITIES.catform.desc,
    warded: T('Unverwundbar, solange seine Schutzwächter leben.'),
    packlead: T('Eure Begleiter verursachen 20% mehr Schaden.'), mortal: T('Erhaltene Heilung −50%.'),
    arcanecharge: T`Arkanschlag: +${20 * (ef.stacks || 1)}% Schaden, +${15 * (ef.stacks || 1)}% Kosten.`,
    firewall: RUN ? T`Angrenzende Gegner erleiden ${FIREWALL.dmg(RUN.depth)} Feuerschaden pro Runde und brennen.` : '',
    wellfed: ef.dish && DISHES[ef.dish] ? T(DISHES[ef.dish].desc) : '',
    ...Object.fromEntries(Object.entries(MOON_BOONS).map(([id, b]) => [id, T(b.desc)])),
  }[ef.id] || {
    shield: T`Absorbiert noch ${ef.amount} Schaden.`,
    dot: T`${ef.dmg} Schaden pro Runde.`,
    hot: T`${ef.heal} Heilung pro Runde.`,
    slow: you ? T('Gegner handeln doppelt so oft wie Ihr.') : T('Handelt nur halb so oft.'),
    stun: you ? T('Ihr könnt nicht handeln.') : ef.root ? (ef.breakOnDamage ? T('Kann sich nicht bewegen – direkter Schaden befreit.') : T('Kann sich nicht bewegen.'))
      : ef.breakOnDamage ? T('Kann nicht handeln – direkter Schaden befreit.') : T('Kann nicht handeln.'),
    fear: T('Flieht in Panik und greift nicht an – starker Schaden beendet die Furcht.'),
    necrotic: T`Erhaltene Heilung um ${8 * (ef.stacks || 1)}% verringert.`,
    buff: '', stealth: '',
  }[ef.type] || '';
  const dur = effDuration(ef);
  return `<div class="tt-title">${esc(effName(ef.name))}</div>${desc ? `<div class="tt-desc">${esc(desc)}</div>` : ''}${dur ? `<div class="tt-line muted">${dur}</div>` : ''}`;
}
// Restdauer: Runden – oder Ebenen bei Mondsegen und Gerichten, besiegte Gegner bei „Erholt“
// Sehr lange Dauer (Eingefroren: bis zum ersten Treffer) als ∞ statt einer Zahl wie 9999
const effDuration = ef => (ef.kills ? (ef.kills === 1 ? T('noch 1 besiegter Gegner') : T`noch ${ef.kills} besiegte Gegner`) : ef.perm ? (ef.id === 'guardian' ? T('Bereit') : '')
  : ef.breakOnDamage && ef.turns > 99 ? T('Bis zum ersten Treffer') : !ef.floors ? (ef.turns === 1 ? T('noch 1 Runde') : T`noch ${ef.turns} Runden`) : ef.floors === 1 ? T('Bis zum Ende dieser Ebene') : T`noch ${ef.floors} Ebenen`);
// Kurzanzeige auf dem Chip: Runden als Zahl, Ebenen mit ⌛ (◆ steht nur für den Ebenen-Modifikator)
const effShort = ef => (ef.kills ? `✕${ef.kills}` : ef.perm ? '∞' : ef.floors ? `⌛${ef.floors}` : ef.turns > 99 ? '∞' : ef.turns);

// Ein Effekt als Chip – überall gleich (Held, Ziel, Begleiter): Schaden über Zeit in seiner Farbe (Gift grün, Blutung rot,
// Brand orange …), andere Schwächungen rot umrandet, wie die Buff-Leisten im MMO
function effChip(e, ef) {
  const val = ef.type === 'shield' ? ` ${ef.amount}` : '';
  const col = ef.type === 'dot' && ef.color ? ` style="border-color:${ef.color}"` : '';
  return `<span class="fx fx-${ef.type}${isBadEffect(ef) ? ' fx-bad' : ''}"${col} data-tip="${esc(effectTip(e, ef))}">${esc(effName(ef.name))}${val}${ef.stacks > 1 ? ' ×' + ef.stacks : ''} <b>${effShort(ef)}</b></span>`;
}
function effectsHtml(e) {
  return e.effects.length ? `<div class="fx-row">${e.effects.map(ef => effChip(e, ef)).join('')}</div>` : '';
}

// Oben: Zone, Ebene (nächster Boss), Gold · Schwierigkeit, Tages-Herausforderung, Modifikator, Prüfung
// (Quest, Schlüssel und Treppe stehen unter „Diese Ebene“; Runde und Seed im Spielmenü)
function renderTopbar() {
  const r = RUN, p = r.player, D = difficulty(), mod = floorMod();
  const tip = html => `data-tip="${esc(html)}"`;
  // Boss alle drei Ebenen: auf der Boss-Ebene (solange die Treppe versiegelt ist) rot, sonst die nächste Boss-Ebene
  const bossAt = Math.ceil(r.depth / 3) * 3;
  const boss = r.depth % 3 === 0 ? '' : `<small class="muted">· ${T`Boss auf ${bossAt}`}</small>`;
  $('topbar').innerHTML = (DEV_STATE.on ? `<span class="dev-tag" data-dev data-tip="${esc('<div class="tt-title">Dev-Modus</div><div class="tt-desc">Nichts wird gespeichert. Klick oder [F9]: Dev-Panel · [F10]: letzte Aktion wiederholen.</div>')}">🛠 DEV</span>` : '') +
    // Zone mit ihrer Regel (zones.js) als kleines Etikett – Einzelheiten im Tooltip
    `<span class="zone">${esc(r.zone.name)}</span>` + (zoneRule() ? `<span class="zone-tag" style="color:${zoneRule().color}" ${tip(`<div class="tt-title" style="color:${zoneRule().color}">${T('Zonen-Regel')}: ${esc(T(zoneRule().rule))}</div>` +
      `<div class="tt-desc">${esc(T(zoneRule().desc))}</div>`)}>${esc(T(zoneRule().rule))}</span>` : '') +
    `<span>${T('Ebene')} <b>${r.depth}</b> ${boss}</span>` +
    `<span class="gold">${T`${p.gold} Gold`}</span>` +
    (r.mode.difficulty !== 'normal' ? `<span style="color:${D.color}" ${tip(`<div class="tt-title" style="color:${D.color}">${esc(D.name)}</div><div class="tt-desc">${esc(D.desc)}</div>` +
      (D.affixes || []).map(id => `<div class="tt-line" style="color:${MPLUS_AFFIXES[id].color}">✦ <b>${esc(MPLUS_AFFIXES[id].name)}</b>: ${esc(MPLUS_AFFIXES[id].desc)}</div>`).join(''))}>${esc(D.name)}${D.affixes && D.affixes.length ? ` <small>✦${D.affixes.length}</small>` : ''}</span>` : '') +
    (r.mode.daily ? `<span class="gold" ${tip(`<div class="tt-title">${T('Tages-Herausforderung')}</div><div class="tt-desc">${T`Für alle gleich am ${r.mode.daily}.`}</div>`)}>☀</span>` : '') +
    (mod ? `<span class="mod-tag" style="color:${mod.color}" ${tip(`<div class="tt-title" style="color:${mod.color}">◆ ${esc(mod.name)}</div><div class="tt-desc">${esc(mod.desc)}</div>` +
      `<div class="tt-line up">${T`Dafür bessere Truhen und +${Math.round((MOD_REWARD.xp - 1) * 100)}% Erfahrung auf dieser Ebene.`}</div>`)}>◆ ${esc(mod.name)}</span>` : '') +
    (r.trial ? `<span class="trial">${T`Prüfung: Welle ${r.trial.wave}/${r.trial.waves}`}</span>` : '');
}

function renderPlayerFrame() {
  const p = RUN.player, c = p.cls, race = RACES.find(x => x.id === p.race);
  let h = `<div class="uf-head" data-cmd="char" data-tip="${esc(T`Charakter: Ausrüstung & Werte [${keyOf('char')}]`)}"><span class="uf-glyph uf-ic">${iconSvg(CLASS_ICON[c.id], c.color)}</span>` +
    `<div><div class="uf-name" style="color:${c.color}">${esc(p.name)}${heroTitleHtml()}</div><div class="uf-sub">${T`Stufe ${p.level}`} · ${race ? race.name + ' · ' : ''}${c.name}${p.spec && SPECS[p.spec] ? ' · ' + SPECS[p.spec].name : ''}</div></div></div>`;
  h += bar(p.hp, p.maxHp, 'hp', `${p.hp} / ${p.maxHp}`);
  h += bar(p.res, p.resMax, 'res', `${Math.floor(p.res)} / ${p.resMax}`, c.res.color);
  const cat = inCatForm(p);   // Katzengestalt: Energie unter dem Mana, dazu Combopunkte
  if (cat) h += bar(p.energy || 0, CAT_ENERGY.max, 'res', `${Math.floor(p.energy || 0)} / ${CAT_ENERGY.max}`, '#e8c81a');
  if (inBearForm(p)) h += bar(p.rage || 0, BEAR_RAGE.max, 'res', `${Math.floor(p.rage || 0)} / ${BEAR_RAGE.max}`, '#ff0000');   // Bärengestalt: Wut
  if (c.combo || cat) {
    h += '<div class="combo">' + [0, 1, 2, 3, 4].map(i => `<i class="${i < p.combo ? 'on' : ''}"></i>`).join('') + '</div>';
  }
  // Erholt (Taverne): EP-Balken blau wie im MMO
  const rested = getEffect(p, 'rested');
  h += `<div${rested ? ` data-tip="${esc(`<div class="tt-title" style="color:#4aa0ff">${T('Erholt')}</div><div class="tt-desc">${T`+${Math.round(RESTED.xp * 100)}% Erfahrung · noch ${rested.kills} besiegte Gegner`}</div>`)}"` : ''}>` +
    bar(p.xp, xpNeeded(p.level), 'xp' + (rested ? ' rested' : ''), T`EP ${p.xp} / ${xpNeeded(p.level)}`) + '</div>';
  // Werte und Attribute stehen im Charakterfenster (Klick auf Name/Symbol) – der Rahmen zeigt nur Name, Balken und EP (wie im MMO)
  $('player-frame').innerHTML = h; kbdifyEl($('player-frame'));
  $('player-frame').style.setProperty('--cc', c.color);   // Klassenfarbe als Rahmenakzent
}

// Befehle für Begleiter: angreifen (Standard), folgen (nur Gegner nahe bei Euch), passiv (greift nicht an)
const ORDERS = [['attack', 'Angreifen', 'Greift Euer Ziel und jeden Gegner in der Nähe an.'],
  ['follow', 'Folgen', 'Bleibt bei Euch und kämpft nur gegen Gegner direkt neben Euch.'],
  ['passive', 'Passiv', 'Greift nicht an; Heiler heilen weiter.']];

// Rolle eines Begleittiers (Einzelheiten im Tooltip): zieht Gegner auf sich, teilt viel aus oder ist ausgewogen
const petRole = P => (P.taunt ? T('Tank') : P.atk > 1 ? T('Schaden') : T('Ausgewogen'));

function ordersHtml(who, e) {
  const cur = e.order || 'attack';
  // Gefährten aus der Taverne: zusätzlich „Jetzt!“ (Sonderfähigkeit) – ausgerüstet wird im Charakterfenster
  const extra = e.comp
    ? `<button class="order burst ${e.burstCd > 0 ? 'cd' : ''}" data-order="${who}:burst" data-tip="${esc(`<div class="tt-title">${T('Jetzt!')} <kbd>${esc(keyOf('burst'))}</kbd></div><div class="tt-desc">${T(COMP_BURSTS[e.comp])}</div>` +
        `<div class="tt-line muted">${e.burstCd > 0 ? (e.burstCd === 1 ? T('noch 1 Runde') : T`noch ${e.burstCd} Runden`) : T`${compBurstCd(e)} Rd. Abklingzeit · kostet 1 Rd.`}</div>`)}">${e.burstCd > 0 ? e.burstCd : T('Jetzt!')}</button>`
    : '';
  return `<div class="orders">` + ORDERS.map(([id, name, desc]) =>
    `<button class="order ${cur === id ? 'on' : ''}" data-order="${who}:${id}" data-tip="${esc(`<div class="tt-title">${T(name)}</div><div class="tt-desc">${T(desc)}</div>` +
      `<div class="tt-line muted">${T`[${keyOf('orders')}] Befehl wechseln`}</div>`)}">${T(name)}</button>`).join('') + extra + '</div>';
}

// Begleiter: Tier des Jägers bzw. Leerwandler des Hexenmeisters und befreiter Söldner bzw. Gefährte
function renderPetFrame() {
  const el = $('pet-frame'), r = RUN, parts = [];
  if (r.player.cls.pet) {
    const pet = r.pet, petName = T(petType(r.player).name);
    // Der Jäger ruft sein Tier mit einer Fähigkeit zurück, der Leerwandler kehrt auf der nächsten Ebene zurück
    const back = r.player.cls.petType ? T('– gefallen (kehrt auf der nächsten Ebene zurück)') : T`– gefallen (${ABILITIES.mend.name} ruft es zurück, sonst kehrt es auf der nächsten Ebene zurück)`;
    parts.push(!pet || pet.hp <= 0
      ? `<div class="uf-small"><span class="uf-name dead">${petName}</span> <span class="uf-sub">${back}</span></div>`
      : `<div class="uf-small"><span class="uf-name" style="color:${pet.color}">${petName}</span><span class="uf-sub" data-tip="${esc(`<div class="tt-desc">${esc(petType(r.player).desc)}</div>`)}">${petType(r.player).taunt || petType(r.player).atk <= 1 ? T`${petRole(petType(r.player))} · ${pet.atk[0]}–${pet.atk[1]} Schaden` : T`${pet.atk[0]}–${pet.atk[1]} Schaden`}</span></div>` +
        bar(pet.hp, pet.maxHp, 'hp small', `${pet.hp} / ${pet.maxHp}`) + effectsHtml(pet) + ordersHtml('pet', pet));
  }
  const a = r.ally;
  const sub = a && (a.comp ? T`${COMPANIONS[a.comp].role} · Stufe ${a.lvl || 1} · ${a.atk[0]}–${a.atk[1]} Schaden` : T`Söldner · ${a.atk[0]}–${a.atk[1]} Schaden`);
  if (a && a.hp > 0) parts.push(`<div class="uf-small"><span class="uf-name" style="color:${a.color}">${esc(a.name)}</span><span class="uf-sub">${sub}</span></div>` +
    bar(a.hp, a.maxHp, 'hp small', `${a.hp} / ${a.maxHp}`) +
    (a.comp && (a.lvl || 1) < COMP_MAX_LVL ? bar(a.xp || 0, compXpNeeded(a.lvl || 1), 'xp small', T`EP ${Math.floor(a.xp || 0)} / ${compXpNeeded(a.lvl || 1)}`) : '') +
    effectsHtml(a) + ordersHtml('ally', a));
  el.style.display = parts.length ? '' : 'none';
  el.innerHTML = parts.join('<div class="uf-sep"></div>');
}

function monsterTraits(t) {
  const d = t.data, extra = [];
  if (d.spell) extra.push(T`Zauber: ${d.spell.name}`);
  if (d.heal) extra.push(T('Heilt Verbündete'));
  if (d.explode) extra.push(T('Explodiert!'));
  if (d.stealthy) extra.push(T('Verstohlen'));
  if (d.poison) extra.push(T('Giftig'));
  if (d.chill) extra.push(T('Treffer verlangsamen'));
  if (d.flee) extra.push(T('Flieht bei wenig Gesundheit'));
  if (d.summon) extra.push(T('Beschwört Diener'));
  if (d.slam) extra.push(T`Kündigt an: ${d.slam.name}`);
  if (d.enrage) extra.push(T('Raserei bei 30%'));
  if (t.speed > 100) extra.push(T('Schnell'));
  if (t.speed < 100) extra.push(T('Langsam'));
  return extra;
}

// Grobe Einschätzung eines Kampfes: wie viele Treffer braucht Ihr, wie hart trifft der Gegner Euch (nach Rüstung)
function mainAttackAvg(p) {
  if (p.cls.id === 'mage') return { name: ABILITIES.fireball.name, avg: 5.5 + p.level + p.spell + 2 * tal('firepower'), extra: 6 };
  if (p.cls.id === 'warlock') return { name: ABILITIES.shadowbolt.name, avg: 6.5 + p.level + p.spell, extra: 0 };
  if (p.cls.id === 'druid' && !inCatForm(p) && !inBearForm(p)) return { name: ABILITIES.wrathbolt.name, avg: 5.5 + p.level + p.spell + 2 * tal('moonkin'), extra: 0 };
  if (p.cls.id === 'shaman') return { name: ABILITIES.lightning.name, avg: 6.5 + p.level + p.spell, extra: 0 };
  if (p.cls.id === 'priest') return { name: ABILITIES.swp.name, avg: 0, extra: (2 + Math.floor((p.level + p.spell) / 2) + tal('swp2')) * 6 };
  return { name: T('Standardangriff'), avg: (p.atk[0] + p.atk[1]) / 2, extra: 0 };
}

function fightEstimate(t) {
  const p = RUN.player, m = mainAttackAvg(p);
  const per = Math.max(1, m.avg * (1 - armorReduction(t.armor || 0)) * (1 + effCrit(rawCrit(p))) + m.extra);
  const red = 1 - armorReduction(heroArmor(p));
  return { hits: Math.ceil(t.hp / per), name: m.name, lo: Math.max(1, Math.round(t.atk[0] * red)), hi: Math.max(1, Math.round(t.atk[1] * red)) };
}

// Zauberleiste im Zielrahmen: der angekündigte Angriff (rote Felder) – er schlägt mit der nächsten Aktion des Gegners zu
function castBarHtml(t) {
  // Normaler Gegner wirkt einen Zauber (eine Runde): unterbrechbar
  if (t.casting && t.data.spell) return `<div class="uf-cast" data-tip="${esc(`<div class="tt-desc">${T('Wirkt mit seiner nächsten Aktion – Betäuben oder Furcht unterbricht, Deckung lässt ihn ins Leere gehen.')}</div>`)}">` +
    `<div class="uf-cast-fill"></div><span>${esc(t.data.spell.name)}</span></div>`;
  if (!t.telegraph || !(t.telegraph.name || t.data.slam)) return '';
  return `<div class="uf-cast" data-tip="${esc(`<div class="tt-desc">${T('Schlägt mit seiner nächsten Aktion zu – verlasst die roten Felder!')}</div>`)}">` +
    `<div class="uf-cast-fill"></div><span>⚠ ${esc(t.telegraph.name || t.data.slam.name)}</span></div>`;
}

// Gegnerstufe wie im MMO: aus der Ebene (Elite/Benannt +1, Mini-Boss +2), gefärbt relativ zur eigenen Stufe; Bosse „??“
const enemyLevel = e => Math.max(1, 1 + Math.round(((e.depth || RUN.depth) - 1) * 1.4) + (e.elite || e.rare ? 1 : 0) + (e.miniboss ? 2 : 0));
function levelColor(l) {
  const d = l - RUN.player.level;
  return d >= 5 ? '#ff2020' : d >= 3 ? '#ff8040' : d >= -2 ? 'var(--gold)' : d >= -6 ? '#40c040' : 'var(--q0)';
}
const levelTag = e => (e.boss ? `<b class="uf-skull" data-tip="${esc(T('Boss – Stärke unbekannt'))}">☠ ??</b>` : `<b style="color:${levelColor(enemyLevel(e))}">${enemyLevel(e)}</b>`);
// Wen greift der Gegner gerade an? (Ziel des Ziels)
const targetOfTarget = t => { const h = t.aware && t.tgt != null ? RUN.entities.find(e => e.id === t.tgt && e.hp > 0) : null; return h && h.kind !== 'player' ? h : null; };

function renderTargetFrame() {
  const el = $('target-frame'), t = RUN.target;
  // Ohne Ziel nur eine schmale Zeile, damit kein leerer Block zwischen Spieler- und Begleiterfenster steht
  el.classList.toggle('empty', !t || t.hp <= 0);
  if (!t || t.hp <= 0) {
    el.innerHTML = `<div class="uf-empty" data-tip="${esc(T('Oder einen Gegner auf der Karte anklicken.'))}">${T('Kein Ziel')} – <small>${T`[${keyOf('target')}] wählen`}</small></div>`;
    el.classList.remove('boss', 'elite', 'rare');
    kbdifyEl(el);   // „[Tab]“ als Tastenkästchen
    return;
  }
  el.classList.toggle('boss', !!(t.boss || t.miniboss));
  el.classList.toggle('elite', !!t.elite);
  el.classList.toggle('rare', !!t.rare);   // benannt: silberner Rahmen
  const nameCls = t.aware ? 'hostile' : 'neutral';
  const k = enemyKind(t), tag = k ? `<span class="tag ${k[0]}">${k[1]}</span>` : '';
  const est = fightEstimate(t);
  const danger = est.hi >= RUN.player.hp ? 'down' : est.hi * 3 >= RUN.player.hp ? 'warn' : '';
  el.innerHTML =
    `<div class="uf-head"><span class="uf-glyph" style="color:${t.color}">${esc(t.glyph)}</span>` +
    `<div><div class="uf-name ${nameCls}" data-codex="${t.data.key}" data-tip="${esc(`<div class="tt-click">${T('Klick: im Kompendium nachschlagen')}</div>`)}">${esc(t.name)} ${tag}</div>` +
    `<div class="uf-sub">${T`Stufe ${levelTag(t)}`} · ${t.aware ? (targetOfTarget(t) ? T`Greift an: ${esc(targetOfTarget(t).name)}` : T('Hat Euch bemerkt')) : T('Hat Euch nicht bemerkt')}</div></div></div>` +
    bar(t.hp, t.maxHp, 'hp enemy', `${t.hp} / ${t.maxHp}`) + castBarHtml(t) + effectsHtml(t) +
    `<div class="uf-est" data-tip="${esc(`<div class="tt-desc">${T('Grobe Schätzung')}</div>`)}">` +
    `${T`≈ ${est.hits}× ${est.name}`} · <span class="${danger}">${T`trifft Euch für ${est.lo}–${est.hi}`}</span></div>` +
    (t.elite ? `<div class="uf-elite">${t.elite.map(id => `<b>${ELITE_AFFIXES[id].name}</b>: ${ELITE_AFFIXES[id].desc}`).join('<br>')}</div>` : '');
}

// Aktionsleiste: 1–4 Fähigkeiten, 5 Heiltrank, 6 Manatrank
function actionSlots() {
  const p = RUN.player, slots = [];
  abilityList(p).forEach((id, i) => slots.push({ key: keyOf('ab' + (i + 1)), kind: 'ability', id, i }));
  slots.push({ key: keyOf('heal'), kind: 'potion', id: 'heal' });
  if (p.cls.res.kind === 'mana') slots.push({ key: keyOf('mana'), kind: 'potion', id: 'mana' });
  return slots;
}

const LOCK_SVG = '<svg class="lock-ic" viewBox="0 0 12 14"><rect x="1" y="6" width="10" height="7" rx="1.5" fill="currentColor"/><path d="M3.2 6V4.2a2.8 2.8 0 0 1 5.6 0V6" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';

// Ein Feld der Aktions- oder Zusatzleiste; attr: data-Attribut, über das der Klick das Feld findet
function slotButtonHtml(s, key, attr) {
  const p = RUN.player;
  let name, cost = '', cd = 0, cdMax = 1, off = false, range = false, locked = false, color = '', noRes = false;
  if (s.kind === 'ability') {
    const ab = ABILITIES[s.id];
    name = ab.short; cd = p.cds[s.id] || 0; cdMax = abilityStat(s.id, 'cd') + 1;
    cost = ab.cost ? abilityBaseCost(p, ab) : '';
    locked = ab.level && p.level < ab.level;
    const why = abilityProblem(ab, s.id);
    off = !!why;
    range = !!why && why.code === 'range';
    noRes = !!why && why.code === 'res';
  } else if (s.kind === 'potion') {
    name = s.id === 'heal' ? T('Heil') : T('Mana');
    cost = '×' + p.potions[s.id];
    cd = p.cds.potion || 0; cdMax = potionCooldown() + 1;
    off = !p.potions[s.id] || cd > 0;
  } else {
    const c = CONSUMABLES[s.id], n = p.consumables[s.id] || 0;
    name = c.short; cost = c.keep ? '' : '×' + n; off = !n; color = c.color;
    // Ruhestein: Abklingzeit in Ebenen statt eines Bestands
    if (c.keep) { cd = consWait(p, s.id); cdMax = c.cd; off = off || cd > 0; }
  }
  // Abklingzeit als Kreissegment, das sich wie in WoW zurückdreht. Symbol statt Name – der steht im Tooltip.
  const pct = Math.round(clamp(cd / cdMax, 0, 1) * 100);
  return `<button class="ab icon-btn ${s.kind} ${off ? 'off' : ''} ${noRes ? 'nores' : ''} ${range ? 'range' : ''} ${locked ? 'locked' : ''}" ${attr} style="--ic:${iconColor(s.id)}" aria-label="${esc(name)}">` +
    iconSvg(s.id) + `<span class="ab-key">${esc(key)}</span><span class="ab-cost">${cost}</span>` +
    // Gesperrt: Schloss mit der nötigen Stufe (Einzelheiten im Tooltip)
    (locked ? `<span class="ab-cd lock">${LOCK_SVG}${ABILITIES[s.id].level}</span>` : cd ? `<span class="ab-cd radial" style="--p:${pct}%">${cd}</span>` : '') + '</button>';
}

function renderActionBar() {
  zoomButtons();
  const p = RUN.player;
  // Knöpfe mit Symbol; Name und Taste stehen im Tooltip
  const util = (cmd, key, name, extra = '', cls = '', desc = '') =>
    `<button class="ab util icon-btn ${cls}" data-cmd="${cmd}" style="--ic:${iconColor(cmd)}" aria-label="${esc(name)}" ` +
    `data-tip="${esc(`<div class="tt-title">${name}</div>${desc ? `<div class="tt-desc">${desc}</div>` : ''}${key ? `<div class="tt-line muted">${T('Taste')}: <kbd>${key === '␣' ? T('Leertaste') : key}</kbd></div>` : ''}`)}">` +
    `${iconSvg(cmd)}<span class="ab-key">${key}</span>${extra}</button>`;
  // Treppe: unbekannt bzw. versiegelt gesperrt, darauf stehend leuchtet sie
  const st = RUN.map.stairs, stKnown = RUN.explored[idx(st.x, st.y)], onStairs = tileAt(p.x, p.y) === TILE.STAIRS;
  const stairsDesc = !stKnown ? T('Noch nicht gefunden.') : RUN.stairsSealed ? T`Versiegelt – besiegt ${RUN.bossName}.`
    : onStairs ? T('Hinabsteigen zur nächsten Ebene.') : T('Zur Treppe laufen.');
  const talentGlow = p.talentPoints || canChooseSpec(p) || canChooseKey(p) || canChooseHero(p);
  // Zusatzleiste: belegte Felder plus das nächste freie; leere Felder am Ende bleiben ausgeblendet (Nummern bleiben gleich)
  const last = p.hotbar.reduce((m, s, i) => (s ? i : m), -1);
  // Gamepad-Modus: Felder 1–4 haben einen Knopf (LT + Steuerkreuz); Aktionen ohne eigenen Knopf ohne Beschriftung
  const pad = Pad.on, hk = i => (pad ? (i < 4 ? padKey('hot' + (i + 1)) : '') : '⇧' + (i + 1));
  const hot = p.hotbar.slice(0, Math.min(HOTBAR_SIZE, last + 2)).map((s, i) => s ? slotButtonHtml(s, hk(i), `data-h="${i}" draggable="true"`)
    : `<button class="ab hot empty ${last < 0 ? 'idle' : ''}" data-h="${i}" data-tip="${esc(`<div class="tt-title">${T`Feld ⇧${i + 1}`}</div><div class="tt-desc">${T('Klick belegt das Feld – oder zieht eine Fähigkeit oder einen Trank hierher.')}</div>`)}">` +
      `<span class="ab-key">${hk(i)}</span><span class="ab-name">+</span></button>`).join('');
  const main = actionSlots().map((s, n) => slotButtonHtml(s, s.key, `data-n="${n}" draggable="true"`)).join('');
  const glow = bagHasUpgrade(p);
  const k = a => (pad ? esc(padKey(a)) : keyCode(a) === 'Space' ? '␣' : esc(keyOf(a)));
  // Die Zusatzleiste steht immer über den Fähigkeiten – so ändert sich die Höhe der Leiste nie
  $('actionbar').innerHTML = `<div class="ab-row ab-hot">${hot}</div><div class="ab-row">${main}<div class="ab-gap"></div>` +
    util('wait', k('wait'), T('Warten')) +
    util('explore', k('explore'), T('Erkunden')) +
    util('stairs', k('stairs'), T('Treppe'), '', !stKnown || RUN.stairsSealed ? 'off' : onStairs ? 'glow' : '', stairsDesc) +
    '<div class="ab-gap small"></div>' +
    // Taschenfüllstand auf dem Charakter-Knopf: gelb ab 80%, rot wenn voll
    util('char', k('char'), T('Charakter'),
      `<span class="ab-cost ${bagFull(p) ? 'bag-full' : bagUsed(p) >= p.bagSize * 0.8 ? 'bag-warn' : ''}">${bagUsed(p)}/${p.bagSize}</span>`, glow ? 'glow' : '') +
    util('talents', k('talents'), T('Talente'), talentGlow ? '<span class="ab-cost gold">★</span>' : '', talentGlow ? 'glow' : '',
      canChooseSpec(p) ? T('Spezialisierung wählen!') : canChooseKey(p) ? T('Schlüsseltalent wählen!') : canChooseHero(p) ? (heroTierKind(p) === 20 ? T('Heldentalent wählen!') : T('Heldenweg wählen!')) : p.talentPoints ? T('Talentpunkt verfügbar!') : '') +
    // Questlog: „?“ und Leuchten, sobald eine Quest abgabebereit ist
    util('quests', k('quests'), T('Questlog'), Quests.readyCount() ? '<span class="ab-cost gold">?</span>' : '', Quests.readyCount() ? 'glow' : '',
      Quests.readyCount() ? T('Eine Quest ist abgabebereit!') : '') +
    util('codex', k('codex'), T('Kompendium')) +
    util('help', k('help'), T('Handbuch')) +
    util('log', k('log'), T('Log')) +
    util('menu', pad ? padLabel('START') : 'Esc', T('Menü')) + '</div>';
}

// Feld zu einem Knopf der Aktions- oder Zusatzleiste
function slotOfButton(b) {
  if (!b) return null;
  if (b.dataset.n !== undefined) return actionSlots()[Number(b.dataset.n)] || null;
  if (b.dataset.h !== undefined) return RUN.player.hotbar[Number(b.dataset.h)] || null;
  return null;
}

// Reichweite bzw. Wirkungsbereich einer Fähigkeit für die Kartenanzeige
function abilityPreview(s) {
  const p = RUN.player;
  if (!s || s.kind !== 'ability') return null;
  const ab = ABILITIES[s.id];
  if (ab.aoeTarget && RUN.target && canSee(RUN.target)) return { cx: RUN.target.x, cy: RUN.target.y, r: ab.aoeTarget, color: '#ff8040' };
  if (ab.aoe) return { cx: p.x, cy: p.y, r: typeof ab.aoe === 'function' ? ab.aoe() : ab.aoe, color: '#ff8040' };
  if (ab.target === 'enemy') return { cx: p.x, cy: p.y, r: abilityStat(s.id, 'range'), color: '#60c0ff' };
  return null;
}

// live: Tooltip der Aktionsleiste – zeigt, warum die Fähigkeit gerade nicht geht (sonst nur eine Stufensperre)
function slotTooltip(s, live = false) {
  const p = RUN.player;
  if (!s) return '';
  if (s.kind === 'cons') {
    const c = CONSUMABLES[s.id];
    const stock = c.keep ? (consWait(p, s.id) ? `<span class="down">${T`Wieder bereit auf Ebene ${p.consReady[s.id]}`}</span>` : `<span class="up">${T('Bereit')}</span>`)
      : T`Gürtel: ${beltUsed(p)} / ${BELT_SIZE}`;
    return `<div class="tt-title" style="color:${c.color}">${esc(c.name)}</div><div class="tt-line">${stock}</div>` +
      (c.passive ? `<div class="tt-desc">${esc(c.desc)}</div>` : `<div class="tt-legend">${T('Benutzen:')} ${esc(c.desc)}</div>`) +
      // Beständige Elixiere (Alchemie): tatsächliche Dauer statt der Grunddauer aus der Beschreibung
      ([...ELIXIRS, 'food'].includes(s.id) && recipeRank('lasting') ? `<div class="tt-line up">${T`Hält ${elixirFloors()} Ebenen (Beständige Elixiere).`}</div>` : '') +
      (FREE_USE.includes(s.id) ? `<div class="tt-line muted">${T('Kostet keine Runde.')}</div>` : '') +
      '';
  }
  if (s.kind === 'potion') {
    const txt = s.id === 'heal' ? T`Stellt ${potionPower('heal')} Gesundheit wieder her.` : T`Stellt bis zu ${potionPower('mana')} Mana wieder her.`;
    const rank = potionRank(s.id);
    return `<div class="tt-title">${potionName(s.id)}</div><div class="tt-line">${T`Bestand: ${p.potions[s.id]} / ${potionMax()}`}</div>` +
      `<div class="tt-legend">${T('Benutzen:')} ${txt}</div>` +
      (rank ? `<div class="tt-line" style="color:${ITEMS[s.id].color}">${T`Rang ${rank} (Alchemie): +${Math.round(rank * POTION_RANK_BONUS * 100)}% Wirkung`}</div>` : '') +
      `<div class="tt-line muted">${T`${potionCooldown()} Rd. Abklingzeit (alle Tränke)`}</div>`;
  }
  // Zweispaltig wie im MMO: Kosten | Reichweite · Wirkzeit | Abklingzeit
  const ab = ABILITIES[s.id], range = abilityStat(s.id, 'range'), cd = abilityStat(s.id, 'cd');
  const cost = ab.cost ? `${abilityBaseCost(p, ab)} ${abPoolName(p, ab)}` : T('Keine Kosten');
  const reach = ab.target === 'enemy' ? (range > 1 ? T`${ab.minRange ? `${ab.minRange}–${range}` : range} Felder Reichweite` : T('Nahkampfreichweite')) : ab.target === 'self' ? T('Selbst') : '';
  const row = (l, r) => `<div class="tt-row"><span>${l}</span><span>${r}</span></div>`;
  const lines = [row(cost, reach), row(T('Sofort'), cd ? T`${cd} Rd. Abklingzeit` : '')];
  const pr = RUN.over ? null : abilityProblem(ab, s.id);
  if (pr && (live ? pr.code !== 'cd' : pr.code === 'level')) lines.push(`<div class="tt-why">${esc(pr.text)}</div>`);
  // Erlernte Talente, die diese Fähigkeit verändern
  // (ohne die, deren Wert schon in der Beschreibung steckt, und ohne reine Abklingzeit-Talente – die Zeile oben zeigt den Wert)
  abilityDescHtml(s.id);   // füllt AB_TAL_LIVE (im Text schon eingerechnete Talente) – vor dem Filter unten nötig
  const tl = Object.entries(p.talents).filter(([id]) => (TALENTS[id].ab || (TALENTS[id].mods || {}).ability) === s.id && !AB_TAL_LIVE.has(id) && !/^[^:]+: Abklingzeit −\d+ Runden?\.$/.test(TALENTS[id]._de ? TALENTS[id]._de.desc : TALENTS[id].desc))
    .map(([id, rank]) => `<div class="tt-talent">${esc(TALENTS[id].name)}: ${esc(rank > 1 ? talentTotal(TALENTS[id], rank) : TALENTS[id].desc)}</div>`).join('');
  return `<div class="tt-title">${esc(ab.name)}</div>` + lines.join('') + abilityDescHtml(s.id) + tl;
}

// Inhalt eines Kartenfelds für den Maus-Tooltip
function cellInfoHtml(x, y) {
  const r = RUN;
  if (!inBounds(x, y) || !r.explored[idx(x, y)]) return '';
  const parts = [];
  const e = entityAt(x, y);
  if (e && (e.kind === 'player' || canSee(e))) {
    if (e.kind === 'player') parts.push(`<div class="tt-title" style="color:${e.color}">${esc(e.name)}</div>`);
    else if (e.kind === 'totem') parts.push(`<div class="tt-title" style="color:${e.color}">Ψ ${esc(e.name)}</div>` +
      `<div class="tt-line">${`${T`Gesundheit ${e.hp} / ${e.maxHp}`} · ${e.ttl === 1 ? T('noch 1 Runde') : T`noch ${e.ttl} Runden`}`}</div>${abilityDescHtml(e.totem)}`);
    else if (e.kind === 'npc') parts.push(`<div class="tt-title" style="color:${e.color}">${esc(e.name)}</div>${NPC_TYPES[e.role] ? `<div class="tt-line">&lt;${esc(npcRank(e))}&gt;</div>` : ''}<div class="tt-line muted">${npcPurpose(e)}</div>`);   // Zweck wie im Hinweis
    else parts.push(enemyTipHtml(e));
  }
  for (const it of r.items.filter(i => i.x === x && i.y === y && !i.hidden)) {
    const fixed = it.type === 'chest' || it.type === 'opened' || it.type === 'event' || it.type === 'trap' || it.type === 'cons' || it.type === 'shroom' || it.type === 'ore' || it.type === 'rift' || POTION_TYPES.includes(it.type);
    if (!isVisible(x, y) && !fixed) continue;
    if (it.type === 'chest' && it.locked) parts.push(`<div class="tt-title" style="color:var(--gold)">▣ ${T('Schatztruhe')}</div><div class="tt-line muted">${r.floor.key ? T('Ihr habt den Schlüssel.') : T('Den Schlüssel trägt ein Elite-Gegner dieser Ebene.')}</div>`);
    else if (it.type === 'trap') parts.push(`<div class="tt-title" style="color:${TRAPS[it.kind].color}">¤ ${TRAPS[it.kind].name}</div><div class="tt-line muted">${T('Entdeckt – darauftreten entschärft sie.')}</div>`);
    else if (it.type === 'key') parts.push(`<div class="tt-title" style="color:var(--gold)">¬ ${T('Schlüssel')}</div>`);
    else if (it.type === 'quest') parts.push(`<div class="tt-title" style="color:#ffe080">¡ ${T('Verlorene Laterne')}</div>`);
    else if (it.type === 'chest') parts.push(`<div class="tt-title" style="color:${CHESTS[it.tier].color}">■ ${CHESTS[it.tier].name}</div>`);
    else if (it.type === 'opened') parts.push(`<div class="tt-title muted">${T('Geöffnete Truhe')}</div>`);
    else if (it.type === 'event') parts.push(`<div class="tt-title" style="color:${EVENTS[it.ev].color}">${it.used ? T`${EVENTS[it.ev].name} (erloschen)` : EVENTS[it.ev].name}</div>`);
    else if (it.type === 'gear') parts.push(itemTooltip(it.item));   // mit Vergleich zum angelegten Gegenstand
    else if (it.type === 'gold') parts.push(`<div class="tt-title" style="color:var(--gold)">${T`${it.amount} Gold`}</div>`);
    else if (it.type === 'cons') parts.push(`<div class="tt-title" style="color:${CONSUMABLES[it.id].color}">§ ${esc(CONSUMABLES[it.id].name)}</div><div class="tt-desc">${esc(CONSUMABLES[it.id].desc)}</div>`);
    else parts.push(`<div class="tt-title" style="color:${ITEMS[it.type].color}">${POTION_TYPES.includes(it.type) ? esc(potionName(it.type)) : ITEMS[it.type].name}</div>`);
  }
  if (r.map.tiles[idx(x, y)] === TILE.STAIRS) parts.push(`<div class="tt-title">${T('Treppe nach unten')}${r.stairsSealed ? ` <span class="down">${T('(versiegelt)')}</span>` : ''}</div>`);
  if (r.trial && r.trial.x === x && r.trial.y === y) parts.push(`<div class="tt-line muted">${T('Die Prüfung läuft …')}</div>`);
  return parts.join('');
}

// Kampflog mit Filter-Reitern (Seitenleiste: die neuesten Zeilen) – zum Zurückblättern das Log-Fenster [N] (openLog)
const LOG_FILTERS = {
  all: null,
  combat: ['hit', 'crit', 'bad', 'miss', 'kill', 'heal', 'yell'],
  loot: ['loot', 'r0', 'r1', 'r2', 'r3', 'r4', 'r5', 'r6'],
  events: ['epic', 'info', 'zone'],
};
const LogView = { filter: 'all' };
const LOG_TABS = [['all', 'Alles'], ['combat', 'Kampflog'], ['loot', 'Beute'], ['events', 'Ereignisse']];

function renderLog() {
  const f = LOG_FILTERS[LogView.filter], el = $('log');
  // Zu sehen sind so viele Zeilen, wie in die Seitenleiste passen (die neuesten unten)
  const lines = RUN.log.filter(l => !f || f.includes(l.cls)).slice(-40);
  // Filter auch per Tastatur: ⇧ + Protokoll-Taste schaltet weiter
  const fTip = Pad.on ? '' : ` data-tip="${esc(T`Filter: Klick oder ⇧+[${keyOf('log')}]`)}"`;
  const tabs = LOG_TABS
    .map(([id, name]) => `<span class="log-tab ${LogView.filter === id ? 'on' : ''}" data-log="${id}"${fTip}>${T(name)}</span>`).join('') +
    `<span class="log-tab log-toggle" data-log="window" data-tip="${esc(T('Log-Fenster öffnen') + (Pad.on || !keyOf('log') ? '' : ` [${keyOf('log')}]`))}">⤢</span>`;
  el.innerHTML = `<div class="log-tabs">${tabs}</div><div class="log-lines">` +
    lines.map(l => `<div class="l ${l.cls}">${esc(l.text)}</div>`).join('') + '</div>';
  const box = el.querySelector('.log-lines');
  box.scrollTop = box.scrollHeight;
}

// Nächster Filter (⇧ + Protokoll-Taste)
function cycleLogFilter() {
  const i = LOG_TABS.findIndex(t => t[0] === LogView.filter);
  LogView.filter = LOG_TABS[(i + 1) % LOG_TABS.length][0];
  renderLog();
  UI.info(T`Log: ${T(LOG_TABS.find(t => t[0] === LogView.filter)[1])}`);
}

// Effekte des Spielers neben der Minikarte, getrennt in Stärkungen und Schwächungen (wie die Buffleiste in WoW)
const BAD_EFFECT_TYPES = ['dot', 'slow', 'stun', 'fear', 'necrotic', 'chill', 'debuff'];
const isBadEffect = ef => BAD_EFFECT_TYPES.includes(ef.type);
function renderBuffs() {
  const p = RUN.player, el = $('buff-frame');
  const good = p.effects.filter(ef => !isBadEffect(ef)), bad = p.effects.filter(isBadEffect);
  el.classList.toggle('empty', !p.effects.length);
  el.innerHTML = p.effects.length ? `<div class="fx-row">${[...good, ...bad].map(ef => effChip(p, ef)).join('')}</div>` : '';
}

// Rechts unten: „In Sicht“ – alle sichtbaren Gegner nach Abstand (Klick wählt das Ziel) – und darunter die Ebene auf
// einen Blick (Quest, Truhen, Schlüssel, Treppe, Boss). Beute steht im Log (Reiter „Beute“).
const SIGHT_MAX = 8;
function renderSight() {
  const r = RUN, p = r.player;
  const vis = visibleEnemies().sort((a, b) => cheb(a, p) - cheb(b, p));
  const row = e => {
    const pct = Math.round(clamp(e.hp / e.maxHp, 0, 1) * 100);
    const k = enemyKind(e), tag = k ? `<span class="sg-tag ${k[0]}">${k[1]}</span>` : '';
    const state = e.aware ? '<b class="sg-aware">!</b>' : '';
    return `<div class="sg-row ${e === r.target ? 'on' : ''} ${e.aware ? 'aware' : ''} ${e.elite ? 'elite' : ''}" data-sight="${e.id}" data-tip="${esc(enemyTipHtml(e) +
        `<div class="tt-click">${T('Klick: als Ziel wählen')}</div>`)}">` +
      `<b class="sg-gl" style="color:${e.color}">${esc(e.glyph)}</b>` +
      `<small class="sg-lvl">${levelTag(e)}</small><span class="sg-name ${e.aware ? 'hostile' : 'neutral'}">${esc(e.name)}</span>${tag}${state}` +
      `<span class="sg-hp"><i style="width:${pct}%"></i></span><small class="sg-dist">${cheb(e, p)}</small></div>`;
  };
  const list = vis.length
    ? vis.slice(0, SIGHT_MAX).map(row).join('') + (vis.length > SIGHT_MAX ? `<div class="sg-more">${T`+${vis.length - SIGHT_MAX} weitere`}</div>` : '')
    : `<div class="sg-none">${T('Keine Gegner in Sicht.')}</div>`;
  $('sight-list').innerHTML = `<div class="sg-head">${T('In Sicht')}${vis.length ? ` <small>${vis.length}</small>` : ''}</div><div class="sg-list">${list}</div>`;
  kbdifyEl($('sight-list'));

  // Ebene: nur Bekanntes (entdeckte Truhen, gefundene Treppe) – nichts verraten, was man noch nicht gesehen hat
  const known = it => r.explored[idx(it.x, it.y)];
  const chests = r.items.filter(it => (it.type === 'chest' || it.type === 'opened') && known(it));
  const opened = chests.filter(it => it.type === 'opened').length;
  const st = r.map.stairs, stairsKnown = r.explored[idx(st.x, st.y)] >= 1;
  const q = r.floor && r.floor.quest;
  const cell = (label, val, cls = '', tip = '') => `<span class="fl-cell ${cls}"${tip ? ` data-tip="${esc(tip)}"` : ''}><small>${label}</small><b>${val}</b></span>`;
  const cells = [
    q ? cell(T('Quest'), q.done ? '✓' : questFailed(q) ? '✗' : q.id === 'speed' ? Math.max(0, q.need - (r.turn - r.floor.turn0)) : `${q.have}/${q.need}`,
      `fl-quest ${q.done ? 'up' : questFailed(q) ? 'down' : ''}`, `<div class="tt-title">${esc(FLOOR_QUESTS[q.id].name)}</div><div class="tt-desc">${esc(questText(q))}.</div>` +
      `<div class="tt-line">${T`Belohnung: ${questReward().gold} Gold, ${questReward().xp} EP`}</div>`) : '',
    parLeft() !== null ? cell(T('Zeit'), parLeft() >= 0 ? parLeft() : '✗', parLeft() >= 0 ? '' : 'down',
      `<div class="tt-title">${T('Zeitvorgabe')}</div><div class="tt-desc">${esc(parLeft() >= 0
        ? T`Nehmt die Treppe in den nächsten ${parLeft()} Runden: Auf der nächsten Ebene wartet eine Truhe des Herausforderers (ein besserer Gegenstand, kein Gold).`
        : T('Die Zeit ist abgelaufen – auf dieser Ebene gibt es keine Truhe des Herausforderers mehr.'))}</div>`) : '',
    cell(T('Truhen'), chests.length ? `${opened}/${chests.length}` : '–', chests.length && opened === chests.length ? 'up' : '', T('Geöffnete von den bisher entdeckten Truhen.')),
    r.floor && (r.floor.key || r.items.some(it => it.type === 'chest' && it.locked && known(it)))
      ? cell(T('Schlüssel'), r.floor.key ? '✓' : '✗', r.floor.key ? 'up' : 'down', r.floor.key ? T('Ihr habt den Schlüssel der Schatztruhe.') : T('Den Schlüssel trägt ein Elite-Gegner dieser Ebene.')) : '',
    cell(T('Treppe'), !stairsKnown ? '?' : r.stairsSealed ? '✗' : '✓', !stairsKnown ? '' : r.stairsSealed ? 'down' : 'up',
      !stairsKnown ? T('Noch nicht gefunden.') : r.stairsSealed ? T`Versiegelt – besiegt ${r.bossName}.` : T`Gefunden – [${keyOf('stairs')}] läuft hin.`),
  ].filter(Boolean).join('');
  $('floor-info').innerHTML = `<div class="sg-head">${T('Diese Ebene')}</div><div class="fl-row">${cells}</div>`; kbdifyEl($('floor-info'));
}

// Tastenangaben einheitlich als Kästchen: „[T]“ im Text (Hinweise, Tooltips) → <kbd>T</kbd> – nur in Textknoten
// (nie in Attributen) und nur, wenn der Inhalt eine Tastenbeschriftung ist: „[Schwert]“ bleibt ein Gegenstandsname
function kbdifyEl(el) {
  if (!el) return el;
  const keys = new Set([...Object.keys(KEY_DEFAULTS).map(keyOf), '⇧', 'Esc', 'Enter', 'Tab'].filter(Boolean));
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), nodes = [];
  while (walk.nextNode()) if (/\[[^\[\]]{1,12}\]/.test(walk.currentNode.nodeValue)) nodes.push(walk.currentNode);
  for (const n of nodes) {
    const parts = n.nodeValue.split(/(\[[^\[\]]{1,12}\])/);
    if (!parts.some(t => keys.has(t.slice(1, -1)) && t[0] === '[')) continue;
    const frag = document.createDocumentFragment();
    for (const t of parts) {
      if (t[0] === '[' && t.endsWith(']') && keys.has(t.slice(1, -1))) { const k = document.createElement('kbd'); k.textContent = t.slice(1, -1); frag.append(k); }
      else if (t) frag.append(t);
    }
    n.replaceWith(frag);
  }
  return el;
}

// Zweck einer Person in Kurzform (Hinweis und Karten-Tooltip) – nur Verben
const npcPurpose = npc => ({ prisoner: T('hineinlaufen zum Befreien'), merchant: T('kaufen und verkaufen'),
  artisan: T('herstellen, aufwerten, verzaubern, Edelsteine, Alchemie'),
  fisher: T('Truhen angeln'), tavern: RUN.ally && RUN.ally.escort && RUN.ally.hp > 0 ? T('hier den Gefangenen abliefern') : T('essen, ruhen, Gefährten anwerben') }[npc.role] || '');

// Tooltip eines Gegners bzw. Begleiters – derselbe auf der Karte und in „In Sicht“: Name (Farbe nach bemerkt/unbemerkt),
// Etikett, Werte, Elite-Eigenschaften, Benannt-Zeile, Schlüssel, Eigenheiten
function enemyTipHtml(e) {
  const cls = e.faction === 'hero' ? 'up' : e.aware ? 'hostile' : 'neutral', k = enemyKind(e);
  let h = `<div class="tt-title ${cls}">${esc(e.name)}${k ? ` <span class="sg-tag ${k[0]}">${k[1]}</span>` : ''}</div>` +
    `<div class="tt-line">${e.faction === 'enemy' ? T`Stufe ${levelTag(e)}` + ' · ' : ''}${T`Gesundheit ${e.hp} / ${e.maxHp} · Angriff ${e.atk[0]}–${e.atk[1]}`}</div>`;
  if (e.elite) h += `<div class="tt-line elite-c">${e.elite.map(id => ELITE_AFFIXES[id].name).join(', ')}</div>`;
  if (e.rare) h += `<div class="tt-line rare-c">${T`${e.data.name} · bessere Beute`}</div>`;
  if (e.key) h += `<div class="tt-line gold">${T('Trägt einen Schlüssel')}</div>`;
  if (e.faction === 'enemy') { const tr = monsterTraits(e); if (tr.length) h += `<div class="tt-line muted">${tr.join(' · ')}</div>`; }
  return h;
}

// Art eines besonderen Gegners – überall dieselben Etiketten (Zielfenster, Sichtliste, Tooltip): [CSS-Klasse, Text]
const enemyKind = e => (e.boss ? ['boss', T('Boss')] : e.miniboss ? ['boss', T('Mini-Boss')] : e.elite ? ['elite', T('Elite')] : e.rare ? ['rare', T('Rar')] : null);

function renderHint() {
  const r = RUN, p = r.player, hints = [];
  if (r.floor && r.floor.ring) hints.push(`<span class="down">${outsideRing(p.x, p.y) ? T('⚠ Ihr steht außerhalb des Kreises – zurück ins Helle!') : T('Die Leere zieht sich zusammen – bleibt im hellen Kreis.')}</span>`);
  if (r.entities.some(e => e.telegraph && e.telegraph.name)) hints.push(`<span class="down">${T('⚠ Blick! Geht hinter einer Säule in Deckung.')}</span>`);
  else if (r.entities.some(e => e.telegraph)) hints.push(`<span class="down">${(r.entities.some(e => e.telegraph && e.boss) ? T('⚠ Ein Boss holt aus – verlasst die roten Felder!') : T('⚠ Ein Mini-Boss holt aus – verlasst die roten Felder!'))}</span>`);
  { const w = r.entities.find(e => e.wardFor && e.hp > 0 && canSee(e)); if (w) hints.push(`<span class="down">${T`⛨ Besiegt zuerst ${w.name} – der Boss ist geschützt!`}</span>`); }
  if (r.entities.some(e => e.primed && canSee(e))) hints.push(`<span class="down">${T('⚠ Etwas schwillt an – Abstand halten!')}</span>`);
  // Anzeichen versteckter Dinge stehen weit oben – sonst verdrängen sie Truhen- und Personenhinweise
  if (secretNearby()) hints.push(T('Ein kühler Luftzug … Wartet hier einen Moment, um die Wände abzusuchen.'));
  if (trapNearby()) hints.push(T('Etwas am Boden wirkt verdächtig – wartet, um es abzusuchen.'));
  const npc = r.entities.find(e => e.kind === 'npc' && isVisible(e.x, e.y));
  // Person in Sicht: Zeichen, Farbe und Name aus den Personendaten, dazu ein kurzer Zweck
  if (npc) {
    const t = NPC_TYPES[npc.role] || { glyph: npc.glyph, color: npc.color, name: npc.name };
    const what = npcPurpose(npc);
    hints.push(`<b style="color:${t.color}">${esc(t.glyph)}</b> ${esc(npc.role === 'prisoner' ? npc.name : npcLabel(npc))}${what ? ' – ' + what : ''}`);
  }
  const ev = r.items.find(it => it.type === 'event' && !it.used && isVisible(it.x, it.y));
  if (ev) hints.push(`<span style="color:${EVENTS[ev.ev].color}">${EVENTS[ev.ev].glyph} ${EVENTS[ev.ev].name}</span> ${T('in Sicht – darauftreten.')}`);
  // Zonen-Objekte (zones.js): Lava unter den Füßen, Erzader bzw. Leerenriss in Sicht
  if (isLava(p.x, p.y)) hints.push(`<span class="down">${T`Ihr steht in Lava! ${lavaDamage()} Schaden pro Runde.`}</span>`);
  const zo = r.items.find(it => (it.type === 'ore' || it.type === 'rift') && isVisible(it.x, it.y));
  if (zo) hints.push(zo.type === 'ore' ? `<span style="color:var(--gold)">% ${T('Erzader')}</span> – ${T('Abbauen bringt Gold, der Lärm lockt Gegner an.')}`
    : `<span style="color:#ff3cff">∩ ${T('Leerenriss')}</span> – ${zo.open ? T('offen: besiegt seine Gegner, dann schließt er sich zu einer Truhe.') : T('betretet Ihr seinen Raum, brechen Gegner hervor.')}`);
  // Besonderer Raum, in dem Ihr steht – und sichtbare Glühkappen (bekannte Farben mit ihrer Wirkung)
  const rk = roomKindAt(p.x, p.y);
  if (rk) hints.push(`${T('Raum:')} <span style="color:${ROOM_TYPES[rk].color}">${esc(ROOM_TYPES[rk].name)}</span>${rk === 'flooded' ? ' – ' + T('im Wasser verlangsamt') : ''}`);
  const sh = r.items.find(it => it.type === 'shroom' && isVisible(it.x, it.y));
  if (sh) { const F = shroomKnown(sh.color);
    hints.push(`<span style="color:${shroomColor(sh.color)}">♣ ${esc(shroomName(sh.color))}</span> – ${F ? esc(T(F.name)) : T('Wirkung unbekannt')}`); }
  const here = r.items.find(it => it.type === 'gear' && it.x === p.x && it.y === p.y);
  const chest = r.items.find(it => it.type === 'chest' && isVisible(it.x, it.y));
  if (chest) hints.push(`<span style="color:${CHESTS[chest.tier].color}">■ ${CHESTS[chest.tier].name}</span> ${T('in Sicht – darauftreten.')}`);
  if (here) hints.push(`${T('Hier liegt:')} <span style="color:${RARITIES[here.item.rarity].color}">[${esc(here.item.name)}]</span>`);
  if (tileAt(p.x, p.y) === TILE.STAIRS) hints.push(r.stairsSealed ? T`Versiegelt – besiegt ${r.bossName}.` : T`<b>[${keyOf('stairs')}]</b> oder Klick auf Euch: Treppe hinabsteigen`);
  if (p.hp < p.maxHp * LOW_HP) hints.push(p.potions.heal ? T`Wenig Gesundheit! <b>[${keyOf('heal')}]</b> Heiltrank` : T('Wenig Gesundheit! Zieht Euch zurück.'));
  // Nur echte Hinweise – sie stehen hervorgehoben über „In Sicht“ (höchstens drei)
  $('hint-frame').innerHTML = hints.slice(0, 3).map(h => `<div>${h}</div>`).join(''); kbdifyEl($('hint-frame'));
  $('hint-frame').style.display = hints.length ? '' : 'none';
}

let msgTimer = null, bannerTimer = null, lootTimer = null, achvTimer = null, questTimer = null, toastTimer = null;

// HUD-Bereiche werden nach jedem Zug neu aufgebaut – unveränderten Inhalt nicht erneut ins DOM schreiben (spart Layout-Arbeit;
// Tooltips und Hervorhebungen über unveränderten Bereichen bleiben einfach stehen). Ein eigener innerHTML-Setter je Element
// überspringt identische Zuweisungen – die Render-Funktionen bleiben unverändert.
const HUD_IDS = ['topbar', 'player-frame', 'pet-frame', 'target-frame', 'actionbar', 'log', 'buff-frame', 'sight-list', 'floor-info', 'hint-frame'];
const INNER_HTML = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
function skipSameHtml(el) {
  if (!el || el.hasOwnProperty('innerHTML')) return;
  let last = null;
  Object.defineProperty(el, 'innerHTML', { configurable: true,
    get() { return INNER_HTML.get.call(this); },
    set(v) { v = String(v); if (v === last) return; last = v; INNER_HTML.set.call(this, v); } });
}
// Upgrade in den Taschen? Einmal je Aktualisierung (Aktionsleiste und Hinweise fragen beide; der Vergleich ist teuer)
let hudBagUp = null;
const bagHasUpgrade = p => (hudBagUp !== null ? hudBagUp : p.bag.some(isUpgrade));

const UI = {
  // Karte wackelt kurz (großer Schaden) – in den Einstellungen abschaltbar
  shake() {
    if (!Settings.shake) return;
    const el = document.querySelector('.map-wrap');
    if (!el) return;
    el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
  },
  refresh() {
    if (!RUN) return;
    for (const id of HUD_IDS) skipSameHtml($(id));
    hudBagUp = RUN.player.bag.some(isUpgrade);
    try {
      renderTopbar(); renderPlayerFrame(); renderPetFrame(); renderTargetFrame();
      renderActionBar(); renderLog(); renderBuffs(); renderSight();
      Tutorial.check();
      renderHint();   // nach dem Tutorial: solange ein Hinweis auf der Karte steht, schweigt die Hinweisbox
    } finally { hudBagUp = null; }
    RUN.dirty = true;
  },
  // Kurze Meldung über der Karte: rot für Fehler, grün (info) für Erledigtes
  info(text) { UI.error(text, true); },
  error(text, ok = false) {
    // Im Spiel ohne Fenster über der Karte, sonst (Hauptmenü, Assistent, offenes Fenster) als eigene Meldung über allem
    let el = $('map-msg');
    if (G.screen !== 'game' || G.overlay) {
      el = $('ui-toast');
      if (!el) { el = document.createElement('div'); el.id = 'ui-toast'; el.className = 'map-msg ui-toast'; document.body.appendChild(el); }
    }
    el.textContent = text;
    el.classList.toggle('ok', ok);
    if (!ok && G.screen === 'game') Sound.play('error');   // kurzer Fehlerton (z. B. „Nicht genug Mana“)
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => el.classList.remove('show'), 1600);
  },
  banner(title, sub) {
    const el = $('map-banner');
    el.innerHTML = `<div class="b-title">${esc(title)}</div><div class="b-sub">${esc(sub)}</div>`;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => el.classList.remove('show'), 2400);
  },
  // Beute-Fenster (wie ein Loot-Fenster) unten rechts auf der Karte
  lootToast(title, color, lines) {
    const el = $('map-loot');
    el.innerHTML = `<div class="lt-title" style="color:${color}">${esc(title)}</div>` +
      lines.map(l => `<div style="color:${l.color}">${esc(l.text)}</div>`).join('');
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(lootTimer);
    lootTimer = setTimeout(() => el.classList.remove('show'), 3500);
  },
  // Erfolgs-Einblendung oben auf der Karte
  achievement(a) {
    const el = $('map-achv');
    el.innerHTML = `<div class="ac-head">${T('Erfolg errungen!')}</div><div class="ac-name">${esc(a.name)}</div><div class="ac-sub">${esc(a.desc)} · ${T`+${a.fame} Ruhm`}${a.title ? ' · ' + T`Titel „${esc(a.title)}“` : ''}</div>`;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(achvTimer);
    achvTimer = setTimeout(() => el.classList.remove('show'), 4200);
  },
  // Neue Quest auf der Ebene: großes Banner in der Bildmitte (wie die Prüfung), nach dem Ebenen-Banner; verschwindet von selbst
  questStart(q) {
    const r = RUN;
    setTimeout(() => {
      if (RUN !== r || !r.floor || r.floor.quest !== q || r.over) return;
      const el = $('map-quest'), rw = questReward();
      el.innerHTML = `<div class="b-title">${T('Neue Quest')}: ${esc(FLOOR_QUESTS[q.id].name)}</div>` +
        `<div class="b-sub">${esc(questText(q))}.</div><div class="b-reward">${T`Belohnung: ${rw.gold} Gold, ${rw.xp} EP`}</div>`;
      el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
      clearTimeout(questTimer);
      questTimer = setTimeout(() => el.classList.remove('show'), 5200);
      Sound.play('quest');
    }, 2600);
  },
  // Rückmeldung nach der Talent- bzw. Spezialisierungswahl: kurze Einblendung oben auf der Karte
  talentToast(t, rank, head = T('Talent erlernt')) {
    UI.toast(head, esc(t.name) + (rank && t.max > 1 ? ` <small>${T`Rang ${rank}`}</small>` : ''), esc(rank > 1 ? talentTotal(t, rank) : t.desc));
  },
  // Allgemeine Einblendung oben auf der Karte (Ergebnis eines Ereignisses, Talent …); name/sub als HTML, color: Rahmen und Name
  toast(head, name, sub = '', color = '') {
    const el = $('map-toast');
    el.innerHTML = `<div class="ac-head">${esc(head)}</div><div class="ac-name"${color ? ` style="color:${color}"` : ''}>${name}</div>${sub ? `<div class="ac-sub">${sub}</div>` : ''}`;
    el.style.borderColor = color || '';
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
  },
  // werden von den Fenster-Dateien (ui-*.js) mit den Overlays belegt
  showDeath: () => {},
  offerTalent: () => {},
  offerPact: () => {},
  checkPending: () => {},
  openShop: () => {},
  openEvent: () => {},
};
