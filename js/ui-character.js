'use strict';
// Charakterfenster (Ausrüstung, Zauberbuch, Talente, Segen & Effekte), Talentwahl, Pakte, Taschen-Tausch.
// (Teil der Oberfläche – früher main.js; Reihenfolge in index.html beachten: Code beim Laden nutzt nur Früheres)

// ---------------------------------------------------------------- Charakterfenster
// Ein Fenster mit Reitern: Ausrüstung & Werte (mit Taschen), Fähigkeiten, Talente, Segen & Effekte.
// Jeder Reiter liefert html(), key(e), actions (Klicks) und einen Hilfetext; redraw zeichnet das Fenster neu.

const CHAR_TABS = [['gear', 'Ausrüstung & Werte'], ['skills', 'Zauberbuch'], ['talents', 'Talente'], ['effects', 'Segen & Effekte']];

function openCharacter(tab = 'gear', keepSel = null) {
  // keepSel gilt nur für den Reiter, mit dem das Fenster wieder geöffnet wird (einmalig)
  const take = () => { const k = keepSel; keepSel = null; return k; };
  const p = RUN.player, views = { gear: (q, d) => gearTab(q, d, take()), skills: (q, d) => skillsTab(q, d, take()), talents: talentsTab, effects: (q, d) => effectsTab(q, d, take()) };
  let view = null;
  const draw = () => {
    if (!G.overlay) return;   // z. B. nach dem Tod beim Anlegen
    const race = RACES.find(x => x.id === p.race);
    const tabs = tabStrip(CHAR_TABS, tab, id => (id === 'talents' && talentPending(p) ? ' <b class="gold">★</b>' : id === 'gear' && p.bag.some(isUpgrade) ? ' <b class="up">▲</b>' : ''));
    // Feste Fenstergröße für alle Reiter (charwin); der Inhalt scrollt notfalls in sich.
    // Unten eine feste Knopfleiste: Knöpfe des Reiters (view.buttons) und Schließen – bei jedem Reiter an derselben Stelle
    OV.html = `<h2>${esc(p.name)}${heroTitleHtml()} <small style="color:${p.cls.color}">${T`Stufe ${p.level}`} · ${race ? race.name + ' · ' : ''}${p.cls.name}${p.spec && SPECS[p.spec] ? ' · ' + SPECS[p.spec].name : ''}</small></h2>` +
      `<div class="cx-tabs">${tabs}</div><div class="char-body">${view.html()}</div>` +
      `<div class="ov-btns char-foot">${view.buttons ? view.buttons() : ''}${closeBtn()}</div>` +
      keyHelp([...(view.help || []), KH.tab(), KH.close()], view.detailHelp || null);
    $('overlay-box').classList.add('wide', 'charwin');
    if (view.after) view.after();
  };
  // onShow: z. B. Tooltip des gewählten Gegenstands zeigen – auch ohne Maus sieht man so die Details
  const setTab = id => {
    tab = id; hideTip(); view = views[id](p, draw); draw();
    const body = $('overlay-box').querySelector('.char-body'); if (body) body.scrollTop = 0;
    if (view.onShow) view.onShow();
    if (view.after) view.after();   // z. B. das Detailfeld wieder in den sichtbaren Bereich holen
    Tutorial.win('char:' + id);
  };
  const step = dir => { setTab(cycleTab(CHAR_TABS, tab, dir)); };
  openOverlay('', e => {
    const c = e.code;
    if (view.dn && view.dn.on && view.dn.key(e)) return;   // Beschreibung hat den Fokus: ↑ ↓ scrollen, ← oder Esc zurück
    if (c === 'Escape') return closeOverlay();
    if (c === 'Tab') { e.preventDefault(); if (view.dn) view.dn.off(); return step(e.shiftKey ? -1 : 1); }
    if (toggleKey('talents', c) && talentPending(p)) return openChild(openTalentPick);
    const jump = toggleKey('char', c) ? 'gear' : toggleKey('talents', c) ? 'talents' : null;
    if (jump) return jump === tab ? closeOverlay() : setTab(jump);
    view.key(e);
  }, {
    close: closeOverlay,
    dbl: a => { if (view.actions.dbl) view.actions.dbl(a); },
    hover: a => { if (view.actions.hover) view.actions.hover(a); },
    blank: () => { if (view.actions.blank) view.actions.blank(); },
    '*': (a, e) => {
      if (a.startsWith('t:')) return setTab(a.slice(2));
      if (view.actions[a]) return view.actions[a](e);
      if (view.actions['*']) view.actions['*'](a, e);
    },
  });
  // Ziel für Esc aus Unterfenstern (z. B. Kompendium per [K]) – mit derselben Auswahl in den Taschen
  G.overlay.reopen = () => openCharacter(tab, view && view.state ? view.state() : null);
  G.overlay.padY = 'close';   // Gamepad: Ⓨ öffnet das Fenster und schließt es wieder
  setTab(tab);
}
const openInventory = () => openCharacter('gear');
// T: mit offenen Punkten (oder offener Spezialisierungswahl) die Talentwahl, sonst die erlernten Talente im Charakterfenster
const talentPending = p => !!(p.talentPoints || canChooseSpec(p) || canChooseKey(p) || canChooseHero(p));
const openTalents = () => (talentPending(RUN.player) ? openTalentPick() : openCharacter('talents'));
UI.offerTalent = () => { if (!G.overlay) openTalents(); };

// ---------------------------------------------------------------- Reiter: Fähigkeiten
// Links alle Fähigkeiten (mit Taste, gesperrte gedimmt), rechts die Einzelheiten wie im Tooltip der Aktionsleiste:
// berechnete Werte, mit gedrückter Shift-Taste Formel und Rechenweg. Tastatur: ↑ ↓ oder 1–5.
function skillsTab(p, redraw, keep = null) {
  let sel = keep || 0;
  const dn = detailNav('.sk-detail');
  const list = () => actionSlots().filter(s => s.kind === 'ability');
  const html = () => {
    const xs = list();
    sel = clamp(sel, 0, Math.max(0, xs.length - 1));
    const rows = xs.map((s, i) => {
      const ab = ABILITIES[s.id], locked = ab.level && p.level < ab.level, cd = p.cds[s.id] || 0, cdMax = abilityStat(s.id, 'cd');
      // Kosten und Abklingzeit auf einen Blick (läuft sie gerade, die verbleibenden Runden)
      const info = [ab.cost ? `${abilityBaseCost(p, ab)} ${esc(abPoolName(p, ab))}` : '', cd ? (cd === 1 ? T('noch 1 Runde') : T`noch ${cd} Runden`) : cdMax ? T`${cdMax} Rd. Abklingzeit` : ''].filter(Boolean).join(' · ');
      return `<div class="shop-row sk-row ${i === sel ? 'sel' : ''} ${locked ? 'locked' : ''}" data-act="sk${i}">` +
        `<span class="row-ic">${iconSvg(s.id)}</span><span class="sk-name">${esc(ab.name)}</span>` +
        `<small class="muted">${locked ? T`Benötigt Stufe ${ab.level}` : info}</small>` +
        `<kbd>${esc(s.key)}</kbd></div>`;
    }).join('');
    const next = !p.spec ? `<p class="small muted">${T`Ab Stufe ${SPEC_LEVEL} bringt die Spezialisierung eine fünfte Fähigkeit.`}</p>` : '';
    return `<div class="inv sk-inv"><div class="inv-col"><div class="inv-h">${T('Fähigkeiten')}</div><div class="shop-list">${rows}</div>${next}</div>` +
      `<div class="inv-col"><div class="inv-detail sk-detail">${xs[sel] ? slotTooltip(xs[sel]) : ''}</div></div></div>`;
  };
  return {
    html, state: () => sel, dn, after: () => dn.mark(),
    help: [KH.sel(), KH.detail(), ['⇧', T('berechnen')]], detailHelp: KH_DETAIL(),
    key: e => {
      if (dn.key(e)) return;
      // Direktwahl mit der belegten Fähigkeitstaste (wie in der Zeile angezeigt) oder Ziffer/Ziffernblock 1–5
      const c = e.code, n = list().length, d = digitOf(c, 5), ab = /^ab([1-5])$/.exec(actionForKey(c) || '');
      if (isUp(c)) { e.preventDefault(); sel = Math.max(0, sel - 1); return redraw(); }
      if (isDown(c)) { e.preventDefault(); sel = Math.min(n - 1, sel + 1); return redraw(); }
      if (c === 'Home' || c === 'End') { e.preventDefault(); sel = c === 'Home' ? 0 : n - 1; return redraw(); }
      const k = ab ? Number(ab[1]) : d ? d : 0;
      if (k && k <= n) { sel = k - 1; return redraw(); }
    },
    actions: { '*': a => { if (a.startsWith('sk')) { sel = Number(a.slice(2)); dn.off(); redraw(); } } },
  };
}

// ---------------------------------------------------------------- Reiter: Talente

// Gesamtwirkung bei n Rängen: jede Wirkungszahl der Beschreibung mal n (Talente wirken je Rang gleich stark).
// Unverändert bleiben Schwellen („unter 35%“, „höchstens 20%“) und Wirkdauern („2 Runden lang“, „for 2 turns“);
// Teiler („Stufe/4“) werden geteilt statt multipliziert.
const TOTAL_KEEP_BEFORE = /(?:unter|über|höchstens|below|above|over|up to) $/i, TOTAL_KEEP_AFTER = /^ Runden? lang/;
const talentTotal = (t, n) => t.desc.replace(/\d+(?:[.,]\d+)?/g, (m, i, s) => {
  const v = parseFloat(m.replace(',', '.')), dec = (m.split(/[.,]/)[1] || '').length;
  if (s[i - 1] === '/') return Number.isInteger(v / n) ? String(v / n) : m;
  const before = s.slice(Math.max(0, i - 12), i), after = s.slice(i + m.length);
  if (TOTAL_KEEP_BEFORE.test(before) || TOTAL_KEEP_AFTER.test(after) || (/(?:for|für) $/.test(before) && /^ (?:turns?|Runden?)\b/.test(after))) return m;
  return fmtNum(v * n, dec);
}).replace(/(\d+) (Runde|turn)\b/g, (m, x, w) => (x === '1' ? m : `${x} ${w === 'turn' ? 'turns' : 'Runden'}`));

// Symbol einer Talentkarte: Krone (Schlüsseltalent), Symbol der veränderten Fähigkeit, Klassenwappen, sonst Stern
function talentIcon(p, t) {
  const ab = t.ab || (t.mods && t.mods.ability);
  return t.key ? iconSvg('t_key') : ab && ABILITIES[ab] ? iconSvg(ab) : t.cls ? iconSvg(CLASS_ICON[p.cls.id], p.cls.color) : iconSvg('t_general');
}

// Erlernte Talente als Kachelraster: Klassentalente und allgemeine getrennt, Schlüsseltalente zuerst
function learnedTalentsHtml(p) {
  const ids = Object.keys(p.talents).filter(id => TALENTS[id]);
  // Leer: was offen ist (Punkte, Schlüssel-, Helden- oder Spezialisierungswahl) bzw. wann die nächste Wahl kommt
  const open = [p.talentPoints === 1 ? T('1 Talentpunkt') : p.talentPoints > 1 ? T`${p.talentPoints} Talentpunkte` : '',
    canChooseSpec(p) ? T('die Spezialisierung') : '', canChooseKey(p) ? T('eine Schlüsselwahl') : '', canChooseHero(p) ? T('eine Heldenwahl') : ''].filter(Boolean).join(', ');
  if (!ids.length) return `<p class="center muted empty">${T('Noch keine Talente erlernt.')}<br>` +
    (open ? T`Offen: ${open} – ${kb('talents')} öffnet die Wahl.` : T`Jeder Stufenaufstieg bringt eine Wahl – die nächste mit Stufe ${p.level + 1}.`) + '</p>';
  const sort = (a, b) => (TALENTS[b].key ? 1 : 0) - (TALENTS[a].key ? 1 : 0) || TALENTS[a].name.localeCompare(TALENTS[b].name);
  const tile = id => {
    const t = TALENTS[id], n = p.talents[id];
    const rank = t.max >= 99 ? `<span class="tl-rank">×${n}</span>`
      : t.max > 1 ? `<span class="tl-pips">${'●'.repeat(n)}${'○'.repeat(Math.max(0, t.max - n))}</span>` : '';
    return `<div class="tl-tile ${t.key ? 'key' : ''}" data-cx="talent:${id}" style="--cc:${t.cls ? p.cls.color : 'var(--text-soft)'}">` +
      `<span class="tl-ic">${talentIcon(p, t)}</span><div class="tl-text"><div class="tl-name">${esc(t.name)}${rank}</div>` +
      `<div class="tl-desc">${esc(n > 1 ? talentTotal(t, n) : t.desc)}</div></div></div>`;
  };
  const group = (title, color, xs) => (xs.length ? `<div class="tl-head" style="color:${color}">${title} <small class="muted">${xs.length}</small></div>` +
    `<div class="tl-grid">${xs.sort(sort).map(tile).join('')}</div>` : '');
  const heroTile = id => { const t = TALENTS[id], n = p.talents[id];
    return `<div class="tl-tile hero" data-cx="talent:${id}" style="--cc:${HERO_COLOR}"><span class="tl-ic">${talentIcon(p, t)}</span>` +
      `<div class="tl-text"><div class="tl-name">${esc(heroName(id, n))} <small class="muted">${t.hero === 20 ? T('Heldentalent') : T('Heldenweg')}</small></div><div class="tl-desc">${esc(heroDesc(id, n))}</div></div></div>`; };
  const heroes = ids.filter(id => TALENTS[id].hero).sort((a, b) => TALENTS[a].hero - TALENTS[b].hero);
  const heroHtml = heroes.length ? `<div class="tl-head" style="color:${HERO_COLOR}">${T('Heldentalente')} <small class="muted">${heroes.length}</small></div><div class="tl-grid">${heroes.map(heroTile).join('')}</div>` : '';
  return heroHtml + group(esc(p.cls.name), p.cls.color, ids.filter(id => TALENTS[id].cls && !TALENTS[id].hero)) + group(T('Allgemein'), '#e8dcc0', ids.filter(id => !TALENTS[id].cls && !TALENTS[id].hero));
}

// Reiter „Talente“ im Charakterfenster: nur die erlernten Talente; mit offenen Punkten führt ein Knopf zur Wahl
// Oben die Symbolleiste der Schulen: ← → bzw. Klick wählt eine Schule, die Zeile darunter nennt ihre nächste Stufe
function talentsTab(p, draw) {
  let foc = null;
  const list = () => stripSchools(p, null);
  const strip = () => { const l = list(); if (!l.length) return '';
    if (!l.includes(foc)) foc = l[0];
    return `<div class="tl-head">${T('Schulen')}</div><div class="sch-box">${schoolStrip(p, { focus: foc, act: true })}</div>`; };
  // Neu zeichnen, ohne dass die Liste nach oben springt
  const body = () => $('overlay-box').querySelector('.char-body');
  const focusOn = s => { if (s === foc) return; foc = s; const top = body() ? body().scrollTop : 0; draw(); if (body()) body().scrollTop = top; };
  return {
    html: () => strip() + learnedTalentsHtml(p),
    // Enter bzw. Ⓐ öffnet die Wahl (auch ohne eigene Gamepad-Taste für Talente)
    buttons: () => (talentPending(p) ? `<button class="btn primary" data-act="pick">${T('Talent wählen')} <b class="gold">★</b> <kbd>Enter</kbd></button>` : ''),
    get help() { return [list().length > 1 ? ['← →', T('markieren')] : null, ['↑ ↓', T('scrollen')], talentPending(p) ? ['Enter', T('wählen')] : null]; },
    key: e => {
      const c = e.code, body = $('overlay-box').querySelector('.char-body');
      const l = list();
      if ((isLeft(c) || isRight(c)) && l.length > 1) {
        e.preventDefault(); const i = Math.max(0, l.indexOf(foc));
        return focusOn(l[(i + (isLeft(c) ? l.length - 1 : 1)) % l.length]);
      }
      if ((c === 'Enter' || c === 'NumpadEnter') && talentPending(p)) { e.preventDefault(); return openChild(openTalentPick); }
      if (body && (isUp(c) || isDown(c))) { e.preventDefault(); body.scrollTop += isUp(c) ? -SCROLL_STEP : SCROLL_STEP; }
      if (body && (c === 'Home' || c === 'End')) { e.preventDefault(); body.scrollTop = c === 'Home' ? 0 : body.scrollHeight; }
    },
    actions: { pick: () => openChild(openTalentPick),
      // Klick auf ein Schul-Symbol: Fokus und Detailzeile wechseln
      '*': a => { const s = /^sch:(\w+)$/.exec(a); if (s && SCHOOLS[s[1]]) focusOn(s[1]); } },
  };
}

// ---------------------------------------------------------------- Talentwahl (eigener Dialog)
// Stufenaufstieg: drei (bzw. vier) Karten, ab Stufe SPEC_LEVEL (5) zuerst die Spezialisierung.
// Tastatur: ← → oder 1–4 wählen eine Karte, Enter lernt, R würfelt neu, Esc schließt (die erlernten Talente: Knopf bzw. Reiter „Talente“).
function openTalentPick() {
  const p = RUN.player;
  if (!talentPending(p)) return openCharacter('talents');
  // Reihenfolge: Spezialisierung, Schlüsseltalent, Heldentalent bzw. Heldenweg, dann normale Talentpunkte
  const mode = () => (canChooseSpec(p) ? 'spec' : canChooseKey(p) ? 'key' : canChooseHero(p) ? 'hero' : 'talent');
  if (mode() === 'talent' && p.talentPoints && !(p.talentChoices && p.talentChoices.length)) rollTalentChoices();
  let cur = -1;   // erst wählen, dann bestätigen – so skillt man im Kampf nicht aus Versehen
  const choiceCount = () => ({ spec: () => specsFor(p.cls).length, key: () => keyChoices(p).length, hero: () => heroChoices(p).length, talent: () => (p.talentPoints ? p.talentChoices.length : 0) })[mode()]();
  const select = i => { if (i >= 0 && i < choiceCount()) { cur = i; draw(); } };
  const after = () => {
    cur = -1;
    UI.refresh();
    if (!talentPending(p)) return closeOverlay();
    if (mode() === 'talent' && !(p.talentChoices && p.talentChoices.length)) rollTalentChoices();
    draw();
  };
  const pick = i => {
    const id = (p.talentChoices || [])[i];
    if (!p.talentPoints || !id) return;
    learnTalent(id);
    UI.talentToast(TALENTS[id], p.talents[id]);
    after();
  };
  // Heldentalent und Schlüsseltalent: ohne Rückfrage – Karte markieren und mit Enter bestätigen ist schon die bewusste Wahl
  // (die Überschrift sagt, dass die andere Karte verloren ist)
  const hero = i => {
    const id = heroChoices(p)[i], t = TALENTS[id];
    if (!t) return;
    const rank = (p.talents[id] || 0) + 1;
    learnHeroTalent(id); UI.talentToast({ name: heroName(id, rank), desc: heroDesc(id, rank) }, 0, t.hero === 20 ? T('Heldentalent erlernt') : T('Heldenweg gewählt'));
    after();
  };
  const keyPick = i => {
    const id = keyChoices(p)[i], t = TALENTS[id];
    if (!t) return;
    learnKeyTalent(id); UI.talentToast(t, 0, T('Schlüsseltalent erlernt'));
    after();
  };
  const reroll = () => {
    if (!p.talentPoints || mode() !== 'talent') return;
    if (!rerollTalents()) { UI.error(T`Es fehlen ${rerollCost() - p.gold} Gold.`); return; }
    cur = -1; UI.refresh(); draw();
  };
  // Spezialisierung: mit Rückfrage (falls eingeschaltet) – sie gilt für das ganze Abenteuer
  const spec = id => {
    const S = SPECS[id];
    if (!S || !canChooseSpec(p)) return;
    const done = () => {
      chooseSpec(id); UI.talentToast({ name: S.name, desc: S.desc }, 0, T('Spezialisierung gewählt')); cur = -1;
      if (p.talentPoints && !(p.talentChoices && p.talentChoices.length)) rollTalentChoices();
    };
    if (!Settings.confirm) { done(); return talentPending(p) ? draw() : closeOverlay(); }
    confirmBox(T`${S.name} wählen?`, T('Die Wahl gilt für das ganze Abenteuer.'), T('Wählen'),
      () => { done(); closeOverlay(); if (talentPending(p)) openTalentPick(); else { const f = G.back.pop(); if (f) f(); } }   /* wie ohne Rückfrage: zurück ins vorige Fenster */, () => { closeOverlay(); openTalentPick(); });
  };
  const enter = () => { if (cur < 0) return; const m = mode(); if (m === 'spec') spec(specsFor(p.cls)[cur]); else if (m === 'key') keyPick(cur); else if (m === 'hero') hero(cur); else pick(cur); };
  const cards = () => {
    if (canChooseSpec(p)) return specsFor(p.cls).map((id, i) => {
      const S = SPECS[id], A = ABILITIES[S.ability], cdMax = abilityStat(S.ability, 'cd');
      // Kosten und Abklingzeit der neuen Fähigkeit – wie im Reiter „Zauberbuch“
      const info = [A.cost ? `${abilityBaseCost(p, A)} ${esc(abPoolName(p, A))}` : '', cdMax ? T`${cdMax} Rd. Abklingzeit` : ''].filter(Boolean).join(' · ');
      return `<div class="tcard cls spec ${i === cur ? 'sel' : ''}" data-cx="spec:${id}" data-act="sel${i}" style="--cc:${p.cls.color}">` +
        `<div class="tc-key">${i + 1}</div><div class="tc-ic">${iconSvg(S.ability)}</div>` +
        `<div class="tc-name">${esc(S.name)}</div><div class="tc-rank">${T('Spezialisierung')}</div><div class="tc-desc">${esc(S.desc)}</div>` +
        `<div class="tc-desc"><b>${esc(A.name)}</b> <small class="muted">[${esc(keyOf('ab5'))}]</small>: ${abilityLiveText(S.ability)}</div>` +
        (info ? `<div class="tc-tag">${info}</div>` : '') + '</div>';
    }).join('');
    if (mode() === 'key') return keyChoices(p).map((id, i) => {
      const t = TALENTS[id];
      return `<div class="tcard key cls ${i === cur ? 'sel' : ''}" data-act="sel${i}" data-cx="talent:${id}" style="--cc:${p.cls.color}">` +
        `<div class="tc-key">${i + 1}</div><div class="tc-ic">${talentIcon(p, t)}</div>` +
        `<div class="tc-name">${esc(t.name)}</div><div class="tc-desc">${esc(t.desc)}</div>${schoolChips(p, t)}</div>`;
    }).join('');
    if (mode() === 'hero') return heroChoices(p).map((id, i) => {
      const t = TALENTS[id], rank = (p.talents[id] || 0) + 1;
      return `<div class="tcard hero ${i === cur ? 'sel' : ''}" data-act="sel${i}" data-cx="talent:${id}" style="--cc:${HERO_COLOR}">` +
        `<div class="tc-key">${i + 1}</div><div class="tc-ic">${talentIcon(p, t)}</div>` +
        `<div class="tc-name">${esc(heroName(id, rank))}</div>${rank >= 2 ? `<div class="tc-rank">${T('Rang II – verbessert')}</div>` : ''}` +
        `<div class="tc-desc">${esc(heroDesc(id, rank))}</div></div>`;
    }).join('');
    return p.talentChoices.map((id, i) => {
      const t = TALENTS[id], rank = p.talents[id] || 0;
      // Schon erlernt: deutlich als Verbesserung kennzeichnen (sonst sieht man das nur unter „Erlernte Talente“)
      const rankTxt = t.key ? T('Schlüsseltalent') : t.max >= 99 ? (rank ? T`Beliebig oft · schon ${rank}×` : T('Beliebig oft'))
        : rank ? T`Rang ${rank + 1}/${t.max} – verbessert` : T`Rang ${rank + 1}/${t.max}`;
      const total = rank && t.max > 1 ? `<div class="tc-total">${T`Danach insgesamt: ${talentTotal(t, rank + 1)}`}</div>` : '';
      return `<div class="tcard ${t.key ? 'key' : ''} ${t.cls ? 'cls' : ''} ${i === cur ? 'sel' : ''}" data-act="sel${i}" data-cx="talent:${id}" style="--cc:${p.cls.color}">` +
        `<div class="tc-key">${i + 1}</div><div class="tc-ic">${talentIcon(p, t)}</div>` +
        `<div class="tc-name">${esc(t.name)}</div><div class="tc-rank">${rankTxt}</div>` +
        `<div class="tc-desc">${esc(t.desc)}</div>${total}${schoolChips(p, t)}<div class="tc-tag">${t.cls ? p.cls.name : T('Allgemein')}</div></div>`;
    }).join('');
  };
  const draw = () => {
    if (!G.overlay) return;
    const m = mode(), isSpec = m === 'spec', isHero = m === 'hero', isKey = m === 'key', noRoll = isSpec || isHero || isKey, left = p.talentPoints - (noRoll ? 0 : 1);
    const tier = heroTier(p);
    const head = isSpec ? T('Wählt Eure Spezialisierung') : isKey ? T`Stufe ${keyOpen(p)[0]} – Schlüsseltalent: wählt eines` : isHero ? (heroTierKind(p) === 20 ? T`Stufe ${tier} – Heldentalent: wählt eines` : T`Stufe ${tier} – Heldenweg: wählt einen`)
      : T`Stufe ${p.level} – wählt ein Talent`;
    const sub = isKey ? T`Schlüsselwahl ${KEY_LEVELS.indexOf(keyOpen(p)[0]) + 1} von ${KEY_LEVELS.length} – die andere Karte ist danach verloren.`
      : isHero ? T`Heldenkraft: +${Math.round(HERO_POWER * 100 * heroPowerCount(p))}% Schaden und Gesundheit.`
      : left > 0 ? (left === 1 ? T('Danach wartet noch 1 Talentpunkt auf Euch.') : T`Danach warten noch ${left} Talentpunkte auf Euch.`) : '';
    // Heldentalent: der Hinweis steht in der Rückfrage – hier nur bei der Spezialisierung
    const note = '';
    // Noch keine Karte markiert: der Knopf sagt, was zu tun ist. Bewusst keine Vorauswahl – Enter ist auch die Treppen-Taste,
    // und das Fenster öffnet sich mitunter von selbst (Klassenlehrer); so lernt niemand aus Versehen.
    // Talent-Schulen: eigene Schulen oben · Vorschau der nächsten Schlüsselwahl unter den Karten
    const curId = cur < 0 ? null : isKey ? keyChoices(p)[cur] : m === 'talent' ? p.talentChoices[cur] : null;
    const bar = isSpec || isHero ? '' : schoolStrip(p, { t: curId ? TALENTS[curId] : null });
    const nextKey = m === 'talent' ? KEY_LEVELS.find(l => l > p.level) : null, keys = nextKey ? keyPool(p) : [];
    const preview = keys.length ? `<p class="small center muted key-preview">${T`Schlüsselwahl auf Stufe ${nextKey}: zwei aus`} ` +
      keys.map(id => `<span style="color:${TALENTS[id].sch ? SCHOOLS[TALENTS[id].sch[0]].color : KEY_COLOR}" data-tip="${esc(`<div class="tt-title">${esc(TALENTS[id].name)}</div><div class="tt-desc">${esc(TALENTS[id].desc)}</div>`)}">${esc(TALENTS[id].name)}</span>`).join(', ') + '</p>' : '';
    OV.html = `<h2${isHero ? ` class="acc" style="--ac:${HERO_COLOR}"` : isKey ? ` class="acc" style="--ac:${KEY_COLOR}"` : ''}>${head}</h2>${sub ? `<p class="small center">${sub}</p>` : ''}` +
      (bar ? `<div class="sch-box">${bar}</div>` : '') + `<div class="talent-cards">${cards()}</div>` + preview +
      (note ? `<p class="small center muted">${note}</p>` : '') +
      `<div class="ov-btns">${noRoll ? '' : `<span class="shop-gold">${T`${p.gold} Gold`}</span>`}` +
      // Noch keine Karte markiert: kein Knopf (← → steht in der Hilfezeile)
      (cur >= 0 ? `<button class="btn primary" data-act="confirm">${noRoll ? T('Wählen') : T('Lernen')} <kbd>Enter</kbd></button>` : '') +
      (noRoll ? '' : `<button class="btn ${p.freeRerolls > 0 || p.gold >= rerollCost() ? '' : 'disabled'}" data-act="reroll">${p.freeRerolls > 0 ? T`Neu würfeln (kostenlos, noch ${p.freeRerolls})` : T`Neu würfeln (${rerollCost()} Gold)`} <kbd>R</kbd></button>`) +
      `${closeBtn()}</div>` +
      keyHelp([KH.grid(), KH.close()]);   // die Ziffern stehen auf den Karten; was auf Knöpfen steht, blendet dedupeKeyHelp aus
    $('overlay-box').classList.add('wide');
  };
  openOverlay('', e => {
    const c = e.code, n = digitOf(c, 4), count = choiceCount();
    if (c === 'Escape') return closeOverlay();
    if (toggleKey('talents', c)) return closeOverlay();
    if (n) return select(n - 1);
    if (!count) return;
    // Karten: ← → wie in allen Kartenfenstern, ↑ ↓ ebenso (wie in der Taverne)
    if (isLeft(c) || isUp(c)) { cur = cur < 0 ? 0 : (cur + count - 1) % count; return draw(); }
    if (isRight(c) || isDown(c)) { cur = cur < 0 ? 0 : (cur + 1) % count; return draw(); }
    if (c === 'Enter' && cur >= 0) { e.preventDefault(); return enter(); }
    if (c === 'KeyR') reroll();
  }, {
    close: closeOverlay, confirm: enter, reroll,
    // Doppelklick auf eine Karte: wählen und gleich lernen (Spezialisierung wie gewohnt mit Rückfrage)
    dbl: a => { const m = /^sel(\d)$/.exec(a); if (m && Number(m[1]) < choiceCount()) { cur = Number(m[1]); enter(); } },
    '*': a => { const m = /^sel(\d)$/.exec(a); if (m) select(Number(m[1])); },
  }, undefined, { noSpace: true, reopen: () => openTalentPick() });
  draw();
  Tutorial.win('talentpick');
}

// Begleittier: Treue-Stufe (mit Fortschritt) und Fähigkeit – für „Segen & Effekte“ und den Tooltip auf der Karte
function petInfoText() {
  const p = RUN.player, P = petType(p), lvl = p.petLvl || 1, A = P.ability;
  const prog = lvl >= PET_MAX_LVL ? T('höchste Stufe') : T`${Math.floor(p.petXp || 0)}/${petXpNeeded(lvl)} EP`;
  return ` · ${T`Treue ${lvl}`} <small class="muted">(+${Math.round(PET_LVL_BONUS * (lvl - 1) * 100)}% · ${prog})</small>` +
    (A ? `<br><small>${esc(A.name)}: ${esc(A.desc)}</small>` : '');
}

// ---------------------------------------------------------------- Pakte (nach einem Boss)
// Drei Karten mit Vorteil und Nachteil; ← → oder 1–3 wählen, Enter schließt den Pakt, X lehnt ab (mit Rückfrage).
// Esc schließt nur wie in allen Fenstern – das Angebot bleibt und öffnet sich nach dem nächsten Zug wieder.
// Wie die Talentwahl ohne Vorauswahl – das Fenster öffnet sich von selbst.
function openPactPick() {
  const r = RUN, offer = r.pactOffer;
  if (!offer || !offer.length) return;
  let cur = -1;
  const take = id => { takePact(id); closeOverlay(); UI.refresh(); Save.store(); };
  const decline = () => {
    if (!Settings.confirm) return take(null);
    confirmBox(T('Pakt ablehnen?'), T('Das Angebot verfällt – das nächste kommt nach dem nächsten Boss.'), T('Ablehnen'),
      () => take(null), () => { closeOverlay(); openPactPick(); });
  };
  const draw = () => {
    if (!G.overlay) return;
    const cards = offer.map((id, i) => { const P = PACTS[id];
      return `<div class="tcard pact ${i === cur ? 'sel' : ''}" data-act="sel${i}" data-cx="pact:${id}" style="--cc:${P.color}">` +
        `<div class="tc-key">${i + 1}</div><div class="tc-ic pact-glyph" style="color:${P.color}">⛧</div><div class="tc-name">${esc(P.name)}</div>` +
        `<div class="tc-desc up">▲ ${esc(P.good)}</div><div class="tc-desc down">▼ ${esc(P.bad)}</div></div>`; }).join('');
    OV.html = `<h2 class="acc" style="--ac:#e05080">${T('Ein Pakt wird angeboten')}</h2>` +
      `<div class="talent-cards">${cards}</div><div class="ov-btns">` +
      (cur >= 0 ? `<button class="btn primary" data-act="confirm">${T('Pakt schließen')} <kbd>Enter</kbd></button>` : '') +
      `<button class="btn" data-act="decline">${T('Ablehnen')} <kbd>X</kbd></button>${closeBtn()}</div>` +
      keyHelp([KH.grid(), KH.close()]);   // die Ziffern stehen auf den Karten
    $('overlay-box').classList.add('wide');
  };
  const enter = () => { if (cur >= 0) take(offer[cur]); };
  openOverlay('', e => {
    const c = e.code, n = digitOf(c, 3);
    if (c === 'Escape') return closeOverlay();
    if (c === 'KeyX') return decline();
    if (n && n <= offer.length) { cur = n - 1; return draw(); }
    if (isLeft(c) || isUp(c)) { cur = cur < 0 ? 0 : (cur + offer.length - 1) % offer.length; return draw(); }
    if (isRight(c) || isDown(c)) { cur = cur < 0 ? 0 : (cur + 1) % offer.length; return draw(); }
    if (c === 'Enter' && cur >= 0) { e.preventDefault(); enter(); }
  }, {
    confirm: enter, decline, close: closeOverlay,
    dbl: a => { const m = /^sel(\d)$/.exec(a); if (m) { cur = Number(m[1]); enter(); } },
    '*': a => { const m = /^sel(\d)$/.exec(a); if (m) { cur = Number(m[1]); draw(); } },
  }, undefined, { reopen: () => openPactPick(), noSpace: true, onBackdrop: null });   // Rückkehr aus dem Kompendium (K) // nicht aus Versehen wegklicken
  draw();
  Tutorial.win('pact');
}
UI.offerPact = () => { if (!G.overlay && RUN && RUN.pactOffer) openPactPick(); };

// ---------------------------------------------------------------- Reiter: Ausrüstung & Taschen

// Attribute und Werte des Charakterfensters. key: für den Vergleich · val: Vergleichswert · show: Anzeige ·
// dp: Nachkommastellen der Differenz · tip: Erklärung (Tooltip) · opt: nur zeigen, wenn vorhanden
function statRows(p) {
  const c = p.cls, mana = c.res.kind === 'mana', pct = v => `${fmtNum(v * 100)}%`;
  const vit = vitalityRegen(), oocRegen = p.maxHp / OOC_REGEN * (p.regenMult || 1) + p.hpRegen + vit, red = Math.round(armorReduction(heroArmor(p)) * 100);
  // Wertungen der Ausrüstung: Punkte → Prozent auf dieser Stufe (wie Beweglichkeit → Krit)
  const ratingLine = k => { const n = Math.round((p.ratings && p.ratings[k]) || 0), per = fmtNum(ratingPerPct(k, p.level));
    return n ? T`Wertung ${n} (Ausrüstung): +${fmtNum(ratingToPct(k, n, p.level) * 100)}% · ${per} Punkte je 1% auf Stufe ${p.level}.` : T`Wertung: ${per} Punkte je 1% auf Stufe ${p.level}.`; };
  const tip = (title, ...lines) => `<div class="tt-title">${title}</div>` + lines.filter(Boolean).map(l => `<div class="tt-desc">${l}</div>`).join('');
  const resInfo = p.resRegen ? (c.res.oocMult ? T`+${fmtNum(p.resRegen)} pro Runde (außerhalb des Kampfes ×${c.res.oocMult})` : T`+${fmtNum(p.resRegen)} pro Runde`)
    : c.res.onHit ? T('entsteht im Kampf, verfällt außerhalb') : '';
  const victory = Math.round(p.victory + p.maxHp * 0.03 * tal('victory'));
  return [
    ...ATTR_ORDER.map(k => {
      const a = ATTRS[k], base = attrBase(p, k), gear = p.gearAttrs[k] || 0, tot = base + gear;
      return { key: k, attr: true, label: a.name, color: a.color, val: tot, show: String(tot), dp: 0,
        tip: `<div class="tt-title" style="color:${a.color}">${esc(a.name)} ${tot}</div><div class="tt-line">${T`(${base} Grundwert + ${gear} Ausrüstung)`}</div>` +
          `<div class="tt-line up">${attrEffectText(c, k, tot)}</div><div class="tt-desc">${esc(a.desc)}</div>` };
    }),
    { key: 'hp', label: T('Gesundheit'), val: p.maxHp, show: `${p.hp} / ${p.maxHp}`, dp: 0,
      tip: tip(T('Gesundheit'), T('Maximale Gesundheit. Steigt mit Ausdauer (+2 je Punkt), Stufe, Talenten und Ausrüstung.')) },
    { key: 'res', label: c.res.name, val: p.resMax, show: `${Math.floor(p.res)} / ${p.resMax}`, dp: 0,
      tip: tip(esc(c.res.name), resInfo, mana ? T('Intelligenz erhöht das maximale Mana (+2 je Punkt), Willenskraft die Regeneration.') : '') },
    { key: 'atk', label: c.ranged ? T('Fernkampfschaden') : T('Waffenschaden'), val: (p.atk[0] + p.atk[1]) / 2, show: `${p.atk[0]}–${p.atk[1]}`, dp: 1,
      tip: tip(c.ranged ? T('Fernkampfschaden') : T('Waffenschaden'), c.ranged ? T('Schaden Eurer Angriffe und Schüsse. Steigt mit Beweglichkeit (+1 je 4 Punkte) und der Waffe.')
        : T('Schaden Eurer Nahkampfangriffe. Steigt mit Stärke (+1 je 4 Punkte) und der Waffe.'),
        p.equip.offhand && p.equip.offhand.slot === 'weapon' ? T`Enthält die Waffe in der Schildhand mit ${Math.round(OFFHAND_DMG * 100)}% ihres Schadens – das gilt auch für Fähigkeiten mit Waffenschaden.` : '') },
    mana || p.spell ? { key: 'spell', label: T('Zaubermacht'), val: p.spell, show: String(p.spell), dp: 0,
      tip: tip(T('Zaubermacht'), T('Verstärkt Zauberschaden, Heilung und Schilde. Steigt mit Intelligenz (+1 je 5 Punkte) und der Waffe.')) } : null,
    { key: 'armor', label: T('Rüstung'), val: p.armor, show: `${p.armor} <small>(−${red}%)</small>`, dp: 0,
      tip: tip(T('Rüstung'), T`Verringert erlittenen Schaden – auf dieser Ebene um ${red}% (höchstens ${Math.round(ARMOR_CAP * 100)}%). Wirkt tiefer unten schwächer.`, T('Stärke gibt +1 Rüstung je 8 Punkte.')) },
    { key: 'crit', label: T('Kritische Trefferchance'), val: effCrit(rawCrit(p)) * 100, show: pct(effCrit(rawCrit(p))), dp: 1,
      tip: tip(T('Kritische Trefferchance'), T`Chance auf ${fmtNum(critFactor(p))}-fachen Schaden. Beweglichkeit gibt auf Stufe ${p.level} +${fmtNum(agiCritPer(p.level) * 100, 2)}% je Punkt.` + capLine(rawCrit(p), CRIT_SOFT, CRIT_CAP), ratingLine('crit')) },
    { key: 'dodge', label: T('Ausweichen'), val: effDodge(p) * 100, show: pct(effDodge(p)), dp: 1,
      tip: tip(T('Ausweichen'), T('Chance, Nahkampfangriffen auszuweichen.') + capLine(rawDodge(p), DODGE_SOFT, DODGE_CAP), ratingLine('dodge')) },
    { key: 'regen', label: T('Gesundheitsregeneration'), val: oocRegen, show: T`${fmtNum(oocRegen, 2)}/Rd.`, dp: 2,
      tip: tip(T('Gesundheitsregeneration'), T`${fmtNum(oocRegen, 2)} pro Runde · im Kampf ${fmtNum(p.hpRegen * ATTR_RULES.combatRegen + vit, 2)}`,
        T`Die schnelle Erholung reicht bis ${Math.round(OOC_CAP * 100)}% Eurer Gesundheit, darüber erholt Ihr Euch langsamer.`, T('Willenskraft erhöht sie (+0,05 je Punkt).')) },
    !mana && p.resRegen ? { key: 'resRegen', label: T`${c.res.name}/Rd.`, val: p.resRegen, show: fmtNum(p.resRegen), dp: 1,
      tip: tip(T`${c.res.name}/Rd.`, resInfo) } : null,
    { key: 'ap', opt: true, label: T('Angriffskraft'), val: p.ap || 0, show: `${p.ap || 0} <small>(+${Math.floor((p.ap || 0) / AP_PER_DMG)} ${T('Schaden')})</small>`, dp: 0,
      tip: tip(T('Angriffskraft'), T`Je ${AP_PER_DMG} Punkte +1 Waffenschaden.`) },
    { key: 'haste', opt: true, label: T('Tempo'), val: effHaste(p) * 100, show: pct(effHaste(p)), dp: 1,
      tip: tip(T('Tempo'), T('Im Kampf Chance auf eine Extraaktion: Die Gegner setzen eine Runde aus.') + capLine(rawHaste(p), HASTE_SOFT, HASTE_CAP), ratingLine('haste')) },
    { key: 'vers', opt: true, label: T('Vielseitigkeit'), val: (p.vers || 0) * 100, show: pct(p.vers || 0), dp: 1,
      tip: tip(T('Vielseitigkeit'), T`+${fmtNum((p.vers || 0) * 100)}% Schaden und Heilung, −${fmtNum((p.vers || 0) * 50)}% erlittener Schaden.`, ratingLine('vers')) },
    { key: 'victory', opt: true, label: T('Gesundheit pro Sieg'), val: victory, show: String(victory), dp: 0,
      tip: tip(T('Gesundheit pro Sieg'), T('Heilt Euch nach jedem besiegten Gegner.')) },
  ].filter(Boolean);
}

// selKey: per Tastatur gewählte Zeile (zeigt ihren Tooltip)
function statsPanelHtml(p, selKey = null) {
  const row = r => `<tr data-stat="${r.key}" data-act="st:${r.key}" data-tip="${esc(r.tip)}" data-tip-side class="${r.opt && !r.val ? 'zero' : ''} ${r.key === selKey ? 'sel' : ''}">` +
    `<td${r.color ? ` style="color:${r.color}"` : ''}>${esc(r.label)}</td><td>${r.opt && !r.val ? '–' : r.show}<span class="delta"></span></td></tr>`;
  const rows = statRows(p);
  return `<div class="inv-h">${T('Attribute')}</div><table class="cd-stats statlist">${rows.filter(r => r.attr).map(row).join('')}</table>` +
    `<div class="inv-h">${T('Werte')}</div><table class="cd-stats statlist">${rows.filter(r => !r.attr).map(row).join('')}</table>`;
}

// Was ein Gegenstand dem Gefährten bringt, als Text – worn: Wert seines jetzigen Gegenstands (gegenüber „nichts“)
function compGainText(a, item, worn = false) {
  const g = companionGain(a, item, worn);
  const sg = v => (v >= 0 ? '+' : '−') + Math.abs(v);
  // Jeder Wert grün bzw. rot – ein Tausch kann einiges verbessern und anderes verschlechtern
  const part = (v, txt) => (v ? `<span class="${v > 0 ? 'up' : 'down'}">${txt}</span>` : '');
  const parts = [part(g.hp, T`${sg(g.hp)} Gesundheit`), part(g.atk, T`${sg(g.atk)} Schaden`), part(g.armor, T`${sg(g.armor)} Rüstung`), part(g.heal, T`${sg(g.heal)} Heilung`),
    part(g.crit, T`${sg(g.crit)}% kritische Trefferchance`), part(g.haste, T`${sg(g.haste)}% Tempo`)].filter(Boolean);
  return parts.join(' · ') || `<span class="muted">${T('keine Veränderung')}</span>`;
}

// Wie gut die Art eines Gegenstands zur Rolle des Gefährten passt (Text, z. B. „Passt gut zu einem Tank“)
function compFitText(a, item) {
  const f = compFit(a.comp, item), role = T(COMPANIONS[a.comp].role);
  return f > 1 ? `<span class="up">${T`Passt gut zur Rolle ${role}`}</span>`
    : f < 1 ? `<span class="down">${T`Passt schlecht zur Rolle ${role}`}</span>` : `<span class="muted">${T`Passt zur Rolle ${role}`}</span>`;
}

// Lebender Gefährte aus der Taverne (sonst null)
const activeComp = () => (RUN && RUN.ally && RUN.ally.comp && RUN.ally.hp > 0 ? RUN.ally : null);

// Abschnitt für Tooltips von Ausrüstung in den Taschen: was sie dem Gefährten bringen würde (nur mit Gefährten, keine Erbstücke)
function compTipHtml(item) {
  const a = activeComp();
  if (!a || !item || item.heirloom) return '';
  if (!compSlotOf(item)) return `<div class="tt-cmp muted">${T('Gefährten tragen keine Schildhand.')}</div>`;
  return `<div class="tt-cmp" style="color:${a.color}">${T`Für ${esc(a.baseName || a.name)} (${T(COMPANIONS[a.comp].name)}):`}</div>` +
    `<div class="tt-line">${compGainText(a, item)}</div><div class="tt-line"><small>${compFitText(a, item)}</small></div>`;
}
// Bringt der Gegenstand dem Gefährten insgesamt mehr als sein jetziger?
const compUpgrade = item => { const a = activeComp(); return !!(a && item && !item.heirloom && compSlotOf(item) && compGainScore(companionGain(a, item)) > 0); };

// Was sich ändert, wenn item (auf dem besten Platz) angelegt würde: { key: Differenz }
function equipDiff(p, item) {
  const before = Object.fromEntries(statRows(p).map(r => [r.key, r.val]));
  const after = tryEquip(p, item, bestSlot(p, item), () => Object.fromEntries(statRows(p).map(r => [r.key, r.val])));
  const d = {};
  for (const k of Object.keys(after)) { const v = after[k] - (before[k] || 0); if (Math.abs(v) > 0.001) d[k] = v; }
  return d;
}

// Drei Spalten per Tastatur: angelegte Plätze (eq), Werte (stat) und Taschen (bag).
// sel = { area, i }: Index in SLOT_ORDER, in statRows() bzw. in bagCells() (Ausrüstung, dann Stapel).
// sel = null: nichts ausgewählt – so startet das Fenster, wenn zuletzt die Maus benutzt wurde.
// keep: Auswahl, mit der der Reiter wieder geöffnet wird (Rückkehr aus einem Unterfenster)
function gearTab(p, redraw, keep = null) {
  const count = () => bagCells(p).length;
  // Leere Sonderwerte (Lebensraub & Co.) sind ausgeblendet und per Tastatur nicht wählbar
  const statKeys = () => statRows(p).filter(r => !(r.opt && !r.val)).map(r => r.key);
  const defaultSel = () => (count() ? { area: 'bag', i: Math.max(0, p.bag.findIndex(isUpgrade)) } : { area: 'eq', i: 0 });
  let sel = keep || (G.input === 'key' ? defaultSel() : null);
  const inBag = () => !!(sel && sel.area === 'bag');
  // Gefährte aus der Taverne: eigenes Feld links (Bereich 'comp', Index 0–2 = Waffe, Rüstung, Schmuck)
  const comp = activeComp;
  const eqCount = () => SLOT_ORDER.length;
  const compSlotAt = () => (sel && sel.area === 'comp' && comp() ? COMP_SLOTS[sel.i] : null);
  const selCell = () => {
    if (!sel) return null;
    if (sel.area === 'bag') return bagCells(p)[sel.i];
    const cs = compSlotAt();
    if (cs) { const it = comp() && compGear(comp())[cs]; return it ? { item: it, comp: cs } : null; }
    return sel.area === 'eq' && p.equip[SLOT_ORDER[sel.i]] ? { item: p.equip[SLOT_ORDER[sel.i]] } : null;
  };
  // Kann der gewählte Gegenstand an den Gefährten gehen? (Ausrüstung aus den Taschen, keine Erbstücke)
  // Schildhand-Teile (Schild, Fokus, Köcher, Parierdolch …) nie – Gefährten tragen nur Waffen, Rüstung und Schmuck
  const compGivable = () => { const c = selCell(); return !!(comp() && c && c.item && inBag() && !c.item.heirloom && compSlotOf(c.item)); };
  const giveComp = () => {
    if (!compGivable()) return;
    giveCompanionGear(sel.i);
    if (G.input === 'mouse') sel = null;
    fix(); redraw(); focusSelected();
  };
  // Kann der gewählte Gegenstand in die Schildhand (Einhandwaffe bei Krieger und Schurke)?
  const offhandable = () => { const c = selCell(); return !!(c && c.item && inBag() && slotsFor(p, c.item).includes('offhand')); };
  const fix = () => {
    if (!inBag()) return;
    if (!count()) sel = { area: 'eq', i: 0 };
    else sel.i = Math.min(sel.i, count() - 1);
  };
  // Ausrüstung anlegen/ablegen; Tränke & Verbrauchsgüter benutzen (schließt das Fenster). at: Zielplatz (Schildhand)
  const use = (at = null) => {
    const c = selCell();
    if (!c) return;
    // Benutzen schließt alle Fenster (auch ein Spielmenü, aus dem das Charakterfenster geöffnet wurde)
    if (c.stack) { navigate(closeOverlay); return useStack(c.stack); }
    if (c.comp) { const err = takeCompanionGear(c.comp); if (err) return UI.error(err); }
    else if (inBag()) equipFromBag(sel.i, at); else unequip(SLOT_ORDER[sel.i]);
    if (RUN.over) return navigate(closeOverlay);
    if (G.input === 'mouse') sel = null;   // mit der Maus bleibt nichts dauerhaft ausgewählt
    fix(); redraw(); focusSelected();
  };
  const useOffhand = () => { if (offhandable()) use('offhand'); };
  // Zerstören: mit „Rückfragen“ wie jede endgültige Aktion über confirmBox – der Gegenstand (bzw. der ganze Stapel) ist danach weg
  const discard = () => {
    const c = selCell();
    if (!inBag() || !c) return;
    const doIt = () => { if (c.stack) discardStack(c.stack); else discardItem(sel.i); if (G.input === 'mouse') sel = null; fix(); };
    if (!Settings.confirm) { doIt(); redraw(); return focusSelected(); }
    const back = G.overlay.reopen;
    confirmBox(T`${cellName(c)} zerstören?`, c.stack ? T('Der ganze Stapel ist danach verloren.') : T('Der Gegenstand ist danach verloren.'), T('Zerstören'),
      () => { doIt(); back(); }, () => { closeOverlay(); back(); }, { noSpace: true });
  };
  // Vergleich: neben den Werten steht, was sich durch das Anlegen von c ändern würde (grün/rot) –
  // beim Helden und, mit Gefährten, im Gefährten-Feld (was er bekäme, wenn er den Gegenstand trüge)
  const preview = c => {
    const diff = c && c.item && !wornSlot(p, c.item) ? equipDiff(p, c.item) : {};
    const dps = Object.fromEntries(statRows(p).map(r => [r.key, r.dp]));
    const show = (tr, d, dp, suffix = '') => {
      const el = tr.querySelector('.delta');
      tr.classList.toggle('changed', !!d);
      el.className = 'delta ' + (d > 0 ? 'up' : d < 0 ? 'down' : '');
      el.textContent = d ? ` ${d > 0 ? '+' : '−'}${fmtNum(Math.abs(d), dp)}${suffix}` : '';
    };
    for (const tr of $('overlay-box').querySelectorAll('tr[data-stat]')) show(tr, diff[tr.dataset.stat], dps[tr.dataset.stat] || 0);
    const a = comp(), cg = a && c && c.item && !c.stack && !c.comp && inBagItem(c) && !c.item.heirloom && compSlotOf(c.item) ? companionGain(a, c.item) : {};
    for (const tr of $('overlay-box').querySelectorAll('tr[data-cstat]')) { const k = tr.dataset.cstat; show(tr, cg[k], 0, k === 'crit' || k === 'haste' ? '%' : ''); }
  };
  const inBagItem = c => p.bag.includes(c.item);
  // Ohne Maus über einem Gegenstand wird der ausgewählte verglichen (Auswahl aufheben: Klick ins Leere)
  const previewSelected = () => { lastHover = null; preview(inBag() ? selCell() : null); };
  let lastHover = null;
  // Auswahl per Tastatur: Tooltip neben dem gewählten Feld (mit der Maus erscheint er beim Überfahren)
  const focusSelected = () => { previewSelected(); tipSelected('.slot.sel[data-tip], .cell.sel[data-tip], tr.sel[data-tip]'); };
  const move = (dx, dy) => {
    if (!sel) { sel = defaultSel(); redraw(); return focusSelected(); }   // erste Pfeiltaste: Auswahl beginnt
    const nStat = statKeys().length;
    if (sel.area === 'bag') {
      const cols = bagCols(p);
      if (dx < 0 && sel.i % cols === 0) sel = { area: 'stat', i: Math.min(nStat - 1, Math.floor(sel.i / cols)) };
      else sel.i = clamp(sel.i + dx + dy * cols, 0, count() - 1);
    } else if (sel.area === 'stat') {
      if (dx < 0) sel = { area: 'eq', i: Math.min(eqCount() - 1, sel.i) };
      else if (dx > 0 && count()) sel = { area: 'bag', i: Math.min(sel.i * bagCols(p), count() - 1) };
      else sel.i = clamp(sel.i + dy, 0, nStat - 1);
    } else if (sel.area === 'comp') {
      if (dx > 0) sel = { area: 'eq', i: Math.min(eqCount() - 1, sel.i) };
      else if (dy) sel.i = clamp(sel.i + dy, 0, COMP_SLOTS.length - 1);
    } else if (dx > 0) sel = { area: 'stat', i: Math.min(nStat - 1, sel.i) };
    else if (dx < 0 && comp()) sel = { area: 'comp', i: Math.min(COMP_SLOTS.length - 1, sel.i) };
    else sel.i = clamp(sel.i + dy, 0, eqCount() - 1);
    redraw();
    focusSelected();
  };
  // Eigenes Feld des Gefährten (linke Spalte): Kopf mit Stufe, drei Plätze, Werte (mit Vergleich), Sets und Legendäres
  const compPanel = () => {
    const a = comp();
    if (!a) return '';
    const C = COMPANIONS[a.comp], g = compGear(a), lvl = a.lvl || 1;
    const xpPct = lvl >= COMP_MAX_LVL ? 100 : Math.round(clamp((a.xp || 0) / compXpNeeded(lvl), 0, 1) * 100);
    const head = `<div class="tt-title" style="color:${a.color}">${esc(a.name)}</div><div class="tt-line">${T(C.role)} · ${T`Stufe ${lvl}`}</div>` +
      `<div class="tt-desc">${T('Waffe, Rüstung und Schmuck – alle Werte zählen, passende Ausrüstung wirkt stärker. Sets und Legendäres wirken auch bei ihm.')} ${esc(C.gear)}</div>`;
    const row = (s, k) => {
      const it = g[s], col = it ? RARITIES[it.rarity].color : '#444';
      const tip = it ? itemTooltip(it, false) + `<div class="tt-cmp">${T`${esc(a.name)} bekommt dadurch:`}</div><div class="tt-line">${compGainText(a, it, true)}</div>` +
        `<div class="tt-line"><small>${compFitText(a, it)}</small></div>` : '';
      return `<div class="slot comp-slot ${sel && sel.area === 'comp' && sel.i === k ? 'sel' : ''}" data-act="cp${k}"${it ? ` data-tip="${esc(tip)}" data-tip-side data-cx="${cxKeyOfItem(it)}"` : ''}>` +
        `<span class="slot-glyph ${it ? '' : 'empty'}" style="--rc:${it ? col : '#5a4a30'};border-color:${it ? col : 'var(--border-lo)'}">${it ? itemIcon(it) : iconSvg(SLOT_ICON[COMP_SLOT_ICON[s]], '#5a4a30')}</span>` +
        `<div><small>${T(COMP_SLOT_NAMES[s])}</small><br>${it ? `<span style="color:${col}">${esc(it.name)}</span>` : `<span class="muted">${T('– leer –')}</span>`}</div></div>`;
    };
    // Werte mit Platz für den Vergleich (data-cstat: Schlüssel wie bei companionGain)
    const stat = (k, label, val) => `<tr data-cstat="${k}"><td>${label}</td><td>${val}<span class="delta"></span></td></tr>`;
    const stats = stat('hp', T('Gesundheit'), `${a.hp} / ${a.maxHp}`) + stat('atk', T('Schaden'), `${a.atk[0]}–${a.atk[1]}`) + stat('armor', T('Rüstung'), a.armor) +
      (a.comp === 'heal' ? stat('heal', T('Heilung'), a.healAmt) : '') + stat('crit', T('Krit'), `${Math.round(a.crit * 100)}%`) +
      (a.speed > 100 ? stat('haste', T('Tempo'), `${a.speed - 100}%`) : '');
    const sets = (p.activeSets || []).map(id => `<div class="comp-fx gold">${esc(SETS[id].name)}</div>`).join('');
    const legs = compItems(a).filter(it => it.legend).map(it => `<div class="comp-fx" style="color:${RARITIES[R_LEGEND].color}" data-tip="${esc(`<div class="tt-desc">${esc(compLegendText(it.legend))}</div>`)}">${esc(LEGENDARIES[it.legend].name)}</div>`).join('');
    return `<div class="inv-col comp-col"><div class="comp-panel" style="--cc:${a.color}">` +
      `<div class="inv-h comp-h" style="color:${a.color}" data-tip="${esc(head)}">${esc(a.baseName || a.name)} <small class="muted">${T(C.role)} · ${T`Stufe ${lvl}`}</small></div>` +
      `<div class="comp-xp" data-tip="${esc(lvl >= COMP_MAX_LVL ? T('Höchste Stufe erreicht') : T`${Math.floor(a.xp || 0)}/${compXpNeeded(lvl)} EP`)}"><i style="width:${xpPct}%"></i></div>` +
      COMP_SLOTS.map(row).join('') +
      `<table class="cd-stats statlist comp-stats">${stats}</table>` + sets + legs + '</div></div>';
  };
  const html = () => {
    const eq = SLOT_ORDER.map((s, i) => {
      const it = p.equip[s], col = it ? RARITIES[it.rarity].color : '#444';
      // Schildhand mit Waffe bzw. Haupthand mit Zweihänder: kurz kennzeichnen
      const note = it && it.slot === 'weapon' ? ` <small class="muted">· ${s === 'offhand' ? T('Waffe') : handsName(it)}</small>` : '';
      const blocked = s === 'offhand' && !it && blocksOffhand(p, p.equip.weapon);
      // Verzauberung und Edelstein gehören zum Platz: Zeichen hinter dem Namen, Wirkung im Tooltip
      const en = slotEnchant(s, p), gm = slotGem(s, p);
      const slotTip = (en ? `<div class="tt-enchant">✦ ${esc(ENCHANTS[en].name)} – ${esc(ENCHANTS[en].desc)}</div>` : '') +
        (gm ? `<div class="tt-gem" style="color:${GEMS[gm.id].color}">◈ ${esc(gemText(gm))} <small class="muted">${T`Stufe ${gm.ilvl}`}</small></div>` : '');
      const marks = (en ? ` <span style="color:${ENCHANTS[en].color}">✦</span>` : '') + (gm ? ` <span style="color:${GEMS[gm.id].color}">◈</span>` : '');
      const tipHtml = (it ? itemTooltip(it) : '') + (slotTip ? `<div class="tt-cmp">${T`Platz ${SLOTS[s].name}:`}</div>${slotTip}` : '');
      return `<div class="slot ${sel && sel.area === 'eq' && sel.i === i ? 'sel' : ''}" data-act="eq${i}"${tipHtml ? ` data-tip="${esc(tipHtml)}" data-tip-side` : ''}${it ? ` data-cx="${cxKeyOfItem(it)}"` : ''}>` +
        `<span class="slot-glyph ${it ? '' : 'empty'}" style="--rc:${it ? col : '#5a4a30'};border-color:${it ? col : 'var(--border-lo)'}">${it ? itemIcon(it) : iconSvg(SLOT_ICON[s], '#5a4a30')}</span>` +
        `<div><small>${SLOTS[s].name}</small>${note}${marks}<br>${it ? `<span style="color:${col}">${esc(it.name)}</span>`
          : `<span class="muted">${blocked ? T('– belegt (Zweihänder) –') : T('– leer –')}</span>`}</div></div>`;
    }).join('');
    const statKey = sel && sel.area === 'stat' ? statKeys()[sel.i] : null;
    return `<div class="inv inv3 ${comp() ? 'inv4' : ''}">` + compPanel() +
      `<div class="inv-col"><div class="inv-h">${T('Angelegt')} <small class="muted" data-tip="${esc(T('Durchschnittliche Gegenstandsstufe der angelegten Ausrüstung'))}">${T`Ø Stufe ${avgIlvl(p)}`}</small></div>${eq}</div>` +
      `<div class="inv-col stats-col">${statsPanelHtml(p, statKey)}</div>` +
      `<div class="inv-col"><div class="inv-h">${T`Taschen ${bagUsed(p)}/${p.bagSize}`} · <span class="gold">${T`${p.gold} Gold`}</span></div>` +
      bagGridHtml(p, inBag() ? sel.i : -1) +
      // Tränke brauchen keinen Taschenplatz – ihr Bestand steht unter den Taschen
      `<p class="small muted inv-potions">${T('Tränke:')} <span style="color:${ITEMS.heal.color}">${T`Heil ${p.potions.heal || 0}/${potionMax()}`}</span>` +
      `${p.cls.res.kind === 'mana' ? ` · <span style="color:${ITEMS.mana.color}">${T`Mana ${p.potions.mana || 0}/${potionMax()}`}</span>` : ''}</p>` + '</div></div>';
  };
  // Immer dieselben Knöpfe in der Knopfleiste (nicht passende ausgegraut) – die Fenstergröße bleibt bei jeder Auswahl gleich
  const buttons = () => {
    const c = selCell(), bag = !!(c && inBag());
    const useLabel = !c ? T('Anlegen') : !bag ? T('Ablegen') : c.stack ? T('Benutzen') : T('Anlegen');
    return `<button class="btn primary ${c ? '' : 'disabled'}" data-act="use" data-tip="${esc(T('Kostet 1 Runde'))}">${useLabel} <kbd>Enter</kbd></button>` +
      (comp() ? `<button class="btn ${compGivable() ? '' : 'disabled'}" data-act="giveComp" data-tip="${esc(compGivable() ? `<div class="tt-title">${T`${esc(comp().baseName || comp().name)} ausrüsten`}</div><div class="up">${compGainText(comp(), selCell().item)}</div>` +
        (() => { const s = compSlotOf(selCell().item), old = compGear(comp())[s];
          return `<div class="tt-line muted">${T`Platz: ${T(COMP_SLOT_NAMES[s])}`}</div>` + (old ? `<div class="tt-line muted">${T`[${esc(old.name)}] kommt zurück in Eure Taschen.`}</div>` : ''); })()
        : c && c.item && inBag() && c.item.heirloom ? T('Erbstücke sind gebunden.')
        : c && c.item && inBag() && !compSlotOf(c.item) ? T('Gefährten tragen keine Schildhand.')
        : T('Einen Gegenstand aus den Taschen wählen'))}">${T('Gefährte')} <kbd>G</kbd></button>` : '') +
      (canDualWield(p) ? `<button class="btn ${offhandable() ? '' : 'disabled'}" data-act="offhand" data-tip="${esc(T`Einhandwaffe in die Schildhand nehmen (${Math.round(OFFHAND_DMG * 100)}% Waffenschaden, übrige Werte voll)`)}">${T('Schildhand')} <kbd>F</kbd></button>` : '') +
      `<button class="btn ${bag ? '' : 'disabled'}" data-act="discard">${T('Zerstören')} <kbd>X</kbd></button>` +
      `<button class="btn" data-act="sort" data-tip="${esc(T('Verbesserungen zuerst, dann nach Platz und Seltenheit'))}">${T('Sortieren')} <kbd>O</kbd></button>`;
  };
  // Sortieren: die Auswahl bleibt auf demselben Teil (es wandert nur an seinen neuen Platz)
  const sortNow = () => {
    const was = sel && sel.area === 'bag' ? bagCells(p)[sel.i] : null;
    sortBag(p);
    const at = was ? bagCells(p).findIndex(c => (was.item ? c.item === was.item : c.stack && c.stack.kind === was.stack.kind && c.stack.id === was.stack.id)) : -1;
    sel = at >= 0 ? { area: 'bag', i: at } : G.input === 'key' ? { area: 'bag', i: 0 } : null;
    fix(); redraw(); previewSelected();
  };
  const pickArea = a => (a.startsWith('bag') ? { area: 'bag', i: Number(a.slice(3)) } : a.startsWith('eq') ? { area: 'eq', i: Number(a.slice(2)) }
    : a.startsWith('cp') ? { area: 'comp', i: Number(a.slice(2)) }
    : a.startsWith('st:') ? { area: 'stat', i: Math.max(0, statKeys().indexOf(a.slice(3))) } : null);
  return {
    html, buttons, onShow: focusSelected, state: () => sel,
    // Schmale Fenster (Taschen unter den Werten): das gewählte Feld in den sichtbaren Bereich holen, dann Tooltip daneben
    after: () => {
      const el = G.input === 'key' && $('overlay-box').querySelector('.slot.sel, .cell.sel');
      revealRow(el);
      focusSelected();
    },
    help: [KH.grid(), ['⇧', T('vergleichen')]],   // die übrigen Tasten stehen auf den Knöpfen
    key: e => {
      const c = e.code;
      if (isLeft(c)) return move(-1, 0);
      if (isRight(c)) return move(1, 0);
      if (isUp(c)) { e.preventDefault(); return move(0, -1); }
      if (isDown(c)) { e.preventDefault(); return move(0, 1); }
      if (c === 'Enter') { e.preventDefault(); return use(); }
      if (c === 'KeyF') return useOffhand();
      if (c === 'KeyG') return giveComp();
      if (c === 'KeyX' || c === 'Delete') return discard();
      if (c === 'KeyO') return sortNow();
    },
    actions: {
      use: () => use(), offhand: useOffhand, giveComp, discard,
      sort: () => sortNow(),
      // Klick neben die Gegenstände (ins Leere): Auswahl aufheben
      blank: () => {
        if (!sel) return;
        sel = null;
        hideTip(); redraw(); previewSelected();
      },
      // Maus über einem Taschenplatz: Werte vergleichen; sonst gilt die Auswahl
      hover: a => {
        const k = a && a.startsWith('bag') ? a : null;
        if (k === lastHover) return;   // nur rechnen, wenn sich das überfahrene Feld ändert
        lastHover = k;
        if (k) preview(bagCells(p)[Number(k.slice(3))]); else previewSelected();
      },
      // Doppelklick: anlegen/ablegen bzw. benutzen
      dbl: a => {
        const s = pickArea(a);
        if (!s || s.area === 'stat') return;
        sel = s;
        use();
      },
      '*': a => {
        const s = pickArea(a);
        if (s) sel = s;
        redraw(); focusSelected();
      },
    },
  };
}

// ---------------------------------------------------------------- Reiter: Segen & Effekte

const EFFECT_KINDS = { buff: 'Stärkung', shield: 'Schild', stealth: 'Verstohlenheit', dot: 'Schaden über Zeit', slow: 'Verlangsamt', stun: 'Betäubt', fear: 'Furcht', necrotic: 'Heilungsminderung', chill: 'Unterkühlt', debuff: 'Schwächung' };

function effectsTab(p, redraw, keep = null) {
  const html = () => {
    // Nur Abschnitte mit Inhalt; was noch fehlt, steht gesammelt in einer Zeile darunter
    const race = RACES.find(x => x.id === p.race);
    const sec = (title, items) => (items.length ? `<div class="inv-h">${title}</div><ul class="fx-list">${items.join('')}</ul>` : '');
    const li = (name, text, style = '') => `<li><b${style}>${name}</b>: ${text}</li>`;
    // Gleiche Segen zusammenfassen: Anzahl und Summe der Werte (Segen wachsen mit der Ebene, auf der geopfert wurde)
    const counts = {}, sums = {};
    for (const { id, v } of p.blessings) { counts[id] = (counts[id] || 0) + 1; sums[id] = (sums[id] || 0) + v; }
    const blessings = Object.entries(counts).filter(([id]) => BLESSINGS[id]).map(([id, n]) =>
      li(esc(BLESSINGS[id].name) + (n > 1 ? ` ×${n}` : ''), esc(BLESSINGS[id].fmt(sums[id])), ` style="color:${EVENTS.shrine.color}" data-cx="blessing:${id}"`));
    const effects = p.effects.map(ef => {
      const bad = isBadEffect(ef);
      const extra = ef.type === 'shield' ? T` · absorbiert noch ${ef.amount}` : ef.type === 'dot' ? T` · ${ef.dmg} Schaden pro Runde` : '';
      // Mondsegen/-flüche und Gerichte: Wirkung und Dauer in Ebenen; Klick bzw. Kompendium-Taste führt zum Eintrag
      const what = ef.id === 'wellfed' && DISHES[ef.dish] ? T(DISHES[ef.dish].desc) + ' · ' : MOON_BOONS[ef.id] ? T(MOON_BOONS[ef.id].desc) + ' · ' : '';
      const cx = ef.id === 'wellfed' ? ` data-cx="dish:${ef.dish}"` : MOON_BOONS[ef.id] ? ` data-cx="boon:${ef.id}"` : '';
      return li(`${esc(effName(ef.name))}</b> <small>${T(EFFECT_KINDS[ef.type] || '')}</small><b>`, what + effDuration(ef) + extra, ` class="${bad ? 'down' : 'up'}"${cx}`);
    });
    const enchants = SLOT_ORDER.filter(s => slotEnchant(s, p)).map(s => {
      const en = ENCHANTS[slotEnchant(s, p)];
      return li(`✦ ${esc(en.name)}</b> <small>${SLOTS[s].name}</small><b>`, esc(en.desc), ` style="color:${en.color}"`);
    });
    const legacy = UPGRADES.filter(u => Meta.data.upgrades[u.id]).map(u =>
      li(`${esc(u.name)}</b> <small>${T`Rang ${Meta.data.upgrades[u.id]}`}</small><b>`, esc(u.now(Meta.data.upgrades[u.id])), ' class="gold"'));
    // Rettungen vor dem Tod – greifen nacheinander: Phönixgewand, Schutzgeist, Ankh, Schutzengel (Werte wie in kill())
    const ready = n => T`bereit: ${n}% Gesundheit`, used = (name, u, n) => li(esc(name), u ? T('auf dieser Ebene verbraucht') : ready(n), u ? ' class="muted"' : ' class="up"');
    const saves = [
      legendItem('phoenix') ? used(LEGENDARIES.phoenix.name, RUN.floor.phoenixUsed, 30) : '',
      tal('h_guardspirit') ? used(TALENTS.h_guardspirit.name, RUN.floor.guardSpirit, tal('h_guardspirit') >= 2 ? 60 : 30) : '',
      p.consumables.ankh ? (consWait(p, 'ankh') ? li(esc(CONSUMABLES.ankh.name), T`Wieder bereit auf Ebene ${p.consReady.ankh}`, ' class="muted"')
        : li(esc(CONSUMABLES.ankh.name), ready(25), ' class="up"')) : '',
      hasEffect(p, 'guardian') ? li(T('Schutzengel'), ready(20), ' class="up"') : '',
    ].filter(Boolean);
    const gold = p.goldMult * (enchantItem('fortune') ? 1.25 : 1) - 1, xp = p.xpMult * xpBuffMult() - 1;
    const misc = [
      li(T('Heiltrank'), T`heilt ${potionPower('heal')} Gesundheit`),
      li(T('Sichtweite'), T`${sightRange()} Felder`),
      gold > 0.001 ? li(T('Gold-Bonus'), `+${Math.round(gold * 100)}%`) : '',
      xp > 0.001 ? li(T('Erfahrungs-Bonus'), `+${Math.round(xp * 100)}%`) : '',
      p.discount ? li(T('Händlerrabatt'), `−${Math.round(p.discount * 100)}%`) : '',
      // Rezepturen vom Alchemisten
      ...Object.entries(RECIPES).filter(([id]) => recipeRank(id)).map(([id, R]) =>
        li(esc(R.name) + (R.max > 1 ? ` <small>${recipeRank(id)}/${R.max}</small>` : ''), esc(R.desc), ' style="color:#60d080"')),
    ].filter(Boolean);
    const comps = [RUN.pet && RUN.pet.hp > 0 ? RUN.pet : null, RUN.ally && RUN.ally.hp > 0 ? RUN.ally : null].filter(Boolean).map(a =>
      li(esc(a.name), T`${a.hp} / ${a.maxHp} Gesundheit · ${a.atk[0]}–${a.atk[1]} Schaden` + (a === RUN.pet ? petInfoText() : ''), ` style="color:${a.color}"`));
    // Spezialisierung, Set-Boni (ab dem ersten angelegten Teil) und Klassenvorrat – alles, was dauerhaft wirkt, an einer Stelle
    const S = playerSpec(p);
    const specLi = S ? [li(esc(S.name), `${esc(S.desc)} ${T`Fähigkeit: ${esc(ABILITIES[S.ability].name)} [${esc(keyOf('ab5'))}]`}`, ` style="color:${p.cls.color}"`)] : [];
    const sets = Object.entries(SETS).map(([id, st]) => {
      // Teile beim Helden und beim Gefährten (Sets teilen sich beide)
      const n = setCount(p, id);
      if (!n) return '';
      const full = n === st.slots.length, part = n >= 2;   // Dreier-Sets: Werte ab 2 Teilen
      // Werte auf der Stufe des schwächsten angelegten Teils
      const il = setLevel(p, id);
      const txt = esc(setText(id, il));
      // setText nennt selbst, ab wie vielen Teilen was wirkt – inaktiv nur grau
      return li(`${esc(st.name)}</b> <small>${n}/${st.slots.length}</small><b>`, full || part ? txt : `<span class="muted">${txt}</span>`,
        ` class="${full || part ? 'up' : 'muted'}" data-cx="set:${id}"`);
    }).filter(Boolean);
    // Gegessene Pilze (dauerhaft, je Sorte gestapelt) stehen bei den aktiven Effekten – Anzahl und Gesamtwirkung
    const shrooms = Object.entries(p.shroomStacks || {}).filter(([id]) => SHROOM_FX[id]).map(([id, n]) =>
      li(`${esc(T(SHROOM_FX[id].name))}${n > 1 ? ` ×${n}` : ''}</b> <small>${T('Pilz')}</small><b>`, esc(SHROOM_FX[id].fmt(n)) + ' · ' + T('dauerhaft'), ` class="${SHROOM_FX[id].good ? 'up' : 'down'}" data-cx="shroom:${id}"`));
    const supply = Object.entries(CONSUMABLES).filter(([, c]) => c.cls === p.cls.id).map(([id, c]) =>
      li(esc(c.name), (consWait(p, id) ? T`Wieder bereit auf Ebene ${p.consReady[id]}` : T('Bereit')) + ' · ' + (c.cd === 1 ? T('Abklingzeit: 1 Ebene') : T`Abklingzeit: ${c.cd} Ebenen`), ` style="color:${c.color}"`));
    return '<div class="inv">' +
      '<div class="inv-col">' +
      sec(T('Volk'), race ? [li(esc(race.name), esc(race.desc))] : []) +
      // Zone: ihre Regel und – falls vorhanden – der Modifikator dieser Ebene
      sec(T`Zone: ${RUN.zone.name}`, [
        zoneRule() ? li(esc(T(zoneRule().rule)), esc(T(zoneRule().desc)), ` style="color:${zoneRule().color}" data-cx="zone:${RUN.zone.id}"`) : '',
        floorMod() ? li(`${esc(floorMod().name)}</b> <small>${T('Ebenen-Modifikator')}</small><b>`, esc(floorMod().desc), ` style="color:${floorMod().color}" data-cx="mod:${RUN.floor.mod}"`) : '',
      ].filter(Boolean)) +
      sec(T('Spezialisierung'), specLi) +
      sec(T('Meisterschaft'), RUN.mode.daily ? [] : [
        ...CLASSES.filter(c => Meta.mastery(c.id, 'normal')).map(c => li(esc(T(MASTERY[c.id].name)), esc(T(MASTERY[c.id].desc)), ` style="color:${c.color}"`)),
        ...(Meta.mastery(p.cls.id, 'heroic') ? [li(esc(T(MASTERY_HEROIC.name)), esc(heroicDesc(p.cls.id)), ` style="color:${DIFFICULTIES.heroic.color}"`)] : []),
        ...(Meta.mastery(p.cls.id, 'mythic') ? [li(esc(T(MASTERY_MYTHIC.name)), esc(T(MASTERY_MYTHIC.desc)), ` style="color:${DIFFICULTIES.mythic.color}"`)] : [])]) +
      sec(T('Pakte'), (p.pacts || []).map(id => { const P = PACTS[id];
        return li(esc(P.name), `<span class="up">▲ ${esc(P.good)}</span> <span class="down">▼ ${esc(P.bad)}</span>`, ` style="color:${P.color}" data-cx="pact:${id}"`); })) +
      sec(`${T('Schreinsegen')} <small>${p.blessings.length}</small>`, blessings.concat(p.shrineHpLost ? [li(T('Geopferte Gesundheit'), T`−${p.shrineHpLost} max. Gesundheit`, ' class="down"')] : [])) +
      sec(T('Aktive Effekte'), effects.filter((x, i) => !p.effects[i].perm || p.effects[i].kills).concat(shrooms)) +
      sec(difficulty().name, (difficulty().affixes || []).map(id => li(esc(MPLUS_AFFIXES[id].name), esc(MPLUS_AFFIXES[id].desc), ` style="color:${MPLUS_AFFIXES[id].color}" data-cx="affix:${id}"`))) +
      sec(T('Verzauberungen'), enchants) +
      sec(T('Set-Boni'), sets) +
      '</div><div class="inv-col">' +
      sec(T('Schutz vor dem Tod'), saves) +
      sec(T('Wiederverwendbar'), supply) +
      sec(T('Vermächtnis'), legacy) +
      sec(T('Begleiter'), comps) +
      sec(T('Sonstiges'), misc) +
      '</div></div>';
  };
  // ↑ ↓ wählen die Einträge mit Kompendium-Verweis (Segen, Pakte, Sets, Affixe …) – die Kompendium-Taste bzw. Enter öffnet
  // den Eintrag; ohne solche Einträge scrollen ↑ ↓ den Inhalt
  let sel = keep !== null ? keep : -1;
  const links = () => [...$('overlay-box').querySelectorAll('.char-body [data-cx]')];
  const mark = () => {
    const ls = links();
    ls.forEach((el, i) => el.classList.toggle('kbd-focus', i === sel));
    revealRow(ls[sel]);
  };
  return {
    html, after: mark, state: () => sel,
    get help() { return html().includes('data-cx=') ? [KH.sel(), ['Enter', T('nachschlagen')]] : [['↑ ↓', T('scrollen')]]; },
    actions: {},
    key: e => {
      const c = e.code, body = $('overlay-box').querySelector('.char-body'), ls = links();
      const dir = isUp(c) ? -1 : isDown(c) ? 1 : 0;
      if (dir && ls.length) { e.preventDefault(); sel = clamp(sel + dir, 0, ls.length - 1); return mark(); }
      if (dir && body) { e.preventDefault(); body.scrollTop += dir * SCROLL_STEP; return; }
      if (c === 'Home' || c === 'End') { e.preventDefault(); if (ls.length) { sel = c === 'Home' ? 0 : ls.length - 1; return mark(); } if (body) body.scrollTop = c === 'Home' ? 0 : body.scrollHeight; return; }
      if ((c === 'Enter' || c === 'NumpadEnter') && ls[sel]) { e.preventDefault(); const k = ls[sel].dataset.cx; openChild(() => openCodexKey(k)); }
    },
  };
}

// Taschenraster (Ausrüstung, dann Stapel von Tränken & Verbrauchsgütern); sel = ausgewählter Index (-1 = keiner)
function bagCellsHtml(p, sel) {
  const cells = bagCells(p);
  return Array.from({ length: p.bagSize }, (_, i) => {
    const c = cells[i];
    if (!c) return '<div class="cell empty"></div>';
    // Beschreibung als Tooltip neben dem Feld · data-cmp: was derzeit angelegt ist (Vergleich mit Shift)
    const cmp = c.item ? compareTipHtml(p, c.item) : '';
    const tip = `data-tip="${esc(cellTooltip(c))}" data-tip-side${cmp ? ` data-cmp="${esc(cmp)}"` : ''}`;
    if (c.stack) {
      const s = c.stack;
      return `<div class="cell stack ${sel === i ? 'sel' : ''}" data-act="bag${i}" data-cx="${cxKeyOfCell(c)}" ${tip} style="--rc:${stackColor(s)}">` +
        `${stackIcon(s)}<i class="cnt">${stackCount(p, s)}</i></div>`;
    }
    const it = c.item;
    return `<div class="cell ${sel === i ? 'sel' : ''}" data-act="bag${i}" data-cx="${cxKeyOfCell(c)}" ${tip} style="--rc:${RARITIES[it.rarity].color}">` +
      `${itemIcon(it)}${upMark(it)}` +
      `${compUpgrade(it) ? `<i class="compup" style="color:${activeComp().color}" data-tip="${esc(T('Besser für Euren Gefährten'))}">▲</i>` : ''}` +
      `${Settings.colorblind ? `<i class="rl">${esc(RARITIES[it.rarity].name[0])}</i>` : ''}</div>`;
  }).join('');
}

// Tooltip für einen Taschenplatz
const cellTooltip = c => (c.item ? itemTooltip(c.item) + compTipHtml(c.item) : slotTooltip(c.stack));
const cellName = c => (c.item ? c.item.name : stackName(c.stack));
const cellColor = c => (c.item ? RARITIES[c.item.rarity].color : stackColor(c.stack));

// Bewegung in einem 4-spaltigen Raster
// Spalten des Taschenrasters: 4, bei mehr als 20 Plätzen breiter – so bleibt es bei höchstens 5 Reihen (passt auch bei 125% auf 720p)
const bagCols = p => Math.max(4, Math.ceil(p.bagSize / 5));
const bagGridHtml = (p, sel) => `<div class="bag" data-tip-anchor style="--bag-cols:${bagCols(p)}">${bagCellsHtml(p, sel)}</div>`;
const gridMove = (i, dx, dy, len, cols = 4) => clamp(i + dx + dy * cols, 0, Math.max(0, len - 1));

// ---------------------------------------------------------------- Volle Taschen: Tauschen

function openSwap(floorItem) {
  const p = RUN.player;
  let sel = -1;   // bewusst keine Vorauswahl: Enter ist auch die Treppen-Taste – nichts wird aus Versehen entsorgt
  // Tauschen zerstört das gewählte Teil – mit „Rückfragen“ erst nachfragen (wie beim Zerstören im Charakterfenster)
  const swap = () => {
    if (sel < 0) return;
    const old = bagCells(p)[sel];
    if (!Settings.confirm || !old) { swapPickup(floorItem, sel); return closeOverlay(); }
    const i = sel;
    confirmBox(T`${cellName(old)} zerstören?`, T`Dafür nehmt Ihr [${floorItem.item.name}].`, T('Zerstören'), () => swapPickup(floorItem, i), () => { closeOverlay(); openSwap(floorItem); }, { noSpace: true });
  };
  const leave = () => { leaveItem(floorItem); UI.refresh(); closeOverlay(); };
  // Links der Fund (mit Vergleich zum Angelegten), rechts das Taschenraster – Details der Taschen im Tooltip
  const draw = () => {
    const cells = bagCells(p);
    if (sel >= 0) sel = clamp(sel, 0, cells.length - 1);
    const old = sel >= 0 ? cells[sel] : null;
    OV.html = `<h2>${T('Eure Taschen sind voll')}</h2>` +
      '<div class="inv set-body swap-body">' +
      `<div class="inv-col"><div class="inv-h">${T('Gefunden')}</div><div class="inv-detail">${itemTooltip(floorItem.item)}</div></div>` +
      `<div class="inv-col"><div class="inv-h">${T`Taschen ${bagUsed(p)}/${p.bagSize}`}</div>${bagGridHtml(p, sel)}` +
      `<div class="inv-sel">${old ? `${T('Zerstören:')} <span style="color:${cellColor(old)}">[${esc(cellName(old))}]</span>` : T('Wählt einen Platz zum Austauschen.')}</div></div></div>` +
      `<div class="ov-btns">${old ? `<button class="btn primary" data-act="swap">${T('Austauschen')} <kbd>Enter</kbd></button>` : ''}` +
      `<button class="btn" data-act="leave">${T('Liegen lassen')} <kbd>Esc</kbd></button></div>` +
      keyHelp([KH.grid(), KH.close()]);
    $('overlay-box').classList.add('wide', 'setwin');
    tipSelected('.cell.sel[data-tip]');
  };
  openOverlay('', e => {
    const c = e.code;
    if (c === 'Escape') return leave();
    if (c === 'Enter') { e.preventDefault(); return swap(); }
    const d = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] }[c];
    if (d) { e.preventDefault(); sel = sel < 0 ? 0 : gridMove(sel, d[0], d[1], p.bag.length, bagCols(p)); draw(); }
  }, { swap, leave, dbl: a => { if (a.startsWith('bag')) { sel = Number(a.slice(3)); swap(); } },
    '*': a => { if (a.startsWith('bag')) { sel = Number(a.slice(3)); draw(); } } }, leave, { reopen: () => openSwap(floorItem), noSpace: true });   // Rückkehr aus dem Kompendium (K) // öffnet sich von selbst – die Leertaste (Warten) darf nichts zerstören
  draw();
}

// Voller Gürtel: den gefundenen Vorrat gegen einen getragenen tauschen (ein Stück) oder liegen lassen
function openBeltSwap(floorItem) {
  const p = RUN.player;
  let sel = -1;   // keine Vorauswahl: Enter ist auch die Treppen-Taste
  const stacks = () => bagStacks(p);
  const swap = () => { const s = stacks()[sel]; if (!s) return; beltSwap(floorItem, s.id); closeOverlay(); };
  const leave = () => { leaveItem(floorItem); UI.refresh(); closeOverlay(); };
  const draw = () => {
    const xs = stacks();
    if (sel >= 0) sel = clamp(sel, 0, xs.length - 1);
    OV.html = `<h2>${T('Euer Gürtel ist voll')}</h2>` +
      '<div class="inv set-body swap-body">' +
      `<div class="inv-col"><div class="inv-h">${T('Gefunden')}</div><div class="inv-detail">${slotTooltip({ kind: 'cons', id: floorItem.id })}</div></div>` +
      `<div class="inv-col"><div class="inv-h">${T`Gürtel ${beltUsed(p)}/${BELT_SIZE}`}</div><div class="shop-list">` +
      xs.map((s, i) => `<div class="shop-row ${i === sel ? 'sel' : ''}" data-act="b${i}"><span class="row-ic">${stackIcon(s)}</span>` +
        `<span style="color:${stackColor(s)}">${esc(stackName(s))}</span> <small class="muted">×${stackCount(p, s)}</small></div>`).join('') + '</div>' +
      `<div class="inv-sel">${sel >= 0 ? `${T('Abgeben:')} <span style="color:${stackColor(xs[sel])}">[${esc(stackName(xs[sel]))}]</span>` : T('Wählt einen Vorrat zum Austauschen.')}</div></div></div>` +
      `<div class="ov-btns">${sel >= 0 ? `<button class="btn primary" data-act="swap">${T('Austauschen')} <kbd>Enter</kbd></button>` : ''}` +
      `<button class="btn" data-act="leave">${T('Liegen lassen')} <kbd>Esc</kbd></button></div>` +
      keyHelp([KH.sel(), KH.close()]);
    $('overlay-box').classList.add('wide', 'setwin');
  };
  openOverlay('', e => {
    const c = e.code, n = stacks().length;
    if (c === 'Escape') return leave();
    if (c === 'Enter') { e.preventDefault(); return swap(); }
    if (isUp(c) || isDown(c)) { e.preventDefault(); sel = sel < 0 ? 0 : clamp(sel + (isUp(c) ? -1 : 1), 0, n - 1); return draw(); }
    const d = digitOf(c, n); if (d) { sel = d - 1; draw(); }
  }, { swap, leave, dbl: a => { if (a[0] === 'b') { sel = Number(a.slice(1)); swap(); } },
    '*': a => { if (a[0] === 'b') { sel = Number(a.slice(1)); draw(); } } }, leave, { reopen: () => openBeltSwap(floorItem), noSpace: true });
  draw();
}

// Offene Tausch-Entscheidungen nacheinander abfragen (nur für Funde unter dem Spieler)
function checkPending() {
  const r = RUN;
  if (!r || r.over || G.screen !== 'game' || G.overlay) return;
  victoryCheck();   // z. B. nach dem Beute-Fenster der Boss-Truhe
  if (G.overlay) return;
  const p = r.player;
  r.pendingSwap = r.pendingSwap.filter(it => r.items.includes(it) && it.x === p.x && it.y === p.y);
  if (!r.pendingSwap.length) return;
  if (r.pendingSwap[0].type !== 'cons' && !bagFull(p)) {   // inzwischen ist Platz frei geworden
    pickupItems();
    r.pendingSwap = [];
    return UI.refresh();
  }
  const fi = r.pendingSwap[0];
  if (fi.type === 'cons') return roomFor(p, 'cons', fi.id) > 0 ? (pickupItems(), UI.refresh()) : openBeltSwap(fi);
  openSwap(fi);
}
UI.checkPending = checkPending;
