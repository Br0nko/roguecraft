'use strict';
// Kompendium: merkt sich runübergreifend (localStorage) entdeckte Gegner, Talente und Ausrüstung.
// Ohne verfügbaren Speicher funktioniert es für die aktuelle Sitzung weiter.

// NOTABLE_RARITY: ab dieser Seltenheit (Episch) kommt ein Gegenstand in die "Besonderen Funde"
const CODEX_KEY = STORE_KEYS.codex, NOTABLE_MAX = 40, NOTABLE_RARITY = 4;

const Codex = {
  data: null,
  dirty: false,

  load() {
    this.dirty = false;   // frisch geladen = nichts zu speichern (sonst schriebe ein Merker aus dem Dev-Modus später doch noch)
    const d = loadStore(CODEX_KEY, x => x && typeof x === 'object' && !Array.isArray(x));   // beschädigt: Sicherung + Hinweis
    this.data = Object.assign({ monsters: {}, talents: {}, gearTypes: {}, affixes: {}, rarities: {}, items: {}, blessings: {}, boons: {}, shrooms: {}, dishes: {}, enchants: {}, gems: {},
      legends: {}, sets: {}, notable: [], viewed: {}, viewedInit: false, world: {} }, d || {});   // viewed: im Kompendium angesehene Einträge (Neu-Markierung)
    // world: Reiter „Welt“ – Ereignisse, Personen, Begleittiere, Totems, Affixe, Modifikatoren, Elite-Eigenschaften, Fallen, Aufträge
    // Ältere Spielstände haben auch rare Funde gesammelt
    this.data.notable = this.data.notable.filter(n => (n.item ? n.item.rarity : n.rarity) >= NOTABLE_RARITY);
    for (const n of this.data.notable) migrateLegacyAffixes(n.item);
    for (const id of ['hp', 'dmg', 'spell', 'res']) delete this.data.affixes[id];
  },

  // Gebündelt (z. B. beim Durchblättern des Kompendiums): höchstens einmal je Sekunde
  saveSoon() { clearTimeout(this.timer); this.timer = setTimeout(() => this.save(), 1000); },
  save() {
    clearTimeout(this.timer);
    if (!this.dirty || DEV_STATE.on) return;   // Dev-Modus: nichts speichern
    this.dirty = false;
    safeSet(CODEX_KEY, JSON.stringify(this.data));
  },

  // true, wenn der Gegner zum ersten Mal gesehen wurde
  seeMonster(key) {
    const m = this.data.monsters[key] ||= { kills: 0 };
    if (m.seen) return false;
    m.seen = true; this.dirty = true;
    return true;
  },
  killMonster(key) {
    const m = this.data.monsters[key] ||= { kills: 0 };
    m.seen = true; m.kills++; this.dirty = true;
  },

  // Pakte: angeboten (gesehen) bzw. angenommen (Anzahl)
  seePact(id) { const d = (this.data.pacts ||= {}); if (!(id in d)) { d[id] = 0; this.dirty = true; } },
  takePact(id) { const d = (this.data.pacts ||= {}); d[id] = (d[id] || 0) + 1; this.dirty = true; },

  seeTalent(id) {
    const t = this.data.talents[id] ||= { learned: 0 };
    if (!t.seen) { t.seen = true; this.dirty = true; }
  },
  learnTalent(id) {
    this.seeTalent(id);
    this.data.talents[id].learned++; this.dirty = true;
    // Talent-Schulen: höchster je erreichter Rang
    const p = RUN && RUN.player, d = (this.data.schools ||= {});
    if (p) for (const [s, n] of Object.entries(schoolRanks(p))) if (n > (d[s] || 0)) d[s] = n;
  },

  // Jeder Gegenstand wird nur einmal erfasst; ab Episch landet er in den "Besonderen Funden"
  findItem(item) {
    if (item.codexed) return;
    item.codexed = true;
    const d = this.data;
    d.gearTypes[item.type] = true;
    d.rarities[item.rarity] = true;
    for (const a of item.affixes) d.affixes[a.id] = true;
    if (item.legend) d.legends[item.legend] = true;
    if (item.set) d.sets[item.set] = true;
    if (item.rarity >= NOTABLE_RARITY && !item.heirloom) {
      // Kopie des Gegenstands: so lässt sich der Tooltip später in jeder Sprache neu aufbauen
      d.notable.unshift({ item: JSON.parse(JSON.stringify(item)), cls: RUN.player.cls.id, depth: RUN.depth, date: Date.now() });
      d.notable.length = Math.min(d.notable.length, NOTABLE_MAX);
    }
    this.dirty = true;
  },

  // Tränke, Schriftrollen und Elixiere (id aus ITEMS bzw. CONSUMABLES)
  findStack(id) { this.find('items', id); },

  // Allgemein: Eintrag einer Gruppe (items, blessings, enchants) als entdeckt markieren und mitzählen
  find(group, id) {
    const g = this.data[group];
    g[id] = (g[id] || 0) + 1;
    this.dirty = true;
    this.save();
  },

  // Die besonderen Funde gehören zur Ehrenhalle und bleiben beim Zurücksetzen des Kompendiums erhalten
  reset() {
    const notable = this.data.notable;
    try { localStorage.removeItem(CODEX_KEY); } catch { /* egal */ }
    this.load();
    this.data.notable = notable; this.dirty = true; this.save();
  },
  clearFinds() {
    this.data.notable = []; this.dirty = true; this.save();
  },

  // Reiter „Welt“: Eintrag als begegnet markieren (z. B. 'event:shrine', 'npc:smith', 'trap:dart')
  meet(key) {
    if (this.data.world[key]) return;
    this.data.world[key] = 1; this.dirty = true;
  },
  // Was in dieser Runde zu sehen bzw. aktiv ist
  meetWorld(r) {
    const p = r.player;
    for (const it of r.items) {
      if (it.hidden || !isVisible(it.x, it.y)) continue;
      if (it.type === 'event') this.meet('event:' + it.ev);
      else if (it.type === 'trap') this.meet('trap:' + it.kind);
    }
    for (const e of r.entities) {
      if (e.kind === 'npc' && isVisible(e.x, e.y)) this.meet('npc:' + e.role);
      else if (e.kind === 'pet' && e.hp > 0) this.meet('pet:' + e.petType);
      else if (e.kind === 'totem' && e.hp > 0) this.meet('totem:' + e.totem);
    }
    for (const e of visibleEnemies()) for (const id of e.elite || []) this.meet('elite:' + id);
    if (r.floor && r.floor.mod) this.meet('mod:' + r.floor.mod);
    if (r.floor && r.floor.quest) this.meet('quest:' + r.floor.quest.id);
    for (const id of difficulty().affixes || []) this.meet('maffix:' + id);
    this.meet('diff:' + (r.mode.difficulty || 'normal'));
    if (p.petType && r.pet) this.meet('pet:' + p.petType);
  },

  // Nach jeder Runde: sichtbare Gegner und Begegnungen der Welt erfassen und speichern
  observe() {
    for (const e of visibleEnemies())
      this.seeMonster(e.data.key);   // das Kompendium markiert neue Einträge selbst – keine eigene Log-Zeile
    if (RUN) this.meetWorld(RUN);
    this.save();
  },
};

Codex.load();
