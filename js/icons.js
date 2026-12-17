'use strict';
// Symbole für Fähigkeiten, Tränke, Schriftrollen, Elixiere und die Knöpfe der Aktionsleiste.
// Gezeichnet als SVG (32×32) in der Farbe ihrer Schule: Feuer, Frost, Arkan, Schatten, Heilig, Natur, Physisch.
// c: Farbe des Symbols und des Hintergrund-Leuchtens · d: Inhalt des SVG (stroke = currentColor, sofern nicht anders angegeben)

const SCHOOL = {
  phys: '#d8d4c8', fire: '#ff8a30', frost: '#8fd8ff', arcane: '#d090ff', shadow: '#a070ff',
  holy: '#ffe080', nature: '#9be060', blood: '#ff5050', gold: '#ffd100',
};

// Grundformen
const FLASK = 'M13 4h6M14 4v7C9 13 7 16 7 20c0 5 4 8 9 8s9-3 9-8c0-4-2-7-7-9V4';
const FLASK_FILL = 'M8.2 19h15.6c.3 4-3 7.6-7.8 7.6S7.9 23 8.2 19z';
const ELIXIR = 'M14 3h4M14.5 3v8L8 25c-.6 1.4.3 3 2 3h12c1.7 0 2.6-1.6 2-3l-6.5-14V3';
const ELIXIR_FILL = 'M11 20h10l3 6.2c.3.8-.2 1.3-1 1.3H9c-.8 0-1.3-.5-1-1.3z';
const SCROLL = 'M9 6h15c2 0 3 1.2 3 3s-1 3-3 3H23v12c0 2-1.4 3-3 3H8c-2 0-3-1.3-3-3s1-3 3-3h1V6zM9 6c-2 0-3 1.2-3 3s1 3 3 3M9 24h11';

const ICONS = {
  // ---------- Krieger ----------
  heroic: { c: SCHOOL.phys, d:
    '<path d="M24 4h4v4L13 23l-4-4z" fill="currentColor" fill-opacity=".25"/><path d="M24 4h4v4L13 23l-4-4z"/>' +
    '<path d="M7 17l8 8M10 22l-5 5"/><path d="M4 9c5-6 13-7 19-3" stroke="#ff5040" stroke-width="2"/>' },
  thunder: { c: '#ffe14a', d:
    '<path d="M18 2L9 17h7l-3 12 10-16h-7l3-11z" fill="currentColor" fill-opacity=".35"/>' +
    '<path d="M18 2L9 17h7l-3 12 10-16h-7l3-11z"/><path d="M3 27c3-2 6-2 8 0M21 27c2-2 5-2 8 0" stroke="#8fd8ff"/>' },
  charge: { c: '#ff9040', d:
    '<path d="M6 16h17M18 9l8 7-8 7"/><path d="M3 9h9M3 23h9M6 12.5h5M6 19.5h5" stroke-opacity=".6"/>' },
  shieldwall: { c: SCHOOL.phys, d:
    '<path d="M16 3l10 4v8c0 7-5 11-10 14C11 26 6 22 6 15V7z" fill="currentColor" fill-opacity=".2"/>' +
    '<path d="M16 3l10 4v8c0 7-5 11-10 14C11 26 6 22 6 15V7z"/><path d="M16 7v18M10 13h12" stroke="#ffd100"/>' },
  // ---------- Magier ----------
  fireball: { c: SCHOOL.fire, d:
    '<path d="M16 29c-6 0-10-4-9-10 1-4 4-6 4-11 3 2 4 5 4 7 2-3 4-7 3-12 5 4 8 10 7 16-1 6-4 10-9 10z" fill="currentColor" fill-opacity=".3"/>' +
    '<path d="M16 29c-6 0-10-4-9-10 1-4 4-6 4-11 3 2 4 5 4 7 2-3 4-7 3-12 5 4 8 10 7 16-1 6-4 10-9 10z"/>' +
    '<path d="M16 26c-3 0-4-2-4-4 0-3 3-4 3-7 2 2 5 4 5 7s-2 4-4 4z" fill="#ffe14a" stroke="#ffe14a"/>' },
  frostnova: { c: SCHOOL.frost, d:
    '<path d="M16 3v26M4.7 9.5l22.6 13M4.7 22.5l22.6-13"/>' +
    '<path d="M13 5l3 3 3-3M13 27l3-3 3 3M5 13l4-1-1-4M27 19l-4 1 1 4M5 19l4 1-1 4M27 13l-4-1 1-4"/>' +
    '<circle cx="16" cy="16" r="3" fill="currentColor"/>' },
  blink: { c: SCHOOL.arcane, d:
    '<path d="M21 4l2 7 7 2-7 2-2 7-2-7-7-2 7-2z" fill="currentColor" fill-opacity=".35"/><path d="M21 4l2 7 7 2-7 2-2 7-2-7-7-2 7-2z"/>' +
    '<circle cx="9" cy="21" r="1.6" fill="currentColor"/><circle cx="5.5" cy="25.5" r="1.1" fill="currentColor"/><circle cx="12.5" cy="17" r="1" fill="currentColor"/>' },
  missiles: { c: SCHOOL.arcane, d:
    '<circle cx="23" cy="8" r="3" fill="currentColor"/><circle cx="25" cy="17" r="3" fill="currentColor"/><circle cx="21" cy="26" r="3" fill="currentColor"/>' +
    '<path d="M4 6h15M6 17h15M3 27h14" stroke-opacity=".55"/>' },
  // ---------- Schurke ----------
  sinister: { c: '#e8e4d0', d:
    '<path d="M24 3l4 4-13 13-4-4z" fill="currentColor" fill-opacity=".25"/><path d="M24 3l4 4-13 13-4-4z"/>' +
    '<path d="M9 14l8 8M12 20l-6 6"/><path d="M22 22c1 2 1 4-1 5" stroke="#ff4040"/><circle cx="20" cy="28.5" r="1" fill="#ff4040" stroke="none"/>' },
  evis: { c: SCHOOL.blood, d:
    '<path d="M7 5c5 6 6 14 2 22M14 4c5 7 6 15 2 24M21 5c5 6 6 14 2 22" stroke-width="2.6"/>' },
  vanish: { c: '#b8b0c8', d:
    '<path d="M8 22c-3 0-5-2-5-4.5S5 13 8 13c0-4 3-7 7-7 3.5 0 6 2 7 5 3 0 6 2.5 6 5.5S25.5 22 22 22z" fill="currentColor" fill-opacity=".2"/>' +
    '<path d="M8 22c-3 0-5-2-5-4.5S5 13 8 13c0-4 3-7 7-7 3.5 0 6 2 7 5 3 0 6 2.5 6 5.5S25.5 22 22 22z"/>' +
    '<path d="M7 26h8M18 26h6M11 29h10" stroke-opacity=".6"/>' },
  kidney: { c: '#ffd060', d:
    '<path d="M16 9l2.5 5 5.5-1-3 4.5 4 4-5.5.5-.5 5.5-3-4.5-3 4.5-.5-5.5L7 21.5l4-4L8 13l5.5 1z" fill="currentColor" fill-opacity=".3"/>' +
    '<path d="M16 9l2.5 5 5.5-1-3 4.5 4 4-5.5.5-.5 5.5-3-4.5-3 4.5-.5-5.5L7 21.5l4-4L8 13l5.5 1z"/>' +
    '<path d="M6 4l1 2 2 .5-2 .5-1 2-1-2-2-.5 2-.5zM26 3l.8 1.6 1.7.4-1.7.4-.8 1.6-.8-1.6L23.5 5l1.7-.4z" fill="#fff" stroke="none"/>' },
  // ---------- Jäger ----------
  arcane: { c: SCHOOL.arcane, d:
    '<path d="M5 27L25 7M25 7l-7 1M25 7l-1 7M5 27l1-5M5 27l5-1M8 24l-4-1M8 24l1 4"/>' +
    '<circle cx="25" cy="7" r="4.5" stroke-opacity=".5"/><path d="M14 9l1 2 2 .5-2 .5-1 2-1-2-2-.5 2-.5z" fill="currentColor" stroke="none"/>' },
  concussive: { c: '#d8d8d8', d:
    '<path d="M4 28L20 12M20 12l-6 1M20 12l-1 6M4 28l1-4M4 28l4-1"/>' +
    '<path d="M22 6a7 7 0 0 1 4 4M24 3a11 11 0 0 1 5 5" stroke="#ffd060"/><circle cx="21.5" cy="10.5" r="1.5" fill="#ffd060" stroke="none"/>' },
  mend: { c: SCHOOL.nature, d:
    '<ellipse cx="16" cy="21" rx="6" ry="5" fill="currentColor" fill-opacity=".35"/><ellipse cx="16" cy="21" rx="6" ry="5"/>' +
    '<circle cx="8" cy="13" r="2.5"/><circle cx="13" cy="8.5" r="2.5"/><circle cx="19" cy="8.5" r="2.5"/><circle cx="24" cy="13" r="2.5"/>' +
    '<path d="M27 21v6M24 24h6" stroke="#4cff4c"/>' },
  volley: { c: '#e0e0a0', d:
    '<path d="M8 3l3 14M16 2l0 15M24 3l-3 14"/><path d="M8.5 13l2.5 4 2-4.5M13.5 13l2.5 4 2.5-4M19 12.5l2 4.5 2.5-4"/>' +
    '<path d="M4 26c4-3 8-3 12 0s8 3 12 0" stroke-opacity=".6"/>' },
  // ---------- Priester ----------
  swp: { c: SCHOOL.shadow, d:
    '<path d="M16 4c-6 0-10 4-10 10 0 4 2 6 4 7v4h12v-4c2-1 4-3 4-7 0-6-4-10-10-10z" fill="currentColor" fill-opacity=".2"/>' +
    '<path d="M16 4c-6 0-10 4-10 10 0 4 2 6 4 7v4h12v-4c2-1 4-3 4-7 0-6-4-10-10-10z"/>' +
    '<circle cx="12" cy="14" r="2.3" fill="currentColor"/><circle cx="20" cy="14" r="2.3" fill="currentColor"/><path d="M14 25v3M18 25v3M15 19l1-2 1 2"/>' },
  flash: { c: SCHOOL.holy, d:
    '<path d="M13 6h6v7h7v6h-7v7h-6v-7H6v-6h7z" fill="currentColor" fill-opacity=".35"/><path d="M13 6h6v7h7v6h-7v7h-6v-7H6v-6h7z"/>' +
    '<path d="M16 1v2M16 29v2M1 16h2M29 16h2M5 5l1.5 1.5M25.5 25.5L27 27M27 5l-1.5 1.5M5 27l1.5-1.5" stroke-opacity=".7"/>' },
  pws: { c: SCHOOL.holy, d:
    '<circle cx="16" cy="16" r="12" fill="currentColor" fill-opacity=".12"/><circle cx="16" cy="16" r="12"/>' +
    '<path d="M16 9l6 2.5v4c0 4-3 6.5-6 8-3-1.5-6-4-6-8v-4z" fill="currentColor" fill-opacity=".3"/><path d="M16 9l6 2.5v4c0 4-3 6.5-6 8-3-1.5-6-4-6-8v-4z"/>' },
  scream: { c: SCHOOL.shadow, d:
    '<ellipse cx="9" cy="16" rx="4" ry="6" fill="currentColor" fill-opacity=".3"/><ellipse cx="9" cy="16" rx="4" ry="6"/>' +
    '<path d="M17 10c2 3 2 9 0 12M21 7c3 4 3 14 0 18M25 4c4 5 4 19 0 24"/>' },

  // ---------- Tränke ----------
  heal: { c: '#ff4040', d: `<path d="${FLASK_FILL}" fill="currentColor" stroke="none"/><path d="${FLASK}" stroke="#e8dcc0"/><path d="M12 2.5h8" stroke="#c08a50" stroke-width="3"/>` },
  mana: { c: '#4a8aff', d: `<path d="${FLASK_FILL}" fill="currentColor" stroke="none"/><path d="${FLASK}" stroke="#e8dcc0"/><path d="M12 2.5h8" stroke="#c08a50" stroke-width="3"/>` },
  // ---------- Edelstein (Juwelier) ----------
  gem: { c: '#40e0d0', d: '<path d="M10 7h12l6 7-12 14L4 14z" fill="currentColor" fill-opacity=".3"/><path d="M10 7h12l6 7-12 14L4 14z"/>' +
    '<path d="M4 14h24M10 7l3 7 3 14 3-14 3-7M13 14l3-7 3 7" stroke-opacity=".75"/><path d="M8 10.5l1.5-1.5" stroke="#fff" stroke-opacity=".7"/>' },
  // ---------- Schriftrollen ----------
  tele: { c: '#c8a0ff', d: `<path d="${SCROLL}" stroke="#e8dcc0" fill="#e8dcc0" fill-opacity=".12"/><path d="M16 18a2 2 0 1 1 2-2c0 2.5-2 4-4.5 4S9.5 18 9.5 15.5 12 11 15 11" stroke="currentColor"/>` },
  map: { c: '#ffe080', d: `<path d="${SCROLL}" stroke="#e8dcc0" fill="#e8dcc0" fill-opacity=".12"/><path d="M9 17c2-3 4-4.5 6.5-4.5S20 14 22 17c-2 3-4 4.5-6.5 4.5S11 20 9 17z" stroke="currentColor"/><circle cx="15.5" cy="17" r="1.8" fill="currentColor" stroke="none"/>` },
  fire: { c: '#ff7040', d: `<path d="${SCROLL}" stroke="#e8dcc0" fill="#e8dcc0" fill-opacity=".12"/><path d="M15 21c-2.5 0-4-1.5-3.5-4 .5-2 2-2.5 2-5 1.5 1 2 2.5 2 3.5 1-1.5 2-3 1.5-5.5 2.5 2 3.5 5 3 7.5-.5 2.5-2.5 3.5-5 3.5z" fill="currentColor" fill-opacity=".5" stroke="currentColor"/>` },
  // Ruhestein: runder Stein mit Heimkehr-Pfeil
  recall: { c: '#80d0ff', d: '<ellipse cx="16" cy="17" rx="11" ry="10" fill="#9aa4b0" fill-opacity=".25" stroke="#9aa4b0"/><path d="M20 12a6 6 0 1 0 1 7M21 9v4h-4"/>' },
  // Vermächtnis: Münzstapel (Startkapital), Kleeblatt (Glücksbringer), Wappen (Völker)
  coin: { c: '#ffd100', d: '<ellipse cx="16" cy="22" rx="10" ry="4" fill="currentColor" fill-opacity=".3"/><ellipse cx="16" cy="22" rx="10" ry="4"/><path d="M6 22v-5M26 22v-5"/><ellipse cx="16" cy="17" rx="10" ry="4"/><ellipse cx="16" cy="11" rx="8" ry="3.5" fill="currentColor" fill-opacity=".3"/><path d="M8 11v3M24 11v3"/>' },
  clover: { c: '#60e060', d: '<circle cx="11" cy="11" r="5" fill="currentColor" fill-opacity=".3"/><circle cx="21" cy="11" r="5" fill="currentColor" fill-opacity=".3"/><circle cx="11" cy="21" r="5" fill="currentColor" fill-opacity=".3"/><circle cx="21" cy="21" r="5" fill="currentColor" fill-opacity=".3"/><path d="M16 16l7 12"/>' },
  crest: { c: '#e8dcc0', d: '<path d="M6 6h20v10c0 7-5 11-10 13C11 27 6 23 6 16z" fill="currentColor" fill-opacity=".2"/><path d="M6 6h20v10c0 7-5 11-10 13C11 27 6 23 6 16zM16 6v23M6 15h20"/>' },
  // Klassenvorräte: Manaedelstein (Magier) und Gesundheitsstein (Hexenmeister)
  managem: { c: '#6aa8ff', d: '<path d="M16 4l9 9-9 15-9-15z" fill="currentColor" fill-opacity=".3"/><path d="M16 4l9 9-9 15-9-15zM7 13h18M12 13l4 15 4-15"/>' },
  healthstone: { c: '#60e060', d: '<path d="M9 9l7-5 7 5 2 9-9 10-9-10z" fill="currentColor" fill-opacity=".3"/><path d="M9 9l7-5 7 5 2 9-9 10-9-10z"/><path d="M16 11v9M11.5 15.5h9" stroke="#ff6060"/>' },
  bomb: { c: '#ff6030', d: '<circle cx="14" cy="19" r="9" fill="currentColor" fill-opacity=".3"/><circle cx="14" cy="19" r="9"/><path d="M20 12l3-3M23 9c1-2 3-2 4-1M25 5l1-2M28 7l2-1" stroke="#ffd100"/>' },
  moonwater: { c: '#7fb8ff', d: '<path d="M13 5h6M14 5v6l-6 10a4 4 0 0 0 3.5 6h9a4 4 0 0 0 3.5-6l-6-10V5"/><path d="M10.5 19h11l3 5a2 2 0 0 1-2 3h-13a2 2 0 0 1-2-3z" fill="currentColor" fill-opacity=".3" stroke="none"/><path d="M19 13.5a3 3 0 1 0 2.6 4.5a2.4 2.4 0 1 1-2.6-4.5z" fill="currentColor"/>' },
  food: { c: '#d0a060', d: '<path d="M6 20c0-6 4-10 10-10s10 4 10 10z" fill="currentColor" fill-opacity=".3"/><path d="M6 20c0-6 4-10 10-10s10 4 10 10zM4 20h24M10 24h12"/><path d="M12 14l1 2M17 13l1 2M21 15l1 1" stroke-opacity=".7"/>' },
  // ---------- Elixiere ----------
  might: { c: '#ff6060', d: `<path d="${ELIXIR_FILL}" fill="currentColor" stroke="none"/><path d="${ELIXIR}" stroke="#e8dcc0"/><path d="M13 16l3-3 3 3M16 13v6" stroke="#fff"/>` },
  stone: { c: '#d0b080', d: `<path d="${ELIXIR_FILL}" fill="currentColor" stroke="none"/><path d="${ELIXIR}" stroke="#e8dcc0"/><path d="M12.5 17l3-2.5 4 1 .5 3-3 1.5-4-1z" fill="#8a7050" stroke="#fff" stroke-width="1.4"/>` },
  haste: { c: '#80ffd0', d: `<path d="${ELIXIR_FILL}" fill="currentColor" stroke="none"/><path d="${ELIXIR}" stroke="#e8dcc0"/><path d="M11 14h5M12 17h6M13 20h3" stroke="#fff" stroke-width="1.6"/>` },

  // ---------- Knöpfe der Aktionsleiste ----------
  wait: { c: '#d6a948', d: '<path d="M9 4h14M9 28h14M10 4c0 7 6 8 6 12s-6 5-6 12M22 4c0 7-6 8-6 12s6 5 6 12"/><path d="M12 26c1-3 3-4 4-4s3 1 4 4z" fill="currentColor" stroke="none"/>' },
  explore: { c: '#d6a948', d: '<circle cx="16" cy="16" r="12"/><path d="M16 7l3 9-3 9-3-9z" fill="currentColor" fill-opacity=".4"/><path d="M16 7l3 9h-6z" fill="#ff4040" stroke="#ff4040"/><circle cx="16" cy="16" r="1.5" fill="currentColor"/>' },
  char: { c: '#d6a948', d: '<path d="M8 15c0-6 3.5-10 8-10s8 4 8 10v4l-3 2v-7H11v7l-3-2z" fill="currentColor" fill-opacity=".25"/><path d="M8 15c0-6 3.5-10 8-10s8 4 8 10v4l-3 2v-7H11v7l-3-2z"/><path d="M16 5v9M6 28c1-3 5-5 10-5s9 2 10 5"/>' },
  menu: { c: '#d6a948', d: '<path d="M7 9h18M7 16h18M7 23h18"/>' },
  // Log: Schriftrolle mit Zeilen
  log: { c: '#d6a948', d: '<path d="M8 6h16v20H8z" fill="currentColor" fill-opacity=".2"/><path d="M8 6h16v20H8zM11 11h10M11 15h10M11 19h7M11 23h9"/>' },
  // Questlog: Pergament mit Ausrufezeichen
  quests: { c: '#d6a948', d: '<path d="M9 5h14a2 2 0 0 1 2 2v18a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" fill="currentColor" fill-opacity=".2"/><path d="M9 5h14a2 2 0 0 1 2 2v18a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM16 10v8"/><circle cx="16" cy="22" r="1.4" fill="currentColor"/>' },
  help: { c: '#d6a948', d: '<circle cx="16" cy="16" r="12" fill="currentColor" fill-opacity=".2"/><circle cx="16" cy="16" r="12"/><path d="M12 12.5a4 4 0 1 1 5.5 3.7c-1 .5-1.5 1.2-1.5 2.3v1"/><circle cx="16" cy="23.5" r="1.4" fill="currentColor"/>' },
  talents: { c: '#d6a948', d: '<path d="M16 4l3.5 7.5 8 1-6 5.5 1.6 8L16 22l-7.1 4 1.6-8-6-5.5 8-1z" fill="currentColor" fill-opacity=".25"/><path d="M16 4l3.5 7.5 8 1-6 5.5 1.6 8L16 22l-7.1 4 1.6-8-6-5.5 8-1z"/>' },
  codex: { c: '#d6a948', d: '<path d="M7 5h15a3 3 0 0 1 3 3v19H10a3 3 0 0 1-3-3z" fill="currentColor" fill-opacity=".2"/><path d="M7 5h15a3 3 0 0 1 3 3v19H10a3 3 0 0 1-3-3zM7 24a3 3 0 0 1 3-3h15M12 10h8M12 14h6"/>' },
  stairs: { c: '#d6a948', d: '<path d="M4 8h7v6h6v6h6v6h5" /><path d="M4 8v20h24" stroke-opacity=".5"/><path d="M22 6l4 4M26 6v4h-4" />' },

  // ---------- Händler, Ereignisse, Talente ----------
  bag: { c: '#c8a070', d: '<path d="M11 8h10l-2 4c5 2 8 6 8 10 0 4-4 6-11 6S5 26 5 22c0-4 3-8 8-10z" fill="currentColor" fill-opacity=".25"/><path d="M11 8h10l-2 4c5 2 8 6 8 10 0 4-4 6-11 6S5 26 5 22c0-4 3-8 8-10zM13 12h6"/><path d="M16 17v6M13 20h6" stroke="#fff"/>' },
  shrine: { c: '#60e0ff', d: '<path d="M7 28h18M10 28V14M22 28V14M7 14h18L16 5z"/><circle cx="16" cy="21" r="3" fill="currentColor" stroke="none"/><path d="M16 15v1M12 21h-1M21 21h-1" stroke-opacity=".6"/>' },
  cursed: { c: '#d02020', d: '<path d="M5 15h22v12H5z" fill="currentColor" fill-opacity=".25"/><path d="M5 15h22v12H5zM5 15c0-5 5-7 11-7s11 2 11 7M16 15v5"/><path d="M4 6l3 3M28 6l-3 3M16 2v3" stroke-opacity=".7"/>' },
  trial: { c: '#ffb040', d: '<path d="M6 28h20M9 28V19h14v9M7 19h18"/><path d="M16 4l3 6-3 6-3-6z" fill="currentColor" fill-opacity=".5"/><path d="M16 4l3 6-3 6-3-6z"/>' },
  gamble: { c: '#ffd100', d: '<rect x="5" y="9" width="13" height="13" rx="2" fill="currentColor" fill-opacity=".2"/><rect x="5" y="9" width="13" height="13" rx="2"/><rect x="15" y="5" width="12" height="12" rx="2" transform="rotate(15 21 11)"/><circle cx="9" cy="13" r="1" fill="currentColor"/><circle cx="14" cy="18" r="1" fill="currentColor"/><circle cx="11.5" cy="15.5" r="1" fill="currentColor"/>' },
  wounded: { c: '#ff8a8a', d: '<circle cx="16" cy="8" r="4"/><path d="M8 28c0-7 3-12 8-12s8 5 8 12"/><path d="M14 20h4M16 18v4" stroke="#ff4040" stroke-width="2.4"/>' },
  well: { c: '#4a8aff', d: '<path d="M6 18h20v9H6z" fill="currentColor" fill-opacity=".2"/><path d="M6 18h20v9H6zM8 18V8M24 18V8M5 8h22M16 8v6"/><path d="M14 14h4l-2 3z" fill="currentColor"/>' },
  mentor: { c: '#e0e0ff', d: '<path d="M6 7h9c1 0 1 1 1 2v17c0-1-1-2-2-2H6zM26 7h-9c-1 0-1 1-1 2v17c0-1 1-2 2-2h8z" fill="currentColor" fill-opacity=".15"/><path d="M6 7h9c1 0 1 1 1 2v17c0-1-1-2-2-2H6zM26 7h-9c-1 0-1 1-1 2v17c0-1 1-2 2-2h8z"/>' },
  // Waffenständer (Waffenkammer): zwei gekreuzte Klingen · Glühkappe · besonderer Raum (Torbogen)
  armory: { c: '#c0c8d8', d: '<path d="M6 6l14 14M26 6L12 20M18 22l4 4M14 22l-4 4M17 17l5 5M15 17l-5 5"/>' },
  shroom: { c: '#70d090', d: '<path d="M5 15c0-6 5-10 11-10s11 4 11 10z" fill="currentColor" fill-opacity=".3"/><path d="M5 15c0-6 5-10 11-10s11 4 11 10zM13 15v9c0 2 6 2 6 0v-9"/><circle cx="11" cy="11" r="1.2" fill="currentColor"/><circle cx="19" cy="10" r="1.2" fill="currentColor"/>' },
  rooms: { c: '#d6a948', d: '<path d="M6 28V14c0-6 4-10 10-10s10 4 10 10v14" fill="currentColor" fill-opacity=".15"/><path d="M6 28V14c0-6 4-10 10-10s10 4 10 10v14M4 28h24M12 28V16c0-3 2-5 4-5s4 2 4 5v12"/>' },
  trap: { c: '#d0d0d0', d: '<path d="M4 24h24M8 24l3-10 3 10M18 24l3-10 3 10" fill="currentColor" fill-opacity=".2"/><path d="M4 24h24M8 24l3-10 3 10M18 24l3-10 3 10"/>' },
  key: { c: '#ffd100', d: '<circle cx="10" cy="16" r="5"/><path d="M15 16h13M24 16v4M28 16v5"/>' },
  lantern: { c: '#ffe080', d: '<path d="M11 10h10v14H11z" fill="currentColor" fill-opacity=".3"/><path d="M11 10h10v14H11zM13 10V7h6v3M16 4v3M10 24h12"/><path d="M16 14c-1.5 2-1.5 4 0 6 1.5-2 1.5-4 0-6z" fill="currentColor"/>' },
  prisoner: { c: '#9a9a9a', d: '<rect x="4" y="12" width="13" height="8" rx="4"/><rect x="15" y="12" width="13" height="8" rx="4"/><path d="M2 16h2M28 16h2" stroke-opacity=".6"/>' },
  t_general: { c: '#e8dcc0', d: '<path d="M16 4l3.5 7.5 8 1-6 5.5 1.7 8L16 22l-7.2 4 1.7-8-6-5.5 8-1z" fill="currentColor" fill-opacity=".25"/><path d="M16 4l3.5 7.5 8 1-6 5.5 1.7 8L16 22l-7.2 4 1.7-8-6-5.5 8-1z"/>' },
  t_key: { c: '#c77dff', d: '<path d="M6 24l-2-13 7 6 5-9 5 9 7-6-2 13z" fill="currentColor" fill-opacity=".3"/><path d="M6 24l-2-13 7 6 5-9 5 9 7-6-2 13zM5 28h22"/>' },
};

// ---------------------------------------------------------------- Fähigkeiten: Paladin, Hexenmeister, Druide und Spezialisierungen
const HOLY = '#ffe080', FEL = '#a070ff', NATURE = '#9be060', BURST = '<path d="M16 3v5M16 24v5M3 16h5M24 16h5M7 7l3 3M22 22l3 3M25 7l-3 3M10 22l-3 3"/>';
Object.assign(ICONS, {
  crusader: { c: HOLY, d: '<path d="M22 4h6v6L13 25l-6-6z" fill="currentColor" fill-opacity=".25"/><path d="M22 4h6v6L13 25l-6-6zM5 18l9 9M9 23l-5 5"/><path d="M24 17v8M20 21h8" stroke-width="2.4"/>' },
  consecrate: { c: HOLY, d: '<circle cx="16" cy="16" r="11" stroke-opacity=".5"/><circle cx="16" cy="16" r="6" fill="currentColor" fill-opacity=".3"/><path d="M16 9v14M11 14h10" stroke-width="2.4"/>' },
  holylight: { c: HOLY, d: BURST + '<circle cx="16" cy="16" r="5" fill="currentColor" fill-opacity=".5"/>' },
  divineshield: { c: HOLY, d: '<path d="M16 3l11 4v8c0 7-5 12-11 14C10 27 5 22 5 15V7z" fill="currentColor" fill-opacity=".35"/><path d="M16 3l11 4v8c0 7-5 12-11 14C10 27 5 22 5 15V7z"/><path d="M16 9v12M11 13h10" stroke="#fff"/>' },
  corruption: { c: FEL, d: '<path d="M16 4c6 4 9 9 9 14a9 9 0 0 1-18 0c0-5 3-10 9-14z" fill="currentColor" fill-opacity=".3"/><path d="M16 4c6 4 9 9 9 14a9 9 0 0 1-18 0c0-5 3-10 9-14z"/><path d="M12 18c2 2 6 2 8 0" stroke="#fff"/>' },
  shadowbolt: { c: FEL, d: '<circle cx="20" cy="12" r="6" fill="currentColor" fill-opacity=".4"/><circle cx="20" cy="12" r="6"/><path d="M15 17L4 28M12 15l-6 2M17 20l-2 6"/>' },
  lifetap: { c: '#ff5050', d: '<path d="M16 4c4 6 8 10 8 15a8 8 0 0 1-16 0c0-5 4-9 8-15z" fill="currentColor" fill-opacity=".35"/><path d="M16 4c4 6 8 10 8 15a8 8 0 0 1-16 0c0-5 4-9 8-15z"/><path d="M16 14v9M12 19l4 4 4-4" stroke="#4a8aff"/>' },
  fearbolt: { c: FEL, d: '<circle cx="16" cy="14" r="9" fill="currentColor" fill-opacity=".2"/><circle cx="16" cy="14" r="9"/><circle cx="12.5" cy="12" r="2" fill="currentColor"/><circle cx="19.5" cy="12" r="2" fill="currentColor"/><path d="M12 19c2-2 6-2 8 0M10 26l2 3M16 27v3M22 26l-2 3"/>' },
  wrathbolt: { c: NATURE, d: '<path d="M18 3l-8 14h6l-4 12 12-16h-7l5-10z" fill="currentColor" fill-opacity=".35"/><path d="M18 3l-8 14h6l-4 12 12-16h-7l5-10z"/>' },
  moonfire: { c: '#c0a0ff', d: '<path d="M20 5a11 11 0 1 0 7 17A9 9 0 0 1 20 5z" fill="currentColor" fill-opacity=".3"/><path d="M20 5a11 11 0 1 0 7 17A9 9 0 0 1 20 5z"/>' },
  regrowth: { c: NATURE, d: '<path d="M16 28V14M16 14c0-6 4-9 10-9 0 6-4 9-10 9zM16 19c0-5-3-8-9-8 0 5 3 8 9 8z" fill="currentColor" fill-opacity=".3"/><path d="M16 28V14M16 14c0-6 4-9 10-9 0 6-4 9-10 9zM16 19c0-5-3-8-9-8 0 5 3 8 9 8z"/>' },
  roots: { c: NATURE, d: '<path d="M4 26h24M8 26c0-6 2-10 6-12M24 26c0-6-2-10-6-12M16 26V12M11 8c2 1 4 3 5 4M21 8c-2 1-4 3-5 4"/>' },
  mortal: { c: '#ff6040', d: '<path d="M23 3h6v6L14 24l-6-6z" fill="currentColor" fill-opacity=".3"/><path d="M23 3h6v6L14 24l-6-6zM6 16l10 10M10 22l-6 6"/><path d="M4 4l6 6M10 4L4 10" stroke="#ff4040"/>' },
  shieldslam: { c: '#c0c8d8', d: '<path d="M14 5l9 3v7c0 6-4 10-9 12-5-2-9-6-9-12V8z" fill="currentColor" fill-opacity=".3"/><path d="M14 5l9 3v7c0 6-4 10-9 12-5-2-9-6-9-12V8z"/><path d="M24 12l5-2M25 17h5M24 22l5 2" stroke="#ffd100"/>' },
  pyro: { c: '#ff6020', d: '<path d="M16 29c-6 0-10-4-9-10 1-5 5-7 5-13 4 3 6 7 5 10 2-2 4-5 3-9 5 4 7 9 6 14-1 5-5 8-10 8z" fill="currentColor" fill-opacity=".45"/><path d="M16 29c-6 0-10-4-9-10 1-5 5-7 5-13 4 3 6 7 5 10 2-2 4-5 3-9 5 4 7 9 6 14-1 5-5 8-10 8z"/>' },
  icelance: { c: '#9fe0ff', d: '<path d="M4 28L22 10l6-6-2 8-18 18z" fill="currentColor" fill-opacity=".3"/><path d="M4 28L22 10l6-6-2 8-18 18zM18 8l6 6"/>' },
  mutilate: { c: '#ffe14a', d: '<path d="M8 4l4 4-8 14-2-2zM24 4l-4 4 8 14 2-2z" fill="currentColor" fill-opacity=".3"/><path d="M8 4l4 4-8 14-2-2zM24 4l-4 4 8 14 2-2zM10 26l3 3M22 26l-3 3" />' },
  flurry: { c: '#ffe14a', d: '<circle cx="16" cy="16" r="11" stroke-opacity=".5"/><path d="M16 5l3 6M27 16l-6 3M16 27l-3-6M5 16l6-3" stroke-width="2.4"/>' },
  wrath: { c: '#abd473', d: '<path d="M6 22c0-8 4-14 10-14s10 6 10 14l-4-3-3 4-3-4-3 4-3-4z" fill="currentColor" fill-opacity=".3"/><path d="M6 22c0-8 4-14 10-14s10 6 10 14l-4-3-3 4-3-4-3 4-3-4zM12 13l2 2M20 13l-2 2"/>' },
  aimed: { c: '#f0f0a0', d: '<circle cx="16" cy="16" r="11"/><circle cx="16" cy="16" r="6"/><circle cx="16" cy="16" r="1.6" fill="currentColor"/><path d="M16 2v6M16 24v6M2 16h6M24 16h6"/>' },
  renew: { c: HOLY, d: '<path d="M8 16a8 8 0 1 1 3 6M8 22v-6h6"/><path d="M16 11v10M11 16h10" stroke="#fff"/>' },
  mindblast: { c: '#a070ff', d: '<path d="M8 15c0-6 4-10 8-10s8 4 8 10c0 4-2 6-4 7v4h-8v-4c-2-1-4-3-4-7z" fill="currentColor" fill-opacity=".3"/><path d="M8 15c0-6 4-10 8-10s8 4 8 10c0 4-2 6-4 7v4h-8v-4c-2-1-4-3-4-7z"/><path d="M13 13l3 3-2 3 4 2" stroke="#fff"/>' },
  verdict: { c: HOLY, d: '<path d="M9 28l11-14"/><path d="M14 6l12 8-4 6-12-8z" fill="currentColor" fill-opacity=".35"/><path d="M14 6l12 8-4 6-12-8z"/><path d="M4 8l3 3M7 4l1 4" stroke="#fff"/>' },
  avenger: { c: HOLY, d: '<circle cx="12" cy="18" r="8" fill="currentColor" fill-opacity=".3"/><circle cx="12" cy="18" r="8"/><path d="M18 12l9-8M22 4h5v5" stroke-dasharray="2 2"/>' },
  drain: { c: '#80ff80', d: '<path d="M4 8c6 0 8 8 12 8s6-8 12-8M4 24c6 0 8-8 12-8s6 8 12 8" stroke-opacity=".8"/><circle cx="16" cy="16" r="3" fill="#ff5050" stroke="none"/>' },
  chaosbolt: { c: '#80ff40', d: '<circle cx="18" cy="14" r="8" fill="currentColor" fill-opacity=".35"/><circle cx="18" cy="14" r="8"/><path d="M12 20L3 29M14 18l-8 3M16 22l-3 7"/><path d="M15 11l3 3-2 2 4 1" stroke="#fff"/>' },
  maul: { c: '#ff7d0a', d: '<path d="M6 6c4 6 4 14 0 20M13 4c4 8 4 16 0 24M20 4c4 8 4 16 0 24M27 6c-4 6-4 14 0 20" stroke-width="2.2"/>' },
  // Katzengestalt: Katzenkopf · Klaue: drei Krallen · Wilder Biss: Fangzähne · Anspringen: Sprungbogen
  catform: { c: '#ff7d0a', d: '<path d="M7 26V10l5 5h8l5-5v16z" fill="currentColor" fill-opacity=".3"/><path d="M7 26V10l5 5h8l5-5v16zM12 20h1M19 20h1M14 24l2 1 2-1"/>' },
  claw: { c: '#ff7d0a', d: '<path d="M8 26c2-8 4-14 10-20M14 28c2-8 4-14 10-20M20 28c1-5 3-9 7-13" stroke-width="2"/>' },
  bite: { c: '#ff7d0a', d: '<path d="M5 9c4 4 18 4 22 0M5 23c4-4 18-4 22 0"/><path d="M9 10l2 6 2-6M19 10l2 6 2-6M9 22l2-6 2 6M19 22l2-6 2 6" fill="currentColor" fill-opacity=".5"/>' },
  pounce: { c: '#ff7d0a', d: '<path d="M4 26c4-14 14-20 24-16" stroke-dasharray="3 2"/><path d="M24 6l4 4-5 2" /><circle cx="27" cy="22" r="3" fill="currentColor" fill-opacity=".4"/>' },
  // Dritte Spezialisierungen: Blutdurst · Arkanschlag · Schattenstoß · Wildfeuerbombe · Sühne · Heiliger Schock · Hand von Guldan · Sternenfeuer · Springflut
  bloodthirst: { c: '#ff4040', d: '<path d="M16 4c5 7 8 11 8 15a8 8 0 0 1-16 0c0-4 3-8 8-15z" fill="currentColor" fill-opacity=".35"/><path d="M16 4c5 7 8 11 8 15a8 8 0 0 1-16 0c0-4 3-8 8-15z"/><path d="M4 28L28 4" stroke="#e8dcc0" stroke-width="2.2"/>' },
  arcaneblast: { c: '#d080ff', d: '<circle cx="16" cy="16" r="7" fill="currentColor" fill-opacity=".4"/><circle cx="16" cy="16" r="7"/><circle cx="16" cy="16" r="12" stroke-dasharray="3 3"/><path d="M16 12v8M12 16h8" stroke="#fff"/>' },
  shadowstrike: { c: '#c0a0ff', d: '<path d="M6 26L22 10l4-6-6 4L4 24z" fill="currentColor" fill-opacity=".3"/><path d="M6 26L22 10l4-6-6 4L4 24zM9 19l4 4"/><path d="M24 20c2 2 2 6 0 8M28 18c3 3 3 9 0 12" stroke-opacity=".6"/>' },
  wildfire: { c: '#ff8040', d: '<circle cx="15" cy="19" r="9" fill="currentColor" fill-opacity=".3"/><circle cx="15" cy="19" r="9"/><path d="M21 12l4-5M25 7l3 1M25 7l-1-3" stroke="#ffd100"/><path d="M12 19l3-4 3 4-3 3z" fill="#ffd100" stroke="none"/>' },
  penance: { c: '#fff0b0', d: '<path d="M4 8l14 6M4 16h16M4 24l14-6" stroke-width="2.2"/><circle cx="24" cy="16" r="5" fill="currentColor" fill-opacity=".4"/><circle cx="24" cy="16" r="5"/>' },
  holyshock: { c: HOLY, d: BURST + '<path d="M18 7l-6 10h5l-3 9 8-12h-5l3-7z" fill="currentColor" fill-opacity=".5"/>' },
  handofguldan: { c: '#b070ff', d: '<path d="M8 28V15c0-2 3-2 3 0v-6c0-2 3-2 3 0v-2c0-2 3-2 3 0v2c0-2 3-2 3 0v8c1-3 4-3 4 0l-3 11z" fill="currentColor" fill-opacity=".3"/><path d="M8 28V15c0-2 3-2 3 0v-6c0-2 3-2 3 0v-2c0-2 3-2 3 0v2c0-2 3-2 3 0v8c1-3 4-3 4 0l-3 11z"/><path d="M13 20c1 2 4 2 5 0" stroke="#80ff60"/>' },
  starfire: { c: '#a0c0ff', d: '<path d="M16 3l3 9 9 1-7 6 2 9-7-5-7 5 2-9-7-6 9-1z" fill="currentColor" fill-opacity=".35"/><path d="M16 3l3 9 9 1-7 6 2 9-7-5-7 5 2-9-7-6 9-1z"/>' },
  riptide: { c: '#60d0ff', d: '<path d="M3 20c4-4 7-4 10 0s6 4 10 0 5-3 6-2M3 26c4-4 7-4 10 0s6 4 10 0" fill="none"/><path d="M16 4v10M11 9h10" stroke="#4cff4c"/>' },
  // Bärengestalt: Bärenkopf · Zerfleischen: Pranke mit Zähnen · Prankenhieb: Bogen · Rasende Regeneration: Herz mit Pfeil
  bearform: { c: '#c08040', d: '<circle cx="8" cy="9" r="4" fill="currentColor" fill-opacity=".3"/><circle cx="24" cy="9" r="4" fill="currentColor" fill-opacity=".3"/><path d="M6 20c0-7 4-11 10-11s10 4 10 11-4 8-10 8-10-1-10-8z" fill="currentColor" fill-opacity=".3"/><path d="M6 20c0-7 4-11 10-11s10 4 10 11-4 8-10 8-10-1-10-8zM8 5a4 4 0 0 0-2 7M24 5a4 4 0 0 1 2 7M12 17h1M19 17h1M14 23l2 1 2-1"/>' },
  mangle: { c: '#c08040', d: '<path d="M6 8l4 8M12 5l2 10M18 5l-1 10M24 8l-4 8" stroke-width="2.2"/><path d="M6 20c3 6 17 6 20 0" fill="currentColor" fill-opacity=".3"/><path d="M6 20c3 6 17 6 20 0M10 21l1 3M16 22v3M22 21l-1 3"/>' },
  swipe: { c: '#c08040', d: '<path d="M4 22c4-12 20-12 24 0" stroke-width="2.4" stroke-dasharray="4 2"/><path d="M10 14l3 5M16 12v6M22 14l-3 5" stroke-width="2"/>' },
  frenzied: { c: '#60e060', d: '<path d="M16 27C7 21 4 16 4 11a6 6 0 0 1 12-2 6 6 0 0 1 12 2c0 5-3 10-12 16z" fill="currentColor" fill-opacity=".3"/><path d="M16 27C7 21 4 16 4 11a6 6 0 0 1 12-2 6 6 0 0 1 12 2c0 5-3 10-12 16z"/><path d="M11 15h3l2-4 2 7 2-3h2" stroke="#fff"/>' },
  rejuv: { c: NATURE, d:'<path d="M16 28c-6-3-10-8-10-14 4 0 8 2 10 6 2-4 6-6 10-6 0 6-4 11-10 14z" fill="currentColor" fill-opacity=".3"/><path d="M16 28c-6-3-10-8-10-14 4 0 8 2 10 6 2-4 6-6 10-6 0 6-4 11-10 14zM16 20V5"/>' },
});

// ---------------------------------------------------------------- Ausrüstung
// Ein Symbol je Gegenstandsart; die Farbe kommt von der Seltenheit (iconSvg(id, Farbe)).
const GF = 'fill="currentColor" fill-opacity=".22"';
Object.assign(ICONS, {
  g_sword:  { d: `<path d="M23 3h6v6L14 24l-6-6z" ${GF}/><path d="M23 3h6v6L14 24l-6-6z"/><path d="M6 16l10 10M10 22l-6 6"/>` },
  g_great:  { d: `<path d="M22 2h8v8L13 27l-8-8z" ${GF}/><path d="M22 2h8v8L13 27l-8-8z"/><path d="M4 17l11 11M9 23l-6 6M26 6L11 21" stroke-opacity=".5"/>` },
  g_short:  { d: `<path d="M20 6h6v6L15 23l-6-6z" ${GF}/><path d="M20 6h6v6L15 23l-6-6z"/><path d="M7 16l9 9M10 22l-5 5"/>` },
  g_blade:  { d: `<path d="M27 3C23 9 19 15 14 20l-3-3C16 12 21 7 27 3z" ${GF}/><path d="M27 3C23 9 19 15 14 20l-3-3C16 12 21 7 27 3z"/><path d="M8 15l9 9M11 21l-6 6"/>` },
  g_dagger: { d: `<path d="M22 6l4 4-9 9-4-4z" ${GF}/><path d="M22 6l4 4-9 9-4-4z"/><path d="M10 15l7 7M12 20l-6 6"/>` },
  g_axe:    { d: '<path d="M8 28L22 8"/><path d="M17 5c6-2 11 2 11 9-3-2-6-2-9 0z" fill="currentColor" fill-opacity=".3"/><path d="M17 5c6-2 11 2 11 9-3-2-6-2-9 0z"/>' },
  g_hammer: { d: '<path d="M9 28L21 10"/><path d="M15 4l12 8-4 6-12-8z" fill="currentColor" fill-opacity=".3"/><path d="M15 4l12 8-4 6-12-8z"/>' },
  g_mace:   { d: '<path d="M8 28l11-12"/><circle cx="21" cy="11" r="6" fill="currentColor" fill-opacity=".3"/><circle cx="21" cy="11" r="6"/><path d="M21 3v2M29 11h-2M26.7 5.3l-1.4 1.4M15.3 5.3l1.4 1.4M26.7 16.7l-1.4-1.4"/>' },
  g_staff:  { d: '<path d="M10 29L20 9"/><path d="M20 9c-2-3 0-6 3-6s5 3 3 6c-1 2-4 2-6 0z" fill="currentColor" fill-opacity=".3"/><path d="M20 9c-2-3 0-6 3-6s5 3 3 6c-1 2-4 2-6 0z"/>' },
  g_crystal:{ d: '<path d="M9 29l11-15"/><path d="M22 2l5 6-5 7-5-7z" fill="currentColor" fill-opacity=".4"/><path d="M22 2l5 6-5 7-5-7zM17 8h10"/>' },
  g_wand:   { d: '<path d="M7 26L19 14" stroke-width="3"/><path d="M23 4l1.5 4.5L29 10l-4.5 1.5L23 16l-1.5-4.5L17 10l4.5-1.5z" fill="currentColor" fill-opacity=".4"/><path d="M23 4l1.5 4.5L29 10l-4.5 1.5L23 16l-1.5-4.5L17 10l4.5-1.5z"/>' },
  g_scepter:{ d: '<path d="M9 29l9-14"/><path d="M15 13l4-8 2 4 3-3 1 6 3 1-6 4z" fill="currentColor" fill-opacity=".3"/><path d="M15 13l4-8 2 4 3-3 1 6 3 1-6 4z"/>' },
  g_bow:    { d: '<path d="M8 3c12 3 15 15 4 26"/><path d="M8 3c-2 9-2 17 4 26" stroke-opacity=".7" stroke-width="1.3"/><path d="M4 16h20M20 12l4 4-4 4"/>' },
  g_short_bow: { d: '<path d="M10 6c10 3 12 13 3 20"/><path d="M10 6c-2 7-1 14 3 20" stroke-opacity=".7" stroke-width="1.3"/><path d="M6 16h17M19 12.5l4 3.5-4 3.5"/>' },
  g_xbow:   { d: '<path d="M4 11c8-5 16-5 24 0"/><path d="M4 11l12 5 12-5" stroke-opacity=".7" stroke-width="1.3"/><path d="M16 9v19M13 28h6"/><path d="M16 5v4" stroke-width="2.6"/>' },
  g_plate:  { d: `<path d="M7 18c0-8 4-13 9-13s9 5 9 13v7H7z" ${GF}/><path d="M7 18c0-8 4-13 9-13s9 5 9 13v7H7z"/><path d="M10 16h12M16 16v9M12 19h2M18 19h2"/>` },
  g_hood:   { d: `<path d="M16 3c-6 4-10 10-10 17 0 4 2 7 4 8h12c2-1 4-4 4-8 0-7-4-13-10-17z" ${GF}/><path d="M16 3c-6 4-10 10-10 17 0 4 2 7 4 8h12c2-1 4-4 4-8 0-7-4-13-10-17z"/><path d="M11 23c0-5 2-8 5-8s5 3 5 8" fill="#000" fill-opacity=".6"/>` },
  g_cap:    { d: `<path d="M6 19c0-7 4-11 10-11s10 4 10 11z" ${GF}/><path d="M6 19c0-7 4-11 10-11s10 4 10 11z"/><path d="M3 20h26M16 8v11M11 9.5c-1 3-1 6 0 9.5M21 9.5c1 3 1 6 0 9.5" stroke-opacity=".6"/>` },
  g_coif:   { d: `<path d="M16 4c-6 0-10 5-10 12v10h5v-9c0-3 2-5 5-5s5 2 5 5v9h5V16c0-7-4-12-10-12z" ${GF}/><path d="M16 4c-6 0-10 5-10 12v10h5v-9c0-3 2-5 5-5s5 2 5 5v9h5V16c0-7-4-12-10-12z"/>` +
    '<path d="M9 10h.1M13 7h.1M19 7h.1M23 10h.1M8 15h.1M24 15h.1M8 20h.1M24 20h.1" stroke-width="2.4"/>' },
  // Brustpanzer: breite Schulterstücke, Halsausschnitt, gerade Unterkante mit Gürtel (bewusst kein Schildumriss)
  g_breast: { d: `<path d="M11 4c1 3 9 3 10 0l6 3-1 7c-2 1-2 3-2 5v8H8v-8c0-2 0-4-2-5L5 7z" ${GF}/><path d="M11 4c1 3 9 3 10 0l6 3-1 7c-2 1-2 3-2 5v8H8v-8c0-2 0-4-2-5L5 7z"/>` +
    '<path d="M8 22h16M16 8v14M10 14c2 2 4 2 6 1 2 1 4 1 6-1" stroke-opacity=".75"/><path d="M15 21h2v2h-2z" fill="currentColor"/>' },
  // Handschuh (Finger, Daumen, Stulpe) und Stiefel (Schaft, Fuß, Sohle)
  g_glove:  { d: `<path d="M10 28V14l-3-4c-1-1 0-3 2-2l3 3V5c0-2 3-2 3 0v7-9c0-2 3-2 3 0v9-8c0-2 3-2 3 0v9-6c0-2 3-2 3 0v12c0 4-2 7-5 7z" ${GF}/>` +
    '<path d="M10 28V14l-3-4c-1-1 0-3 2-2l3 3V5c0-2 3-2 3 0v7-9c0-2 3-2 3 0v9-8c0-2 3-2 3 0v9-6c0-2 3-2 3 0v12c0 4-2 7-5 7z"/><path d="M9 24h12" stroke-opacity=".7"/>' },
  g_boot:   { d: `<path d="M9 3h9v15l8 4c2 1 3 3 3 5v2H7v-4c0-3 2-5 2-8z" ${GF}/><path d="M9 3h9v15l8 4c2 1 3 3 3 5v2H7v-4c0-3 2-5 2-8z"/>` +
    '<path d="M9 8h9M7 26h22" stroke-opacity=".7"/>' },
  g_robe:   { d: `<path d="M11 4h10l3 6-1 3 4 15H5l4-15-1-3z" ${GF}/><path d="M11 4h10l3 6-1 3 4 15H5l4-15-1-3z"/><path d="M9 14h14M16 4l-2 4h4z"/>` },
  g_jerkin: { d: `<path d="M10 4l6 3 6-3 5 4-2 6v14H7V14L5 8z" ${GF}/><path d="M10 4l6 3 6-3 5 4-2 6v14H7V14L5 8z"/><path d="M16 7v21M14 12h4M14 16h4M14 20h4" stroke-opacity=".7"/>` },
  g_chain:  { d: `<path d="M10 4l6 2 6-2 6 5-3 4v15H7V13L4 9z" ${GF}/><path d="M10 4l6 2 6-2 6 5-3 4v15H7V13L4 9z"/>` +
    '<path d="M11 12h.1M16 12h.1M21 12h.1M11 17h.1M16 17h.1M21 17h.1M11 22h.1M16 22h.1M21 22h.1" stroke-width="2.4"/>' },
  g_ring:   { d: '<circle cx="16" cy="19" r="8"/><circle cx="16" cy="19" r="5" stroke-opacity=".5"/><path d="M12 9l4-6 4 6-4 3z" fill="currentColor" fill-opacity=".5"/><path d="M12 9l4-6 4 6-4 3z"/>' },
  g_amulet: { d: '<path d="M6 3c0 9 4 13 10 14 6-1 10-5 10-14" stroke-opacity=".7"/><path d="M16 16l6 6-6 7-6-7z" fill="currentColor" fill-opacity=".4"/><path d="M16 16l6 6-6 7-6-7z"/>' },
  g_shield: { d: `<path d="M16 3l11 4v8c0 7-5 12-11 14C10 27 5 22 5 15V7z" ${GF}/><path d="M16 3l11 4v8c0 7-5 12-11 14C10 27 5 22 5 15V7zM16 3v26M5 14h22" stroke-opacity=".8"/>` },
  g_book:   { d: `<path d="M6 5h16l4 3v19H10l-4-3z" ${GF}/><path d="M6 5h16l4 3v19H10l-4-3zM10 27V8h16M6 5l4 3"/><path d="M15 14l3-3 3 3-3 3z" fill="currentColor"/>` },
  g_quiver: { d: `<path d="M10 10h10l-2 18h-6z" ${GF}/><path d="M10 10h10l-2 18h-6z"/><path d="M12 10l-2-7M15 10V2M18 10l2-7M9 3l2 1M14 2h2M19 3l2 1"/>` },
  g_relic:  { d: `<path d="M12 12h8v14h-8z" ${GF}/><path d="M12 12h8v14h-8zM16 3v9M12 7h8M10 26h12"/><circle cx="16" cy="19" r="2" fill="currentColor"/>` },
  g_skull:  { d: `<path d="M8 15c0-6 3.5-10 8-10s8 4 8 10c0 3-2 5-3 6v4H11v-4c-1-1-3-3-3-6z" ${GF}/><path d="M8 15c0-6 3.5-10 8-10s8 4 8 10c0 3-2 5-3 6v4H11v-4c-1-1-3-3-3-6zM14 25v-3M18 25v-3"/><circle cx="12.5" cy="15" r="2" fill="currentColor"/><circle cx="19.5" cy="15" r="2" fill="currentColor"/>` },
  g_totem:  { d: `<path d="M11 4h10v24H11z" ${GF}/><path d="M11 4h10v24H11zM11 12h10M11 20h10M7 8l4 2M25 8l-4 2"/><circle cx="14" cy="8" r="1" fill="currentColor"/><circle cx="18" cy="8" r="1" fill="currentColor"/>` },
  g_talisman:{ d: `<circle cx="16" cy="17" r="11" ${GF}/><circle cx="16" cy="17" r="11"/><path d="M16 9v16M10 13l12 8M22 13l-12 8" stroke-opacity=".8"/><path d="M14 3h4v3h-4z"/>` },

  // Schamane: Blitzschlag, Totems, Kettenblitz, Sturmschlag, Ankh · Götze (Schildhand des Druiden) · Pfote (Wappen des Druiden)
  lightning:     { c: '#9fd0ff', d: '<path d="M8 13a5 5 0 0 1 9-4 4 4 0 0 1 7 3 3 3 0 0 1 0 6H9a3 3 0 0 1-1-5z" fill="currentColor" fill-opacity=".25"/><path d="M8 13a5 5 0 0 1 9-4 4 4 0 0 1 7 3 3 3 0 0 1 0 6H9a3 3 0 0 1-1-5z"/><path d="M16 18l-3 5h4l-2 6 6-8h-4l2-3z" fill="#fff3a0" stroke="#fff3a0" stroke-width="1"/>' },
  searing:       { c: '#ff7040', d: '<path d="M12 13h8v15h-8z" fill="currentColor" fill-opacity=".25"/><path d="M12 13h8v15h-8zM12 19h8M12 24h8M10 28h12"/><path d="M16 2c3 3 4 5 2 8-1 1.5-3 1.5-4 0-2-3 0-5 2-8z" fill="#ffb040" stroke="#ffb040" stroke-width="1"/>' },
  healingstream: { c: '#60d0ff', d: '<path d="M12 13h8v15h-8z" fill="currentColor" fill-opacity=".25"/><path d="M12 13h8v15h-8zM12 19h8M12 24h8M10 28h12"/><path d="M16 2c2.5 3 4 5 4 6.5a4 4 0 0 1-8 0C12 7 13.5 5 16 2z" fill="#a0e8ff" stroke="#a0e8ff" stroke-width="1"/>' },
  earthbind:     { c: '#c8a060', d: '<path d="M12 6h8v18h-8z" fill="currentColor" fill-opacity=".25"/><path d="M12 6h8v18h-8zM12 12h8M12 18h8"/><path d="M14 9h.1M18 9h.1" stroke-width="2.4"/><ellipse cx="16" cy="26" rx="13" ry="3" stroke-opacity=".8"/><ellipse cx="16" cy="26" rx="8" ry="1.6" stroke-opacity=".5"/>' },
  chainlightning:{ c: '#9fd0ff', d: '<path d="M4 8l6 5-3 3 7 4M14 20l4-6 4 4 6-6" stroke-width="2.2"/><circle cx="4" cy="8" r="2" fill="currentColor"/><circle cx="14" cy="20" r="2" fill="currentColor"/><circle cx="28" cy="12" r="2" fill="currentColor"/>' },
  stormstrike:   { c: '#9fd0ff', d: '<path d="M5 27L19 13l2-6 6-2-2 6-6 2" fill="currentColor" fill-opacity=".2"/><path d="M5 27L19 13M8 20l4 4"/><path d="M24 14l-4 6h4l-2 6 6-8h-4l2-4z" fill="#fff3a0" stroke="#fff3a0" stroke-width="1"/>' },
  ankh:          { c: '#ffd060', d: '<ellipse cx="16" cy="9" rx="4.5" ry="6" stroke-width="2.4"/><path d="M7 16h18M16 15v14" stroke-width="2.6"/>' },
  g_idol:   { d: `<path d="M12 4h8v6h-8zM9 10h14v7H9zM12 17h8v10h-8z" ${GF}/><path d="M12 4h8v6h-8zM9 10h14v7H9zM12 17h8v10h-8zM10 27h12"/><path d="M14.5 7h.1M17.5 7h.1" stroke-width="2.2"/>` },
  g_paw:    { d: `<ellipse cx="16" cy="21" rx="7" ry="6" ${GF}/><ellipse cx="16" cy="21" rx="7" ry="6"/><circle cx="7" cy="13" r="2.6" fill="currentColor"/><circle cx="12.5" cy="8" r="2.6" fill="currentColor"/><circle cx="19.5" cy="8" r="2.6" fill="currentColor"/><circle cx="25" cy="13" r="2.6" fill="currentColor"/>` },

  // Völker
  r_human:  { c: '#6b9be8', d: `<path d="M5 24L4 10l7 6 5-9 5 9 7-6-1 14z" ${GF}/><path d="M5 24L4 10l7 6 5-9 5 9 7-6-1 14z"/><path d="M5 28h22"/><circle cx="16" cy="19" r="1.8" fill="currentColor"/>` },
  r_dwarf:  { c: '#d08a3c', d: `<path d="M8 14c0-6 3.5-9 8-9s8 3 8 9z" ${GF}/><path d="M8 14c0-6 3.5-9 8-9s8 3 8 9zM6 14h20M16 5v9"/>` +
    `<path d="M9 18c0 6 3 10 7 11 4-1 7-5 7-11" ${GF}/><path d="M9 18c0 6 3 10 7 11 4-1 7-5 7-11M14 21v5M18 21v5" /><path d="M12 17h.1M20 17h.1" stroke-width="2.6"/>` },
  r_elf:    { c: '#a98cff', d: `<path d="M19 4a12 12 0 1 0 9 19A10 10 0 1 1 19 4z" ${GF}/><path d="M19 4a12 12 0 1 0 9 19A10 10 0 1 1 19 4z"/>` +
    '<path d="M23 9l1.2 2.8 2.8 1.2-2.8 1.2L23 17l-1.2-2.8L19 13l2.8-1.2z" fill="currentColor"/>' },
  r_orc:    { c: '#5fbf3a', d: `<path d="M7 10c0-4 4-6 9-6s9 2 9 6v8c0 5-4 9-9 9s-9-4-9-9z" ${GF}/><path d="M7 10c0-4 4-6 9-6s9 2 9 6v8c0 5-4 9-9 9s-9-4-9-9z"/>` +
    '<path d="M10 12l4 2.5M22 12l-4 2.5M10 22h12"/><path d="M11.5 22l-1-6M20.5 22l1-6" stroke="#fff" stroke-width="2.4"/>' },
  r_gnome:  { c: '#ff86c8', d: '<path d="M16 3v4M16 25v4M3 16h4M25 16h4M6.8 6.8l2.8 2.8M22.4 22.4l2.8 2.8M6.8 25.2l2.8-2.8M22.4 9.6l2.8-2.8" stroke-width="3.6"/>' +
    `<circle cx="16" cy="16" r="8" ${GF}/><circle cx="16" cy="16" r="8"/><circle cx="16" cy="16" r="3"/>` },
  r_troll:  { c: '#3cc4b4', d: `<path d="M9 9c0-2 3-3 7-3s7 1 7 3v9c0 6-3 10-7 11-4-1-7-5-7-11z" ${GF}/><path d="M9 9c0-2 3-3 7-3s7 1 7 3v9c0 6-3 10-7 11-4-1-7-5-7-11z"/>` +
    '<path d="M16 6V2M13 6.3l-1.5-3.3M19 6.3l1.5-3.3"/><path d="M11 14l4 1.2M21 14l-4 1.2" stroke-width="2.4"/><path d="M12 23c-3 0-5-2-5-5M20 23c3 0 5-2 5-5" stroke="#fff"/>' },
  r_tauren: { c: '#c8925a', d: `<path d="M11 9h10l2 6-2 8c-1 3-3 5-5 5s-4-2-5-5l-2-8z" ${GF}/><path d="M11 9h10l2 6-2 8c-1 3-3 5-5 5s-4-2-5-5l-2-8z"/>` +
    '<path d="M11 10C6 10 3 7 3 3M21 10c5 0 8-3 8-7" stroke-width="2.4"/><path d="M9 13l-4 1.5M23 13l4 1.5"/><circle cx="16" cy="25.5" r="2"/><path d="M13 15h.1M19 15h.1" stroke-width="2.6"/>' },
  r_revenant:{ c: '#8fb39a', d: `<path d="M8 14c0-6 3.5-10 8-10s8 4 8 10c0 2-1 4-2 5H10c-1-1-2-3-2-5z" ${GF}/><path d="M8 14c0-6 3.5-10 8-10s8 4 8 10c0 2-1 4-2 5H10c-1-1-2-3-2-5z"/>` +
    '<path d="M10 19v4c0 3 2 5 6 5s6-2 6-5v-4M13 19v5M16 19v6M19 19v5" stroke-opacity=".75"/><path d="M16 4l-1 4 2 2-1 3" stroke-opacity=".8"/>' +
    '<circle cx="12.5" cy="14" r="2" fill="currentColor"/><circle cx="19.5" cy="14" r="2" fill="currentColor"/>' },
});

// Gegenstandsart (deutsches Nomen) → Symbol
const GEAR_ICON = {
  Langschwert: 'g_sword', Breitschwert: 'g_sword', 'Zweihänder': 'g_great', Kurzschwert: 'g_short', Klinge: 'g_blade', Dolch: 'g_dagger',
  Streitaxt: 'g_axe', Kriegshammer: 'g_hammer', Streitkolben: 'g_mace', Stab: 'g_staff', Kristallstab: 'g_crystal',
  Zauberstab: 'g_wand', Zepter: 'g_scepter', Langbogen: 'g_bow', Kurzbogen: 'g_short_bow', Armbrust: 'g_xbow',
  Plattenhelm: 'g_plate', Kapuze: 'g_hood', Lederkappe: 'g_cap', Kettenhaube: 'g_coif',
  Brustplatte: 'g_breast', Robe: 'g_robe', Lederwams: 'g_jerkin', Kettenhemd: 'g_chain',
  Ring: 'g_ring', Amulett: 'g_amulet', Talisman: 'g_talisman',
  Schild: 'g_shield', Zauberbuch: 'g_book', Parierdolch: 'g_dagger', 'Köcher': 'g_quiver', Reliquie: 'g_relic', 'Schädel': 'g_skull', Totem: 'g_totem', 'Götze': 'g_idol',
  Streithammer: 'g_hammer', Ritualdolch: 'g_dagger',
  Panzerhandschuhe: 'g_glove', Kettenhandschuhe: 'g_glove', Lederhandschuhe: 'g_glove', Handschuhe: 'g_glove',
  Plattenstiefel: 'g_boot', Kettenstiefel: 'g_boot', Lederstiefel: 'g_boot', Sandalen: 'g_boot',
};
// Leere Ausrüstungsplätze
const SLOT_ICON = { weapon: 'g_sword', offhand: 'g_shield', head: 'g_plate', chest: 'g_breast', hands: 'g_glove', feet: 'g_boot', trinket: 'g_ring' };
// Wappen der Klassen (Klassenauswahl, Talentkarten) – in der Klassenfarbe gezeichnet
const CLASS_ICON = { warrior: 'g_sword', mage: 'g_staff', rogue: 'g_dagger', hunter: 'g_bow', priest: 'g_mace', paladin: 'g_shield', warlock: 'g_skull', druid: 'g_paw', shaman: 'g_totem' };

// Wappen der Völker – in der Farbe des Volkes
const RACE_ICON = { human: 'r_human', dwarf: 'r_dwarf', elf: 'r_elf', orc: 'r_orc', gnome: 'r_gnome', troll: 'r_troll', tauren: 'r_tauren', revenant: 'r_revenant' };
const raceIcon = id => iconSvg(RACE_ICON[id] || 'crest');

const gearIconId =type => GEAR_ICON[type] || 'g_sword';
const itemIcon = item => iconSvg(gearIconId(item.type), RARITIES[item.rarity].color);
// Symbol eines Stapels (Trank, Schriftrolle, Elixier)
const stackIcon = s => iconSvg(s.id);

// SVG eines Symbols; color überschreibt die Farbe (z. B. Seltenheit). Unbekannte IDs zeigen ein Fragezeichen.
function iconSvg(id, color) {
  const ic = ICONS[id];
  if (!ic) return '<svg class="icon" viewBox="0 0 32 32"><text x="16" y="22" text-anchor="middle" font-size="18" fill="#ccc">?</text></svg>';
  return `<svg class="icon" viewBox="0 0 32 32" style="color:${color || ic.c}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ic.d}</svg>`;
}

const iconColor = id => (ICONS[id] ? ICONS[id].c : '#888');
