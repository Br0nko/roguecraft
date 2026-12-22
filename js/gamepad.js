'use strict';
// Gamepad-Steuerung: Die Knöpfe werden auf die vorhandenen Tasten-Aktionen abgebildet (als Tastenereignis mit e.pad) –
// so funktionieren Karte, Fenster und Menüs ohne Sonderwege. Nur Controller mit Standard-Layout (Xbox-Bezeichnung):
//   Im Spiel: Steuerkreuz/Stick bewegen (8 Richtungen) · A Treppe · B Erkunden · X Warten · Y Charakter · LB/RB Ziel
//             RT gehalten + A/B/X/Y/LB: Fähigkeiten 1–5 · LT kurz: Heiltrank · LT gehalten + A/B/X: Manatrank, Befehl, Jetzt!
//             LT gehalten + Steuerkreuz ↑ → ↓ ←: Zusatzleiste 1–4
//             Start: Spielmenü · Back: Questlog · rechter Stick ↑/↓: Kartenzoom
//   In Fenstern und Menüs: Richtungen (4) · A bestätigen · B schließen · LB/RB Reiter · X/Y die ersten beiden Zweitaktionen
//             des Fensters (z. B. Zerstören, Neu würfeln – siehe padAssignXY), sonst ohne Wirkung
// Gehaltene Richtungen wiederholen sich (PAD_DELAY, dann alle PAD_REPEAT ms); öffnet oder schließt sich ein Fenster,
// muss die Richtung neu gedrückt werden. Abschaltbar in den Einstellungen (Settings.gamepad).
// Eingeschaltet und erkannt (Pad.on): alle Tastenangaben zeigen die Gamepad-Knöpfe (siehe „Beschriftung“ unten).
const PAD_DEAD = 0.5, PAD_DELAY = 260, PAD_REPEAT = 140, PAD_HYST = Math.PI / 12;   // Hysterese: 15° über die Grenze
const PAD_BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
// Belegung im Spiel (Aktion → Knopf bzw. Halten+Knopf) – gilt für die Wirkung (poll) und die Beschriftung (keyOf)
const PAD_ACTIONS = { stairs: 'A', explore: 'B', wait: 'X', char: 'Y', target: 'RB',
  ab1: 'RT+A', ab2: 'RT+B', ab3: 'RT+X', ab4: 'RT+Y', ab5: 'RT+LB',
  heal: 'LT', mana: 'LT+A', orders: 'LT+B', burst: 'LT+X', quests: 'BACK',
  // Zusatzleiste 1–4: LT gehalten + Steuerkreuz (↑ → ↓ ←) – dabei bewegt das Steuerkreuz nicht
  hot1: 'LT+UP', hot2: 'LT+RIGHT', hot3: 'LT+DOWN', hot4: 'LT+LEFT' };
const PAD_GLYPH = { A: 'Ⓐ', B: 'Ⓑ', X: 'Ⓧ', Y: 'Ⓨ', LB: 'LB', RB: 'RB', LT: 'LT', RT: 'RT', BACK: 'Back', START: 'Start', UP: '↑', RIGHT: '→', DOWN: '↓', LEFT: '←' };
const padLabel = combo => combo.split('+').map(k => PAD_GLYPH[k] || k).join('+');
// Knopf einer Aktion ('' = kein eigener Knopf – Talente, Kompendium, Handbuch gehen über Start → Spielmenü)
const padKey = a => (PAD_ACTIONS[a] ? padLabel(PAD_ACTIONS[a]) : '');

// ---------------------------------------------------------------- Beschriftung im Gamepad-Modus
// Gamepad an (Einstellungen) und erkannt: Tasten in Fenstern, Knöpfen und Hilfezeilen zeigen die Gamepad-Knöpfe.
// Feste Fenstertasten werden übersetzt, alles mit dem Gamepad nicht Drückbare ausgeblendet; die ursprüngliche
// Beschriftung bleibt in data-k (zurück beim Abschalten). Aktionen liefert keyOf() schon passend.
const PAD_FIXED = { Esc: 'B', '← Esc': 'B', Enter: 'A', Tab: 'LB/RB', '⇧+Tab': 'LB' };
const PAD_OWN = /^(Ⓐ|Ⓑ|Ⓧ|Ⓨ|LB|RB|LT|RT|Back|Start|LB\/RB)(\+(Ⓐ|Ⓑ|Ⓧ|Ⓨ|LB|RB|↑|→|↓|←))?$/;
const PAD_ARROWS = /^[↑↓←→\s]+$/;
const PAD_COLORS = { 'Ⓐ': '#6fdc4f', 'Ⓑ': '#ff5a4a', 'Ⓧ': '#4aa0ff', 'Ⓨ': '#ffd040' };
function padText(t) {
  t = t.trim();
  if (PAD_FIXED[t]) return padLabel(PAD_FIXED[t]);
  if (PAD_OWN.test(t) || PAD_ARROWS.test(t)) return t;
  return null;   // nicht drückbar
}
function padRelabelEl(el, on) {
  if (!on) {
    if (el.dataset.k !== undefined) { el.textContent = el.dataset.k; delete el.dataset.k; }
    el.classList.remove('pad-hide', 'pad-k'); el.style.removeProperty('--pc');
    const part = el.closest('.kh'); if (part) part.classList.remove('pad-hide');
    return;
  }
  if (el.dataset.k !== undefined) return;   // schon übersetzt
  // data-pad: Ersatztaste fürs Gamepad (z. B. eine Buchstabentaste, die auch mit Enter → Ⓐ geht)
  const orig = el.textContent, t = padText(el.dataset.pad || orig);
  el.dataset.k = orig;
  if (t === null) {
    el.classList.add('pad-hide');
    const part = el.closest('.kh'); if (part) part.classList.add('pad-hide');   // ganze Hilfe-Angabe ausblenden
    return;
  }
  el.textContent = t;
  el.classList.add('pad-k');
  const c = PAD_COLORS[t[t.length - 1]];
  if (c) el.style.setProperty('--pc', c);
}
const padTargets = root => (root.querySelectorAll ? root.querySelectorAll('kbd, .kh > b:first-child') : []);

// Ⓧ, Ⓨ, LT+Ⓧ, LT+Ⓨ in Fenstern und Menüs: Zweitaktionen mit einer Buchstabentaste (z. B. Zerstören X, Sortieren O,
// Neu würfeln R, Gruppen G) – nach fester Rangfolge (PAD_PRIO), deaktivierte Knöpfe zählen nicht. Pad.xy: Platz → Tastencode.
// Nur Änderungen werden geschrieben (der Observer sieht jede Änderung – sonst liefe er im Kreis).
const PAD_LETTER = /^[A-Z]$/;
const PAD_PRIO = 'XROGFNE';
// Fenster, die ein Knopf öffnet (Charakter: Ⓨ), schließt derselbe Knopf – dort ist Ⓨ nicht frei (G.overlay.padToggle)
// G.overlay.padY / padBack: Aktion des Fensters (actions) für Ⓨ bzw. Back – z. B. Charakter schließen, im Spielmenü öffnen
const padSlots = () => (G.overlay && G.overlay.padY ? ['X', 'LT+X', 'LT+Y', 'LT+B'] : ['X', 'Y', 'LT+X', 'LT+Y', 'LT+B']);
function padSetSlot(el, slot) {
  const part = el.closest('.kh');
  if (slot) {
    const t = padLabel(slot);
    if (el.textContent !== t) el.textContent = t;
    el.classList.remove('pad-hide'); el.classList.add('pad-k'); el.style.setProperty('--pc', PAD_COLORS[t[t.length - 1]]);
    if (part) part.classList.remove('pad-hide');
  } else if (!el.classList.contains('pad-hide')) {
    el.classList.add('pad-hide'); el.classList.remove('pad-k');
    if (part) part.classList.add('pad-hide');
  }
}
function padAssignXY() {
  const xy = {};
  const root = G.overlay ? document.getElementById('overlay-box') : document.getElementById('screen-' + G.screen);
  if (Pad.on && root && !(G.screen === 'game' && !G.overlay)) {
    const els = [...root.querySelectorAll('button kbd[data-k], .kh > b[data-k]')].filter(k => !k.dataset.pad && PAD_LETTER.test(k.dataset.k.trim()));
    // Feste Belegung je Fenster: auch deaktivierte Aktionen behalten ihren Knopf (sie wirken dann nur nicht) – sonst
    // wanderte z. B. Zerstören mit der Auswahl von Ⓧ weg. In Fenstern mit Suchfeld bekommt F (Suche) keinen Knopf –
    // mit dem Gamepad lässt sich nicht tippen (im Charakterfenster ist F dagegen „Schildhand“).
    const rank = l => (PAD_PRIO.includes(l) ? PAD_PRIO.indexOf(l) : 99);
    const slots = padSlots(), letters = [...new Set(els.map(k => k.dataset.k.trim()))].filter(l => l !== 'F' || !root.querySelector('input')).sort((a, b) => rank(a) - rank(b)).slice(0, slots.length);
    letters.forEach((l, i) => { xy[slots[i]] = 'Key' + l; });
    for (const el of els) { const i = letters.indexOf(el.dataset.k.trim()); padSetSlot(el, i >= 0 ? slots[i] : null); }
  }
  Pad.xy = xy;
}

const Pad = {
  prev: [],        // Knöpfe der letzten Abfrage (für „gerade gedrückt“)
  dir: null,       // gehaltene Richtung [dx, dy], Sektor des Sticks und Zeitpunkt der nächsten Wiederholung
  sector: null, dirNext: 0,
  ctx: '',         // Zustand (Bildschirm/Fenster) – ändert er sich, endet eine gehaltene Richtung
  ltCombo: false,  // LT wurde mit einem anderen Knopf kombiniert (dann beim Loslassen kein Heiltrank)
  greeted: false,
  on: false,       // Gamepad-Modus: eingeschaltet und erkannt (Beschriftung)
  xy: {},          // Ⓧ/Ⓨ in Fenstern → Tastencode der Zweitaktion (padAssignXY)
  // Gamepad-Modus wechselt: alles neu beschriften, Spielleiste und offenes Fenster neu zeichnen
  relabel() {
    for (const el of padTargets(document)) padRelabelEl(el, false);
    if (this.on) for (const el of padTargets(document)) padRelabelEl(el, true);
    padAssignXY();
    document.body.classList.toggle('pad-mode', this.on);   // z. B. Ziffern-Abzeichen auf Karten ausblenden
    if (typeof UI !== 'undefined' && UI.refresh && G.screen === 'game' && RUN) { RUN.dirty = true; UI.refresh(); }
    // Offenes Fenster mit seinem Stand neu aufbauen (Tastenangaben aus keyOf) – nicht, während getippt wird (Suche, Name);
    // ohne Fenster: Hauptmenü bzw. Abenteuer-Auswahl neu zeichnen
    const typing = document.activeElement && document.activeElement.tagName === 'INPUT';
    if (G.overlay) { if (G.overlay.reopen && !typing) { try { navigate(() => G.overlay.reopen()); } catch { /* egal */ } } }
    else if (G.screen === 'class' && !typing && typeof renderClassSelect === 'function') renderClassSelect();
    else if (G.screen === 'menu' && typeof renderMenu === 'function') renderMenu();
  },
  setOn(on) { if (on !== this.on) { this.on = on; this.relabel(); } },
  pad() { const ps = navigator.getGamepads ? [...navigator.getGamepads()] : []; return ps.find(p => p && p.connected && p.mapping === 'standard') || null; },
  connected() { return !!this.pad(); },
  inGame: () => G.screen === 'game' && !G.overlay && RUN && !RUN.over,

  // Tastendruck nachbilden: keydown und keyup mit Code – e.pad kennzeichnet ihn (z. B. für die Tastenbelegung)
  key(code, o = {}) {
    if (!code) return;
    const init = { code, key: o.key || code, bubbles: true, cancelable: true, shiftKey: !!o.shift };
    for (const type of ['keydown', 'keyup']) {
      const ev = new KeyboardEvent(type, init);
      Object.defineProperty(ev, 'pad', { value: true });
      document.dispatchEvent(ev);
    }
  },
  // Richtung: im Spiel als Ziffernblock (auch diagonal), sonst als Pfeiltaste (nur gerade)
  move([dx, dy]) {
    if (this.inGame()) return this.key({ '-1,-1': 'Numpad7', '0,-1': 'Numpad8', '1,-1': 'Numpad9', '-1,0': 'Numpad4', '1,0': 'Numpad6', '-1,1': 'Numpad1', '0,1': 'Numpad2', '1,1': 'Numpad3' }[`${dx},${dy}`]);
    this.key(dx < 0 ? 'ArrowLeft' : dx > 0 ? 'ArrowRight' : dy < 0 ? 'ArrowUp' : 'ArrowDown');
  },
  // Stick → Richtung: im Spiel 8, in Fenstern 4 Sektoren – der bisherige Sektor bleibt, bis der Stick deutlich darüber hinaus ist
  stickDir(ax, ay) {
    if (Math.hypot(ax, ay) <= PAD_DEAD) { this.sector = null; return [0, 0]; }
    const n = this.inGame() ? 8 : 4, w = 2 * Math.PI / n, ang = Math.atan2(ay, ax);
    let s = Math.round(ang / w);
    if (this.sector !== null && this.sector !== s) {
      const centre = this.sector * w, diff = Math.atan2(Math.sin(ang - centre), Math.cos(ang - centre));
      if (Math.abs(diff) < w / 2 + PAD_HYST) s = this.sector;
    }
    this.sector = s;
    return [Math.round(Math.cos(s * w)), Math.round(Math.sin(s * w))];
  },

  poll() {
    if (!Settings.gamepad) { this.setOn(false); return; }
    if (document.hidden) return;
    const p = this.pad();
    this.setOn(!!p && G.keyDevice === 'pad');   // Beschriftung folgt dem zuletzt benutzten Gerät
    if (!p) { this.prev = []; this.dir = null; return; }
    if (!this.greeted) {
      this.greeted = true;
      if (typeof Tutorial !== 'undefined') Tutorial.learn('gamepad', false);   // Handbuch-Eintrag auch im Hauptmenü freischalten
      if (typeof UI !== 'undefined' && UI.info) UI.info(T('Gamepad verbunden – Belegung im Handbuch.'));
    }
    const b = i => !!(p.buttons[i] && (p.buttons[i].pressed || p.buttons[i].value > 0.5));
    const now = performance.now(), down = i => b(i) && !this.prev[i], up = i => !b(i) && this.prev[i];
    const game = this.inGame();
    // Fenster auf oder zu, Bildschirm gewechselt: eine gehaltene Richtung endet (erst loslassen)
    const ctx = `${G.screen}|${G.overlay ? G.overlay.serial : 0}|${RUN && RUN.over}`;   // auch Wechsel von Fenster zu Fenster
    if (ctx !== this.ctx) { this.ctx = ctx; if (this.dir) this.dir = 'wait'; }
    // Richtung aus Steuerkreuz oder linkem Stick
    // Im Spiel mit LT gehalten gehört das Steuerkreuz der Zusatzleiste (hot1–4) – dann keine Bewegung darüber
    const padHot = game && b(PAD_BTN.LT);
    let dx = padHot ? 0 : (b(PAD_BTN.RIGHT) ? 1 : 0) - (b(PAD_BTN.LEFT) ? 1 : 0), dy = padHot ? 0 : (b(PAD_BTN.DOWN) ? 1 : 0) - (b(PAD_BTN.UP) ? 1 : 0);
    if (!game && dx && dy) dy = 0;   // Fenster: nur gerade
    if (!dx && !dy && p.axes.length >= 2) [dx, dy] = this.stickDir(p.axes[0], p.axes[1]);
    if (dx || dy) {
      if (this.dir === 'wait') { /* erst loslassen */ }
      else if (!this.dir || this.dir[0] !== dx || this.dir[1] !== dy) { this.dir = [dx, dy]; this.dirNext = now + PAD_DELAY; this.move(this.dir); }
      else if (now >= this.dirNext) { this.dirNext = now + PAD_REPEAT; this.move(this.dir); }
    } else this.dir = null;

    const rt = b(PAD_BTN.RT), lt = b(PAD_BTN.LT);
    // LT: kurz und allein im Spiel = Heiltrank. Jeder andere Knopf bzw. jede Richtung während LT gehalten wird, zählt als
    // Kombination (dann beim Loslassen kein Trank) – ebenso, wenn LT außerhalb des Spiels gedrückt wurde
    if (down(PAD_BTN.LT)) { this.ltCombo = false; this.ltGame = game; }
    if (lt && ((dx || dy) || ['A', 'B', 'X', 'Y', 'LB', 'RB', 'RT', 'START', 'BACK'].some(k => down(PAD_BTN[k])))) this.ltCombo = true;
    if (game) {
      // Nach PAD_ACTIONS: RT gehalten (Fähigkeiten), LT gehalten (Manatrank, Befehl, Jetzt!, mit Steuerkreuz Zusatzleiste 1–4) oder einzeln.
      // LT allein (Heiltrank) und Back (Questlog) folgen unten; LB ohne Halten: Ziel zurück.
      const mod = rt ? 'RT' : lt ? 'LT' : '';
      for (const [a, combo] of Object.entries(PAD_ACTIONS)) {
        const [m, k] = combo.includes('+') ? combo.split('+') : ['', combo];
        if (m !== mod || k === 'LT' || k === 'BACK' || !down(PAD_BTN[k])) continue;
        if (mod === 'LT') this.ltCombo = true;
        const hot = /^hot(\d)$/.exec(a);
        if (hot) this.key('Digit' + hot[1], { shift: true, key: '!"§$'[hot[1] - 1] }); else this.key(keyCode(a));
      }
      if (!mod && down(PAD_BTN.LB)) this.key(keyCode('target'), { shift: true });
      // Rechter Stick ↑/↓: Kartenzoom (eine Stufe je Auslenkung, gehalten alle PAD_DELAY ms)
      const ry = p.axes.length >= 4 ? p.axes[3] : 0, zs = ry < -PAD_DEAD ? 1 : ry > PAD_DEAD ? -1 : 0;
      if (zs && (zs !== this.zoomDir || now >= this.zoomNext)) { this.zoomNext = now + PAD_DELAY; G.input = 'key'; G.keyDevice = 'pad'; mapZoom(zs); }
      this.zoomDir = zs;
    } else {
      // Fenster und Menüs
      if (down(PAD_BTN.A)) this.key('Enter');
      // Ⓑ schließt – mit LT gehalten ggf. eine Zweitaktion (LT+Ⓑ)
      if (down(PAD_BTN.B)) { if (lt && this.xy['LT+B']) { this.ltCombo = true; this.key(this.xy['LT+B']); } else this.key('Escape'); }
      // Ⓨ bzw. Back mit eigener Fenster-Aktion (Charakter: schließen · Spielmenü: Charakter bzw. Questlog öffnen · Questlog:
      // schließen) – direkt über die Aktion, nicht über die Taste (die könnte im Fenster etwas anderes bedeuten)
      const ov = G.overlay, padY = ov && ov.padY;
      if (padY && !lt && down(PAD_BTN.Y) && ov.actions[padY] && !Tutorial.wcur) ov.actions[padY]();   // nicht, solange ein Hinweis offen ist
      // Ⓧ/Ⓨ (mit LT gehalten: die nächsten): Zweitaktionen des Fensters (padAssignXY) – ohne Zuordnung ohne Wirkung
      for (const k of ['X', 'Y']) if (down(PAD_BTN[k]) && !(k === 'Y' && padY && !lt)) { const code = this.xy[(lt ? 'LT+' : '') + k]; if (code) this.key(code); }
      if (down(PAD_BTN.LB)) this.key('Tab', { shift: true });
      if (down(PAD_BTN.RB)) this.key('Tab');
    }
    // LT kurz gedrückt (ohne Kombination, im Spiel begonnen und beendet): Heiltrank
    if (up(PAD_BTN.LT) && !this.ltCombo && this.ltGame && game) this.key(keyCode('heal'));
    if (down(PAD_BTN.START)) this.key('Escape');
    // Back: im Spiel und im Hauptmenü das Questlog (über die Taste); in Fenstern nur die Fenster-Aktion (padBack)
    if (down(PAD_BTN.BACK)) {
      if (!G.overlay) this.key(keyCode('quests'));
      else if (G.overlay.padBack && G.overlay.actions[G.overlay.padBack] && !Tutorial.wcur) G.overlay.actions[G.overlay.padBack]();
    }
    this.prev = p.buttons.map((x, i) => b(i));
  },
};
window.addEventListener('gamepadconnected', () => { Pad.greeted = false; });
// Neu eingefügte Inhalte (Fenster, Tooltips, Hilfezeilen) im Gamepad-Modus gleich übersetzen
new MutationObserver(ms => {
  if (!Pad.on) return;
  for (const m of ms) for (const n of m.addedNodes) {
    if (n.nodeType !== 1) continue;
    if (n.matches('kbd, .kh > b:first-child')) padRelabelEl(n, true);
    for (const el of padTargets(n)) padRelabelEl(el, true);
  }
  padAssignXY();
}).observe(document.body, { childList: true, subtree: true });
setInterval(() => Pad.poll(), 30);   // feste Abfrage (etwa 33-mal pro Sekunde)
