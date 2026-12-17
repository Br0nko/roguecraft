'use strict';
// Spezialisierungen: ab Stufe 5 wählt jede Klasse eine von drei Ausrichtungen (der Druide eine von vier) – wie im MMO.
// Jede bringt einen dauerhaften Vorteil (dmg: Faktor auf verursachten Schaden, taken: auf erlittenen, apply: einmalig, remove: macht apply
// beim Wechsel rückgängig)
// und eine fünfte Fähigkeit (Taste ab5). Die Fähigkeiten stehen hier, damit alles zu einer Spezialisierung beisammen ist.
// cdMods: Abklingzeit-Änderung einzelner Fähigkeiten (abilityStat) · petMult: Faktor auf Gesundheit und Schaden des Begleittiers

const SPEC_LEVEL = 5;
// Stufe der vierten Grundfähigkeit einer Klasse (ABILITIES[…].level) – für Texte
const fourthLevel = cls => ((cls && ABILITIES[cls.abilities[3]]) || {}).level || 1;

const SPECS = {
  // ---------- Krieger ----------
  arms:     { cls: 'warrior', name: 'Waffen', ability: 'mortal', dmg: 1.2, taken: 0.9, desc: '+20% Schaden, −10% erlittener Schaden. Tiefe Wunden: Kritische Treffer lassen das Ziel 3 Runden bluten.' },
  prot:     { cls: 'warrior', name: 'Schutz', ability: 'shieldslam', dmg: 1.15, taken: 0.95, desc: '+15% Schaden, −5% erlittener Schaden, +3 Rüstung. Groll: Jeder Nahkampftreffer gegen Euch bringt 5 Wut.', apply(p) { p.armor += 3; }, remove(p) { p.armor -= 3; } },
  fury:     { cls: 'warrior', name: 'Furor', ability: 'bloodthirst', dmg: 1.38, desc: '+38% Schaden. Kampfeswut: Kritische Treffer bringen 10 Wut und 3 Runden lang +15% Schaden (danach 2 Runden nicht erneut auslösbar, auch keine Wut).' },
  // ---------- Magier ----------
  fire:     { cls: 'mage', name: 'Feuer', ability: 'pyro', dmg: 1.6, taken: 0.95, desc: '+60% Schaden, −5% erlittener Schaden. Flammenherz: Kritische Treffer setzen das Ziel in Brand.' },
  frost:    { cls: 'mage', name: 'Frost', ability: 'icelance', dmg: 1.22, taken: 0.95, desc: '+22% Schaden, −5% erlittener Schaden. Klirrende Kälte: Eure Fähigkeiten verlangsamen das Ziel 2 Runden.' },
  arcane:   { cls: 'mage', name: 'Arkan', ability: 'arcaneblast', dmg: 1.66, taken: 0.95, desc: '+66% Schaden, −5% erlittener Schaden. Freizaubern: Kritische Treffer mit Fähigkeiten machen Euren nächsten Zauber kostenlos.' },
  // ---------- Schurke ----------
  assassin: { cls: 'rogue', name: 'Meucheln', ability: 'mutilate', dmg: 1.8, taken: 0.92, desc: '+80% Schaden, −8% erlittener Schaden, +6% kritische Trefferchance. Mordlust: Kritische Treffer mit Fähigkeiten bringen 1 Combopunkt.', apply(p) { p.crit += 0.06; }, remove(p) { p.crit -= 0.06; } },
  combat:   { cls: 'rogue', name: 'Kampf', ability: 'flurry', dmg: 1.65, taken: 0.92, desc: '+65% Schaden, −8% erlittener Schaden, +8% Ausweichen. Klingenfluss: Jedes Ausweichen bringt 15 Energie.', apply(p) { p.dodge += 0.08; }, remove(p) { p.dodge -= 0.08; } },
  subtlety: { cls: 'rogue', name: 'Täuschung', ability: 'shadowstrike', dmg: 1.8, taken: 0.9, cdMods: { vanish: -4 }, desc: '+80% Schaden, −10% erlittener Schaden. Meister der Schatten: Abklingzeit von Verschwinden −4 Runden, +50% Schaden gegen Gegner, die Euch noch nicht bemerkt haben.' },
  // ---------- Jäger ----------
  beast:    { cls: 'hunter', name: 'Tierherrschaft', ability: 'wrath', petMult: 1.05, desc: 'Euer Begleittier hat 5% mehr Gesundheit und Schaden. Rudelband: Jeder besiegte Gegner heilt Euer Tier um 10%.', apply() { refreshPet(); }, remove() { refreshPet(); } },
  marks:    { cls: 'hunter', name: 'Treffsicherheit', ability: 'aimed', desc: 'Scharfschützentraining: +20% Schaden gegen Ziele ab 5 Feldern Abstand.' },
  survival: { cls: 'hunter', name: 'Überleben', ability: 'wildfire', desc: 'Überlebenskunst: +10% Schaden gegen Ziele, die unter Schaden über Zeit leiden.' },
  // ---------- Priester ----------
  holy:     { cls: 'priest', name: 'Heilig', ability: 'renew', dmg: 1.1, taken: 0.85, desc: '+10% Schaden, −15% erlittener Schaden. Echo des Lichts: Die Hälfte Eurer Überheilung wird zu einem Schild (höchstens 20% Eurer max. Gesundheit).' },
  shadow:   { cls: 'priest', name: 'Schatten', ability: 'mindblast', dmg: 1.3, desc: '+30% Schaden. Schattenhunger: Schaden durch Fähigkeiten heilt Euch um 10%.' },
  disc:     { cls: 'priest', name: 'Disziplin', ability: 'penance', dmg: 1.1, taken: 0.9, desc: '+10% Schaden, −10% erlittener Schaden. Abbitte: 15% des Schadens Eurer Fähigkeiten heilen Euch und Eure Begleiter in der Nähe; Machtwort: Schild absorbiert 40% mehr.' },
  // ---------- Paladin ----------
  retri:    { cls: 'paladin', name: 'Vergeltung', ability: 'verdict', dmg: 1.25, taken: 0.9, desc: '+25% Schaden, −10% erlittener Schaden. Gerechter Zorn: Kritische Treffer heilen Euch um 4% Eurer max. Gesundheit.' },
  protpal:  { cls: 'paladin', name: 'Schutz', ability: 'avenger', dmg: 1.35, taken: 0.95, desc: '+35% Schaden, −5% erlittener Schaden, +3 Rüstung. Bastion des Lichts: In Eurer Weihe erleidet Ihr 15% weniger Schaden.', apply(p) { p.armor += 3; }, remove(p) { p.armor -= 3; } },
  holypal:  { cls: 'paladin', name: 'Heilig', ability: 'holyshock', dmg: 1.35, taken: 0.9, desc: '+35% Schaden, −10% erlittener Schaden. Lichtenergie: Heiliges Licht heilt 30% mehr, kritische Treffer setzen Heiliger Schock zurück.' },
  // ---------- Hexenmeister ----------
  affli:    { cls: 'warlock', name: 'Gebrechen', ability: 'drain', dmg: 1.15, desc: '+15% Schaden. Seelenzehrung: Stirbt ein Gegner mit Schaden über Zeit, erhaltet Ihr 8% Mana.' },
  destro:   { cls: 'warlock', name: 'Zerstörung', ability: 'chaosbolt', dmg: 1.15, taken: 0.9, desc: '+15% Schaden, −10% erlittener Schaden. Chaosglut: +50% Krit-Schaden.' },
  demo:     { cls: 'warlock', name: 'Dämonologie', ability: 'handofguldan', taken: 0.9, petMult: 1.2, desc: '−10% erlittener Schaden. Dämonischer Pakt: Euer Leerwandler hat 20% mehr Gesundheit und Schaden.',
    apply() { refreshPet(); }, remove() { refreshPet(); } },
  // ---------- Druide ----------
  feral:    { cls: 'druid', name: 'Wildheit', ability: 'catform', dmg: 1.55, taken: 0.7, hpLvl: 2,   // Nahkämpfer: die Gesundheit des Druiden reicht sonst nicht
    apply(p) { const n = 2 * (p.level - 1); p.maxHp += n; p.hp += n; }, remove(p) { const n = 2 * (p.level - 1); p.maxHp -= n; p.hp = Math.min(p.hp, p.maxHp); },
    desc: '+2 Gesundheit je Stufe. Katzengestalt: +55% Schaden, −30% erlittener Schaden, +1 Waffenschaden je Zaubermacht, +2 Rüstung (+1 je 4 Stufen).' },
  resto:    { cls: 'druid', name: 'Wiederherstellung', ability: 'rejuv', dmg: 1.25, taken: 0.85, healMult: 1.15, desc: '+25% Schaden, −15% erlittener Schaden, +15% erhaltene Heilung. Wildwuchs: Heilungen über Zeit halten 2 Runden länger.' },
  balance:  { cls: 'druid', name: 'Gleichgewicht', ability: 'starfire', dmg: 1.5, taken: 0.9, desc: '+50% Schaden, −10% erlittener Schaden. Astrale Kraft: Mondfeuer hält 2 Runden länger, kritische Treffer mit Fähigkeiten geben 5% Mana.' },
  // Wächter: Tank in Bärengestalt – Wut statt Mana (p.rage), eigene Leiste (BEAR_ABILITIES), Rüstung und doppelte Bedrohung
  guardian: { cls: 'druid', name: 'Wächter', ability: 'bearform', dmg: 1.45, taken: 0.72, hpLvl: 3,
    apply(p) { const n = 3 * (p.level - 1); p.maxHp += n; p.hp += n; }, remove(p) { const n = 3 * (p.level - 1); p.maxHp -= n; p.hp = Math.min(p.hp, p.maxHp); },
    desc: '+3 Gesundheit je Stufe. Bärengestalt: +45% Schaden, −28% erlittener Schaden, +1 Waffenschaden je Zaubermacht, +4 Rüstung (+1 je 2 Stufen), doppelte Bedrohung.' },
  // ---------- Schamane ----------
  elemental: { cls: 'shaman', name: 'Elementar', ability: 'chainlightning', dmg: 1.85, taken: 0.9, desc: '+85% Schaden, −10% erlittener Schaden. Elementarfluss: Kritische Treffer mit Fähigkeiten verkürzen alle Abklingzeiten um 1 Runde.' },
  // Verstärkung: Beidhändigkeit (canDualWield, items.js) und längere Totems (placeTotem) – beim Wechsel wandert eine Schildhand-Waffe zurück
  enhance:   { cls: 'shaman', name: 'Verstärkung', ability: 'stormstrike', dmg: 1.57,
    desc: '+57% Schaden. Totems halten 3 Runden länger, zwei Einhandwaffen möglich. Windzorn: Nahkampftreffer lösen mit 15% Chance einen zusätzlichen Angriff aus.', remove(p) { dropOffhandWeapon(p); } },
  restosham: { cls: 'shaman', name: 'Wiederherstellung', ability: 'riptide', dmg: 1.35, taken: 0.9, healMult: 1.15, desc: '+35% Schaden, −10% erlittener Schaden, +15% erhaltene Heilung. Gezeitenwoge: Das Totem des heilenden Flusses heilt 50% mehr.' },
};

// Ohne Beidhändigkeit: eine Waffe in der Schildhand zurück in die Taschen – sind sie voll, bleibt sie am Boden liegen
function dropOffhandWeapon(p) {
  const it = p.equip.offhand;
  if (!it || it.slot !== 'weapon' || canDualWield(p)) return;
  applyItem(p, it, -1, 'offhand');
  p.equip.offhand = null;
  if (!bagFull(p)) { p.bag.push(it); log(T`[${it.name}] wandert zurück in Eure Taschen – ohne Beidhändigkeit keine zweite Waffe.`, 'info'); }
  else { RUN.items.push({ type: 'gear', item: it, x: p.x, y: p.y }); log(T`[${it.name}] bleibt liegen – Taschen voll.`, 'loot'); }
}

const specsFor = cls => Object.keys(SPECS).filter(id => SPECS[id].cls === cls.id);
const playerSpec = p => (p && p.spec ? SPECS[p.spec] : null);
// Schadens- und Schutzbonus der Spezialisierung – Wildheit und Wächter nur in ihrer Gestalt
const specBonus = p => { const s = playerSpec(p); return s && !(p.spec === 'feral' && !inCatForm(p)) && !(p.spec === 'guardian' && !inBearForm(p)) ? s : null; };
const specDamageMult = (src, o = {}) => (o.dot && !o.ability ? 1 : (specBonus(src) && specBonus(src).dmg) || 1);
const specTakenMult = tgt => (specBonus(tgt) && specBonus(tgt).taken) || 1;
const canChooseSpec = p => !p.spec && p.level >= SPEC_LEVEL;

// ---------------------------------------------------------------- Signatur-Passive der Spezialisierungen
// Direkter Treffer des Helden (kein Schaden über Zeit, keine Nebenwirkung) – aus dealDamage
const FURY_ICD = 2;   // Kampfeswut: Runden Sperre nach dem Ende
function specOnHit(p, t, dmg, crit, o) {
  const s = p.spec, ab = !!o.ability;
  if (!s || dmg <= 0) return;
  // Abklingzeit, Ressource, Heilung und Combopunkt aus Krits: höchstens einmal je Zug (wie talentOnCrit) – Kettenblitz & Co. brächten sonst mehr
  const once = !crit || p.specCritTurn !== RUN.turn;
  if (crit) p.specCritTurn = RUN.turn;
  if (s === 'arms' && crit && t.hp > 0) addEffect(t, { id: 'deepwound', type: 'dot', name: 'Tiefe Wunden', dmg: 3 + Math.floor(p.level / 2), turns: 3, color: '#ff4040' });
  if (s === 'fire' && crit && t.hp > 0) addEffect(t, fx('burn', { dmg: 2 + Math.floor(p.level / 3), turns: 3 }));
  if (s === 'frost' && ab && t.hp > 0) addEffect(t, fx('slow', { turns: 2 }));
  if (s === 'assassin' && crit && ab && once) p.combo = Math.min(5, p.combo + 1);  if (s === 'shadow' && ab) heal(p, dmg * 0.1, '', true);
  if (s === 'retri' && crit && once) heal(p, p.maxHp * 0.04, '', true);
  if (s === 'elemental' && crit && ab && once) for (const k in p.cds) if (k !== 'potion' && --p.cds[k] <= 0) delete p.cds[k];
  // Kampfeswut: nicht erneuerbar, solange sie wirkt, und danach FURY_ICD Runden gesperrt (mit Krit am Limit war sie sonst dauerhaft aktiv)
  // … auch die 10 Wut gibt es nur beim Auslösen (sonst ist Krit am Limit ein Dauerstrom an Wut für Blutdurst)
  if (s === 'fury' && crit && !(p.furyCd > 0)) {
    const n = 3 + (tal('w_enrage') ? 2 : 0);   // Wutanfall: 2 Runden länger
    gainRes(p, 10);
    addEffect(p, { id: 'furyrage', type: 'buff', name: 'Kampfeswut', turns: n });
    p.furyCd = n + FURY_ICD;
  }
  if (s === 'arcane' && crit && ab) grantClearcast(p);
  if (s === 'holypal' && crit && p.cds.holyshock) { delete p.cds.holyshock; floater(p, T('Lichtenergie'), '#ffe080'); }
  if (s === 'balance' && crit && ab && once) gainRes(p, p.resMax * 0.05);
  // Abbitte (Disziplin): Schaden der Fähigkeiten heilt Euch und die Begleiter in der Nähe
  if (s === 'disc' && ab) for (const x of [p, ...allies().filter(a => a.kind !== 'totem' && cheb(a, p) <= 5)]) if (x.hp > 0 && x.hp < x.maxHp) heal(x, dmg * 0.15, '', true);
}
// Jeder Nahkampftreffer (Standardangriff und Nahkampffähigkeiten) – aus onPlayerMeleeHit
function specOnMelee(p, t, dmg) {
  // Windzorn (Verstärkung): ein zusätzlicher Angriff – nie als Kette (RUN.windfury)
  if (p.spec === 'enhance' && dmg > 0 && t.hp > 0 && !RUN.windfury && RUN.rng.chance(0.15)) {
    RUN.windfury = true;
    floater(p, T('Windzorn'), '#9fd0ff');
    try { meleeAttack(p, t); } finally { RUN.windfury = false; }
  }
  // Rasender Zorn (Heldentalent, Furor): in Kampfeswut heilt jeder Nahkampftreffer
  if (tal('h_ragingfury') && dmg > 0 && hasEffect(p, 'furyrage')) heal(p, p.maxHp * 0.01 * tal('h_ragingfury'), '', true);
  if (inBearForm(p) && dmg > 0) gainRage(p, BEAR_RAGE.hit);   // Bärengestalt: Treffer bringen Wut
}
// Nach dem Einsatz einer Fähigkeit (Kosten bezahlt) – Heldentalente, die an eine Fähigkeit anknüpfen
function specOnAbility(p, id) {
  if (id === 'blink' && tal('h_evocation')) gainRes(p, p.resMax * (tal('h_evocation') >= 2 ? 0.5 : 0.3));   // Hervorrufung
  if (id === 'vanish' && tal('h_premed')) { p.combo = 5; if (tal('h_premed') >= 2) p.windCrit = true; }   // Vorbedacht
  if (id === 'concussive' && tal('h_mongoose') && p.cds.wildfire && RUN.rng.chance(tal('h_mongoose') >= 2 ? 0.5 : 0.25)) { delete p.cds.wildfire; floater(p, TALENTS.h_mongoose.name, HERO_COLOR); }
  if (id === 'pws' && tal('h_borrowed')) {   // Geliehene Zeit
    grantClearcast(p);
    if (tal('h_borrowed') >= 2) for (const k in p.cds) if (k !== 'potion' && k !== 'pws' && --p.cds[k] <= 0) delete p.cds[k];
  }
}
// Besiegter Gegner – aus kill (neben heroOnKill)
function specOnKill(p, e) {
  if (p.spec === 'beast' && RUN.pet && RUN.pet.hp > 0) heal(RUN.pet, RUN.pet.maxHp * 0.1, '', true);
  if (p.spec === 'affli' && e.effects.some(f => f.type === 'dot')) gainRes(p, p.resMax * 0.08);
}
// Erlittener Schaden: Geweihter Boden (Schutz-Paladin in der eigenen Weihe)
const specTakenExtra = p => (p.spec === 'protpal' && onConsecration(p.x, p.y) ? 0.85 : 1);

// Bärengestalt (Wächter): wie die Katzengestalt ein Dauer-Effekt; Wut in p.rage – Treffer (ausgeteilt und eingesteckt) füllen sie,
// außerhalb des Kampfes verfällt sie. Rüstung und Zaubermacht als Waffenschaden: refreshAttrs (stats.js)
const BEAR_ABILITIES = ['mangle', 'swipe', 'frenzied'];
const BEAR_RAGE = { max: 100, hit: 6, hurt: 8, decay: 5, start: 20 };
const inBearForm = p => !!(p && p.spec === 'guardian' && hasEffect(p, 'bearform'));
const gainRage = (p, n) => { p.rage = clamp((p.rage || 0) + n, 0, BEAR_RAGE.max); };
function setBearForm(p, on) {
  if (on) {
    addEffect(p, { id: 'bearform', type: 'buff', name: 'Bärengestalt', turns: 1, perm: true });
    p.rage = Math.max(p.rage || 0, BEAR_RAGE.start);
    log(T('Ihr verwandelt Euch in einen Bären.'), 'info');
  } else {
    removeEffect(p, 'bearform');
    log(T('Ihr nehmt wieder Eure normale Gestalt an.'), 'info');
  }
  refreshAttrs(p);
  floater(p, on ? T('Bärengestalt') : T('Normale Gestalt'), '#c08040');
  UI.refresh();
}
// Gestalt-Fähigkeiten je Umschalter (Kompendium, Spezialisierungs-Text)
const FORM_ABILITIES = { catform: ['claw', 'maul', 'bite', 'pounce'], bearform: BEAR_ABILITIES };

// Katzengestalt (Wildheit): Zustand als Dauer-Effekt (wird gespeichert, erscheint als Effekt), Energie in p.energy
const CAT_ABILITIES = ['claw', 'maul', 'bite', 'pounce'];
const BITE_HEAL = 0.06;   // Wilder Biss: Heilung je Combopunkt (Anteil an der max. Gesundheit)
const CAT_ENERGY = { max: 100, regen: 12, ooc: 2 };
const inCatForm = p => !!(p && p.spec === 'feral' && hasEffect(p, 'catform'));
function setCatForm(p, on) {
  if (on) {
    addEffect(p, { id: 'catform', type: 'buff', name: 'Katzengestalt', turns: 1, perm: true });
    if (p.energy === undefined) p.energy = CAT_ENERGY.max;
    log(T('Ihr verwandelt Euch in eine Katze.'), 'info');
  } else {
    removeEffect(p, 'catform');
    p.combo = 0;
    log(T('Ihr nehmt wieder Eure normale Gestalt an.'), 'info');
  }
  refreshAttrs(p);   // Katzen-Bonus (Zaubermacht → Waffenschaden) gilt nur in Gestalt
  floater(p, on ? T('Katzengestalt') : T('Normale Gestalt'), '#ff7d0a');
  UI.refresh();
}
const gainEnergy = (p, n) => { p.energy = clamp((p.energy || 0) + n, 0, CAT_ENERGY.max); };

function chooseSpec(id) {
  const p = RUN.player, S = SPECS[id];
  if (!S || S.cls !== p.cls.id || !canChooseSpec(p)) return;
  p.spec = id;
  if (S.apply) S.apply(p);
  refreshAttrs(p);   // Katzengestalt hängt an der Spezialisierung
  log(T`Spezialisierung gewählt: ${S.name}! Neue Fähigkeit: ${ABILITIES[S.ability].name}.`, 'epic');
  chronicle(T`Spezialisierung: ${S.name}`, p.cls.color, 'spec');
  Sound.play('level');
  UI.refresh();
}

// ---------------------------------------------------------------- Heldentalente
// Ab Stufe 20 alle 5 Stufen eine Heldenwahl statt des Talentpunkts, abwechselnd:
// 20/30/40 …: Heldentalent der Spezialisierung (hero: 20) – die verworfene Karte oder Rang II einer gewählten;
// 25/35/45 …: Heldenweg für alle Klassen (hero: 25) – zwei aus acht, ein gewählter Weg kann Rang II erreichen.
// Jede Heldenstufe gibt zusätzlich Heldenkraft (+2% Schaden, +2% Gesundheit). Wirkung im Code per tal(id) (Rang 1 oder 2),
// Abklingzeiten über mods (zählen nur einmal). Gemerkt in p.heroPicks { stufe: id }; beim Spezialisierungswechsel neu wählen.
const HERO_START = 20, HERO_STEP = 5, HERO_POWER = 0.02;
// Stufenfolge für Texte: „20, 30, 40 …“ (Heldentalente) bzw. „25, 35, 45 …“ (Heldenwege)
const heroLevelList = s => `${s}, ${s + 10}, ${s + 20} …`;
const isHeroLevel = l => l >= HERO_START && (l - HERO_START) % HERO_STEP === 0;
const heroKind = l => ((l - HERO_START) / HERO_STEP) % 2 === 0 ? 20 : 25;
const heroLevelsUpTo = lvl => { const a = []; for (let l = HERO_START; l <= lvl; l += HERO_STEP) a.push(l); return a; };
const heroPowerCount = p => heroLevelsUpTo(p.level).length;
const HERO_COLOR = '#ffb040';
const heroName = (id, rank) => TALENTS[id].name + (rank >= 2 ? ' II' : '');
const heroDesc = (id, rank) => (rank >= 2 && TALENTS[id].desc2) || TALENTS[id].desc;
Object.assign(TALENTS, {
  // ---------- Krieger ----------
  h_bloodbath:  { hero: 20, cls: 'warrior', spec: 'arms', ab: 'charge', name: 'Blutbad', max: 1, desc: 'Jeder besiegte Gegner gibt 20 Wut und setzt Sturmangriff zurück.' },
  h_headsman:   { hero: 20, cls: 'warrior', spec: 'arms', ab: 'mortal', name: 'Henkersbeil', max: 1, desc: 'Tödlicher Stoß verursacht gegen Ziele unter 35% Gesundheit doppelten Schaden.' },
  h_thornwall:  { hero: 20, cls: 'warrior', spec: 'prot', ab: 'shieldwall', name: 'Dornenwall', max: 1, desc: 'Während Schildwall erleiden Nahkampf-Angreifer den Schaden, den der Wall verhindert.' },
  h_laststand:  { hero: 20, cls: 'warrior', spec: 'prot', ab: 'shieldwall', name: 'Letztes Aufgebot', max: 1, desc: 'Fällt Eure Gesundheit unter 25%, hebt Ihr einmal pro Ebene sofort Schildwall – ohne Kosten und Abklingzeit.' },
  h_rampage:    { hero: 20, cls: 'warrior', spec: 'fury', ab: 'bloodthirst', name: 'Toben', max: 1, desc: 'Blutdurst trifft auch alle angrenzenden Gegner mit 50% Schaden.' },
  h_ragingfury: { hero: 20, cls: 'warrior', spec: 'fury', name: 'Rasender Zorn', max: 1, desc: 'Während Kampfeswut heilt Euch jeder Nahkampftreffer um 1% Eurer max. Gesundheit.' },
  // ---------- Magier ----------
  h_wildfire:   { hero: 20, cls: 'mage', spec: 'fire', ab: 'pyro', name: 'Flächenbrand', max: 1, desc: 'Stirbt ein brennender Gegner, geraten alle angrenzenden Gegner in Brand.' },
  h_heatwave:   { hero: 20, cls: 'mage', spec: 'fire', name: 'Hitzewelle', max: 1, desc: 'Pyroschlag: Abklingzeit −3 Runden.', mods: { ability: 'pyro', cd: -3 } },
  h_icecold:    { hero: 20, cls: 'mage', spec: 'frost', name: 'Eiskälte', max: 1, desc: 'Eislanze hat keine Abklingzeit mehr.', mods: { ability: 'icelance', cd: -2 } },
  h_icebarrier: { hero: 20, cls: 'mage', spec: 'frost', ab: 'frostnova', name: 'Eisbarriere', max: 1, desc: 'Frostnova umgibt Euch zusätzlich 6 Runden lang mit einem Schild über 20% Eurer max. Gesundheit.' },
  h_arcsurge:   { hero: 20, cls: 'mage', spec: 'arcane', ab: 'arcaneblast', name: 'Arkane Woge', max: 1, desc: 'Bei 4 Arkanen Aufladungen verursachen alle Eure Fähigkeiten 20% mehr Schaden.' },
  h_evocation:  { hero: 20, cls: 'mage', spec: 'arcane', ab: 'blink', name: 'Hervorrufung', max: 1, desc: 'Blinzeln stellt 30% Eures max. Manas wieder her.' },
  // ---------- Schurke ----------
  h_deadlypoison: { hero: 20, cls: 'rogue', spec: 'assassin', ab: 'mutilate', name: 'Tödliches Gift', max: 1, desc: 'Verstümmeln vergiftet das Ziel 5 Runden lang: 3 (+Stufe/3) Schaden pro Runde.' },
  h_coldblood:  { hero: 20, cls: 'rogue', spec: 'assassin', ab: 'evis', name: 'Kaltblütigkeit', max: 1, desc: 'Ausweiden mit 5 Combopunkten trifft immer kritisch.' },
  h_fanblades:  { hero: 20, cls: 'rogue', spec: 'combat', ab: 'evis', name: 'Dolchfächer', max: 1, desc: 'Ausweiden trifft auch alle angrenzenden Gegner mit 50% Schaden.' },
  h_adrenaline: { hero: 20, cls: 'rogue', spec: 'combat', ab: 'flurry', name: 'Adrenalinrausch', max: 1, desc: 'Klingenwirbel gibt je getroffenem Gegner 1 Combopunkt und 10 Energie.' },
  h_deathsymbols: { hero: 20, cls: 'rogue', spec: 'subtlety', ab: 'shadowstrike', name: 'Todessymbole', max: 1, desc: 'Schattenstoß erzeugt 3 statt 2 Combopunkte und verkürzt die Abklingzeit von Verschwinden um 2 Runden.' },
  h_premed:     { hero: 20, cls: 'rogue', spec: 'subtlety', ab: 'vanish', name: 'Vorbedacht', max: 1, desc: 'Verschwinden gibt Euch sofort 5 Combopunkte.' },
  // ---------- Jäger ----------
  h_soulbond:   { hero: 20, cls: 'hunter', spec: 'beast', name: 'Seelenband', max: 1, desc: '10% des Schadens, den Ihr erleidet, nimmt stattdessen Euer Begleittier.' },
  h_primal:     { hero: 20, cls: 'hunter', spec: 'beast', ab: 'wrath', name: 'Urinstinkt', max: 1, desc: 'Zorn des Wildtiers hält 12 statt 6 Runden und heilt auch Euch um 20% Eurer max. Gesundheit.' },
  h_sniper:     { hero: 20, cls: 'hunter', spec: 'marks', name: 'Meisterschütze', max: 1, desc: 'Angriffe auf Gegner, die Euch noch nicht bemerkt haben, treffen immer kritisch.' },
  h_rapidfire:  { hero: 20, cls: 'hunter', spec: 'marks', name: 'Schnellfeuer', max: 1, desc: 'Gezielter Schuss: Abklingzeit −4 Runden.', mods: { ability: 'aimed', cd: -4 } },
  h_bombardier: { hero: 20, cls: 'hunter', spec: 'survival', name: 'Bombardier', max: 1, desc: 'Wildfeuerbombe: Abklingzeit −2 Runden.', mods: { ability: 'wildfire', cd: -2 } },
  h_mongoose:   { hero: 20, cls: 'hunter', spec: 'survival', ab: 'concussive', name: 'Mungobiss', max: 1, desc: 'Erschütternder Schuss setzt mit 25% Chance die Abklingzeit der Wildfeuerbombe zurück.' },
  // ---------- Priester ----------
  h_guardspirit:{ hero: 20, cls: 'priest', spec: 'holy', name: 'Schutzgeist', max: 1, desc: 'Einmal pro Ebene: überlebt tödlichen Schaden mit 30% Gesundheit.' },
  h_prayer:     { hero: 20, cls: 'priest', spec: 'holy', ab: 'flash', name: 'Gebet der Heilung', max: 1, desc: 'Blitzheilung legt zusätzlich Erneuerung auf Euch.' },
  h_shadowform: { hero: 20, cls: 'priest', spec: 'shadow', ab: 'mindblast', name: 'Schattengestalt', max: 1, desc: 'Schattenwort: Schmerz und Gedankenschlag verursachen 20% mehr Schaden.' },
  h_vamptouch:  { hero: 20, cls: 'priest', spec: 'shadow', ab: 'mindblast', name: 'Vampirberührung', max: 1, desc: 'Gedankenschlag heilt Euch um 40% des verursachten Schadens.' },
  h_barrier:    { hero: 20, cls: 'priest', spec: 'disc', name: 'Machtwort: Barriere', max: 1, desc: 'Abklingzeit von Machtwort: Schild −3 Runden.', mods: { ability: 'pws', cd: -3 } },
  h_borrowed:   { hero: 20, cls: 'priest', spec: 'disc', ab: 'pws', name: 'Geliehene Zeit', max: 1, desc: 'Nach Machtwort: Schild ist Euer nächster Zauber kostenlos (Freizaubern).' },
  // ---------- Paladin ----------
  h_artofwar:   { hero: 20, cls: 'paladin', spec: 'retri', ab: 'crusader', name: 'Kunst des Krieges', max: 1, desc: 'Kreuzfahrerstoß setzt mit 25% Chance die Abklingzeit von Urteil des Templers zurück.' },
  h_vengeance:  { hero: 20, cls: 'paladin', spec: 'retri', name: 'Zornige Vergeltung', max: 1, desc: 'Unter 30% Gesundheit verursacht Ihr 30% mehr Schaden.' },
  h_divineguard:{ hero: 20, cls: 'paladin', spec: 'protpal', name: 'Göttliche Wacht', max: 1, desc: 'Gottesschild: Abklingzeit −8 Runden.', mods: { ability: 'divineshield', cd: -8 } },
  h_ardent:     { hero: 20, cls: 'paladin', spec: 'protpal', name: 'Unermüdlicher Verteidiger', max: 1, desc: 'Unter 35% Gesundheit: −20% erlittener Schaden.' },
  h_beacon:     { hero: 20, cls: 'paladin', spec: 'holypal', name: 'Flamme des Lichts', max: 1, desc: 'Heilungen auf Euch heilen zusätzlich Eure Begleiter um 50% der Menge.' },
  h_daybreak:   { hero: 20, cls: 'paladin', spec: 'holypal', ab: 'holyshock', name: 'Tagesanbruch', max: 1, desc: 'Heiliger Schock trifft auch alle Gegner neben dem Ziel mit 50% Schaden.' },
  // ---------- Hexenmeister ----------
  h_plague:     { hero: 20, cls: 'warlock', spec: 'affli', ab: 'corruption', name: 'Seuche', max: 1, desc: 'Stirbt ein Gegner mit Verderbnis, springt sie auf den nächsten Gegner in der Nähe über.' },
  h_soulharvest:{ hero: 20, cls: 'warlock', spec: 'affli', name: 'Seelenernte', max: 1, desc: 'Blutsauger: Abklingzeit −2 Runden, heilt 150% des verursachten Schadens.', mods: { ability: 'drain', cd: -2 } },
  h_conflag:    { hero: 20, cls: 'warlock', spec: 'destro', ab: 'chaosbolt', name: 'Feuersbrand', max: 1, desc: 'Chaosblitz trifft auch alle Gegner neben dem Ziel mit 50% Schaden.' },
  h_backlash:   { hero: 20, cls: 'warlock', spec: 'destro', ab: 'shadowbolt', name: 'Rückkopplung', max: 1, desc: 'Schattenblitz setzt mit 25% Chance die Abklingzeit von Chaosblitz zurück.' },
  h_felguard:   { hero: 20, cls: 'warlock', spec: 'demo', name: 'Teufelswache', max: 1, desc: 'Die Angriffe Eures Leerwandlers treffen auch alle Gegner neben dem Ziel mit 50% Schaden.' },
  h_implosion:  { hero: 20, cls: 'warlock', spec: 'demo', name: 'Implosion', max: 1, desc: "Hand von Gul’dan: Abklingzeit −2 Runden.", mods: { ability: 'handofguldan', cd: -2 } },
  // ---------- Druide ----------
  h_bloodlust:  { hero: 20, cls: 'druid', spec: 'feral', ab: 'maul', name: 'Blutgier', max: 1, desc: 'Stirbt ein blutender Gegner, heilt Ihr Euch um 10% Eurer max. Gesundheit.' },
  h_frenzy:     { hero: 20, cls: 'druid', spec: 'feral', name: 'Reißwut', max: 1, desc: 'Krallenhieb: Abklingzeit −2 Runden, trifft auch alle angrenzenden Gegner mit 50% Schaden.', mods: { ability: 'maul', cd: -2 } },
  h_treeoflife: { hero: 20, cls: 'druid', spec: 'resto', name: 'Baum des Lebens', max: 1, desc: '+30% erhaltene Heilung.' },
  h_barkskin:   { hero: 20, cls: 'druid', spec: 'resto', ab: 'rejuv', name: 'Rindenhaut', max: 1, desc: 'Verjüngung gibt Euch zusätzlich 6 Runden lang einen Schild über 15% Eurer max. Gesundheit.' },
  h_starshower: { hero: 20, cls: 'druid', spec: 'balance', ab: 'starfire', name: 'Sternenschauer', max: 1, desc: 'Sternenfeuer trifft auch alle Gegner neben dem Ziel mit 50% Schaden.' },
  h_moonkinform:{ hero: 20, cls: 'druid', spec: 'balance', name: 'Mondkingestalt', max: 1, desc: '+10% Schaden, −10% erlittener Schaden.' },
  h_ursoc:      { hero: 20, cls: 'druid', spec: 'guardian', ab: 'swipe', name: 'Ursocs Zorn', max: 1, desc: 'Prankenhieb gibt 5 Wut je getroffenem Gegner.' },
  h_thickhide:  { hero: 20, cls: 'druid', spec: 'guardian', ab: 'bearform', name: 'Dickes Fell', max: 1, desc: 'In Bärengestalt: −10% erlittener Schaden.' },
  // ---------- Schamane ----------
  h_elemfocus:  { hero: 20, cls: 'shaman', spec: 'elemental', ab: 'chainlightning', name: 'Elementarfokus', max: 1, desc: 'Kettenblitz springt auf bis zu 4 weitere Gegner, je 90% des vorigen Schadens.' },
  h_stormcall:  { hero: 20, cls: 'shaman', spec: 'elemental', ab: 'lightning', name: 'Sturmruf', max: 1, desc: 'Blitzschlag setzt mit 25% Chance die Abklingzeit von Kettenblitz zurück.' },
  h_maelstrom:  { hero: 20, cls: 'shaman', spec: 'enhance', name: 'Mahlstrom', max: 1, desc: 'Nahkampftreffer lösen mit 20% Chance einen Blitzschlag mit halbem Schaden aus.' },
  h_embers:     { hero: 20, cls: 'shaman', spec: 'enhance', ab: 'searing', name: 'Glutgeister', max: 1, desc: 'Das Totem der Verbrennung feuert pro Runde zweimal.' },
  h_earthliving:{ hero: 20, cls: 'shaman', spec: 'restosham', ab: 'riptide', name: 'Erdlebenwaffe', max: 1, desc: 'Springflut heilt sofort 50% mehr.' },
  h_cloudburst: { hero: 20, cls: 'shaman', spec: 'restosham', ab: 'healingstream', name: 'Wolkenbruch', max: 1, desc: 'Das Totem des heilenden Flusses hält doppelt so lange.' },
  // ---------- Heldenwege (Stufe 25, alle Klassen) ----------
  p_glass:   { hero: 25, name: 'Glaskanone', max: 1, desc: '+35% Schaden, aber +20% erlittener Schaden.' },
  p_bulwark: { hero: 25, name: 'Festung', max: 1, desc: '−20% erlittener Schaden, aber −15% Schaden.' },
  p_thirst:  { hero: 25, name: 'Lebensdurst', max: 1, desc: '6% Eures direkten Schadens heilen Euch, aber Heiltränke wirken nur halb so stark.' },
  p_time:    { hero: 25, name: 'Zeitraffer', max: 1, desc: 'Alle Abklingzeiten −30%, aber Fähigkeiten kosten 30% mehr.' },
  p_titan:   { hero: 25, name: 'Titanenblut', max: 1, desc: '+25% max. Gesundheit, aber −20% erhaltene Heilung.',
    apply(p, rank) { p.hpPct = (p.hpPct || 0) + (rank >= 2 ? 0.12 : 0.25); refreshAttrs(p); } },   // wächst mit (refreshAttrs)
  p_fury:    { hero: 25, name: 'Schlachtenrausch', max: 1, desc: '+12% kritische Trefferchance, aber −15% Rüstung.' },
  p_arcane:  { hero: 25, name: 'Arkaner Fluss', max: 1, desc: 'Fähigkeiten kosten 30% weniger, aber alle Abklingzeiten +1 Runde.' },
  p_execute: { hero: 25, name: 'Vollstrecker', max: 1, desc: '+40% Schaden gegen Bosse, Mini-Bosse, rare und Elite-Gegner, aber −10% gegen alle anderen.' },
});

// Rang II: stärkere Fassung derselben Karte (Texte beschreiben die ganze Wirkung)
const HERO_DESC2 = {
  h_bloodbath: 'Jeder besiegte Gegner gibt 40 Wut, heilt Euch um 5% Eurer max. Gesundheit und setzt Sturmangriff zurück.',
  h_headsman: 'Tödlicher Stoß verursacht gegen Ziele unter 50% Gesundheit doppelten Schaden.',
  h_thornwall: 'Während Schildwall erleiden Nahkampf-Angreifer den doppelten Schaden, den der Wall verhindert.',
  h_laststand: 'Fällt Eure Gesundheit unter 25%, hebt Ihr einmal pro Ebene sofort Schildwall – ohne Kosten und Abklingzeit – und heilt um 25% Eurer max. Gesundheit.',
  h_wildfire: 'Stirbt ein brennender Gegner, geraten alle Gegner im Umkreis von 2 Feldern in Brand.',
  h_heatwave: 'Pyroschlag: Abklingzeit −3 Runden, 30% mehr Sofortschaden.',
  h_icecold: 'Eislanze hat keine Abklingzeit mehr und verursacht 30% mehr Schaden.',
  h_icebarrier: 'Frostnova umgibt Euch zusätzlich 6 Runden lang mit einem Schild über 35% Eurer max. Gesundheit.',
  h_deadlypoison: 'Verstümmeln vergiftet das Ziel 5 Runden lang: 2 × (3 + Stufe/3) Schaden pro Runde.',
  h_coldblood: 'Ausweiden mit 4 oder mehr Combopunkten trifft immer kritisch.',
  h_fanblades: 'Ausweiden trifft auch alle angrenzenden Gegner mit vollem Schaden.',
  h_adrenaline: 'Klingenwirbel gibt je getroffenem Gegner 2 Combopunkte und 20 Energie.',
  h_soulbond: '20% des Schadens, den Ihr erleidet, nimmt stattdessen Euer Begleittier.',
  h_primal: 'Zorn des Wildtiers hält 12 statt 6 Runden und heilt auch Euch um 35% Eurer max. Gesundheit.',
  h_sniper: 'Angriffe auf Gegner, die Euch noch nicht bemerkt haben oder über 90% Gesundheit haben, treffen immer kritisch.',
  h_rapidfire: 'Gezielter Schuss: Abklingzeit −4 Runden, 25% mehr Schaden.',
  h_guardspirit: 'Einmal pro Ebene: überlebt tödlichen Schaden mit 60% Gesundheit.',
  h_prayer: 'Blitzheilung heilt 25% mehr und legt zusätzlich Erneuerung auf Euch.',
  h_shadowform: 'Schattenwort: Schmerz und Gedankenschlag verursachen 40% mehr Schaden.',
  h_vamptouch: 'Gedankenschlag heilt Euch um 70% des verursachten Schadens.',
  h_artofwar: 'Kreuzfahrerstoß setzt mit 50% Chance die Abklingzeit von Urteil des Templers zurück.',
  h_vengeance: 'Unter 50% Gesundheit verursacht Ihr 30% mehr Schaden.',
  h_divineguard: 'Gottesschild: Abklingzeit −8 Runden, hält 5 statt 3 Runden.',
  h_ardent: 'Unter 50% Gesundheit: −30% erlittener Schaden.',
  h_plague: 'Stirbt ein Gegner mit Verderbnis, springt sie auf die zwei nächsten Gegner in der Nähe über.',
  h_soulharvest: 'Blutsauger: Abklingzeit −2 Runden, 30% mehr Schaden, heilt 150% des verursachten Schadens.',
  h_conflag: 'Chaosblitz trifft auch alle Gegner neben dem Ziel mit vollem Schaden.',
  h_backlash: 'Schattenblitz setzt mit 50% Chance die Abklingzeit von Chaosblitz zurück.',
  h_bloodlust: 'Stirbt ein blutender Gegner, heilt Ihr Euch um 20% Eurer max. Gesundheit.',
  h_frenzy: 'Krallenhieb: Abklingzeit −2 Runden, trifft auch alle angrenzenden Gegner mit vollem Schaden.',
  h_treeoflife: '+50% erhaltene Heilung.',
  h_barkskin: 'Verjüngung gibt Euch zusätzlich 6 Runden lang einen Schild über 25% Eurer max. Gesundheit.',
  h_elemfocus: 'Kettenblitz springt auf bis zu 6 weitere Gegner, ohne schwächer zu werden.',
  h_stormcall: 'Blitzschlag setzt mit 50% Chance die Abklingzeit von Kettenblitz zurück.',
  h_maelstrom: 'Nahkampftreffer lösen mit 35% Chance einen Blitzschlag mit halbem Schaden aus.',
  h_embers: 'Das Totem der Verbrennung feuert pro Runde dreimal.',
  h_rampage: 'Blutdurst trifft auch alle angrenzenden Gegner mit vollem Schaden.',
  h_ragingfury: 'Während Kampfeswut heilt Euch jeder Nahkampftreffer um 2% Eurer max. Gesundheit.',
  h_arcsurge: 'Bei 4 Arkanen Aufladungen verursachen alle Eure Fähigkeiten 35% mehr Schaden.',
  h_evocation: 'Blinzeln stellt 50% Eures max. Manas wieder her.',
  h_deathsymbols: 'Schattenstoß erzeugt 3 statt 2 Combopunkte und verkürzt die Abklingzeit von Verschwinden um 4 Runden.',
  h_premed: 'Verschwinden gibt Euch sofort 5 Combopunkte, und Euer nächster Angriff trifft kritisch.',
  h_bombardier: 'Wildfeuerbombe: Abklingzeit −2 Runden, Explosion im Umkreis von 2 Feldern.',
  h_mongoose: 'Erschütternder Schuss setzt mit 50% Chance die Abklingzeit der Wildfeuerbombe zurück.',
  h_barrier: 'Abklingzeit von Machtwort: Schild −3 Runden, der Schild absorbiert 25% mehr.',
  h_borrowed: 'Nach Machtwort: Schild ist Euer nächster Zauber kostenlos (Freizaubern), alle übrigen Abklingzeiten −1 Runde.',
  h_beacon: 'Heilungen auf Euch heilen zusätzlich Eure Begleiter um die volle Menge.',
  h_daybreak: 'Heiliger Schock trifft auch alle Gegner neben dem Ziel mit vollem Schaden.',
  h_felguard: 'Die Angriffe Eures Leerwandlers treffen auch alle Gegner neben dem Ziel mit vollem Schaden.',
  h_implosion: "Hand von Gul’dan: Abklingzeit −2 Runden, 30% mehr Schaden.",
  h_starshower: 'Sternenfeuer trifft auch alle Gegner neben dem Ziel mit vollem Schaden.',
  h_moonkinform: '+20% Schaden, −20% erlittener Schaden.',
  h_ursoc: 'Prankenhieb gibt 10 Wut je getroffenem Gegner.',
  h_thickhide: 'In Bärengestalt: −20% erlittener Schaden.',
  h_earthliving: 'Springflut heilt sofort doppelt so viel.',
  h_cloudburst: 'Das Totem des heilenden Flusses hält doppelt so lange und heilt 50% mehr.',
  p_glass: '+55% Schaden, aber +20% erlittener Schaden.',
  p_bulwark: '−35% erlittener Schaden, aber −15% Schaden.',
  p_thirst: '10% Eures direkten Schadens heilen Euch, aber Heiltränke wirken nur halb so stark.',
  p_time: 'Alle Abklingzeiten −45%, aber Fähigkeiten kosten 30% mehr.',
  p_titan: '+40% max. Gesundheit, aber −20% erhaltene Heilung.',
  p_fury: '+20% kritische Trefferchance, aber −15% Rüstung.',
  p_arcane: 'Fähigkeiten kosten 50% weniger, aber alle Abklingzeiten +1 Runde.',
  p_execute: '+60% Schaden gegen Bosse, Mini-Bosse, rare und Elite-Gegner, aber −10% gegen alle anderen.',
};
for (const [id, d2] of Object.entries(HERO_DESC2)) Object.assign(TALENTS[id], { max: 2, desc2: d2 });

const heroTalentsOf = p => Object.keys(p.talents).filter(id => TALENTS[id] && TALENTS[id].hero);
// Offene Heldenstufen: erreicht, aber noch ohne Wahl – die kleinste zuerst
const heroOpen = p => heroLevelsUpTo(p.level).filter(l => !(p.heroPicks || {})[l]);
const heroTier = p => heroOpen(p)[0] || 0;
// Karten der eigenen Spezialisierung, die noch nicht auf Rang II sind
const heroSpecIds = p => Object.keys(TALENTS).filter(id => TALENTS[id].hero === 20 && TALENTS[id].spec === p.spec && (p.talents[id] || 0) < 2);
const heroPathIds = p => Object.keys(TALENTS).filter(id => TALENTS[id].hero === 25 && (p.talents[id] || 0) < 2);
// Art der offenen Stufe – sind alle Karten der Spezialisierung ausgeschöpft, gibt es stattdessen einen Heldenweg
const heroTierKind = p => { const t = heroTier(p); return !t ? 0 : heroKind(t) === 20 && (!p.spec || heroSpecIds(p).length) ? 20 : 25; };
// Offene Heldenwahl – Heldentalente erst mit Spezialisierung (die Spezialisierung kommt im Talentfenster zuerst)
const canChooseHero = p => { const k = heroTierKind(p); return k === 20 ? !!p.spec : k === 25 && heroPathIds(p).length > 0; };

// Angebot der aktuellen Stufe: Heldentalent alle offenen Karten der Spezialisierung, Heldenweg zwei zufällige (bleibt bis zur Wahl gleich)
function heroChoices(p) {
  if (!canChooseHero(p)) return [];
  if (heroTierKind(p) === 20) {
    const ids = heroSpecIds(p);
    ids.forEach(id => Codex.seeTalent(id));
    return ids;
  }
  if (!p.heroOffer || !p.heroOffer.length || p.heroOffer.some(id => (p.talents[id] || 0) >= 2 || TALENTS[id].hero !== 25)) {
    const pool = heroPathIds(p), a = RUN.rng.pick(pool), rest = pool.filter(id => id !== a);
    p.heroOffer = rest.length ? [a, RUN.rng.pick(rest)] : [a];
    p.heroOffer.forEach(id => Codex.seeTalent(id));
  }
  return p.heroOffer;
}

function learnHeroTalent(id) {
  const p = RUN.player, t = TALENTS[id], tier = heroTier(p);
  if (!t || !t.hero || !heroChoices(p).includes(id)) return;
  const rank = (p.talents[id] || 0) + 1, name = heroName(id, rank);
  p.talents[id] = rank;
  (p.heroPicks ||= {})[tier] = id;
  p.heroOffer = null;
  Codex.learnTalent(id);
  RUN.stats.heroTalents = [...(RUN.stats.heroTalents || []), id];
  if (t.apply) { t.apply(p, rank); refreshAttrs(p); }
  log(T`Heldentalent erlernt: ${name}!`, 'epic');
  chronicle(T`Heldentalent: ${name}`, HERO_COLOR, 'spec');
  floater(p, name, HERO_COLOR, true);
  Sound.play('level');
  RUN.dirty = true;
  Meta.check();
  UI.refresh();
}

// Stufenaufstieg auf eine Heldenstufe: Heldenwahl statt Talentpunkt, dazu Heldenkraft (Gesundheit hier, Schaden in heroDealtMult)
function heroLevelUp(p) {
  if (!isHeroLevel(p.level)) return false;
  p.heroPicks ||= {};
  p.hpPct = (p.hpPct || 0) + HERO_POWER; refreshAttrs(p);   // wächst mit Stufe und Ausrüstung (wie der Pakt Eisenhaut)
  return true;
}

// Ältere Spielstände: Wahlen aus den vorhandenen Heldentalenten ableiten (Heldentalent → Stufe 20, Heldenweg → 25)
function heroMigrate(p) {
  if (p.heroPicks) return;
  p.heroPicks = {};
  for (const id of heroTalentsOf(p)) p.heroPicks[TALENTS[id].hero] = id;
  delete p.heroPending;
}

// ---------------------------------------------------------------- Schlüsselstufen
// Auf Stufe 4, 9 und 14 statt des Talentpunkts eine Schlüsselwahl: zwei der sechs Schlüsseltalente der Klasse,
// eines wird gelernt, das andere ist für das Abenteuer verloren (keyLost) – am Ende 3 von 6, jeder Lauf anders.
const KEY_LEVELS = [4, 9, 14], KEY_COLOR = '#c77dff';
const isKeyLevel = l => KEY_LEVELS.includes(l);
const keyOpen = p => KEY_LEVELS.filter(l => l <= p.level && !(p.keyPicks || {})[l]);
// Talente, die eine Fähigkeit verbessern (ab, boost, mods), erst anbieten, wenn der Held sie hat:
// Fähigkeiten ab Stufe X erst ab dieser Stufe, Spezialisierungsfähigkeiten erst mit der Spezialisierung, Katzengestalt nur bei Wildheit
const talentAbilityIds = t => [t.ab, t.boost && t.boost.ability, t.mods && t.mods.ability].filter(Boolean);
function hasAbilityFor(p, a) {
  if (a === 'catform' || CAT_ABILITIES.includes(a)) return p.spec === 'feral';
  if (a === 'bearform' || BEAR_ABILITIES.includes(a)) return p.spec === 'guardian';
  if (p.cls.abilities.includes(a)) return p.level >= ((ABILITIES[a] && ABILITIES[a].level) || 1);
  return !!(p.spec && SPECS[p.spec] && SPECS[p.spec].ability === a);
}
const talentUsable = (p, t) => talentAbilityIds(t).every(a => hasAbilityFor(p, a));
const keyPool = p => Object.keys(TALENTS).filter(id => TALENTS[id].key && TALENTS[id].cls === p.cls.id && !p.talents[id] && !(p.keyLost || []).includes(id) && talentUsable(p, TALENTS[id]));
const canChooseKey = p => keyOpen(p).length > 0 && keyPool(p).length > 0;

function keyChoices(p) {
  if (!canChooseKey(p)) return [];
  const pool = keyPool(p);
  if (!p.keyOffer || !p.keyOffer.length || p.keyOffer.some(id => !pool.includes(id))) {
    // Zwei Karten aus verschiedenen Schulen (Weichen des Builds) – sonst irgendeine zweite
    const a = RUN.rng.pick(pool), rest = pool.filter(id => id !== a), apart = rest.filter(id => !shareSchool(a, id));
    p.keyOffer = rest.length ? [a, RUN.rng.pick(apart.length ? apart : rest)] : [a];
    p.keyOffer.forEach(id => Codex.seeTalent(id));
  }
  return p.keyOffer;
}

function learnKeyTalent(id) {
  const p = RUN.player, t = TALENTS[id], offer = keyChoices(p);
  if (!t || !offer.includes(id)) return;
  p.talents[id] = 1;
  (p.keyPicks ||= {})[keyOpen(p)[0]] = id;
  p.keyLost = [...(p.keyLost || []), ...offer.filter(x => x !== id)];
  p.keyOffer = null;
  Codex.learnTalent(id);
  RUN.stats.keyTalents++;
  if (t.apply) { t.apply(p); refreshAttrs(p); }
  if (t.pet) refreshPet();
  log(T`Schlüsseltalent erlernt: ${t.name}!`, 'epic');
  chronicle(T`Schlüsseltalent: ${t.name}`, KEY_COLOR, 'spec');
  Sound.play('level');
  RUN.dirty = true;
  Meta.check();
  UI.refresh();
}

// Ältere Spielstände: schon erlernte Schlüsseltalente belegen die Schlüsselstufen der Reihe nach
function keyMigrate(p) {
  if (p.keyPicks) return;
  p.keyPicks = {}; p.keyLost = [];
  const learned = Object.keys(p.talents).filter(id => TALENTS[id] && TALENTS[id].key);
  KEY_LEVELS.forEach((l, i) => { if (learned[i]) p.keyPicks[l] = learned[i]; });
}

// ---------------------------------------------------------------- Talent-Faktoren (normale und Schlüsseltalente)
// Fähigkeit zu einem angezeigten Namen (Schadens- und Heil-Quellen tragen den Namen) – bei Sprachwechsel neu aufgebaut
let abByName = null, abByNameLang = null;
function abilityIdByName(name) {
  if (!name) return null;
  if (!abByName || abByNameLang !== Settings.lang) { abByName = {}; abByNameLang = Settings.lang; for (const [id, a] of Object.entries(ABILITIES)) abByName[a.name] = id; }
  return abByName[name] || null;
}
// boost-Talente: Schaden (dmg) bzw. Heilung (heal) einer Fähigkeit je Rang
function talentBoost(name, kind) {
  const id = abilityIdByName(name);
  if (!id || !RUN || !RUN.player) return 1;
  let m = 1;
  for (const [tid, rank] of Object.entries(RUN.player.talents)) {
    const b = TALENTS[tid] && TALENTS[tid].boost;
    if (b && b.ability === id && b[kind]) m += b[kind] * rank;
  }
  return m;
}
// Verursachter Schaden des Helden: Jagdfieber, Erster Schlag, Opportunist, Arkane Macht, Einklang, Inneres Feuer, boost
function talentDealtMult(p, tgt, o) {
  let m = talentBoost(o.ability, 'dmg');
  if (tgt.faction === 'enemy') {
    if (tgt.hp < tgt.maxHp * execHp()) m *= 1 + 0.06 * tal('g_bloodscent');
    if (tgt.hp >= tgt.maxHp) m *= 1 + 0.2 * tal('g_opener');
    if (tal('r_opport') && hasEffect(tgt, 'stun')) m *= 1.3;
    if (isControlled(tgt)) m *= 1 + 0.08 * tal('g_tactician');   // Taktiker
    if (!tgt.aware) m *= 1 + 0.15 * tal('g_lurker');   // Lauerer
  }
  if (aoeHit(p, o)) m *= 1 + 0.08 * tal('g_sweep');   // Weite Hiebe
  if (tgt.faction === 'enemy') {
    const low = tgt.hp < tgt.maxHp * execHp(), ab = o.ability && !o.dot && !o.proc;
    if (ab && tgt.effects.some(f => f.type === 'dot')) m *= 1 + 0.05 * tal('g_wither');   // Zermürbung
    if (ab && low) m *= 1 + 0.1 * tal('w_brutal');   // Brutaler Hieb (Krieger)
    if (low) m *= 1 + 0.1 * tal('pa_vengeance');   // Gerechte Vergeltung (Paladin)
    if (low && o.ability === ABILITIES.crusader.name) m *= (1 + 0.15 * tal('zeal')) * (tal('pa_wrath') ? 1.6 : 1);   // Eifer, Hammer des Zorns
    if (tgt.hp >= tgt.maxHp && (o.ability === ABILITIES.arcane.name || (ABILITIES.aimed && o.ability === ABILITIES.aimed.name))) m *= 1 + 0.2 * tal('hu_aim');   // Zielen (Jäger)
    if (hasEffect(tgt, 'slow')) m *= 1 + 0.06 * tal('hu_trapper');   // Fallensteller (Jäger)
    if (p.instinctNext && !o.dot && !o.proc) m *= 1 + 0.15 * tal('g_instinct');   // Jagdinstinkt
  }
  if (tal('m_arcpower') && o.ability && !o.proc && !o.dot) m *= 1.2;   // nur Fähigkeiten selbst
  if (tal('hu_bond') && RUN.pet && RUN.pet.hp > 0) m *= 1.12;
  if (tal('pr_innerfire') && p.res >= p.resMax * 0.7) m *= 1.15;
  if (o.ability && !o.dot && !o.proc) m *= 1 + 0.09 * tal('pr_focus');   // Innerer Fokus (Priester)
  return m * schoolDealtMult(p, tgt, o);   // Talent-Schulen und Kombi-Talente
}
// Erlittener Schaden des Helden: Zähes Ringen, Unnachgiebigkeit, Aura der Hingabe, Schmerzunterdrückung
function talentTakenMult(p) {
  let m = 1;
  if (p.hp < p.maxHp * EXECUTE_HP) m *= 1 - 0.08 * tal('g_grit');
  if (tal('w_unyield')) m *= 1 - 0.05 * Math.min(4, enemiesNear(p, 1).length);
  if (tal('pa_aura')) m *= 0.9;
  m *= 1 - 0.02 * tal('sh_ancestors');   // Schutz der Ahnen (Schamane)
  if (tal('dr_survival') && inBearForm(p)) m *= 1 - 0.05 * tal('dr_survival');   // Überlebensinstinkte (Druide)
  if (hasEffect(p, 'painsup')) m *= 0.6;
  return m * schoolTakenMult(p);
}
// Kritischer Treffer: Faktor (Klingenmeister, Tödliche Schüsse, Zerstörung, Fäuste des Sturmzorns) und Folgen beim Helden
// je Quelle +0,5 (sie addieren sich): Fäuste des Sturmzorns, Zerstörung, Tödliche Schüsse · Klingenmeister +0,1 je Rang
const critFactor = (src, o, tgt) => 2 + 0.5 * ((legendOn(src, 'stormfists') ? 1 : 0) + (src.kind === 'player' ? (src.spec === 'destro' ? 1 : 0) + (tal('hu_lethal') ? 1 : 0) : 0))
  + (src.kind === 'player' ? 0.1 * tal('g_finesse') + 0.08 * (tal('sharpblades') + tal('wl_ruin')) + 0.2 * tal('dr_nature') + (src.legacyCritDmg || 0) + (enchantItem('keen') ? 0.1 : 0) + dishVal(src, 'critDmg') + critBoostOf(src, o)
    + (tal('c_shatter') && tgt && tgt.faction === 'enemy' && isControlled(tgt) ? 0.3 : 0) : 0);   // Verheerung (Vermächtnis) · Scharfe Klingen, Ruin, Naturgewalt · Zersplittern (Kombi)
// Krit-Schaden einzelner Fähigkeiten aus Talenten (critBoost: { abilities, dmg } je Rang) – z. B. Unheil, Eisige Splitter
function critBoostOf(p, o) {
  const id = o && o.ability && !o.dot && abilityIdByName(o.ability);
  if (!id || !p.talents) return 0;
  let b = 0;
  for (const [tid, rank] of Object.entries(p.talents)) { const c = TALENTS[tid] && TALENTS[tid].critBoost; if (c && c.abilities.includes(id)) b += c.dmg * rank; }
  return b;
}
function talentOnCrit(p, o) {
  if (tal('w_enrage') && p.spec !== 'fury') addEffect(p, { id: 'enrage', type: 'buff', name: 'Wutanfall', turns: 3 });   // Furor: verlängert stattdessen die Kampfeswut (specOnHit)
  // Abklingzeit und Ressource: höchstens einmal je Zug – eine Fähigkeit mit mehreren Treffern (Kettenblitz, Arkane Geschosse)
  // brächte sonst mehr zurück, als sie kostet
  const first = p.critProcTurn !== RUN.turn;
  p.critProcTurn = RUN.turn;
  if (!first) return;
  schoolOnCrit(p, o);   // Talent-Schulen (Kritische Treffer 6) und Kombi-Talente
  if (tal('m_combust')) for (const k in p.cds) if (k !== 'potion' && --p.cds[k] <= 0) delete p.cds[k];
  if (tal('sh_elemaster') && o.ability) {
    const id = abilityIdByName(o.ability), A = id && ABILITIES[id];
    if (A && A.cost && !A.res) gainRes(p, abilityBaseCost(p, A) * 0.5);
  }
}
// Freizaubern (wie Omen der Klarheit) – z. B. Blinzelschlag, Lichtflut, Schattentrance
function grantClearcast(p) {
  if (hasEffect(p, 'clearcast')) return;
  addEffect(p, fx('clearcast', { turns: 10 }));
  floater(p, T('Freizaubern'), '#80ff80');
}

// Rüstung des Helden mit Kampfrausch (Heldenweg)
const heroArmor = e => (e.armor || 0) * (e.kind === 'player' && tal('p_fury') ? 0.85 : 1);
const heroCrit = () => [0, 0.12, 0.2][tal('p_fury')] || 0;

// Schadens-Faktoren der Heldentalente (verursacht bzw. erlitten) – für dealDamage
function heroDealtMult(p, tgt) {
  let m = 1 + HERO_POWER * heroPowerCount(p);   // Heldenkraft
  if (tal('p_glass')) m *= tal('p_glass') >= 2 ? 1.55 : 1.35;   // Balance: war der schwächste Heldenweg
  if (tal('p_bulwark')) m *= 0.85;
  if (tal('h_vengeance') && p.hp < p.maxHp * (tal('h_vengeance') >= 2 ? 0.5 : 0.3)) m *= 1.3;
  if (tal('p_execute') && tgt && tgt.faction === 'enemy') m *= isBossLike(tgt) || tgt.elite ? (tal('p_execute') >= 2 ? 1.6 : 1.4) : 0.9;
  if (tal('h_moonkinform')) m *= 1 + 0.1 * tal('h_moonkinform');   // Mondkingestalt
  return m;
}
function heroTakenMult(p) {
  let m = 1;
  if (tal('p_glass')) m *= 1.2;
  if (tal('p_bulwark')) m *= tal('p_bulwark') >= 2 ? 0.65 : 0.8;   // Balance: war der klar stärkste Heldenweg (+10–20 Punkte)
  if (tal('h_ardent') && p.hp < p.maxHp * (tal('h_ardent') >= 2 ? 0.5 : EXECUTE_HP)) m *= tal('h_ardent') >= 2 ? 0.7 : 0.8;
  if (tal('h_moonkinform')) m *= 1 - 0.1 * tal('h_moonkinform');   // Mondkingestalt
  if (tal('h_thickhide') && inBearForm(p)) m *= 1 - 0.1 * tal('h_thickhide');   // Dickes Fell
  return m;
}

// Treffer des Spielers auf weitere Gegner neben dem Ziel (Dolchfächer, Feuersbrand, Raserei)
function heroSplash(p, t, amount, name, color) {
  for (const e of enemies().filter(e => e !== t && cheb(e, t) <= 1))
    dealDamage(p, e, amount, { ability: name, color, proc: true, noCrit: true });
}

// Besiegte Gegner: Blutbad, Flächenbrand, Seuche, Blutgier
function heroOnKill(e) {
  const p = RUN.player;
  if (tal('h_bloodbath')) { gainRes(p, 20 * tal('h_bloodbath')); delete p.cds.charge; if (tal('h_bloodbath') >= 2) heal(p, p.maxHp * 0.05, TALENTS.h_bloodbath.name, true); }
  if (tal('h_wildfire')) {
    const burn = getEffect(e, 'burn');
    if (burn) for (const n of enemies().filter(n => cheb(n, e) <= tal('h_wildfire'))) {
      addEffect(n, fx('burn', { dmg: burn.dmg, turns: 4 }));
      flashLine(e, n, '#ff7a2a');
    }
  }
  if (tal('h_plague')) {
    const c = getEffect(e, 'corruption');
    const next = c ? visibleEnemies().filter(n => cheb(n, e) <= 5 && !hasEffect(n, 'corruption')).sort((a, b) => cheb(a, e) - cheb(b, e)).slice(0, tal('h_plague')) : [];
    for (const n of next) { addEffect(n, { ...c, turns: 6 }); flashLine(e, n, '#b48cff'); log(T`${TALENTS.h_plague.name} springt auf ${n.name} über.`, 'hit'); }
  }
  if (tal('h_bloodlust') && e.effects.some(f => f.type === 'dot' && BLEED_IDS.includes(f.id))) heal(p, p.maxHp * 0.1 * tal('h_bloodlust'), TALENTS.h_bloodlust.name);
}

// ---------------------------------------------------------------- Fähigkeiten der Spezialisierungen
Object.assign(ABILITIES, {
  mortal: {
    name: 'Tödlicher Stoß', short: 'Tödlich', cost: 30, cd: 4, target: 'enemy', range: 1,
    desc: '220% Waffenschaden +4. Tödliche Wunden: halbiert 4 Runden lang die Heilung des Ziels.',
    use(p, t) {
      onPlayerMeleeHit(t, dealDamage(p, t, (roll(p.atk) * 2.2 + 4) * (tal('h_headsman') && t.hp < t.maxHp * (tal('h_headsman') >= 2 ? 0.5 : execHp()) ? 2 : 1), { ability: this.name }));
      if (t.hp > 0) addEffect(t, { id: 'mortal', type: 'debuff', name: 'Tödliche Wunden', turns: 4 });
    },
  },
  shieldslam: {
    name: 'Schildschlag', short: 'Schild', cost: 15, cd: 5, target: 'enemy', range: 1,
    desc: '120% Waffenschaden + Rüstung/2, betäubt das Ziel 1 Runde.',
    use(p, t) {
      onPlayerMeleeHit(t, dealDamage(p, t, roll(p.atk) * 1.2 + p.armor / 2, { ability: this.name }));
      if (t.hp > 0) addEffect(t, fx('stun', { turns: 1 }));   // Bosse und Mini-Bosse sind immun (addEffect)
    },
  },
  pyro: {
    name: 'Pyroschlag', short: 'Pyro', cost: 25, cd: 6, target: 'enemy', range: 7,
    desc: '12–18 (+2 × Stufe + 1,5 × Zaubermacht) Feuerschaden, danach 4 Runden lang 3 (+Stufe/3) Brandschaden pro Runde.',
    use(p, t) {
      flashLine(p, t, '#ff5a1a');
      dealDamage(p, t, (RUN.rng.int(12, 18) + 2 * p.level + 1.5 * p.spell) * (tal('h_heatwave') >= 2 ? 1.3 : 1), { ability: this.name, color: '#ff8a3a' });
      if (t.hp > 0) addEffect(t, fx('burn', { dmg: 3 + Math.floor(p.level / 3), turns: 4 }));
    },
  },
  icelance: {
    name: 'Eislanze', short: 'Lanze', cost: 10, cd: 2, target: 'enemy', range: 7,
    desc: '6–9 (+Stufe +Zaubermacht) Frostschaden – dreifach gegen bewegungsunfähige Ziele.',
    use(p, t) {
      flashLine(p, t, '#9fe0ff');
      const mult = hasEffect(t, 'stun') ? 3 : 1;
      dealDamage(p, t, (RUN.rng.int(6, 9) + p.level + p.spell) * mult * (tal('h_icecold') >= 2 ? 1.3 : 1), { ability: this.name, color: '#bfefff' });
    },
  },
  mutilate: {
    name: 'Verstümmeln', short: 'Verst.', cost: 40, cd: 3, target: 'enemy', range: 1,
    desc: 'Zwei Stiche mit je 100% Waffenschaden. Erzeugt 2 Combopunkte.',
    use(p, t) {
      for (let i = 0; i < 2 && t.hp > 0; i++) onPlayerMeleeHit(t, dealDamage(p, t, roll(p.atk), { ability: this.name }));
      if (tal('h_deadlypoison') && t.hp > 0) addEffect(t, { id: 'deadlypoison', type: 'dot', name: 'Tödliches Gift', dmg: (3 + Math.floor(p.level / 3)) * tal('h_deadlypoison'), turns: 5, color: '#6f6' });
      p.combo = Math.min(5, p.combo + 2);
    },
  },
  flurry: {
    name: 'Klingenwirbel', short: 'Wirbel', cost: 30, cd: 6, target: 'none', aoe: 1,
    desc: '120% Waffenschaden an allen angrenzenden Gegnern.',
    use(p) {
      const adj = enemiesNear(p, 1);
      if (!adj.length) return T('Keine Gegner in Reichweite.');
      for (const e of adj) onPlayerMeleeHit(e, dealDamage(p, e, roll(p.atk) * 1.2, { ability: this.name }));
      if (tal('h_adrenaline')) { p.combo = Math.min(5, p.combo + tal('h_adrenaline') * adj.length); gainRes(p, 10 * tal('h_adrenaline') * adj.length); }
    },
  },
  wrath: {
    name: 'Zorn des Wildtiers', short: 'Zorn', cost: 30, cd: 12, target: 'none',
    desc: 'Euer Begleittier wird um 20% seiner max. Gesundheit geheilt und verursacht 6 Runden lang 40% mehr Schaden.',
    use() {
      const pet = RUN.pet;
      if (!pet || pet.hp <= 0) return T('Euer Begleittier ist nicht da.');
      heal(pet, pet.maxHp * 0.2, this.name);
      addEffect(pet, { id: 'wildzorn', type: 'buff', name: this.name, turns: tal('h_primal') ? 12 : 6 });
      if (tal('h_primal')) heal(RUN.player, RUN.player.maxHp * (tal('h_primal') >= 2 ? 0.35 : 0.2), TALENTS.h_primal.name);
    },
  },
  aimed: {
    name: 'Gezielter Schuss', short: 'Gezielt', cost: 35, cd: 6, target: 'enemy', range: 9,
    desc: '250% Waffenschaden +5.',
    use(p, t) { flashLine(p, t, '#f0f0a0'); dealDamage(p, t, (roll(p.atk) * 2.5 + 5) * (tal('h_rapidfire') >= 2 ? 1.25 : 1), { ability: this.name }); },
  },
  renew: {
    name: 'Erneuerung', short: 'Erneu.', cost: 15, cd: 6, target: 'self',
    desc: 'Heilt das verletzteste Ziel in 5 Feldern (auch Euch) 8 Runden lang um 4 (+Stufe/2 +Zaubermacht/2) pro Runde.',
    use(p) { const t = healTarget(p, true); addEffect(t, { id: 'renew', type: 'hot', name: this.name, heal: Math.round(4 + p.level / 2 + p.spell / 2), turns: 8 });
      log(t === p ? T('Ein sanftes Licht umhüllt Euch.') : T`Ein sanftes Licht umhüllt ${t.name}.`, 'heal'); },
  },
  mindblast: {
    name: 'Gedankenschlag', short: 'Gedanke', cost: 15, cd: 4, target: 'enemy', range: 7,
    desc: '8–12 (+Stufe +1,5 × Zaubermacht) Schattenschaden.',
    use(p, t) {
      flashLine(p, t, '#a070ff');
      const d = dealDamage(p, t, (RUN.rng.int(8, 12) + p.level + 1.5 * p.spell) * (1 + 0.2 * tal('h_shadowform')), { ability: this.name, color: '#c0a0ff' });
      if (tal('h_vamptouch') && d > 0) heal(p, d * (tal('h_vamptouch') >= 2 ? 0.7 : 0.4), TALENTS.h_vamptouch.name);
    },
  },
  verdict: {
    name: 'Urteil des Templers', short: 'Urteil', cost: 12, cd: 5, target: 'enemy', range: 5,
    desc: '200% Waffenschaden + Zaubermacht als Heiligschaden, Gegner neben dem Ziel erleiden die Hälfte. Heilt Euch um 30% des Schadens am Ziel.',
    use(p, t) {
      const base = roll(p.atk) * 2 + p.spell;
      if (cheb(p, t) > 1) flashLine(p, t, '#ffe080');
      const d = dealDamage(p, t, base, { ability: this.name, color: '#ffe080' });
      if (cheb(p, t) <= 1) onPlayerMeleeHit(t, d);   // Nahkampf-Effekte nur aus der Nähe
      for (const e of enemies().filter(e => e !== t && e.hp > 0 && cheb(e, t) <= 1)) dealDamage(p, e, base * 0.5, { ability: this.name, color: '#ffe080', proc: true });   // Nebenziele ohne Treffer-Effekte
      if (d > 0) heal(p, d * 0.3, this.name);
    },
  },
  avenger: {
    name: 'Schild des Rächers', short: 'Rächer', cost: 12, cd: 7, target: 'enemy', range: 5,
    desc: 'Der Schild springt vom Ziel auf bis zu 2 weitere Gegner: je 150% Waffenschaden.',
    use(p, t) {
      const hit = [t, ...visibleEnemies().filter(e => e !== t && cheb(e, t) <= 3).slice(0, 2)];
      let from = p;
      for (const e of hit) { flashLine(from, e, '#ffe080'); dealDamage(p, e, roll(p.atk) * 1.5, { ability: this.name, proc: e !== hit[0] }); from = e; }
    },
  },
  drain: {
    name: 'Blutsauger', short: 'Sauger', cost: 15, cd: 3, target: 'enemy', range: 7,
    desc: '6–10 (+Stufe +Zaubermacht) Schattenschaden. Heilt Euch um den verursachten Schaden.',
    use(p, t) { flashLine(t, p, '#80ff80'); const d = dealDamage(p, t, (RUN.rng.int(6, 10) + p.level + p.spell) * (tal('h_soulharvest') >= 2 ? 1.3 : 1), { ability: this.name, color: '#a0ffa0' }); if (d > 0) heal(p, d * (tal('h_soulharvest') ? 1.5 : 1), this.name); },
  },
  chaosbolt: {
    name: 'Chaosblitz', short: 'Chaos', cost: 22, cd: 6, target: 'enemy', range: 7,
    desc: '7–10 (+Stufe +Zaubermacht/2) Chaosschaden, trifft immer kritisch.',
    use(p, t) {
      flashLine(p, t, '#80ff40');
      const base = RUN.rng.int(7, 10) + p.level + p.spell / 2;
      dealDamage(p, t, base, { ability: this.name, color: '#a0ff60', crit: true });
      if (tal('h_conflag')) heroSplash(p, t, base * 0.5 * tal('h_conflag'), TALENTS.h_conflag.name, '#a0ff60');
    },
  },
  // ---------- Katzengestalt (Wildheit): Umschalter + eigene Leiste, zahlt mit Energie (res: 'energy') und sammelt Combopunkte
  catform: {
    name: 'Katzengestalt', short: 'Katze', cost: 0, cd: 0, target: 'none', keepStealth: true,
    desc: 'Wechselt in die Katzengestalt bzw. zurück. In Gestalt: Energie statt Mana, Combopunkte und die Fähigkeiten Klaue, Krallenhieb, Wilder Biss und Anspringen.',
    use(p) { setCatForm(p, !inCatForm(p)); },
  },
  claw: {
    name: 'Klaue', short: 'Klaue', cost: 30, res: 'energy', cd: 0, target: 'enemy', range: 1,
    desc: '130% Waffenschaden. Erzeugt 1 Combopunkt.',
    use(p, t) { onPlayerMeleeHit(t, dealDamage(p, t, roll(p.atk) * 1.3, { ability: this.name })); p.combo = Math.min(5, p.combo + 1); },
  },
  bite: {
    name: 'Wilder Biss', short: 'Biss', cost: 25, res: 'energy', cd: 0, target: 'enemy', range: 1,
    desc: 'Finishing-Move: Waffenschaden + (5 + Stufe) je Combopunkt. Raubtierinstinkt: heilt Euch um 6% Eurer max. Gesundheit je Combopunkt.',
    use(p, t) {
      if (p.combo < 1) return T('Keine Combopunkte.');
      onPlayerMeleeHit(t, dealDamage(p, t, roll(p.atk) + p.combo * (5 + p.level), { ability: this.name }));
      // Raubtierinstinkt: Selbstheilung in Katzengestalt (dort gibt es sonst keine Heilung)
      heal(p, p.maxHp * BITE_HEAL * p.combo, T('Raubtierinstinkt'));
      p.combo = 0;
    },
  },
  pounce: {
    name: 'Anspringen', short: 'Sprung', cost: 20, res: 'energy', cd: 8, target: 'enemy', range: 4, minRange: 2,
    desc: 'Springt das Ziel an, betäubt es 1 Runde. Erzeugt 1 Combopunkt.',
    use(p, t) {
      let last = null;
      for (const c of lineCells(p.x, p.y, t.x, t.y).slice(1, -1)) { if (!isFree(c.x, c.y) || isLava(c.x, c.y)) break; last = c; }
      if (!last || cheb(last, t) > 1) return T('Der Weg ist versperrt.');
      p.x = last.x; p.y = last.y;
      addEffect(t, fx('stun', { turns: 1 }));
      p.combo = Math.min(5, p.combo + 1);
      alertMonster(t);
      log(T`Ihr springt ${t.name} an!`, 'hit');
      pickupItems();
    },
  },
  maul: {
    name: 'Krallenhieb', short: 'Krallen', cost: 35, res: 'energy', cd: 3, target: 'enemy', range: 1,
    desc: '180% Waffenschaden + Zaubermacht, danach 4 Runden lang 2 (+Stufe/2) Blutungsschaden pro Runde. Erzeugt 1 Combopunkt.',
    use(p, t) {
      const base = roll(p.atk) * 1.8 + p.spell;
      onPlayerMeleeHit(t, dealDamage(p, t, base, { ability: this.name }));
      p.combo = Math.min(5, p.combo + 1);
      if (t.hp > 0) addEffect(t, { id: 'rake', type: 'dot', name: 'Blutung', dmg: 2 + Math.floor(p.level / 2), turns: 4, color: '#ff4040' });
      if (tal('h_frenzy')) heroSplash(p, t, base * 0.5 * tal('h_frenzy'), TALENTS.h_frenzy.name);
    },
  },
  chainlightning: {
    name: 'Kettenblitz', short: 'Kette', cost: 18, cd: 3, target: 'enemy', range: 7,
    desc: '6–10 (+Stufe +Zaubermacht) Naturschaden, springt auf bis zu 2 weitere Gegner in der Nähe (je 80% des vorigen).',
    use(p, t) {
      const focus = tal('h_elemfocus');
      const hit = [t, ...visibleEnemies().filter(e => e !== t && cheb(e, t) <= 3).slice(0, [2, 4, 6][focus])];
      let from = p, dmg = RUN.rng.int(6, 10) + p.level + p.spell;
      for (const e of hit) { flashLine(from, e, '#9fd0ff'); dealDamage(p, e, dmg, { ability: this.name, color: '#bfe0ff', proc: e !== hit[0] }); from = e; dmg *= [0.8, 0.9, 1][focus]; }
    },
  },
  stormstrike: {
    name: 'Sturmschlag', short: 'Sturm', cost: 12, cd: 4, target: 'enemy', range: 1,
    desc: 'Zwei Schläge mit je 120% Waffenschaden + Zaubermacht/2.',
    use(p, t) { for (let i = 0; i < 2 && t.hp > 0; i++) onPlayerMeleeHit(t, dealDamage(p, t, roll(p.atk) * 1.2 + p.spell / 2, { ability: this.name, color: '#bfe0ff' })); },
  },
  // ---------- Dritte Spezialisierungen
  bloodthirst: {
    name: 'Blutdurst', short: 'Blut', cost: 20, cd: 3, target: 'enemy', range: 1,
    desc: '160% Waffenschaden, heilt Euch um 4% Eurer max. Gesundheit.',
    use(p, t) {
      const base = roll(p.atk) * 1.6;
      onPlayerMeleeHit(t, dealDamage(p, t, base, { ability: this.name }));
      heal(p, p.maxHp * 0.04, this.name, true);
      if (tal('h_rampage')) heroSplash(p, t, base * 0.5 * tal('h_rampage'), TALENTS.h_rampage.name);
    },
  },
  // Arkane Aufladung: je Einsatz +1 (höchstens 4, 6 Runden) – jede erhöht Schaden und Kosten des nächsten Arkanschlags um 25%
  arcaneblast: {
    name: 'Arkanschlag', short: 'Arkan', cost: 12, cd: 1, target: 'enemy', range: 7,
    desc: '7–11 (+Stufe +Zaubermacht) Arkanschaden. Jede Arkane Aufladung (bis 4, hält 6 Runden) erhöht den Schaden um 20% und die Kosten um 15%.',
    use(p, t) {
      flashLine(p, t, '#d080ff');
      const ch = getEffect(p, 'arcanecharge'), n = ch ? ch.stacks : 0;
      dealDamage(p, t, (RUN.rng.int(7, 11) + p.level + p.spell) * (1 + 0.2 * n), { ability: this.name, color: '#e0a0ff' });
      if (ch) { ch.stacks = Math.min(4, n + 1); ch.turns = 6; }
      else addEffect(p, { id: 'arcanecharge', type: 'buff', name: 'Arkane Aufladung', stacks: 1, turns: 6 });
    },
  },
  shadowstrike: {
    name: 'Schattenstoß', short: 'Schatten', cost: 35, cd: 4, target: 'enemy', range: 1,
    desc: '200% Waffenschaden, gegen Gegner, die Euch noch nicht bemerkt haben, 350%. Erzeugt 2 Combopunkte.',
    use(p, t) {
      const unseen = !t.aware && !hasEffect(p, 'stealth');   // aus der Verstohlenheit verdoppelt dealDamage ohnehin
      onPlayerMeleeHit(t, dealDamage(p, t, roll(p.atk) * (unseen ? 3.5 : 2), { ability: this.name, color: '#c0a0ff' }));
      p.combo = Math.min(5, p.combo + (tal('h_deathsymbols') ? 3 : 2));
      if (tal('h_deathsymbols') && p.cds.vanish) { p.cds.vanish -= 2 * tal('h_deathsymbols'); if (p.cds.vanish <= 0) delete p.cds.vanish; }
    },
  },
  wildfire: {
    name: 'Wildfeuerbombe', short: 'Bombe', cost: 25, cd: 6, target: 'enemy', range: 7, aoeTarget: 1,
    desc: '120% Waffenschaden am Ziel und allen Gegnern neben ihm, danach 3 Runden lang 2 (+Stufe/3) Brandschaden pro Runde.',
    use(p, t) {
      flashLine(p, t, '#ff8040');
      const rad = tal('h_bombardier') >= 2 ? 2 : 1, base = roll(p.atk) * 1.2;
      const hits = [t, ...enemies().filter(e => e !== t && e.hp > 0 && cheb(e, t) <= rad)];
      flashCells(hits.map(e => ({ x: e.x, y: e.y })), '#ff8040');
      for (const e of hits) {
        dealDamage(p, e, base, { ability: this.name, color: '#ffa060' });
        if (e.hp > 0) addEffect(e, fx('burn', { dmg: 2 + Math.floor(p.level / 3), turns: 3 }));
      }
    },
  },
  penance: {
    name: 'Sühne', short: 'Sühne', cost: 14, cd: 4, target: 'enemy', range: 7,
    desc: 'Drei Strahlen heiligen Lichts: je 4–6 (+Stufe/2 +Zaubermacht/2) Heiligschaden.',
    use(p, t) {
      for (let i = 0; i < 3 && t.hp > 0; i++) { flashLine(p, t, '#fff0b0'); dealDamage(p, t, RUN.rng.int(4, 6) + p.level / 2 + p.spell / 2, { ability: this.name, color: '#fff0b0' }); }
    },
  },
  holyshock: {
    name: 'Heiliger Schock', short: 'Schock', cost: 12, cd: 4, target: 'enemy', range: 5,
    desc: '8–12 (+Stufe +Zaubermacht) Heiligschaden. Heilt Euch um den verursachten Schaden.',
    use(p, t) {
      flashLine(p, t, '#ffe080');
      const base = RUN.rng.int(8, 12) + p.level + p.spell;
      const d = dealDamage(p, t, base, { ability: this.name, color: '#ffe080' });
      if (d > 0) heal(p, d, this.name);
      if (tal('h_daybreak')) heroSplash(p, t, base * 0.5 * tal('h_daybreak'), TALENTS.h_daybreak.name, '#ffe080');
    },
  },
  handofguldan: {
    name: "Hand von Gul’dan", short: 'Hand', cost: 20, cd: 6, target: 'enemy', range: 7, aoeTarget: 1,
    desc: '7–11 (+Stufe +Zaubermacht) Schattenflammenschaden am Ziel und allen Gegnern neben ihm. Euer Leerwandler verursacht 6 Runden lang 40% mehr Schaden.',
    use(p, t) {
      flashLine(p, t, '#b070ff');
      const base = (RUN.rng.int(7, 11) + p.level + p.spell) * (tal('h_implosion') >= 2 ? 1.3 : 1);
      for (const e of [t, ...enemies().filter(e => e !== t && e.hp > 0 && cheb(e, t) <= 1)]) dealDamage(p, e, base, { ability: this.name, color: '#c090ff' });
      if (RUN.pet && RUN.pet.hp > 0) addEffect(RUN.pet, { id: 'demonic', type: 'buff', name: 'Dämonische Stärke', turns: 6 });
    },
  },
  starfire: {
    name: 'Sternenfeuer', short: 'Stern', cost: 20, cd: 4, target: 'enemy', range: 7,
    desc: '12–18 (+1,5 × Stufe +Zaubermacht) Arkanschaden, +50% gegen Ziele mit Mondfeuer.',
    use(p, t) {
      flashLine(p, t, '#a0c0ff');
      const base = (RUN.rng.int(12, 18) + 1.5 * p.level + p.spell) * (hasEffect(t, 'moonfire') ? 1.5 : 1);   // Zaubermacht ×1 (war 1,5: skalierte mit vollem Vermächtnis zu stark)
      dealDamage(p, t, base, { ability: this.name, color: '#c0d0ff' });
      if (tal('h_starshower')) heroSplash(p, t, base * 0.5 * tal('h_starshower'), TALENTS.h_starshower.name, '#c0d0ff');
    },
  },
  riptide: {
    name: 'Springflut', short: 'Flut', cost: 12, cd: 4, target: 'self',
    desc: 'Heilt das verletzteste Ziel in 5 Feldern (auch Euch) sofort um 8 (+Stufe +Zaubermacht), danach 5 Runden lang um 2 (+Stufe/3) pro Runde.',
    use(p) {
      const t = healTarget(p, true);
      heal(t, (8 + p.level + p.spell) * (1 + 0.5 * tal('h_earthliving')), this.name);
      addEffect(t, { id: 'riptide', type: 'hot', name: this.name, heal: Math.round(2 + p.level / 3), turns: 5 });
    },
  },
  // ---------- Bärengestalt (Wächter): Umschalter + eigene Leiste, zahlt mit Wut (res: 'rage')
  bearform: {
    name: 'Bärengestalt', short: 'Bär', cost: 0, cd: 0, target: 'none',
    desc: 'Wechselt in die Bärengestalt bzw. zurück. In Gestalt: Wut statt Mana, mehr Rüstung, doppelte Bedrohung und die Fähigkeiten Zerfleischen, Prankenhieb und Rasende Regeneration.',
    use(p) { setBearForm(p, !inBearForm(p)); },
  },
  mangle: {
    name: 'Zerfleischen', short: 'Zerfl.', cost: 0, res: 'rage', cd: 3, target: 'enemy', range: 1,
    desc: '130% Waffenschaden + Zaubermacht. Erzeugt 15 Wut.',
    use(p, t) { onPlayerMeleeHit(t, dealDamage(p, t, roll(p.atk) * 1.3 + p.spell, { ability: this.name })); gainRage(p, 15); },
  },
  swipe: {
    name: 'Prankenhieb', short: 'Hieb', cost: 20, res: 'rage', cd: 0, target: 'none', aoe: 1,
    desc: '90% Waffenschaden an allen angrenzenden Gegnern.',
    use(p) {
      const adj = enemiesNear(p, 1);
      if (!adj.length) return T('Keine Gegner in Reichweite.');
      for (const e of adj) onPlayerMeleeHit(e, dealDamage(p, e, roll(p.atk) * 0.9, { ability: this.name }));
      if (tal('h_ursoc')) gainRage(p, 5 * tal('h_ursoc') * adj.length);
    },
  },
  frenzied: {
    name: 'Rasende Regeneration', short: 'Regen.', cost: 30, res: 'rage', cd: 10, target: 'self',
    desc: 'Heilt Euch 5 Runden lang um 5% Eurer max. Gesundheit pro Runde.',
    use(p) { addEffect(p, { id: 'frenzied', type: 'hot', name: this.name, heal: Math.round(p.maxHp * 0.05 * (1 + 0.2 * tal('dr_frenzied'))), turns: 5 }); log(T('Ihr regeneriert rasend schnell.'), 'heal'); },   // Rasende Erholung (Talent)
  },
  rejuv: {
    name: 'Verjüngung', short: 'Verjüng.', cost: 16, cd: 7, target: 'self',
    desc: 'Heilt Euch und Eure Begleiter im Umkreis von 5 Feldern 8 Runden lang um 3 (+(Stufe +Zaubermacht)/3) pro Runde.',
    use(p) {
      const h = Math.round(3 + (p.level + p.spell) / 3);
      for (const x of [p, ...allies().filter(a => a.kind !== 'totem' && cheb(a, p) <= 5 && hasLos(p, a))]) addEffect(x, { id: 'rejuv', type: 'hot', name: this.name, heal: h, turns: 6 });   // + 2 Runden durch Wildwuchs
      if (tal('h_barkskin')) addEffect(p, { id: 'shield', type: 'shield', name: TALENTS.h_barkskin.name, amount: Math.round(p.maxHp * (tal('h_barkskin') >= 2 ? 0.25 : 0.15)), turns: 6 });
      log(T('Grüne Ranken umschlingen Euch und Eure Begleiter.'), 'heal');
    },
  },
});

// Arkanschlag: Kosten wachsen mit der Arkanen Aufladung (Getter – Object.assign oben hätte nur den Wert kopiert)
Object.defineProperty(ABILITIES.arcaneblast, 'cost', { configurable: true, enumerable: true,
  get() { const ch = typeof RUN !== 'undefined' && RUN && RUN.player ? getEffect(RUN.player, 'arcanecharge') : null; return Math.round(12 * (1 + 0.15 * (ch ? ch.stacks : 0))); } });   // Kosten +15% je Aufladung (Schaden +25%)
