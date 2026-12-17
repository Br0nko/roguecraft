'use strict';
// Handwerker (Schmiede-, Verzauber-, Juwelierskunst, Alchemie), Taverne, Angler, Zusatzleiste belegen.
// (Teil der Oberfläche – früher main.js; Reihenfolge in index.html beachten: Code beim Laden nutzt nur Früheres)

// ---------------------------------------------------------------- Handwerker

// Auswahlliste der eigenen Gegenstände (angelegt zuerst); sel = Index in serviceItems()
function serviceItemRows(sel, prefix, extra = () => '', items = serviceItems(), empty = T('Ihr tragt keine Ausrüstung bei Euch.')) {
  const p = RUN.player;
  return items.map((it, i) => {
    const worn = !!wornSlot(p, it);
    // Ohne Tooltip: Einzelheiten stehen im Detailfeld des Fensters (Überfahren zeigt sie dort)
    return `<div class="shop-row ${i === sel ? 'sel' : ''}" data-act="${prefix}${i}" data-cx="${cxKeyOfItem(it)}">` +
      `<span class="row-ic">${itemIcon(it)}</span><span style="color:${RARITIES[it.rarity].color}">${esc(it.name)}</span>` +
      `${worn ? ` <small class="muted">${T('angelegt')}</small>` : ''}${extra(it)}</div>`;
  }).join('') || emptyState(empty);
}

// Gewählten Eintrag per Tastatur sichtbar machen – samt Zwischenüberschriften bzw. Tabellenkopf direkt darüber
// (sonst bleibt beim Hochscrollen die Überschrift über dem obersten Eintrag verdeckt)
const isListHead = e => !!e && (e.matches('.cx-group, .hall-group, .inv-h, .cx-note, .hb-group') || (e.tagName === 'TR' && !!e.querySelector('th')));
function revealRow(el) {
  if (!el) return;
  let head = null;
  for (let h = el.previousElementSibling; isListHead(h); h = h.previousElementSibling) head = h;
  if (head) head.scrollIntoView({ block: 'nearest' });
  el.scrollIntoView({ block: 'nearest' });
}

// Fenster werden komplett neu aufgebaut – vorher die Scrollpositionen (Fenster, Listen) merken, damit ein Klick
// in eine Liste nicht nach oben springt. restore('follow') scrollt zum gewählten Eintrag, restore('reset') lässt Listen oben.
function keepScroll() {
  // auch die Detailspalte und die Auswahl darin (Verzauberungen, Edelsteine) – sonst springt sie bei jedem Klick nach oben
  const SCROLLERS = '.shop-list, .char-body, .svc-detail, .enchant-options, .set-body';
  const box = $('overlay-box'), top = box.scrollTop, lists = [...box.querySelectorAll(SCROLLERS)].map(l => l.scrollTop);
  return mode => {
    box.scrollTop = top;
    if (mode !== 'reset') box.querySelectorAll(SCROLLERS).forEach((l, i) => { if (lists[i] !== undefined) l.scrollTop = lists[i]; });
    const selEl = box.querySelector('.shop-row.sel');
    // Neue Auswahl per Tastatur: Details wieder von oben zeigen
    if (mode === 'follow' || mode === true) box.querySelectorAll('.svc-detail, .enchant-options').forEach(d => { d.scrollTop = 0; });
    if (mode === 'follow' || mode === true) revealRow(selEl);
  };
}

// Fensterinhalt ersetzen und dabei die Scrollpositionen behalten: OV.html = '…'
const OV = {
  set html(h) {
    const restore = keepScroll();
    $('overlay-box').innerHTML = h;
    dedupeKeyHelp();
    restore();
    // per ← → markierter Knopf (buttonNav) bleibt nach dem Neuzeichnen markiert
    const act = G.overlay && G.overlay.btnAct, b = act && $('overlay-box').querySelector(`.ov-btns .btn[data-act="${act}"]`);
    if (b) { b.classList.add('kbd-focus'); moveEnterKbd(b); }
  },
};

// run() eines Dienstes gibt DEFER zurück, wenn erst eine Rückfrage kommt
const DEFER = '__defer';

// Rückfrage vor einer Aktion in einem Dienstfenster; danach öffnet reopen() das Fenster wieder
function confirmThen(title, text, yesLabel, action, reopen) {
  confirmBox(title, text, yesLabel, () => {
    const err = action();
    if (err) UI.error(err);
    UI.refresh(); Save.store();
    reopen();
  }, () => { closeOverlay(); reopen(); });
  return DEFER;
}

const shortGold = need => T`Es fehlen ${need - RUN.player.gold} Gold.`;

// Gemeinsamer Rahmen: zwei Reiter, Liste links, festes Detailfeld rechts (Gegenstand, Vergleich, Grund), Aktionsknopf.
// render(tab, sel, sub) liefert { count, list, detail, label, ok, why, run, help }; onSuccess läuft nach jeder erfolgreichen Aktion.
// ok = false: Knopf ausgegraut, why nennt den Grund (im Detailfeld). Ein Klick wählt eine Zeile aus (wie in allen Listen).
// subNav/subCount: zweite Liste im Detailfeld (Verzauberungen) – → wechselt hinein, ↑ ↓ wählt darin, ← zurück zur Liste
// quote darf eine Funktion sein (wird bei jedem Zeichnen neu ausgewertet).
// run(resume) bekommt resume(): öffnet das Fenster mit demselben Reiter, derselben Auswahl und demselben Fokus wieder
// (nach einer Rückfrage) – so bleibt man nach jeder Aktion beim gewählten Gegenstand.
// tabs darf eine Funktion sein (Beschriftung ändert sich, z. B. „Taschen 5/20“) · extra: { act, key, label, tip, run } – ein
// zusätzlicher Knopf mit eigener Taste (Händler: Plunder verkaufen); run() gibt wie die Aktionen einen Fehlertext oder nichts zurück
// Fenstertitel einer Person: Name und <Rang> (wie im MMO)
const npcTitleHtml = npc => `${esc(npc.name)}${NPC_TYPES[npc.role] && npc.baseName ? ` <small class="npc-rank">&lt;${esc(npcRank(npc))}&gt;</small>` : ''}`;

function serviceWindow(npc, title, quote, tabsIn, render, onSuccess, startTab, extra = null) {
  const tabsNow = () => (typeof tabsIn === 'function' ? tabsIn() : tabsIn);
  let tab = startTab || tabsNow()[0][0], sel = 0, sub = 0, msg = '', focus = 'list';
  const detailOf = v => v.detail + (v.why ? `<div class="tt-why">${esc(v.why)}</div>` : '');
  const dn = detailNav('.svc-detail');   // Beschreibung lesen: Scrollen und Zurück wie in allen Listenfenstern (focus 'detail')
  // follow: Auswahl per Tastatur – Liste zum gewählten Eintrag scrollen; bei Klicks bleibt die Scrollposition
  const draw = (follow = false) => {
    if (focus !== 'detail' && dn.on) dn.off();
    sel = clamp(sel, 0, Math.max(0, render(tab, 0, 0).count - 1));
    const v = render(tab, sel, sub);
    if (focus === 'sub' && !(v.subNav && v.subCount)) focus = 'list';
    // Leere Liste: der Grund steht schon in der Liste – kein zweites Mal im Detailfeld, kein Aktionsknopf, nur Reiter und Schließen
    const empty = !v.count;
    const restore = keepScroll();
    $('overlay-box').innerHTML = `<h2 class="acc" style="--ac:${npc.color}">${title === npc.name ? npcTitleHtml(npc) : esc(title)}</h2><p class="small center npc-quote">${typeof quote === 'function' ? quote() : quote}</p>` +
      `<div class="cx-tabs">${tabStrip(tabsNow(), tab, undefined, true)}</div>` +
      `<div class="inv"><div class="inv-col"><div class="shop-list">${v.list}</div></div><div class="inv-col"><div class="inv-detail svc-detail">${empty ? '' : detailOf(v)}</div></div></div>` +
      `<p class="legacy-msg center down">${esc(msg)}</p>` +
      `<div class="ov-btns"><span class="shop-gold">${T`${RUN.player.gold} Gold`}</span>` +
      (empty ? '' : `<button class="btn primary ${v.ok ? '' : 'disabled'}" data-act="act">${v.label} <kbd>Enter</kbd></button>`) +
      (extra ? `<button class="btn" data-act="${extra.act}"${extra.tip ? ` data-tip="${esc(`<div class="tt-desc">${extra.tip}</div>`)}"` : ''}>${extra.label} <kbd>${keyLabel(extra.key)}</kbd></button>` : '') + `${closeBtn()}</div>` +
      // Hilfezeile: ← → je nach Fenster (Unterauswahl, Seltenheit oder Beschreibung) – v.help nennt die Besonderheit
      keyHelp(empty ? [KH.tab(), KH.close()] : focus === 'detail' ? KH_DETAIL()
        // Enter steht mit dem passenden Verb auf dem Aktionsknopf (herstellen, verzaubern …) – nicht doppelt in der Hilfezeile
        : focus === 'sub' ? [KH.sel(), ['←', T('zurück')], KH.tab(), KH.back()]
        : [KH.sel(), v.help ? [v.cols ? '← →' : '→', v.help] : KH.detail(), KH.tab(), KH.close()]);
    $('overlay-box').classList.add('wide', 'svcwin');
    // Wo die Pfeiltasten gerade wirken: Liste links, die Auswahl im Detailfeld oder die Beschreibung selbst
    const subBox = $('overlay-box').querySelector('.enchant-options');
    if (subBox) subBox.classList.toggle('kbd-focus', focus === 'sub');
    $('overlay-box').querySelector('.svc-detail').classList.toggle('kbd-focus', focus === 'detail');
    $('overlay-box').querySelector('.shop-list').classList.toggle('kbd-blur', focus !== 'list');
    restore(follow);
    // Auswahl im Detailfeld (Verzauberung, Edelstein) immer sichtbar halten – auch weiter unten in der Liste
    const subSel = subBox && subBox.querySelector('.sel-sub');
    if (subSel && focus === 'sub') subSel.scrollIntoView({ block: 'nearest' });
  };
  const act = () => {
    const v = render(tab, sel, sub);
    if (!v.ok) { msg = ''; return draw(); }   // der Grund steht schon im Detailfeld
    const err = v.run(open);
    if (err === DEFER) return;   // eine Rückfrage hat das Fenster übernommen (danach geht es mit open() hier weiter)
    msg = err || '';
    if (!err) { UI.refresh(); Save.store(); }
    if (!err && onSuccess) onSuccess();
    draw();   // Fenster bleibt stehen: gleicher Reiter, gleiche Auswahl
  };
  // Reiterwechsel: jeder Reiter merkt sich seine Auswahl
  const selBy = {};
  const toTab = t => { if (t !== tab) { selBy[tab] = [sel, sub]; [sel, sub] = selBy[t] || [0, 0]; } tab = t; msg = ''; focus = 'list'; draw('reset'); };
  const switchTab = dir => { toTab(cycleTab(tabsNow(), tab, dir)); };
  const onKey = e => {
    const c = e.code;
    const v = render(tab, sel, sub), nav = v.subNav && v.subCount > 0;
    const left = isLeft(c), right = isRight(c);
    const up = isUp(c), down = isDown(c);
    // Beschreibung hat den Fokus: ↑ ↓ scrollen, ← oder Esc zurück (bei Rastern zur letzten Spalte)
    if (focus === 'detail') {
      if (c === 'Tab') { dn.off(); focus = 'list'; }
      else if (dn.key(e)) { if (!dn.on) { focus = 'list'; draw(); } return; }   // ← oder Esc: zurück zur Liste · ↑ ↓: scrollen
    }
    // Esc in der Auswahl rechts (Verzauberungen, Edelsteine): zurück zur Liste statt das Fenster zu schließen
    if (c === 'Escape' && nav && focus === 'sub') { focus = 'list'; msg = ''; return draw(); }
    if (c === 'Escape') return closeOverlay();
    if (nav && focus === 'sub') {
      // subCols: Auswahl als Raster (Edelsteine) – ← → innerhalb der Zeile, ↑ ↓ um eine Zeile; ← in der ersten Spalte zurück zur Liste
      const sc = v.subCols || 1, d = $('overlay-box').querySelector('.svc-detail');
      if (left) { e.preventDefault(); if (sc > 1 && sub % sc) sub--; else focus = 'list'; msg = ''; return draw(); }
      if (right && sc > 1) { e.preventDefault(); if (sub % sc < sc - 1 && sub < v.subCount - 1) sub++; msg = ''; return draw(); }
      if (up || down) {
        e.preventDefault();
        const ns = sub + (up ? -sc : sc);
        // unter der letzten Zeile: Detailfeld ans Ende scrollen (z. B. „Derzeit“ mit dem angelegten Gegenstand)
        if (ns >= v.subCount) { if (d) d.scrollTop = d.scrollHeight; return; }
        if (ns < 0) { if (d) d.scrollTop = 0; return; }
        sub = ns; msg = ''; return draw();
      }
    }
    if (nav && right && focus === 'list') { focus = 'sub'; msg = ''; return draw(); }
    // Raster (Schmiede- und Juwelierskunst: Seltenheiten nebeneinander): ← → wählt die Spalte, ↑ ↓ die Zeile – die Spalte bleibt;
    // → in der letzten Spalte springt in die Beschreibung
    if (v.cols && (left || right)) {
      e.preventDefault();
      if (right && sub >= v.cols - 1) { focus = 'detail'; dn.enter(); return draw(); }
      sub = clamp(sub + (left ? -1 : 1), 0, v.cols - 1); msg = ''; return draw();
    }
    // Ohne Unterauswahl: → in die Beschreibung
    if (right && !nav && focus === 'list') { e.preventDefault(); focus = 'detail'; dn.enter(); return draw(); }
    if (c === 'Tab') { e.preventDefault(); return switchTab(e.shiftKey ? -1 : 1); }
    if (up) { e.preventDefault(); sel--; if (!v.cols) sub = 0; msg = ''; return draw(true); }
    if (down) { e.preventDefault(); sel++; if (!v.cols) sub = 0; msg = ''; return draw(true); }
    if (c === 'Home' || c === 'End') { e.preventDefault(); sel = c === 'Home' ? 0 : 1e9; if (!v.cols) sub = 0; msg = ''; return draw(true); }
    // Ziffern: nur gültige Auswahl (Spalte bzw. Möglichkeit rechts) – sonst hinge die Auswahl außerhalb der Liste
    const n = digitOf(c, 9), max = v.cols || v.subCount || 0;
    if (n && n <= max) { sub = n - 1; if (nav) focus = 'sub'; msg = ''; return draw(); }
    if (c === 'Enter') { e.preventDefault(); act(); }
    if (extra && c === extra.key) { e.preventDefault(); actions[extra.act](); }
  };
  const actions = {
    act, close: closeOverlay,
    ...(extra ? { [extra.act]: () => { const err = extra.run(); msg = err || ''; if (!err) { UI.refresh(); Save.store(); } draw(); } } : {}),
    '*': a => {
      msg = '';
      if (a.startsWith('t:')) return toTab(a.slice(2));
      const cell = /^c(\d+)_(\d+)$/.exec(a);
      if (cell) { sel = Number(cell[1]); sub = Number(cell[2]); }
      else if (a[0] === 'r') { if (sel !== Number(a.slice(1))) sub = 0; sel = Number(a.slice(1)); focus = 'list'; }
      else if (a[0] === 'o') { sub = Number(a.slice(1)); focus = 'sub'; }
      draw();
    },
    // Doppelklick führt aus (wie in allen Listen) – auf einer Zeile mit Auswahl rechts (Verzauberung, Edelstein) erst dort
    dbl: a => {
      if (!/^(c\d+_\d+|o\d+|r\d+)$/.test(a)) return;
      actions['*'](a);
      if (a[0] === 'r' && render(tab, sel, sub).subNav) return;
      act();
    },
  };
  // Öffnen bzw. nach einer Rückfrage (oder Esc aus einem Unterfenster) mit demselben Stand wieder öffnen
  function open() {
    openOverlay('', onKey, actions, undefined, { noSpace: true });
    G.overlay.reopen = open;
    draw('follow');
    Tutorial.win('npc:' + npc.role);
  }
  open();
}

// ---------------------------------------------------------------- Handwerker
// Vier Handwerke in einem Fenster; jede Ansicht (tab, sel, sub) → { count, list, detail, label, ok, why, run … } bekommt
// ihr Handwerk (npc.trades.smith …) mit eigenem Auftragszähler – jeder weitere Auftrag eines Handwerks kostet mehr.
// Schmiedekunst: herstellen (eine Zeile je Platz, drei Seltenheiten nebeneinander) und aufwerten
function smithView(npc) {
  const p = RUN.player;
  return (tab, sel, sub) => {
      if (tab === 'craft') {
        // Eine Zeile je Platz, drei Seltenheiten nebeneinander (1 2 3 bzw. Klick wählt die Seltenheit)
        const slot = SMITH_SLOTS[clamp(sel, 0, SMITH_SLOTS.length - 1)], tier = clamp(sub, 0, CRAFT_TIERS.length - 1);
        const R = RARITIES[CRAFT_TIERS[tier].rarity], price = craftPrice(tier, npc), cur = p.equip[slot];
        const why = p.gold < price ? shortGold(price) : bagFull(p) ? T('Eure Taschen sind voll.') : '';
        return {
          count: SMITH_SLOTS.length,
          list: SMITH_SLOTS.map((s, i) => `<div class="shop-row smith-row ${i === sel ? 'sel' : ''}" data-act="r${i}"><span class="row-ic">${iconSvg(SLOT_ICON[s], '#c8bb9c')}</span>` +
            `<span class="smith-slot">${SLOTS[s].name}</span><span class="smith-tiers">` + CRAFT_TIERS.map((t, k) => {
              const r = RARITIES[t.rarity], pr = craftPrice(k, npc);
              return `<span class="smith-tier ${i === sel && k === tier ? 'on' : ''} ${p.gold < pr ? 'poor' : ''}" data-act="c${i}_${k}" style="--rc:${r.color}">` +
                `<span style="color:${r.color}">${r.name}</span><b>${pr} Gold</b></span>`;
            }).join('') + '</span></div>').join(''),
          detail: `<div class="tt-title" style="color:${R.color}">${SLOTS[slot].name} · ${R.name}</div>` +
            `<div class="tt-desc">${T`Ein zufälliger Gegenstand für diesen Platz, Gegenstandsstufe ${RUN.depth + 1} – passend zu Eurer Klasse.`}</div>` +
            (cur ? `<div class="tt-cmp">${T('Derzeit angelegt:')}</div>${itemTooltip(cur, false)}` : `<div class="tt-cmp">${T('Derzeit nichts angelegt.')}</div>`),
          label: T`Herstellen (${price} Gold)`, ok: !why, why, help: T('Seltenheit wählen'), cols: CRAFT_TIERS.length,
          run: () => smithCraft(npc, slot, tier),
        };
      }
      const items = serviceItems(), it = items[clamp(sel, 0, items.length - 1)];
      const nextR = it && RARITIES[Math.min(4, it.rarity + 1)], price = it ? upgradePrice(it, npc) : 0;
      const why = !it ? T('Ihr tragt keine Ausrüstung bei Euch.') : p.gold < price ? shortGold(price) : '';
      return {
        count: items.length,
        list: serviceItemRows(sel, 'r', x => `<b class="price ${p.gold < upgradePrice(x, npc) ? 'poor' : ''}">${upgradePrice(x, npc)} Gold</b>`),
        detail: !it ? '' : itemTooltip(it, false) + `<div class="tt-cmp">${it.rarity < R_EPIC
          ? T`Aufwerten auf <b style="color:${nextR.color}">${nextR.name}</b>: stärkere Werte und ein weiterer Zusatzwert.`
          : T('Episch: Gegenstandsstufe +3 und alle Werte +15%.')}</div>`,
        label: it ? T`Aufwerten (${price} Gold)` : T('Aufwerten'), ok: !why, why,
        run: () => smithUpgrade(npc, it),
      };
  };
}

// Verzauberkunst: Plätze verzaubern und Zusatzwerte von Gegenständen neu würfeln
function enchanterView(npc) {
  const p = RUN.player;
  return (tab, sel) => {
      if (tab === 'reroll') {
        const items = serviceItems(), it = items[clamp(sel, 0, items.length - 1)];
        const price = it ? rerollPrice(npc, it) : 0;
        const why = !it ? T('Ihr tragt keine Ausrüstung bei Euch.') : !it.affixes.length ? T('Dieser Gegenstand hat keine Zusatzwerte.') : p.gold < price ? shortGold(price) : '';
        return {
          count: items.length,
          list: serviceItemRows(sel, 'r', x => (x.affixes.length ? `<b class="price ${p.gold < rerollPrice(npc, x) ? 'poor' : ''}">${rerollPrice(npc, x)} Gold</b>` : `<b class="price muted">–</b>`)),
          detail: !it ? '' : itemTooltip(it, false) + `<div class="tt-cmp">${it.affixes.length
            ? T('Alle Zusatzwerte werden neu ausgewürfelt – Art und Höhe. Die Grundwerte bleiben.') : T('Dieser Gegenstand hat keine Zusatzwerte.')}</div>`,
          label: it ? T`Neu würfeln (${price} Gold)` : T('Neu würfeln'), ok: !why, why,
          run: () => enchanterReroll(npc, it),
        };
      }
      // Verzaubert wird der Platz (bleibt beim Wechsel der Ausrüstung) – zufällig aus den Verzauberungen des Platzes
      const slot = SLOT_ORDER[clamp(sel, 0, SLOT_ORDER.length - 1)], cur = slotEnchant(slot), price = enchantPrice(slot), rolls = slotRolls('enchRolls', slot);
      const why = p.gold < price ? shortGold(price) : '';
      return {
        count: SLOT_ORDER.length,
        list: SLOT_ORDER.map((s, i) => { const e = slotEnchant(s), pr = enchantPrice(s);
          return `<div class="shop-row ${i === sel ? 'sel' : ''}" data-act="r${i}"><span class="row-ic">${iconSvg(SLOT_ICON[s], e ? ENCHANTS[e].color : '#c8bb9c')}</span>` +
            `<span>${SLOTS[s].name}${e ? ` <span style="color:${ENCHANTS[e].color}">✦ ${esc(ENCHANTS[e].name)}</span>` : ` <small class="muted">${T('leer')}</small>`}</span>` +
            `<b class="price ${p.gold < pr ? 'poor' : ''}">${pr} Gold</b></div>`; }).join(''),
        detail: `<div class="tt-title">${T`Verzauberung: ${SLOTS[slot].name}`}</div>` +
          (cur ? `<div class="tt-line" style="color:${ENCHANTS[cur].color}">✦ ${esc(ENCHANTS[cur].name)}</div><div class="tt-desc">${esc(ENCHANTS[cur].desc)}</div>`
            : `<div class="tt-line muted">${T('Noch nicht verzaubert.')}</div>`) +
          `<div class="tt-desc">${T('Bleibt beim Ausrüstungswechsel. Zufällig – jedes Neu-Würfeln kostet mehr.')}</div>` +
          (rolls ? `<div class="tt-line muted">${T`Bisher ${rolls}× gewürfelt.`}</div>` : '') +
          `<div class="tt-line muted">${T('Alle Verzauberungen je Platz: Kompendium → Verzauberungen.')}</div>`,
        label: cur ? T`Neu würfeln (${price} Gold)` : T`Verzaubern (${price} Gold)`, ok: !why, why,
        run: () => enchanterEnchant(npc, slot),
      };
  };
}

// Was der nächste Rang einer Rezeptur bewirkt („7 → 6 Runden“)
function recipeStep(id) {
  const rk = recipeRank(id), cd = potionCooldown();
  if (id === 'quick') return T`Abklingzeit der Tränke ${cd} → ${Math.max(1, cd - 1)} Runden`;
  if (id === 'vials') return T`Tragelimit ${potionMax()} → ${potionMax() + 1} je Trankart`;
  if (id === 'lasting') return T`Elixier-Dauer ${1 + rk} → ${2 + rk} Ebenen`;
  return '';
}
// Alchemie: Heil-/Manatrank einen Rang höher oder eine Rezeptur lernen
function alchemistView(npc) {
  const p = RUN.player;
  const types = p.cls.res.kind === 'mana' ? ['heal', 'mana'] : ['heal'];
  return (tab, sel) => {
      // Eine Liste: erst die Tränke (Rang), dann die Rezepturen – jeder Auftrag macht den nächsten teurer
      const entries = [...types.map(t => ({ potion: t })), ...Object.keys(RECIPES).map(id => ({ recipe: id }))];
      const e = entries[clamp(sel, 0, entries.length - 1)];
      const info = x => {
        if (x.potion) { const rk = potionRank(x.potion); return { rk, max: POTION_RANK_MAX, price: potionUpgradePrice(x.potion, npc), name: potionName(x.potion), color: ITEMS[x.potion].color, icon: iconSvg(x.potion) }; }
        const R = RECIPES[x.recipe]; return { rk: recipeRank(x.recipe), max: R.max, price: recipePrice(x.recipe, npc), name: R.name, color: '#60d080', icon: iconSvg(R.icon) };
      };
      const row = (x, i) => { const f = info(x), done = f.rk >= f.max;
        return (i === types.length ? `<div class="inv-h">${T('Rezepturen')}</div>` : '') +
          `<div class="shop-row ${i === sel ? 'sel' : ''}" data-act="r${i}"><span class="row-ic">${f.icon}</span>` +
          `<span style="color:${f.color}">${esc(f.name)}</span> <small class="muted">${T`Rang ${f.rk}/${f.max}`}</small>` +
          `<b class="price ${done ? 'muted' : p.gold < f.price ? 'poor' : ''}">${done ? '–' : f.price + ' Gold'}</b></div>`; };
      const f = info(e), maxed = f.rk >= f.max, price = f.price;
      const why = maxed ? (e.potion ? T('Dieser Trank ist bereits vollendet.') : T('Diese Rezeptur beherrscht Ihr bereits vollständig.')) : p.gold < price ? shortGold(price) : '';
      let detail;
      if (e.potion) {
        const type = e.potion, rank = f.rk, now = potionPower(type), next = Math.round(now * (1 + POTION_RANK_BONUS * (rank + 1)) / (1 + POTION_RANK_BONUS * rank));
        const unit = type === 'heal' ? T('Gesundheit') : T('Mana');
        detail = `<div class="tt-title" style="color:${f.color}">${esc(potionName(type))}</div>` +
          `<div class="tt-line">${T`Rang ${rank}/${POTION_RANK_MAX} · wirkt mit ${now} ${unit}`}</div>` +
          (maxed ? '' : `<div class="tt-cmp">${T`Verbessern zu <b>${esc(potionName(type, rank + 1))}</b>:`}</div><div class="up">▲ ${now} → ${next} ${unit} (+${Math.round(POTION_RANK_BONUS * 100)}%)</div>`);
      } else {
        const R = RECIPES[e.recipe], step = recipeStep(e.recipe);
        detail = `<div class="tt-title" style="color:${f.color}">${esc(R.name)}</div><div class="tt-line">${T`Rang ${f.rk}/${f.max}`}</div><div class="tt-desc">${esc(R.desc)}</div>` +
          (maxed || !step ? '' : `<div class="tt-cmp">${T('Nächster Rang:')}</div><div class="up">▲ ${step}</div>`);
      }
      return {
        count: entries.length,
        list: entries.map(row).join(''),
        detail,
        label: maxed ? T('Vollendet') : e.potion ? T`Verbessern (${price} Gold)` : T`Erlernen (${price} Gold)`, ok: !why, why,
        run: () => (e.potion ? alchemistUpgrade(npc, e.potion) : alchemistRecipe(npc, e.recipe)),
      };
  };
}

// Juwelierskunst: Edelsteine je Platz (einsetzen, neu würfeln, aufwerten) · Schmuck in drei Seltenheiten
function jewelerView(npc) {
  const p = RUN.player;
  return (tab, sel, sub) => {
      if (tab === 'craft') {
        const k = clamp(sel, 0, JEWELRY.length - 1), tier = clamp(sub, 0, CRAFT_TIERS.length - 1), J = JEWELRY[k];
        const R = RARITIES[CRAFT_TIERS[tier].rarity], price = craftPrice(tier, npc), cur = p.equip.trinket, focus = J.focus(p);
        const why = p.gold < price ? shortGold(price) : bagFull(p) ? T('Eure Taschen sind voll.') : '';
        return {
          count: JEWELRY.length,
          list: JEWELRY.map((x, i) => `<div class="shop-row smith-row ${i === sel ? 'sel' : ''}" data-act="r${i}"><span class="row-ic">${iconSvg(gearIconId(x.noun[0]), '#c8bb9c')}</span>` +
            `<span class="smith-slot">${nounName(x.noun[0])}</span><span class="smith-tiers">` + CRAFT_TIERS.map((t, j) => {
              const r = RARITIES[t.rarity], pr = craftPrice(j, npc);
              return `<span class="smith-tier ${i === sel && j === tier ? 'on' : ''} ${p.gold < pr ? 'poor' : ''}" data-act="c${i}_${j}" style="--rc:${r.color}">` +
                `<span style="color:${r.color}">${r.name}</span><b>${pr} Gold</b></span>`;
            }).join('') + '</span></div>').join(''),
          detail: `<div class="tt-title" style="color:${R.color}">${nounName(J.noun[0])} · ${R.name}</div>` +
            `<div class="tt-desc">${T`Ein zufälliges Schmuckstück, Gegenstandsstufe ${RUN.depth + 1}.`}</div>` +
            `<div class="tt-affix">${T`Immer dabei: ${esc(AFFIX_INFO[focus][0])}`}${k === 0 ? ` <small class="muted">(${T('Hauptattribut Eurer Klasse')})</small>` : ''}</div>` +
            (cur ? `<div class="tt-cmp">${T('Derzeit angelegt:')}</div>${itemTooltip(cur, false)}` : `<div class="tt-cmp">${T('Derzeit nichts angelegt.')}</div>`),
          label: T`Herstellen (${price} Gold)`, ok: !why, why, help: T('Seltenheit wählen'), cols: CRAFT_TIERS.length,
          run: () => jewelerCraft(npc, k, tier),
        };
      }
      // Edelsteine gehören zum Platz (alle außer der Waffe): einsetzen bzw. neu würfeln (zufällig) oder aufwerten
      const slots = gemSlots(), slot = slots[clamp(sel, 0, slots.length - 1)], g = slotGem(slot);
      const k = g ? clamp(sub, 0, 1) : 0, price = k ? gemUpgradePrice(slot) : socketPrice(slot);
      const why = p.gold < price ? shortGold(price) : '';
      const line = x => `<span style="color:${GEMS[x.id].color}">◈ ${esc(gemName(x))}</span> <small class="muted">${T`Stufe ${x.ilvl}`}</small>`;
      const statsHtml = x => Object.entries(gemStats(x)).map(([s, v]) => `<div class="tt-line">+${esc(statLabel(s === 'spell' ? 'spellpow' : s, v))}</div>`).join('');
      const opts = [[g ? T`Neu würfeln (${socketPrice(slot)} Gold)` : T`Einsetzen (${socketPrice(slot)} Gold)`, T('Ein zufälliger Stein – mit einem oder zwei Werten. Die Gegenstandsstufe des Steins bleibt.')],
        ...(g ? [[T`Aufwerten (${gemUpgradePrice(slot)} Gold)`, T`Gegenstandsstufe ${g.ilvl} → ${g.ilvl + GEM_UP_ILVL}: alle Werte des Steins steigen.`]] : [])];
      const next = g && { ...g, ilvl: g.ilvl + GEM_UP_ILVL };
      return {
        count: slots.length,
        list: slots.map((s, i) => { const x = slotGem(s);
          return `<div class="shop-row ${i === sel ? 'sel' : ''}" data-act="r${i}"><span class="row-ic">${iconSvg(SLOT_ICON[s], x ? GEMS[x.id].color : '#c8bb9c')}</span>` +
            `<span>${SLOTS[s].name} ${x ? line(x) : `<small class="muted">${T('leer')}</small>`}</span></div>`; }).join(''),
        detail: `<div class="tt-title">${T`Edelstein: ${SLOTS[slot].name}`}</div>` +
          (g ? `<div class="tt-line">${line(g)}</div>${statsHtml(g)}` : `<div class="tt-line muted">${T('Noch kein Edelstein.')}</div>`) +
          `<div class="tt-desc">${T('Bleibt beim Ausrüstungswechsel. Jeder Auftrag auf diesem Platz kostet mehr.')}</div>` +
          `<div class="enchant-options">${opts.map(([lbl, d], i) => `<div class="shop-row ${i === k ? 'sel-sub' : ''}" data-act="o${i}"><span><b>${lbl}</b><br><small>${esc(d)}</small></span></div>`).join('')}</div>` +
          (k && next ? `<div class="tt-cmp">${T('Nach dem Aufwerten:')}</div>${statsHtml(next)}` : ''),
        label: opts[k][0], ok: !why, why,
        subNav: true, subCount: opts.length, help: T('Aktion wählen'),
        run: () => (k ? jewelerUpgrade(npc, slot) : jewelerSocket(npc, slot)),
      };
  };
}

// Herstellen: erst die Plätze der Schmiedekunst, darunter der Schmuck (Zeilen fortlaufend nummeriert)
function openArtisan(npc, startTab) {
  const t = npc.trades, smith = smithView(t.smith), ench = enchanterView(t.enchanter), alch = alchemistView(t.alchemist), jewel = jewelerView(t.jeweler);
  const nS = SMITH_SLOTS.length, shift = html => html.replace(/data-act="r(\d+)"/g, (m, i) => `data-act="r${+i + nS}"`)
    .replace(/data-act="c(\d+)_(\d+)"/g, (m, i, k) => `data-act="c${+i + nS}_${k}"`);
  const craft = (sel, sub) => {
    const v = sel < nS ? smith('craft', sel, sub) : jewel('craft', sel - nS, sub);
    return { ...v, count: nS + JEWELRY.length,
      list: smith('craft', sel < nS ? sel : -1, sub).list + `<div class="inv-h">${T('Schmuck')}</div>` + shift(jewel('craft', sel - nS, sub).list) };
  };
  serviceWindow(npc, npc.name, T('„Schmieden, verzaubern, schleifen, brauen – jeder weitere Auftrag eines Handwerks kostet mehr.“'),
    [['craft', T('Herstellen')], ['upgrade', T('Aufwerten')], ['enchant', T('Verzaubern')], ['reroll', T('Neu würfeln')], ['gem', T('Edelsteine')], ['alchemy', T('Alchemie')]],
    (tab, sel, sub) => (tab === 'craft' ? craft(sel, sub) : tab === 'upgrade' ? smith(tab, sel, sub) : tab === 'enchant' || tab === 'reroll' ? ench(tab, sel, sub)
      : tab === 'gem' ? jewel(tab, sel, sub) : alch(tab, sel, sub)),
    null, startTab);
}
UI.openArtisan = openArtisan;

// ---------------------------------------------------------------- Taverne

// Kommt Ihr mit einem befreiten Gefangenen an, fragt der Wirt zuerst, ob er hierbleibt (Belohnung) – danach öffnet die Taverne.
// Behaltet Ihr ihn und werbt trotzdem einen Gefährten an, bleibt er hier und Ihr erhaltet die Belohnung (siehe tavernRecruit).
function enterTavern(npc) {
  const escort = escortHere(npc);
  if (!escort) return openTavern(npc);
  // Fensterwechsel zur Taverne – kein Rücksprung dazwischen
  const stay = () => navigate(() => { closeOverlay(); const err = deliverPrisoner(npc); if (err) UI.error(err); UI.refresh(); Save.store(); openTavern(npc); });
  const keep = () => navigate(() => { closeOverlay(); openTavern(npc); });
  openOverlay(`<div class="ev-icon">${iconSvg('prisoner', escort.color)}</div><h2 class="acc" style="--ac:${npc.color}">${npcTitleHtml(npc)}</h2>` +
    `<p class="center">${T`„Ihr habt ${esc(escort.name)} sicher hergebracht! Soll er hier bei uns bleiben?“`}</p>` +
    `<p class="ev-info small center">${T`Lasst Ihr ihn hier, erhaltet Ihr eine wertvolle Truhe und ${escortXp()} EP. Behaltet Ihr ihn, kämpft er weiter an Eurer Seite.`}</p>` +
    `<div class="ov-btns"><button class="btn primary" data-act="stay">${T('Hierlassen')} <kbd>Enter</kbd></button>` +
    `<button class="btn" data-act="keep">${T('Behalten')} <kbd>Esc</kbd></button></div>` + keyHelp([KH.btn()]),
  e => {
    if (buttonNav(e)) return;
    const n = digitOf(e.code, 2);
    if (n) { e.preventDefault(); return focusButton(n === 1 ? 'stay' : 'keep'); }
    if (e.code === 'Enter') { e.preventDefault(); return stay(); }
    if (e.code === 'Escape') return keep();
  }, { stay, keep }, keep, { noSpace: true });
}

// Taverne: zwei Reihen Karten – Einkehr (Mahlzeit, Spende) und die drei Gefährten.
// Die Beschreibung steht direkt auf der Karte; Klick wählt, Doppelklick, Knopf oder Enter führt aus.
function openTavern(npc, keepSel = 0) {
  const p = RUN.player;
  let sel = keepSel, msg = '';
  const cards = () => {
    const escort = RUN.ally && RUN.ally.escort && RUN.ally.hp > 0 ? RUN.ally : null, near = escort && escortHere(npc);
    const cur = RUN.ally && RUN.ally.hp > 0 ? RUN.ally : null;
    const list = [];
    const meal = mealPrice();
    list.push({ title: T('Mahlzeit & Bett'), color: '#ffd080', icon: iconSvg('heal', '#ffd080'),
      sub: T('Einmal pro Taverne'),
      desc: T('Volle Heilung für Euch und Eure Begleiter, Mana voll, schädliche Effekte weg.'),
      stats: T`Ein Gericht des Hauses (zufällig, ${DISH_FLOORS} Ebenen) · <b>erholt</b>: +${Math.round(RESTED.xp * 100)}% Erfahrung für die nächsten ${RESTED.kills} besiegten Gegner` +
        (!npc.fed && getDish(p) ? `<br><small class="muted">${T`Ersetzt ${T(DISHES[getDish(p)].name)}.`}</small>` : ''),
      note: !npc.fed && p.gold < meal ? shortGold(meal) : '', warn: !npc.fed && p.gold < meal,
      label: npc.fed ? T('Bereits eingekehrt') : T`Einkehren (${meal} Gold)`, ok: !npc.fed && p.gold >= meal,
      run: () => tavernMeal(npc), group: 'rest' });
    // Spende an die Fraktion der Zone: Ruf (Goldsenke)
    const fac = zoneFaction(), don = 20 + 10 * RUN.depth;
    const lo = REP_LEVELS[repLevel(fac)][0], nx = repNext(fac);
    if (fac) list.push({ title: T(FACTIONS[fac]), sub: T`Ruf: ${repName(fac)}`, color: '#7fc8ff', icon: iconSvg('crest', '#7fc8ff'),
      desc: T`Spendet Gold: +${REP_DONATE} Ruf. Jede Rufstufe senkt die Preise in dieser Zone um ${Math.round(REP_DISCOUNT * 100)}%.`,
      stats: nx ? bar(repOf(fac) - lo, nx[0] - lo, 'small rep', T`${repOf(fac)}/${nx[0]} – nächste Stufe: ${T(nx[1])}`, '#7fc8ff') : bar(1, 1, 'small rep', T('höchste Stufe'), '#7fc8ff'),
      note: nx && p.gold < don ? shortGold(don) : '', warn: !!nx && p.gold < don, label: nx ? T`Spenden (${don} Gold)` : T('Höchste Stufe'), ok: !!nx && p.gold >= don,
      run: () => { p.gold -= don; gainRep(fac, REP_DONATE); return null; }, group: 'rest' });
    const price = recruitPrice();
    for (const type of Object.keys(COMPANIONS)) {
      const C = COMPANIONS[type], st = companionStats(type);
      // Wer jetzt mitkommt: ein hergebrachter Gefangener bleibt hier (mit Belohnung), ein anderer Begleiter zieht weiter
      const swap = near ? T`${esc(escort.name)} bleibt dann hier – Ihr erhaltet die Belohnung.` : cur ? T`${esc(cur.name)} würde Euch dafür verlassen.` : '';
      const blocked = pactOn('ancestors') ? T('Niemand will sich Euch anschließen (Ahnenruf).') : '';
      const note = npc.recruited ? '' : blocked || (p.gold < price ? shortGold(price) : swap);
      list.push({ title: C.name, sub: C.role, color: C.color, icon: iconSvg(CLASS_ICON[type === 'tank' ? 'warrior' : type === 'dps' ? 'mage' : 'priest'], C.color),
        desc: `${esc(C.desc)} <span class="muted">${esc(C.gear)}</span>`, stats: T`${st.maxHp} Gesundheit · ${st.atk[0]}–${st.atk[1]} Schaden · ${st.armor} Rüstung` + (type === 'heal' ? ' · ' + T`Heilt um ${st.heal} Gesundheit` : ''),
        note, warn: !npc.recruited && (!!blocked || p.gold < price || (!!cur && !near)),
        label: npc.recruited ? T('Niemand mehr da') : T`Anwerben (${price} Gold)`, ok: !npc.recruited && !blocked && p.gold >= price,
        run: () => (Settings.confirm && cur
          ? confirmThen(near ? T('Gefangenen hierlassen?') : T('Begleiter ersetzen?'),
            near ? T`${escort.name} bleibt in der Taverne – Ihr erhaltet die Belohnung, und ${C.name} schließt sich Euch an.` : T`${cur.name} verlässt Euch, wenn ${C.name} sich anschließt.`,
            T('Anwerben'), () => tavernRecruit(npc, type), () => openTavern(npc, sel))
          : tavernRecruit(npc, type)) });
    }
    return list;
  };
  const act = i => {
    const c = cards()[i];
    if (!c) return;
    sel = i;
    if (!c.ok) { msg = ''; return draw(); }   // der Grund steht schon auf der Karte
    const err = c.run();
    if (err === DEFER) return;   // eine Rückfrage hat das Fenster übernommen
    msg = err || '';
    if (!err) { UI.refresh(); Save.store(); }
    draw();
  };
  const draw = () => {
    const list = cards(), escort = RUN.ally && RUN.ally.escort && RUN.ally.hp > 0 ? RUN.ally : null;
    sel = clamp(sel, 0, list.length - 1);
    const card = (c, i) => `<div class="tav-card ${i === sel ? 'sel' : ''} ${c.ok ? '' : 'done'}" data-act="c${i}" style="--cc:${c.color}">` +
      `<div class="tav-head"><span class="tav-ic">${c.icon}</span><div><div class="tav-title" style="color:${c.color}">${esc(c.title)}</div>` +
      (c.sub ? `<div class="tav-sub">${esc(c.sub)}</div>` : '') + `</div><span class="tav-kind"><span class="k">${i + 1}</span></span></div>` +
      `<div class="tav-desc">${c.desc}</div>${c.stats ? `<div class="tav-stats">${c.stats}</div>` : ''}` +
      `<div class="tav-note ${c.warn ? 'down' : 'muted'}">${c.note}</div>` +
      `<button class="btn ${c.ok ? 'primary' : 'disabled'}" data-act="do${i}">${c.label}${i === sel && c.ok ? ' <kbd>Enter</kbd>' : ''}</button></div>`;
    // Gefangener dabei, aber zu weit weg: kurzer Hinweis (die Abfrage kommt, sobald er nah genug ist)
    const far = escort && !escortHere(npc) ? `<p class="small center down">${T`${esc(escort.name)} ist zu weit weg – bringt ihn bis auf ${ESCORT_RANGE} Felder an die Taverne heran.`}</p>` : '';
    const restore = keepScroll();
    $('overlay-box').innerHTML = `<h2 class="acc" style="--ac:${npc.color}">${npcTitleHtml(npc)}</h2>` +
      `<p class="small center npc-quote">${T('„Setzt Euch, Reisender! Ein warmes Mahl, ein weiches Bett – und vielleicht findet Ihr hier sogar Gefährten.“')}</p>` + far +
      `<div class="set-body tav-body">` + [['rest', T('Einkehr')], ['comp', T('Gefährten')]].map(([g, name]) => {
        const xs = list.map((c, i) => [c, i]).filter(([c]) => (c.group || 'comp') === g);
        return xs.length ? `<div class="inv-h">${name}</div><div class="tav-row" style="--n:${xs.length}">${xs.map(([c, i]) => card(c, i)).join('')}</div>` : '';
      }).join('') + `</div>` +
      `<p class="legacy-msg center down">${esc(msg)}</p>` +
      `<div class="ov-btns"><span class="shop-gold">${T`${p.gold} Gold`}</span>${closeBtn()}</div>` +
      keyHelp([KH.grid(), KH.close()]);   // die Ziffern stehen auf den Karten
    $('overlay-box').classList.add('wide', 'tavwin');
    restore();
  };
  // Tastatur: die gewählte Karte in den sichtbaren Bereich holen
  const kdraw = () => { msg = ''; draw(); revealRow($('overlay-box').querySelector('.tav-card.sel')); };
  openOverlay('', e => {
    const c = e.code, n = cards().length, d = digitOf(c, 9);
    if (c === 'Escape') return closeOverlay();
    if (d && d <= n) { sel = d - 1; return kdraw(); }
    if (isLeft(c)) { e.preventDefault(); sel = (sel + n - 1) % n; return kdraw(); }
    if (isRight(c)) { e.preventDefault(); sel = (sel + 1) % n; return kdraw(); }
    // ↑ ↓ wechseln die Reihe (Einkehr / Gefährten) und behalten die Spalte, so weit es geht
    if (isUp(c) || isDown(c)) {
      e.preventDefault();
      const nr = cards().filter(x => x.group === 'rest').length;
      if (nr && nr < n) sel = sel < nr ? nr + Math.min(sel, n - nr - 1) : Math.min(sel - nr, nr - 1);
      return kdraw();
    }
    if (c === 'Enter') { e.preventDefault(); act(sel); }
  }, {
    close: closeOverlay,
    dbl: a => { if (/^c\d+$/.test(a)) act(Number(a.slice(1))); },
    '*': a => {
      if (/^do\d+$/.test(a)) return act(Number(a.slice(2)));
      if (/^c\d+$/.test(a)) { sel = Number(a.slice(1)); msg = ''; draw(); }
    },
  }, undefined, { noSpace: true, reopen: () => openTavern(npc, sel) });
  draw();
  Tutorial.win('npc:tavern');
}
UI.openTavern = enterTavern;

// ---------------------------------------------------------------- Fischer
// Teich mit Truhen (Holz → Prunk): Anzahl und Chance je Art, ein Knopf zum Angeln – jeder Wurf kostet mehr
function openFisher(npc) {
  const p = RUN.player;
  let msg = '';
  const cast = () => {
    const err = fisherCast(npc);
    msg = err || '';
    if (!err) { UI.refresh(); Save.store(); }
    if (RUN.over) return closeOverlay();
    draw();
  };
  const draw = () => {
    const price = fisherPrice(npc), left = npc.pool.length, total = FISHER_POOL.reduce((a, b) => a + b, 0);
    const why = !left ? T('Der Teich ist leergefischt.') : p.gold < price ? shortGold(price) : '';
    const row = (n, tier) => {
      const C = CHESTS[tier], have = npc.pool.filter(t => t === tier).length, pct = Math.round(fisherChance(npc, tier) * 1000) / 10;
      return `<div class="fish-row ${have ? '' : 'gone'}" style="--cc:${C.color}"><span class="fish-ic">■</span><span class="fish-name">${esc(C.name)}</span>` +
        `<span class="muted">${have}/${n}</span><span class="fish-bar"><i style="width:${pct}%"></i></span><b>${fmtNum(pct, pct % 1 ? 1 : 0)}%</b></div>`;
    };
    const lost = fisherLeftovers(npc);
    $('overlay-box').innerHTML = `<h2 class="acc" style="--ac:${npc.color}">${npcTitleHtml(npc)}</h2>` +
      `<p class="small center npc-quote">${T('„Was beißt heute an? Jeder Wurf kostet mehr – aber die dicken Fische bleiben bis zuletzt im Teich.“')}</p>` +
      `<div class="fish-pool"><div class="inv-h">${T`Im Teich: ${left}/${total} Truhen`}</div>${FISHER_POOL.map(row).join('')}</div>` +
      (npc.last !== undefined ? `<p class="small center">${T('Letzter Fang:')} <b style="color:${CHESTS[npc.last].color}">${esc(CHESTS[npc.last].name)}</b></p>` : '') +
      (bagFull(p) && left ? `<p class="small center down">${T('Eure Taschen sind voll – Gefangenes bleibt neben Euch liegen.')}</p>` : '') +
      (lost ? `<p class="small center gold">${lost === 1 ? T('Am Steg liegt noch 1 Gegenstand.') : T`Am Steg liegen noch ${lost} Gegenstände.`}</p>` : '') +
      (why ? `<div class="tt-why small center">${esc(why)}</div>` : '') +
      `<p class="legacy-msg center down">${esc(msg)}</p>` +
      `<div class="ov-btns"><span class="shop-gold">${T`${p.gold} Gold`}</span>` +
      `<button class="btn primary ${why ? 'disabled' : ''}" data-act="cast">${left ? T`Angeln (${price} Gold)` : T('Leergefischt')} <kbd>Enter</kbd></button>${closeBtn()}</div>` +
      keyHelp([KH.btn(), KH.close()]);   // Enter und Esc stehen auf den Knöpfen
    $('overlay-box').classList.add('narrow');
  };
  openOverlay('', e => {
    if (e.code === 'Escape') return closeOverlay();
    if (e.code === 'Enter') { e.preventDefault(); cast(); }
  }, { close: closeOverlay, cast }, undefined, { noSpace: true, reopen: () => openFisher(npc) });
  draw();
  Tutorial.win('npc:fisher');
}
UI.openFisher = openFisher;

// ---------------------------------------------------------------- Zusatzleiste belegen

function hotbarLabel(s) {
  const p = RUN.player;
  if (s.kind === 'ability') return { name: ABILITIES[s.id].name, color: p.cls.color, info: ABILITIES[s.id].level > p.level ? T`Benötigt Stufe ${ABILITIES[s.id].level}` : T('Fähigkeit') };
  if (s.kind === 'potion') return { name: potionName(s.id), color: ITEMS[s.id].color, info: `×${p.potions[s.id]}` };
  const c = CONSUMABLES[s.id];
  return { name: c.name, color: c.color, info: c.keep ? (consWait(p, s.id) ? T`Wieder bereit auf Ebene ${p.consReady[s.id]}` : T('Bereit')) : `×${p.consumables[s.id] || 0}` };
}

function openHotbarAssign(i) {
  const p = RUN.player, opts = hotbarOptions(p), cur = p.hotbar[i];
  const set = s => { p.hotbar[i] = s; closeOverlay(); };
  const rows = opts.map((s, k) => {
    const l = hotbarLabel(s);
    return `<div class="shop-row ${sameSlot(s, cur) ? 'sel' : ''}" data-act="o${k}"${tipAttr(slotTooltip(s))}><span class="k">${k < 9 ? k + 1 : ''}</span>` +
      `<div><span style="color:${l.color}">${esc(l.name)}</span> <small class="muted">${l.info}</small></div></div>`;
  }).join('');
  openOverlay(`<h2>${T`Feld ⇧${i + 1} belegen`}</h2><div class="shop-list hb-list set-body">${rows}</div>` +
    `<div class="ov-btns">${cur ? `<button class="btn" data-act="clear">${T('Feld leeren')} <kbd>X</kbd></button>` : ''}${closeBtn()}</div>` +
    // Hinweis über der Hilfezeile (die steht in jedem Fenster ganz unten)
    keyHelp([KH.sel(), ['Enter', T('belegen')], KH.close()]),
  e => {
    if (e.code === 'Escape') return closeOverlay();
    if (cur && (e.code === 'KeyX' || e.code === 'Delete')) return set(null);   // X: auch Ⓧ am Gamepad
    // ↑ ↓ markieren (mit Tooltip), Enter belegt – auch Einträge jenseits der 9 sind so erreichbar
    if (e.code === 'Home' || e.code === 'End') { e.preventDefault(); return mark(e.code === 'Home' ? 0 : opts.length - 1); }
    if (isUp(e.code) || isDown(e.code)) {
      e.preventDefault();
      mark(sel + (isUp(e.code) ? -1 : 1));
      return;
    }
    if (e.code === 'Enter' && opts[sel]) { e.preventDefault(); return set(opts[sel]); }
    const m = digitOf(e.code, 9);
    if (m && opts[m - 1]) { e.preventDefault(); mark(m - 1); }
  }, { close: closeOverlay, clear: () => set(null),
    // Klick wählt, Doppelklick belegt (wie in allen Listen)
    dbl: a => { if (a[0] === 'o') set(opts[Number(a.slice(1))]); },
    '*': a => { if (a[0] === 'o') mark(Number(a.slice(1))); } }, undefined, { reopen: () => openHotbarAssign(i) });   // Rückkehr aus dem Kompendium (K)
  $('overlay-box').classList.add('setwin', 'narrow');   // feste Größe, die Liste scrollt
  Tutorial.win('hotbar');
  let sel = Math.max(0, opts.findIndex(s => sameSlot(s, cur)));
  const mark = k => {
    sel = clamp(k, 0, opts.length - 1);
    const rowsEl = [...$('overlay-box').querySelectorAll('.hb-list .shop-row')];
    rowsEl.forEach((r, n) => r.classList.toggle('sel', n === sel));
    if (rowsEl[sel]) { revealRow(rowsEl[sel]); showTip(rowsEl[sel]); }
  };
  if (opts.length) mark(sel);   // Enter belegt, was sichtbar markiert ist (auch bei einem leeren Feld)
}
UI.openHotbarAssign = openHotbarAssign;
