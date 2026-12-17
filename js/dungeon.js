'use strict';
// Dungeon-Generator: Räume + Gänge, je nach Zone mit eigener Gestalt:
//   Minen und Eishöhlen (cave): unregelmäßige Höhlenräume, leicht gewundene Gänge
//   Aschegrüfte (hall): symmetrische Hallen mit ungeraden Maßen und Säulenreihen, gerade Gänge
//   übrige Zonen: rechteckige Räume, L-förmige Gänge
// Räume behalten immer ihre Begrenzung { x, y, w, h } – Platzierungen (freeInRoom) funktionieren überall gleich.

const TILE = { WALL: 0, FLOOR: 1, STAIRS: 2 };
const ZONE_SHAPE = { mines: 'cave', ice: 'cave', crypts: 'hall' };

const roomCenter = r => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });

function generateDungeon(w, h, rng, zoneId = '') {
  const shape = ZONE_SHAPE[zoneId] || 'rooms';
  const tiles = new Uint8Array(w * h);
  const rooms = [];
  const hallSizes = [[7, 5], [9, 5], [9, 7], [11, 7], [7, 7]];
  for (let tries = 0; tries < 400 && rooms.length < 11; tries++) {
    const [rw, rh] = shape === 'hall' ? rng.pick(hallSizes) : shape === 'cave' ? [rng.int(6, 12), rng.int(5, 8)] : [rng.int(5, 11), rng.int(4, 7)];
    const x = rng.int(1, w - rw - 1), y = rng.int(1, h - rh - 1);
    const overlaps = rooms.some(o => x - 2 < o.x + o.w && x + rw + 2 > o.x && y - 2 < o.y + o.h && y + rh + 2 > o.y);
    if (!overlaps) rooms.push({ x, y, w: rw, h: rh });
  }
  if (rooms.length < 4) return generateDungeon(w, h, rng, zoneId);

  // Von links nach rechts sortiert: erster Raum = Start, letzter = Treppe
  rooms.sort((a, b) => a.x - b.x);
  const set = (x, y, v) => { if (x > 0 && y > 0 && x < w - 1 && y < h - 1) tiles[y * w + x] = v; };
  for (const r of rooms) {
    if (shape === 'cave') carveCave(r, tiles, w, rng, set);
    else for (let yy = r.y; yy < r.y + r.h; yy++) for (let xx = r.x; xx < r.x + r.w; xx++) tiles[yy * w + xx] = TILE.FLOOR;
    // Hallen: Säulenreihen in großen Räumen – Mittelzeile und -spalte bleiben frei (dort enden die Gänge)
    if (shape === 'hall' && r.w >= 9 && r.h >= 7) {
      const c = roomCenter(r);
      for (let yy = r.y + 2; yy <= r.y + r.h - 3; yy += 2) for (let xx = r.x + 2; xx <= r.x + r.w - 3; xx += 2)
        if (xx !== c.x && yy !== c.y) tiles[yy * w + xx] = TILE.WALL;
    }
  }

  const carveH = (x1, x2, y) => { for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) tiles[y * w + x] = TILE.FLOOR; };
  const carveV = (y1, y2, x) => { for (let y = Math.min(y1, y2); y <= Math.max(y1, y2); y++) tiles[y * w + x] = TILE.FLOOR; };
  // Höhlen: gewundener Gang – Schritt für Schritt aufs Ziel zu, manchmal ein Schlenker zur Seite
  const carveWinding = (a, b) => {
    let x = a.x, y = a.y;
    for (let guard = 0; guard < 400 && (x !== b.x || y !== b.y); guard++) {
      set(x, y, TILE.FLOOR);
      const dx = Math.sign(b.x - x), dy = Math.sign(b.y - y);
      if (rng.chance(0.2)) { if (dx) y = clamp(y + (rng.chance(0.5) ? 1 : -1), 1, h - 2); else x = clamp(x + (rng.chance(0.5) ? 1 : -1), 1, w - 2); }
      else if (dx && (!dy || rng.chance(0.5))) x += dx; else y += dy;
    }
    set(b.x, b.y, TILE.FLOOR);
  };
  const connect = (ra, rb) => {
    const a = roomCenter(ra), b = roomCenter(rb);
    if (shape === 'cave') return carveWinding(a, b);
    if (rng.chance(0.5)) { carveH(a.x, b.x, a.y); carveV(a.y, b.y, b.x); }
    else { carveV(a.y, b.y, a.x); carveH(a.x, b.x, b.y); }
  };
  for (let i = 1; i < rooms.length; i++) connect(rooms[i - 1], rooms[i]);
  // Ein paar Extra-Verbindungen für Schleifen (Kiting, Flucht)
  for (let k = 0; k < 3; k++) connect(rng.pick(rooms), rng.pick(rooms));

  // Abgeschnittene Bodenstücke (Höhlenränder) zu Fels machen – sonst läge dort Unerreichbares
  pruneUnreachable(tiles, w, h, roomCenter(rooms[0]));
  if (rooms.some(r => { const c = roomCenter(r); return tiles[c.y * w + c.x] !== TILE.FLOOR; })) return generateDungeon(w, h, rng, zoneId);
  return { w, h, tiles, rooms, stairs: null };
}

// Höhlenraum: verrauschte Ellipse in der Raumgrenze, zweimal geglättet; die Mitte (Kreuz) ist immer Boden
function carveCave(r, tiles, w, rng, set) {
  const c = roomCenter(r), local = [];
  for (let yy = r.y; yy < r.y + r.h; yy++) for (let xx = r.x; xx < r.x + r.w; xx++) {
    const dx = (xx - c.x) / (r.w / 2), dy = (yy - c.y) / (r.h / 2);
    local.push(dx * dx + dy * dy < 0.75 + rng.next() * 0.55 ? 1 : 0);
  }
  const at = (xx, yy) => (xx < r.x || yy < r.y || xx >= r.x + r.w || yy >= r.y + r.h ? 0 : local[(yy - r.y) * r.w + (xx - r.x)]);
  for (let pass = 0; pass < 2; pass++) {
    const next = local.slice();
    for (let yy = r.y; yy < r.y + r.h; yy++) for (let xx = r.x; xx < r.x + r.w; xx++) {
      let n = 0;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) n += at(xx + ox, yy + oy);
      next[(yy - r.y) * r.w + (xx - r.x)] = n >= 5 ? 1 : 0;
    }
    local.splice(0, local.length, ...next);
  }
  for (let yy = r.y; yy < r.y + r.h; yy++) for (let xx = r.x; xx < r.x + r.w; xx++) if (at(xx, yy)) set(xx, yy, TILE.FLOOR);
  for (const [ox, oy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) set(c.x + ox, c.y + oy, TILE.FLOOR);
  // Zellen der Höhle (Feldindizes) – „im Raum“ heißt hier: in der Blase, nicht nur im Rechteck (Gänge zählen nicht dazu)
  r.cells = [];
  for (let yy = r.y; yy < r.y + r.h; yy++) for (let xx = r.x; xx < r.x + r.w; xx++)
    if (at(xx, yy) || (Math.abs(xx - c.x) + Math.abs(yy - c.y) <= 1)) r.cells.push(yy * w + xx);
}
// Liegt (x, y) im Raum? Rechteck – bei Höhlen nur die eigenen Zellen
const inRoomCell = (o, x, y) => x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h && (!o.cells || o.cells.includes(y * MAP_W + x));

function pruneUnreachable(tiles, w, h, start) {
  const seen = new Uint8Array(w * h), q = [start.y * w + start.x];
  seen[q[0]] = 1;
  for (let i = 0; i < q.length; i++) {
    const c = q[i], cx = c % w, cy = (c / w) | 0;
    for (const [dx, dy] of DIRS8) {
      const n = (cy + dy) * w + (cx + dx);
      if (cx + dx < 0 || cy + dy < 0 || cx + dx >= w || cy + dy >= h || seen[n] || tiles[n] === TILE.WALL) continue;
      seen[n] = 1; q.push(n);
    }
  }
  for (let i = 0; i < tiles.length; i++) if (tiles[i] !== TILE.WALL && !seen[i]) tiles[i] = TILE.WALL;
}
