'use strict';
// Quests über mehrere Abenteuer (Langzeit-Quests): drei Plätze, Fortschritt zählt über alle Abenteuer, abgegeben wird im
// Questlog (wie in WoW: „?“ = abgabebereit). Die zufälligen Quests je Ebene stehen in modes.js (FLOOR_QUESTS, „Ebenen-Quests“).
// Gespeichert in Meta.data.quests = { list: [{ id, need, have, cls?, reward }], swap, done, seq }.
// reward: { fame }. Im Dev-Modus wird wie überall nichts gespeichert.

const QUEST_SLOTS = 3;
// Die Plätze kommen nach und nach: der erste von Anfang an, der zweite nach 1 Sieg, der dritte nach 2 Siegen
const questRanged = c => !!(c.ranged || GEAR[c.id].caster);

// Vorlagen. make(rng): Ziel und Belohnung · text(q): Aufgabe · kind: Ereignis, das zählt (siehe Quests.event) bzw.
// reach(r): erreichter Wert im laufenden Abenteuer (Bestwert zählt) · ok(r): Bedingung an das Abenteuer · can(): verfügbar?
const LONG_QUESTS = {
  bosses:   { name: 'Bossjäger', kind: 'boss', make: g => ({ need: g.int(3, 5), reward: { fame: 15 } }), text: q => T`Besiegt ${q.need} Bosse` },
  bossMelee: { name: 'Stahl gegen Stahl', kind: 'boss', ok: r => !questRanged(r.player.cls), make: () => ({ need: 3, reward: { fame: 20 } }),
    text: q => T`Besiegt ${q.need} Bosse mit einer Nahkampf-Klasse` },
  bossRanged: { name: 'Aus der Ferne', kind: 'boss', ok: r => questRanged(r.player.cls), make: () => ({ need: 3, reward: { fame: 20 } }),
    text: q => T`Besiegt ${q.need} Bosse mit einer Fernkampf- oder Zauber-Klasse` },
  depthCls: { name: 'Klassenfahrt', reach: r => r.depth, ok: (r, q) => r.player.cls.id === q.cls,
    make: g => { const k = g.int(0, 2); return { need: [6, 9, 12][k], reward: { fame: [15, 20, 30][k] }, cls: g.pick(CLASSES.filter(c => Meta.classUnlocked(c.id))).id }; },
    text: q => T`Erreicht Ebene ${q.need} mit der Klasse ${(CLASSES.find(c => c.id === q.cls) || CLASSES[0]).name}` },
  elites:   { name: 'Auslese', kind: 'elite', make: g => ({ need: g.int(6, 10), reward: { fame: 15 } }), text: q => T`Besiegt ${q.need} Elite-Gegner` },
  rares:    { name: 'Seltene Beute', kind: 'rare', make: () => ({ need: 2, reward: { fame: 15 } }), text: q => T`Besiegt ${q.need} rare Gegner` },
  chests:   { name: 'Truhenknacker', kind: 'chest', make: g => ({ need: g.int(20, 30), reward: { fame: 15 } }), text: q => T`Öffnet ${q.need} Truhen` },
  floorQuests: { name: 'Fleißarbeit', kind: 'floorquest', make: g => ({ need: g.int(4, 6), reward: { fame: 20 } }), text: q => T`Schließt ${q.need} Ebenen-Quests ab` },
  rescues:  { name: 'Befreiungsschlag', kind: 'rescue', make: () => ({ need: 2, reward: { fame: 15 } }), text: q => T`Befreit ${q.need} Gefangene` },
  level:    { name: 'Lehrjahre', reach: r => r.player.level, make: g => { const k = g.int(0, 1); return { need: [12, 15][k], reward: { fame: [15, 20][k] } }; },
    text: q => T`Erreicht Stufe ${q.need}` },
  noAlly:   { name: 'Einzelgänger', reach: r => r.depth, ok: r => !r.stats.allyEver, make: () => ({ need: 8, reward: { fame: 20 } }),
    text: q => T`Erreicht Ebene ${q.need} ohne Söldner oder Gefährten` },
  noPotion: { name: 'Nüchtern', reach: r => r.depth, ok: r => !r.stats.potionsUsed, make: () => ({ need: 6, reward: { fame: 20 } }),
    text: q => T`Erreicht Ebene ${q.need} ohne Tränke, Mondwasser, Gesundheitsstein oder Proviant` },
  spend:    { name: 'Guter Kunde', kind: 'spend', make: g => ({ need: g.int(4, 8) * 100, reward: { fame: 10 } }), text: q => T`Gebt ${q.need} Gold bei Händlern und Handwerkern aus` },
  trials:   { name: 'Feuerprobe', kind: 'trial', make: () => ({ need: 2, reward: { fame: 20 } }), text: q => T`Besteht ${q.need} Prüfungen am Altar` },
  daily:    { name: 'Tagesform', kind: 'daily', make: () => ({ need: 1, reward: { fame: 10 } }),
    text: () => T('Spielt eine Tages-Herausforderung') },
};

// Auftraggeber und Beschreibung (wie im MMO-Questlog): [Auftraggeber, Text in seiner Stimme] – Eigennamen werden nicht übersetzt
const questLore = (floor, id) => (floor ? {
  elites:  ['Späher Lirn', T('„Elitekrieger bewachen diese Ebene. Schaltet sie aus, und der Weg wird sicherer.“')],
  kills:   ['Feldwebel Brask', T('„Diese Gänge wimmeln von Gezücht. Räumt auf!“')],
  speed:   ['Botin Tessa', T('„Eine Nachricht muss nach unten, schnell! Erreicht die Treppe, bevor es zu spät ist.“')],
  chests:  ['Schatzjäger Fenn', T('„Auf dieser Ebene liegen Truhen verstreut. Öffnet sie alle – mir genügt die Gewissheit.“')],
  lantern: ['Bergmann Olm', T('„Meine Laterne! Ich hab sie hier unten verloren. Ohne sie find ich nie zurück.“')],
} : {
  bosses:      ['Hauptfrau Veyra Sturmwacht', T('„Jeder Boss, der fällt, ist ein Dorf, das ruhig schläft.“')],
  bossMelee:   ['Waffenmeister Gorran', T('„Klinge an Klinge, Auge in Auge. Zeigt mir, dass Ihr nicht zurückweicht.“')],
  bossRanged:  ['Erzmagierin Selwyn', T('„Wer klug ist, hält Abstand. Beweist, dass Zauber und Pfeil auch die Stärksten fällen.“')],
  depthCls:    ['Chronistin Mirella', T('„Jede Klasse geht ihren eigenen Weg in die Tiefe. Ich will wissen, wie weit dieser führt.“')],
  elites:      ['Jagdmeister Kerrik', T('„Die Starken führen die Meuten. Fällt die Spitze, zerstreut sich der Rest.“')],
  rares:       ['Sammler Oswin Dornkiel', T('„Man erzählt sich von Bestien mit Namen. Ich zahle für Gewissheit.“')],
  chests:      ['Schatzmeister Pell', T('„Die Tiefe ist voller verschlossener Truhen. Ich will wissen, was in ihnen schlummert.“')],
  floorQuests: ['Quartiermeisterin Hanne', T('„Kleine Aufträge halten die Expedition am Laufen. Erledigt, was die Tiefe Euch aufträgt.“')],
  rescues:     ['Bruder Aldwin', T('„Unten schmachten Söldner in Ketten. Bringt sie zurück ans Licht.“')],
  level:       ['Lehrmeister Thoren', T('„Erfahrung lässt sich nicht kaufen. Kommt wieder, wenn Ihr gewachsen seid.“')],
  noAlly:      [T('Die Einsiedlerin'), T('„Allein sieht man die Tiefe, wie sie wirklich ist. Wagt es ohne Gefolge.“')],
  noPotion:    ['Mönch Varo', T('„Der Körper heilt sich selbst, wenn der Geist es zulässt. Verzichtet auf jeden Trank.“')],
  spend:       [T('Die Händlergilde'), T('„Gold, das ruht, ist totes Gold. Lasst es bei unseren Leuten klingen.“')],
  trials:      [T('Hüterin der Altäre'), T('„Die Altäre prüfen jeden, der vor sie tritt. Zeigt, dass Ihr besteht.“')],
  daily:       [T('Herold des Tages'), T('„Jeden Tag ruft die Tiefe auf eine neue Weise. Stellt Euch ihr.“')],
})[id] || null;

const Quests = {
  // Aktueller Stand; die ersten Quests werden aus dem vorhandenen Fortschritt abgeleitet (gleiches Ergebnis bei jedem Laden)
  // und erst mit der nächsten echten Änderung gespeichert – ein bloßer Blick schreibt nichts.
  state() {
    const d = Meta.data;
    if (!d.quests || !Array.isArray(d.quests.list)) {
      const lt = d.lifetime, g = makeRng(((d.totalFame || 0) * 7919 + (lt.runs || 0) * 104729 + 12345) >>> 0);
      d.quests = { list: [], swap: 1, done: 0, seq: 0 };
      while (d.quests.list.length < QUEST_SLOTS) d.quests.list.push(this.roll(g));
    }
    if (d.quests.swap === undefined) d.quests.swap = 1;   // Zwischenstand ohne Tausch-Zähler
    // Vorlagen, die es nicht mehr gibt (ältere Spielstände), ersetzen
    d.quests.list = d.quests.list.map(q => (q && LONG_QUESTS[q.id] ? q : this.roll()));
    return d.quests;
  },
  // Neue Quest: keine Vorlage doppelt in der Liste
  // skip: die gerade ersetzte Vorlage (Tauschen bzw. Abgeben bringt nie dieselbe Quest zurück)
  roll(g = makeRng((Date.now() ^ (Math.random() * 1e9)) >>> 0), skip = null) {
    const have = new Set(((Meta.data.quests || {}).list || []).filter(Boolean).map(q => q.id));
    const pool = Object.keys(LONG_QUESTS).filter(id => id !== skip && !have.has(id) && (!LONG_QUESTS[id].can || LONG_QUESTS[id].can()));
    const id = g.pick(pool.length ? pool : Object.keys(LONG_QUESTS));
    return { id, have: 0, ...LONG_QUESTS[id].make(g) };
  },
  // Freigeschaltete Plätze (einer von Anfang an, je Sieg einer mehr, höchstens drei) – nur sie zeigen Quests und zählen Fortschritt
  slots() { return Math.min(QUEST_SLOTS, 1 + Meta.totalWins()); },
  open() { return this.slots() > 0; },
  lockText() { return Meta.winLockText(1); },
  // Nächster Platz: „3. Quest-Platz: 2 Siege (1/2)“ – leer, wenn alle frei sind
  nextSlotText() { const n = this.slots() + 1, w = n - 1; return n > QUEST_SLOTS ? '' : w === 1 ? T`${n}. Quest-Platz: 1 Sieg (${Math.min(w, Meta.totalWins())}/1)` : T`${n}. Quest-Platz: ${w} Siege (${Math.min(w, Meta.totalWins())}/${w})`; },
  list() { return this.open() ? this.state().list.slice(0, this.slots()) : []; },   // gesperrt: keine Quests, kein Fortschritt
  ready(q) { return q.have >= q.need; },
  readyCount() { return this.list().filter(q => this.ready(q)).length; },
  name(q) { return T(LONG_QUESTS[q.id].name); },
  text(q) { return LONG_QUESTS[q.id].text(q); },
  rewardText(q) { return T`${q.reward.fame || Math.round((q.reward.gold || 0) / 10)} Ruhm`; },   // ältere Stände: Gold-Belohnung als Ruhm (10 : 1)

  // Fortschritt melden; gibt true zurück, wenn sich etwas geändert hat
  advance(q, have) {
    if (this.ready(q) || have <= q.have) return false;
    q.have = Math.min(q.need, have);
    if (this.ready(q)) {
      const key = typeof keyOf === 'function' ? keyOf('quests') : 'L';
      if (RUN && !RUN.over) { log(T`Quest abgabebereit: ${this.name(q)} – [${key}] Questlog.`, 'epic'); Sound.play('quest'); }
      try { UI.toast(T('Quest abgabebereit'), `<span style="color:#ffd100">? ${esc(this.name(q))}</span>`, T`Belohnung: ${this.rewardText(q)}`, '#ffd100'); } catch { /* ohne Oberfläche (Messung) */ }
    }
    return true;
  },
  // Ereignis im Abenteuer: 'boss' | 'elite' | 'rare' | 'chest' | 'floorquest' | 'rescue' | 'trial' | 'daily' | 'spend' (n = Betrag)
  event(kind, n = 1) {
    if (!RUN) return;
    let changed = false;
    for (const q of this.list()) {
      const Q = LONG_QUESTS[q.id];
      if (Q.kind !== kind || (Q.ok && !Q.ok(RUN, q))) continue;
      changed = this.advance(q, q.have + n) || changed;
    }
    if (changed) { Meta.save(); UI.refresh(); }
  },
  // Nach jeder Runde (Meta.check): erreichte Werte (Ebene, Stufe)
  check(r) {
    if (r.ally && r.ally.hp > 0) r.stats.allyEver = true;
    // Ausgaben zählt spendGold (items.js) direkt beim Kauf
    let changed = false;
    for (const q of this.list()) {
      const Q = LONG_QUESTS[q.id];
      if (!Q.reach || (Q.ok && !Q.ok(r, q))) continue;
      changed = this.advance(q, Q.reach(r)) || changed;
    }
    if (changed) Meta.save();
  },
  // Ende eines Abenteuers: Tages-Herausforderung zählt, ein Tausch wird wieder frei
  endRun(r) {
    if (!this.open()) return;
    if (r.mode.daily) this.event('daily');
    this.state().swap = 1;
  },

  // Abgeben: Belohnung gutschreiben, der Platz bekommt eine neue Quest · gibt die Belohnung als Text zurück (oder null)
  turnIn(i) {
    const s = this.state(), q = s.list[i];
    if (!q || !this.ready(q)) return null;
    const d = Meta.data, text = this.rewardText(q);
    const fame = q.reward.fame || Math.round((q.reward.gold || 0) / 10);   // ältere Stände: Gold-Belohnung als Ruhm
    d.fame += fame; d.totalFame += fame;
    s.done = (s.done || 0) + 1; s.seq = (s.seq || 0) + 1;
    d.lifetime.longQuests = (d.lifetime.longQuests || 0) + 1;
    for (const z of Object.keys(FACTIONS)) gainRep(z, REP_LONGQUEST);   // Ruf bei allen Fraktionen
    { const old = s.list[i].id; s.list[i] = null; s.list[i] = this.roll(undefined, old); }
    Meta.save();
    return text;
  },
  // Tauschen: einmal je beendetem Abenteuer
  canSwap(i) { const s = this.state(), q = s.list[i]; return !!q && !this.ready(q) && (s.swap || 0) > 0; },
  swap(i) {
    const s = this.state();
    if (!this.canSwap(i)) return false;
    s.swap = 0; s.seq = (s.seq || 0) + 1;
    { const old = s.list[i].id; s.list[i] = null; s.list[i] = this.roll(undefined, old); }
    Meta.save();
    return true;
  },
};
