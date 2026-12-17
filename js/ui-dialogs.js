'use strict';
// Ereignisfenster und Abschlussbildschirm (Tod, Sieg).
// (Teil der Oberfläche – früher main.js; Reihenfolge in index.html beachten: Code beim Laden nutzt nur Früheres)

// ---------------------------------------------------------------- Ereignisse

// Gemeinsamer Rahmen aller Ereignisfenster: Symbol, Titel, Text, immer sichtbare Beschreibung (info) und der eigene Stand (status).
// options: [{ label, run, why }] – why: Grund, warum es gerade nicht geht (Knopf ausgegraut, Fenster bleibt offen).
// Tastatur: ← → bzw. 1–9 wählen einen Knopf, Enter löst ihn aus (ohne Auswahl die erste Möglichkeit) · Esc geht weiter
// (das Ereignis bleibt) · die Leertaste löst nichts aus.
// extra(open)/extraLabel: aufklappbare Liste (z. B. die möglichen Segen) – als eigener Knopf in der Knopfleiste
// showGold: eigenes Gold links in der Knopfleiste (wie bei Händler, Taverne und Fischer) – bei Ereignissen, die Gold kosten
function eventDialog({ icon, color, title, text, info = '', status = '', options, noLabel = T('Weitergehen'), noTip = T('Das Ereignis bleibt – Ihr könnt später zurückkehren.'), extra = null, extraLabel = '', onNo = null, choice = false, noBack = false, showGold = false }) {
  // choice: gleichwertige Möglichkeiten – keine Vorauswahl, die Enter-Markierung wandert mit der Auswahl (← →)
  // noBack: kein eigener Zurück-Knopf (Esc genügt, steht in der Tastenzeile)
  let open = false;
  const no = () => (onNo ? onNo() : closeOverlay());
  const pick = i => {
    const o = options[i];
    if (!o || o.why) return;
    // navigate: ein übergeordnetes Fenster springt nicht schon vor der Wirkung zurück
    let err = null;
    const back = G.back.slice();
    navigate(() => { closeOverlay(); err = o.run(); });
    if (!G.overlay && back.length) { G.back = back; navigate(G.back.pop()); }   // danach zurück ins übergeordnete Fenster
    if (err) UI.error(err);
    UI.refresh(); Save.store();
  };
  const draw = () => {
    const first = i => i === 0 && !choice && !options[0].risk;   // risk: kostet etwas – Enter erst nach Auswahl
    const btns = options.map((o, i) => `<button class="btn ${first(i) ? 'primary' : ''} ${o.why ? 'disabled' : ''}" data-act="o${i}">` +
      `${o.label}${first(i) ? ' <kbd>Enter</kbd>' : choice ? ' <kbd class="kbd-enter">Enter</kbd>' : ''}</button>`).join('');
    const why = options.filter(o => o.why).map(o => `<div>${esc(o.why)}</div>`).join('');
    OV.html = (icon ? `<div class="ev-icon">${iconSvg(icon, color)}</div>` : '') + `<h2 class="acc" style="--ac:${color}">${esc(title)}</h2>` +
      `<p class="center${/^„/.test(text) ? ' npc-quote' : ''}">${text}</p>` + (info ? `<p class="ev-info small center">${info}</p>` : '') +
      (status ? `<p class="ev-status small center">${status}</p>` : '') +
      (extra && open ? `<div class="ev-extra">${extra()}</div>` : '') +
      (why ? `<div class="tt-why small center">${why}</div>` : '') +
      `<div class="ov-btns">${showGold && RUN ? `<span class="shop-gold">${T`${RUN.player.gold} Gold`}</span>` : ''}${btns}` +
      (extra ? `<button class="btn" data-act="more">${open ? '▲' : '▼'} ${esc(extraLabel)} <kbd>I</kbd></button>` : '') +
      (noBack ? '' : `<button class="btn" data-act="no" data-tip="${esc(noTip)}">${esc(noLabel)} <kbd>Esc</kbd></button>`) + '</div>' +
      // Was wirklich geht: Ziffern bei mehreren Möglichkeiten, I für die aufklappbare Liste, Esc immer (auch ohne Knopf)
      keyHelp([KH.btn(), options.length > 1 ? [`1–${options.length}`, T('direkt')] : null,
        extra ? ['I', T('aufklappen')] : null, ['Esc', onNo ? T('zurück') : T('weiter')]]);
  };
  openOverlay('', e => {
    const c = e.code, n = digitOf(c, 9);
    if (buttonNav(e)) return;
    if (c === 'Escape') return no();
    if (c === 'KeyI' && extra) { e.preventDefault(); open = !open; return draw(); }
    if (c === 'Enter' && !choice && !options[0].risk) { e.preventDefault(); return pick(0); }
    if (n && options.length > 1) { e.preventDefault(); return focusButton('o' + (n - 1)); }
  }, { no, more: () => { open = !open; draw(); }, '*': a => { if (/^o\d+$/.test(a)) pick(Number(a.slice(1))); } }, no);   // Klick daneben wie Esc
  G.overlay.noSpace = true;
  draw();
}

// Waffenständer (Waffenkammer): eines von drei Ausrüstungsteilen wählen – links die Auswahl, rechts der Vergleich zum Angelegten
function openArmory(ev, sel = 0) {
  const r = RUN, p = r.player, E = EVENTS.armory;
  // Ohne vorbereitete Auswahl (Dev-Testkammer): jetzt erzeugen
  if (!ev.choices) ev.choices = ['weapon', 'head', 'chest'].map(s => armoryItem(s));
  const take = () => {
    const item = ev.choices[sel];
    if (!item) return;
    ev.used = true;
    navigate(() => {
      closeOverlay();
      // Wie Beute vom Boden: bei vollen Taschen bleibt das Stück liegen und der Tausch-Dialog erscheint
      const fi = { type: 'gear', item, x: p.x, y: p.y };
      if (lootGear(fi, true)) log(T`Ihr nehmt [${item.name}] vom Waffenständer.`, 'loot');
      else { r.items.push(fi); r.pendingSwap.push(fi); }
      if (item.legend) r.stats.legendaries = (r.stats.legendaries || 0) + 1;   // legendärer Fund (Erfolge)
      // Der Wächter der Kammer erwacht
      // Keine Truhe beim Sieg: das Teil vom Ständer ist schon die Beute
      const g = spawnMinibossNear(ev, T('Der Waffenständer klirrt – sein Wächter erwacht!'));
      if (g) g.noChest = true;
      afterTurn();
    });
  };
  const draw = () => {
    sel = clamp(sel, 0, ev.choices.length - 1);
    const cur = ev.choices[sel];
    const list = ev.choices.map((it, k) => `<div class="shop-row ${k === sel ? 'sel' : ''}" data-act="r${k}" data-cx="${cxKeyOfItem(it)}">` +
      `<span class="row-ic">${itemIcon(it)}</span><div><span style="color:${RARITIES[it.rarity].color}">${esc(it.name)}</span>${isUpgrade(it) ? ' <i class="up">▲</i>' : ''}</div></div>`).join('');
    const restore = keepScroll();
    $('overlay-box').innerHTML = `<h2 class="acc" style="--ac:${E.color}">${esc(E.name)}</h2>` +
      `<p class="small center ev-info">${T('Drei Stücke hängen noch am Ständer. Nehmt eines – die anderen sind festgerostet, sobald Ihr zugreift. Und etwas bewacht sie …')}</p>` +
      `<div class="inv"><div class="inv-col"><div class="shop-list">${list}</div></div>` +
      `<div class="inv-col"><div class="inv-detail svc-detail">${itemTooltip(cur, true)}</div></div></div>` +
      `<div class="ov-btns"><button class="btn primary" data-act="take">${T('Nehmen')} <kbd>Enter</kbd></button>` +
      `<button class="btn" data-act="close" data-tip="${esc(T('Der Waffenständer bleibt – Ihr könnt später zurückkehren.'))}">${T('Weitergehen')} <kbd>Esc</kbd></button></div>` +
      keyHelp([KH.sel(), KH.detail(), KH.close()], KH_DETAIL(false));
    $('overlay-box').classList.add('wide', 'svcwin');
    restore();
    dn.mark();
  };
  const dn = detailNav('.svc-detail');   // → Beschreibung lesen (↑ ↓ scrollen), ← zurück
  openOverlay('', e => {
    const c = e.code, n = digitOf(c, 3);
    if (dn.key(e)) return;
    if (c === 'Escape') return closeOverlay();
    if (isUp(c)) { e.preventDefault(); sel = Math.max(0, sel - 1); return draw(); }
    if (isDown(c)) { e.preventDefault(); sel = Math.min(ev.choices.length - 1, sel + 1); return draw(); }
    if (c === 'Home' || c === 'End') { e.preventDefault(); sel = c === 'Home' ? 0 : ev.choices.length - 1; return draw(); }
    if (n) { sel = n - 1; return draw(); }
    if (c === 'Enter') { e.preventDefault(); take(); }
  }, { close: closeOverlay, take, dbl: a => { if (a[0] === 'r') { sel = Number(a.slice(1)); take(); } }, '*': a => { if (a[0] === 'r') { sel = Number(a.slice(1)); dn.off(); draw(); } } }, undefined, { reopen: () => openArmory(ev, sel), noSpace: true });   // Rückkehr aus dem Kompendium (K)
  draw();
}

// Glühkappe (Pilzhöhle): essen nur nach Bestätigung – die Wirkung einer Farbe ist erst nach dem ersten Bissen bekannt
function openShroom(it) {
  const color = shroomColor(it.color), F = shroomKnown(it.color), n = F ? ((RUN.player.shroomStacks || {})[shroomState().map[it.color]] || 0) : 0;
  eventDialog({ icon: 'shroom', color, title: shroomName(it.color),
    text: F ? T`Ihr kennt diese Farbe: <b>${T(F.name)}</b>.` : T('Ein schwach leuchtender Pilz. Was er bewirkt, zeigt erst der erste Bissen – Stärkung oder Schwächung, dauerhaft.'),
    info: F ? T(F.desc) + (n ? ' ' + T`Bisher: ${F.fmt(n)}.` : '') : T('Jede Farbe hat in diesem Abenteuer immer dieselbe Wirkung – jeder weitere Pilz wirkt erneut.'),
    options: [{ label: T('Essen'), risk: true, run: () => { eatShroom(it); return null; } }],
    noLabel: T('Stehen lassen'), noTip: T('Der Pilz bleibt – Ihr könnt später zurückkehren.') });
}
UI.openShroom = openShroom;

function openEvent(ev) {
  const p = RUN.player, hp = T`Eure Gesundheit: ${p.hp} / ${p.maxHp}`;
  if (ev.role === 'prisoner') {
    const leave = RUN.ally && RUN.ally.hp > 0 ? T`${esc(RUN.ally.name)} würde Euch dafür verlassen.` : '';
    return eventDialog({ icon: 'prisoner', color: '#9a9a9a', title: T('Gefangener Söldner'),
      text: T('„Bitte, löst meine Fesseln! Ich schwöre, an Eurer Seite zu kämpfen, bis zum Ende.“'),
      info: T('Er kämpft an Eurer Seite. Bringt Ihr ihn zu einer Taverne, erhaltet Ihr dort eine Belohnung.'), status: leave,
      options: [{ label: T('Befreien'), run: () => freePrisoner(ev) }], noLabel: T('Zurücklassen'), noTip: T('Er bleibt hier – Ihr könnt später zurückkehren.') });
  }
  // Der Erzähltext nennt die Regel schon – die Beschreibung (E.desc) nur dort, wo sie etwas ergänzt (Verwundeter, Brunnen)
  const E = EVENTS[ev.ev], base = { icon: ev.ev, color: E.color, title: E.name };
  if (ev.ev === 'armory') return openArmory(ev);
  if (ev.ev === 'shrine') {
    const cost = shrineCost();
    return eventDialog({ ...base,
      text: T`Ein stilles Licht pulsiert über dem Altar. Opfert <b>${cost} max. Gesundheit</b> für einen zufälligen Segen.`,
      status: `${hp} · ${T`danach höchstens ${p.maxHp - cost}`}`,
      options: [{ label: T('Opfern'), risk: true, run: () => useShrine(ev), why: p.maxHp - cost < 10 ? T('Ihr seid zu schwach für dieses Opfer.') : '' }] });
  }
  if (ev.ev === 'cursed') {
    return eventDialog({ ...base,
      text: T('Eine prunkvolle Truhe, umhüllt von dunkler Aura. Sie birgt <b>wertvolle Beute</b> – doch wer sie öffnet, weckt ihre Wächter.'),
      status: `${T`${RUN.depth > 6 ? '3–4' : '2–3'} Gegner dieser Ebene`} · ${hp}`,
      options: [{ label: T('Öffnen'), risk: true, run: () => openCursedChest(ev) }], noLabel: T('Liegen lassen') });
  }
  if (ev.ev === 'trial') {
    return eventDialog({ ...base,
      text: T('Runen glühen auf dem Altar: Stellt Euch <b>drei Wellen</b> von Gegnern. Wer besteht, erhält eine <b>Prunktruhe</b>.'),
      status: `${T('Wellen mit 2, 3 und 4 Gegnern, zuletzt ein Elite-Gegner')} · ${hp}`,
      options: [{ label: T('Prüfung beginnen'), risk: true, run: () => startTrial(ev), why: RUN.trial ? T('Eine Prüfung läuft bereits.') : '' }] });
  }
  if (ev.ev === 'gamble') {
    const bet = gambleBet(ev), n = ev.bets || 0;
    return eventDialog({ ...base,
      text: n ? T`„Noch eine Runde?“ Setzt <b>${bet} Gold</b> – gewinnt Ihr (45%), gehört Euch eine Truhe.`
        : T`„Ein Spielchen, Fremder?“ Setzt <b>${bet} Gold</b>: Gewinnt Ihr (45%), gehört Euch eine Verzierte Truhe – mit Glück sogar eine Prunktruhe. Sonst ist das Gold weg.`,
      status: n + 1 < GAMBLE_BETS ? T`Wette ${n + 1} von ${GAMBLE_BETS} · jede weitere kostet 50% mehr` : T`Wette ${n + 1} von ${GAMBLE_BETS}`, showGold: true,
      // Nach einer Niederlage bleibt der Buchmacher – das Fenster öffnet sich gleich wieder (bis zur dritten Wette)
      options: [{ label: n ? T`Nochmal (${bet} Gold)` : T`Setzen (${bet} Gold)`, risk: true, why: p.gold < bet ? shortGold(bet) : '',
        run: () => { const err = playGamble(ev); if (!err && !ev.used && ev.type === 'event') UI.openEvent(ev); return err; } }] });
  }
  if (ev.ev === 'wounded') {
    const n = p.potions.heal || 0;
    return eventDialog({ ...base, info: esc(E.desc),
      text: T('Ein Abenteurer lehnt blutend an der Wand. „Habt Ihr … einen Heiltrank?“'),
      options: [{ label: n ? T`Heiltrank geben (1 von ${n})` : T('Heiltrank geben'), risk: true, run: () => helpWounded(ev), why: n ? '' : T('Ihr habt keinen Heiltrank.') }] });
  }
  if (ev.ev === 'well') {
    const full = roomFor(p, 'cons', 'moonwater') <= 0;
    return eventDialog({ ...base, info: esc(E.desc),
      text: T('Ein uralter Mondbrunnen. Silbriges Wasser schimmert im Halbdunkel.'),
      status: T`Mondwasser im Gürtel: ${p.consumables.moonwater || 0}`,
      options: [{ label: T('Abfüllen'), run: () => fillWell(ev), why: full ? wellRoomWhy() : '' },
        { label: T('Trinken'), run: () => drinkWell(ev) }], choice: true });
  }
  if (ev.ev === 'mentor') {
    const price = mentorPrice(), opts = [{ label: T`Talentpunkt kaufen (${price} Gold)`, risk: true, run: () => payMentor(ev), why: p.gold < price ? shortGold(price) : '' }];
    // Was der Punkt bewirkt: die Talentwahl öffnet sich sofort – dazu, wie viele Punkte schon offen sind
    const text = T('„Ich zeige Euch einen Kniff, den Ihr nie vergesst.“') + `<br><small>${T('+1 Talentpunkt – die Talentwahl öffnet sich sofort.')}` +
      (p.talentPoints ? ` ${p.talentPoints > 1 ? T`Ihr habt schon ${p.talentPoints} offene Punkte.` : T('Ihr habt schon einen offenen Punkt.')}` : '') + '</small>';
    return eventDialog({ ...base, icon: 'mentor', text, showGold: true, options: opts });
  }
}
UI.openEvent = openEvent;

// ---------------------------------------------------------------- Tod

// Symbole der Chronik je Ereignisart (chronicle(…, kind))
const CHRONICLE_ICONS = { floor: '▼', boss: '☠', level: '★', loot: '✧', quest: '!', win: '♛', spec: '✦', pact: '⛧', ally: '♥', achv: '✪' };

// Kurze Zusammenfassung eines Abenteuers als reiner Text (zum Teilen): Held, Ausgang, Kennzahlen, Ausrüstung, Talente, Seed
function runSummary(outcome) {
  const r = RUN, p = r.player, s = r.stats, e = r.historyEntry, D = difficulty();
  const killer = outcome === 'dead' && e && e.killerKey && monsterByKey(e.killerKey);
  const end = outcome === 'win' ? T('Sieg über die Leere') : outcome === 'quit' ? T`Aufgegeben auf Ebene ${r.depth}`
    : killer ? T`Getötet von ${killer.name} auf Ebene ${r.depth}` : T`Gestorben auf Ebene ${r.depth}`;
  const title = Meta.data.title ? ` „${titleName(Meta.data.title)}“` : '';
  const gear = SLOT_ORDER.map(sl => p.equip[sl]).filter(Boolean).map(it => `${it.name} (${RARITIES[it.rarity].name})`);
  const talents = Object.keys(p.talents).filter(id => TALENTS[id] && !TALENTS[id].hero).map(id => TALENTS[id].name + (p.talents[id] > 1 ? ` ${p.talents[id]}` : ''));
  const heroes = heroTalentsOf(p).map(id => TALENTS[id].name);
  const mode = [r.mode.difficulty !== 'normal' ? D.name : '', r.mode.daily ? T('Tages-Herausforderung') : '', p.spec && SPECS[p.spec] ? SPECS[p.spec].name : ''].filter(Boolean).join(' · ');
  return [
    `World of Roguecraft – ${p.name}${title}, ${(RACES.find(x => x.id === p.race) || RACES[0]).name} ${p.cls.name}, ${T`Stufe ${p.level}`}`,
    end + (mode ? ` (${mode})` : ''),
    `${T`Ebene ${r.depth}`} · ${T`${r.turn} Runden`} · ${T`${s.kills} Gegner besiegt`} · ${nBosses(s.bosses || 0)} · ${T`${s.gold} Gold gesammelt`}`,
    gear.length ? `${T('Ausrüstung')}: ${gear.join(', ')}` : '',
    heroes.length ? `${T('Heldentalente')}: ${heroes.join(', ')}` : '',
    activeSchools(p).length ? `${T('Schulen')}: ${schoolSummary(p)}` : '',
    (p.pacts || []).length ? `${T('Pakte')}: ${p.pacts.map(id => PACTS[id].name).join(', ')}` : '',
    talents.length ? `${T('Talente')}: ${talents.join(', ')}` : '',
    `${T`Seed ${r.seedStr}`}`,
  ].filter(Boolean).join('\n');
}
// Text in die Zwischenablage (mit Rückfall auf ein Textfeld zum Kopieren, falls der Browser das nicht erlaubt)
function copyText(text, doneMsg) {
  const done = () => UI.info(doneMsg);
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => copyFallback(text));
  else copyFallback(text);
}

// Kampf-Rückblick: je Runde Gesundheit vorher → nachher (Balken) mit den Meldungen, neueste oben.
// Große Treffer (≥ 15% der max. Gesundheit) als rote Punkte; beim Tod ist die letzte Runde hervorgehoben.
function recentHtml(s, outcome) {
  // Kurze Liste statt Kurve: die letzten 6 Runden (neueste oben) – Runde, Gesundheitsbalken danach, Änderung und bis zu drei
  // Kampf- bzw. Heilmeldungen; der tödliche Treffer ist hervorgehoben
  const rec = (s.recent || []).slice(-6);
  if (!rec.length) return `${emptyState('–')}`;
  const n = rec.length, KEEP = ['bad', 'hit', 'crit', 'heal', 'yell', 'kill', 'miss'];
  const rows = rec.map((e, i) => ({ e, i })).reverse().map(({ e, i }) => {
    const d = e.hp - e.hp0, last = i === n - 1 && outcome === 'dead', pct = Math.max(0, Math.min(100, Math.round(100 * e.hp / Math.max(1, e.max))));
    const evs = e.ev.filter(l => KEEP.includes(l.cls)).slice(-3);
    const ev = evs.map(l => `<div class="${esc(l.cls)}">${esc(l.text)}</div>`).join('') || `<div class="muted">${T('– nichts Besonderes –')}</div>`;
    return `<li class="${last ? 'recent-fatal' : ''}"><span class="tl-turn">${T`Rd. ${e.turn}`}</span>` +
      `<span class="recent-hp"><span class="recent-bar"><i style="width:${pct}%"></i></span><b class="${d < 0 ? 'down' : d > 0 ? 'up' : 'muted'}">${d > 0 ? '+' : ''}${d || '±0'}</b></span>` +
      `<div class="recent-ev">${ev}</div></li>`;
  }).join('');
  return `<ul class="timeline recent-list">${rows}</ul>`;
}

// Abschlussübersicht eines Abenteuers in vier Reitern (Übersicht, Kampf, Chronik, letzte Runden) – outcome: 'dead' (Tod), 'quit' (aufgegeben), 'win' (Endboss besiegt)
let deathTab = 'overview';   // gewählter Reiter – bleibt nach der Ehrenhalle (keepTab) erhalten
function showDeath(outcome = 'dead', keepTab = false) {
  // Handbuch: das Vermächtnis gilt nach dem ersten Abschluss als erlebt (ohne Hinweis auf der Karte)
  Tutorial.learn('legacy', false);
  const quit = outcome !== 'dead', win = outcome === 'win';
  const r = RUN, p = r.player, s = r.stats, e = r.historyEntry;
  const row = (k, v) => `<tr><td>${k}</td><td>${v}</td></tr>`;
  const again = () => { closeOverlay(); G.wizKeep = true; showScreen('class'); };   // „Neuer Held“: letzte Auswahl behalten
  // „Erneut“: sofort mit derselben Auswahl (Klasse, Volk, Schwierigkeit) los – nicht nach der Tages-Herausforderung
  const canRetry = !!G.wizDone && !r.mode.daily && Meta.classUnlocked(CLASSES[G.classIdx].id);
  const retry = () => { if (!canRetry) return again(); closeOverlay(); startRun(); };
  const menu = () => { closeOverlay(); showScreen('menu'); };
  // Todesursache aus dem Gegner (wie in der Ehrenhalle) – K öffnet seinen Kompendium-Eintrag
  const killer = !quit && e && e.killerKey && monsterByKey(e.killerKey);
  const cause = killer ? `<p class="center death-cause" data-cx="${e.killerKey}" data-tip="${esc(`<div class="tt-title" style="color:${killer.color}">${esc(killer.name)}</div>`)}">` +
      `<b class="death-glyph" style="color:${killer.color}">${esc(killer.glyph)}</b> ${T`Getötet von ${esc(killer.name)}`}${s.lastHitDmg ? ` <small class="muted">${T`(${s.lastHitDmg} Schaden)`}</small>` : ''}</p>`
    : !quit && e && e.killer ? `<p class="small center">${esc(e.killer)}</p>` : '';
  // Rekord nur, wenn ein bisheriger Bestwert geschlagen wurde
  const ranked = History.ranked({ cls: 'all', race: 'all', outcome: 'all' }), prev = ranked.find(x => x !== e);
  const record = e && prev && ranked[0] === e && e.depth > prev.depth ? T`Neuer Rekord! Ebene ${e.depth} (bisher ${prev.depth})` : '';
  // Kennzahlen als Kacheln, darunter Schwierigkeit/Spezialisierung/Tages-Herausforderung
  const D = difficulty(), S = playerSpec(p);
  const best = r.mode.daily ? dailyBest() : null;
  const tiles = '<div class="stat-tiles t6">' +
    statTile(r.depth, T('Ebene')) + statTile(p.level, T('Stufe')) + statTile(r.turn, T('Runden')) +
    statTile(s.kills, T('Gegner besiegt'), [s.elites ? T`${s.elites} Elite` : '', s.bosses ? nBosses(s.bosses) : ''].filter(Boolean).join(' · ')) +
    statTile(s.chests || 0, T('Truhen geöffnet')) + statTile(s.gold, T('Gold gesammelt')) + '</div>';
  const chips = [r.mode.difficulty !== 'normal' ? `<span style="color:${D.color}">${D.name}</span>` : '',
    S ? `<span style="color:${p.cls.color}">${S.name}</span>` : '',
    ...activeSchools(p).slice(0, 2).map(([x, n]) => `<span style="color:${SCHOOLS[x].color}" data-tip="${esc(schoolTip(x, n))}">${esc(T(SCHOOLS[x].name))} ${n}</span>`),
    ...heroTalentsOf(p).map(id => `<span style="color:${HERO_COLOR}" data-cx="talent:${id}" data-tip="${esc(`<div class="tt-desc">${esc(TALENTS[id].desc)}</div>`)}">★ ${esc(TALENTS[id].name)}</span>`),
    ...(p.pacts || []).map(id => `<span style="color:${PACTS[id].color}" data-cx="pact:${id}" data-tip="${esc(`<div class="tt-desc up">▲ ${esc(PACTS[id].good)}</div><div class="tt-desc down">▼ ${esc(PACTS[id].bad)}</div>`)}">⛧ ${esc(PACTS[id].name)}</span>`),
    best !== null ? `<span class="gold">☀ ${best <= r.depth ? T('Heutiger Bestwert!') : T`Bestwert heute: Ebene ${best}`}</span>` : ''].filter(Boolean);
  // Ausrüstung als Symbole mit vollem Tooltip
  const gear = SLOT_ORDER.filter(sl => p.equip[sl]).map(sl => { const it = p.equip[sl];
    return `<span class="death-item" style="--rc:${RARITIES[it.rarity].color}" data-tip="${esc(itemTooltip(it, false))}" data-cx="${cxKeyOfItem(it)}">${itemIcon(it)}</span>`; }).join('');
  // Schaden nach Quelle (verursacht bzw. erlitten): Balken relativ zur stärksten Quelle
  const bars = (map, n, cls = '') => {
    const xs = Object.entries(map || {}).sort((a, b) => b[1] - a[1]).slice(0, n);
    const total = Object.values(map || {}).reduce((t, v) => t + v, 0) || 1, top = xs.length ? xs[0][1] : 1;
    return xs.map(([k, v]) => `<div class="dmg-row ${cls}"><span class="dmg-name">${esc(k)}</span>` +
      `<span class="dmg-bar"><i style="width:${Math.round(v / top * 100)}%"></i></span><span class="dmg-val">${v} <small>(${Math.round(v / total * 100)}%)</small></span></div>`).join('');
  };
  const dealt = bars(s.dmgBy, 8), taken = bars(s.takenBy, 8, 'taken');
  // In diesem Abenteuer errungene Erfolge
  const achvs = (s.achvs || []).map(id => ACHIEVEMENTS.find(a => a.id === id)).filter(Boolean)
    .map(a => `<li data-tip="${esc(`<div class="tt-desc">${esc(a.desc)}</div>`)}"><b class="gold">✓ ${esc(a.name)}</b> <small class="muted">${T`+${a.fame} Ruhm`}</small></li>`).join('');
  // Neueste zuerst: das Ende des Abenteuers steht oben
  const timeline = [...(s.timeline || [])].reverse().map(ev =>
    `<li><span class="tl-turn">${T`Rd. ${ev.turn}`}</span><span class="tl-ic" style="${ev.color ? `color:${ev.color}` : ''}">${CHRONICLE_ICONS[ev.kind] || '·'}</span>` +
    `<span style="${ev.color ? `color:${ev.color}` : ''}">${esc(ev.text)}</span></li>`).join('');
  // Lernhinweise beim Tod (höchstens zwei)
  const tips = outcome === 'dead' ? [
    p.potions.heal ? (p.potions.heal === 1 ? T('Ihr hattet noch einen Heiltrank.') : T`Ihr hattet noch ${p.potions.heal} Heiltränke.`) : '',
    canChooseKey(p) ? T('Ein Schlüsseltalent war noch nicht gewählt.')
      : canChooseHero(p) ? T('Ein Heldentalent war noch nicht gewählt.')
      : canChooseSpec(p) ? T('Die Spezialisierung war noch nicht gewählt.')
      : p.talentPoints > 1 ? T`${p.talentPoints} Talentpunkte waren noch offen.`
      : p.talentPoints ? T('Ein Talentpunkt war noch offen.') : '',
    p.bag.some(isUpgrade) ? T('In den Taschen lag eine Verbesserung (▲).') : '',
    beltUsed(p) ? (beltUsed(p) === 1 ? T('Ein Vorrat im Gürtel blieb ungenutzt.') : T`${beltUsed(p)} Vorräte im Gürtel blieben ungenutzt.`) : '',
  ].filter(Boolean).slice(0, 2) : [];
  // Die drei Reiter
  const overview = () => tiles + (chips.length ? `<p class="death-chips small center">${chips.join(' · ')}</p>` : '') +
    '<div class="death-cols">' +
    `<div>${gear ? `<div class="inv-h">${T('Ausrüstung')} <small class="muted">${T`Ø Stufe ${avgIlvl(p)}`}</small></div><div class="death-gear">${gear}</div>` : ''}` +
    (tips.length ? `<div class="death-tips small"><b class="gold">${T('Tipps')}</b><ul>${tips.map(t => `<li>${t}</li>`).join('')}</ul></div>` : '') + '</div>' +
    `<div>${achvs ? `<div class="inv-h">${T('Erfolge')}</div><ul class="death-achv chips">${achvs}</ul>` : ''}</div></div>`;
  const combat = () => '<div class="death-cols">' +
    `<div><div class="inv-h">${T('Schaden verursacht')} <small class="muted">${T`insgesamt ${s.dmgDone}`}</small></div>${dealt ? `<div class="dmg-list">${dealt}</div>` : emptyState('–')}</div>` +
    `<div><div class="inv-h">${T('Schaden erlitten')} <small class="muted">${T`insgesamt ${s.dmgTaken}`}</small></div>${taken ? `<div class="dmg-list">${taken}</div>` : emptyState('–')}</div></div>`;
  const chronicle = () => `<ul class="timeline death-timeline">${timeline || `<li class="muted">–</li>`}</ul>`;
  const TABS = [['overview', T('Übersicht')], ['combat', T('Kampf')], ...((s.recent || []).length ? [['recent', T('Letzte Runden')]] : []), ['chronicle', `${T('Chronik')} <small>${(s.timeline || []).length}</small>`]];
  if (deathTab === 'recent' && !(s.recent || []).length) deathTab = 'overview';
  if (!keepTab || !TABS.some(t => t[0] === deathTab)) deathTab = 'overview';
  // Belohnung: Ruhm – und ob im Vermächtnis jetzt etwas bezahlbar ist
  const buyable = UPGRADES.some(u => { const pr = Meta.upgradePrice(u); return pr !== undefined && pr <= Meta.data.fame && (!u.infinite || Meta.upgradesMaxed()); })
    || RACES.some(x => !Meta.data.races[x.id] && x.cost <= Meta.data.fame)
    || HEIRLOOMS.some(h => { const pr = Meta.heirloomPrice(h); return pr !== undefined && pr <= Meta.data.fame && !Meta.heirloomLocked(h); });
  const reward = `<div class="death-reward">` +
    // Ruhm dieses Abenteuers: Erfolge (schon beim Erringen gutgeschrieben) + Tiefe/Sieg – mit Aufschlüsselung und Stand
    `<span>${T`+${(r.fameGained || 0) + (r.stats.achvFame || 0)} Ruhm`} <small class="muted">${r.stats.achvFame
      ? T`(Erfolge ${r.stats.achvFame} · Tiefe ${r.fameGained || 0} · jetzt ${Meta.data.fame})` : T`(jetzt ${Meta.data.fame})`}` +
      `</small></span>` +
    (buyable ? `<span class="up">${T('Im Vermächtnis ist jetzt etwas bezahlbar.')}</span>` : '') +
    // Abgabebereite Langzeit-Quests: abgegeben wird im Questlog (Hauptmenü → Quests)
    (Quests.readyCount() ? `<span class="gold">? ${T`Quest abgabebereit: ${Quests.list().filter(q => Quests.ready(q)).map(q => Quests.name(q)).join(', ')} – im Hauptmenü unter „Questlog“.`}</span>` : '') +
    (r.unlocks && r.unlocks.length ? `<span>${T('Freigeschaltet:')} ${r.unlocks.map(u => `<b style="color:${u.color}">${esc(u.name)}</b>`).join(', ')}</span>` : '') + '</div>';
  // Ehrenhalle als Unterfenster: Esc führt zurück zu dieser Übersicht
  const hall = () => openChild(() => openHall('runs', e));
  const draw = () => {
    const body = deathTab === 'combat' ? combat() : deathTab === 'chronicle' ? chronicle() : deathTab === 'recent' ? recentHtml(s, outcome) : overview();
    OV.html = `<h2 class="acc" style="--ac:${win || quit ? 'var(--gold)' : 'var(--bad)'}">${win ? T('Sieg!') : quit ? T('Abenteuer beendet') : T('Ihr seid gestorben')}</h2>` +
      `<p class="death-sub">${win ? T`${esc(p.name)}, ${p.cls.name}, hat das Herz der Leere bezwungen.`
        : quit ? T`${esc(p.name)}, ${p.cls.name}, gab ${esc(r.zone.at)} auf.`
        : T`${esc(p.name)}, ${p.cls.name}, fiel ${esc(r.zone.at)}.`}</p>` + cause +
      `<div class="cx-tabs">${tabStrip(TABS, deathTab, undefined, true)}</div>` +
      `<div class="set-body death-pane">${body}</div>` +
      (record ? `<p class="record">${record}</p>` : '') + reward +
      `<div class="ov-btns"><button class="btn primary" data-act="again">${T('Neuer Held')} <kbd>Enter</kbd></button>` +
      (canRetry ? `<button class="btn" data-act="retry" data-tip="${esc(T('Gleiche Klasse, gleiches Volk, gleiche Schwierigkeit'))}">${T('Erneut')} <kbd>⇧ Enter</kbd></button>` : '') +
      `<button class="btn" data-act="hall">${T('Ehrenhalle')}</button>` +
      `<button class="btn" data-act="share" data-tip="${esc(`${T('Zusammenfassung kopieren')} · ${T`Seed ${esc(r.seedStr)}`}`)}">${T('Teilen')}</button>` +
      `<button class="btn" data-act="menu">${T('Hauptmenü')} <kbd>Esc</kbd></button></div>` +
      keyHelp([KH.btn(), ['↑ ↓', T('scrollen')], killer && keyOf('codex') ? [keyOf('codex'), T('nachschlagen')] : null, KH.tab()]);
    $('overlay-box').classList.add('wide', 'setwin');
  };
  const setTab = id => { deathTab = id; hideTip(); draw(); };
  const step = dir => { setTab(cycleTab(TABS, deathTab, dir)); };
  openOverlay('', ev => {
    const c = ev.code;
    if (buttonNav(ev)) return;
    if (c === 'Enter') (ev.shiftKey ? retry : again)();
    if (c === 'Escape') menu();
    if (c === 'Tab') { ev.preventDefault(); step(ev.shiftKey ? -1 : 1); }
    // Chronik und Letzte Runden: ↑ ↓ blättern (die Liste der letzten Runden scrollt selbst)
    const box = $('overlay-box'), pane = box.querySelector('.recent-list') || box.querySelector('.death-pane');
    if (pane && (isUp(c) || isDown(c))) { ev.preventDefault(); pane.scrollTop += isUp(c) ? -SCROLL_STEP : SCROLL_STEP; }
    if (pane && (c === 'Home' || c === 'End')) { ev.preventDefault(); pane.scrollTop = c === 'Home' ? 0 : pane.scrollHeight; }
    // Kompendium-Taste: Eintrag des Gegners, der den Helden getötet hat
    if (killer && toggleKey('codex', c)) { ev.preventDefault(); return openChild(() => openCodexKey(e.killerKey)); }
  },
  { again, retry, menu, hall, share: () => copyText(runSummary(outcome), T('Zusammenfassung kopiert.')), '*': a => { if (a.startsWith('t:')) setTab(a.slice(2)); } },
  // reopen: Rückkehr aus der Ehrenhalle · noSpace: erscheint von selbst – gehaltene Leertaste startet keinen neuen Helden
  null, { reopen: () => showDeath(outcome, true), noSpace: true });
  draw();
  if (!keepTab) Sound.play(win ? 'victory' : quit ? 'quest' : 'death');   // nicht noch einmal beim Zurückkehren
}
UI.showDeath = showDeath;

// Endboss besiegt: Abenteuer als Sieg beenden – oder unendlich weiterspielen (Bosse kommen stärker wieder)
UI.victory = () => {
  const r = RUN;
  const finish = () => {
    closeOverlay();
    r.victoryPending = false;
    Meta.endRun('win');
    r.over = true; r.deathShown = true;
    Save.clear();
    showDeath('win');
  };
  const onward = () => {
    r.mode.endless = true;
    r.victoryPending = false;
    closeOverlay();
    Save.store();
    log(T('Ihr steigt weiter hinab – in die Unendlichkeit.'), 'epic');
  };
  openOverlay(`<div class="ev-icon">${iconSvg('t_key', '#ffd100')}</div><h2 class="acc">${T('Das Herz der Leere ist gefallen!')}</h2>` +
    `<p class="center">${T('Beendet das Abenteuer jetzt als Sieg – oder steigt weiter hinab. Ein späterer Tod zählt trotzdem als Sieg.')}</p>` +
    (r.unlocks && r.unlocks.length ? `<p class="center">${T('Freigeschaltet:')} ${r.unlocks.map(u => `<b style="color:${u.color}">${esc(u.name)}</b>`).join(', ')}</p>` : '') +
    // Was der Sieg bringt und was „Unendlichkeit“ bedeutet
    `<p class="ev-info small center">${r.winFame !== false && difficulty().win ? T`Sieg: +${difficulty().win} Ruhm.` + ' ' : ''}` +
    `${T('Unendlichkeit: Die Ebenen gehen ohne Ende weiter, Zonen und Gegner mischen sich und werden stetig stärker.')}</p>` +
    `<div class="ov-btns"><button class="btn primary" data-act="finish">${T('Als Sieg beenden')} <kbd>Enter</kbd></button>` +
    `<button class="btn" data-act="onward">${T('Weiter in die Unendlichkeit')}</button></div>` +
    keyHelp([KH.btn()]),   // Enter steht auf dem Knopf
  // Bewusste Wahl: Esc tut nichts, die Leertaste auch nicht
  e => { if (buttonNav(e)) return; if (e.code === 'Enter') { e.preventDefault(); finish(); } }, { finish, onward }, null, { noSpace: true });
  Tutorial.learn('endless', false);   // der Dialog erklärt es selbst – der Eintrag kommt still ins Handbuch
};
