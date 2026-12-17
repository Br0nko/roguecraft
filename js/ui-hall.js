'use strict';
// Ehrenhalle: Abenteuer, Tages-Herausforderung, Funde, Erfolge, Statistik, Ruf.
// (Teil der Oberfläche – früher main.js; Reihenfolge in index.html beachten: Code beim Laden nutzt nur Früheres)

// ---------------------------------------------------------------- Ehrenhalle

// Kennzahl-Kachel: große Zahl, Beschriftung, optional eine kleine Zusatzzeile (Abschlussbildschirm, Statistik)
const statTile = (value, label, sub = '') => `<div class="stat-tile"><b>${typeof value === 'number' ? value.toLocaleString(Settings.lang) : value}</b><span>${label}</span>${sub ? `<small>${sub}</small>` : ''}</div>`;

const HALL_TABS = [['runs', 'Abenteuer'], ['daily', 'Tages-Herausforderung'],
  ['finds', 'Besondere Funde'], ['achv', 'Erfolge'], ['rep', 'Ruf'], ['stats', 'Statistik']];

// Gegner bzw. Boss zu einem Schlüssel (für Statistik und Todesursachen)
const monsterByKey = key => MONSTERS[key] || BOSSES.find(b => b.key === key) || minibossByKey(key) || null;

// Einzahl/Mehrzahl für die Zählwörter der Ehrenhalle
const nBosses = n => (n === 1 ? T('1 Boss') : T`${n} Bosse`);
const nWins = n => (n === 1 ? T('1 Sieg') : T`${n} Siege`);
// Tiefste Ebene: Lebenszeitwert, notfalls aus dem Verlauf
const hallDeepest = () => Math.max(maxDepth(Meta.data), ...History.list.map(e => e.depth));
const hallDate = d => new Date(d).toLocaleDateString(Settings.lang === 'en' ? 'en-GB' : 'de-DE');

// Statistik über alle Abenteuer in drei Ansichten: 'total' (Summen als Kacheln), 'classes' (Klassen & Völker), 'foes' (Gegner)
const STAT_VIEWS = [['total', 'Gesamt'], ['classes', 'Klassen & Völker'], ['foes', 'Gegner']];
function statsHtml(view = 'total') {
  const L = History.list, lt = Meta.data.lifetime;
  if (!lt.runs && !L.length) return emptyState(T('Noch keine Abenteuer beendet. Euer erster Held wartet!'));
  const top = (map, n = 8) => Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, n);
  const avgOf = runs => (runs.length ? fmtNum(runs.reduce((s, e) => s + e.depth, 0) / runs.length) : '–');
  // Reihenfolge wie in der Heldenauswahl; in der Tabelle nur gespielte Klassen (wie bei den Völkern)
  const clsRuns = classOrder().map(c => ({ c, runs: L.filter(e => e.cls === c.id) }));
  if (view === 'classes') {
    const head = name => `<tr><th>${name}</th><th>${T('Abenteuer')}</th><th>${T('Siege')}</th><th>${T('Beste Ebene')}</th><th>${T('Ø Ebene')}</th></tr>`;
    const line = (label, color, runs, best) => `<tr><td${color ? ` style="color:${color}"` : ''}>${label}</td><td>${runs.length || '–'}</td>` +
      `<td>${runs.filter(e => e.outcome === 'win').length || '–'}</td><td>${best || '–'}</td><td>${avgOf(runs)}</td></tr>`;
    const clsRows = clsRuns.filter(({ c, runs }) => runs.length || lt.classDepth[c.id]).map(({ c, runs }) => line(c.name, c.color, runs, Math.max(lt.classDepth[c.id] || 0, ...runs.map(e => e.depth)))).join('');
    const raceRows = RACES.map(r => ({ r, runs: L.filter(e => e.race === r.id) })).filter(x => x.runs.length)
      .map(({ r, runs }) => line(`${raceIcon(r.id)} ${r.name}`, '', runs, Math.max(...runs.map(e => e.depth)))).join('');
    return '<div class="set-body stats-cols">' +
      `<div><div class="inv-h">${T('Klassen')}</div><table class="hall stats-table">${head(T('Klasse'))}${clsRows}</table></div>` +
      `<div><div class="inv-h">${T('Völker')}</div>${raceRows ? `<table class="hall stats-table">${head(T('Volk'))}${raceRows}</table>` : `${emptyState('–')}`}</div></div>`;
  }
  if (view === 'foes') {
    const deaths = {};
    for (const e of L) if (e.outcome === 'dead' && e.killerKey) deaths[e.killerKey] = (deaths[e.killerKey] || 0) + 1;
    const kills = Object.fromEntries(Object.entries(Codex.data.monsters).map(([k, v]) => [k, v.kills || 0]).filter(([, v]) => v > 0));
    const monRow = ([key, n]) => { const m = monsterByKey(key);
      return m ? `<tr data-cx="${key}"><td><b style="color:${m.color}">${esc(m.glyph)}</b> ${esc(m.name)}</td><td>×${n}</td></tr>` : ''; };
    const table = (map, empty) => { const rows = top(map).map(monRow).join(''); return rows ? `<table class="cd-stats stats-foes">${rows}</table>` : emptyState(empty); };
    // Bosse getrennt (in ihrer Reihenfolge) – in der Liste der häufigsten Gegner gingen sie unter
    const isBoss = k => BOSSES.some(b => b.key === k);
    const foeKills = Object.fromEntries(Object.entries(kills).filter(([k]) => !isBoss(k)));
    const bossRows = BOSSES.filter(b => kills[b.key]).map(b => monRow([b.key, kills[b.key]])).join('');
    return '<div class="set-body stats-cols">' +
      `<div><div class="inv-h">${T('Häufigste Todesursachen')}</div>${table(deaths, T('Noch kein Held gefallen.'))}` +
      `<div class="inv-h">${T('Besiegte Bosse')}</div>${bossRows ? `<table class="cd-stats stats-foes">${bossRows}</table>` : `${emptyState('–')}`}</div>` +
      `<div><div class="inv-h">${T('Meistbesiegte Gegner')}</div>${table(foeKills, '–')}</div></div>`;
  }
  const fav = clsRuns.slice().sort((a, b) => b.runs.length - a.runs.length)[0];
  const achDone = ACHIEVEMENTS.filter(a => Meta.data.achievements[a.id]).length;
  return '<div class="set-body"><div class="stat-tiles t4">' +
    statTile(lt.runs || 0, T('Abenteuer'), `${T`${lt.deaths || 0} gestorben`} · ${nWins(lt.wins || 0)}`) +
    statTile(hallDeepest(), T('Tiefste Ebene')) + statTile(lt.maxLevel || 0, T('Höchste Stufe')) +
    statTile(fav && fav.runs.length ? `<span style="color:${fav.c.color}">${fav.c.name}</span>` : '–', T('Lieblingsklasse'), fav && fav.runs.length ? `×${fav.runs.length}` : '') +
    statTile(lt.kills || 0, T('Gegner besiegt')) + statTile(lt.bosses || 0, T('Bosse besiegt')) + statTile(lt.elites || 0, T('Elite-Gegner besiegt')) + statTile(lt.rares || 0, T('Rare Gegner besiegt')) +
    statTile(lt.turns || 0, T('Runden gespielt')) + statTile(lt.goldTotal || 0, T('Gold gesammelt')) +
    statTile(`${achDone}/${ACHIEVEMENTS.length}`, T('Erfolge'), T`${Meta.data.totalFame} Ruhm verdient`) + '</div></div>';
}

// focus: Verlaufseintrag, der markiert und gewählt wird (vom Abschlussfenster aus)
// keep: Zustand bei der Rückkehr aus einem Unterfenster (Auswahl je Reiter, Ansicht, Filter)
function openHall(tab = 'runs', focus = null, keep = null) {
  const selBy = keep ? keep.selBy : {};
  let sel = selBy[tab] || 0, statView = keep ? keep.statView : 'total';
  // sort: 'best' = Bestenliste (Ebene, Stufe …), 'recent' = neueste zuerst · rar: Seltenheit der Funde
  const f = keep ? keep.f : { cls: 'all', race: 'all', outcome: 'all', sort: focus ? 'recent' : 'best', rar: 'all' };
  const FILTERS = { cls: ['all', ...CLASSES.map(c => c.id)], race: ['all', ...RACES.map(r => r.id)], sort: ['best', 'recent'],
    outcome: ['all', 'dead', 'quit', 'win'], rar: ['all', '4', '5'] };
  const filterKeys = () => (tab === 'runs' ? (History.list.length ? ['cls', 'race', 'sort', 'outcome'] : []) : tab === 'finds' && Codex.data.notable.length ? ['cls', 'rar'] : []);
  // Neu-Markierung der Erfolge: was seit dem letzten Blick errungen wurde, bleibt in diesem Fenster markiert
  const seenAt = Meta.data.achvSeen || 0;
  let achvVisited = false;
  const lt = Meta.data.lifetime, d = dailyInfo();
  const rows = () => (tab === 'achv' ? achievementsGrouped()
    : tab === 'finds' ? notableFinds().filter(n => (f.cls === 'all' || (n.cls && n.cls.id === f.cls)) && (f.rar === 'all' || n.rarity === Number(f.rar)))
    // Tages-Herausforderung: neueste Tage zuerst, innerhalb eines Tages nach Ebene
    : tab === 'daily' ? History.list.filter(e => e.daily).sort((a, b) => b.daily.localeCompare(a.daily) || b.depth - a.depth || b.level - a.level).slice(0, 30)
    : f.sort === 'best' ? History.ranked(f).slice(0, 25) : History.filtered(f).slice(0, 25));
  if (focus) sel = Math.max(0, rows().indexOf(focus));
  const chip = (key, value, label, color) => `<button class="race ${f[key] === value ? 'sel' : ''}" data-act="f:${key}:${value}"${color ? ` style="color:${color}"` : ''}>${label}</button>`;
  const fLabel = (key, label) => `<span class="rp-label">${label} <kbd>${filterKeys().indexOf(key) + 1}</kbd></span>`;
  // Filter nur für Klassen und Völker, die in der jeweiligen Liste vorkommen (Reihenfolge wie in der Heldenauswahl)
  const usedCls = () => new Set(tab === 'finds' ? notableFinds().map(n => n.cls && n.cls.id) : History.list.map(e => e.cls));
  const usedRace = () => new Set(History.list.map(e => e.race));
  const clsChips = () => { const used = usedCls();
    return `<div class="hall-filters">${fLabel('cls', T('Klasse'))}${chip('cls', 'all', T('Alle'))}${classOrder().filter(c => used.has(c.id)).map(c => chip('cls', c.id, c.name, c.color)).join('')}</div>`; };
  const newAchv = ACHIEVEMENTS.filter(a => (Meta.data.achievements[a.id] || 0) > seenAt).length;
  // Kopfzeile wie im Vermächtnis: Stand links, Wert rechts
  const headLine = () => {
    const achDone = ACHIEVEMENTS.filter(a => Meta.data.achievements[a.id]).length;
    if (tab === 'achv') return [T`Erfolge ${achDone}/${ACHIEVEMENTS.length}`,
      `${T('Ruhm:')} <b class="gold">${Meta.data.fame}</b> <small class="muted">${T`(insgesamt ${Meta.data.totalFame})`}</small>`];
    if (tab === 'daily') {
      const today = History.list.filter(e => e.daily === d.day), best = Math.max(0, ...today.map(e => e.depth));
      const tip = esc(T`Seed ${d.seed} · ${d.mod.name}: ${d.mod.desc} Für alle gleich.`);
      return [`<span data-tip="${tip}">${T('Heute:')} <span style="color:${d.cls.color}">${d.cls.name}</span> · <span style="color:${d.mod.color}">${d.mod.name}</span> <small class="muted">ⓘ</small></span>`,
        today.length ? T`Heute gespielt: Ebene <b>${best}</b>` : `<span class="gold">${T('Heute noch offen – Start im Hauptmenü')}</span>`];
    }
    if (tab === 'finds') {
      const all = notableFinds();
      return [T`Funde ${all.length}`, `<span style="color:${RARITIES[R_EPIC].color}">${T`Episch ${all.filter(n => n.rarity === R_EPIC).length}`}</span> · ` +
        `<span style="color:${RARITIES[R_LEGEND].color}">${T`Legendär ${all.filter(n => n.rarity === R_LEGEND).length}`}</span>`];
    }
    if (tab === 'stats') return [T`Abenteuer ${lt.runs || 0}`, T`Erfolge ${achDone}/${ACHIEVEMENTS.length}`];
    if (tab === 'rep') { const zs = Object.keys(FACTIONS), top = REP_LEVELS.length - 1;
      return [T`Fraktionen ${zs.length}`, `${T(REP_LEVELS[top][1])} <b>${zs.filter(z => repLevel(z) === top).length}/${zs.length}</b>`]; }
    return [`${T`Abenteuer ${lt.runs || 0}`} · ${nWins(lt.wins || 0)}`, T`Tiefste Ebene: <b>${hallDeepest()}</b>`];
  };
  const head = () => {
    const [left, right] = headLine();
    return `<h2>${T('Ehrenhalle')}</h2><div class="cx-tabs">` +
      tabStrip(HALL_TABS, tab, id => (id === 'achv' && newAchv && !achvVisited ? '<span class="cx-new"></span>' : '')) + '</div>' +
      `<div class="legacy-head"><span class="muted">${left}</span><span>${right}</span></div>`;
  };
  // Gewählter Erfolg (für Titel-Knopf und Enter)
  const curAchv = () => { const all = achievementsGrouped(); return all[clamp(sel, 0, all.length - 1)].a; };
  const toggleTitle = () => {
    const a = curAchv();
    if (Meta.data.title === a.id) Meta.data.title = '';
    else if (a.title && Meta.data.achievements[a.id]) Meta.data.title = a.id;
    else return;
    Meta.save(); draw();
  };
  // Bei den Erfolgen: Titel des gewählten Erfolgs tragen (erscheint hinter dem Namen künftiger Helden in der Ehrenhalle)
  const titleBtn = () => {
    if (tab !== 'achv') return '';
    const a = curAchv();
    if (!a.title) return '';
    if (Meta.data.title === a.id) return `<button class="btn primary" data-act="title">${T`Titel „${a.title}“ ablegen`} <kbd>Enter</kbd></button>`;
    const ok = Meta.data.achievements[a.id];
    return `<button class="btn primary ${ok ? '' : 'disabled'}" data-act="title">${T`Titel „${a.title}“ tragen`} <kbd>Enter</kbd></button>`;
  };
  // Hilfezeile je Reiter (einheitlich: wählen · Aktion · Reiter · schließen)
  // Ohne Einträge bzw. Filter nur Reiter und Schließen
  const HELP = () => ({
    runs: History.list.length ? [KH.sel(), ['↑', T('filtern')]] : [],   // Enter steht auf dem Knopf „Seed kopieren“
    daily: rows().length ? [KH.sel()] : [],
    finds: Codex.data.notable.length ? [KH.sel(), ['↑', T('filtern')]] : [],
    achv: [KH.sel()],   // Enter steht auf dem Titel-Knopf
    stats: [['← →', T('umschalten')], ['↑ ↓', T('scrollen')]],
    rep: [],
  })[tab];
  const copyBtn = () => ((tab === 'runs' || tab === 'daily') && rows()[sel] ? `<button class="btn primary" data-act="copy">${T('Seed kopieren')} <kbd>Enter</kbd></button>` : '');
  const foot = () => `<div class="ov-btns">${titleBtn()}${copyBtn()}${closeBtn()}</div>` + keyHelp([...HELP(), KH.tab(), KH.close()]);
  // Feste Fenstergröße für alle Reiter (setwin); nur Tabelle bzw. Liste scrollen
  const show = body => { OV.html = head() + body + foot(); $('overlay-box').classList.add('wide', 'setwin'); };
  // Funde und Erfolge: Liste über die ganze Breite, Details als Tooltip (Maus: Überfahren, Tastatur: gewählte Zeile)
  const list = (items, empty, filters = '') => {
    show(`${filters}<div class="shop-list set-body">${items || emptyState(empty)}</div>`);
    tipSelected('.shop-row.sel[data-tip]');
  };
  const drawFinds = () => {
    const finds = rows();
    sel = clamp(sel, 0, Math.max(0, finds.length - 1));
    const filters = Codex.data.notable.length ? clsChips() + `<div class="hall-filters">${fLabel('rar', T('Seltenheit'))}${chip('rar', 'all', T('Alle'))}` +
      `${chip('rar', '4', RARITIES[4].name, RARITIES[R_EPIC].color)}${chip('rar', '5', RARITIES[5].name, RARITIES[R_LEGEND].color)}</div>` : '';
    list(finds.map((n, i) => `<div class="shop-row ${i === sel ? 'sel' : ''}" data-act="r${i}"` +
      `${tipAttr(n.detail())}>` +
      `<span class="row-ic">${n.item ? itemIcon(n.item) : ''}</span>` +
      `<div><span style="color:${n.color}">${esc(n.name)}</span><br><small class="muted">${T`${esc(n.clsName)} · Ebene ${n.depth}`}${n.date ? ' · ' + hallDate(n.date) : ''}</small></div></div>`).join(''),
    Codex.data.notable.length ? T('Keine Funde für diesen Filter.') : T`Noch keine epischen oder legendären Funde (die letzten ${NOTABLE_MAX} werden hier gespeichert).`, filters);
  };
  // Erfolge nach Gruppen, mit Überschrift und Fortschritt je Gruppe
  const drawAchv = () => {
    const all = achievementsGrouped();
    sel = clamp(sel, 0, all.length - 1);
    // Nur speichern, wenn es wirklich neue Erfolge gab (ein bloßer Blick ändert sonst nichts)
    if (!achvVisited) { achvVisited = true; if (newAchv) { Meta.data.achvSeen = Date.now(); Meta.save(); } }
    const groupHead = g => { const xs = all.filter(x => x.group === g), done = xs.filter(x => Meta.data.achievements[x.a.id]).length;
      return `<div class="cx-group">${T(g)} <small class="muted">${done}/${xs.length}</small></div>`; };
    list(all.map(({ a: x, group }, i) => { const when = Meta.data.achievements[x.id];
      const head = i === 0 || all[i - 1].group !== group ? groupHead(group) : '';
      const prog = !when && x.progress ? x.progress(Meta.data) : null;
      const tip = `<div class="tt-title" style="color:${when ? 'var(--gold)' : 'var(--dim)'}">${esc(x.name)}</div><div class="tt-desc">${esc(x.desc)}</div>` +
        `<div class="tt-cmp">${when ? T`Errungen am ${hallDate(when)}` : T('Noch nicht errungen')}</div>`;
      return head + `<div class="shop-row ${i === sel ? 'sel' : ''}" data-act="r${i}"${tipAttr(tip)}><span style="color:${when ? 'var(--gold)' : 'var(--dim)'}">${when ? '✓' : '○'} ${esc(x.name)}</span>` +
        (when > seenAt ? '<span class="cx-new"></span>' : '') +
        (x.title ? ` <small class="${Meta.data.title === x.id ? 'up' : 'muted'}">${Meta.data.title === x.id ? '✓ ' : ''}${T`Titel: ${esc(x.title)}`}</small>` : '') +
        `<span class="ach-right">${prog ? `<small class="${prog[0] > 0 ? 'up' : 'muted'}">${Math.min(prog[0], prog[1])}/${prog[1]}</small>` : ''}<b class="price ${when ? '' : 'muted'}">${x.fame} ${T('Ruhm')}</b></span></div>`; }).join(''), '');
  };
  // Ausgang des Abenteuers als Text (Detailzeile)
  const outcomeText = e => {
    if (e.outcome === 'win') return `<span class="gold">♛ ${T('Sieg über die Leere')}</span>`;
    if (e.outcome === 'quit') return `<span class="muted">✗ ${T`Aufgegeben auf Ebene ${e.depth}`}</span>`;
    const m = e.killerKey && monsterByKey(e.killerKey);
    return `<span class="down">✝ ${m ? T`Getötet von ${esc(m.name)} auf Ebene ${e.depth}` : T`Gestorben auf Ebene ${e.depth}`}</span>`;
  };
  // Ruf: je Zone eine Fraktion – Stufe, Fortschritt zur nächsten Stufe und Händlerrabatt in der Zone
  const drawRep = () => {
    const rows = ZONES.filter(z => FACTIONS[z.id]).map(z => {
      const lv = repLevel(z.id), lo = REP_LEVELS[lv][0], nx = repNext(z.id), cur = repOf(z.id), disc = Math.round(REP_DISCOUNT * 100 * lv);
      const prog = nx ? bar(cur - lo, nx[0] - lo, 'small rep', `${cur}/${nx[0]}`, '#7fc8ff') : bar(1, 1, 'small rep', T('höchste Stufe'), '#7fc8ff');
      return `<tr><td>${esc(T(FACTIONS[z.id]))}</td><td class="muted">${esc(z.name)}</td><td style="color:${lv ? '#7fc8ff' : 'var(--dim)'}">${repName(z.id)}</td>` +
        `<td class="rep-prog">${prog}</td><td>${disc ? `<span class="up">−${disc}%</span>` : '<span class="muted">–</span>'}</td></tr>`;
    }).join('');
    show(`<div class="set-body"><table class="hall rep-table"><tr><th>${T('Fraktion')}</th><th>${T('Zone')}</th><th>${T('Stufe')}</th><th>${T('Fortschritt')}</th><th>${T('Rabatt')}</th></tr>${rows}</table>` +
      `<p class="small muted center">${T`Ruf gibt es für Ebenen-Quests, Langzeit-Quests und Spenden in der Taverne. Jede Stufe senkt die Preise in der Zone um ${Math.round(REP_DISCOUNT * 100)}%.`}</p></div>`);
  };
  const draw = () => {
    if (tab === 'achv') return drawAchv();
    if (tab === 'rep') return drawRep();
    if (tab === 'finds') return drawFinds();
    if (tab === 'stats') return show(`<div class="hall-filters"><span class="rp-label">${T('Ansicht')}</span>` +
      STAT_VIEWS.map(([id, name], i) => `<button class="race ${statView === id ? 'sel' : ''}" data-act="v:${id}">${T(name)} <kbd>${i + 1}</kbd></button>`).join('') + '</div>' + statsHtml(statView));
    const list = rows(), daily = tab === 'daily';
    sel = clamp(sel, 0, Math.max(0, list.length - 1));
    const clsOf = id => CLASSES.find(c => c.id === id);
    const raceOf = id => RACES.find(r => r.id === id);
    const cols = 8 - (daily ? 1 : 0);
    let rank = 0;
    const legend = esc(`<div class="tt-desc">${T('✝ gestorben · ✗ aufgegeben · ♛ Sieg · ☀ Tages-Herausforderung · H/M/M+ Heroisch/Mythisch/Mythisch+')}</div>`);
    const table = list.length ? `<table class="hall"><tr><th>#</th><th data-tip="${legend}">${T('Held')} <small class="muted">ⓘ</small></th><th>${T('Klasse')}</th><th>${T('Volk')}</th>` +
      `<th>${T('Stufe')}</th><th>${T('Ebene')}</th><th>${T('Gegner')}</th>${daily ? '' : `<th>${T('Datum')}</th>`}</tr>` +
      list.map((e, i) => {
        const c = clsOf(e.cls), rc = raceOf(e.race);
        // Tages-Herausforderung: Zwischenüberschrift je Tag mit Klasse und Modifikator; Rang innerhalb des Tages
        let group = '';
        if (daily && (i === 0 || list[i - 1].daily !== e.daily)) {
          // Klasse aus dem Eintrag (nicht neu berechnet – mit jeder neuen Klasse verschiebt sich die Auswahl vergangener Tage)
          const di = dailyInfo(new Date(e.daily + 'T12:00')), dc = clsOf(e.cls) || di.cls;
          group = `<tr class="hall-group"><td colspan="${cols}">${hallDate(e.daily + 'T12:00')} · <span style="color:${dc.color}">${dc.name}</span> · <span style="color:${di.mod.color}">${di.mod.name}</span></td></tr>`;
          rank = 0;
        }
        rank = daily ? rank + 1 : i + 1;
        const mine = focus && e === focus ? ` <small class="gold">◄ ${History.isRecord(e) ? T('Neuer Rekord!') : T('Dieses Abenteuer')}</small>` : '';
        return group + `<tr class="${i === sel ? 'sel' : ''}" data-act="r${i}"><td>${rank}</td>` +
          `<td>${e.outcome === 'dead' ? '<span class="down">✝</span>' : e.outcome === 'win' ? '<span class="gold">♛</span>' : '<span class="muted">✗</span>'} ${esc(e.name)}${e.title ? ` <small class="muted">${esc(titleName(e.title))}</small>` : ''}` +
          `${diffBadge(e.difficulty, e.mplus)}${e.daily && !daily ? ` <span class="gold" data-tip="${esc(T('Tages-Herausforderung'))}">☀</span>` : ''}${mine}</td>` +
          `<td style="color:${c ? c.color : 'var(--dim)'}">${c ? c.name : '?'}</td><td>${rc ? rc.name : '?'}</td>` +
          `<td>${e.level}</td><td><b>${e.depth}</b></td><td>${e.kills}</td>${daily ? '' : `<td class="muted">${hallDate(e.date)}</td>`}</tr>`;
      }).join('') + '</table>'
      : daily ? emptyState(T('Noch keine Tages-Herausforderung gespielt.'))
        : emptyState(History.list.length ? T('Keine Abenteuer für diesen Filter.') : T('Noch keine Abenteuer beendet. Euer erster Held wartet!'));
    const e = list[sel];
    const D = e && DIFFICULTIES[e.difficulty] && diffInfo(e.difficulty, e.mplus), spec = e && e.spec && SPECS[e.spec];
    const detail = `<div class="hall-detail">` + (e ? outcomeText(e) +
      (spec ? ` · ${spec.name}` : '') + (e.schools || []).filter(([x]) => SCHOOLS[x]).map(([x, n]) => ` · <span style="color:${SCHOOLS[x].color}">${esc(T(SCHOOLS[x].name))} ${n}</span>`).join('') + (D && e.difficulty !== 'normal' ? ` · <span style="color:${D.color}">${D.name}</span>` : '') +
      `<br><small>${T`${e.turns} Runden`} · ${T`${e.gold} Gold gesammelt`} · ${nBosses(e.bosses || 0)} · ${T`Seed ${esc(e.seed)}`}</small>` : '') +
      `</div>`;
    // Filter erst, wenn es überhaupt Abenteuer gibt
    show((daily || !History.list.length ? '' : clsChips() +
      `<div class="hall-filters">${fLabel('race', T('Volk'))}${chip('race', 'all', T('Alle'))}${RACES.filter(r => usedRace().has(r.id)).map(r => chip('race', r.id, r.name)).join('')}</div>` +
      `<div class="hall-filters">${fLabel('sort', T('Sortierung'))}${chip('sort', 'best', T('Beste'))}${chip('sort', 'recent', T('Neueste'))}` +
      `<span class="rp-label hall-gap">${T('Ausgang')} <kbd>4</kbd></span>${chip('outcome', 'all', T('Alle'))}${chip('outcome', 'dead', T('Gestorben'))}${chip('outcome', 'quit', T('Aufgegeben'))}${chip('outcome', 'win', T('Sieg'))}</div>`) +
      `<div class="set-body">${table}</div>${detail}`);
  };
  const setTab = id => { selBy[tab] = sel; tab = id; sel = selBy[id] || 0; hideTip(); draw(); revealRow($('overlay-box').querySelector('.set-body .sel')); Tutorial.win('hall:' + tab); };
  const step = dir => { setTab(cycleTab(HALL_TABS, tab, dir)); };
  // Filter per Ziffer weiterschalten (Umschalt: rückwärts)
  const cycle = (key, dir) => { const used = key === 'cls' ? usedCls() : key === 'race' ? usedRace() : null;
    const xs = key === 'cls' ? ['all', ...classOrder().map(c => c.id).filter(id => used.has(id))] : used ? FILTERS[key].filter(v => v === 'all' || used.has(v)) : FILTERS[key]; f[key] = xs[(xs.indexOf(f[key]) + dir + xs.length) % xs.length]; sel = 0; draw(); };
  const enter = () => {
    if (tab === 'achv') return toggleTitle();
    const e = (tab === 'runs' || tab === 'daily') && rows()[sel];
    if (e) copySeed(e.seed);
  };
  // Filterzeilen per Pfeil (auch Gamepad): ↑ über der ersten Zeile wechselt in die Filter, ← → schaltet, ↓ zurück zur Liste.
  // Statistik: ← → wechselt die Ansicht. fsel: gewählte Filterzeile (-1 = Liste)
  let fsel = -1;
  // Markiert die Zeile mit den Knöpfen des gewählten Filters (Sortierung und Ausgang teilen sich eine Zeile)
  const markFilters = () => { const k = fsel >= 0 ? filterKeys()[fsel] : null;
    $('overlay-box').querySelectorAll('.hall-filters').forEach(el => el.classList.toggle('kbd-sel', !!k && !!el.querySelector(`[data-act^="f:${k}:"]`))); };
  openOverlay('', e => {
    const c = e.code, fks = filterKeys();
    const up = isUp(c), down = isDown(c), dx = isLeft(c) ? -1 : isRight(c) ? 1 : 0;
    if (c === 'Escape' && fsel >= 0) { fsel = -1; return markFilters(); }
    if (c === 'Escape') return closeOverlay();
    if (c === 'Tab') { e.preventDefault(); fsel = -1; return step(e.shiftKey ? -1 : 1); }
    if (tab === 'stats' && dx) { e.preventDefault(); const i = STAT_VIEWS.findIndex(v => v[0] === statView); statView = STAT_VIEWS[(i + dx + STAT_VIEWS.length) % STAT_VIEWS.length][0]; return draw(); }
    if (fsel >= 0 && fks.length) {
      if (up) { e.preventDefault(); fsel = Math.max(0, fsel - 1); return markFilters(); }
      if (down) { e.preventDefault(); fsel++; if (fsel >= fks.length) fsel = -1; return markFilters(); }
      if (dx) { e.preventDefault(); cycle(fks[fsel], dx); return markFilters(); }
      if (c === 'Enter') { e.preventDefault(); fsel = -1; return markFilters(); }
    }
    if (up && sel === 0 && fks.length && tab !== 'stats') { e.preventDefault(); fsel = fks.length - 1; return markFilters(); }
    const digit = digitOf(c, 4), fk = digit && filterKeys()[digit - 1];
    if (fk) { e.preventDefault(); return cycle(fk, e.shiftKey ? -1 : 1); }
    if (c === 'Enter') { e.preventDefault(); return enter(); }
    // Statistik: 1–3 wählen die Ansicht · ↑ ↓ blättern (falls eine Tabelle doch einmal länger ist)
    const view = tab === 'stats' && digitOf(c, 3);
    if (view) { statView = STAT_VIEWS[view - 1][0]; return draw(); }
    const body = $('overlay-box').querySelector('.set-body');
    if (tab === 'stats' && body && (isUp(c) || isDown(c))) {
      e.preventDefault(); body.scrollTop += isUp(c) ? -SCROLL_STEP : SCROLL_STEP; return;
    }
    // Tastatur: gewählte Zeile in den sichtbaren Bereich holen
    const follow = () => revealRow($('overlay-box').querySelector('.set-body .sel'));
    if (isUp(c)) { e.preventDefault(); sel = Math.max(0, sel - 1); draw(); return follow(); }
    if (isDown(c)) { e.preventDefault(); sel++; draw(); return follow(); }
    if (c === 'Home' || c === 'End') { e.preventDefault(); sel = c === 'Home' ? 0 : 9999; draw(); return follow(); }
  }, {
    close: closeOverlay,
    title: toggleTitle,
    copy: () => enter(),
    dbl: a => { if (a[0] === 'r') { sel = Number(a.slice(1)); draw(); enter(); } },
    '*': a => {
      if (a.startsWith('t:')) return setTab(a.slice(2));
      if (a.startsWith('v:')) statView = a.slice(2);
      else if (a.startsWith('f:')) { const [, key, value] = a.split(':'); f[key] = value; sel = 0; }
      else if (a[0] === 'r') sel = Number(a.slice(1));
      draw();
    },
  });
  G.overlay.reopen = () => { selBy[tab] = sel; openHall(tab, null, { selBy, statView, f }); revealRow($('overlay-box').querySelector('.set-body .sel')); };
  draw();
  Tutorial.win('hall:' + tab);
  // Vom Abschlussfenster: das eigene Abenteuer sichtbar machen
  if (focus) revealRow($('overlay-box').querySelector('.set-body .sel'));
}
