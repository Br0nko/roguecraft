'use strict';
// Gamepad-Knopf im Handbuch: farbig wie in den Fenstern (Ⓐ grün, Ⓑ rot …)
const pk = combo => { const l = padLabel(combo); return `<b class="pad-k" style="--pc:${PAD_COLORS[l] || 'inherit'}">${l}</b>`; };
// Tutorial & Handbuch: Jede Spielmechanik ist ein Eintrag in GUIDE – beim ersten passenden Ereignis erscheint
// ein Hinweis auf der Karte, danach steht sie im Handbuch (Fenster „Handbuch“, Taste H). Noch nicht erlebte
// Mechaniken zeigt das Handbuch als „???“. Die Hinweise lassen sich in den Einstellungen abschalten – gesammelt wird trotzdem.

const TIPS_KEY = STORE_KEYS.tips;

// ---------------------------------------------------------------- Bilder
// Kleine Kartenszene als farbiges Zeichenraster. pal: Zeichen → Farbe oder [angezeigtes Zeichen, Farbe]
// opts.red / opts.hl: Felder "x,y" mit rotem bzw. goldenem Hintergrund · opts.cap: Bildunterschrift
const SCENE_COLORS = { '#': '#8a6a44', '.': '#6a5a48', '@': '#ffffff', '>': '#ffffff', '$': '#ffd100' };
function guideScene(rows, pal = {}, opts = {}) {
  const cell = (ch, x, y) => {
    const k = x + ',' + y, p = pal[ch];
    const [shown, color] = Array.isArray(p) ? p : [ch, p || SCENE_COLORS[ch] || '#e8dcc0'];
    const bg = (opts.red || []).includes(k) ? 'gd-red' : (opts.hl || []).includes(k) ? 'gd-hl' : '';
    const glyph = shown === '.' ? '·' : shown === ' ' ? ' ' : esc(shown);
    return `<span class="${bg}" style="color:${color}">${glyph}</span>`;
  };
  return `<div class="gd-pic"><pre class="gd-scene">${rows.map((r, y) => [...r].map((ch, x) => cell(ch, x, y)).join('')).join('\n')}</pre>` +
    (opts.cap ? `<div class="gd-cap">${opts.cap}</div>` : '') + '</div>';
}
// Nachgebaute Oberflächenteile (Leisten, Knöpfe, Chips) im selben Bildrahmen
const guideUi = (html, cap = '') => `<div class="gd-pic gd-ui">${html}${cap ? `<div class="gd-cap">${cap}</div>` : ''}</div>`;
const uiKey = (id, key) => `<span class="ab icon-btn gd-ab" style="--ic:${iconColor(id)}">${iconSvg(id)}<span class="ab-key">${esc(key)}</span></span>`;
const uiChip = (txt, turns, bad = false) => `<span class="fx ${bad ? 'fx-bad' : ''}">${txt} <b>${turns}</b></span>`;
// Zusatz zum Fensterhinweis der Personen – nur Inhaltliches (die Tasten stehen in der Hilfezeile des Fensters)
const NPC_USE = {
  fisher: 'Die Prozente zeigen die Chance je Truhenart beim nächsten Wurf.',
};
const npcScene = role => { const n = NPC_TYPES[role]; return guideScene(['#########', '#.......#', `#.@...N.#`, '#.......#', '#########'], { N: [n.glyph, n.color] }, { hl: ['6,2'] }); };
const kb = a => `<kbd>${esc(keyOf(a))}</kbd>`;

// ---------------------------------------------------------------- Einträge
// group: Gruppe im Handbuch · icon: Symbol (iconSvg) oder glyph: [Zeichen, Farbe] · short: Text des Hinweises auf der Karte
// body: Absätze im Handbuch · scene: Bild · hint: Text bei „???“ · test: Auslöser (fehlt er, schaltet nur Tutorial.learn frei)
// where: 'map' (Standard: Hinweis auf der Karte) · 'win' (nur als Fensterhinweis) · 'book' (nur im Handbuch, still freigeschaltet)
// where 'intro': Seite der Einführung beim ersten Abenteuer · hl: CSS-Selektoren, die beim Hinweis aufleuchten
// win: Fenster (ctx), in denen der Eintrag als Fensterhinweis erscheint · winTest(r, ctx): Bedingung dort · winShort: Text dort
const GUIDE_GROUPS = ['Einführung', 'Kampf', 'Beute & Ausrüstung', 'Personen', 'Welt', 'Fortschritt'];
const HL_CMD = c => `#actionbar [data-cmd="${c}"]`;
// Drei Spalten (breites Fenster) oder eine Seitenleiste rechts – vor dem ersten Spielbildschirm: breit annehmen
const uiWide = () => typeof panelsWide === 'undefined' || panelsWide !== false;
const HL_POTIONS = '#actionbar .ab.potion[data-n]';

const GUIDE = [
  // ---------- Einführung: Seiten zu Beginn des ersten Abenteuers (intro: Reihenfolge, introName/introText: Titel und Text der Seite)
  { id: 'turns', group: 'Einführung', name: 'Runden & Ziel', introName: 'Willkommen, Abenteurer!', icon: 'wait', where: 'intro', intro: 1,
    hint: 'Erscheint in der Einführung zu Beginn des ersten Abenteuers.',
    short: () => T`Steigt hinab und besiegt auf Ebene ${ZONE_LAST} das <b>Herz der Leere</b>. Die Welt bewegt sich nur, wenn Ihr handelt. Stirbt Euer Held, endet das Abenteuer – der gesammelte <b>Ruhm</b> bleibt für das Vermächtnis.`,
    body: () => [T('Jede Aktion kostet eine <b>Runde</b>. Solange Ihr nichts tut, steht die Welt still.'),
      T`${kb('wait')} <b>wartet</b> eine Runde und sucht dabei nach Fallen und Geheimtüren.`,
      T`<b>Ziel</b>: das Herz der Leere auf Ebene ${ZONE_LAST} besiegen – danach geht es auf Wunsch in die Unendlichkeit weiter.`,
      T('Stirbt Euer Held, endet das Abenteuer. Ruhm und Erfolge bleiben – Gold gilt nur im laufenden Abenteuer.')],
    scene: () => guideScene(['#########', '#.@...k.#', '#.......#', '#####>###'], { k: '#d9a441' }, { cap: T('Erst wenn Ihr handelt, handelt auch der Gegner') }) },
  { id: 'move', group: 'Einführung', name: 'Bewegen & Erkunden', icon: 'explore', where: 'intro', intro: 2, hl: [HL_CMD('explore'), HL_CMD('wait')],
    hint: 'Erscheint in der Einführung zu Beginn des ersten Abenteuers.',
    short: () => T`<b>Bewegen</b>: WASD, Pfeiltasten oder Klick auf die Karte. ${kb('explore')} <b>erkundet</b> automatisch, ${kb('wait')} <b>wartet</b> und sucht nach Fallen.`,
    body: () => [T('<b>Bewegen</b> mit WASD, den Pfeiltasten oder dem Ziffernblock; diagonal mit zwei Tasten (W+A) oder 7/9/1/3.'),
      T('Ein <b>Klick</b> auf die Karte läuft dorthin; beim Überfahren zeigt eine gelbe Spur den Weg.'),
      T`${kb('explore')} <b>erkundet</b> automatisch und hält bei Gegnern an.`],
    scene: () => guideScene(['###########', '#.........#', '#.@****...#', '#......*..#', '#......X..#', '###########'], { '*': ['·', '#ffd100'], X: ['·', '#ffd100'] }, { hl: ['7,4'], cap: T('Klick auf ein Feld: der Weg wird angezeigt') }) },
  { id: 'ui', group: 'Einführung', name: 'Die Oberfläche', icon: 'char', where: 'intro', intro: 3, hl: ['#game-left', '#game-right', '#actionbar'],
    hint: 'Erscheint in der Einführung zu Beginn des ersten Abenteuers.',
    // Text und Bild folgen dem aktuellen Aufbau: breite Fenster drei Spalten, sonst eine Seitenleiste rechts (layoutPanels, ui-settings.js)
    short: () => uiWide()
      ? T('<b>Links</b>: Charakter, Ziel, Begleiter, Log. <b>Rechts</b>: Minikarte, Effekte, Gegner in Sicht, Ebene. <b>Unten</b>: Aktionsleiste. <b>Oben</b>: Zone, Ebene, Gold.')
      : T('<b>Rechts</b>: Charakter, Ziel, Begleiter, Effekte, Minikarte, Log. <b>Unten</b>: Aktionsleiste. <b>Oben</b>: Zone, Ebene, Gold.'),
    body: () => [...(uiWide()
      ? [T('<b>Links</b>: Charakter, Ziel, Begleiter und Log.'),
        T('<b>Rechts</b>: Minikarte (Klick: dorthin laufen), Effekte, Hinweise, „In Sicht“ (Klick: Ziel wählen) und „Diese Ebene“.')]
      : [T('<b>Rechts</b>: Charakter, Ziel, Begleiter, Effekte, Minikarte (Klick: dorthin laufen) und Log.')]),
      T('<b>Unten</b>: Aktionsleiste. <b>Oben</b>: Zone, Ebene, Gold und Modifikator.'),
      T`Das <b>Log-Fenster</b> ${kb('log')} zeigt alle Meldungen zum Zurückblättern, mit Filtern für Kampf, Beute und Ereignisse.`],
    scene: () => guideUi(uiWide()
      ? `<div class="gd-mock"><div class="gd-mk l">${T('Charakter')}<br>${T('Ziel')}<br>${T('Begleiter')}<br><br>${T('Log')}</div>` +
        `<div class="gd-mk c">${T('Karte')}<br><small>${T('Aktionsleiste')}</small></div><div class="gd-mk r">${T('Minikarte')}<br>${T('Effekte')}<br><br>${T('In Sicht · Diese Ebene')}</div></div>`
      : `<div class="gd-mock"><div class="gd-mk c">${T('Karte')}<br><small>${T('Aktionsleiste')}</small></div>` +
        `<div class="gd-mk r">${T('Charakter')}<br>${T('Ziel')}<br>${T('Minikarte')}<br><br>${T('Log')}</div></div>`) },
  { id: 'handbook', group: 'Einführung', name: 'Das Handbuch', introName: 'Hinweise & Handbuch', icon: 'help', where: 'intro', intro: 4, hl: [HL_CMD('help')],
    hint: 'Erscheint in der Einführung zu Beginn des ersten Abenteuers.',
    short: () => T`Alles Weitere erklärt ein kurzer Hinweis, sobald es passiert. ${kb('help')} öffnet das <b>Handbuch</b> mit allen Hinweisen und der Legende.`,
    body: () => [T('Jeder Hinweis wird hier gesammelt; noch Unbekanntes steht als „???“ da.'),
      T`<b>Öffnen</b>: ${kb('help')}, F1 oder das ?-Symbol.`,
      T('Die <b>Legende</b> erklärt alle gesehenen Kartenzeichen, das <b>Kompendium</b> Gegner, Gegenstände und Talente.'),
      T('Hinweise lassen sich in den Einstellungen abschalten oder erneut zeigen.')],
    scene: () => guideUi(`${uiKey('help', keyOf('help'))} ${uiKey('codex', keyOf('codex'))}`, T('Handbuch und Kompendium in der Aktionsleiste')) },
  { id: 'gamepad', group: 'Einführung', name: 'Gamepad', glyph: ['◎', '#c8bb9c'], hint: 'Erscheint, sobald ein Gamepad verbunden ist.',
    test: () => Pad.connected(),
    short: () => T`<b>Gamepad</b> verbunden. ${pk('RT')} halten + ${pk('A')}/${pk('B')}/${pk('X')}/${pk('Y')} wirkt Fähigkeiten.`,
    body: () => [T('<b>Steuerkreuz / Stick</b>: bewegen (im Spiel auch diagonal), in Fenstern wählen.'),
      T('<b>Im Spiel</b>:'),
      [T`${pk('A')} Treppe · ${pk('B')} Erkunden · ${pk('X')} Warten · ${pk('Y')} Charakter`,
        T`${pk('LB')}/${pk('RB')}: Ziel wechseln`,
        T`${pk('RT')} halten + ${pk('A')}/${pk('B')}/${pk('X')}/${pk('Y')}/${pk('LB')}: Fähigkeiten 1–5`,
        T`${pk('LT')}: Heiltrank · ${pk('LT')} halten + ${pk('A')}/${pk('B')}/${pk('X')}: Manatrank, Befehl, Jetzt! · + Steuerkreuz: Zusatzleiste 1–4`,
        T`${pk('START')}: Spielmenü (auch Talente, Kompendium, Log) · ${pk('BACK')}: Questlog`,
        T('Rechter Stick ↑/↓: Karte vergrößern/verkleinern')],
      T('<b>In Fenstern</b>:'),
      [T`${pk('A')} bestätigen · ${pk('B')} schließen`,
        T`${pk('X')}/${pk('Y')}: Zweitaktionen (z. B. Zerstören, Sortieren) · ${pk('LB')}/${pk('RB')}: Reiter`]],
    scene: () => guideUi(`${pk('A')} ${T('Treppe')} · ${pk('B')} ${T('Erkunden')} · ${pk('X')} ${T('Warten')} · ${pk('Y')} ${T('Charakter')}`, T`${padLabel('RT')} halten: Fähigkeiten`) },

  // ---------- Kampf
  { id: 'enemy', group: 'Kampf', name: 'Gegner & Ziel', glyph: ['k', '#d9a441'], hint: 'Erscheint beim ersten Gegner in Sicht.',
    test: () => visibleEnemies().length > 0, hl: ['#target-frame', '#sight-list'],
    short: () => T`Ein Gegner! <b>Anvisieren</b>: ${kb('target')} oder Klick. <b>Angreifen</b>: hineinlaufen oder ${kb('ab1')}–${kb('ab4')}.`,
    body: () => [T`<b>Anvisieren</b> mit ${kb('target')} (⇧: rückwärts) oder per Klick, <b>angreifen</b> durch Hineinlaufen, ${kb('ab1')}–${kb('ab4')} oder einen zweiten Klick.`,
      T('Das <b>Zielfenster</b> zeigt die Werte und schätzt die nötigen Treffer.'),
      T('<b>„In Sicht“</b> listet alle sichtbaren Gegner nach Abstand; ein Klick wählt das Ziel.'),
      T('<span class="neutral">Gelber Name</span>: hat Euch noch nicht bemerkt. <span class="hostile">Rot</span> und <b style="color:var(--gold)">!</b>: hat Euch bemerkt.')],
    scene: () => guideScene(['#########', '#.......#', '#.@..k..#', '#.......#', '#########'], { k: '#d9a441' }, { hl: ['5,2'], cap: T('Anvisiertes Ziel') }) },
  { id: 'abilities', group: 'Kampf', name: 'Fähigkeiten & Reichweite', icon: 'talents', hint: 'Erscheint, wenn Euch ein Gegner bemerkt.',
    test: () => Tutorial.shown.has('enemy') && visibleEnemies().some(e => e.aware), hl: ['#actionbar .ab.ability[data-n]'],
    // Nur die schon erlernten Fähigkeiten nennen (die vierte kommt erst mit ihrer Stufe)
    short: () => T`<b>Fähigkeiten</b>: ${kb('ab1')}–${kb(RUN && RUN.player.level >= fourthLevel(RUN.player.cls) ? 'ab4' : 'ab3')}. Rot: außer Reichweite, gedimmt: zu wenig Ressource.`,
    win: ['char:skills'], winShort: () => T('Alle Fähigkeiten mit aktuellen Werten. ⇧ zeigt den Rechenweg.'),
    body: () => [T`Fähigkeiten liegen auf ${kb('ab1')}–${kb('ab4')} (ab der Spezialisierung auch ${kb('ab5')}) und wirken auf das Ziel.`,
      T`Die vierte Fähigkeit lernt Ihr auf Stufe ${fourthLevel(RUN ? RUN.player.cls : CLASSES[0])}, die fünfte mit der Spezialisierung auf Stufe ${SPEC_LEVEL}.`,
      T('Sie kosten Ressource und haben oft eine Abklingzeit. <b>Rot</b>: außer Reichweite, <b>gedimmt</b>: zu wenig Ressource.'),
      T`Werte stehen im Tooltip und im Charakterfenster ${kb('char')} („Zauberbuch“); ⇧ zeigt den Rechenweg.`,
      T('Beim Überfahren zeigt die Karte die Reichweite (blau) bzw. den Wirkungsbereich (orange).')],
    scene: () => guideScene(['###########', '#..bbbbb..#', '#..b@..k.b#', '#..bbbbb..#', '###########'], { b: ['·', '#60c0ff'], k: '#d9a441' }, { cap: T('Blau: Reichweite der Fähigkeit') }) },
  { id: 'resource', group: 'Kampf', name: 'Ressourcen', icon: 'mana', hint: 'Erscheint nach Eurem ersten Sieg.',
    test: r => r.stats.kills >= 1, hl: ['#player-frame'],
    short: () => T`Fähigkeiten kosten <b>${RUN.player.cls.res.name}</b> – die Leiste unter der Gesundheit.`,
    body: () => [T('Jede Klasse hat eine eigene Ressource unter der Gesundheitsleiste:'),
      [T('<b style="color:#ff0000">Wut</b> (Krieger): entsteht durch Schaden, verfällt außerhalb des Kampfes.'),
        T('<b style="color:#e8c81a">Energie</b> (Schurke): füllt sich schnell auf; Combopunkte verstärken Finishing-Moves.'),
        T('<b style="color:#2f6fe0">Mana</b>: regeneriert langsam, Manatränke helfen.'),
        T('<b style="color:#e8862a">Fokus</b> (Jäger): füllt sich stetig auf, außerhalb des Kampfes schneller.')]],
    scene: () => guideUi(bar(30, 38, 'hp', '30 / 38') + bar(45, 100, 'res', T('45 / 100 Wut'), CLASSES[0].res.color) + bar(60, 100, 'res', T('60 / 100 Mana'), CLASSES[1].res.color), T('Gesundheit und Ressource')) },
  { id: 'aggro', group: 'Kampf', name: 'Aggro', glyph: ['!', '#ffd100'], hint: 'Erscheint, wenn Euch mehrere Gegner zugleich angreifen.',
    test: () => visibleEnemies().filter(e => e.aware).length >= 2, hl: ['#sight-list'],
    short: () => T('Mehrere Gegner! Zieht sie einzeln heran, z. B. an eine Tür.'),
    body: () => [T('Bemerkt Euch ein Gegner, kämpfen Gegner in seiner Nähe mit.'),
      T('Zieht sie einzeln heran: aus der Ferne angreifen, zurückweichen, Engstellen wie Türen nutzen.'),
      T('„In Sicht“ zeigt, wie viele Euch schon bemerkt haben.'),
      T('<b>Bedrohung</b>: Gegner greifen an, wer ihnen am meisten Schaden zufügt oder in ihrer Nähe heilt. Tanks erzeugen doppelte Bedrohung; Verschwinden löscht sie.')],
    scene: () => guideScene(['############', '#....#.....#', '#.@..+..kk.#', '#....#..k..#', '############'], { k: '#d9a441', '+': ['.', '#6a5a48'] }, { hl: ['5,2'], cap: T('Die Tür als Engstelle nutzen') }) },
  { id: 'effects', group: 'Kampf', name: 'Stärkungen & Schwächungen', icon: 'might', hint: 'Erscheint beim ersten Effekt auf Euch.',
    test: r => r.player.effects.length > 0, hl: ['#buff-frame'],
    short: () => T('Ein Effekt! <b>Stärkungen</b> und <b>Schwächungen</b> (rot umrandet) stehen neben der Minikarte.'),
    win: ['char:effects'], winShort: () => T('Alle Segen, Effekte und dauerhaften Boni dieses Abenteuers.'),
    body: () => [T('<b>Stärkungen</b> und <b>Schwächungen</b> (rot umrandet) stehen neben der Minikarte, mit Restrunden.'),
      T`Überfahren zeigt die Wirkung; alle Effekte stehen auch im Charakterfenster ${kb('char')}. Effekte des Ziels zeigt das Zielfenster.`,
      T('Mondsegen und Tavernengerichte halten Ebenen statt Runden (⌛), „Erholt“ hält eine Zahl besiegter Gegner (✕).')],
    scene: () => guideUi(`<div class="fx-row">${uiChip(T('Macht'), 12)} ${uiChip(T('Schild') + ' 20', 5)} ${uiChip(T('Gift'), 4, true)}</div>`) },
  { id: 'elite', group: 'Kampf', name: 'Elite- & rare Gegner', glyph: ['g', '#ffb000'], hint: 'Erscheint beim ersten Elite- oder raren Gegner in Sicht.',
    test: () => visibleEnemies().some(e => e.elite || e.rare), hl: ['#target-frame'],
    short: () => T('Ein besonderer Gegner! <b>Elite-Gegner</b> haben Zusatzeigenschaften (Zielfenster), <b>rare Gegner</b> sind stark und tragen bessere Beute.'),
    body: () => [T('<b style="color:var(--elite)">Elite-Gegner</b> haben Zusatzeigenschaften (z. B. schnell, gepanzert, vampirisch); das Zielfenster nennt sie.'),
      T('<b style="color:var(--rare)">Rare Gegner</b> sind starke Einzelgänger mit besserer Beute.'),
      T('Ein Elite-Gegner jeder Ebene kann den Schlüssel zur Schatztruhe tragen.')],
    scene: () => guideScene(['#########', '#.......#', '#.@..g..#', '#.....w.#', '#########'], { g: '#ffb000', w: '#d0d8ff' }, { hl: ['5,2', '6,3'], cap: T('Elite (g) und rar (w)') }   /* Farben wie --elite und --rare */) },
  { id: 'boss', group: 'Kampf', name: 'Bosse', glyph: ['Ψ', '#ffb000'], hint: 'Erscheint auf der ersten Boss-Ebene.',
    test: r => visibleEnemies().some(e => e.boss) || (r.depth % 3 === 0 && r.stairsSealed), hl: ['#topbar'],
    short: () => T('Boss-Ebene! Die Treppe bleibt versiegelt, bis der <b>Boss</b> besiegt ist.'),
    body: () => [T('Auf jeder dritten Ebene wartet ein <b>Boss</b> (eigenes Symbol); solange er lebt, ist die Treppe versiegelt.'),
      T('Bosse sind viel stärker und lassen wertvolle Beute fallen. Wie Mini-Bosse und rare Gegner sind sie immun gegen Betäuben, Festhalten, Verlangsamen und Furcht.'),
      T('Manche haben besondere Kniffe:'),
      [T('Ein <b>Blick</b> trifft alles in Sichtlinie – Säulen geben Deckung.'),
        T('Ein <b>Schutzwächter</b> schirmt den Boss ab, bis er fällt.'),
        T('Am Ende zieht sich die Leere zu einem <b>Kreis</b> zusammen.')]],
    scene: () => guideScene(['###########', '#.........#', '#.@....Ψ..#', '#.........#', '#####>#####'], { 'Ψ': '#ffb000', '>': '#d03030' }, { cap: T('Versiegelte Treppe (rot)') }) },
  { id: 'telegraph', group: 'Kampf', name: 'Angekündigte Angriffe', glyph: ['×', '#ff4040'], hint: 'Erscheint beim ersten angekündigten Angriff.',
    test: r => r.entities.some(e => e.telegraph),
    short: () => T('Ein starker Angriff kündigt sich an! Verlasst die <b>roten Felder</b> – der Schlag trifft mit der nächsten Aktion des Gegners.'),
    body: () => [T('Starke Angriffe kündigen sich an: Die betroffenen Felder leuchten <b>rot</b> und werden mit der nächsten Aktion des Gegners getroffen.'),
      T('Explodierende Gegner schwellen vorher sichtbar an. Im Farbenblind-Modus tragen die Felder ein ×.'),
      T('Zauber gewöhnlicher Gegner brauchen eine Runde Vorbereitung (…) – eine Betäubung oder Furcht unterbricht sie.')],
    scene: () => guideScene(['###########', '#.........#', '#..xxx....#', '#..xKx.@..#', '#..xxx....#', '###########'], { K: '#ffb000', x: ['×', '#ffffff'] },
      { red: ['3,2', '4,2', '5,2', '3,3', '5,3', '3,4', '4,4', '5,4'], cap: T('Rote Felder: ausweichen!') }) },
  { id: 'miniboss', group: 'Kampf', name: 'Mini-Bosse', glyph: [Object.values(MINIBOSSES)[0].glyph, Object.values(MINIBOSSES)[0].color], hint: 'Erscheint beim ersten Mini-Boss in Sicht.',
    test: r => r.entities.some(e => e.miniboss && isVisible(e.x, e.y)),
    short: () => T('Ein <b>Mini-Boss</b>! Er kündigt starke Angriffe an und hinterlässt eine wertvolle Truhe.'),
    body: () => [T('<b>Mini-Bosse</b> streifen über Ebenen ohne Boss – höchstens einer je Ebene, immun gegen Betäuben, Festhalten, Verlangsamen und Furcht.'),
      T('Ihre Truhe enthält mindestens rare Beute, manchmal Legendäres.')],
    scene: () => guideScene(['###########', '#.........#', '#..xxx....#', '#..xMx.@..#', '#..xxx....#', '###########'], { M: Object.values(MINIBOSSES)[0].color, x: ['×', '#ffffff'] },
      { red: ['3,2', '4,2', '5,2', '3,3', '5,3', '3,4', '4,4', '5,4'], cap: T('Mini-Boss') }) },
  { id: 'lowhp', group: 'Kampf', name: 'Wenig Gesundheit & Erholung', icon: 'heal', hint: 'Erscheint, wenn Eure Gesundheit knapp wird.',
    test: r => r.player.hp < r.player.maxHp * LOW_HP, hl: ['#player-frame', HL_POTIONS],
    short: () => T`Wenig Gesundheit! Heiltrank ${kb('heal')} oder zurückziehen – außerhalb des Kampfes heilt jeder Schritt.`,
    body: () => [T('Außerhalb des Kampfes heilt jeder Schritt ein wenig Gesundheit.'),
      T`Nach ein paar ruhigen Runden geht es schneller – aber nur bis ${Math.round(OOC_CAP * 100)}% Eurer Gesundheit, darüber langsam.`,
      T`Schneller: Heiltränke ${kb('heal')}, Heilfähigkeiten, heilende Begleiter, Mondwasser und die Taverne.`,
      T('Phönixgewand, Ankh und Schutzengel retten vor dem Tod – nacheinander, nie zugleich.')],
    scene: () => guideUi(bar(8, 38, 'hp', '8 / 38'), T`Unter ${Math.round(LOW_HP * 100)}% Gesundheit: Vorsicht!`) },
  { id: 'potions', group: 'Kampf', name: 'Tränke & Abklingzeit', icon: 'heal', hint: 'Erscheint, wenn Ihr den ersten Trank findet.',
    test: () => Tutorial.gained('potion'), hl: [HL_POTIONS],
    short: () => { const mana = RUN.player.cls.res.kind === 'mana' ? T`, <b>Manatrank</b> ${kb('mana')}` : '';
      return T`Ein Trank! <b>Heiltrank</b> ${kb('heal')}${mana} – gemeinsame Abklingzeit von ${RUN ? potionCooldown() : 7} Runden.`; },
    body: () => [T`<b>Heiltrank</b> ${kb('heal')}, <b>Manatrank</b> ${kb('mana')} (nur Mana-Klassen).`,
      T`Alle Tränke teilen sich eine Abklingzeit von ${RUN ? potionCooldown() : 7} Runden; bis zu ${potionMax()} je Sorte – sie brauchen keinen Taschenplatz.`,
      T('Nachschub gibt es in Truhen und beim Händler; der <b>Handwerker</b> verbessert Tränke und lehrt Rezepturen.'),
      T('Was nicht mehr passt, bleibt neben der Truhe liegen.')],
    scene: () => guideUi(`${uiKey('heal', keyOf('heal'))} ${uiKey('mana', keyOf('mana'))}`, T('Tränke in der Aktionsleiste')) },
  { id: 'companions', group: 'Kampf', name: 'Begleiter & Befehle', glyph: ['@', '#7fc8ff'], hint: 'Erscheint, sobald Euch ein Begleiter folgt.',
    test: r => (r.pet && r.pet.hp > 0) || (r.ally && r.ally.hp > 0), hl: ['#pet-frame'],
    short: () => T('Ein Begleiter! Befehle im Begleiterfenster: <b>Angreifen</b>, <b>Folgen</b> oder <b>Passiv</b>.'),
    body: () => [T('Begleiter: Begleittier (Jäger), Leerwandler (Hexenmeister), befreiter Söldner oder Gefährte aus der Taverne. Von Söldner und Gefährte folgt Euch höchstens einer.'),
      T('Begleittier und Leerwandler wachsen mit Euch: Das Tier erhält ein Viertel Eures Waffenschadens, der Leerwandler die Hälfte Eurer Zaubermacht.'),
      T`<b>Angreifen</b>: greift Ziel und nahe Gegner an. <b>Folgen</b>: kämpft nur neben Euch. <b>Passiv</b>: greift nicht an, Heiler heilen weiter. ${kb('orders')} schaltet den Befehl weiter.`,
      T`Gefährten steigen mit Euch auf, tragen eigene Ausrüstung (Waffe, Rüstung, Schmuck) und haben eine Sonderfähigkeit („Jetzt!“, ${kb('burst')}).`],
    scene: () => guideScene(['#########', '#.......#', '#.@w..k.#', '#.......#', '#########'], { w: '#abd473', k: '#d9a441' }, { cap: T('Grün: verbündet') }) },

  // ---------- Beute & Ausrüstung
  { id: 'chest', group: 'Beute & Ausrüstung', name: 'Truhen', glyph: ['■', '#c08a50'], hint: 'Erscheint bei der ersten Truhe in Sicht.',
    test: r => r.items.some(it => it.type === 'chest' && isVisible(it.x, it.y)),
    short: () => T('Eine Truhe! Darauftreten öffnet sie.'),
    body: () => [T('Beute gibt es fast nur in <b>Truhen</b>: Gold, Tränke, Vorräte oder Ausrüstung. Darauftreten öffnet sie.'),
      T('Die Farbe zeigt den Wert (Holz → Prunk); wertvolle Truhen sind besser bewacht.'),
      T('„Diese Ebene“ zählt geöffnete und entdeckte Truhen.')],
    scene: () => guideScene(['###########', '#.........#', '#.@..1.2..#', '#......3.4#', '###########'], { 1: ['■', '#c08a50'], 2: ['■', '#1eff00'], 3: ['■', '#0070dd'], 4: ['■', '#a335ee'] }, { cap: T('Holz → Prunk') }) },
  { id: 'loot', group: 'Beute & Ausrüstung', name: 'Beute & Verbesserungen', icon: 'bag', hint: 'Erscheint bei Eurer ersten Ausrüstung.',
    test: r => r.player.bag.length > 0, hl: [HL_CMD('char')],
    short: () => T`Beute! ▲ markiert eine Verbesserung – ${kb('char')} öffnet die Taschen.`,
    win: ['char:gear'], hlWin: ['.charwin .bag'],
    winShort: () => T('▲ markiert eine Verbesserung gegenüber dem Angelegten.'),
    body: () => [T('Gefundene Ausrüstung passt immer zu Eurer Klasse. Ein grünes <b class="up">▲</b> markiert eine Verbesserung.'),
      T('Berechnet wird mit Euren echten Werten – Fähigkeiten, Talente, Spezialisierung, Grenzen von Krit und Tempo. Dahinter zeigt ein Schwert mehr Angriff, ein Schild mehr Verteidigung; der Tooltip nennt beides in Prozent.'),
      T`${kb('char')} öffnet das Charakterfenster: Pfeiltasten wählen, Enter legt an, X zerstört, ⇧ vergleicht.`],
    scene: () => guideUi(`<span class="gd-item" style="color:var(--good)">[${T('Schwert')}] <b class="up">▲${UP_SWORD}</b></span> <span class="gd-item" style="color:var(--good)">[${T('Helm')}] <b class="up">▲${UP_SHIELD}</b></span>`, T('▲ = besser als das Angelegte')) },
  { id: 'rarity', group: 'Beute & Ausrüstung', name: 'Seltenheit', glyph: ['[', '#0070dd'], hint: 'Erscheint im Charakterfenster, sobald ein seltener Gegenstand in Euren Taschen liegt.',
    where: 'win', win: ['char:gear'], winTest: r => r.player.bag.some(it => it.rarity >= R_UNCOMMON), hlWin: ['.charwin .bag'],
    short: () => T('Die Farbe zeigt die <b>Seltenheit</b>: grau, weiß, grün, blau, lila, orange – je seltener, desto stärker.'),
    body: () => [RARITIES.slice(0, 6).map(r => `<b style="color:${r.color}">${esc(r.name)}</b>`).join(' · '),
      T('Je seltener, desto höher die Werte und desto mehr Zusatzwerte (Tempo, Krit, Vielseitigkeit …).'),
      T('<b>Legendäres</b> gibt es von Bossen und aus besonderen Quellen, <b>Erbstücke</b> (hellblau) aus dem Vermächtnis.')],
    scene: () => guideUi(RARITIES.slice(0, 6).map(r => `<span class="gd-item" style="color:${r.color}">■</span>`).join(' ')) },
  { id: 'weapons', group: 'Beute & Ausrüstung', name: 'Waffen & Schildhand', glyph: [')', '#e8dcc0'], hint: 'Erscheint im Charakterfenster, sobald eine Waffe in Euren Taschen liegt.',
    where: 'win', win: ['char:gear'], winTest: r => r.player.bag.some(it => it.slot === 'weapon' || it.slot === 'offhand'), hlWin: ['.charwin .inv-col:first-child'],
    short: () => T('<b>Zweihänder</b> sind stärker, belegen aber die Schildhand. Überfahren vergleicht mit Eurer Waffe.'),
    body: () => [T('Plätze: Waffe, Schildhand, Kopf, Brust, Hände, Füße und Schmuck.'),
      T('<b>Zweihänder</b> machen mehr Schaden, belegen aber auch die Schildhand.'),
      T`Krieger, Schurke und Verstärkungs-Schamanen führen zwei Einhandwaffen; die Schildhand trifft mit ${Math.round(OFFHAND_DMG * 100)}% Schaden.`,
      T('Sonst je nach Klasse: Schild, Zauberfokus, Köcher oder Parierdolch.')],
    scene: () => guideUi(Object.values(SLOTS).map(s => `<span class="gd-item"><b>${esc(s.glyph)}</b> ${esc(s.name)}</span>`).join(' ')) },
  { id: 'compgear', group: 'Beute & Ausrüstung', name: 'Ausrüstung für Gefährten', glyph: ['▲', '#7fc8ff'], hint: 'Erscheint im Charakterfenster, sobald Euch ein Gefährte folgt.',
    where: 'win', win: ['char:gear'], winTest: () => typeof activeComp === 'function' && !!activeComp(), hlWin: ['.charwin .comp-panel'],
    short: () => T('Euer Gefährte trägt <b>Waffe</b>, <b>Rüstung</b> und <b>Schmuck</b>. G gibt ihm einen Gegenstand, <b class="comp-up">▲</b> markiert eine Verbesserung für ihn.'),
    body: () => [T('Gefährten haben drei Plätze: <b>Waffe</b> (keine Schildhand-Teile), <b>Rüstung</b> (Kopf, Brust, Hände oder Füße) und <b>Schmuck</b>.'),
      T('Alle Werte zählen; zur Rolle passende Ausrüstung wirkt stärker.'),
      T('<b>Sets</b> teilen sich Held und Gefährte: Tragt Ihr ein Teil und er das andere, zählt das Set für beide. <b>Legendäres</b> wirkt auch bei ihm.'),
      T('<b class="comp-up">▲</b> in den Taschen markiert eine Verbesserung für den Gefährten.')],
    scene: () => guideUi(`<span class="gd-item" style="color:var(--good)">[${T('Schwert')}] <b class="comp-up">▲</b></span>`, T('▲ (blau) = besser für Euren Gefährten')) },
  { id: 'consumables', group: 'Beute & Ausrüstung', name: 'Vorräte & Zusatzleiste', icon: 'might', hint: 'Erscheint beim ersten Elixier oder der ersten Schriftrolle.',
    test: () => Tutorial.gained('cons'), hl: ['#actionbar .ab-hot'],
    short: () => T('Ein Vorrat! Er liegt jetzt in der <b>Zusatzleiste</b> – ⇧+Ziffer setzt ihn ein.'),
    win: ['hotbar'], winShort: () => T('Wählt, was hier liegen soll – danach löst ⇧+Ziffer es aus.'),
    body: () => [T`<b>Schriftrollen</b> und <b>Bomben</b> wirken sofort und kosten keine Runde; <b>Elixiere</b> und <b>Proviant</b> halten bis zum Ende der Ebene. Im Gürtel tragt Ihr zusammen bis zu ${BELT_SIZE}.`,
      T('Es wirkt immer nur ein Elixier – ein neues ersetzt das alte. Ist der Gürtel voll, fragt ein Fund, welcher Vorrat weichen soll.'),
      T`Die <b>Zusatzleiste</b> (⇧+1–${HOTBAR_SIZE}) belegt Ihr per ⇧+Ziffer auf einem leeren Feld, Strg+⇧+Ziffer, Klick oder Hineinziehen.`],
    scene: () => guideUi(`<span class="ab hot empty gd-ab"><span class="ab-key">⇧1</span><span class="ab-name">+</span></span> ${uiKey('might', '⇧2')}`, T('Zusatzleiste')) },
  { id: 'bagfull', group: 'Beute & Ausrüstung', name: 'Taschen', icon: 'bag', hint: 'Erscheint, wenn Eure Taschen voll sind.',
    test: r => bagFull(r.player), hl: [HL_CMD('char')],
    short: () => T('Taschen voll! Verkauft beim Händler oder zerstört etwas (X im Charakterfenster).'),
    win: ['npc:merchant'], winTest: r => bagUsed(r.player) >= r.player.bagSize * 0.6, hlWin: ['#overlay-box [data-act="junk"]'],
    winShort: () => T('„Plunder verkaufen“ verkauft alles Graue und Weiße auf einmal.'),
    body: () => [T`Ausrüstung belegt je einen Platz; Vorräte liegen im Gürtel (bis zu ${BELT_SIZE}), Tränke brauchen keinen.`,
      T`Der Charakter-Knopf zeigt den Füllstand: gelb ab 80%, rot wenn voll. Höchstens ${BAG_MAX} Plätze.`,
      T`Mehr Platz: bis zu ${BAG_LEGACY_MAX} aus dem Vermächtnis und – getrennt davon – ${BAG_MERCHANT_UPS} Erweiterungen à ${BAG_UP_SLOTS} beim Händler.`,
      T('„Plunder verkaufen“ verkauft alles Graue und Weiße auf einmal.'),
      T('Kein Händler in der Nähe? Nutzt den <b>Ruhestein</b>.')],
    scene: () => guideUi(uiKey('char', keyOf('char')).replace('</span></span>', '</span><span class="ab-cost bag-full">12/12</span></span>'), T('Rot: Taschen voll')) },
  { id: 'key', group: 'Beute & Ausrüstung', name: 'Schlüssel & Schatztruhe', glyph: ['▣', '#ffd100'], hint: 'Erscheint bei der ersten Schatztruhe oder dem ersten Schlüssel.',
    test: r => !!(r.floor && (r.floor.key || r.items.some(it => it.type === 'chest' && it.locked && isVisible(it.x, it.y)))), hl: ['#floor-info'],
    short: () => T('Eine Schatztruhe! Den <b>Schlüssel</b> trägt ein Elite-Gegner dieser Ebene.'),
    body: () => [T('Die <b>Schatztruhe</b> (▣) öffnet nur ein Schlüssel (¬), den ein Elite-Gegner derselben Ebene trägt.'),
      T('Mit Schlüssel leuchtet die Truhe golden. Er gilt nur auf seiner Ebene.')],
    scene: () => guideScene(['###########', '#.........#', '#.@..g...▣#', '#.........#', '###########'], { g: '#ffb000', '▣': '#ffd100' }, { hl: ['9,2'] }) },
  { id: 'reusable', group: 'Beute & Ausrüstung', name: 'Wiederverwendbare Gegenstände', icon: 'recall', hint: 'Erscheint auf Ebene 2 oder wenn Eure Taschen sich füllen.',
    test: r => r.depth >= 2 || bagUsed(r.player) >= r.player.bagSize * 0.8, hl: ['#actionbar .ab-hot'],
    short: () => T('Der <b>Ruhestein</b> bringt Euch zum Start der Ebene. Er wird nicht verbraucht, sondern lädt sich über Ebenen auf.'),
    body: () => [T('Manche Gegenstände sind <b>wiederverwendbar</b>: Sie werden nicht verbraucht und brauchen keinen Taschenplatz. Nach der Nutzung laden sie sich einige Ebenen lang auf.'),
      [T`<b style="color:#80d0ff">Ruhestein</b> (alle): zurück zum Start der Ebene, dort warten Händler und Handwerker – alle ${CONSUMABLES.recall.cd} Ebenen.`,
        T('<b style="color:#6aa8ff">Manaedelstein</b> (Magier): 30% Mana sofort – jede Ebene.'),
        T('<b style="color:#60e060">Gesundheitsstein</b> (Hexenmeister): 30% Gesundheit sofort – jede Ebene.'),
        T`<b style="color:#ffd060">Ankh</b> (Schamane): rettet vor dem Tod – alle ${CONSUMABLES.ankh.cd} Ebenen.`],
      T('Sie liegen in der Zusatzleiste; der Tooltip zeigt, wann sie wieder bereit sind.')],
    scene: () => guideUi(uiKey('recall', '⇧1'), T('Ruhestein in der Zusatzleiste')) },

  // ---------- Personen: auf der Karte ein gemeinsamer Hinweis, die Einzelheiten im jeweiligen Fenster
  { id: 'npcs', group: 'Personen', name: 'Personen ansprechen', glyph: ['@', '#ffd100'], hint: 'Erscheint, wenn Ihr der ersten Person begegnet.',
    test: r => r.entities.some(e => e.kind === 'npc' && e.role !== 'prisoner' && isVisible(e.x, e.y)),
    short: () => T('Eine Person! <b>Ansprechen</b>: hineinlaufen oder anklicken.'),
    body: () => [T('Nach jedem Boss warten <b>Händler und Handwerker</b> am Start der nächsten Ebene.'),
      T('<b>Gastwirt und Angler</b> erscheinen zufällig, nicht auf jeder Ebene.'),
      T('<b>Ansprechen</b>: hineinlaufen oder anklicken.')],
    scene: () => npcScene('merchant') },
  ...Object.keys(NPC_TYPES).map(role => ({   // Reihenfolge wie im Kompendium
    id: 'npc_' + role, group: 'Personen', name: NPC_TYPES[role].name, glyph: [NPC_TYPES[role].glyph, NPC_TYPES[role].color],
    hint: 'Erscheint beim ersten Gespräch mit dieser Person.',
    where: 'win', win: ['npc:' + role],
    short: () => T(NPC_INFO[role]) + (NPC_USE[role] ? ' ' + T(NPC_USE[role]) : ''),
    body: () => [T(NPC_INFO[role]),
      ...(role === 'tavern' ? [T('Bringt befreite Gefangene hierher – gegen eine Belohnung.')] : [])],
    scene: () => npcScene(role) })),
  { id: 'npc_prisoner', group: 'Personen', name: 'Gefangene', glyph: ['@', '#9a9a9a'], hint: 'Erscheint beim ersten Gefangenen.',
    test: r => r.entities.some(e => e.kind === 'npc' && e.role === 'prisoner' && isVisible(e.x, e.y)),
    short: () => T('Ein Gefangener! Hineinlaufen befreit ihn – er kämpft dann mit.'),
    body: () => [T('Befreit (hineinlaufen), kämpft der Gefangene als Söldner mit.'),
      T('Bringt ihn lebend zu einer Taverne (T) – dort wartet eine Belohnung.')],
    scene: () => guideScene(['#########', '#.......#', '#.@...P.#', '#.......#', '#########'], { P: ['@', '#9a9a9a'] }, { hl: ['6,2'] }) },

  // ---------- Welt
  { id: 'stairs', group: 'Welt', name: 'Treppe & Ebenen', icon: 'stairs', hint: 'Erscheint, sobald Ihr die erste Treppe entdeckt.',
    test: r => r.explored[idx(r.map.stairs.x, r.map.stairs.y)] >= 1, hl: ['#floor-info', HL_CMD('stairs')],
    short: () => T`Die <b>Treppe</b>! ${kb('stairs')} läuft hin und steigt hinab. Alle drei Ebenen versiegelt ein Boss die Treppe.`,
    body: () => [T`Auf der <b>Treppe</b> (>) steigt Ihr mit ${kb('stairs')} oder einem Klick auf Euch hinab; sonst läuft ${kb('stairs')} dorthin.`,
      T('Tiefer: stärkere Gegner, bessere Beute. Es gibt kein Zurück.'),
      T('Die Treppe liegt in einem der drei hinteren Räume.'),
      T('„Diese Ebene“ zeigt die Treppe: ? unbekannt, ✓ gefunden, ✗ versiegelt.'),
      T('Ab Ebene 2 gilt eine <b>Zeitvorgabe</b> („Diese Ebene“). Rechtzeitig hinab: <b>Truhe des Herausforderers</b> auf der nächsten Ebene.')],
    scene: () => guideScene(['#########', '#.......#', '#.@...>.#', '#.......#', '#########'], {}, { hl: ['6,2'] }) },
  { id: 'modifier', group: 'Welt', name: 'Ebenen-Modifikator', glyph: ['◆', '#ff9040'], hint: 'Erscheint auf der ersten Ebene mit Modifikator.',
    test: () => !!floorMod(), hl: ['#topbar .mod-tag'],
    short: () => T('Diese Ebene hat einen <b>Modifikator</b> (◆ oben) – dafür bessere Truhen und mehr Erfahrung.'),
    body: () => [T('Auf Mythisch und Mythisch+ hat jede Ebene einen <b>Modifikator</b>, z. B. Finsternis oder stärkere Gegner.'),
      T`Er steht oben (◆). Dafür: bessere Truhen und +${Math.round((MOD_REWARD.xp - 1) * 100)}% Erfahrung.`],
    scene: () => guideUi(`<span class="mod-tag" style="color:#ff9040">◆ ${T('Modifikator')}</span>`, T('In der Kopfleiste')) },
  { id: 'quest', group: 'Welt', name: 'Ebenen-Quests', glyph: ['!', '#ffe080'], hint: 'Erscheint bei der ersten Quest.',
    test: r => !!(r.floor && r.floor.quest), hl: ['#floor-info .fl-quest'],
    short: () => T('Eine <b>Quest</b>! Das freiwillige Ziel steht unter „Diese Ebene“ – Belohnung: Gold und Erfahrung.'),
    body: () => [T('Viele Ebenen bieten eine freiwillige <b>Quest</b>: Elite besiegen, Gegner bezwingen, schnell zur Treppe, alle Truhen öffnen oder die Laterne finden.'),
      T('Fortschritt und Belohnung stehen unter „Diese Ebene“ (Tooltip). ✓ erfüllt, ✗ verpasst.')],
    scene: () => guideUi(`<span class="fl-cell"><small>${T('Quest')}</small><b>1/3</b></span>`, T('Unter „Diese Ebene“')) },
  { id: 'zones', group: 'Welt', name: 'Zonen', glyph: ['#', '#6a7080'], hint: 'Erscheint beim ersten Objekt einer Zonen-Regel oder in der zweiten Zone.',
    // Auslöser: Erzader, Leerenriss oder Lava in Sicht – Zonen ohne Objekt melden sich beim Betreten (setupZone)
    test: r => r.items.some(it => (it.type === 'ore' || it.type === 'rift') && isVisible(it.x, it.y)) || ((r.floor && r.floor.lava) || []).some(i => r.visible[i]),
    hl: ['#topbar .zone-tag'],
    short: () => { const Z = RUN && zoneRule();
      return T('Jede <b>Zone</b> hat eine eigene Regel – sie steht oben neben dem Namen der Zone.') + (Z ? ` <b style="color:${Z.color}">${esc(T(Z.rule))}</b>: ${esc(T(Z.desc))}` : ''); },
    body: () => [T('Alle drei Ebenen beginnt eine neue <b>Zone</b> mit eigener Regel; das Etikett oben neben dem Zonennamen erklärt sie.'),
      [T('<b>Kobold-Minen</b>: Erzadern bringen Gold, locken aber Gegner an.'),
        T('<b>Aschegrüfte</b>: Besiegte erheben sich manchmal erneut.'),
        T('<b>Glutfeste Tiefe</b>: Lavaseen mit schmalen Pfaden – Lava verbrennt, Gegner meiden sie.'),
        T`<b>Eiskavernen</b>: Treffer unterkühlen Euch – bei ${CHILL_MAX} Stapeln friert Ihr kurz ein.`,
        T('<b>Schattenreich</b>: weniger Sicht für alle.'),
        T('<b>Thron der Leere</b>: Risse speien Gegner aus und hinterlassen eine Truhe.')],
      T`Führt ein Weg nur durch Lava, fragt ein Klick nach – ein zweiter Klick läuft hindurch. Das Erkunden ${kb('explore')} meidet Lava.`],
    scene: () => { const z = (RUN && RUN.zone) || ZONES[2], Z = ZONE_RULES[z.id];
      return guideUi(`<span class="zone">${esc(z.name)}</span> <span class="zone-tag" style="color:${Z.color}">${esc(T(Z.rule))}</span>`, T('In der Kopfleiste')); } },
  { id: 'rooms', group: 'Welt', name: 'Besondere Räume', icon: 'rooms', hint: 'Erscheint, wenn Ihr den ersten besonderen Raum betretet.',
    short: () => T('Ein <b>besonderer Raum</b>! Der getönte Boden zeigt ihn an – das Hinweisfeld nennt seinen Namen.'),
    body: () => [T('Ab Ebene 2 hat eine Ebene oft einen <b>besonderen Raum</b> mit getöntem Boden; das Hinweisfeld nennt seinen Namen.'),
      [T('<b>Bibliothek</b>: 1–2 Schriftrollen oder andere Vorräte.'),
        T('<b>Waffenkammer</b>: Der Waffenständer bietet drei starke Teile (mindestens episch) – wer zugreift, weckt einen Mini-Boss, der keine Truhe hinterlässt.'),
        T('<b>Gruft</b>: Eine große Gruppe mit Elite-Gegner bewacht eine wertvolle Truhe.'),
        T('<b>Pilzhöhle</b>: Glühkappen (♣) – mehr dazu unten.'),
        T('<b>Überfluteter Raum</b>: Wasser (~) verlangsamt Euch, Begleiter und alle Gegner außer Bossen, Mini-Bossen und raren – in der Mitte wartet eine Truhe.'),
        T('<b>Goldhort</b>: sehr selten – Goldhaufen und drei Truhen.')],
      T('<b>Glühkappen</b>: drei Sorten je Abenteuer mit dauerhafter Stärkung oder Schwächung – erst beim Essen erkennbar. Jeder Pilz wirkt erneut.')],
    scene: () => guideScene(['#########', '#~~~~~~~#', '#~@~~■~~#', '#~~~~~~~#', '#########'], { '~': ['~', '#4a8aff'], '■': ['■', '#0070dd'] }, { cap: T('Überfluteter Raum mit Truhe') }) },
  { id: 'events', group: 'Welt', name: 'Orte & Begegnungen', icon: 'shrine', hint: 'Erscheint beim ersten besonderen Ort in Sicht.',
    test: r => r.items.some(it => it.type === 'event' && !it.used && isVisible(it.x, it.y)),
    short: () => T('Ein <b>besonderer Ort</b>! Darauftreten öffnet ihn.'),
    body: () => [T('Auf Ebene 1 wartet immer eine harmlose Begegnung, ab Ebene 2 gibt es mehr <b>besondere Orte</b> und <b>Begegnungen</b>. Die meisten sind einmal nutzbar. Zum Beispiel:'),
      [T('<b>Schrein des Lichts</b>: max. Gesundheit opfern für einen Segen.'),
        T`<b>Mondbrunnen</b>: Mondwasser abfüllen oder trinken – ein starker Mondsegen für ${MOON_FLOORS} Ebenen.`,
        T('<b>Goblin-Buchmacher</b>: bis zu drei Wetten, jede teurer als die vorige.'),
        T('<b>Verfluchte Truhe</b>: gute Beute, aber ein Hinterhalt.'),
        T('<b>Altar der Prüfung</b>: Wellen überstehen, dann eine Prunktruhe.'),
        T('<b>Verwundeter Abenteurer</b>: ein Heiltrank gegen eine Belohnung.'),
        T('<b>Klassenlehrer</b>: ein Talentpunkt gegen Gold.')],
      T('Darauftreten öffnet sie. Die Legende zeigt die Zeichen, das Kompendium („Welt“) die Wirkung.')],
    scene: () => { const ev = Object.values(EVENTS)[0]; return guideScene(['#########', '#.......#', '#.@...E.#', '#.......#', '#########'], { E: [ev.glyph, ev.color] }, { hl: ['6,2'] }); } },
  { id: 'secrets', group: 'Welt', name: 'Geheimtüren', glyph: ['#', '#ffd100'], hint: 'Erscheint in der Nähe der ersten Geheimtür.',
    test: () => secretNearby(),
    short: () => T`Ein kühler Luftzug … eine <b>Geheimtür</b>! ${kb('wait')} sucht die Wände ab.`,
    body: () => [T('Manche Ebenen verbergen einen <b>Geheimraum</b> hinter einer Wand – meist mit guter Truhe.'),
      T('Ist er nahe, verrät ihn ein kühler Luftzug (Hinweis rechts); die Wand hebt sich leicht farblich ab.'),
      T`${kb('wait')} sucht die Umgebung (2 Felder) ab. Die Schriftrolle der Erkenntnis hilft.`],
    scene: () => guideScene(['###########', '#....#...■#', '#.@..S....#', '#....#....#', '###########'], { S: ['#', '#a8c0d8'], '■': '#0070dd' }, { hl: ['5,2'], cap: T('Die Wand mit dem Luftzug') }) },
  { id: 'traps', group: 'Welt', name: 'Fallen', icon: 'trap', hint: 'Erscheint bei der ersten entdeckten oder ausgelösten Falle.',
    test: r => r.items.some(it => it.type === 'trap' && (!it.hidden || it.noticed) && isVisible(it.x, it.y)),
    short: () => T('Eine <b>Falle</b>! Darauftreten entschärft entdeckte Fallen – für etwas Erfahrung.'),
    body: () => [T('Versteckte <b>Fallen</b> lösen beim Darauftreten aus: Pfeile, Gift oder Alarm (weckt Gegner).'),
      T('Aus der Nähe verrät sie ein rostfarbener Bodenpunkt.'),
      T`${kb('wait')} sucht die Umgebung ab. Entdeckte Fallen (¤) entschärft Ihr durch Darauftreten – für etwas Erfahrung.`],
    scene: () => guideScene(['#########', '#.......#', '#.@..¤..#', '#.......#', '#########'], { '¤': '#d0d0d0' }, { hl: ['5,2'] }) },
  { id: 'trial', group: 'Welt', name: 'Prüfungen', icon: 'trial', hint: 'Erscheint bei Eurer ersten Prüfung.',
    test: r => !!r.trial, hl: ['#topbar .trial'],
    short: () => T('Eine <b>Prüfung</b>! Übersteht alle Wellen – die aktuelle steht oben.'),
    body: () => [T('Drei Wellen mit 2, 3 und 4 Gegnern, zuletzt ein Elite-Gegner. Belohnung: eine Prunktruhe.'),
      T('Die aktuelle Welle steht oben.')],
    scene: () => guideUi(`<span class="trial">${T('Prüfung: Welle 2/3')}</span>`, T('In der Kopfleiste')) },

  // ---------- Fortschritt
  { id: 'level', group: 'Fortschritt', name: 'Stufenaufstieg & Talente', icon: 'talents', hint: 'Erscheint in der Talentwahl nach Eurem ersten Stufenaufstieg.',
    where: 'win', win: ['talentpick'], winTest: r => !canChooseSpec(r.player) && !canChooseKey(r.player) && !canChooseHero(r.player), hlWin: ['.talent-cards'],
    short: () => T('Stufenaufstieg! Wählt ein <b>Talent</b>.'),
    body: () => [T('Gegner, Quests und Fallen bringen <b>Erfahrung</b>; jeder Stufenaufstieg erhöht Gesundheit und Attribute.'),
      T`Dazu wählt Ihr ein <b>Talent</b> ${kb('talents')}: ← → oder Ziffer wählen, Enter lernt, R würfelt neu.`,
      T('Neu würfeln kostet Gold; das Vermächtnis macht es billiger und schenkt Freiwürfe je Abenteuer.'),
      T`Ein ★ am Talente-Knopf zeigt einen freien Punkt; sonst zeigt ${kb('talents')} die erlernten Talente.`],
    scene: () => guideUi(`${uiKey('talents', keyOf('talents')).replace('</span></span>', '</span><span class="ab-cost gold">★</span></span>')}`, T('★ = Talentpunkt verfügbar')) },
  { id: 'schools', group: 'Fortschritt', name: 'Talent-Schulen', icon: 'talents', hint: 'Erscheint, sobald Ihr Ränge in einer Talent-Schule habt.',
    test: r => activeSchools(r.player).length > 0,
    short: () => T('Eure Talente gehören zu <b>Schulen</b> – Ränge darin schalten Boni frei.'),
    body: () => [T`Jedes Talent gehört zu einer oder zwei <b>Schulen</b> (Kritische Treffer, Bollwerk, Hinrichtung …). Auf ${SCHOOL_TIERS.join(', ')} Rängen schaltet eine Schule Boni frei; Schlüsseltalente zählen doppelt.`,
      T('Jede Klasse hat vier <b>Hauptschulen</b>, die sich voll ausbauen lassen; andere Schulen erreicht Ihr über allgemeine Talente nur zum Teil.'),
      T('Die Kartenwahl bevorzugt Eure Schulen und bietet immer eine noch unberührte an. Haben zwei Schulen je 3 Ränge, erscheinen seltene <b>Kombi-Talente</b>.'),
      T('Talentwahl und Reiter „Talente“ zeigen Eure Schulen als Symbole: Punkte = erreichte Stufen, die Zeile darunter nennt die nächste.'),
      T('Liegt ein Wert schon an seiner Grenze (etwa die kritische Trefferchance), warnt die Talentkarte.')],
    scene: () => guideUi(`<span class="sch-ico" style="--sc:${SCHOOLS.bulwark.color}">${schoolIcon('bulwark')}<b>4</b><span class="sch-pips"><i class="on"></i><i></i><i></i><i></i></span></span>`, T('Schule mit Rängen')) },
  { id: 'keytalent', group: 'Fortschritt', name: 'Schlüsseltalente', icon: 't_key', hint: () => T`Erscheint in der Talentwahl auf Stufe ${KEY_LEVELS[0]}.`,
    where: 'win', win: ['talentpick'], winTest: r => !canChooseSpec(r.player) && canChooseKey(r.player), hlWin: ['.tcard.key'],
    short: () => T('Eine <b>Schlüsselwahl</b> (lila)! Zwei Karten – nur eine bleibt, die andere ist verloren.'),
    body: () => [T`Auf <b>Stufe ${KEY_LEVELS[0]}, ${KEY_LEVELS[1]} und ${KEY_LEVELS[2]}</b> wählt Ihr statt eines Talents ein <b>Schlüsseltalent</b> (lila): zwei von sechs Eurer Klasse, eines bleibt, das andere ist für dieses Abenteuer verloren. Sie verändern Fähigkeiten grundlegend.`,
      T('Alle Talente listet das Kompendium unter „Talente“.')],
    scene: () => guideUi(`<span class="gd-icon">${iconSvg('t_key', '#c77dff')}</span>`, T('Schlüsseltalent')) },
  { id: 'spec', group: 'Fortschritt', name: 'Spezialisierung', icon: 'talents', hint: () => T`Erscheint in der Talentwahl auf Stufe ${SPEC_LEVEL}.`,
    where: 'win', win: ['talentpick'], winTest: r => canChooseSpec(r.player), hlWin: ['.talent-cards'],
    short: () => T`Wählt Eure <b>Spezialisierung</b>: ein dauerhafter Vorteil und eine fünfte Fähigkeit ${kb('ab5')}.`,
    body: () => [T`Ab Stufe ${SPEC_LEVEL} wählt Ihr eine von drei <b>Spezialisierungen</b> (der Druide eine von vier): ein dauerhafter Vorteil und eine fünfte Fähigkeit ${kb('ab5')}.`,
      T('Jede Spezialisierung hat zudem ein eigenes Passiv (z. B. Brand bei kritischen Treffern).'),
      [T('<b>Wildheit</b> (Druide): <b>Katzengestalt</b> mit Energie, Combopunkten und eigenen Fähigkeiten.'),
        T('<b>Wächter</b> (Druide): <b>Bärengestalt</b> mit Wut, mehr Rüstung und doppelter Bedrohung – ein Tank.')],
      T('Die Wahl gilt für das ganze Abenteuer; das Kompendium („Talente“) beschreibt alle.')],
    scene: () => guideUi(`<span class="ab icon-btn gd-ab"><span class="ab-key">${esc(keyOf('ab5'))}</span><span class="ab-name">5</span></span>`, T('Fünfte Fähigkeit')) },
  { id: 'pact', group: 'Fortschritt', name: 'Pakte', icon: 'shrine', hint: 'Erscheint nach dem ersten besiegten Boss.',
    where: 'win', win: ['pact'], hlWin: ['.talent-cards'],
    short: () => T('Ein <b>Pakt</b>: Stärke zu einem Preis. Wählt eine Karte oder lehnt ab.'),
    body: () => [T('Nach jedem besiegten Boss bietet Euch beim Betreten der nächsten Ebene eine Macht drei <b>Pakte</b> an – jeder mit einem Vorteil (▲) und einem Nachteil (▼).'),
      T('Ein Pakt gilt bis zum Ende des Abenteuers; jeden gibt es nur einmal. Ablehnen ist erlaubt.'),
      T('Geschlossene Pakte stehen im Charakterfenster (Reiter „Segen & Effekte“), alle im Kompendium unter „Magie“.')],
    scene: () => guideUi(`<span class="up">▲</span> / <span class="down">▼</span>`, T('Vorteil und Nachteil')) },
  { id: 'hero', group: 'Fortschritt', name: 'Heldentalente', icon: 'talents', hint: () => T`Erscheint in der Talentwahl auf Stufe ${HERO_START}.`,
    where: 'win', win: ['talentpick'], winTest: r => canChooseHero(r.player), hlWin: ['.talent-cards'],
    short: () => T`Ein <b>Heldentalent</b>! Zwei Karten Eurer Spezialisierung – wählt eine, die andere kommt frühestens auf Stufe ${HERO_START + 10} wieder.`,
    body: () => [T`Ab <b>Stufe ${HERO_START}</b> wählt Ihr alle ${HERO_STEP} Stufen statt eines Talents eine Heldenkarte:`,
      [T`<b>Heldentalent</b> (Stufe ${heroLevelList(HERO_START)}): passt zu Eurer Spezialisierung und verändert eine Fähigkeit oder eine Regel.`,
        T`<b>Heldenweg</b> (Stufe ${heroLevelList(HERO_START + HERO_STEP)}): für alle Klassen – ein großer Vorteil mit einem Preis.`,
        T`<b>Heldenkraft</b>: Jede Heldenstufe gibt +${Math.round(HERO_POWER * 100)}% Schaden und Gesundheit.`],
      T('Spätere Wahlen bieten die verworfene Karte oder <b>Rang II</b> einer gewählten. Alle Heldentalente stehen im Kompendium unter „Talente“.')],
    scene: () => guideUi(`<span class="gd-icon">${iconSvg('talents', HERO_COLOR)}</span>`, T('Heldentalent')) },   // Krone nur für Schlüsseltalente
  { id: 'difficulty2', group: 'Fortschritt', name: 'Schwierigkeit & Mythisch+', glyph: ['M', '#a335ee'], hint: 'Erscheint bei „Neues Abenteuer“ im Schritt Schwierigkeit.',
    where: 'win', win: ['wiz:diff'], winTest: () => Meta.diffUnlocked('heroic'),   // erst, wenn Normal einmal gewonnen ist
    short: () => T('Höhere Grade: stärkere Gegner, mehr Ruhm. Ein Sieg schaltet den nächsten frei; Mythisch+ hat Stufen und Affixe.'),
    body: () => [T('Normal → Heroisch → Mythisch → Mythisch+: stärkere Gegner, mehr Ruhm. Ein Sieg schaltet den nächsten Grad frei.'),
      T('Mythisch+ hat Stufen (+1, +2 …) und zufällige Affixe. Ruhm gibt es nur beim ersten Sieg einer Stufe.'),
      T('Der Grad steht oben; der Tooltip zeigt die Affixe.')],
    scene: () => guideUi(['normal', 'heroic', 'mythic', 'mplus'].map(id => { const d = DIFFICULTIES[id]; return d ? `<span class="gd-item" style="color:${d.color}">${esc(d.name)}</span>` : ''; }).join(' ')) },
  { id: 'daily', group: 'Fortschritt', name: 'Tages-Herausforderung', glyph: ['☀', '#ffd100'], hint: 'Erscheint in Eurer ersten Tages-Herausforderung.',
    test: r => !!r.mode.daily,
    short: () => T('<b>Tages-Herausforderung</b>: heute für alle dieselben Ebenen, Klasse und Modifikator.'),
    body: () => [T('Im Hauptmenü: jeden Tag für alle derselbe Seed, dieselbe Klasse und derselbe Modifikator.'),
      T('In der Ehrenhalle zählt Euer bester Versuch des Tages.')],
    scene: () => guideUi(`<span class="gold">☀ ${T('Tages-Herausforderung')}</span>`) },
  { id: 'heirlooms', group: 'Fortschritt', name: 'Erbstücke', glyph: ['"', '#00ccff'], hint: 'Erscheint im Vermächtnis (Erbstücke) oder wenn Ihr ein Erbstück tragt.',
    where: 'win', win: ['char:gear', 'legacy:heirlooms'], winTest: (r, ctx) => ctx !== 'char:gear' || SLOT_ORDER.some(s => r.player.equip[s] && r.player.equip[s].heirloom),
    short: () => T('<b>Erbstücke</b> wachsen mit Eurer Stufe und bleiben allen Helden. Hier kaufen und aufwerten, beim Start mitnehmen.'),
    body: () => [T('<b>Erbstücke</b> kauft und verbessert Ihr im Vermächtnis mit Ruhm; sie wachsen mit Eurer Stufe. Rang 4 und 5: nach Siegen auf Heroisch bzw. Mythisch.'),
      T('Bei „Bereit“ wählt Ihr, welche mitkommen – die Waffe als Einhand oder Zweihand.'),
      T('Begleittier und Leerwandler erhalten ein Viertel der Gesundheit, die Euch die Ausdauer Eurer Erbstücke gibt.')],
    scene: () => guideUi(`<span class="gd-item" style="color:#00ccff">[${T('Erbstück')}]</span>`) },
  { id: 'legacy', group: 'Fortschritt', name: 'Vermächtnis & Ruhm', icon: 'talents', hint: 'Erscheint, wenn Ihr das Vermächtnis zum ersten Mal öffnet.',
    where: 'win', win: ['legacy'],
    short: () => T('<b>Ruhm</b> aus Tiefe, Siegen, Erfolgen und Quests kauft hier dauerhafte Verbesserungen, Völker und Erbstücke.'),
    body: () => [T('<b>Ruhm</b> gibt es für erreichte Tiefe, Siege, Erfolge und Langzeit-Quests. Gold gilt nur im laufenden Abenteuer.'),
      T('Im Vermächtnis kauft Ruhm dauerhafte Verbesserungen, Völker und Erbstücke. Ist alles ausgebaut, wächst das <b>Ewige Vermächtnis</b> ohne Ende.'),
      T('Jeder gekaufte Rang verteuert alle weiteren Verbesserungen. <b>Zurücksetzen</b> gibt jederzeit den ganzen Ruhm zurück – dann verteilt Ihr neu.'),
      T('<b>Meisterschaft</b>: Ein Sieg auf Normal gibt allen Helden einen kleinen Bonus dieser Klasse; Siege auf Heroisch und Mythisch stärken die Klasse selbst.'),
      T('<b>Erfolge</b> stehen in der Ehrenhalle: Jeder bringt einmalig Ruhm, manche einen <b>Titel</b>, den Ihr dort wählt.')],
    scene: () => guideUi(`<span style="color:#c77dff">${T('Ruhm')}</span>`) },
  { id: 'questlog', group: 'Fortschritt', name: 'Quests & Questlog', icon: 'quests', hint: 'Erscheint, wenn Ihr das Questlog zum ersten Mal öffnet.',
    where: 'win', win: ['questlog'],
    short: () => T('Bis zu drei <b>Quests</b> laufen über mehrere Abenteuer. <b class="gold">?</b> heißt abgabebereit – die Abgabe bringt Ruhm.'),
    body: () => [T('Bis zu drei <b>Quests</b> laufen über mehrere Abenteuer. Ein Platz ist offen, jeder Sieg öffnet einen weiteren.'),
      T`Das <b>Questlog</b> ${kb('quests')} zeigt sie zusammen mit der Quest der aktuellen Ebene. <b style="color:var(--gold)">!</b> läuft noch, <b style="color:var(--gold)">?</b> ist abgabebereit.`,
      T('<b>Abgeben</b> bringt Ruhm; der Platz bekommt eine neue Quest.'),
      T('Eine unpassende Quest lässt sich einmal je beendetem Abenteuer <b>tauschen</b> (X).')],
    scene: () => guideUi(`<span class="gd-item"><b style="color:var(--gold)">!</b> ${T('Quest')} 2/3</span> <span class="gd-item"><b style="color:var(--gold)">?</b> ${T('abgabebereit')}</span>`) },
  { id: 'rep', group: 'Fortschritt', name: 'Ruf', glyph: ['✦', '#40c0a0'], hint: 'Erscheint in der Taverne oder im Ehrenhallen-Reiter „Ruf“.',
    where: 'win', win: ['npc:tavern', 'hall:rep'],
    short: () => T('Jede Zone hat eine <b>Fraktion</b>. Ruf gibt es für Quests und Spenden in der Taverne – jede Rufstufe senkt die Preise in dieser Zone.'),
    body: () => [T('Jede Zone hat eine eigene <b>Fraktion</b>. Ihr Ruf bleibt über alle Abenteuer erhalten.'),
      [T`Ebenen-Quest erfüllt: +${REP_QUEST} Ruf`, T`Langzeit-Quest abgegeben: +${REP_LONGQUEST} Ruf`, T`Spende in der Taverne: +${REP_DONATE} Ruf`],
      T`Jede Stufe (${REP_LEVELS.map(l => T(l[1])).join(' → ')}) senkt die Preise in dieser Zone um ${Math.round(REP_DISCOUNT * 100)}%.`,
      T('Die Ehrenhalle zeigt im Reiter „Ruf“ alle Fraktionen.')],
    scene: () => guideUi(`<span class="gd-item" style="color:#40c0a0">✦ ${T('Freundlich')}</span>`, T('Ruf der Zone')) },
  { id: 'endless', group: 'Fortschritt', name: 'Sieg & Unendlichkeit', glyph: ['∞', '#ffd100'], hint: 'Erscheint nach Eurem ersten Sieg über den Endboss.',
    where: 'book',
    short: () => T('Ihr könnt jetzt als <b>Sieg</b> beenden – oder in die <b>Unendlichkeit</b> weitergehen. Der Sieg ist Euch so oder so sicher.'),
    body: () => [T('Nach dem Endboss wählt Ihr: das Abenteuer als <b>Sieg</b> beenden oder in die <b>Unendlichkeit</b> weitersteigen. Der Sieg zählt in beiden Fällen.'),
      T`In der Unendlichkeit (ab Ebene ${ZONE_LAST + 1}):`,
      [T('wechseln die Zonen alle drei Ebenen zufällig,'),
        T('mischen sich Gegner, Mini-Bosse und Bosse aller Zonen – nur der Endboss kehrt nicht zurück,'),
        T('werden die Gegner mit jeder Ebene stärker.')],
      T('Tiefe bringt weiter Ruhm; Tod oder Aufgeben beenden das Abenteuer als Sieg.')],
    scene: () => guideUi(`<span class="gold">∞ ${T('Unendlichkeit')}</span>`) },
];

const guideById = id => GUIDE.find(g => g.id === id);

// Legende: Freischaltung je Symbol, sobald es auf der Karte zu sehen ist (Ihr, Wand und Boden sind von Anfang an bekannt)
const LEGEND_START = ['you', 'wall', 'floor'];
const seenItem = (r, f) => r.items.some(it => !it.hidden && isVisible(it.x, it.y) && f(it));
const seenNpc = (r, role) => r.entities.some(e => e.kind === 'npc' && e.role === role && isVisible(e.x, e.y));
function legendUnlocked(id, r) {
  const st = r.map.stairs, stairs = r.explored[idx(st.x, st.y)] >= 1;
  if (id.startsWith('ev:')) return seenItem(r, it => it.type === 'event' && it.ev === id.slice(3));
  if (id.startsWith('npc:')) return seenNpc(r, id.slice(4));
  return ({
    stairs: () => stairs,
    sealed: () => stairs && r.stairsSealed,
    gold: () => seenItem(r, it => it.type === 'gold'),
    chest: () => seenItem(r, it => it.type === 'chest' && !it.locked),
    opened: () => seenItem(r, it => it.type === 'opened'),
    gear: () => seenItem(r, it => it.type === 'gear'),
    floorpotion: () => seenItem(r, it => POTION_TYPES.includes(it.type)),
    floorcons: () => seenItem(r, it => it.type === 'cons'),
    locked: () => seenItem(r, it => it.type === 'chest' && it.locked),
    key: () => seenItem(r, it => it.type === 'key') || !!(r.floor && r.floor.key),
    lantern: () => seenItem(r, it => it.type === 'quest'),
    trap: () => seenItem(r, it => it.type === 'trap'),
    shroom: () => seenItem(r, it => it.type === 'shroom'),
    ore: () => seenItem(r, it => it.type === 'ore'),
    rift: () => seenItem(r, it => it.type === 'rift'),
    lava: () => ((r.floor && r.floor.lava) || []).some(i => r.visible[i]),
    water: () => (r.map.rooms || []).some(o => o.kind === 'flooded' && isVisible(roomCenter(o).x, roomCenter(o).y)),
    ally: () => !!(r.ally && r.ally.hp > 0),
    pet: () => !!(r.pet && r.pet.hp > 0),
    allymark: () => !!((r.pet && r.pet.hp > 0) || (r.ally && r.ally.hp > 0)),
    enemy: () => visibleEnemies().length > 0,
    aware: () => visibleEnemies().some(e => e.aware),
    bigenemy: () => visibleEnemies().some(e => !e.boss && /^[A-Z]$/.test(e.glyph)),
    elite: () => visibleEnemies().some(e => e.elite),
    rare: () => visibleEnemies().some(e => e.rare),
    boss: () => visibleEnemies().some(e => e.boss),
    telegraph: () => r.entities.some(e => e.telegraph),
    miniboss: () => r.entities.some(e => e.miniboss && isVisible(e.x, e.y)),
    ring: () => !!(r.floor && r.floor.ring),
  }[id] || (() => false))();
}

// Hinweise auf der Karte erscheinen nur im Moment des Geschehens: höchstens TIP_WINDOW Runden nach ihrem Auslöser.
// Ist dann schon ein Hinweis oder Fenster offen und die Zeit verstreicht, verfällt er bis zum nächsten Anlass –
// so kommt nie ein Hinweis ohne Bezug. Gefährliche Lagen (TIP_FIRST) gehen vor.
const TIP_WINDOW = 2;
const TIP_FIRST = ['telegraph', 'lowhp', 'boss', 'enemy'];
// Mindestabstand zwischen zwei Hinweisen (Karte und Fenster, in Runden) – sonst stapeln sie sich zu Beginn eines Abenteuers.
// Gefährliche Lagen (TIP_FIRST) gehen trotzdem vor; ein zurückgestellter Fensterhinweis kommt beim nächsten Öffnen.
const TIP_GAP = 12;
const tipTooSoon = (last, id) => !!RUN && last >= 0 && RUN.turn - last < TIP_GAP && !TIP_FIRST.includes(id);
const WIN_KEY = id => id + '@w';   // „gezeigt“ als Fensterhinweis (getrennt vom Kartenhinweis)

// ---------------------------------------------------------------- Ablauf
const Tutorial = {
  found: new Set(),    // im Handbuch freigeschaltet
  shown: new Set(),    // Hinweis auf der Karte schon gezeigt
  viewed: new Set(),   // im Handbuch angesehen (Neu-Markierung verschwindet)
  cur: null,           // { id, turn }

  load() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(TIPS_KEY)); } catch { /* leer */ }
    // Altes Format: Liste gezeigter Hinweise → gefunden und gezeigt
    if (Array.isArray(d)) d = { found: d, shown: d, viewed: [] };
    d = d || {};
    this.found = new Set(d.found || []); this.shown = new Set(d.shown || []); this.viewed = new Set(d.viewed || []);
    this.legend = new Set([...LEGEND_START, ...(d.legend || [])]);
    // Vor den Fensterhinweisen (v2): was schon auf der Karte erklärt wurde, nicht noch einmal im Fenster zeigen
    if (!d.v) for (const g of GUIDE) if (g.win && this.shown.has(g.id)) this.shown.add(WIN_KEY(g.id));
    // Wer den früheren Start-Hinweis „Bewegen“ schon kennt, braucht die Einführung nicht mehr
    if (this.shown.has('move')) this.shown.add('intro');
  },
  save() {
    if (DEV_STATE.on) return;   // Dev-Modus: nichts speichern
    safeSet(TIPS_KEY, JSON.stringify({ v: 2, found: [...this.found], shown: [...this.shown], viewed: [...this.viewed], legend: [...this.legend] }));
  },
  legend: new Set(LEGEND_START),   // freigeschaltete Legenden-Symbole

  // Legende: neu gesehene Symbole freischalten (unabhängig davon, ob Hinweise eingeschaltet sind)
  checkLegend(r) {
    let changed = false;
    this.legendIds = this.legendIds || legendGroups().flatMap(([, rows]) => rows.map(row => row[3]));
    for (const id of this.legendIds) {
      if (this.legend.has(id)) continue;
      let ok = false;
      try { ok = legendUnlocked(id, r); } catch { ok = false; }
      if (ok) { this.legend.add(id); changed = true; }
    }
    return changed;
  },
  // „Alle erneut zeigen“: nur die Hinweise auf der Karte – die Sammlung im Handbuch bleibt
  reset() { this.shown.clear(); this.save(); },

  // Eintrag freischalten (aus dem Spielcode, z. B. Falle ausgelöst); show: Hinweis anzeigen, falls noch nicht gezeigt
  learn(id, show = true) {
    if (!guideById(id) || this.found.has(id)) return;
    this.found.add(id);
    if (!show) this.shown.add(id);
    else if (RUN) this.learned[id] = RUN.turn;
    this.save();
  },

  since: {},           // Runde, seit der der Auslöser eines Kartenhinweises zutrifft (je Abenteuer)
  learned: {},         // Tutorial.learn: Runde der Freischaltung (je Abenteuer)
  gain: {},            // Runde des letzten Funds: potion (Heil-/Manatrank), cons (Vorrat)
  prev: null,          // letzter Stand der Tränke und Vorräte (Funde erkennen)
  run: null,           // Abenteuer, zu dem since/learned/gain gehören
  intro: null,         // offene Einführung: { page }

  // Fund in den letzten TIP_WINDOW Runden?
  gained(k) { return !!RUN && this.gain[k] !== undefined && RUN.turn - this.gain[k] <= TIP_WINDOW; },
  stock(p) { return { potion: Object.values(p.potions).reduce((a, b) => a + b, 0), cons: Object.values(p.consumables).reduce((a, b) => a + b, 0) }; },

  // Nach jeder Aktualisierung: einen passenden Hinweis zeigen (bzw. ohne Hinweise still sammeln)
  check() {
    const r = RUN;
    // Ein Hinweis bleibt stehen, bis man ihn wegklickt (nur Abschalten oder Run-Ende blenden ihn aus)
    if ((this.cur || this.intro) && (!Settings.tutorial || !r || r.over)) { this.introEnd(); this.dismiss(false); }
    if (!r || r.over || G.screen !== 'game') return;
    const fresh = this.run !== r;
    if (fresh) { this.run = r; this.since = {}; this.learned = {}; this.gain = {}; this.prev = this.stock(r.player); this.lastTip = -1; }   // neues Abenteuer
    // Funde erkennen: mehr Tränke bzw. Vorräte als beim letzten Mal (die Startausstattung zählt nicht)
    const now = this.stock(r.player);
    for (const k of ['potion', 'cons']) if (now[k] > this.prev[k]) this.gain[k] = r.turn;
    this.prev = now;
    if (this.checkLegend(r)) this.save();
    const hit = g => { if (!g.test) return false; try { return !!g.test(r); } catch { return false; } };
    const onMap = g => !g.where;
    let changed = false;
    if (!Settings.tutorial) {
      // Ohne Hinweise: still im Handbuch sammeln (die Einführung gilt als gesehen)
      for (const g of GUIDE) if ((g.where === 'intro' || (onMap(g) && hit(g))) && !this.found.has(g.id)) { this.found.add(g.id); this.shown.add(g.id); changed = true; }
      if (changed) this.save();
      return;
    }
    if (this.intro) return;
    // Einführung zu Beginn eines Abenteuers, solange sie noch nicht gezeigt wurde
    if (fresh && !this.shown.has('intro') && !G.overlay) return this.introStart();
    // Seit wann trifft ein Auslöser zu – fällt er weg, beginnt es beim nächsten Mal von vorn
    const live = {};
    for (const g of GUIDE) {
      if (!onMap(g) || this.shown.has(g.id)) continue;
      live[g.id] = hit(g);
      if (!live[g.id]) delete this.since[g.id]; else if (this.since[g.id] === undefined) this.since[g.id] = r.turn;
    }
    if (this.cur || G.overlay) return;   // nie unter einem offenen Fenster
    // Nur im Moment: höchstens TIP_WINDOW Runden nach dem Auslöser – sonst verfällt der Hinweis bis zum nächsten Mal
    // Nie zwei Hinweise in derselben Runde hintereinander – außer bei Gefahr (TIP_FIRST)
    const ready = g => {
      if (!onMap(g) || this.shown.has(g.id)) return false;
      if (tipTooSoon(this.lastTip, g.id)) return false;
      if (this.learned[g.id] !== undefined && r.turn - this.learned[g.id] <= TIP_WINDOW) return true;
      return live[g.id] && r.turn - this.since[g.id] <= TIP_WINDOW;
    };
    const g = GUIDE.find(x => TIP_FIRST.includes(x.id) && ready(x)) || GUIDE.find(ready);
    if (!g) return;
    this.found.add(g.id); this.shown.add(g.id); this.save();
    this.cur = { id: g.id, turn: r.turn }; this.lastTip = r.turn;
    this.show(g);
  },

  // ---------- Einführung: Seiten nacheinander über der Karte (Enter/→ weiter, ← zurück, Esc überspringen)
  introPages() { return GUIDE.filter(g => g.where === 'intro').sort((a, b) => a.intro - b.intro); },
  introStart() {
    this.intro = { page: 0 };
    for (const g of this.introPages()) { this.found.add(g.id); this.shown.add(g.id); }
    this.shown.add('intro'); this.save();
    this.introShow();
  },
  introShow() {
    const pages = this.introPages(), i = this.intro.page, g = pages[i], last = i === pages.length - 1;
    const el = $('map-tip');
    el.classList.add('intro');
    el.innerHTML = `<div class="tip-head">${guideIcon(g)} ${T(g.introName || g.name)}<span class="intro-dots">${pages.map((x, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</span></div>` +
      `<div class="intro-text">${g.short()}</div>` +
      `<div class="tip-foot"><button class="btn small-btn ${i ? '' : 'disabled'}" data-intro="back">${T('Zurück')} <kbd>←</kbd></button>` +
      `<button class="btn small-btn tip-off" data-intro="skip">${T('Überspringen')} <kbd>Esc</kbd></button>` +
      `<button class="btn small-btn primary" data-intro="next">${last ? T('Los geht’s!') : T('Weiter')} <kbd>Enter</kbd></button></div>`;
    el.classList.remove('hidden');
    this.hl.map = g.hl || []; this.paint();
  },
  introStep(dir) {
    if (!this.intro) return;
    const n = this.introPages().length, to = this.intro.page + dir;
    if (to < 0) return;
    if (to >= n) return this.introEnd();
    this.intro.page = to; this.introShow();
  },
  introEnd() {
    if (!this.intro) return;
    this.intro = null;
    const el = $('map-tip');
    el.classList.add('hidden'); el.classList.remove('intro');
    this.hl.map = []; this.paint();
    if (RUN) this.check();   // z. B. Tages-Herausforderung direkt danach
  },
  // Tasten während der Einführung (true: verbraucht – das Spiel bekommt sie nicht)
  introKey(e) {
    if (!this.intro) return false;
    const c = e.code;
    // Numpad 4/6: auch das Steuerkreuz des Gamepads (sendet im Spiel Ziffernblock-Richtungen)
    // Gamepad: Ⓐ (Treppe) weiter, Ⓑ (Erkunden) überspringen – wie in der Fußzeile angezeigt
    const padA = e.pad && c === keyCode('stairs'), padB = e.pad && c === keyCode('explore');
    if (padA || c === 'Enter' || c === 'NumpadEnter' || isRight(c) || c === 'Numpad6') { e.preventDefault(); this.introStep(1); }
    else if (isLeft(c) || c === 'Numpad4') { e.preventDefault(); this.introStep(-1); }
    else if (padB || c === 'Escape') { e.preventDefault(); this.introEnd(); }
    return true;
  },

  // Kopf und Fuß eines Hinweises (Karte und Fenster); pre: Präfix der data-Attribute
  tipHtml(g, text, pre) {
    return `<div class="tip-head">${guideIcon(g)} ${T(g.name)}<span class="tip-close" data-${pre}close="1">✕</span></div><div>${text}</div>` +
      `<div class="tip-foot"><button class="btn small-btn" data-${pre}guide="${g.id}">${T('Im Handbuch lesen')} <kbd>${esc(keyOf('help'))}</kbd></button>` +
      `<button class="btn small-btn tip-off" data-${pre}off="1" data-tip="${esc(T('In den Einstellungen wieder einschaltbar.'))}">${T('Hinweise ausschalten')}</button></div>`;
  },

  show(g) {
    const el = $('map-tip');
    el.innerHTML = this.tipHtml(g, g.short(), 'tip');
    el.classList.remove('hidden');
    this.hl.map = g.hl || [];
    this.paint();
  },

  dismiss(next = true) {
    this.cur = null;
    $('map-tip').classList.add('hidden');
    this.hl.map = []; this.paint();
    if (next) this.check();
  },

  // ---------- Hervorhebung: eine Stilregel statt Klassen – übersteht das Neuzeichnen von Leisten und Fenstern
  hl: { map: [], win: [] },
  paint() {
    let st = document.getElementById('tut-hl');
    if (!st) { st = document.createElement('style'); st.id = 'tut-hl'; document.head.appendChild(st); }
    const sel = [...this.hl.map, ...this.hl.win];
    // Ohne Bewegung (Systemeinstellung „Bewegung reduzieren“): nur der Rahmen, kein Pulsieren
    const calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    st.textContent = sel.length ? `${sel.join(', ')} { ${calm ? '' : 'animation: tutPulse 1.6s ease-in-out infinite; '}outline: 2px solid rgba(255, 209, 0, .75); outline-offset: 1px; }` : '';
  },

  // ---------- Fensterhinweise: nach dem Aufbau eines Fensters (ctx z. B. 'char:gear', 'npc:smith', 'talentpick')
  wcur: null,          // { id, ctx }
  win(ctx) {
    if (this.wcur && this.wcur.ctx === ctx) return;   // derselbe Hinweis bleibt beim Neuzeichnen stehen
    this.winHide();
    const r = RUN, match = g => (g.win || []).some(w => ctx === w || ctx.startsWith(w + ':'));
    const ok = g => { if (!g.winTest) return true; try { return !!g.winTest(r, ctx); } catch { return false; } };
    const g = GUIDE.find(x => match(x) && !this.shown.has(WIN_KEY(x.id)) && ok(x));
    if (!g) return;
    if (Settings.tutorial && tipTooSoon(this.lastTip, g.id)) return;   // gerade erst ein Hinweis – beim nächsten Öffnen
    this.found.add(g.id); this.shown.add(WIN_KEY(g.id));
    if (Settings.tutorial && RUN) this.lastTip = RUN.turn;
    if (g.where === 'win') this.shown.add(g.id);
    this.save();
    if (!Settings.tutorial) return;   // ohne Hinweise: nur im Handbuch sammeln
    // Modal über dem aktiven Fenster (eigene Ebene mit abgedunkeltem Hintergrund): das Fenster darunter verschiebt sich nicht,
    // und bis der Hinweis geschlossen ist, bekommt es keine Tasten (input.js)
    const el = $('win-tip');
    el.innerHTML = `<div class="win-tip-box">${this.tipHtml(g, (g.winShort || g.short)(), 'wt')}</div>`;
    if (el.parentNode !== document.body) document.body.appendChild(el);
    el.classList.remove('hidden');
    this.wcur = { id: g.id, ctx };
    this.hl.win = g.hlWin || [];
    this.paint();
  },
  winHide() {
    if (!this.wcur) return;
    this.wcur = null;
    const el = $('win-tip');
    if (el) el.classList.add('hidden');
    this.hl.win = []; this.paint();
  },
};

// Symbol eines Eintrags (für Liste, Hinweis und Detail)
const guideIcon = g => (g.icon ? iconSvg(g.icon) : `<b class="cx-gl" style="color:${g.glyph[1]}">${esc(g.glyph[0])}</b>`);

Tutorial.load();
