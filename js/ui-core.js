'use strict';
// Fenster-Grundlagen: Overlays, Zurück-Navigation, einheitliche Tastatursteuerung (KH, buttonNav, detailNav …).
// (Teil der Oberfläche – früher main.js; Reihenfolge in index.html beachten: Code beim Laden nutzt nur Früheres)

// ---------------------------------------------------------------- Overlays
// onBackdrop: was ein Klick neben das Fenster bewirkt (Standard: schließen; null = nichts)

const WIN_CLASSES = ['wide', 'charwin', 'svcwin', 'setwin', 'cxwin', 'narrow', 'cardwin', 'pausewin'];

// opts: Eigenschaften des Fensters (noSpace, reopen, padY, codex …) – gleich beim Öffnen statt einzeln danach
function openOverlay(html, onKey, actions = {}, onBackdrop = closeOverlay, opts = null) {
  $('overlay-box').classList.remove(...WIN_CLASSES);   // Größe legt jedes Fenster selbst fest
  Tutorial.winHide(); hideTip();   // kein Tooltip des vorigen Fensters über dem neuen
  $('overlay-box').innerHTML = html;
  dedupeKeyHelp();
  $('overlay').classList.remove('hidden');
  // openedAt: Fenster mit noSpace nehmen Enter erst nach einer kurzen Pause an (kein versehentliches Bestätigen) – nur, wenn
  // sie von selbst erscheinen; ein Neuaufbau nach einer eigenen Aktion (Rückfrage, Rückkehr, navigate) ist sofort bereit
  G.overlay = { onKey, actions, onBackdrop, openedAt: G.nav ? 0 : performance.now(), serial: (G.winSerial = (G.winSerial || 0) + 1) };   // serial: jedes Fenster eigen (Gamepad)
  if (opts) Object.assign(G.overlay, opts);
}

function closeOverlay() {
  rebinding = null;   // „Taste …“ der Einstellungen endet mit dem Fenster (auch bei Klick auf Schließen)
  $('overlay').classList.add('hidden');
  hideTip(); Tutorial.winHide();
  $('overlay-box').classList.remove(...WIN_CLASSES);
  G.overlay = null;
  if (G.screen === 'game' && RUN && !RUN.over) { Save.store(); UI.refresh(); }   // Käufe, Tausch & Co. sichern
  setTimeout(checkPending, 0);   // z. B. nach der Talentwahl noch offene Tausch-Entscheidungen zeigen
  if (G.screen === 'class') renderClassSelect();   // z. B. nach einem Kauf im Vermächtnis
  // Esc / Schließen in einem Unterfenster: zurück ins Fenster, aus dem es geöffnet wurde (siehe openChild)
  if (!G.nav && G.back.length) navigate(G.back.pop());
}

// ---------------------------------------------------------------- Zurück-Navigation
// G.back: Stapel von Funktionen, die das jeweils vorherige Fenster mit seinem Stand wieder öffnen (G.overlay.reopen).
// openChild(fn) öffnet ein Fenster aus einem anderen heraus – Schließen (Esc) führt dann genau einen Schritt zurück.
// navigate(fn) wechselt Fenster, ohne dass das Schließen dabei schon zurückspringt (Rückfragen, Neuaufbau).
G.back = []; G.nav = 0;
function navigate(fn) {
  G.nav++;
  try { fn(); } finally {
    G.nav--;
    if (!G.nav && !G.overlay) G.back.length = 0;   // kein Fenster mehr offen: nichts mehr, wohin man zurückkönnte
  }
}
function openChild(fn) {
  const re = G.overlay && G.overlay.reopen;
  const title = w => (w ? w.textContent.trim() : '');
  if (re) re.title = title($('overlay-box').querySelector('h2'));   // Fenster-Kennung (Überschrift)
  navigate(() => {
    if (G.overlay) closeOverlay();
    if (re) G.back.push(re);
    fn();
    // Liegt dasselbe Fenster schon im Stapel (z. B. Talente ↔ Talentwahl, Kompendium ↔ Handbuch): dorthin zurückkürzen,
    // statt endlos weiter zu stapeln
    const now = title($('overlay-box').querySelector('h2')), i = G.back.findIndex(f => f.title && f.title === now);
    if (i >= 0) {
      G.back.length = i;
      // Kein Rückweg mehr: „Zurück“ (Knopf und Hilfezeile) wird wieder „Schließen“
      if (!i) {
        const btn = $('overlay-box').querySelector('.ov-btns [data-act="close"]');
        if (btn && btn.firstChild && btn.firstChild.nodeType === 3) btn.firstChild.nodeValue = T('Schließen') + ' ';
        for (const kh of $('overlay-box').querySelectorAll('.kh')) {
          const t = kh.lastChild;
          if (t && t.nodeType === 3 && t.nodeValue.trim() === T('zurück') && kh.firstChild.textContent === 'Esc') t.nodeValue = ' ' + T('schließen');
        }
      }
    }
  });
}

// Unterfenster (aus einem anderen geöffnet, G.back): Esc führt zurück – Knopf und Hilfe sagen es auch
const closeBtn = (label = G.back.length ? T('Zurück') : T('Schließen')) => `<button class="btn" data-act="close">${label} <kbd>Esc</kbd></button>`;

// ---------------------------------------------------------------- Einheitliche Tastatursteuerung
// Reiterleiste: tabs [[id, Name], …] · cur: aktiver Reiter · extra(id): Zusatz hinter dem Namen (Zähler, Markierung)
// · raw: Namen schon übersetzt. Ein Klick löst immer die Aktion „t:id“ aus.
const tabStrip = (tabs, cur, extra = () => '', raw = false) => tabs.map(([id, name]) =>
  `<span class="shop-tab ${cur === id ? 'on' : ''}" data-act="t:${id}">${raw ? name : T(name)}${extra(id)}</span>`).join('');
// Scrollweite einer Pfeiltaste in Listen, Beschreibungen und Tabellen (überall gleich)
const SCROLL_STEP = 50;
// Richtungstasten: Pfeile oder WASD (überall gleich)
const isUp = c => c === 'ArrowUp' || c === 'KeyW', isDown = c => c === 'ArrowDown' || c === 'KeyS';
const isLeft = c => c === 'ArrowLeft' || c === 'KeyA', isRight = c => c === 'ArrowRight' || c === 'KeyD';
// Nächster bzw. voriger Reiter einer Liste [[id, Name], …] (rundum)
const cycleTab = (tabs, cur, dir) => { const i = tabs.findIndex(t => t[0] === cur); return tabs[(i + dir + tabs.length) % tabs.length][0]; };
// Schema in allen Fenstern: ↑ ↓ wählen · ← → innerhalb (Option, Spalte, Karte; in Liste+Beschreibung: → hinein, ← zurück;
// in Dialogen: Knopf) · Enter ausführen · Tab Reiter · Esc zurück/schließen · 1–9 Direktwahl (still).

// Bausteine der Hilfezeile (Reihenfolge immer: Navigation · Aktionen · Reiter · Esc)
const KH = {
  sel: () => ['↑ ↓', T('wählen')],
  grid: () => ['↑ ↓ ← →', T('wählen')],
  btn: () => ['← →', T('wählen')],
  // Tastenhilfe: immer kleine Verben, ein Wort je Taste
  detail: () => ['→', T('lesen')],
  tab: () => ['Tab', T('wechseln')],
  close: () => ['Esc', G.back.length ? T('zurück') : T('schließen')],
  back: () => ['Esc', T('zurück')],
};
// Jede Angabe als eigenes Element (Trennpunkte per CSS) – im Gamepad-Modus lassen sich nicht drückbare ausblenden
const keyHelpText = parts => parts.filter(Boolean).map(([k, v]) => `<span class="kh"><b>${k}</b> ${v}</span>`).join('');
// Hilfezeile unten im Fenster; detailParts: Variante, solange die Beschreibung den Fokus hat (siehe detailNav)
// Leerer Zustand (Liste ohne Einträge): überall gleich
const emptyState = t => `<p class="muted center empty">${t}</p>`;
// Tasten der Hilfezeile, die schon auf einem Knopf stehen (kbd in .ov-btns), ausblenden – nichts doppelt
function dedupeKeyHelp(box = $('overlay-box')) {
  if (!box) return;
  const onBtn = new Set([...box.querySelectorAll('.ov-btns kbd')].map(k => k.textContent.trim()));
  for (const kh of box.querySelectorAll('.keyhelp .kh')) { const b = kh.querySelector('b'); if (b && onBtn.has(b.textContent.trim())) kh.remove(); }
}
const keyHelp = (parts, detailParts = null) => `<p class="small center keyhelp"${detailParts
  ? ` data-list="${esc(keyHelpText(parts))}" data-detail="${esc(keyHelpText(detailParts))}"` : ''}>${keyHelpText(parts)}</p>`;
// Standard-Variante für „Beschreibung hat den Fokus“
const KH_DETAIL = (tabs = true) => [['↑ ↓', T('scrollen')], tabs ? KH.tab() : null, ['← Esc', T('zurück')]];

// Dialoge ohne Liste: ← → markieren einen Knopf der Knopfleiste, Enter löst den markierten aus (deaktivierte werden
// übersprungen). Gibt true zurück, wenn die Taste verbraucht wurde – sonst gelten die Tasten des Fensters (Enter = Hauptknopf).
// Das „Enter“-Kästchen wandert mit der per ← → markierten Schaltfläche (Dialoge mit Hauptknopf; Wahl-Dialoge nutzen .kbd-enter)
function moveEnterKbd(btn) {
  const k = [...$('overlay-box').querySelectorAll('.ov-btns kbd')].find(x => (x.dataset.k || x.textContent) === 'Enter' && !x.classList.contains('kbd-enter'));
  if (!k || !btn || k.parentElement === btn) return;
  btn.append(' ', k);
}

function buttonNav(e) {
  const c = e.code, left = isLeft(c), right = isRight(c);
  const btns = [...$('overlay-box').querySelectorAll('.ov-btns .btn')].filter(b => !b.classList.contains('disabled'));
  if (!btns.length) return false;
  let i = btns.findIndex(b => b.classList.contains('kbd-focus'));
  if (left || right) {
    e.preventDefault();
    // Start: vom Hauptknopf aus – ohne Hauptknopf (gleichwertige Wahl) beim ersten bzw. letzten Knopf
    const pi = btns.findIndex(b => b.classList.contains('primary'));
    i = i >= 0 ? i + (right ? 1 : -1) : pi < 0 ? (right ? 0 : btns.length - 1) : pi + (right ? 1 : -1);
    i = (i + btns.length) % btns.length;
    btns.forEach((b, k) => b.classList.toggle('kbd-focus', k === i));
    moveEnterKbd(btns[i]);
    if (G.overlay) G.overlay.btnAct = btns[i].dataset.act;
    if (btns[i].dataset.tip) showTip(btns[i]); else hideTip();
    return true;
  }
  if (c === 'Enter' && i >= 0) { e.preventDefault(); btns[i].click(); return true; }
  return false;
}

// Knopf per Ziffer wählen (wie ← →): markieren, Enter löst aus – Ziffern führen nirgends sofort etwas aus
function focusButton(act) {
  const btns = [...$('overlay-box').querySelectorAll('.ov-btns .btn')].filter(b => !b.classList.contains('disabled'));
  const b = btns.find(x => x.dataset.act === act);
  if (!b) return false;
  btns.forEach(x => x.classList.toggle('kbd-focus', x === b));
  moveEnterKbd(b);
  if (G.overlay) G.overlay.btnAct = act;
  if (b.dataset.tip) showTip(b); else hideTip();
  return true;
}

// Liste + Beschreibung: → setzt den Fokus in die Beschreibung (goldener Rahmen, Liste gedimmt), dort scrollen ↑ ↓,
// ← oder Esc führen zurück. Nach jedem Neuzeichnen mark() aufrufen. key(e) gibt true zurück, wenn die Taste verbraucht wurde.
function detailNav(selector = '.svc-detail, .cx-detail') {
  let on = false;
  const box = () => $('overlay-box');
  const nav = {
    get on() { return on; },
    off() { on = false; nav.mark(); },
    enter() { on = true; nav.mark(); },   // von außen in die Beschreibung wechseln (z. B. → in der letzten Spalte eines Rasters)
    mark() {
      const d = box().querySelector(selector), l = box().querySelector('.shop-list');
      if (d) d.classList.toggle('kbd-focus', on);
      if (l) l.classList.toggle('kbd-blur', on);
      const kh = box().querySelector('.keyhelp[data-detail]');
      if (kh) kh.innerHTML = on ? kh.dataset.detail : kh.dataset.list;
    },
    key(e) {
      const c = e.code, d = box().querySelector(selector);
      if (!on) {
        if ((isRight(c)) && d && d.textContent.trim()) { e.preventDefault(); on = true; nav.mark(); return true; }
        return false;
      }
      if (isLeft(c) || c === 'Escape') { e.preventDefault(); nav.off(); return true; }
      if (isUp(c) || isDown(c)) {
        e.preventDefault();
        if (d) d.scrollTop += (isUp(c) ? -1 : 1) * SCROLL_STEP;
        return true;
      }
      if (c === 'Tab') on = false;   // Reiterwechsel: zurück in die Liste (das Fenster zeichnet neu)
      return false;
    },
  };
  return nav;
}

// Einfache Ja/Nein-Abfrage
// opts.noSpace: Leertaste löst nicht aus (endgültige Aktionen: Zurücksetzen, Importieren, Überschreiben)
function confirmBox(title, text, yesLabel, onYes, onNoFn = closeOverlay, opts = {}) {
  // Rückfragen springen beim Schließen nicht im Fenster-Stapel zurück – sie kehren selbst dorthin zurück, wo sie herkamen
  const yes = () => navigate(() => { closeOverlay(); onYes(); });
  const onNo = () => navigate(onNoFn);
  openOverlay(`<h2>${esc(title)}</h2><p class="center">${esc(text)}</p>` +
    `<div class="ov-btns"><button class="btn primary" data-act="yes">${esc(yesLabel)} <kbd>Enter</kbd></button>` +
    `<button class="btn" data-act="no">${T('Abbrechen')} <kbd>Esc</kbd></button></div>`,
  e => { if (buttonNav(e)) return; if (e.code === 'Enter') { e.preventDefault(); yes(); } if (e.code === 'Escape') onNo(); },
  { yes, no: onNo }, onNo);
  if (opts.noSpace) G.overlay.noSpace = true;
  if (opts.instant) G.overlay.openedAt = 0;   // vom Spieler selbst geöffnet (Menü, Knopf): Enter wirkt sofort
}

// Reine Mitteilung mit einem Knopf (Enter und Esc schließen)
function noticeBox(title, text) {
  openOverlay(`<h2>${esc(title)}</h2><p class="center">${esc(text)}</p>` +
    `<div class="ov-btns"><button class="btn primary" data-act="close">${T('Verstanden')} <kbd>Enter</kbd></button></div>`,
  e => { if (e.code === 'Enter' || e.code === 'Escape') { e.preventDefault(); closeOverlay(); } }, { close: closeOverlay }, closeOverlay, { noSpace: true });
}

// Rückfall, wenn der Browser die Zwischenablage nicht erlaubt: Textfeld mit markiertem Inhalt über allem (Strg+C, dann Esc).
// Eigenes Element statt Fenster – das offene Fenster (z. B. Ende des Abenteuers) bleibt darunter erhalten.
function copyFallback(text) {
  const old = $('copy-box'); if (old) old.remove();
  const box = document.createElement('div');
  box.id = 'copy-box'; box.className = 'copy-box frame';
  box.innerHTML = `<p class="small center">${T('Zum Kopieren:')} <kbd>Strg</kbd>+<kbd>C</kbd></p><textarea readonly rows="${Math.min(12, text.split('\n').length + 1)}"></textarea>` +
    `<div class="ov-btns"><button class="btn">${T('Schließen')} <kbd>Esc</kbd></button></div>`;
  const ta = box.querySelector('textarea'), close = () => box.remove();
  ta.value = text;
  box.querySelector('button').onclick = close;
  box.addEventListener('keydown', e => { e.stopPropagation(); if (e.code === 'Escape' || e.code === 'Enter') { e.preventDefault(); close(); } });
  document.body.appendChild(box);
  ta.focus(); ta.select();
}

// Reiter „Steuerung“ der Einstellungen: Zeilen der Tastentabelle (nur Tastatur – die Maus erklärt sich von selbst)
// Frei belegbare Tasten erscheinen als Knopf: Klick darauf, dann die neue Taste drücken
function controlsRows() {
  const row = (k, keys) => `<tr><td>${k}</td><td>${keys}</td></tr>`;
  // Gamepad-Modus: dieselben Zeilen mit den Knöpfen (nicht belegbar)
  if (Pad.on) {
    const pk = a => `<kbd>${esc(padKey(a))}</kbd>`, P = c => `<kbd>${esc(padLabel(c))}</kbd>`;
    return row(T('Bewegen'), `${T('Steuerkreuz/Stick')} · ${T('diagonal: zwei Richtungen zugleich')}`) +
      row(T('Ziel wechseln'), `${pk('target')} · ${P('LB')} ${T('zurück')}`) +
      row(T('Fähigkeiten'), `${pk('ab1')}${pk('ab2')}${pk('ab3')}${pk('ab4')}${pk('ab5')}`) +
      row(T('Tränke'), `${pk('heal')} ${T('Heiltrank')} · ${pk('mana')} ${T('Manatrank')}`) +
      row(T('Zusatzleiste'), `${pk('hot1')}${pk('hot2')}${pk('hot3')}${pk('hot4')} ${T('Felder 1–4')}`) +
      row(T('Warten'), pk('wait')) +
      row(T('Erkunden'), pk('explore')) +
      row(T('Begleiter'), `${pk('orders')} ${T('Befehl wechseln')} · ${pk('burst')} ${T('Jetzt!')}`) +
      row(T('Treppe'), pk('stairs')) +
      row(T('Kartenzoom'), `${T('rechter Stick')} ↑ ${T('vergrößern')} · ↓ ${T('verkleinern')}`) +
      // Fenster: je ein Eintrag
      row(T('Charakter'), pk('char')) +
      row(T('Questlog'), pk('quests')) +
      row(T('Menü'), P('START'));
  }
  const kb = a => `<button class="kbtn ${rebinding === a ? 'rec' : ''} ${Settings.keys[a] ? 'custom' : ''}" data-act="bind:${a}" ` +
    `data-tip="${esc(`<div class="tt-title">${T(KEY_NAMES[a])}</div><div class="tt-click">${T('Klick: neue Taste festlegen')}</div>` +
      (Settings.keys[a] ? `<div class="tt-line muted">${T`(Standard: ${keyLabel(KEY_DEFAULTS[a])})`}</div>` : ''))}">` +
    `${rebinding === a ? T('Taste …') : esc(keyOf(a))}</button>`;
  return row(T('Bewegen'), `<kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd> · <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> · Numpad · ${T('diagonal: zwei Richtungen zugleich')}`) +
    row(T('Ziel wechseln'), `${kb('target')} · <kbd>⇧</kbd>+${kb('target')} ${T('zurück')}`) +
    row(T('Fähigkeiten'), `${kb('ab1')}${kb('ab2')}${kb('ab3')}${kb('ab4')}${kb('ab5')}`) +
    row(T('Tränke'), `${kb('heal')} ${T('Heiltrank')} · ${kb('mana')} ${T('Manatrank')}`) +
    row(T('Zusatzleiste'), `<kbd>⇧</kbd>+<kbd>1</kbd>–<kbd>${HOTBAR_SIZE}</kbd> · <kbd>Strg</kbd>+<kbd>⇧</kbd>+<kbd>1</kbd>–<kbd>${HOTBAR_SIZE}</kbd> ${T('belegen')}`) +
    row(T('Warten'), `${kb('wait')} · <kbd>.</kbd> · Numpad <kbd>5</kbd>`) +
    row(T('Erkunden'), kb('explore')) +
    row(T('Begleiter'), `${kb('orders')} ${T('Befehl wechseln')} · ${kb('burst')} ${T('Jetzt!')}`) +
    row(T('Treppe'), `${kb('stairs')} · <kbd>&gt;</kbd> · Numpad <kbd>Enter</kbd>`) +
    row(T('Kartenzoom'), `${kb('zoomIn')} / <kbd>+</kbd> ${T('vergrößern')} · ${kb('zoomOut')} / <kbd>−</kbd> ${T('verkleinern')} · ${T('Mausrad')}`) +
    // Fenster: je ein Eintrag (die Bedienung innerhalb der Fenster steht dort in der Hilfezeile)
    row(T('Charakter'), kb('char')) +
    row(T('Talente'), kb('talents')) +
    row(T('Questlog'), kb('quests')) +
    row(T('Kompendium'), kb('codex')) +
    row(T('Log'), `${kb('log')} · <kbd>⇧</kbd>+${kb('log')} ${T('Filter')}`) +
    row(T('Handbuch'), `${kb('help')} · <kbd>F1</kbd> · <kbd>?</kbd>`) +
    row(T('Menü'), '<kbd>Esc</kbd>');
}

// Zwischenüberschrift in den Tabellen der Einstellungen
const setHead = (title, note = '') => `<tr class="set-sec"><th colspan="2">${title}${note ? ` <small class="muted">${note}</small>` : ''}</th></tr>`;

// Kartenlegende (Handbuch, Reiter „Legende“): nach Gruppen sortiert, je Zeile [Symbol, Bedeutung, Beschreibung, id].
// id: Schlüssel der Freischaltung (LEGEND_UNLOCK) – ein Symbol erscheint erst, wenn Ihr es auf der Karte gesehen habt.
function legendGroups() {
  const g = (ch, color, style = '') => `<b style="color:${color};${style}">${ch}</b>`;
  const groups = [
    [T('Gelände'), [
      [g('@', '#fff'), T('Ihr'), '', 'you'],
      [g('#', '#8a6a44'), T('Wand'), '', 'wall'],
      [g('·', '#6a5a48'), T('Boden'), '', 'floor'],
      [g('&gt;', '#fff'), T('Treppe zur nächsten Ebene'), '', 'stairs'],
      [g('&gt;', '#d03030'), T('Versiegelte Treppe – erst den Boss besiegen'), '', 'sealed'],
      [g('~', '#4a8aff'), T('Wasser – wer darin steht, ist verlangsamt'), '', 'water'],
      [g('~', '#ff7a3a'), T('Lava – Feuerschaden pro Runde, Gegner meiden sie'), '', 'lava'],
      [g('%', '#ffd100'), T('Erzader – Abbauen bringt Gold und lockt Gegner an'), '', 'ore'],
      [g('∩', '#ff3cff'), T('Leerenriss – Gegner brechen hervor, danach eine Truhe'), '', 'rift'],
    ]],
    [T('Beute'), [
      [g('$', '#ffd100'), T('Gold'), '', 'gold'],
      [CHESTS.map(c => g('■', c.color)).join(''), T('Truhen (Holz → Prunk)'), '', 'chest'],
      [g('□', '#5a5048'), T('Geöffnete Truhe'), '', 'opened'],
      [g(')', '#1eff00') + g('^', '#0070dd') + g('[', '#fff') + g('{', '#1eff00') + g('_', '#0070dd') + g('"', '#a335ee'),
        T('Abgelegte Ausrüstung (Farbe = Seltenheit)'), '', 'gear'],
      [g('!', '#ff4040') + g('!', '#4a8aff'), T('Trank am Boden (Tragelimit erreicht)'), '', 'floorpotion'],
      [g('§', '#c8a0ff') + g('§', '#ff6060'), T('Vorrat am Boden (Gürtel voll)'), '', 'floorcons'],
      [g('▣', '#ffd100'), T('Verschlossene Schatztruhe – den Schlüssel trägt ein Elite-Gegner'), '', 'locked'],
      [g('¬', '#ffd100'), T('Schlüssel'), '', 'key'],
      [g('¡', '#ffe080'), T('Verlorene Laterne (Quest)'), '', 'lantern'],
      [Object.values(TRAPS).map(t => g('¤', t.color)).join(''), T('Entdeckte Falle – darauftreten entschärft sie'), '', 'trap'],
      [['red', 'yellow', 'teal'].map(c => g('♣', shroomColor(c))).join(''), T('Glühkappe – dauerhafte Wirkung je Farbe, erst nach dem ersten Bissen bekannt'), '', 'shroom'],
    ]],
    [T('Orte & Begegnungen'), Object.entries(EVENTS).map(([id, e]) => [g(e.glyph, e.color), `${esc(e.name)} – <span class="muted">${esc(e.hint)}</span>`, esc(e.desc || ''), 'ev:' + id])],
    [T('Personen'), [
      ...Object.entries(NPC_TYPES).map(([role, n]) => [g(n.glyph, n.color), T(n.name), NPC_INFO[role] ? T(NPC_INFO[role]) : '', 'npc:' + role]),
      [g('@', '#9a9a9a') + g('!', '#ffd100'), T('Gefangener – befreien und in der Taverne abliefern'), '', 'npc:prisoner'],
      [g('?', '#ffd100'), T('Über der Taverne: hier den Gefangenen abliefern'), '', 'npc:prisoner'],
      [g('@', 'var(--comp)'), T('Begleiter'), '', 'ally'],
      [g('w', '#abd473') + g('u', '#c08a50') + g('h', '#e0d080') + g('l', '#8788ee'), T('Begleittiere: Wolf, Bär, Falke (Jäger) und Leerwandler (Hexenmeister)'), '', 'pet'],
      [`<b class="ally-mark" style="color:#abd473">w</b>`, T('Grüne Ecke: verbündet'), '', 'allymark'],
    ]],
    [T('Gegner'), [
      // Kleinbuchstabe: gewöhnlicher Gegner · Großbuchstabe: großer Gegner · eigenes Symbol: Boss
      [g('k', '#d9a441'), T('Gegner (Kleinbuchstabe je Art)'), '', 'enemy'],
      [g('O', '#d08050'), T('Großer Gegner (Großbuchstabe)'), '', 'bigenemy'],
      [g('!', '#ffd100'), T('Über einem Gegner: hat Euch bemerkt'), '', 'aware'],
      [g('g', '#c08a4a', 'border:1px solid var(--elite);padding:0 2px'), T('Elite-Gegner'), '', 'elite'],
      [g('w', '#9aa0a6', 'border:1px solid var(--rare);padding:0 2px'), T('Rare Gegner – stark, mit besserer Beute'), '', 'rare'],
      [g(Object.values(MINIBOSSES)[0].glyph, Object.values(MINIBOSSES)[0].color), T('Mini-Boss – manchmal auf Ebenen ohne Boss (ab Ebene 2)'), '', 'miniboss'],
      [g('Ψ', '#ffb000'), T('Boss (eigenes Symbol)'), '', 'boss'],
      [`<b style="background:#601010;color:#fff">×</b>`, T('Rote Felder: angekündigter Angriff – ausweichen!'), '', 'telegraph'],
      [`<b style="background:#3a1048;color:#fff">·</b>`, T('Violette Felder: außerhalb des Kreises – Schaden pro Runde'), '', 'ring'],
    ]],
  ];
  return groups;
}
