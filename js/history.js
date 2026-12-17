'use strict';
// Ehrenhalle: Verlauf aller beendeten Runs (gestorben oder aufgegeben) im localStorage.
// Bestenliste = sortiert nach Ebene, dann Stufe, dann Siegen.

const HISTORY_KEY = STORE_KEYS.history, HISTORY_MAX = 200;

const History = {
  list: [],

  load() {
    this.list = loadStore(HISTORY_KEY, Array.isArray) || [];   // beschädigt: Sicherung + Hinweis
  },

  save() {
    if (DEV_STATE.on) return;   // Dev-Modus: nichts speichern
    safeSet(HISTORY_KEY, JSON.stringify(this.list));
  },

  // outcome: 'dead' | 'quit' | 'win'
  add(r, outcome) {
    const p = r.player;
    const killer = outcome === 'dead'
      ? [...r.log].reverse().find(l => l.cls === 'bad' && l.text !== T('Ihr seid gestorben.'))
      : null;
    const entry = {
      id: Date.now(), date: Date.now(), outcome, name: p.name, cls: p.cls.id, race: p.race,
      level: p.level, depth: r.depth, kills: r.stats.kills, turns: r.turn, gold: r.stats.gold,
      bosses: r.stats.bosses, killer: killer ? killer.text : '', seed: r.seedStr,
      killerKey: outcome === 'dead' ? r.stats.lastHitKey || null : null, difficulty: (r.mode && r.mode.difficulty) || 'normal',
      mplus: (r.mode && r.mode.mplus) || null, daily: (r.mode && r.mode.daily) || null, title: Meta.data.title || '', spec: p.spec || null,
      schools: activeSchools(p).slice(0, 2),   // Talent-Schulen: die zwei stärksten [[id, Ränge], …]
    };
    this.list.unshift(entry);
    if (this.list.length > HISTORY_MAX) this.list.length = HISTORY_MAX;
    this.save();
    return entry;
  },

  // filter: { cls, race, outcome } – 'all' oder ein Wert
  filtered(f) {
    return this.list.filter(e => (f.cls === 'all' || e.cls === f.cls) && (f.race === 'all' || e.race === f.race)
      && (f.outcome === 'all' || e.outcome === f.outcome));
  },

  ranked(f) {
    return this.filtered(f).slice().sort((a, b) => b.depth - a.depth || b.level - a.level || b.kills - a.kills || a.turns - b.turns);
  },

  // Bester Run über alle Klassen und Völker?
  isRecord(entry) {
    return this.ranked({ cls: 'all', race: 'all', outcome: 'all' })[0] === entry;
  },

  clear() { this.list = []; this.save(); },
};

History.load();
Meta.seedTotals();
