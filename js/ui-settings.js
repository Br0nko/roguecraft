'use strict';
// Einstellungen, Tastenbelegung, Spielstand sichern und laden.
// (Teil der Oberfläche – früher main.js; Reihenfolge in index.html beachten: Code beim Laden nutzt nur Früheres)

// ---------------------------------------------------------------- Einstellungen

// Reiter: Allgemein (Sprache, Hilfen, Daten), Darstellung & Ton, Steuerung (mit Tastenbelegung)
const SETTINGS_TABS = [['general', 'Allgemein'], ['display', 'Darstellung & Ton'], ['controls', 'Steuerung']];

const KEY_NAMES = {
  ab1: 'Fähigkeit 1', ab2: 'Fähigkeit 2', ab3: 'Fähigkeit 3', ab4: 'Fähigkeit 4', ab5: 'Fähigkeit 5 (Spezialisierung)', heal: 'Heiltrank', mana: 'Manatrank',
  wait: 'Warten', explore: 'Erkunden', stairs: 'Treppe hinab / zur Treppe', target: 'Ziel wechseln',
  char: 'Charakter: Ausrüstung & Werte', talents: 'Talente', codex: 'Kompendium', help: 'Handbuch (Spielmechanik & Legende)', log: 'Log-Fenster',
  orders: 'Begleiter-Befehl wechseln', quests: 'Questlog', burst: 'Gefährte: Jetzt!',
  zoomIn: 'Karte vergrößern', zoomOut: 'Karte verkleinern',
};

// Taste für eine Aktion abfragen (Reiter „Tastenbelegung“); null = keine Abfrage aktiv
let rebinding = null;

// Oberflächengröße und Kartenschrift anwenden
function applyDisplay() {
  document.body.style.zoom = Settings.uiScale;
  fitViewport();
  setMapFont(Settings.mapFont);
}

// Die Oberfläche füllt genau das Fenster (geteilt durch die Oberflächengröße, weil zoom alle Längen vergrößert)
function fitViewport() {
  const z = Settings.uiScale || 1, root = document.documentElement.style;
  root.setProperty('--app-w', window.innerWidth / z + 'px');
  root.setProperty('--app-h', window.innerHeight / z + 'px');
  layoutPanels(window.innerWidth / z, window.innerHeight / z);
  fitMap();
}

// Spielbildschirm: breite Fenster in drei Spalten (links Einheiten + Log, rechts Minikarte, Effekte, Hinweise + Beute),
// sonst alles in einer Seitenleiste rechts neben der Karte. Die Fenster werden nur beim Wechsel umgehängt.
const PANELS_WIDE = { 'game-left': ['player-frame', 'target-frame', 'pet-frame', 'log-frame'], 'game-right': ['minimap-frame', 'buff-frame', 'loot-frame'] };
const PANELS_NARROW = ['player-frame', 'target-frame', 'pet-frame', 'buff-frame', 'minimap-frame', 'loot-frame', 'log-frame'];
let panelsWide = null;
function layoutPanels(w, h) {
  const wide = w >= 1180 && w / h >= 1.45, layout = document.querySelector('.game-layout');
  if (!layout || wide === panelsWide) return;
  panelsWide = wide;
  layout.classList.toggle('wide3', wide);
  if (wide) for (const [col, ids] of Object.entries(PANELS_WIDE)) ids.forEach(id => $(col).appendChild($(id)));
  else PANELS_NARROW.forEach(id => $('game-left').appendChild($(id)));
}
window.addEventListener('resize', fitViewport);

// Seed teilen: in die Zwischenablage (mit Rückfall, falls der Browser das nicht erlaubt)
function copySeed(seed) {
  copyText(seed, T`Seed ${seed} kopiert – bei „Neues Abenteuer“ unter „Bereit“ eintragen.`);
}

// ---------------------------------------------------------------- Spielstand sichern
// Alle Daten des Spiels (localStorage-Schlüssel „roguecraft.*“) als JSON-Datei herunterladen bzw. wieder einlesen

const SAVE_PREFIX = STORE_PREFIX, SAVE_FILE_VERSION = 1;

// Form einer Spielstand-Datei: { game: 'roguecraft', version, data: { 'roguecraft.…': Text } }. Fortschritt, Kompendium
// und Ehrenhalle müssen lesbar sein (sonst würde ein beschädigter Stand den funktionierenden ersetzen).
function validSaveFile(f) {
  if (!f || f.game !== 'roguecraft' || !f.data || typeof f.data !== 'object' || Array.isArray(f.data)) return false;
  const entries = Object.entries(f.data).filter(([k]) => k.startsWith(SAVE_PREFIX));
  if (!entries.length || entries.some(([, v]) => typeof v !== 'string')) return false;
  const reads = (k, ok) => { if (!(k in f.data)) return true; try { return ok(JSON.parse(f.data[k])); } catch { return false; } };
  const obj = x => x && typeof x === 'object' && !Array.isArray(x);
  return reads(STORE_KEYS.meta, obj) && reads(STORE_KEYS.codex, obj) && reads(STORE_KEYS.history, Array.isArray);
}

// „Alles zurücksetzen“: wie beim allerersten Start – laufendes Abenteuer, Vermächtnis, Ruhm, Erfolge, Ehrenhalle,
// Kompendium und Handbuch/Tutorial. Nur die Einstellungen
// (Sprache, Tasten, Darstellung) bleiben; die Tutorial-Hinweise werden wieder eingeschaltet.
const RESET_ALL_TEXT = () => T('Löscht das laufende Abenteuer, Vermächtnis, Ruhm, Erfolge, Ehrenhalle, Kompendium und Handbuch – die Hinweise beginnen von vorn. Nur die Einstellungen bleiben.');
function resetAll() {
  for (const k of Object.keys(localStorage)) if (k.startsWith(SAVE_PREFIX) && k !== SETTINGS_KEY) localStorage.removeItem(k);
  Settings.tutorial = true;
  Settings.save();
  G.importing = true;   // beim Neuladen nicht den alten Stand speichern
  location.reload();
}

function exportSave() {
  if (RUN && !RUN.over) Save.store(true);   // sofort – die Datei liest gleich den Speicher
  Codex.save();
  const data = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k.startsWith(SAVE_PREFIX)) data[k] = localStorage.getItem(k);
  }
  const blob = new Blob([JSON.stringify({ game: 'roguecraft', version: SAVE_FILE_VERSION, date: new Date().toISOString(), data }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `roguecraft-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  UI.info(T('Spielstand exportiert.'));
}

function importSave() {
  const input = document.createElement('input');
  input.type = 'file'; input.accept = '.json,application/json';
  input.onchange = () => {
    const file = input.files[0];
    if (!file) return;
    file.text().then(text => {
      let parsed = null;
      try { parsed = JSON.parse(text); } catch { /* unten gemeldet */ }
      if (!validSaveFile(parsed)) return UI.error(T('Das ist keine gültige Spielstand-Datei.'));
      if (parsed.version > SAVE_FILE_VERSION) return UI.error(T('Die Datei stammt aus einer neueren Fassung des Spiels.'));
      confirmBox(T('Spielstand importieren?'), T('Alle aktuellen Daten in diesem Browser werden ersetzt.') + ' ' + T('Der bisherige Stand wird vorher automatisch als Datei gesichert.'), T('Importieren'), () => {
        exportSave();   // Sicherung des bisherigen Stands (Download), bevor er ersetzt wird
        const old = Object.fromEntries(Object.keys(localStorage).filter(k => k.startsWith(SAVE_PREFIX)).map(k => [k, localStorage.getItem(k)]));
        try {
          for (const k of Object.keys(old)) localStorage.removeItem(k);
          for (const [k, v] of Object.entries(parsed.data)) if (k.startsWith(SAVE_PREFIX)) localStorage.setItem(k, v);
        } catch {
          // z. B. Speicher voll: den vorherigen Stand vollständig zurückschreiben
          for (const k of Object.keys(localStorage)) if (k.startsWith(SAVE_PREFIX)) localStorage.removeItem(k);
          for (const [k, v] of Object.entries(old)) { try { localStorage.setItem(k, v); } catch { /* best effort */ } }
          closeOverlay();
          return UI.error(T('Speichern nicht möglich – der Browser-Speicher ist voll oder gesperrt.'));
        }
        G.importing = true;   // beim Neuladen nicht den alten Run darüber speichern
        setTimeout(() => location.reload(), 800);   // dem Download der Sicherung Zeit lassen
      }, closeOverlay, { noSpace: true, instant: true });
    });
  };
  input.click();
}

// tipsNote: Bestätigung nach dem Zurücksetzen der Hinweise (steht in der Zeile, damit sie auch im Hauptmenü sichtbar ist)
// sel: [Zeile, Knopf] der Tastaturauswahl (bleibt nach Rückfragen erhalten)
function openSettings(tab = 'general', tipsNote = '', sel = null) {
  rebinding = null;
  const option = (key, value, label, off = false) => off
    ? `<button class="race disabled">${label}</button>`
    : `<button class="race ${Settings[key] === value ? 'sel' : ''}" data-act="set:${key}:${value}">${label}</button>`;
  // An/Aus-Knopf für eine Einstellung
  const toggle = (key, label) => `<button class="race ${Settings[key] ? 'sel' : ''}" data-act="tog:${key}">${Settings[key] ? '✓ ' : ''}${label}</button>`;
  const onOff = key => option(key, true, T('An')) + option(key, false, T('Aus'));
  let keyMsg = '';
  // Tastatur: gewählte Zeile (Index unter allen Zeilen mit Knöpfen) und darin der gewählte Knopf; null = keine Auswahl
  let [selRow, selBtn] = sel || [null, 0];
  // note: kurze Zeile unter den Knöpfen (nur für Meldungen) · tip: Erklärung als Tooltip am Namen der Zeile (ⓘ)
  const optRow = (label, buttons, note = '', tip = '') => `<tr><td${tip ? ` data-tip="${esc(`<div class="tt-desc">${tip}</div>`)}"` : ''}>${label}${tip ? ' <small class="muted">ⓘ</small>' : ''}</td>` +
    `<td>${buttons}${note ? `<br><small>${note}</small>` : ''}</td></tr>`;
  const draw = () => {
    const tabs = tabStrip(SETTINGS_TABS, tab);
    const head = `<h2>${T('Einstellungen')}</h2><div class="cx-tabs">${tabs}</div>`;
    // Feste Fenstergröße für alle Reiter (setwin); nur der Inhalt scrollt
    const help = keyHelp([KH.grid(), ['Enter', T('ausführen')], KH.tab(), KH.close()]);
    const page = (body, btns = closeBtn()) => { OV.html = head + `<div class="set-body">${body}</div><div class="ov-btns">${btns}</div>` + help; };
    $('overlay-box').classList.add('wide', 'setwin');
    if (tab === 'controls') {
      page(`<table class="keys settings controls">` +
        setHead(T('Optionen')) +
        // Layout zuerst: es bestimmt die Bewegungstasten in der Liste darunter
        optRow(T('Tastaturlayout'), option('layout', 'qwertz', 'QWERTZ') + option('layout', 'qwerty', 'QWERTY')) +
        optRow(T('Automatisches Laufen'), option('autoSpeed', 'slow', T('Langsam')) + option('autoSpeed', 'normal', T('Normal')) + option('autoSpeed', 'fast', T('Schnell'))) +
        optRow(T('Erkunden hält an bei'), toggle('stopLoot', T('Beute')) + toggle('stopNpc', T('Personen')) + toggle('stopEvent', T('Orten & Begegnungen'))) +
        optRow(T('Gamepad'), onOff('gamepad'), Pad.connected() ? `<span class="up">✓ ${T('verbunden')}</span>` : T('nicht verbunden')) +
        // Bedienung der Belegung als Tooltip (ⓘ) wie bei den übrigen Zeilen
        // Gamepad-Modus: Knöpfe statt Tasten (Belegen nur mit der Tastatur)
        `<tr class="set-sec"><th colspan="2" data-tip="${esc(`<div class="tt-desc">${Pad.on ? T('Tastenbelegung: Gamepad ausschalten oder trennen.') : T`Klick oder Enter: neu belegen. Fest: Bewegung, Ziffernblock, Esc, F1, ⇧+1–${HOTBAR_SIZE}.`}</div>`)}">${Pad.on ? T('Knöpfe') : T('Tasten')} <small class="muted">ⓘ</small></th></tr>` +
        controlsRows() +
        // Eigene Zeile, damit der Knopf auch per Tastatur (↑ ↓, Enter) erreichbar ist
        (Pad.on ? '' : optRow(T('Tastenbelegung'), `<button class="btn small-btn" data-act="bindreset">${T('Standardbelegung')}</button>`)) +
        '</table>' +
        (keyMsg ? `<p class="legacy-msg center down">${esc(keyMsg)}</p>` : ''));
    } else if (tab === 'display') {
      page(`<table class="keys settings">` +
        optRow(T('Oberflächengröße'), [0.9, 1, 1.1, 1.25].map(v => option('uiScale', v, Math.round(v * 100) + '%')).join('')) +
        optRow(T('Kartenschrift'), option('mapFont', 'normal', T('Normal')) + option('mapFont', 'large', T('Groß'))) +
        optRow(T('Farbenblind-Modus'), onOff('colorblind'), '', T('Seltenheit, Truhen und Boss-Angriffe zusätzlich mit Zeichen')) +
        optRow(T('Einblendungen auf der Karte'), onOff('floaters'), '', T('Schadenszahlen und kurze Meldungen über den Figuren')) +
        optRow(T('Bildschirmwackeln'), onOff('shake'), '', T('Bei großem Schaden')) +
        optRow(T('Geräusche'), onOff('sound')) +
        // Lautstärke nur wählbar, solange der Ton an ist
        optRow(T('Lautstärke'), [0.25, 0.5, 0.75, 1].map(v => option('volume', v, Math.round(v * 100) + '%', !Settings.sound)).join('')) +
        '</table>');
    } else {
      page(`<table class="keys settings">` +
        optRow(T('Sprache'), option('lang', 'de', 'Deutsch') + option('lang', 'en', 'English')) +
        optRow(T('Rückfragen'), onOff('confirm'), '', T('Vor endgültigen Aktionen nachfragen (z. B. Hinabsteigen trotz Beute, Verkauf wertvoller Teile)')) +
        optRow(T('Hinweise'), onOff('tutorial') + `<button class="btn small-btn" data-act="tipsreset">${T('Hinweise zurücksetzen')}</button>`,
          tipsNote ? `<span class="up">✓ ${tipsNote}</span>` : '', T('Kurze Erklärungen beim ersten Erleben – das Handbuch sammelt sie auch ohne')) +
        optRow(T('Spielstand'), `<button class="btn small-btn" data-act="export">${T('Spielstand exportieren')}</button>` +
          // Import schreibt den Speicher – im Dev-Modus gesperrt wie „Alles zurücksetzen“
          (DEV_STATE.on ? `<button class="btn small-btn disabled">${T('Spielstand importieren')}</button>` : `<button class="btn small-btn" data-act="import">${T('Spielstand importieren')}</button>`), '', T('Fortschritt, Vermächtnis und Einstellungen als Datei sichern oder laden')) +
        // Endgültige Aktionen: als Warnung gestaltet, Einzelheiten im Tooltip
        optRow(T('Zurücksetzen'), DEV_STATE.on ? `<button class="btn small-btn disabled">${T('Alles zurücksetzen')}</button>`
          : `<button class="btn small-btn warn" data-act="resetall" data-tip="${esc(`<div class="tt-desc">${RESET_ALL_TEXT()}</div>`)}">${T('Alles zurücksetzen')}</button>`,
          DEV_STATE.on ? T('Im Dev-Modus nicht möglich') : '') +
        '</table>');   // Balance-Messung: tools/measure.html
    }
    markSelection();
  };
  // Zeilen mit Knöpfen (nur sie lassen sich per Tastatur wählen)
  const rowsWithButtons = () => [...$('overlay-box').querySelectorAll('.set-body tr')].filter(tr => tr.querySelector('button'));
  const markSelection = () => {
    if (selRow === null) return;
    const rows = rowsWithButtons();
    if (!rows.length) { selRow = null; return; }
    selRow = clamp(selRow, 0, rows.length - 1);
    const tr = rows[selRow], btns = [...tr.querySelectorAll('button')];
    selBtn = clamp(selBtn, 0, btns.length - 1);
    tr.classList.add('kbd-sel');
    btns[selBtn].classList.add('kbd-focus');
    revealRow(tr);
    // Tooltip des Knopfs – sonst die Erklärung der Zeile (ⓘ)
    const tipEl = btns[selBtn].dataset.tip ? btns[selBtn] : tr.querySelector('[data-tip]');
    if (tipEl) showTip(tipEl); else hideTip();
  };
  const back = (note = '') => { closeOverlay(); openSettings(tab, note, [selRow, selBtn]); };
  const setTab = id => { tab = id; selRow = null; hideTip(); draw(); const body = $('overlay-box').querySelector('.set-body'); if (body) body.scrollTop = 0; };
  const step = dir => { setTab(cycleTab(SETTINGS_TABS, tab, dir)); };
  // ↑ ↓: Zeile wählen (in Reitern ohne Knöpfe wird geblättert); der Knopf startet bei der aktuellen Einstellung
  const moveRow = dir => {
    const rows = rowsWithButtons();
    if (!rows.length) { const body = $('overlay-box').querySelector('.set-body'); if (body) body.scrollTop += dir * SCROLL_STEP; return; }
    selRow = selRow === null ? (dir > 0 ? 0 : rows.length - 1) : clamp(selRow + dir, 0, rows.length - 1);
    const btns = [...rows[selRow].querySelectorAll('button')];
    selBtn = Math.max(0, btns.findIndex(b => b.classList.contains('sel')));
    draw();
  };
  // ← →: Knopf in der Zeile markieren – übernommen wird erst mit Enter (sonst schaltet z. B. das Gamepad sich selbst ab)
  const moveBtn = dir => {
    const btns = [...rowsWithButtons()[selRow].querySelectorAll('button')];
    selBtn = clamp(selBtn + dir, 0, btns.length - 1);
    draw();
  };
  const pressSelected = () => {
    const b = rowsWithButtons()[selRow].querySelectorAll('button')[selBtn];
    if (b && b.dataset.act && !b.classList.contains('disabled')) actions['*'](b.dataset.act);
  };
  // Neue Taste übernehmen; liegt sie schon auf einer anderen Aktion, tauschen beide
  const captureKey = e => {
    e.preventDefault();
    if (e.pad && e.code !== 'Escape') return;   // Gamepad-Knöpfe belegen keine Tasten (B bricht ab)
    const a = rebinding, c = e.code;
    rebinding = null; keyMsg = '';
    if (c === 'Escape') return draw();
    // Fest bzw. nicht belegbar: Bewegung, Esc, Ziffernblock, Umschalt/Strg/Alt (Kombinationen) und F1 (Hilfe)
    if (FIXED_KEYS.includes(c) || /^(Numpad|Shift|Control|Alt|Meta)/.test(c) || c === 'F1') { keyMsg = T`${keyLabel(c)} ist fest belegt.`; return draw(); }
    const other = actionForKey(c), old = keyCode(a);
    if (other && other !== a) { Settings.keys[other] = old; keyMsg = T`${T(KEY_NAMES[other])} liegt jetzt auf ${keyLabel(old)}.`; }
    // Fenster-Aktionen (Anlegen, Neu würfeln …) haben in Fenstern Vorrang: dort öffnet bzw. schließt die Taste nichts
    else if (WINDOW_KEYS.includes(c) && TOGGLE_ACTIONS.includes(a)) keyMsg = T`${keyLabel(c)} ist in Fenstern belegt – dort schließt Esc.`;
    Settings.keys[a] = c;
    for (const k of Object.keys(Settings.keys)) if (Settings.keys[k] === KEY_DEFAULTS[k]) delete Settings.keys[k];
    Settings.save();
    if (RUN) UI.refresh();
    draw();
  };
  // Vorschau beim Einschalten: man sieht bzw. hört gleich, was sich ändert
  const preview = (key, value) => {
    if ((key === 'sound' && value) || key === 'volume') Sound.play('loot');
    if (!RUN || RUN.over || !value) return;
    if (key === 'shake') UI.shake();
    if (key === 'floaters') floater(RUN.player, '123', '#ffd100', true);
  };
  const actions = {
    close: closeOverlay,
    '*': a => {
      const [kind, key, raw] = a.split(':');
      if (kind === 't') { rebinding = null; setTab(key); }
      else if (kind === 'bind') { rebinding = key; keyMsg = ''; draw(); }
      else if (kind === 'bindreset') { Settings.keys = {}; Settings.save(); rebinding = null; keyMsg = ''; if (RUN) UI.refresh(); draw(); }
      else if (kind === 'tipsreset') {
        // Mit Rückfrage; beide Wege führen zurück in die Einstellungen
        confirmBox(T('Hinweise zurücksetzen?'), T('Einführung und alle Hinweise erscheinen erneut. Das Handbuch bleibt vollständig.'), T('Zurücksetzen'),
          () => { Tutorial.reset(); openSettings(tab, T('Die Hinweise erscheinen wieder.'), [selRow, selBtn]); }, () => back());
      }
      else if (kind === 'tog') { Settings[key] = !Settings[key]; Settings.save(); draw(); }
      else if (kind === 'export') exportSave();
      else if (kind === 'import' && !DEV_STATE.on) importSave();
      else if (kind === 'set') {
        const value = raw === 'true' ? true : raw === 'false' ? false : isNaN(Number(raw)) ? raw : Number(raw);
        Settings[key] = value;
        Settings.save();
        if (key === 'lang') { applyLanguage(); rerenderScreen(); }
        if (key === 'uiScale' || key === 'mapFont') applyDisplay();
        if (RUN) { RUN.dirty = true; UI.refresh(); }
        preview(key, value);
        draw();
      } else if (kind === 'resetall') {
        confirmBox(T('Alles zurücksetzen?'), RESET_ALL_TEXT() + ' ' + T('Das lässt sich nicht rückgängig machen.'), T('Alles zurücksetzen'),
          resetAll, () => back(), { noSpace: true, instant: true });
      }
    },
  };
  openOverlay('', e => {
    const c = e.code;
    if (rebinding) return captureKey(e);
    // Esc schließt (nur Esc – die Handbuch-Taste gehört dem Handbuch); eine markierte Zeile ist keine eigene Ebene
    if (c === 'Escape') { e.preventDefault(); return closeOverlay(); }
    if (c === 'Tab') { e.preventDefault(); return step(e.shiftKey ? -1 : 1); }
    if (isUp(c)) { e.preventDefault(); return moveRow(-1); }
    if (isDown(c)) { e.preventDefault(); return moveRow(1); }
    if (c === 'Home' || c === 'End') { e.preventDefault(); return moveRow(c === 'Home' ? -1e4 : 1e4); }   // erste bzw. letzte Zeile
    // ← → wählen den Knopf der gewählten Zeile (Reiter wechselt nur Tab)
    const dx = isRight(c) ? 1 : isLeft(c) ? -1 : 0;
    if (dx) { e.preventDefault(); if (selRow !== null) moveBtn(dx); return; }
    if (c === 'Enter' && selRow !== null) { e.preventDefault(); return pressSelected(); }
  }, actions, undefined, { reopen: () => openSettings(tab, '', [selRow, selBtn]) });
  draw();
}
