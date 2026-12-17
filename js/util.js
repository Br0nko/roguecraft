'use strict';
// Kleine Helfer: Seeded RNG, Geometrie, Escaping.

// Spielversion (Hauptmenü → Über das Spiel; CHANGELOG.md) – bei einer neuen Fassung auch CACHE in sw.js erhöhen
const GAME_VERSION = '1.0.2', GAME_DATE = '2026-12-06';

// Dev-Modus (siehe dev.js): hier definiert, weil schon Meta, Kompendium & Co. beim Laden darauf prüfen.
// on: Dev-Modus aktiv (nichts wird gespeichert; Einstieg: Strg+Shift+D im Hauptmenü) · god: unverwundbar
// depth/level: Start-Ebene und -Stufe der Testkammer · pick: letzte Auswahl (Schnellstart) · last: zuletzt ausgelöste Panel-Aktion (F10)
// hints: Hinweise im Dev-Lauf · snap: Speicherstand beim Betreten (Speicher-Wächter) · settings: Einstellungen beim Betreten
const DEV_STATE = { on: false, god: false, depth: 5, level: 1, tab: 'hero', spawn: 'normal', affix: null,
  pick: null, last: null, hints: false, snap: null, settings: null };

// Alle Schlüssel im Browser-Speicher an einer Stelle. Export, Import und „Alles zurücksetzen“ erfassen alles mit STORE_PREFIX.
const STORE_PREFIX = 'roguecraft.';
const STORE_KEYS = {
  save: STORE_PREFIX + 'save',           // laufender Run (save.js) – bei Ladefehlern zusätzlich '.bak'
  meta: STORE_PREFIX + 'meta',           // Fortschritt über alle Runs: Ruhm, Vermächtnis, Erfolge (meta.js)
  codex: STORE_PREFIX + 'codex',         // Kompendium und besondere Funde (codex.js)
  history: STORE_PREFIX + 'history',     // Verlauf der Runs (history.js)
  settings: STORE_PREFIX + 'settings',   // Einstellungen (i18n.js) – bleibt beim Zurücksetzen erhalten
  tips: STORE_PREFIX + 'tips',           // Tipps und Tutorial (tutorial.js)
  oldPick: STORE_PREFIX + 'pick',        // früher: letzte Abenteuer-Auswahl – wird beim Start entfernt
};

// Speichern mit Rückmeldung: Ist der Browser-Speicher voll oder gesperrt, erscheint einmal eine Warnung –
// statt dass Fortschritt still verloren geht. true = gespeichert
let storageWarned = false;
function safeSet(key, val) {
  try { localStorage.setItem(key, val); return true; } catch {
    if (!storageWarned) { storageWarned = true; setTimeout(() => { try { UI.error(T('Speichern nicht möglich – der Browser-Speicher ist voll oder gesperrt.')); } catch { /* noch keine Oberfläche */ } }, 0); }
    return false;
  }
}

// Gespeicherte Daten lesen (null = nichts gespeichert). Ist ein Eintrag beschädigt (kein gültiges JSON oder falsche Form),
// wird sein Rohtext als '<Schlüssel>.bak' gesichert und beim Start gemeldet (STORE_DAMAGED) – statt dass ihn der nächste
// Speichervorgang still überschreibt (Ruhm, Vermächtnis). Dev-Modus: nichts sichern.
const STORE_DAMAGED = [];
function loadStore(key, isValid = d => typeof d === 'object') {
  let raw = null;
  try { raw = localStorage.getItem(key); } catch { return null; }
  if (raw === null) return null;
  let d;
  try { d = JSON.parse(raw); } catch { d = undefined; }
  if (d === null || (d !== undefined && isValid(d))) return d;
  if (!DEV_STATE.on) { safeSet(key + '.bak', raw); if (!STORE_DAMAGED.includes(key)) STORE_DAMAGED.push(key); }
  return null;
}

// Fehler beim Laden der Skripte (bevor das Spiel steht): schlichte Meldung statt eines leeren Bildschirms.
// Danach übernimmt der Fehlerhinweis in input.js (BOOTED).
let BOOTED = false;
window.addEventListener('error', e => {
  if (BOOTED || document.getElementById('boot-error')) return;
  const box = document.createElement('pre');
  box.id = 'boot-error';
  box.style.cssText = 'position:fixed;inset:20px;z-index:9999;margin:0;padding:16px;overflow:auto;white-space:pre-wrap;background:#1a120a;color:#f0e0c0;border:2px solid #a33;font:14px monospace';
  box.textContent = 'Das Spiel konnte nicht starten. Euer Fortschritt bleibt gespeichert – bitte die Seite neu laden.\n' +
    'The game failed to start. Your progress is still saved – please reload the page.\n\n' +
    String((e.error && e.error.stack) || e.message || e);
  document.body.appendChild(box);
});

function makeRng(seed) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    getState: () => s,
    setState: v => { s = v >>> 0; },
    int: (a, b) => a + Math.floor(next() * (b - a + 1)),
    pick: arr => arr[Math.floor(next() * arr.length)],
    chance: p => next() < p,
    weighted(arr, weightOf) {
      const total = arr.reduce((sum, x) => sum + weightOf(x), 0);
      let r = next() * total;
      for (const x of arr) { r -= weightOf(x); if (r < 0) return x; }
      return arr[arr.length - 1];
    },
  };
}

function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// Ziffer einer Taste (Ziffernreihe oder Ziffernblock) von 1 bis max – sonst 0
const digitOf = (code, max = 9) => { const m = /^(?:Digit|Numpad)([1-9])$/.exec(code); return m && Number(m[1]) <= max ? Number(m[1]) : 0; };

const DIRS8 = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];

const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Bresenham-Linie inkl. Start- und Endpunkt
function lineCells(x0, y0, x1, y1) {
  const cells = [];
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    cells.push({ x: x0, y: y0 });
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
  return cells;
}

function esc(s) {
  return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

const $ = id => document.getElementById(id);
