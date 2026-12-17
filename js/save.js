'use strict';
// Speichern & Fortsetzen: Der laufende Run wird nach jeder Runde im localStorage abgelegt.
// Verweise (Klasse, Monsterdaten, Ziel, Begleiter) werden als Schlüssel/IDs gespeichert und beim Laden aufgelöst.

// Version 2: Attribute, Zusatzleiste – ältere Spielstände passen nicht mehr dazu
const SAVE_KEY = STORE_KEYS.save, SAVE_VERSION = 2, SAVE_DELAY = 1500;

const dataByKey = key => MONSTERS[key] || BOSSES.find(b => b.key === key) || minibossByKey(key) || null;

function serializeRun() {
  const r = RUN;
  const ent = e => {
    const o = { ...e, dataKey: (e.data && e.data.key) || null };
    delete o.data; delete o.cls;
    return o;
  };
  return {
    v: SAVE_VERSION, savedAt: Date.now(),
    seedStr: r.seedStr, rng: r.rng.getState(), depth: r.depth, turn: r.turn, log: r.log.slice(-60),
    stats: r.stats, nextId: r.nextId, stairsSealed: r.stairsSealed, bossName: r.bossName, trial: r.trial,
    mode: r.mode, floor: r.floor, pactOffer: r.pactOffer || null, pactPending: !!r.pactPending, victoryPending: !!r.victoryPending, winFame: r.winFame,
    map: { tiles: Array.from(r.map.tiles), rooms: r.map.rooms, stairs: r.map.stairs },
    explored: Array.from(r.explored),
    items: r.items, entities: r.entities.map(ent),
    clsId: r.player.cls.id, targetId: r.target ? r.target.id : null,
    pet: r.pet ? ent(r.pet) : null, allyId: r.ally ? r.ally.id : null,
    // für die Anzeige im Hauptmenü
    summary: { name: r.player.name, cls: r.player.cls.name, level: r.player.level, depth: r.depth, zone: r.zone.name },
  };
}

function deserializeRun(s) {
  const revive = o => { o.data = o.dataKey ? dataByKey(o.dataKey) : {}; delete o.dataKey; return o; };
  const entities = s.entities.map(revive);
  const player = entities.find(e => e.kind === 'player');
  player.cls = CLASSES.find(c => c.id === s.clsId);
  const rng = makeRng(0);
  rng.setState(s.rng);
  const r = {
    seedStr: s.seedStr, rng, depth: s.depth, player, entities, items: s.items, log: s.log, turn: s.turn,
    target: entities.find(e => e.id === s.targetId) || null, floaters: [], flashes: [], over: false, deathShown: false,
    nextId: s.nextId, dirty: true, batch: false, stairsSealed: s.stairsSealed, bossName: s.bossName,
    pendingSwap: [], trial: s.trial, stats: s.stats, pactOffer: s.pactOffer || null, pactPending: !!s.pactPending, victoryPending: !!s.victoryPending, winFame: s.winFame,
    mode: s.mode || { difficulty: 'normal', daily: null, dailyMod: null, endless: false }, floor: s.floor || {},
    map: { w: MAP_W, h: MAP_H, tiles: Uint8Array.from(s.map.tiles), rooms: s.map.rooms, stairs: s.map.stairs },
    explored: Uint8Array.from(s.explored), visible: new Uint8Array(MAP_W * MAP_H),
  };
  r.zone = zoneFor(r.depth, r.seedStr);
  r.pet = s.pet ? (entities.find(e => e.id === s.pet.id) || revive(s.pet)) : null;
  r.ally = entities.find(e => e.id === s.allyId) || null;
  migrateRun(r);   // ältere Spielstände auf den heutigen Stand bringen (migrate.js)
  return r;
}

const Save = {
  // Gebündelt: nach jeder Runde gerufen, geschrieben wird höchstens alle SAVE_DELAY ms (der ganze Run als JSON kostet spürbar
  // Zeit, etwa beim automatischen Erkunden). now: sofort (Seite wird geschlossen oder versteckt) – siehe flush
  timer: null,
  store(now = false) {
    if (now) return this.flush();
    if (!this.timer) this.timer = setTimeout(() => this.flush(), SAVE_DELAY);
  },
  // Dev-Modus: weder speichern noch löschen – ein echter Spielstand bleibt unberührt
  flush() {
    clearTimeout(this.timer); this.timer = null;
    if (!RUN || RUN.over || DEV_STATE.on || (typeof G !== 'undefined' && G.crashed)) return;   // nach einem Fehler: letzten guten Stand behalten
    safeSet(SAVE_KEY, JSON.stringify(serializeRun()));
  },
  clear() {
    clearTimeout(this.timer); this.timer = null;   // kein gebündeltes Speichern mehr nach dem Löschen
    if (DEV_STATE.on) return;
    try { localStorage.removeItem(SAVE_KEY); } catch { /* egal */ }
  },
  peek() {
    if (this.timer) this.flush();   // ausstehendes Speichern zuerst (Hauptmenü zeigt sonst einen veralteten Stand)
    // Beschädigt oder aus einer anderen Spielversion: als '.bak' gesichert, entfernt und beim Start gemeldet (STORE_DAMAGED)
    const s = loadStore(SAVE_KEY, x => x && typeof x === 'object' && x.v === SAVE_VERSION && x.summary);
    if (!s && STORE_DAMAGED.includes(SAVE_KEY) && !DEV_STATE.on) try { localStorage.removeItem(SAVE_KEY); } catch { /* egal */ }
    return s;
  },
  // Lädt den gespeicherten Run nach RUN; false, wenn keiner da oder er beschädigt ist
  load() {
    const s = this.peek();
    if (!s) return false;
    try { RUN = deserializeRun(s); } catch (e) {
      console.error(e);
      if (!DEV_STATE.on) safeSet(SAVE_KEY + '.bak', localStorage.getItem(SAVE_KEY) || '');   // Sicherung zur Fehlersuche
      this.clear(); return false;
    }
    if (RUN.ally && RUN.ally.comp && RUN.ally.hp > 0) refreshCompanion(RUN.ally);   // Werte nach den aktuellen Regeln (Ausrüstung, Krit, Tempo)
    computeFov();
    validateTarget();
    log(T('Spielstand geladen.'), 'info');
    return true;
  },
};
