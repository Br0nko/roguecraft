'use strict';
// Handbuch und das gemeinsame Listenfenster (groupedListWindow), Log-Fenster, Spielmenü.
// (Teil der Oberfläche – früher main.js; Reihenfolge in index.html beachten: Code beim Laden nutzt nur Früheres)

// ---------------------------------------------------------------- Handbuch
// Eigenes Fenster mit zwei Reitern: Spielmechanik (die gesammelten Tutorial-Hinweise aus GUIDE, Unerlebtes als „???“)
// und Legende (alle Kartensymbole). Links die Liste, rechts Beschreibung und Bild. Aufbau wie das Kompendium.
const GUIDE_TABS = [['mech', 'Spielmechanik'], ['legend', 'Legende']];
const gdCollapsed = new Set();
// ⇧+Z in Handbuch und Kompendium: sind alle Gruppen des Reiters offen, alle zuklappen – sonst alle öffnen
function toggleGroups(set, tab, rows) {
  const keys = rows.filter(r => r.head).map(r => tab + ':' + r.head);
  if (keys.some(k => set.has(k))) keys.forEach(k => set.delete(k)); else keys.forEach(k => set.add(k));
}
// Gruppenüberschrift eines Eintrags (bzw. die Überschrift selbst)
const headOf = (rows, r) => { if (!r || r.head) return r || null; let h = null; for (const x of rows) { if (x.head) h = x; if (x === r) return h; } return null; };
// Taste Z (Handbuch, Kompendium): klappt nur die Gruppe des gewählten Eintrags – die Auswahl springt dann auf die Überschrift,
// die selbst wählbar ist (Enter bzw. Z klappt sie wieder auf). ⇧+Z: alle Gruppen des Reiters. Gibt die neue Auswahl zurück.
// Taste Z nach dem Zeichen, nicht nach der Position: auf QWERTZ liegt an der Z-Position (KeyZ) das Y
const isZKey = e => (e.key && e.key.length === 1 ? e.key.toLowerCase() === 'z' : e.code === 'KeyZ');   // Zeichen (Tastaturlayout) – das Gamepad schickt key = code
function toggleGroupKey(e, set, tab, rows, items, sel) {
  const cur = items()[sel];
  if (e.shiftKey) { toggleGroups(set, tab, rows); return Math.max(0, items().indexOf(cur), items().indexOf(headOf(rows, cur))); }
  const head = headOf(rows, cur);
  if (!head) return sel;
  const g = tab + ':' + head.head;
  if (set.has(g)) set.delete(g); else set.add(g);
  const i = items().indexOf(set.has(g) ? head : cur);
  return Math.max(0, i);
}
// Detail einer Gruppenüberschrift: Name, Fortschritt, auf/zu
const groupDetail = (head, closed, progress) => `<div class="tt-title">${esc(head.head)}</div>${progress ? `<div class="tt-line">${progress}</div>` : ''}` +
  `<div class="tt-line muted">${closed ? T('Eingeklappt – Enter oder Z klappt auf.') : T('Enter oder Z klappt zu.')}</div>`;

function guideRows(tab) {
  const rows = [];
  if (tab === 'mech') {
    for (const grp of GUIDE_GROUPS) {
      rows.push({ head: T(grp) });
      for (const g of GUIDE.filter(x => x.group === grp))
        rows.push({ key: g.id, label: T(g.name), icon: guideIcon(g), found: Tutorial.found.has(g.id), hint: typeof g.hint === 'function' ? g.hint() : g.hint ? T(g.hint) : '', detail: () => guideDetail(g) });
    }
  } else {
    legendGroups().forEach(([title, list]) => {
      rows.push({ head: title });
      list.forEach(([sym, text, extra, id]) => rows.push({ key: 'sym:' + id, label: text.replace(/<[^>]+>/g, ''), icon: `<span class="gd-lsym">${sym}</span>`,
        found: Tutorial.legend.has(id), hint: T('Erscheint, sobald Ihr dieses Zeichen auf der Karte seht.'), detail: () => legendDetail(sym, text, extra, title, id) }));
    });
  }
  return rows;
}

function guideDetail(g) {
  return `<div class="gd-detail"><div class="gd-title"><span class="gd-ic">${guideIcon(g)}</span><div><div class="tt-title">${T(g.name)}</div>` +
    `<div class="muted small">${T(g.group)}</div></div></div>` + (g.scene ? g.scene() : '') +
    // Absätze; ein Array im Text wird zur Aufzählung (Zonen, Räume, Tasten …)
    g.body().map(p => (Array.isArray(p) ? `<ul class="gd-list">${p.map(li => `<li>${li}</li>`).join('')}</ul>` : `<p>${p}</p>`)).join('') + '</div>';
}

function legendDetail(sym, text, extra, group, id) {
  // Kurzer Titel (vor „ – “, „: “ bzw. „ (“), der volle Text darunter – so bleibt der Kopf einzeilig und das Bild an derselben Stelle
  const title = text.split(/ – |: | \(/)[0], rest = title === text ? [] : [text.slice(title.length).replace(/^ – |^: /, '').replace(/^ \(/, '(')];
  // Bild: das Symbol groß und darunter in einem kleinen Raum neben Euch. Jedes Zeichen bekommt eine gleich breite
  // Zelle, die Wände wachsen mit – auch Einträge mit mehreren Zeichen (Truhen, Ausrüstung) bleiben bündig.
  const glyphs = sym.match(/<b[^>]*>.*?<\/b>/g) || [sym];
  const cell = (html, cls = '') => `<span class="gd-c ${cls}">${html}</span>`;
  const wall = n => Array.from({ length: n }, () => cell('<i style="color:#8a6a44">#</i>')).join('');
  // „Ihr“ selbst: nur ein @ im Raum (sonst stünde neben Euch ein zweites)
  const shown = id === 'you' ? [] : glyphs.map(g => cell(g, 'gd-hl'));
  const floor = cell('<i style="color:#6a5a48">·</i>'), w = shown.length + 7;
  const room = `<div class="gd-room">` +
    `<div>${wall(w)}</div>` +
    `<div>${wall(1)}${floor}${cell('<b style="color:#fff">@</b>', id === 'you' ? 'gd-hl' : '')}${floor}${floor}${shown.join('')}${floor}${floor}${wall(1)}</div>` +
    `<div>${wall(w)}</div></div>`;
  return `<div class="gd-detail"><div class="gd-title"><div><div class="tt-title">${title}</div><div class="muted small">${esc(group)}</div></div></div>` +
    `<div class="gd-pic"><span class="gd-sym">${sym}</span>${room}</div>` +
    (rest.length ? `<p>${rest.join(' – ')}</p>` : '') + (extra ? `<p>${extra}</p>` : '') +
    // Verweis nur bei der Beute: einzelne Gegenstände und ihre Werte stehen im Kompendium
    (group === T('Beute') ? `<p class="small muted">${T('Einzelne Gegenstände und ihre Werte findet Ihr im Kompendium.')}</p>` : '') + '</div>';
}

// Verweise zwischen Kompendium (Reiter „Welt“) und Handbuch: Art des Kompendium-Eintrags → Handbuch-Eintrag
const CX_GUIDE = { event: 'events', trap: 'traps', quest: 'quest', mod: 'modifier', diff: 'difficulty2', elite: 'elite', pet: 'companions' };
// Kompendium-Schlüssel → Handbuch-Eintrag (nur, wenn dort schon freigeschaltet)
function cx2guide(key) {
  if (!key) return null;
  const [kind, id] = key.split(':');
  const g = kind === 'npc' ? 'npc_' + id : CX_GUIDE[kind];
  return g && guideById(g) && Tutorial.found.has(g) ? g : null;
}
// Handbuch-Eintrag → erster bereits entdeckter passender Kompendium-Eintrag (sonst null)
function guide2cx(id) {
  const kind = id.startsWith('npc_') || id === 'npcs' ? 'npc' : Object.keys(CX_GUIDE).find(k => CX_GUIDE[k] === id);
  if (!kind) return null;
  const want = id.startsWith('npc_') ? 'npc:' + id.slice(4) : null;
  const r = codexEntries('world').find(x => x.key && x.found && (want ? x.key === want : x.key.startsWith(kind + ':')));
  return r ? r.key : null;
}

// Gemeinsames Fenster für Handbuch und Kompendium: Reiter mit Zähler, Suche, aufklappbare Gruppen, Liste links, Beschreibung
// rechts, Verweis ins jeweils andere Fenster. cfg:
//   title, tabs ([[id, Name]]), tab, key (Eintrag, der gleich gewählt wird), collapsed (Set der zugeklappten Gruppen),
//   rows(id) → Zeilen ({ head } bzw. { key, label, icon|glyph, color, count, found, hint, detail(), uncounted }),
//   isNew(r), seen(r) (Neu-Markierung entfernen), foundFilter (Knopf „Nur Entdecktes“ [N]), invClass,
//   crossLink(cur, tab) → { act, label } | null, onCross(act) (öffnet das andere Fenster), isClose(e), flags (für G.overlay),
//   reopen(tab, key)
function groupedListWindow(cfg) {
  let tab = cfg.tab, sel = 0, rows = [], query = '', onlyFound = false, searching = false;
  const { collapsed, isNew } = cfg;
  const dn = detailNav('.cx-detail');   // → Beschreibung lesen (↑ ↓ scrollen), ← zurück
  // Sichtbare Zeilen: Filter (Suche, nur Entdecktes) und eingeklappte Gruppen; Gruppen ohne Treffer entfallen
  const visible = () => {
    const out = [];
    let head = null, open = true, pushed = null;
    const q = query.trim().toLowerCase();
    for (const r of rows) {
      if (r.head) { head = r; open = q || !collapsed.has(tab + ':' + r.head); continue; }
      if (onlyFound && !r.found) continue;
      if (q && !(r.found && r.label.toLowerCase().includes(q))) continue;
      if (pushed !== head) { out.push(head); pushed = head; }   // Überschrift einmal, vor dem ersten sichtbaren Eintrag
      if (open) out.push(r);
    }
    return out;
  };
  // Wählbar sind Einträge und Gruppenüberschriften (Tastatur: Gruppen einzeln auf- und zuklappen)
  const items = () => visible();
  const first = () => Math.max(0, items().findIndex(r => !r.head));
  const rowCache = {}, rowsOf = id => (rowCache[id] ||= cfg.rows(id));   // je Reiter einmal (die Welt steht still, solange es offen ist)
  const load = () => { rows = rowsOf(tab); sel = clamp(sel, 0, Math.max(0, items().length - 1)); };
  // Fortschritt einer Gruppe: entdeckte von zählbaren Einträgen
  const groupProgress = head => {
    const i = rows.indexOf(head), xs = [];
    for (let k = i + 1; k < rows.length && !rows[k].head; k++) if (!rows[k].uncounted) xs.push(rows[k]);
    return xs.length ? `<small class="muted">${xs.filter(r => r.found).length}/${xs.length}</small>` : '';
  };
  // mode: 'follow' = Tastatur, zum Eintrag scrollen · 'reset' = neuer Reiter · sonst Scrollposition behalten
  const draw = mode => {
    const vis = visible(), cur = vis[sel];
    let k = -1;
    // Unentdecktes: Symbol abgedunkelt, Name als „???“ – so sieht man, welche Art noch fehlt
    const listHtml = vis.map(r => {
      k++;
      if (r.head) {
        const closed = !query && collapsed.has(tab + ':' + r.head);
        return `<div class="cx-group ${k === sel ? 'sel' : ''}" data-act="g:${esc(r.head)}">${closed ? '▸' : '▾'} ${esc(r.head)} ${groupProgress(r)}</div>` +
          (r.note && !closed ? `<div class="cx-note">${esc(r.note)}</div>` : '');
      }
      const glyph = r.icon ? `<span class="row-ic">${r.icon}</span>` : r.glyph ? `<b class="row-gl" style="color:${r.color}">${esc(r.glyph)}</b> ` : '';
      const label = r.found ? `${glyph}<span${r.color ? ` style="color:${r.color}"` : ''}>${esc(r.label)}</span>` : `<span class="unknown">${glyph}</span><span class="muted">???</span>`;
      const count = r.found && r.count ? `<small class="cx-count">×${r.count}</small>` : '';
      return `<div class="shop-row ${k === sel ? 'sel' : ''}" data-act="r${k}">${label}${isNew(r) ? '<i class="cx-new"></i>' : ''}${count}</div>`;
    }).join('') || emptyState(T('Keine Treffer.'));
    // Zähler und Neu-Markierung je Reiter (reine Nachschlage-Reiter ohne Zähler)
    const tabHtml = tabStrip(cfg.tabs, tab, id => {
      const all = rowsOf(id).filter(r => !r.head && !r.uncounted);
      const known = all.filter(r => r.found).length, fresh = all.some(isNew);
      return (all.length ? ` <small>${known}/${all.length}</small>` : '') + (fresh ? '<i class="cx-new"></i>' : '');
    });
    const cross = cur && cur.found && cfg.crossLink(cur, tab);
    const detail = (!cur ? '' : cur.head ? groupDetail(cur, collapsed.has(tab + ':' + cur.head), groupProgress(cur)) : cur.found ? cur.detail()
      : `<div class="tt-title muted">???</div>${emptyState(T('Noch nicht entdeckt.'))}${cur.hint ? `<div class="tt-desc">${esc(cur.hint)}</div>` : ''}`);
    const restore = keepScroll();
    // Fokus im Suchfeld vor dem Neuzeichnen merken: das Ersetzen des alten Felds löst blur aus (searching = false),
    // sonst verlöre das Feld nach jedem Tastendruck den Fokus
    const typing = searching, caret = typing && $('cx-search') ? $('cx-search').selectionStart : null;
    $('overlay-box').innerHTML = `<h2>${cfg.title}</h2>` +
      `<div class="cx-tabs">${tabHtml}</div>` +
      `<div class="cx-filter"><input id="cx-search" type="search" placeholder="${esc(T('Suchen …'))}" value="${esc(query)}" autocomplete="off">` +
      (cfg.foundFilter ? `<button class="race ${onlyFound ? 'sel' : ''}" data-act="onlyfound">${onlyFound ? '✓ ' : ''}${T('Nur Entdecktes')} <kbd>N</kbd></button>` : '') + '</div>' +
      `<div class="${cfg.invClass || 'inv'}"><div class="inv-col"><div class="shop-list cx-scroll">${listHtml}</div></div>` +
      `<div class="inv-col"><div class="inv-detail cx-detail">${detail}</div></div></div>` +
      `<div class="ov-btns">${cross ? `<button class="btn primary cx-cross" data-act="${cross.act}">${cross.label} <kbd>Enter</kbd></button>` : ''}${closeBtn()}</div>` +
      keyHelp([KH.sel(), KH.detail(), ['F', T('suchen')], ['Z', T('klappen')], ['⇧+Z', T('alle')], KH.tab(), KH.close()], KH_DETAIL());
    // Feste Fenstergröße für alle Reiter; Liste und Details scrollen in sich
    $('overlay-box').classList.add('wide', 'svcwin', 'cxwin');
    restore(mode);
    dn.mark();
    const input = $('cx-search');
    input.oninput = () => { query = input.value; sel = 0; draw('reset'); };
    input.onfocus = () => { searching = true; };
    input.onblur = () => { if (input.isConnected) searching = false; };
    if (typing) {
      searching = true;
      input.focus();
      const at = caret === null ? input.value.length : Math.min(caret, input.value.length);
      input.setSelectionRange(at, at);
    }
    // Angesehen: die Neu-Markierung verschwindet (in der Liste beim nächsten Zeichnen)
    if (cur && isNew(cur)) cfg.seen(cur);
  };
  // Jeder Reiter merkt sich seine Auswahl (wie Händler und Dienstfenster)
  const selBy = {};
  const setTab = id => {
    selBy[tab] = sel; tab = id; sel = selBy[id] !== undefined ? selBy[id] : 0; dn.off(); load(); if (selBy[id] === undefined) sel = first();
    draw('reset'); revealRow($('overlay-box').querySelector('.cx-scroll .sel'));
  };
  // „Nur Entdecktes“ (Taste N oder Klick): die Auswahl bleibt beim selben Eintrag, falls er sichtbar bleibt
  const toggleFound = () => { const cur = items()[sel]; onlyFound = !onlyFound; sel = Math.max(0, items().indexOf(cur)); draw('follow'); };
  openOverlay('', e => {
    const c = e.code;
    // Im Suchfeld: tippen; ↑ ↓ wählen weiter Einträge, Enter/Esc verlassen das Feld
    if (e.target && e.target.id === 'cx-search') {
      if (c === 'Escape' || c === 'Enter') { e.preventDefault(); searching = false; e.target.blur(); return; }
      if (c !== 'ArrowUp' && c !== 'ArrowDown') return;
    }
    if (dn.key(e)) return;
    if (cfg.isClose(e)) { e.preventDefault(); return closeOverlay(); }
    if (c === 'KeyF') { e.preventDefault(); searching = true; return draw(); }
    if (c === 'KeyN' && cfg.foundFilter) return toggleFound();
    if (c === 'Tab') { e.preventDefault(); return setTab(cycleTab(cfg.tabs, tab, e.shiftKey ? -1 : 1)); }
    if (isUp(c)) { e.preventDefault(); sel = Math.max(0, sel - 1); return draw('follow'); }
    if (isDown(c)) { e.preventDefault(); sel = Math.min(items().length - 1, sel + 1); return draw('follow'); }
    if (c === 'Home' || c === 'End') { e.preventDefault(); sel = c === 'Home' ? 0 : items().length - 1; return draw('follow'); }
    // Z: Gruppe des gewählten Eintrags zu- bzw. aufklappen (⇧+Z: alle) · Enter: Überschrift klappen bzw. Verweis ins andere Fenster
    if (isZKey(e) || (c === 'Enter' && items()[sel] && items()[sel].head)) { e.preventDefault(); sel = toggleGroupKey(e, collapsed, tab, rows, items, sel); return draw('follow'); }
    if (c === 'Enter') { const b = $('overlay-box').querySelector('.cx-detail .cx-cross'); if (b) { e.preventDefault(); b.click(); } }
  }, {
    close: closeOverlay,
    onlyfound: toggleFound,
    '*': a => {
      if (a.startsWith('g:')) {
        // Gruppe ein- bzw. ausklappen; die Auswahl bleibt beim selben Eintrag, falls er sichtbar bleibt
        const cur = items()[sel], g = tab + ':' + a.slice(2);
        if (collapsed.has(g)) collapsed.delete(g); else collapsed.add(g);
        sel = Math.max(0, items().indexOf(cur));
        return draw();
      }
      if (a.startsWith('t:')) return setTab(a.slice(2));
      if (a.includes(':')) return cfg.onCross(a);   // Verweis ins andere Fenster (Esc führt hierher zurück)
      if (a[0] === 'r') { sel = Number(a.slice(1)); dn.off(); draw(); }
    },
  });
  Object.assign(G.overlay, cfg.flags || {});
  G.overlay.reopen = () => cfg.reopen(tab, (items()[sel] || {}).key || null);   // mit derselben Auswahl
  load();
  if (cfg.key) {
    // Vorgegebener Eintrag: seine Gruppe aufklappen und ihn wählen
    let head = null;
    for (const r of rows) { if (r.head) head = r; else if (r.key === cfg.key) { if (head) collapsed.delete(tab + ':' + head.head); break; } }
    sel = Math.max(0, items().findIndex(r => r.key === cfg.key));
  } else sel = first();   // ohne Vorgabe: erster Eintrag (nicht die Überschrift)
  draw(cfg.key ? 'follow' : undefined);
}

// tab: 'mech' | 'legend' · key: Eintrag, der gleich gewählt wird (z. B. der aktuelle Hinweis)
function openGuide(tab = 'mech', key = null) {
  groupedListWindow({
    title: T('Handbuch'), tabs: GUIDE_TABS, tab, key, collapsed: gdCollapsed, rows: guideRows, invClass: 'inv gd-inv',
    isNew: r => r.found && !Tutorial.viewed.has(r.key) && !(r.key.startsWith('sym:') && LEGEND_START.includes(r.key.slice(4))),
    seen: r => { Tutorial.viewed.add(r.key); Tutorial.save(); },
    // Verweis ins Kompendium (Reiter „Welt“) für Personen, Orte, Fallen, Quests … – nur, wenn der Eintrag dort schon entdeckt ist
    crossLink: (cur, t) => { const k = t === 'mech' && guide2cx(cur.key); return k ? { act: 'cx:' + k, label: T('Im Kompendium') } : null; },
    onCross: a => openChild(() => openCodex('world', a.slice(3))),
    isClose: e => e.code === 'Escape' || toggleKey('help', e.code) || e.code === 'F1' || e.key === '?',
    reopen: openGuide,
  });
}

// Hilfe-Taste / F1 / ?-Symbol: Handbuch – steht gerade ein Hinweis auf der Karte, gleich bei diesem Eintrag (er wird dabei geschlossen)
function openHelp() {
  const id = Tutorial.cur ? Tutorial.cur.id : null;
  if (id) Tutorial.dismiss(false);
  openGuide('mech', id);
}

// Log-Fenster [N]: alle Meldungen (bis 150) mit Filter-Reitern – Tab: Filter · ↑ ↓, Bild↑/↓, Pos1/Ende: scrollen
function openLog() {
  if (!RUN) return;
  let filter = LogView.filter;
  const body = () => $('overlay-box').querySelector('.logwin');
  const draw = () => {
    const f = LOG_FILTERS[filter], lines = RUN.log.filter(l => !f || f.includes(l.cls));
    const tabs = tabStrip(LOG_TABS, filter);
    OV.html = `<h2>${T('Log')}</h2><div class="cx-tabs">${tabs}</div>` +
      `<div class="set-body log logwin">${lines.length ? lines.map(l => `<div class="l ${l.cls}">${esc(l.text)}</div>`).join('') : emptyState(T('Keine Meldungen.'))}</div>` +
      `<div class="ov-btns">${closeBtn()}</div>` + keyHelp([['↑ ↓', T('scrollen')], KH.tab(), KH.close()]);
    $('overlay-box').classList.add('wide', 'setwin');
    const b = body();
    if (b) b.scrollTop = b.scrollHeight;   // die neuesten Meldungen unten im Blick
  };
  const step = d => { filter = cycleTab(LOG_TABS, filter, d); draw(); };
  openOverlay('', e => {
    const c = e.code, b = body();
    if (c === 'Escape' || (c === keyCode('log') && !e.shiftKey)) { e.preventDefault(); return closeOverlay(); }
    if (c === 'Tab') { e.preventDefault(); return step(e.shiftKey ? -1 : 1); }
    if (!b) return;
    const by = { ArrowUp: -SCROLL_STEP, KeyW: -SCROLL_STEP, ArrowDown: SCROLL_STEP, KeyS: SCROLL_STEP, PageUp: -b.clientHeight * 0.9, PageDown: b.clientHeight * 0.9 }[c];
    if (by) { e.preventDefault(); b.scrollTop += by; }
    if (c === 'Home' || c === 'End') { e.preventDefault(); b.scrollTop = c === 'Home' ? 0 : b.scrollHeight; }
  }, { close: closeOverlay, '*': a => { if (a.startsWith('t:')) { filter = a.slice(2); draw(); } } }, undefined, { noSpace: true });
  draw();
}

// Spielmenü (Esc): oben Fenster und Weiterspielen, unten Hauptmenü und Aufgeben; Statuszeile mit dem Stand des Abenteuers
// sel: markierter Eintrag (bleibt bei der Rückkehr aus einem Unterfenster erhalten)
function openPause(sel = 0) {
  const r = RUN, p = r.player;
  // [Aktion, Text, Taste (Belegung), Gruppe]
  const items = [['resume', T('Weiterspielen'), null], ['char', T('Charakter'), 'char'],
    ['talents', T('Talente') + (talentPending(p) ? ' <b class="gold">★</b>' : ''), 'talents'],
    ['quests', T('Questlog') + (Quests.readyCount() ? ' <b class="gold">?</b>' : ''), 'quests'],
    ['codex', T('Kompendium'), 'codex'], ['log', T('Log'), 'log'],
    ['help', T('Handbuch'), 'help'], ['settings', T('Einstellungen'), null],
    ['seed', `${T('Seed kopieren')}<small>${esc(r.seedStr)}</small>`, null],
    ['save', `${T('Hauptmenü')}${DEV_STATE.on ? `<small>${T('Dev-Modus – nichts wird gespeichert')}</small>` : ''}`, null], ['quit', T('Abenteuer aufgeben'), null]];
  const actions = {
    resume: closeOverlay,
    // Unterfenster: Esc führt zurück ins Spielmenü
    char: () => openChild(openInventory),
    talents: () => openChild(openTalents),
    codex: () => openChild(() => openCodex()),
    quests: () => openChild(() => openQuestLog()),
    help: () => openChild(openHelp),
    log: () => openChild(openLog),   // Log-Fenster – auch mit dem Gamepad erreichbar
    settings: () => openChild(() => openSettings()),
    seed: () => copySeed(r.seedStr),
    // Zum Hauptmenü: der Run bleibt erhalten und kann dort fortgesetzt werden
    save: () => { closeOverlay(); Save.store(true); showScreen('menu'); },
    quit: () => {
      confirmBox(T('Abenteuer aufgeben?'), quitText(p.name, p.level, r.depth, !!r.stats.won), T('Aufgeben'), () => {
        const outcome = RUN.stats.won ? 'win' : 'quit';   // nach dem Sieg (Unendlichkeit) zählt Aufgeben als Sieg
        Meta.endRun(outcome);
        RUN.over = true; RUN.deathShown = true;
        Save.clear();
        showDeath(outcome);   // dieselbe Übersicht wie nach dem Tod
      });
      G.overlay.noSpace = true; G.overlay.openedAt = 0;   // vom Spieler geöffnet: Enter wirkt sofort
    },
  };
  // Stand: Held, Ort, Runde – dazu Schwierigkeit, Ebenen-Modifikator und Tages-Herausforderung, falls vorhanden
  const D = difficulty(), mod = floorMod();
  // Zwei Zeilen (Held · Ort), jeder Teil bleibt am Stück – so bricht z. B. „Runde 123“ nie mitten durch
  const seg = (html, extra = '') => `<span class="ps-seg"${extra}>${html}</span>`;
  const status = [seg(`<span style="color:${p.cls.color}">${esc(p.name)}</span>`), seg(`${T`Stufe ${p.level}`} · ${p.cls.name}`),
    r.mode.difficulty !== 'normal' ? seg(`<span style="color:${D.color}">${D.name}</span>`) : '', r.mode.daily ? seg('<span class="gold">☀</span>') : ''].filter(Boolean).join(' · ') +
    '<br>' + [seg(`${esc(r.zone.name)}, ${T`Ebene ${r.depth}`}`), seg(T`Runde ${r.turn}`),
      mod ? seg(mod.name, ` style="color:${mod.color}" data-tip="${esc(mod.desc)}"`) : ''].filter(Boolean).join(' · ') +
    '';   // Modifikator-Beschreibung steht im Tooltip seines Namens
  const mark = i => { sel = i; $('overlay-box').querySelectorAll('.menu li').forEach((li, k) => li.classList.toggle('sel', k === sel)); };
  const draw = () => {
    OV.html = `<h2>${T('Menü')}</h2><p class="pause-status small center">${status}</p><ul class="menu pause-menu">` +
      // Die Fenstertasten wirken hier direkt, stehen aber nicht im Eintrag
      items.map(([a, l], i) => `<li data-act="${a}" class="${i === sel ? 'sel' : ''} ${a === 'seed' || a === 'save' ? 'group-start' : ''} ${a === 'quit' ? 'warn' : ''}">` +
        `${l}</li>`).join('') + '</ul>' +
      keyHelp([KH.sel(), ['Enter', T('ausführen')], ['Esc', T('weiterspielen')]]);
    $('overlay-box').classList.add('pausewin');
    // Maus: Markierung folgt dem Zeiger (ohne Neuaufbau, sonst gehen Klicks verloren)
    $('overlay-box').querySelector('.menu').addEventListener('mouseover', e => {
      const li = e.target.closest('li');
      if (li) mark([...li.parentNode.children].indexOf(li));
    });
  };
  openOverlay('', e => {
    if (e.code === 'Escape') return closeOverlay();
    if (isUp(e.code)) { e.preventDefault(); return mark((sel + items.length - 1) % items.length); }
    if (isDown(e.code)) { e.preventDefault(); return mark((sel + 1) % items.length); }
    if (e.code === 'Home' || e.code === 'End') { e.preventDefault(); return mark(e.code === 'Home' ? 0 : items.length - 1); }
    if (e.code === 'Enter') { e.preventDefault(); return actions[items[sel][0]](); }
    // Die Fenstertasten wirken auch hier direkt
    const hit = items.find(([, , key]) => key && e.code === keyCode(key));
    if (hit) { e.preventDefault(); mark(items.indexOf(hit)); actions[hit[0]](); }
  }, actions, undefined, { noSpace: true, openedAt: 0, reopen: () => openPause(sel), padY: 'char', padBack: 'quests' });   // mit Esc selbst geöffnet: kein Enter-Schutz nötig // Ziel für Esc aus den Unterfenstern – mit derselben Markierung // Gamepad: wie im Spiel (Ⓨ Charakter, Back Questlog)
  draw();
}
