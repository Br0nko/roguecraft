'use strict';
// Tastatur- und Maussteuerung, Tooltips, Start der Oberfläche.
// (Teil der Oberfläche – früher main.js; Reihenfolge in index.html beachten: Code beim Laden nutzt nur Früheres)

// ---------------------------------------------------------------- Tastatur

// Diagonal läuft man mit zwei Richtungstasten zugleich (z. B. W+A oder ↑+←) oder mit dem Ziffernblock
const MOVE_KEYS = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0],
  Numpad8: [0, -1], Numpad2: [0, 1], Numpad4: [-1, 0], Numpad6: [1, 0],
  Numpad7: [-1, -1], Numpad9: [1, -1], Numpad1: [-1, 1], Numpad3: [1, 1],
};
const ORTHO_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyS', 'KeyA', 'KeyD'];

// Tastenkombination für Diagonalen: Ein einzelner Druck wartet CHORD_MS auf eine zweite, quer dazu liegende Taste.
// Wird eine Taste gehalten (auch bei Tastenwiederholung), ergibt jede quer dazu gedrückte Taste sofort die Diagonale.
const CHORD_MS = 70;
const heldDirs = new Set();
let chord = null;

function fireChord() {
  const c = chord;
  chord = null;
  if (c && RUN && !RUN.over && G.screen === 'game' && !G.overlay) playerMove(c.dx, c.dy);
}

function queueMove(code, repeat) {
  const [dx, dy] = MOVE_KEYS[code];
  const cross = ([ox, oy]) => (ox && !dx) || (oy && !dy);
  if (chord) {
    if (cross([chord.dx, chord.dy])) { clearTimeout(chord.timer); chord.dx ||= dx; chord.dy ||= dy; fireChord(); }
    return;
  }
  const other = [...heldDirs].filter(k => k !== code).map(k => MOVE_KEYS[k]).find(cross);
  if (other) return playerMove(dx || other[0], dy || other[1]);
  if (repeat) return playerMove(dx, dy);
  chord = { dx, dy, timer: setTimeout(fireChord, CHORD_MS) };
}

document.addEventListener('keyup', e => heldDirs.delete(e.code));
window.addEventListener('blur', () => heldDirs.clear());

// Was die frei belegbaren Aktionen tun (Belegung: KEY_DEFAULTS / Settings.keys)
const KEY_ACTIONS = {
  ab1: () => useAbility(0), ab2: () => useAbility(1), ab3: () => useAbility(2), ab4: () => useAbility(3), ab5: () => useAbility(4),
  heal: () => usePotion('heal'), mana: () => usePotion('mana'),
  wait: () => playerWait(), explore: () => Auto.explore(),
  stairs: () => { const p = RUN.player; return tileAt(p.x, p.y) === TILE.STAIRS ? tryDescend() : Auto.travelToStairs(); },
  target: e => cycleTarget(e.shiftKey ? -1 : 1),
  char: () => openInventory(), talents: () => openTalents(), codex: () => openCodex(),
  help: () => openHelp(), log: e => (e && e.shiftKey ? cycleLogFilter() : openLog()), quests: () => openQuestLog(),
  // Begleiter (Tier, Söldner, Gefährte) gemeinsam auf den nächsten Befehl: Angreifen → Folgen → Passiv
  orders: () => {
    const xs = [RUN.pet, RUN.ally].filter(a => a && a.hp > 0);
    if (!xs.length) return UI.error(T('Keine Begleiter an Eurer Seite.'));
    const ids = ORDERS.map(o => o[0]), next = ids[(ids.indexOf(xs[0].order || 'attack') + 1) % ids.length];
    for (const a of xs) a.order = next;
    UI.info(T`Begleiter: ${T(ORDERS.find(o => o[0] === next)[1])}`);
    UI.refresh(); Save.store();
  },
  zoomIn: () => mapZoom(1), zoomOut: () => mapZoom(-1),
  burst: () => { if (RUN.ally && RUN.ally.comp && RUN.ally.hp > 0) companionBurst(RUN.ally); else UI.error(T('Kein Gefährte an Eurer Seite.')); },
};

function gameKey(e) {
  if (!RUN || RUN.over) return;
  const code = e.code;
  // Esc schließt zuerst einen offenen Hinweis – mit dem Gamepad Ⓑ (wie in der Fußzeile angezeigt)
  if (e.pad && Tutorial.cur && code === keyCode('explore')) return Tutorial.dismiss();
  if (code === 'Escape') return Tutorial.cur ? Tutorial.dismiss() : openPause();
  if (code === 'F9' && DEV_STATE.on) { e.preventDefault(); return Dev.panel(); }
  if (code === 'F10' && DEV_STATE.on) { e.preventDefault(); return Dev.repeat(); }   // letzte Panel-Aktion wiederholen
  if (code === 'F1' || e.key === '?') { e.preventDefault(); return openHelp(); }
  if (e.key === '>' || code === 'NumpadEnter') { e.preventDefault(); return KEY_ACTIONS.stairs(e); }
  // Strg+⇧+1–8: Feld der Zusatzleiste neu belegen oder leeren (auch belegte Felder – ohne Maus)
  if (e.ctrlKey && e.shiftKey && /^Digit[1-8]$/.test(code)) { e.preventDefault(); return openHotbarAssign(Number(code.slice(5)) - 1); }
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  if (e.shiftKey && /^Digit[1-8]$/.test(code)) { e.preventDefault(); return useHotbar(Number(code.slice(5)) - 1); }
  const action = actionForKey(code);
  if (action && (!e.shiftKey || action === 'target' || action === 'log')) { e.preventDefault(); return KEY_ACTIONS[action](e); }
  const mv = MOVE_KEYS[code];
  if (mv && ORTHO_KEYS.includes(code)) { e.preventDefault(); heldDirs.add(code); return queueMove(code, e.repeat); }
  if (mv) { e.preventDefault(); return playerMove(mv[0], mv[1]); }
  if (code === 'Numpad5' || e.key === '.') { e.preventDefault(); return playerWait(); }
  // Kartenzoom auch mit + und − der Hauptreihe (je nach Tastatur verschiedene Tasten, daher über das Zeichen)
  if (e.key === '+' || e.key === '=') { e.preventDefault(); return mapZoom(1); }
  if (e.key === '-') { e.preventDefault(); return mapZoom(-1); }
}

function menuKey(e) {
  // Strg+Shift+D: direkt in den Dev-Modus (Abenteuer-Auswahl der Testkammer) – kein Eintrag im Menü.
  // Die Spielfassung (tools/release.ps1) enthält dev.js nicht: dann geschieht nichts.
  if (e.code === 'KeyD' && e.ctrlKey && e.shiftKey) { e.preventDefault(); if (typeof Dev !== 'undefined') Dev.enter(); return; }
  const items = document.querySelectorAll('#main-menu li');
  if (isUp(e.code)) markMenu((G.menuIdx + items.length - 1) % items.length);
  else if (isDown(e.code)) markMenu((G.menuIdx + 1) % items.length);
  else if (e.code === 'Home' || e.code === 'End') { e.preventDefault(); markMenu(e.code === 'Home' ? 0 : items.length - 1); }
  else if (/^(Enter|NumpadEnter)$/.test(e.code)) { e.preventDefault(); menuAction(items[G.menuIdx].dataset.action); }
  else {
    const a = Object.keys(MENU_KEYS).find(k => e.code === keyCode(MENU_KEYS[k]) || (k === 'guide' && e.code === 'F1'));
    const i = a ? [...items].findIndex(li => li.dataset.action === a) : -1;
    if (i >= 0) { e.preventDefault(); markMenu(i); menuAction(a); }
  }
}

// Abenteuer-Auswahl: ← → wählen, ↓ in die Details (dort Pfeile + Enter, Esc zurück), Enter weiter (zuletzt: beginnen),
// Esc einen Schritt zurück, 1–9 direkt, + − Mythisch+-Stufe, E Erbstücke
function classKey(e) {
  const c = e.code;
  if (e.target.tagName === 'INPUT') {
    // Im Eingabefeld (Name, Seed): tippen; ↑ ↓ zum vorigen/nächsten Feld, Enter beginnt, Esc verlässt das Feld
    if (c === 'Escape') { e.preventDefault(); e.target.blur(); G.wizFocus = -1; wizMark(); renderWizHelp(); }
    else if (c === 'Enter') { e.preventDefault(); e.target.blur(); wizNext(); }
    else if (c === 'ArrowUp' || c === 'ArrowDown') { e.preventDefault(); wizMove(c === 'ArrowUp' ? -1 : 1); }
    else if (c === 'Tab') { e.preventDefault(); e.target.blur(); wizMove(e.shiftKey ? -1 : 1); }   // wie außerhalb des Feldes
    return;
  }
  const left = isLeft(c), right = isRight(c), up = isUp(c), down = isDown(c);
  // Detailbereich: Pfeile wandern durch Fähigkeiten, Werte, Knöpfe und Felder (Tooltip erscheint); Enter löst aus
  if (G.wizFocus >= 0) {
    if (left || up) { e.preventDefault(); return wizMove(-1); }
    if (c === 'Tab') { e.preventDefault(); return wizMove(e.shiftKey ? -1 : 1); }
    if (right || down) { e.preventDefault(); return wizMove(1); }
    if (c === 'Escape') { e.preventDefault(); if (document.activeElement && document.activeElement.tagName === 'INPUT') document.activeElement.blur(); G.wizFocus = -1; hideTip(); wizMark(); return renderWizHelp(); }
    if (c === 'Enter' || c === 'NumpadEnter') {
      // Nur Knöpfe und Felder lösen etwas aus – ein reines Tooltip-Element (Wert, Fähigkeit) startet nichts
      e.preventDefault();
      const el = wizItems()[G.wizFocus];
      if (el && el.dataset.wiz) el.click();
      else if (el && el.tagName === 'INPUT') el.focus();
      else { G.wizFocus = -1; hideTip(); wizMark(); return wizNext(); }   // reines Info-Element: Enter geht weiter (startet bei „Bereit“)
      return;
    }
  }
  if (c === 'Enter' || c === 'NumpadEnter') { e.preventDefault(); return wizNext(); }
  if (c === 'Escape') { e.preventDefault(); return wizBack(); }   // Rücktaste nicht: sie gehört zum Tippen
  if (down) { e.preventDefault(); return wizMove(1); }
  if (left) { e.preventDefault(); return wizStepPick(-1); }
  if (right || c === 'Tab') { e.preventDefault(); return wizStepPick(e.shiftKey && c === 'Tab' ? -1 : 1); }
  // + − nach dem Zeichen (nicht der Position – auf QWERTZ lägen sonst ´ und ß darauf), dazu der Ziffernblock
  const plus = e.key === '+' || e.key === '=' || c === 'NumpadAdd', minus = e.key === '-' || c === 'NumpadSubtract';
  if ((plus || minus) && G.wizStep === 2 && G.difficulty === 'mplus') {
    e.preventDefault();
    G.mplus = clamp((G.mplus || 1) + (minus ? -1 : 1), 1, Math.max(1, Meta.mplusMax()));
    return renderClassSelect();
  }
  const n = digitOf(c, 9), xs = wizChoices();
  if (n && G.wizStep === 3 && n <= 3) { e.preventDefault(); return wizGoto(n - 1); }   // „Bereit“: 1–3 springt zu Klasse, Volk, Schwierigkeit
  if (n && n <= xs.length) return wizPick(xs[n - 1]);
  if (c === 'KeyE' && G.wizStep === 3 && HEIRLOOMS.some(h => Meta.data.heirlooms[h.slot])) { G.heirlooms = G.heirlooms === false; renderClassSelect(); }
}

// Welcher Kompendium-Eintrag ist gerade gemeint? Sichtbarer Tooltip, sonst Element unter der Maus bzw. Tastaturauswahl im Fenster
function codexLinkHere() {
  const tip = $('tooltip');
  if (!tip.classList.contains('hidden') && tip.dataset.cx) return tip.dataset.cx;
  if (G.input === 'mouse') return G.hoverCx && G.hoverCx.isConnected ? G.hoverCx.dataset.cx : null;   // nur, solange es noch angezeigt wird
  const sel = G.overlay && $('overlay-box').querySelector('.sel[data-cx], .kbd-focus[data-cx]');
  if (sel) return sel.dataset.cx;
  // Im Spiel ohne Fenster: das anvisierte Ziel (wie ein Klick auf seinen Namen im Zielfenster)
  return !G.overlay && RUN && RUN.target && RUN.target.data && RUN.target.data.key ? RUN.target.data.key : null;
}

// Kompendium-Schlüssel eines Gegenstands bzw. Taschenplatzes
const cxKeyOfItem = it => (it.legend ? 'legend:' + it.legend : 'gear:' + it.type);
const cxKeyOfCell = c => (c.item ? cxKeyOfItem(c.item) : 'stack:' + c.stack.id);

// Letzte Mausposition: Beim Neuzeichnen unter dem ruhenden Mauszeiger meldet der Browser „mouseover“, ohne dass die Maus
// bewegt wurde – solche Meldungen dürfen den per Tastatur gezeigten Tooltip nicht überschreiben (siehe mouseover unten)
const lastMouse = { x: -1, y: -1 };
document.addEventListener('mousemove', e => {
  if (e.clientX === lastMouse.x && e.clientY === lastMouse.y) return;
  lastMouse.x = e.clientX; lastMouse.y = e.clientY;
  G.input = 'mouse';
});
document.addEventListener('keydown', e => {
  // keyDevice: zuletzt benutztes Eingabegerät für Tasten (Tastatur oder Gamepad) – bestimmt die Beschriftung (gamepad.js)
  if (!['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) { G.input = 'key'; G.keyDevice = e.pad ? 'pad' : 'key'; }
  if (Auto.active) { Auto.stop(); if (!G.overlay) return; }   // jede Taste unterbricht das automatische Laufen
  // Einführung: blättern bzw. überspringen – solange sie offen ist, bekommt das Spiel keine Tasten
  if (G.screen === 'game' && !G.overlay && Tutorial.introKey(e)) return;
  // Fensterhinweis offen (modal): er nimmt alle Tasten – Enter/Esc (Gamepad Ⓐ/Ⓑ) schließen ihn, die Hilfetaste bzw. F1
  // öffnet seinen Handbuch-Eintrag; nichts erreicht das Fenster darunter
  if (Tutorial.wcur && !rebinding) {
    e.preventDefault();
    if (e.repeat) return;
    if (/^(Escape|Enter|NumpadEnter)$/.test(e.code)) return Tutorial.winHide();
    if (e.code === 'F1' || e.code === keyCode('help')) {
      const id = Tutorial.wcur.id; Tutorial.winHide();
      return G.overlay ? openChild(() => openGuide('mech', id)) : openGuide('mech', id);
    }
    return;
  }
  // Kompendium-Taste über einem verknüpften Element (Tooltip, Maus oder Tastaturauswahl): passenden Eintrag öffnen
  if (toggleKey('codex', e.code) && !rebinding && !(G.overlay && G.overlay.codex) && e.target.tagName !== 'INPUT') {
    const k = codexLinkHere();
    // aus einem Fenster heraus als Unterfenster: Esc im Kompendium führt dorthin zurück
    if (k) { e.preventDefault(); hideTip(); return G.overlay ? openChild(() => openCodexKey(k)) : openCodexKey(k); }
  }
  // F1 öffnet nie die Browser-Hilfe (das Handbuch erreichen Hauptmenü und Spiel selbst)
  if (e.code === 'F1') e.preventDefault();
  if (G.overlay) {
    if (e.code === 'Tab') e.preventDefault();
    // Bestätigen nur mit frischem Tastendruck: gehaltenes Enter/Leertaste wiederholt nicht, und Fenster mit noSpace
    // (Rückfragen, Tod, Sieg) nehmen es erst kurz nach dem Erscheinen an
    if (/^(Enter|NumpadEnter|Space)$/.test(e.code) && e.target.tagName !== 'INPUT'
      && (e.repeat || (G.overlay.noSpace && performance.now() - (G.overlay.openedAt || 0) < 350))) { e.preventDefault(); return; }
    // Ziffernblock: Enter und (ohne Num-Lock) die Pfeile wirken wie die normalen Tasten – mit Num-Lock bleiben die Ziffern
    if (!rebinding && (e.code === 'NumpadEnter' || (/^Numpad[2468]$/.test(e.code) && /^Arrow/.test(e.key)))) {
      const code = e.code === 'NumpadEnter' ? 'Enter' : e.key;
      e.preventDefault();
      return G.overlay.onKey({ code, key: code, shiftKey: e.shiftKey, target: e.target, preventDefault: () => {} });
    }
    // Die Leertaste bestätigt nie etwas (im Spiel ist sie „Warten“) – nur Enter bzw. Ⓐ
    if (e.code === 'Space' && e.target.tagName !== 'INPUT' && !rebinding) { e.preventDefault(); return; }
    return G.overlay.onKey(e);
  }
  // Hauptmenü und Abenteuer-Auswahl: gehaltenes Enter bzw. Leertaste löst nichts aus (sonst startet ein Abenteuer von selbst)
  if ((G.screen === 'menu' || G.screen === 'class') && e.repeat && /^(Enter|NumpadEnter|Space)$/.test(e.code)) { e.preventDefault(); return; }
  if (G.screen === 'menu') menuKey(e);
  else if (G.screen === 'class') classKey(e);
  else if (G.screen === 'game') gameKey(e);
});

// ---------------------------------------------------------------- Maus

// Tooltip an Bildschirmkoordinaten setzen – die Oberflächengröße (zoom) wird herausgerechnet
function placeTip(el, x, y) {
  const z = Settings.uiScale || 1;
  el.style.left = Math.max(4, x) / z + 'px';
  el.style.top = Math.max(4, y) / z + 'px';
}

// Tooltip der Aktionsleiste über dem Knopf (G.barTipBtn), ganz im Fenster
function placeBarTip() {
  const tip = $('tooltip'), b = G.barTipBtn;
  if (!b || !document.body.contains(b) || tip.classList.contains('hidden')) return;
  const rect = b.getBoundingClientRect(), z = Settings.uiScale || 1;
  placeTip(tip, Math.min(window.innerWidth - tip.offsetWidth * z - 8, rect.left), Math.max(4, rect.top - tip.offsetHeight * z - 8));
}

// Attribute für einen Tooltip neben einer Zeile bzw. einem Feld (Händler, Handwerker …)
const tipAttr = html => ` data-tip="${esc(html)}" data-tip-side`;

// Tooltip eines Elements mit data-tip zeigen. Gegenstände (data-tip-side) erscheinen neben dem Feld, sonst darunter;
// immer so verschoben, dass der Tooltip ganz im Fenster bleibt.
function showTip(el) {
  const tip = $('tooltip'), z = Settings.uiScale || 1;
  G.tipEl = el;
  // Verknüpfung ins Kompendium (data-cx): Hinweis auf die Taste anhängen · Vergleich (data-cmp): Hinweis auf Shift
  const hints = [el.dataset.cmp && !G.shiftDown ? T('[⇧] vergleichen') : '', el.dataset.cx && keyOf('codex') ? T`[${keyOf('codex')}] Kompendium` : ''].filter(Boolean);
  tip.innerHTML = el.dataset.tip + (hints.length ? `<div class="tt-cx">${hints.join(' · ')}</div>` : '');
  kbdifyEl(tip);   // „[K]“ & Co. als Tastenkästchen
  tip.dataset.cx = el.dataset.cx || '';
  tip.dataset.owner = 'tip';
  tip.classList.remove('hidden');
  const r = el.getBoundingClientRect(), w = tip.offsetWidth * z, h = tip.offsetHeight * z, W = window.innerWidth, H = window.innerHeight;
  let x, y;
  if (el.dataset.tipSide !== undefined && (r.right + 8 + w <= W || r.left - 8 - w >= 0)) {
    // direkt neben dem Feld – rechts, sonst links davon; oben bündig mit dem Feld
    x = r.right + 8 + w <= W ? r.right + 8 : r.left - 8 - w;
    y = r.top;
  } else if (el.dataset.tipSide !== undefined) {
    // Zeile über die ganze Breite (z. B. Erfolge): unter bzw. über der Zeile, rechtsbündig, damit der Name frei bleibt
    x = r.right - w;
    y = r.bottom + 4 + h <= H ? r.bottom + 4 : r.top - 4 - h;
  } else {
    x = r.left;
    y = r.bottom + 6 + h <= H ? r.bottom + 6 : r.top - 6 - h;
  }
  placeTip(tip, clamp(x, 4, W - w - 4), clamp(y, 4, H - h - 4));
  showCompareTip(el);
}

// Mit gedrückter Shift-Taste: zweites Fenster neben dem Tooltip mit dem, was derzeit angelegt ist (wie in WoW)
function showCompareTip(el) {
  const t2 = $('tooltip2');
  if (!G.shiftDown || !el || !el.dataset.cmp) { t2.classList.add('hidden'); return; }
  const tip = $('tooltip'), z = Settings.uiScale || 1;
  t2.innerHTML = el.dataset.cmp;
  t2.classList.remove('hidden');
  const r = tip.getBoundingClientRect(), w = t2.offsetWidth * z, h = t2.offsetHeight * z, W = window.innerWidth, H = window.innerHeight;
  const x = r.right + 6 + w <= W ? r.right + 6 : r.left - 6 - w;
  placeTip(t2, clamp(x, 4, W - w - 4), clamp(r.top, 4, H - h - 4));
}

// Inhalt des Vergleichsfensters: alle Teile, die für item weichen müssten – oder der Hinweis auf den leeren Platz
function compareTipHtml(p, item) {
  if (!RUN || wornSlot(p, item)) return '';
  const at = bestSlot(p, item), out = displacedBy(p, item, at);
  const head = `<div class="tt-cmp-head">${T('Derzeit angelegt')}</div>`;
  if (!out.length) return head + `<div class="tt-line muted">${T`${SLOTS[at].name}: leer`}</div>`;
  return out.map(s => head + itemTooltip(p.equip[s], false)).join('<hr class="tt-sep">');
}

function hideTip() {
  const tip = $('tooltip');
  if (tip.dataset.owner !== 'tip') return;
  tip.classList.add('hidden');
  tip.dataset.owner = '';
  $('tooltip2').classList.add('hidden');
  G.tipEl = null;
}

// Tastatur-Bedienung: Tooltip am gewählten Element des Fensters zeigen (mit der Maus erscheint er beim Überfahren)
function tipSelected(selector, force = false) {
  if (G.input !== 'key' && !force) return;
  const el = $('overlay-box').querySelector(selector);
  if (el) showTip(el); else hideTip();
}

UI.confirmAction = (title, text, yesLabel, onYes) => {
  if (G.overlay) return onYes();   // schon ein Fenster offen: nicht stapeln
  // erscheint durch eine Spieltaste (z. B. Treppe = Enter) – gehaltene bzw. doppelte Eingaben bestätigen nicht
  confirmBox(title, text, yesLabel, onYes, closeOverlay, { noSpace: true });
};

// Touch: langes Drücken (LONG_PRESS ms) ersetzt den Rechtsklick (Karte, Zusatzleiste) bzw. zeigt den Tooltip (data-tip).
// Der Klick danach wird geschluckt; das browsereigene Kontextmenü während der Berührung auch (sonst doppelt, z. B. Chrome).
const LONG_PRESS = 450;
function initLongPress() {
  let timer = null, start = null, touching = false, swallow = false;
  const cancel = () => { clearTimeout(timer); timer = null; };
  document.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch') return;
    touching = true; swallow = false; start = { x: e.clientX, y: e.clientY };
    cancel();
    const target = e.target;
    timer = setTimeout(() => {
      timer = null;
      const ctx = target.closest && target.closest('#map, #actionbar .ab[data-h]');
      const tipEl = target.closest && target.closest('[data-tip]');
      if (!ctx && !tipEl) return;
      swallow = true;
      if (ctx) target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: start.x, clientY: start.y }));
      else showTip(tipEl);
    }, LONG_PRESS);
  }, true);
  document.addEventListener('pointermove', e => { if (timer && start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) cancel(); }, true);
  const up = () => { cancel(); setTimeout(() => { touching = false; }, 60); };
  document.addEventListener('pointerup', up, true);
  document.addEventListener('pointercancel', up, true);
  document.addEventListener('click', e => { if (swallow) { swallow = false; e.preventDefault(); e.stopPropagation(); } }, true);
  document.addEventListener('contextmenu', e => { if (e.isTrusted && touching) { e.preventDefault(); e.stopPropagation(); } }, true);
}

function initMouse() {
  const menu = $('main-menu');
  menu.addEventListener('mouseover', e => {
    const li = e.target.closest('li');
    if (li) markMenu([...menu.children].indexOf(li));
  });
  menu.addEventListener('click', e => { const li = e.target.closest('li'); if (li) menuAction(li.dataset.action); });


  // Klicks in Fenstern: data-act-Elemente; Klick neben das Fenster löst onBackdrop aus
  // Der Klick-Event geht mit (z. B. für Shift+Klick). Doppelklick erkennen wir selbst: Fenster bauen sich nach dem
  // ersten Klick neu auf, dann feuert der Browser kein dblclick mehr (der zweite Klick trifft ein neues Element).
  let lastClick = { act: null, time: 0 };
  $('overlay-box').addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (!G.overlay) return;
    if (!el) {
      // Verweis ins Kompendium ohne eigene Aktion (Segen & Effekte, Talentkacheln, Todesbildschirm): Klick öffnet den Eintrag
      const cx = e.target.closest('[data-cx]');
      if (cx && !G.overlay.codex) { hideTip(); return openChild(() => openCodexKey(cx.dataset.cx)); }
      if (G.overlay.actions.blank) G.overlay.actions.blank();   // Klick ins Leere
      return;
    }
    const acts = G.overlay.actions, a = el.dataset.act, now = performance.now();
    const dbl = acts.dbl && !e.shiftKey && lastClick.act === a && now - lastClick.time < 450;
    lastClick = dbl ? { act: null, time: 0 } : { act: a, time: now };
    if (dbl) return acts.dbl(a);
    if (acts[a]) acts[a](e);
    else if (acts['*']) acts['*'](a, e);
  });

  // Shift gedrückt halten: Vergleichsfenster zum gezeigten Gegenstand ein- bzw. ausblenden
  const shift = down => e => {
    if (e.key !== 'Shift' || G.shiftDown === down) return;
    G.shiftDown = down;
    document.body.classList.toggle('shift-held', down);   // Fähigkeits-Tooltips: Rechenweg statt berechneter Werte
    // Nur einen gerade sichtbaren Tooltip neu zeichnen – ein schon ausgeblendeter (z. B. im Hauptmenü) bleibt weg
    const vis = !$('tooltip').classList.contains('hidden');
    if (vis && G.tipEl && $('tooltip').dataset.owner === 'tip' && document.body.contains(G.tipEl)) showTip(G.tipEl);
    else if (vis && $('tooltip').dataset.owner === 'bar') placeBarTip();   // Aktionsleiste: Höhe ändert sich, wieder über den Knopf setzen
  };
  document.addEventListener('keydown', shift(true));
  document.addEventListener('keyup', shift(false));
  window.addEventListener('blur', () => { G.shiftDown = false; document.body.classList.remove('shift-held'); $('tooltip2').classList.add('hidden'); });

  // Tooltips für alles mit data-tip (Effekte, Begleiter-Befehle, Zieleinschätzung, Gegenstände in den Taschen …)
  document.addEventListener('mouseover', e => {
    if (G.input === 'key' && e.clientX === lastMouse.x && e.clientY === lastMouse.y) return;   // nur neu gezeichnet, Maus ruht
    const cx = e.target.closest && e.target.closest('[data-cx]');
    G.hoverCx = cx || null;   // Element mit Kompendium-Eintrag unter der Maus (auch ohne Tooltip, z. B. Talentkarten)
    const el = e.target.closest && e.target.closest('[data-tip]');
    if (el) showTip(el);
    else hideTip();
    // Fenster können aufs Überfahren reagieren (z. B. Werte-Vergleich im Charakterfenster)
    if (G.overlay && G.overlay.actions.hover) {
      const a = e.target.closest && e.target.closest('#overlay-box [data-act]');
      G.overlay.actions.hover(a ? a.dataset.act : null);
    }
  });

  $('topbar').addEventListener('click', e => {
    if (e.target.closest('[data-dev]')) Dev.panel();
  });

  // Touch-Geräte: Steuerkreuz auf der Karte (Mitte = warten bzw. Treppe hinab)
  if (window.matchMedia && matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');
  initLongPress();
  $('dpad').addEventListener('click', e => {
    const b = e.target.closest('[data-move]');
    if (!b || !RUN || RUN.over || G.overlay || Tutorial.intro) return;
    if (Auto.active) Auto.stop();
    const [dx, dy] = b.dataset.move.split(',').map(Number);
    if (!dx && !dy) return tileAt(RUN.player.x, RUN.player.y) === TILE.STAIRS ? tryDescend() : playerWait();
    playerMove(dx, dy);
  });

  // Klick auf den Namen im Zielfenster: Eintrag im Kompendium öffnen
  $('target-frame').addEventListener('click', e => {
    const n = e.target.closest('[data-codex]');
    if (n && RUN && !G.overlay) { hideTip(); openCodex('monsters', n.dataset.codex); }
  });

  $('pet-frame').addEventListener('click', e => {
    const b = e.target.closest('[data-order]');
    if (!b || !RUN) return;
    const [who, order] = b.dataset.order.split(':'), a = who === 'pet' ? RUN.pet : RUN.ally;
    if (!a || RUN.over) return;
    hideTip();
    if (order === 'burst') return companionBurst(a);
    a.order = order; UI.refresh(); Save.store();
  });
  $('log').addEventListener('click', e => {
    const b = e.target.closest('[data-log]');
    if (!b || !RUN) return;
    if (b.dataset.log === 'window') return openLog();
    LogView.filter = b.dataset.log;
    renderLog();
  });
  // „In Sicht“ (rechts unten): Klick auf einen Gegner wählt ihn als Ziel
  $('sight-list').addEventListener('click', e => {
    const row = e.target.closest('[data-sight]');
    if (!row || !RUN || RUN.over) return;
    const t = visibleEnemies().find(x => String(x.id) === row.dataset.sight);
    if (t) { RUN.target = t; UI.refresh(); }
  });

  // Hinweis: Klick schließt ihn, „Im Handbuch lesen“ öffnet seinen Eintrag (der Hinweis gilt dann als gelesen)
  $('map-tip').addEventListener('click', e => {
    // Einführung: nur ihre Knöpfe (ein Klick daneben blättert nicht versehentlich weiter)
    if (Tutorial.intro) {
      const a = e.target.closest('[data-intro]');
      if (a) ({ next: () => Tutorial.introStep(1), back: () => Tutorial.introStep(-1), skip: () => Tutorial.introEnd() })[a.dataset.intro]();
      return;
    }
    // „Hinweise ausschalten“: gesammelt wird weiter, in den Einstellungen wieder einschaltbar
    if (e.target.closest('[data-tipoff]')) {
      Settings.tutorial = false; Settings.save();
      Tutorial.dismiss(false); hideTip();
      return UI.info(T('Hinweise ausgeschaltet – in den Einstellungen wieder einschaltbar.'));
    }
    const b = e.target.closest('[data-tipguide]');
    Tutorial.dismiss(!b);
    if (b) openGuide('mech', b.dataset.tipguide);
  });
  // Fensterhinweis: schließen, im Handbuch lesen (als Unterfenster – Esc führt zurück) oder alle Hinweise ausschalten
  $('win-tip').addEventListener('click', e => {
    e.stopPropagation();
    if (e.target.closest('[data-wtoff]')) {
      Settings.tutorial = false; Settings.save();
      Tutorial.winHide(); hideTip();
      return UI.info(T('Hinweise ausgeschaltet – in den Einstellungen wieder einschaltbar.'));
    }
    const b = e.target.closest('[data-wtguide]');
    if (!b) { Tutorial.winHide(); return; }   // Klick auf den Hinweis oder daneben (abgedunkelter Hintergrund) schließt ihn
    Tutorial.winHide(); hideTip();
    if (G.overlay) openChild(() => openGuide('mech', b.dataset.wtguide)); else openGuide('mech', b.dataset.wtguide);
  });
  // Minikarte: Klick läuft zum Feld (bzw. zum nächsten bekannten begehbaren Feld daneben)
  $('minimap').addEventListener('click', e => {
    if (!RUN || RUN.over || G.overlay || Tutorial.intro) return;
    const rect = e.target.getBoundingClientRect();
    const x = Math.floor((e.clientX - rect.left) / rect.width * MAP_W), y = Math.floor((e.clientY - rect.top) / rect.height * MAP_H);
    for (let d = 0; d <= 2; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++)
      if (knownWalkable(x + dx, y + dy)) return Auto.travel(x + dx, y + dy);
    UI.error(T('Dorthin kennt Ihr keinen Weg.'));
  });
  $('overlay').addEventListener('click', e => {
    if (e.target === $('overlay') && G.overlay && G.overlay.onBackdrop) G.overlay.onBackdrop();
  });

  // Abenteuer-Auswahl: alle Klicks über data-wiz (Karten, Schrittleiste, Zurück/Weiter, Begleittier, Erbstücke, Seed …)
  const wiz = $('screen-class');
  // Doppelklick selbst erkennen: der erste Klick zeichnet die Karten neu, danach meldet der Browser kein dblclick mehr
  let lastPick = { id: null, time: 0 };
  wiz.addEventListener('click', e => {
    const el = e.target.closest('[data-wiz]');
    if (!el || el.disabled) return;
    const [a, v] = el.dataset.wiz.split(':');
    if (a === 'pick') {
      const now = performance.now(), dbl = lastPick.id === v && now - lastPick.time < 450;
      lastPick = dbl ? { id: null, time: 0 } : { id: v, time: now };
      G.wizFocus = -1;
      if (dbl) return wizNext();   // zweimal dieselbe Karte: weiter
      return wizPick(v);
    }
    if (a === 'step') return wizGoto(Number(v));
    if (a === 'next') return wizNext();
    if (a === 'back') return wizBack();
    if (a === 'mstep') { G.mplus = clamp((G.mplus || 1) + Number(v), 1, Math.max(1, Meta.mplusMax())); return renderClassSelect(); }
    if (a === 'pet') { G.pet = v; return renderClassSelect(); }
    if (a === 'heir') {
      // heir:<id>: ein Erbstück an/aus (Unvereinbares fällt weg) – sonst alle zusammen an/aus
      if (v) { G.heirlooms = true; toggleHeirloom(CLASSES[G.classIdx], v); } else G.heirlooms = G.heirlooms === false;
      return renderClassSelect();
    }
    if (a === 'dice') { G.heroName = randomName(); return renderClassSelect(); }
    if (a === 'seedclear') { G.seed = ''; return renderClassSelect(); }
    if (a === 'ddepth') { DEV_STATE.depth = clamp(DEV_STATE.depth + Number(v), 1, 30); return renderClassSelect(); }
    if (a === 'dlevel') { DEV_STATE.level = clamp(DEV_STATE.level + Number(v), 1, 45); return renderClassSelect(); }
    if (a === 'daily') return menuAction('daily');
  });
  // Name und Seed: Eingabe merken, ohne neu zu zeichnen (sonst ginge der Fokus verloren)
  // Klick in ein Eingabefeld: Tastatur-Markierung dorthin setzen (damit ↑ ↓ von dort aus weitergehen)
  wiz.addEventListener('focusin', e => {
    if (e.target.tagName !== 'INPUT') return;
    const i = wizItems().indexOf(e.target);
    if (i >= 0 && G.wizFocus !== i) { G.wizFocus = i; wizMark(); renderWizHelp(); }
  });
  wiz.addEventListener('input', e => {
    if (e.target.id === 'wiz-name') G.heroName = e.target.value;
    if (e.target.id === 'wiz-seed') G.seed = e.target.value;
  });

  // Karte: der ganze Run ist per Maus spielbar (siehe clickMap); Überfahren zeigt Tooltip und passenden Mauszeiger
  const map = $('map'), maptip = $('maptip');
  const cellOf = e => {
    const rect = map.getBoundingClientRect();
    return { x: Math.floor((e.clientX - rect.left) / rect.width * MAP_W), y: Math.floor((e.clientY - rect.top) / rect.height * MAP_H) };
  };
  let pathCell = null;   // Wegvorschau nur neu berechnen, wenn sich das Feld (oder die Runde) ändert
  const updateTip = e => {
    if (!RUN || RUN.over) { maptip.classList.add('hidden'); map.style.cursor = 'default'; R.path = null; return; }
    const { x, y } = cellOf(e), intent = clickIntent(x, y);
    map.style.cursor = intent ? intent.cursor : 'default';
    const key = `${x},${y},${RUN.turn},${RUN.depth}`;
    if (key !== pathCell) {
      pathCell = key;
      R.path = intent && intent.goal ? { cells: previewPath(intent.goal), step: threatened() } : null;
    }
    const html = cellInfoHtml(x, y) + (intent ? `<div class="tt-click">${intent.text}</div>` : '');
    if (!html) { maptip.classList.add('hidden'); return; }
    maptip.innerHTML = html;
    maptip.classList.remove('hidden');
    const z = Settings.uiScale;
    placeTip(maptip, Math.min(window.innerWidth - maptip.offsetWidth * z - 8, e.clientX + 14), Math.min(window.innerHeight - maptip.offsetHeight * z - 8, e.clientY + 14));
  };
  map.addEventListener('click', e => { if (Tutorial.intro) return; const { x, y } = cellOf(e); clickMap(x, y); pathCell = null; updateTip(e); });
  map.addEventListener('contextmenu', e => { e.preventDefault(); if (Tutorial.intro) return; const { x, y } = cellOf(e); clickMap(x, y, true); pathCell = null; updateTip(e); });
  map.addEventListener('mousemove', updateTip);
  map.addEventListener('mouseleave', () => { maptip.classList.add('hidden'); R.path = null; pathCell = null; });

  $('player-frame').addEventListener('click', e => {
    if (e.target.closest('[data-cmd="char"]')) openInventory();
  });

  // Aktionsleiste (data-n) und frei belegbare Zusatzleiste (data-h)
  const bar = $('actionbar'), tip = $('tooltip');
  const hideTip = () => { tip.classList.add('hidden'); R.preview = null; };
  bar.addEventListener('click', e => {
    const b = e.target.closest('.ab');
    if (!b || !RUN || Tutorial.intro) return;   // während der Einführung nur lesen
    const cmd = b.dataset.cmd;
    if (cmd === 'char') return openInventory();
    if (cmd === 'explore') return Auto.explore();
    if (cmd === 'wait') return playerWait();
    if (cmd === 'menu') return openPause();
    if (cmd === 'talents') return openTalents();
    if (cmd === 'codex') return openCodex();
    if (cmd === 'quests') return openQuestLog();
    if (cmd === 'help') return openHelp();
    if (cmd === 'log') return openLog();
    if (cmd === 'stairs') { const p = RUN.player; return tileAt(p.x, p.y) === TILE.STAIRS ? tryDescend() : Auto.travelToStairs(); }
    if (b.dataset.h !== undefined) { hideTip(); return useHotbar(Number(b.dataset.h)); }
    const s = actionSlots()[Number(b.dataset.n)];
    if (s.kind === 'ability') useAbility(s.i); else usePotion(s.id);
  });
  bar.addEventListener('contextmenu', e => {
    e.preventDefault();   // kein Browsermenü über der Leiste – Rechtsklick belegt nur die Zusatzfelder
    const b = e.target.closest('.ab[data-h]');
    if (!b || !RUN) return;
    hideTip();
    openHotbarAssign(Number(b.dataset.h));
  });
  bar.addEventListener('mousemove', e => {
    const b = e.target.closest('.ab[data-n], .ab[data-h]');
    if (!b || !RUN) { if (!e.target.closest('[data-tip]')) hideTip(); return; }   // Knöpfe mit data-tip zeigen ihren eigenen Tooltip
    const s = slotOfButton(b), hot = b.dataset.h !== undefined;
    tip.innerHTML = s ? slotTooltip(s, true) + (hot ? `<div class="tt-click">${T('Rechtsklick: neu belegen · Ziehen: verschieben')}</div>` : '')
      : `<div class="tt-title">${T('Leeres Feld')}</div><div class="tt-click">${T('Klick: Fähigkeit, Trank oder Schriftrolle hierher legen')}</div>`;
    tip.classList.remove('hidden');
    tip.dataset.owner = 'bar';
    G.barTipBtn = b;
    placeBarTip();
    R.preview = abilityPreview(s);   // Reichweite / Wirkungsbereich auf der Karte einblenden
  });
  bar.addEventListener('mouseleave', hideTip);

  // Ziehen & Ablegen: Felder der Zusatzleiste tauschen, Fähigkeiten und Tränke der Aktionsleiste hineinkopieren
  bar.addEventListener('dragstart', e => {
    const b = e.target.closest('.ab[data-n], .ab[data-h]');
    if (!b || !RUN) return;
    hideTip();
    e.dataTransfer.setData('text/plain', b.dataset.h !== undefined ? 'h' + b.dataset.h : 'n' + b.dataset.n);
    e.dataTransfer.effectAllowed = 'copyMove';
  });
  bar.addEventListener('dragover', e => { if (e.target.closest('.ab[data-h]')) e.preventDefault(); });
  // Während des Ziehens: das angedeutete freie Feld der Zusatzleiste voll zeigen (Ablageziel)
  bar.addEventListener('dragstart', () => bar.classList.add('dragging'));
  for (const ev of ['dragend', 'drop', 'mousemove']) bar.addEventListener(ev, e => { if (ev !== 'mousemove' || !e.buttons) bar.classList.remove('dragging'); });
  bar.addEventListener('drop', e => {
    const b = e.target.closest('.ab[data-h]'), src = e.dataTransfer.getData('text/plain');
    if (!b || !RUN || !/^[hn]\d+$/.test(src)) return;
    e.preventDefault();
    const hb = RUN.player.hotbar, to = Number(b.dataset.h), from = Number(src.slice(1));
    if (src[0] === 'h') [hb[from], hb[to]] = [hb[to], hb[from]];
    else {
      // nur, was man auch besitzt
      const s = actionSlots()[from];
      if (s && (s.kind === 'ability' || stackCount(RUN.player, s))) hb[to] = { kind: s.kind, id: s.id };
      else if (s) UI.error(T('Davon besitzt Ihr nichts.'));
    }
    UI.refresh();
    Save.store();
  });
}

// Beim Schließen und beim Verstecken der Seite (Tab-Wechsel, Handy) sofort speichern – das gebündelte Speichern wartet sonst
window.addEventListener('beforeunload', () => { if ((G.screen === 'game' || Save.timer) && !G.importing) Save.store(true); if (!G.importing) Codex.save(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && (G.screen === 'game' || Save.timer) && !G.importing) Save.store(true); });

// Unerwarteter Fehler im Spiel: Hinweis mit Bericht (Fehler, Seed, Ebene, Runde). Danach wird nicht mehr gespeichert –
// ein halb ausgeführter Zug soll den letzten guten Spielstand nicht überschreiben (Save.store prüft G.crashed).
// Nur Fehler aus den eigenen Skripten (js/…), nicht z. B. Browser-Meldungen ohne Fehlerobjekt.
// Vor dem Start (BOOTED) zeigt util.js eine schlichte Meldung. Abgelehnte Promises zählen auch, wenn sie aus den eigenen Skripten kommen.
function reportCrash(err) {
  if (!BOOTED || G.crashed) return;
  G.crashed = true;
  const report = [String(err.stack || err), RUN ? `Seed ${RUN.seedStr} · Ebene ${RUN.depth} · Runde ${RUN.turn}` : '', `Zeit ${new Date().toISOString()}`].filter(Boolean).join('\n');
  console.error(report);
  try {
    confirmBox(T('Ein Fehler ist aufgetreten'), T('Ab jetzt wird nicht mehr gespeichert – der Spielstand von vor dem Fehler bleibt erhalten. Ladet die Seite neu, um weiterzuspielen.'),
      T('Bericht kopieren'), () => copyText(report, T('Bericht kopiert.')), closeOverlay);
  } catch { /* Oberfläche nicht verfügbar */ }
}
window.addEventListener('error', e => { if (e.error && /\/js\//.test(e.filename || '')) reportCrash(e.error); });
window.addEventListener('unhandledrejection', e => { const r = e.reason; if (r && /\/js\//.test(String(r.stack || ''))) reportCrash(r); });

// Installierbar & offline spielbar (nur über http/https, nicht als lokale Datei)
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});

applyLanguage();
initRenderer();
applyDisplay();
initMouse();
showScreen('menu');
BOOTED = true;

// Beschädigte Speicherdaten (loadStore): einmal melden – der Rohtext liegt als '.bak' im Browser-Speicher
if (STORE_DAMAGED.length) {
  const PART = { [STORE_KEYS.save]: T('Spielstand'), [STORE_KEYS.meta]: T('Fortschritt (Ruhm, Vermächtnis, Erfolge)'), [STORE_KEYS.codex]: T('Kompendium'), [STORE_KEYS.history]: T('Ehrenhalle') };
  noticeBox(T('Gespeicherte Daten beschädigt'), T`Nicht lesbar und deshalb neu begonnen: ${STORE_DAMAGED.map(k => PART[k] || k).join(', ')}.` + ' ' +
    T('Der alte Inhalt bleibt als Sicherung im Browser-Speicher und ist in jedem Export (Einstellungen → Allgemein) enthalten.'));
}
