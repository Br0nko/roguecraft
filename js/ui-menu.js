'use strict';
// Bildschirme und Hauptmenü, geführte Auswahl eines neuen Abenteuers (G: gemeinsamer Oberflächenzustand).
// (Teil der Oberfläche – früher main.js; Reihenfolge in index.html beachten: Code beim Laden nutzt nur Früheres)

// input: zuletzt benutztes Eingabegerät ('mouse' | 'key') – mit der Maus gibt es z. B. keine Dauer-Auswahl im Inventar
const G = { screen: 'menu', menuIdx: 0, classIdx: 0, overlay: null, lastClass: 0, race: 'human', input: 'mouse' };

// ---------------------------------------------------------------- Bildschirme

function showScreen(id) {
  if (id === 'menu' && DEV_STATE.on) Dev.exit();   // Dev-Modus verlassen: echten Stand neu laden
  if (G.back) G.back.length = 0;   // neuer Bildschirm: kein Zurück in alte Fenster
  Tutorial.winHide();
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === 'screen-' + id));
  G.screen = id;
  if (id === 'menu') renderMenu();
  if (id === 'class') enterClassSelect();
}

// Aktuellen Bildschirm neu zeichnen (z. B. nach einem Sprachwechsel)
function rerenderScreen() {
  if (G.screen === 'menu') renderMenu();
  else if (G.screen === 'class') renderClassSelect();
  else if (G.screen === 'game' && RUN) UI.refresh();
}

// Menüpunkte werden je nach Spielstand aufgebaut ("Fortsetzen" nur mit gespeichertem Run)
function renderMenu() {
  const save = Save.peek();
  const items = [];
  if (save) {
    const s = save.summary;
    items.push(['continue', `${T('Fortsetzen')} <small>– ${esc(s.name)}, ${T`Stufe ${s.level}`}, ${T`Ebene ${s.depth}`}</small>`]);
  }
  const d = dailyInfo(), best = dailyBest();
  items.push(['new', T('Neues Abenteuer')],
    ['daily', `${T('Tages-Herausforderung')} <small>☀ ${best === null ? `${d.cls.name} · ${d.mod.name}` : T`✓ heute Ebene ${best}`}</small>`],
    // Quests: „?“ zeigt, dass etwas abgabebereit ist
    ['quests', T('Questlog') + (!Quests.open() ? ` <small>${LOCK_SVG} ${Quests.lockText()}</small>` : Quests.readyCount() ? ` <small class="gold">? ${T`${Quests.readyCount()} abgabebereit`}</small>` : '')],
    ['hall', T('Ehrenhalle')],
    ['legacy', T('Vermächtnis')], ['codex', T('Kompendium')], ['guide', T('Handbuch')], ['settings', T('Einstellungen')], ['about', T('Über das Spiel')]);
  G.menuIdx = clamp(G.menuIdx, 0, items.length - 1);
  // Zwei Gruppen: Spielen (bis zum Questlog) und Übersicht (ab der Ehrenhalle) – mit Abstand und feiner Linie
  $('main-menu').innerHTML = items.map(([a, label], i) => `<li data-action="${a}" class="${i === G.menuIdx ? 'sel' : ''} ${a === 'hall' ? 'group-start' : ''}` +
    `${a === 'quests' && !Quests.open() ? ' locked' : ''}">${label}</li>`).join('');
  const help = $('menu-help'); if (help) help.innerHTML = keyHelpText([KH.sel(), ['Enter', T('ausführen')]]);
}
// Fenstertasten, die auch im Hauptmenü wirken (wie im Spielmenü) – Eintrag → Belegung
const MENU_KEYS = { quests: 'quests', codex: 'codex', guide: 'help' };

// Beste heute erreichte Ebene in der Tages-Herausforderung (null: heute noch nicht gespielt)
function dailyBest() {
  const day = dailyInfo().day, xs = History.list.filter(e => e.daily === day);
  return xs.length ? Math.max(...xs.map(e => e.depth)) : null;
}

// won: nach dem Sieg (Unendlichkeit) zählt Aufgeben als Sieg
const quitText = (name, level, depth, won = false) => (won ? T`${name} (Stufe ${level}, Ebene ${depth}) wird als Sieg gewertet.`
  : T`${name} (Stufe ${level}, Ebene ${depth}) wird als aufgegeben gewertet.`);

// Gespeichertes Abenteuer vor einem Neustart: Rückfrage, dann wie „Aufgeben“ abschließen (Ehrenhalle, Ruhm)
function replaceSaved(title, yesLabel, then) {
  const s = Save.peek();
  if (!s) return then();
  const sm = s.summary;
  confirmBox(title, quitText(sm.name, sm.level, sm.depth, !!(s.stats && s.stats.won)), yesLabel,
    () => {
      // Nach dem Sieg (Unendlichkeit) zählt auch das Aufgeben als Sieg
      if (Save.load()) { Meta.endRun(RUN.stats.won ? 'win' : 'quit'); RUN.over = true; RUN.deathShown = true; }
      Save.clear();
      then();
    }, closeOverlay, { noSpace: true, instant: true });
}

// Markierung im Hauptmenü verschieben, ohne die Einträge neu aufzubauen (sonst gehen Mausklicks verloren)
function markMenu(i) {
  const items = [...$('main-menu').children];
  G.menuIdx = clamp(i, 0, items.length - 1);
  items.forEach((li, k) => li.classList.toggle('sel', k === G.menuIdx));
}

function continueRun() {
  if (!Save.load()) { UI.error(T('Der Spielstand konnte nicht geladen werden.')); return renderMenu(); }
  renameRun();
  showScreen('game');
  UI.refresh();
  if (RUN.victoryPending && !RUN.mode.endless) UI.victory();   // Sieg ohne getroffene Wahl: erneut fragen
  else if (RUN.pactOffer) UI.offerPact();
}

function menuAction(action) {
  if (action === 'new') replaceSaved(T('Neues Abenteuer?'), T('Neu beginnen'), () => showScreen('class'));
  else if (action === 'daily') {
    // Heute schon gespielt: erneuter Versuch nur nach Rückfrage (der Dungeon ist dann bekannt)
    const go = () => replaceSaved(T('Tages-Herausforderung starten?'), T('Starten'), startDaily), best = dailyBest();
    if (best === null) return go();
    confirmBox(T('Erneut versuchen?'), T`Heute schon gespielt (Ebene ${best}). In der Ehrenhalle zählt Euer bester Versuch des Tages.`, T('Erneut versuchen'), go);
  }
  else if (action === 'continue') continueRun();
  else if (action === 'hall') openHall();
  else if (action === 'quests') { if (!Quests.open()) return UI.error(Quests.lockText()); openQuestLog(); }
  else if (action === 'legacy') openLegacy();
  else if (action === 'codex') openCodex();
  else if (action === 'guide') openGuide();
  else if (action === 'settings') openSettings();
  else if (action === 'about') openAbout();
}

// Über das Spiel: Version und Hinweis zum Projekt
function openAbout() {
  openOverlay(`<h2>World of Roguecraft</h2>` +
    `<p class="center gold">${T`Version ${GAME_VERSION}`} <small class="muted">· ${GAME_DATE}</small></p>` +
    `<p class="center">${T('Ein rundenbasiertes Roguelike im Geist der MMO-Klassiker.')}</p>` +
    `<p class="center small muted">${T('Privates, nicht-kommerzielles Fan-Projekt – kein offizielles Produkt und nicht mit den Rechteinhabern der verwendeten Namen verbunden.')}</p>` +
    `<div class="ov-btns">${closeBtn()}</div>`,
  e => { if (e.code === 'Escape' || e.code === 'Enter') { e.preventDefault(); closeOverlay(); } }, { close: closeOverlay });
}

// Die Auswahl bei „Neues Abenteuer“ wird nicht mehr dauerhaft gespeichert: Aus dem Hauptmenü beginnt man immer von vorn.
// Nur „Neuer Held“ direkt nach einem Abenteuer behält die Auswahl dieser Sitzung (G.wizKeep). Alten Speichereintrag entfernen.
try { localStorage.removeItem(STORE_KEYS.oldPick); } catch { /* egal */ }

// Frische Auswahl: erste freigeschaltete Klasse, Mensch, Normal, neuer Name
function resetPick() {
  G.classIdx = G.lastClass = CLASSES.indexOf(classOrder()[0]);
  G.race = 'human'; G.difficulty = 'normal'; G.mplus = 1; G.pet = 'wolf'; G.heirlooms = true;
  G.heroName = randomName(); G.seed = ''; G.wizDone = false;
}

const randomName = () => HERO_NAMES[Math.floor(Math.random() * HERO_NAMES.length)];

// ---------------------------------------------------------------- Neues Abenteuer: geführte Auswahl
// Vier Schritte: Klasse → Volk → Schwierigkeit → Bereit (G.wizStep 0–3). Je Schritt Karten oben (Symbol + Name, Einzelheiten
// im Tooltip) und darunter eine kurze Beschreibung der Auswahl; renderClassSelect() zeichnet den aktuellen Schritt.
const WIZ_STEPS = ['Klasse', 'Volk', 'Schwierigkeit', 'Bereit'];
const petPickable = c => !!(c.pet && !c.petType);

// Klassen in Anzeigereihenfolge: freigeschaltete zuerst (Startklassen, dann in der Reihenfolge des Freischaltens), gesperrte am Ende
function classOrder() {
  const t = id => (START_CLASSES.includes(id) ? START_CLASSES.indexOf(id) - 1e15 : Meta.data.classes[id] || 1e15);
  const idx = c => CLASSES.indexOf(c);
  const open = CLASSES.filter(c => Meta.classUnlocked(c.id)).sort((a, b) => t(a.id) - t(b.id) || idx(a) - idx(b));
  return [...open, ...CLASSES.filter(c => !Meta.classUnlocked(c.id))];
}

function enterClassSelect() {
  Meta.checkClasses(true);   // ältere Spielstände: bereits erfüllte Bedingungen nachtragen
  // „Neuer Held“ direkt nach einem Abenteuer: letzte Auswahl, gleich bei „Bereit“ – sonst immer von vorn
  const keep = G.wizKeep && G.wizDone;
  G.wizKeep = false;
  if (!keep) resetPick();
  G.classIdx = clamp(G.lastClass || 0, 0, CLASSES.length - 1);
  if (!Meta.classUnlocked(CLASSES[G.classIdx].id)) G.classIdx = CLASSES.indexOf(classOrder()[0]);
  G.wizStep = G.wizMax = keep ? 3 : 0;
  G.wizReturn = false;   // true: von „Bereit“ aus einen Schritt geändert – Weiter/Esc führen direkt zurück
  G.wizFocus = -1;
  if (!G.heroName) G.heroName = randomName();
  G.seed = G.seed || '';
  renderClassSelect();
}

// Werte des Volks auf einen Probehelden anwenden – für die Vorschau der Startwerte
function raceProbe(c, raceId) {
  const p = { cls: c, attrs: { ...c.attrs }, armor: c.armor, crit: c.crit, dodge: c.dodge || 0, resMax: c.res.max, res: 0, xpMult: 1, goldMult: 1,
    potionMult: 1, fovBonus: 0, regenMult: 1, victory: 0, haste: 0, vers: 0, ap: 0, spell: 0 };
  (RACES.find(r => r.id === raceId) || RACES[0]).apply(p);
  return p;
}

// Klassenmeisterschaft: drei Belohnungen je Klasse (Normal, Heroisch, Mythisch) mit Status
function masteryRewards(cls) {
  return MASTERY_DIFFS.map(d => {
    const R = d === 'normal' ? MASTERY[cls] : d === 'heroic' ? MASTERY_HEROIC : MASTERY_MYTHIC;
    const extra = d === 'normal' ? T('gilt für alle Helden') : d === 'mythic' ? T`Titel „${titleName('master_' + cls)}“` : T('nur diese Klasse');
    return { d, D: DIFFICULTIES[d], ok: Meta.mastery(cls, d), name: T(R.name), desc: d === 'heroic' ? heroicDesc(cls) : T(R.desc), extra };
  });
}
// Heroisch konkret: der Erbe-Wert der Klasse ein zweites Mal
const heroicDesc = cls => T`${T(MASTERY[cls].desc).replace(/\.$/, '')} zusätzlich und ein Talentpunkt zum Start.`;

// Bestwert einer Klasse auf einem Grad – bei Mythisch+ die höchste geschaffte Stufe, sonst die tiefste Ebene
function classBestText(cls, dk) {
  const k = dk === 'mplus' ? Meta.classMplusBest(cls) : 0, d = Meta.classBest(cls, dk);
  return k ? T`Beste: +${k}` : d ? T`Beste: Ebene ${d}` : '';
}

const diffOpen = () => DIFF_ORDER.filter(id => Meta.diffUnlocked(id));
const pctUp = f => Math.round((f - 1) * 100);

// Ist der Schritt erledigt (darf es weitergehen)? Grund als Text, sonst ''
function wizBlock(step) {
  const c = CLASSES[G.classIdx];
  if (step >= 0 && !Meta.classUnlocked(c.id)) return `${T('Klasse noch gesperrt.')} ${T(CLASS_UNLOCKS[c.id].text)}`;
  if (step >= 1 && !Meta.data.races[G.race]) return T('Dieses Volk ist noch nicht freigeschaltet.');
  if (step >= 2 && !Meta.diffUnlocked(G.difficulty)) return T('Dieser Schwierigkeitsgrad ist noch gesperrt.');
  return '';
}
// Bis zu welchem Schritt darf man springen? (alle davor müssen erledigt sein)
const wizReach = () => { let s = 0; while (s < 3 && !wizBlock(s)) s++; return s; };

// Karte eines Schritts: Symbol + Name, Einzelheiten im Tooltip
const wizCard = (id, i, sel, locked, icon, name, color, tip, sub = '') =>
  `<div class="wiz-card ${sel ? 'sel' : ''} ${locked ? 'locked' : ''}" data-wiz="pick:${id}" style="--cc:${color}" data-tip="${esc(tip)}">` +
  `<span class="wc-key">${i + 1}</span><div class="wc-ic">${icon}</div><div class="wc-name">${locked ? LOCK_SVG + ' ' : ''}${esc(name)}</div>${sub}</div>`;

function renderClassSelect() {
  // Auswahl gültig halten (Volk nach Kauf im Vermächtnis, freigeschaltete Grade, Mythisch+-Stufe)
  if (G.pendingRace && Meta.data.races[G.pendingRace]) G.race = G.pendingRace;
  G.pendingRace = null;
  if (!Meta.data.races[G.race]) G.race = 'human';
  if (!Meta.diffUnlocked(G.difficulty)) G.difficulty = 'normal';
  G.mplus = clamp(G.mplus || Meta.mplusMax(), 1, Math.max(1, Meta.mplusMax()));
  G.wizStep = clamp(G.wizStep || 0, 0, wizReach());
  G.wizMax = Math.max(G.wizMax || 0, G.wizStep);
  const s = G.wizStep, c = CLASSES[G.classIdx], race = RACES.find(r => r.id === G.race);
  const picked = [c.name, race.name, diffInfo(G.difficulty, G.mplus).name];
  // Schritte: erledigt (✓, bis zum weitesten erreichten), aktuell, noch offen (erst über „Weiter“ erreichbar)
  const max = G.wizMax || 0, done = i => i !== s && i <= max && i < 3;
  $('wiz-steps').innerHTML = WIZ_STEPS.map((n, i) => `<span class="wiz-step ${i === s ? 'on' : ''} ${done(i) ? 'done' : ''} ${i > max ? 'off' : ''}" data-wiz="step:${i}">` +
    `<b>${done(i) ? '✓' : i + 1}</b> ${T(n)}${done(i) && picked[i] ? ` <small>${esc(picked[i])}</small>` : ''}</span>`).join('<span class="wiz-sep">›</span>');
  $('screen-class').dataset.step = s;
  [wizClass, wizRace, wizDiff, wizReady][s](c, race);
  const why = wizBlock(s), to = wizTarget();
  $('wiz-nav').innerHTML = `<button class="btn" data-wiz="back">${s ? T('Zurück') : T('Hauptmenü')} <kbd>Esc</kbd></button>` +
    `<span class="wiz-help"></span>` +
    `<button class="btn primary ${why ? 'disabled' : ''}" data-wiz="next"${why ? ` data-tip="${esc(`<div class="tt-why">${esc(why)}</div>`)}"` : ''}>` +
    `${s === 3 ? T('Abenteuer beginnen') : to > s + 1 ? T`Weiter zu „${T(WIZ_STEPS[to])}“` : T('Weiter')} <kbd>Enter</kbd></button>`;
  renderWizHelp();
  wizMark();
  // Fensterhinweis zum Schritt (z. B. Schwierigkeit) – nur ohne offenes Fenster darüber
  if (!G.overlay) { if (s === 2) Tutorial.win('wiz:diff'); else if (Tutorial.wcur && Tutorial.wcur.ctx.startsWith('wiz:')) Tutorial.winHide(); }
}

// Wohin führt „Weiter“? Zum nächsten Schritt – nach einer Änderung von „Bereit“ aus direkt zurück zu „Bereit“
function wizTarget() {
  const s = G.wizStep;
  if (s >= 3) return 3;
  return G.wizReturn && !wizBlock(2) ? 3 : s + 1;
}

// Tastatur im Detailbereich: Elemente mit Tooltip oder Aktion (Fähigkeiten, Spezialisierungen, Meisterschaft, Attribute,
// Startausrüstung, Stufenwahl, Begleittier, Name, Seed …) – G.wizFocus: Index, −1 = Karten oben
const wizItems = () => [...$('wiz-detail').querySelectorAll('[data-tip], [data-wiz], input')].filter(el => !el.disabled && el.offsetParent);
function wizMark() {
  const items = wizItems();
  document.querySelectorAll('#wiz-detail .kbd-focus').forEach(el => el.classList.remove('kbd-focus'));
  if (G.wizFocus >= items.length) G.wizFocus = items.length - 1;
  $('wiz-grid').classList.toggle('kbd-blur', G.wizFocus >= 0);
  if (G.wizFocus < 0 || !items.length) { G.wizFocus = -1; return; }
  const el = items[G.wizFocus];
  el.classList.add('kbd-focus');
  el.scrollIntoView({ block: 'nearest' });
  if (el.tagName === 'INPUT') { hideTip(); if (document.activeElement !== el) el.focus(); }
  else {
    if (document.activeElement && document.activeElement.tagName === 'INPUT') document.activeElement.blur();
    if (el.dataset.tip) showTip(el); else hideTip();
  }
}
// Markierung im Detailbereich verschieben (−1: zurück zu den Karten) – ohne neu zu zeichnen
function wizMove(dir) {
  const n = wizItems().length;
  if (!n) return;
  G.wizFocus = G.wizFocus < 0 ? (dir > 0 ? 0 : -1) : G.wizFocus + dir;
  if (G.wizFocus >= n) G.wizFocus = n - 1;
  if (G.wizFocus < 0) { G.wizFocus = -1; hideTip(); if (document.activeElement && document.activeElement.tagName === 'INPUT') document.activeElement.blur(); }
  wizMark();
  renderWizHelp();
}
// Nur die Hilfezeile und den Knopf neu (Fokus im Eingabefeld bleibt erhalten)
function renderWizHelp() {
  const h = $('wiz-nav').querySelector('.wiz-help'), s = G.wizStep, c = CLASSES[G.classIdx];
  if (!h) return;
  h.innerHTML = keyHelpText(G.wizFocus >= 0 ? [KH.grid(), ['Enter', T('ausführen')], KH.back()]
    : s < 3 ? [KH.btn(), ['↓', T('lesen')], s === 2 && G.difficulty === 'mplus' ? ['+ −', T('stufen')] : null]
    : [['↓', T('ausfüllen')], ['1–3', T('direkt')], petPickable(c) ? ['← →', T('wechseln')] : null, HEIRLOOMS.some(x => Meta.data.heirlooms[x.slot]) ? ['E', T('umschalten')] : null]);
}

// 1 · Klasse: Symbol + Name; Rolle, Bestwerte und Meisterschaft im Tooltip, Fähigkeiten und Spezialisierungen als Symbole
function wizClass(c) {
  $('wiz-grid').innerHTML = classOrder().map((k, i) => {
    const locked = !Meta.classUnlocked(k.id);
    let tip = `<div class="tt-title" style="color:${k.color}">${esc(k.name)}</div><div class="tt-line muted">${esc(k.role)}</div>`;
    if (locked) {
      const [have, need] = Meta.classProgress(k.id);
      tip += `<div class="tt-why">${T('Freischalten:')} ${esc(T(CLASS_UNLOCKS[k.id].text))}</div><div class="tt-line muted">${T`Fortschritt: ${Math.min(have, need)}/${need}`}</div>`;
    }   // Bestwerte und Meisterschaft stehen bei der gewählten Klasse (Chips) – nicht noch einmal im Tooltip
    return wizCard(k.id, i, k === c, locked, iconSvg(CLASS_ICON[k.id], locked ? '#6a5d48' : k.color), k.name, k.color, tip);
  }).join('');
  const abil = c.abilities.map((id, i) => {
    const a = ABILITIES[id];
    const meta = [a.level > 1 ? T`Benötigt Stufe ${a.level}` : null, a.cost ? `${a.cost} ${a.res === 'energy' ? T('Energie') : c.res.name}` : T('Keine Kosten'), a.cd ? T`${a.cd} Rd. Abklingzeit` : null,
      a.target === 'enemy' ? (a.range > 1 ? T`${a.minRange ? `${a.minRange}–${a.range}` : a.range} Felder Reichweite` : T('Nahkampfreichweite')) : null].filter(Boolean).join(' · ');
    return `<span class="wd-ab ${a.level > 1 ? 'later' : ''}" data-cx="ability:${id}" data-tip="${esc(`<div class="tt-title">${esc(a.name)}</div><div class="tt-line muted">${meta}</div><div class="tt-desc">${esc(a.desc)}</div>`)}">` +
      `<span class="k">${esc(keyOf('ab' + (i + 1)))}</span>${iconSvg(id)}</span>`;
  }).join('');
  const specs = specsFor(c).map(id => {
    const S = SPECS[id], A = ABILITIES[S.ability];
    return `<span class="wd-chip" data-cx="spec:${id}" data-tip="${esc(`<div class="tt-title" style="color:${c.color}">${esc(S.name)}</div><div class="tt-desc">${esc(S.desc)}</div>` +
      `<div class="tt-cmp">${esc(A.name)} [${esc(keyOf('ab5'))}]</div><div class="tt-desc">${esc(A.desc)}</div>`)}">${iconSvg(S.ability)} ${esc(S.name)}</span>`;
  }).join('');
  const chips = masteryRewards(c.id).map(x => `<span class="cd-mchip ${x.ok ? 'on' : ''}" style="--dc:${x.D.color}" data-tip="${esc(`<div class="tt-title" style="color:${x.D.color}">${esc(x.D.name)}: ${esc(x.name)}</div><div class="tt-desc">${esc(x.desc)}</div>` +
    `<div class="tt-line muted">${esc(x.extra)} · ${x.ok ? T('erreicht') : T`Gewinnt ein Abenteuer als ${c.name} auf ${x.D.name}.`}</div>`)}">${x.ok ? '✓' : '○'} ${esc(x.D.name)}</span>`).join('');
  let lockLine = '';
  if (!Meta.classUnlocked(c.id)) { const [have, need] = Meta.classProgress(c.id);
    lockLine = `<p class="wd-lock down">${LOCK_SVG} <b>${T('Gesperrt:')}</b> ${esc(T(CLASS_UNLOCKS[c.id].text))} <small>(${Math.min(have, need)}/${need})</small></p>`; }
  $('wiz-detail').innerHTML = `<div class="wd-head"><span class="wd-ic">${iconSvg(CLASS_ICON[c.id], c.color)}</span>` +
    `<div class="wd-title"><h3 style="color:${c.color}">${esc(c.name)}</h3><small class="muted">${esc(c.role)}</small></div>` +
    `<div class="cd-mastery"><span class="muted small">${T('Meisterschaft')}</span>${chips}</div></div>` + lockLine +
    `<p class="wd-desc">${esc(c.desc)}</p><p class="wd-line"><b>${T('Besonderheit:')}</b> ${esc(c.special)}</p>` +
    `<div class="wd-row"><span class="wd-label">${T('Fähigkeiten')}</span><div class="wd-abils">${abil}</div></div>` +
    `<div class="wd-row"><span class="wd-label">${T`Spezialisierungen (ab Stufe ${SPEC_LEVEL})`}</span><div class="wd-chips">${specs}</div></div>`;
}

// 2 · Volk: Symbol + Name (gesperrt mit Ruhmpreis – Klick öffnet das Vermächtnis); darunter der Bonus und die Startwerte mit Volk
function wizRace(c, race) {
  $('wiz-grid').innerHTML = RACES.map((r, i) => {
    const owned = Meta.data.races[r.id], col = iconColor(RACE_ICON[r.id]);
    const tip = `<div class="tt-title">${esc(r.name)}</div><div class="tt-desc">${esc(r.desc)}</div>` +
      (owned ? '' : `<div class="tt-cmp">${T`Freischalten: ${r.cost} Ruhm im Vermächtnis`}</div><div class="tt-click">${T('Klick: Vermächtnis öffnen')}</div>`);
    return wizCard(r.id, i, r.id === G.race, !owned, raceIcon(r.id), r.name, col, tip, owned ? '' : `<small class="wc-sub">${T`${r.cost} Ruhm`}</small>`);
  }).join('');
  $('wiz-detail').innerHTML = `<div class="wd-head"><span class="wd-ic">${raceIcon(race.id)}</span>` +
    `<div class="wd-title"><h3>${esc(race.name)}</h3><small class="muted">${T`Startwerte als ${c.name}`}</small></div></div>` +
    `<p class="wd-desc">${esc(race.desc)}</p>` + startStatsHtml(c, G.race);
}

// Startwerte einer Klasse mit Volk (Schritte „Volk“ und „Bereit“): Gesundheit, Schaden, Rüstung, Krit, Ressource, Attribute –
// dazu Ausweichen, Tempo und Vielseitigkeit, falls vorhanden. raceBonus: Beitrag des Volks grün dahinter
function startStatsHtml(c, raceId, raceBonus = true) {
  const d = attrDerived(c, c.attrs), probe = raceProbe(c, raceId), dr = attrDerived(c, probe.attrs);
  const hpLvl = Math.round(c.hpPerLvl + c.grow.sta * ATTR_RULES.hp);
  const plus = (v, unit = '') => (raceBonus && v > 0 ? ` <b class="up">+${v}${unit}</b>` : '');
  const base = { hp: c.hp + d.hp, atk: d.atk, armor: c.armor + d.armor, crit: Math.round((c.crit + d.crit) * 100), res: c.res.max + d.res };
  const wr = { hp: c.hp + dr.hp, atk: dr.atk, armor: probe.armor + dr.armor, crit: Math.round((probe.crit + dr.crit) * 100), res: probe.resMax + dr.res };
  const attrs = ATTR_ORDER.map(k => { const v = probe.attrs[k], extra = v - c.attrs[k];
    return `<span style="color:${ATTRS[k].color}" data-tip="${esc(`<div class="tt-title" style="color:${ATTRS[k].color}">${esc(ATTRS[k].name)} ${v}</div>` +
      `<div class="tt-line up">${attrEffectText(c, k, v)}</div><div class="tt-desc">${esc(ATTRS[k].desc)}</div>`)}">${esc(ATTRS[k].short)} <b>${v}</b>${raceBonus && extra ? `<i class="up">+${extra}</i>` : ''}</span>`; }).join('');
  const row = (k, v) => `<tr><td>${k}</td><td>${v}</td></tr>`;
  const pct = v => `${Math.round(v * 100)}%`;
  return `<div class="wd-cols"><table class="cd-stats">` +
    row(T('Gesundheit'), `${wr.hp}${plus(wr.hp - base.hp)} <small>${T`(+${hpLvl}/Stufe)`}</small>`) +
    row(T('Waffenschaden'), `${c.atk[0] + wr.atk}–${c.atk[1] + wr.atk}${plus(wr.atk - base.atk)}`) +
    row(T('Rüstung'), `${wr.armor}${plus(wr.armor - base.armor)}`) +
    (probe.dodge ? row(T('Ausweichen'), pct(probe.dodge)) : '') + '</table><table class="cd-stats">' +
    row(T('Kritische Trefferchance'), `${wr.crit}%${plus(wr.crit - base.crit, '%')}`) +
    row(T('Ressource'), `<span style="color:${c.res.color}">${c.res.name}</span> <small>${T`max. ${wr.res}`}${plus(wr.res - base.res)}</small>`) +
    (probe.haste ? row(T('Tempo'), pct(probe.haste)) : '') + (probe.vers ? row(T('Vielseitigkeit'), pct(probe.vers)) : '') +
    row(T('Attribute'), `<span class="attr-mini">${attrs}</span>`) + '</table></div>';
}

// 3 · Schwierigkeit: vier Grade (gesperrte mit Bedingung); Mythisch+ mit Stufenwahl
function wizDiff(c) {
  const open = diffOpen(), max = Meta.mplusMax();
  $('wiz-grid').innerHTML = DIFF_ORDER.map((id, i) => {
    const X = DIFFICULTIES[id], ok = open.includes(id), best = ok ? classBestText(c.id, id) : '';
    const tip = `<div class="tt-title" style="color:${X.color}">${esc(X.name)}</div><div class="tt-desc">${esc(X.desc)}</div>` +
      (ok ? '' : `<div class="tt-cmp">${T`Freischalten: ein Sieg auf ${DIFFICULTIES[X.need].name}`}</div>`);
    return wizCard(id, i, id === G.difficulty, !ok, `<b class="wc-glyph" style="color:${ok ? X.color : 'var(--faint)'}">${esc(X.short)}</b>`, X.name, X.color, tip,
      best ? `<small class="wc-sub" style="color:${X.color}">${best}</small>` : '');
  }).join('');
  const D = diffInfo(G.difficulty, G.mplus), k = G.mplus, best = classBestText(c.id, G.difficulty);
  let extra;
  if (G.difficulty === 'mplus') {
    const nx = MPLUS_AFFIX_AT.find(x => x > k), n = D.affixCount;
    extra = `<div class="wd-row"><span class="wd-label">${T('Stufe')}</span><div class="hero-chips mplus-step">` +
      `<button class="race ${k <= 1 ? 'off' : ''}" data-wiz="mstep:-1">‹</button><b class="mplus-lvl" style="color:${D.color}">+${k}</b>` +
      `<button class="race ${k >= max ? 'off' : ''}" data-wiz="mstep:1">›</button><small class="muted">${T`höchste freigeschaltet: +${max}`}</small></div></div>` +
      `<table class="cd-stats">` +
      `<tr><td>${T('Gegner')}</td><td>${T`+${pctUp(D.hp)}% Gesundheit, +${pctUp(D.atk)}% Schaden`}</td></tr>` +
      `<tr><td>${T('Ruhm')}</td><td>${((D.famePer || 1) === 1 ? T`+${D.fame} je Ebene` : T`+${D.fame} je ${D.famePer} Ebenen`)} · ${k < max ? `<span class="muted">${T('Stufe schon gewonnen – kein Siegesruhm')}</span>` : T`+${D.win} für den ersten Sieg`}</td></tr>` +
      `<tr><td>${T('Affixe')}</td><td>${n ? `${n} <span style="color:${D.color}">${'✦'.repeat(n)}</span>` : T('keine')}${nx ? ` <span class="muted">${T`(nächstes ab +${nx})`}</span>` : ''}</td></tr></table>`;
  } else {
    extra = `<p class="wd-line">${T`Sieg: +${D.win} Ruhm`}</p>`;
  }
  $('wiz-detail').innerHTML = `<div class="wd-head"><span class="wd-ic wd-glyph" style="color:${D.color}">${esc(DIFFICULTIES[G.difficulty].short)}</span>` +
    `<div class="wd-title"><h3 style="color:${D.color}">${esc(D.name)}</h3><small class="muted">${best ? `${esc(c.name)} – ${best}` : T`${c.name} – noch kein Abenteuer auf diesem Grad`}</small></div></div>` +
    `<p class="wd-desc">${esc(DIFFICULTIES[G.difficulty].desc)}</p>` + extra;
}

// 4 · Bereit: Zusammenfassung (Klick springt zurück), Name, Begleittier, Startausrüstung, Erbstücke, Seed
function wizReady(c, race) {
  const D = diffInfo(G.difficulty, G.mplus);
  const sum = (i, icon, label, name, color) => `<div class="wiz-card wiz-sum" data-wiz="step:${i}" style="--cc:${color}" data-tip="${esc(`<div class="tt-click">${T('Klick: ändern')}</div>`)}">` +
    `<div class="wc-ic">${icon}</div><div class="wc-name">${esc(name)}</div><small class="wc-sub">${label}</small></div>`;
  $('wiz-grid').innerHTML = sum(0, iconSvg(CLASS_ICON[c.id], c.color), T('Klasse'), c.name, c.color) +
    sum(1, raceIcon(race.id), T('Volk'), race.name, iconColor(RACE_ICON[race.id])) +
    sum(2, `<b class="wc-glyph" style="color:${D.color}">${esc(DIFFICULTIES[G.difficulty].short)}</b>`, T('Schwierigkeit'), D.name, D.color);
  // Startausrüstung als Symbole: einfache Waffe (eine davon, zufällig) und Vorräte – die Erbstücke stehen in der Auswahl oben
  const tile = (icon, color, tip, n = '') => `<span class="start-item" style="--rc:${color}" data-tip="${esc(tip)}">${icon}${n ? `<b class="start-n">${n}</b>` : ''}</span>`;
  const grey = RARITIES[0].color;
  // Erbstücke: alle freigeschalteten (heirOwned), davon die aktiven (heirs) – mit [E] alle zusammen aus
  const heirOwned = heirloomOwned(c), heirOn = G.heirlooms !== false, heirSel = heirloomSelection(c);
  const heirs = heirOn ? heirOwned.filter(x => heirSel.includes(x.id)) : [];
  const offOnly = heirs.some(x => x.buy === 'offhand') && !heirs.some(x => x.buy === 'weapon');   // graue Startwaffe dann einhändig
  const weapons = heirs.some(x => x.buy === 'weapon') ? '' : GEAR[c.id].weapon.filter(w => !offOnly || (w[2] || 1) === 1).map(([noun, , hands]) => tile(iconSvg(gearIconId(noun), grey), grey,
    `<div class="tt-title" style="color:${grey}">${esc(nounName(noun))}</div><div class="tt-line">${hands === 2 ? T('Zweihändig') : T('Einhändig')}</div>` +
    `<div class="tt-desc">${T('Einfache Startwaffe – Ihr erhaltet eine dieser Waffen, zufällig.')}</div>`)).join('');
  // Auswahl: jedes freigeschaltete Erbstück als Symbol zum An- und Abwählen (Unvereinbares wird dabei abgewählt)
  const heirLabel = x => ({ w1: T('Waffe (Einhand)'), w2: T('Waffe (Zweihand)'), off: T('Schildhand'), off2: T('Zweite Waffe (Schildhand)') })[x.id] || SLOTS[x.at].name;
  const heirPick = x => { const it = heirloomOf(c, x, 1 + (Meta.data.upgrades.startilvl || 0)), on = heirOn && heirSel.includes(x.id);
    return `<button class="start-item heir-pick ${on ? 'on' : 'off'}" data-wiz="heir:${x.id}" style="--rc:${RARITIES[HEIRLOOM].color}" data-tip="${esc(
      `<div class="tt-line ${on ? 'up' : 'muted'}">${esc(heirLabel(x))} – ${on ? T('wird angelegt') : T('bleibt zu Hause')}</div>` + itemTooltip(it, false, c.res.name) +
      `<div class="tt-click">${on ? T('Klick: abwählen') : T('Klick: anlegen')}</div>`)}">${itemIcon(it)}</button>`; };
  const potion = (id, n) => tile(iconSvg(id), ICONS[id].c, `<div class="tt-title" style="color:${ICONS[id].c}">${esc(T(ITEMS[id].name))}</div><div class="tt-desc">${T`${n} Stück zum Start.`}</div>`, n);
  const supplies = potion('heal', 2) + (c.res.kind === 'mana' ? potion('mana', 1) : '') +
    Object.entries(CONSUMABLES).filter(([id, x]) => x.cls === c.id || id === 'recall').map(([id, x]) => tile(iconSvg(id), x.color || iconColor(id),
      `<div class="tt-title" style="color:${x.color || iconColor(id)}">${esc(x.name)}</div><div class="tt-desc">${esc(x.desc)}</div><div class="tt-line up">${T('Wiederverwendbar')}</div>`)).join('');
  const rows = [];
  const row = (label, html) => rows.push(`<div class="wd-row"><span class="wd-label">${label}</span><div>${html}</div></div>`);
  row(T('Name'), `<input id="wiz-name" maxlength="14" autocomplete="off" spellcheck="false" value="${esc(G.heroName || '')}"> ` +
    `<button class="btn mini" data-wiz="dice" data-tip="${esc(T('Zufälligen Namen würfeln'))}">${iconSvg('gamble')}</button>`);
  if (petPickable(c)) {
    if (!PET_TYPES[G.pet] || !PET_TYPES[G.pet].hunter) G.pet = 'wolf';
    const P = PET_TYPES[G.pet];
    row(T('Begleittier'), `<div class="hero-chips">` + HUNTER_PETS.map(id => `<button class="race ${id === G.pet ? 'sel' : ''}" data-wiz="pet:${id}" style="color:${PET_TYPES[id].color}">${esc(T(PET_TYPES[id].name))}</button>`).join('') +
      `</div><small class="muted">${esc(P.desc)}${P.ability ? ` <b>${esc(P.ability.name)}:</b> ${esc(P.ability.desc)}` : ''}</small>`);
  }
  // ---- Auswahl (oben): Erbstücke direkt unter Name und Begleittier
  if (heirOwned.length) row(`<span style="color:${RARITIES[HEIRLOOM].color}">${T('Erbstücke')}</span>`,
    `<button class="btn mini" data-wiz="heir" data-tip="${esc(T('Erbstücke mitnehmen oder ohne sie starten [E]'))}">${heirOn ? T('An') : T('Aus')}</button> ` +
    `<span class="heir-picks">${heirOwned.map(heirPick).join('')}</span>`);
  // Dev-Modus: Start-Ebene und -Stufe der Testkammer (nur deutsch – Entwicklerwerkzeug)
  if (DEV_STATE.on) {
    // An der Grenze nur optisch gesperrt (kein disabled) – sonst verschiebt sich die Tastatur-Markierung beim Umschalten
    const stepper = (key, val, min, max) => `<button class="race ${val <= min ? 'off' : ''}" data-wiz="${key}:-1">‹</button>` +
      `<b class="mplus-lvl">${val}</b><button class="race ${val >= max ? 'off' : ''}" data-wiz="${key}:1">›</button>`;
    row('🛠 Ebene', stepper('ddepth', DEV_STATE.depth, 1, 30) + ` <small class="muted">Testkammer · Bosse auf 3, 6, 9 … (Endboss 18)</small>`);
    row('🛠 Stufe', stepper('dlevel', DEV_STATE.level, 1, 45) + ` <small class="muted">Startstufe des Helden · Heldentalente ab ${HERO_START}</small>`);
  }
  // Mythisch+: immer zufällig (sonst ließen sich leichte Affixe über den Seed auswählen)
  if (G.difficulty === 'mplus') row(T('Seed'), `<small class="muted">${T('Auf Mythisch+ immer zufällig')}</small>`);
  else row(T('Seed'), `<input id="wiz-seed" maxlength="12" autocomplete="off" spellcheck="false" placeholder="${esc(T('zufällig'))}" value="${esc(G.seed || '')}" ` +
    `data-tip="${esc(T('Gleicher Seed = gleiche Ebenen.'))}"> ` +
    `<button class="btn mini" data-wiz="seedclear" data-tip="${esc(T('Seed leeren'))}">✕</button>`);
  // ---- Zusammenfassung (unten): Startwerte, Startausrüstung, Vermächtnis
  rows.push(`<div class="wd-sep"><span>${T('Zusammenfassung')}</span></div>`);
  // Startwerte mit Volk – dieselbe Übersicht wie im Schritt „Volk“
  row(T('Startwerte'), startStatsHtml(c, race.id, false));
  // Erbstücke stehen schon oben in der Auswahl – hier nur Waffe und Vorräte
  row(T('Start'), `<div class="start-bar">` + (weapons ? `<div class="start-grp"><small>${T('Waffe (eine davon)')}</small><div>${weapons}</div></div>` : '') +
    `<div class="start-grp"><small>${T('Vorräte')}</small><div>${supplies}</div></div></div>`);
  // Vermächtnis: eine kurze Zeile, die einzelnen Verbesserungen im Tooltip
  const ups = UPGRADES.filter(u => Meta.data.upgrades[u.id]).map(u => u.now(Meta.data.upgrades[u.id]));
  if (ups.length) row(T('Vermächtnis'), `<small data-tip="${esc(`<div class="tt-title">${T('Vermächtnis')}</div>` + ups.map(u => `<div class="tt-line">${esc(u)}</div>`).join(''))}">` +
    `${ups.length === 1 ? T('1 Verbesserung aktiv') : T`${ups.length} Verbesserungen aktiv`}</small>`);
  const d = dailyInfo();
  if (!DEV_STATE.on && d.cls === c && !History.list.some(e => e.daily === d.day))
    rows.push(`<p class="wd-line gold">☀ ${T`Heute die Klasse der Tages-Herausforderung (${d.mod.name})`} <button class="btn mini" data-wiz="daily">${T('Starten')}</button></p>`);
  $('wiz-detail').innerHTML = `<div class="wd-form">${rows.join('')}</div>`;
}

// Auswahl im aktuellen Schritt setzen (Klick, Ziffer, ← →); gesperrtes Volk öffnet das Vermächtnis
function wizPick(id) {
  const s = G.wizStep;
  if (s === 0) { const i = CLASSES.findIndex(c => c.id === id); if (i >= 0) G.classIdx = G.lastClass = i; }
  else if (s === 1) {
    if (!Meta.data.races[id]) { hideTip(); G.pendingRace = id; return openLegacy('races', RACES.findIndex(r => r.id === id)); }
    G.race = id;
  } else if (s === 2) { if (!Meta.diffUnlocked(id)) return; G.difficulty = id; }
  renderClassSelect();
}
const wizChoices = () => [classOrder().map(c => c.id), RACES.map(r => r.id), DIFF_ORDER][G.wizStep] || [];
// ← →: weiterschalten – Völker und Grade nur durch die freigeschalteten, Klassen auch durch gesperrte (zum Ansehen)
function wizStepPick(dir) {
  const s = G.wizStep, cyc = (xs, cur) => xs[(xs.indexOf(cur) + dir + xs.length) % xs.length];
  if (s === 0) wizPick(cyc(wizChoices(), CLASSES[G.classIdx].id));
  else if (s === 1) wizPick(cyc(RACES.filter(r => Meta.data.races[r.id]).map(r => r.id), G.race));
  else if (s === 2) wizPick(cyc(diffOpen(), G.difficulty));
  else if (petPickable(CLASSES[G.classIdx])) { G.pet = cyc(HUNTER_PETS, G.pet); renderClassSelect(); }
}
function wizNext() {
  if (wizBlock(G.wizStep)) return UI.error(wizBlock(G.wizStep));
  if (G.wizStep >= 3) return startRun();
  G.wizStep = wizTarget();   // nach einer Änderung von „Bereit“ aus direkt zurück dorthin
  G.wizReturn = false;
  G.wizFocus = -1;
  hideTip();
  renderClassSelect();
}
// Esc: einen Schritt zurück – die späteren Schritte gelten wieder als offen (Weiter geht Schritt für Schritt).
// Ausnahme: von „Bereit“ aus nur einen Schritt geändert – dann führt Esc direkt zurück zu „Bereit“.
function wizBack() {
  hideTip();
  G.wizFocus = -1;
  if (G.wizReturn && !wizBlock(G.wizStep)) { G.wizReturn = false; G.wizStep = 3; return renderClassSelect(); }
  if (!G.wizStep) return showScreen('menu');
  G.wizReturn = false;
  G.wizStep--;
  G.wizMax = G.wizStep;
  renderClassSelect();
}
// Klick auf einen Schritt (Schrittleiste oder Zusammenfassung): nur bereits erreichte Schritte. Von „Bereit“ aus wird nur dieser
// eine Schritt geändert (G.wizReturn), sonst gilt ein Sprung zurück wie Esc (spätere Schritte wieder offen).
function wizGoto(i) {
  if (i > (G.wizMax || 0) || i === G.wizStep) return;
  if (G.wizStep === 3 && i < 3) G.wizReturn = true;
  else if (i < G.wizStep) { G.wizReturn = false; G.wizMax = i; }
  G.wizStep = i; G.wizFocus = -1;
  hideTip();
  renderClassSelect();
}

// Tages-Herausforderung: Klasse, Seed und Modifikator für alle gleich (Mensch, Normal)
function startDaily() {
  const d = dailyInfo();
  const name = (G.heroName || '').trim() || randomName();
  newRun(d.cls.id, name, d.seed, 'human', { difficulty: 'normal', daily: d.day, dailyMod: d.modId });
  showScreen('game');
  UI.refresh();
}

function startRun() {
  if (wizBlock(3)) return UI.error(wizBlock(3));   // gesperrte Klasse: nur ansehen
  const name = (G.heroName || '').trim() || T('Namenlos');
  G.lastClass = G.classIdx;
  G.wizDone = true;   // „Neuer Held“ direkt nach diesem Abenteuer beginnt bei „Bereit“
  const opts = { difficulty: G.difficulty || 'normal', mplus: G.mplus, pet: G.pet, heirlooms: G.heirlooms !== false };
  if (DEV_STATE.on) {
    // Dev-Modus: Testkammer statt Ebene 1 – Auswahl für den Schnellstart merken (nur im Arbeitsspeicher)
    DEV_STATE.pick = { classIdx: G.classIdx, race: G.race, difficulty: G.difficulty, mplus: G.mplus, pet: G.pet, heirlooms: G.heirlooms, heroName: G.heroName, seed: G.seed || '' };
    Dev.start(CLASSES[G.classIdx].id, name, G.race, opts, G.seed || '');
  } else newRun(CLASSES[G.classIdx].id, name, G.difficulty === 'mplus' ? '' : G.seed || '', G.race, opts);   // M+: immer zufällig
  G.seed = '';
  if (!RUN.mode.daily && Meta.mastery(RUN.player.cls.id, 'heroic') && RUN.player.talentPoints)
    log(T('Frühe Lehre: Ihr beginnt mit einem Talentpunkt.'), 'info');
  showScreen('game');
  UI.refresh();
}
