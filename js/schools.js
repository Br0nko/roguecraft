'use strict';
// Talent-Schulen: jedes Klassen- und allgemeine Talent gehört zu 1–2 Schulen (Spielweisen wie Kritische Treffer, Schaden über Zeit,
// Kontrolle …). Ränge einer Schule (Schlüsseltalente zählen doppelt) schalten auf 3/6/9 Rängen Schulboni frei – wie Set-Boni.
// Die Kartenwahl bevorzugt gewählte Schulen und bietet immer eine noch unberührte an (game.js, rollTalentChoices).
// Kombi-Talente (combo) erscheinen erst, wenn zwei Schulen je mindestens 3 Ränge haben.
// Wirkung im Code per sch(id, stufe) – z. B. sch('crit', 6).

const SCHOOL_TIERS = [3, 6, 9, 12];
// name · color · strong: wogegen die Schule glänzt · tiers: Wirkung auf 3/6/9 Rängen
const SCHOOLS = {
  crit:    { name: 'Kritische Treffer', color: '#ffe14a', strong: 'stark gegen Bosse',
    tiers: ['+5% kritische Trefferchance.', 'Kritische Treffer verkürzen die Abklingzeit der Fähigkeit um 1 Runde (einmal pro Runde).', 'Jeder dritte Treffer auf dasselbe Ziel ist kritisch.', 'Meisterschaft: +10% statt +5% kritische Trefferchance.'] },
  dot:     { name: 'Schaden über Zeit', color: '#9acd32', strong: 'stark gegen zähe Gegner und Gruppen',
    tiers: ['Euer Schaden über Zeit +10%.', 'Euer Schaden über Zeit kann kritisch treffen.', 'Stirbt ein Gegner, springen Eure Effekte über Zeit auf den nächsten Gegner über.', 'Meisterschaft: Euer Schaden über Zeit +15% statt +10%.'] },
  control: { name: 'Kontrolle', color: '#7fc8ff', strong: 'stark gegen Gruppen, wirkungslos gegen Bosse',
    tiers: ['Betäubungen, Furcht und Verlangsamungen auf Gegnern halten 1 Runde länger.', '+30% Schaden gegen betäubte, festgehaltene, verängstigte oder verlangsamte Gegner.', 'Endet Eure Betäubung oder Furcht, ist der Gegner 3 Runden verlangsamt.', 'Meisterschaft: Betäubungen, Furcht und Verlangsamungen halten 2 Runden länger statt 1.'] },
  execute: { name: 'Hinrichtung', color: '#ff5050', strong: 'stark gegen Bosse und Elite-Gegner',
    tiers: ['+25% Schaden gegen Gegner unter 35% Gesundheit.', 'Alle Wirkungen gegen Gegner unter 35% Gesundheit gelten schon unter 45%.', 'Tötet eine Fähigkeit einen angeschlagenen Gegner, ist sie sofort wieder bereit.', 'Meisterschaft: +50% statt +25% Schaden gegen Gegner unter 35% Gesundheit.'] },
  ambush:  { name: 'Überfall', color: '#b080ff', strong: 'stark gegen viele schwächere Gegner',
    tiers: ['+25% Schaden gegen unverletzte Gegner.', 'Nach jedem besiegten Gegner zählt Euer nächster Angriff wie gegen einen unverletzten.', 'Euer erster Treffer auf jeden Gegner ist kritisch.', 'Meisterschaft: +50% statt +25% Schaden gegen unverletzte Gegner.'] },
  pet:     { name: 'Begleiter', color: '#e0a060', strong: 'stark mit Begleittier, Leerwandler, Totems oder Gefährten',
    tiers: ['Eure Begleiter verursachen 15% mehr Schaden.', 'Eure Begleiter verursachen gegen Euer Ziel 25% mehr Schaden.', 'Heilungen auf Euch heilen auch den verletztesten Begleiter (nicht Totems) um 50%.', 'Meisterschaft: Eure Begleiter verursachen 30% statt 15% mehr Schaden.'] },
  leech:   { name: 'Lebensraub', color: '#ff70a0', strong: 'stark im langen Kampf',
    tiers: ['Eure Angriffe heilen Euch um 3% des Schadens.', 'Überheilung wird zum Schild (höchstens 20% Eurer max. Gesundheit).', 'Unter 35% Gesundheit heilen Eure Angriffe doppelt.', 'Meisterschaft: Eure Angriffe heilen Euch um 6% statt 3% des Schadens.'] },
  bulwark: { name: 'Bollwerk', color: '#c8c8c8', strong: 'stark gegen harte Treffer (Tyrannisch)',
    tiers: ['−4% erlittener Schaden.', 'Nahkampf-Angreifer erleiden Schaden in Höhe Eurer halben Rüstung.', 'Einmal pro Ebene: Fällt Eure Gesundheit unter 25%, erhaltet Ihr einen Schild über 25% Eurer max. Gesundheit.', 'Meisterschaft: −8% statt −4% erlittener Schaden.'] },
  aoe:     { name: 'Fläche', color: '#ff9040', strong: 'stark gegen große Gruppen (Verstärkt)',
    tiers: ['Flächenfähigkeiten und Treffer auf Nebenziele: +25% Schaden.', 'Flächenfähigkeiten: Abklingzeit −1 Runde.', 'Trifft eine Fähigkeit 3 oder mehr Gegner, ist ihre Abklingzeit 1 Runde kürzer.', 'Meisterschaft: Flächenfähigkeiten und Treffer auf Nebenziele +50% statt +25% Schaden.'] },
  free:    { name: 'Klarheit', color: '#80ff80', strong: 'stark für Klassen mit knapper Ressource',
    tiers: ['Fähigkeiten kosten 15% weniger.', 'Fähigkeiten haben 10% Chance auf Freizaubern.', 'Kostenlose Zauber (Freizaubern) verursachen 30% mehr Schaden.', 'Meisterschaft: Fähigkeiten kosten 30% statt 15% weniger.'] },
};

// Zuordnung: Schule → Talente (ein Talent darf in zwei Schulen stehen). Reine Werte-Talente bleiben schulfrei.
const SCHOOL_TALENTS = {
  crit: ['precision', 'g_finesse', 'g_fortune', 'w_enrage', 'barrage', 'm_missiles', 'm_pyro', 'm_combust', 'm_splinter', 'lucky', 'sharpblades', 'r_sinister', 'marksman',
    'hu_arcane', 'hu_lethal', 'pr_mind', 'bane', 'wl_bolt', 'wl_chaos', 'wl_ruin', 'moonkin', 'dr_claw', 'dr_elune', 'dr_nature', 'concussion', 'overload', 'sh_storm', 'sh_flametongue', 'sh_elemaster'],
  dot: ['g_echo', 'g_contagion', 'g_wither', 'firepower', 'ignite', 'm_fireball', 'poisonblades', 'r_mutilate', 'swp2', 'painbringer', 'vampiric', 'agony', 'siphon', 'soulburn', 'wl_corr',
    'wl_trance', 'starlight', 'moonglow', 'sunwrath', 'dr_moon', 'dr_starfall', 'hallowfire'],
  control: ['g_shackle', 'g_tactician', 'g_hamstring', 'charge2', 'w_sweep', 'icyveins', 'shatter', 'frostgrip', 'm_frostbite', 'm_lance', 'kidneyspec', 'r_cheap', 'r_opport',
    'r_crippling', 'concuss2', 'crippling', 'hu_loose', 'hu_trapper', 'dread', 'wl_fear', 'soulburn', 'thornvines', 'grasp', 'grounding'],
  execute: ['bossbane', 'g_sunder', 'g_bloodscent', 'frenzy', 'execute', 'w_heroic', 'w_mortal', 'w_brutal', 'r_execute', 'pa_verdict', 'zeal', 'pa_wrath', 'pa_vengeance'],
  ambush: ['frenzy', 'g_opener', 'g_lurker', 'g_instinct', 'prep', 'ambush', 'shadowdance', 'r_cheap', 'headshot', 'hu_aimed', 'hu_aim', 'marksman', 'dr_prowl', 'dr_claw', 'dr_maul'],
  pet: ['g_mentor', 'g_loyalty', 'g_kinship', 'beast', 'spirit', 'wildbites', 'vetcare', 'hu_bond', 'demonbond', 'voidarmor', 'wl_link', 'wl_felsyn', 'glowtotem', 'totemfocus', 'totemguard',
    'firenova', 'sh_totems', 'pa_aura'],
  leech: ['victory', 'g_wounds', 'g_medic', 'bloodrage', 'w_bloodcraze', 'w_regen', 'blessed', 'vampiric', 'lightwell', 'pr_flash', 'pr_renew', 'purity', 'righteous', 'blessedhands', 'pa_beacon',
    'siphon', 'wl_drain', 'nature', 'dr_regrow', 'dr_rejuv', 'dr_bloom', 'sh_stream', 'sh_earthshield', 'sh_tides', 'hu_spiritbond'],
  // Entrinnen, Wachsamkeit, Standhaft, Zweiter Atem sind schulfrei – sonst wäre Bollwerk für alle Klassen ohne Klassentalente voll ausbaubar
  bulwark: ['skin', 'g_grit', 'g_thorns', 'r_cloak', 'r_feint', 'hu_monkey', 'unstoppable', 'w_wall', 'w_slam', 'w_unyield', 'manashield', 'shield2',
    'reflect', 'pr_shield', 'pr_painsup', 'sacred', 'divinegrace', 'pa_favor', 'pa_aura', 'felarmor', 'wl_link', 'thickhide', 'dr_survival', 'dr_frenzied',
    'ancestral', 'sh_earthshield', 'sh_ancestors'],
  aoe: ['g_momentum', 'g_sweep', 'g_aftershock', 'g_shockwave', 'thunderclap', 'cleave', 'w_thunder', 'w_sweep', 'flamestrike', 'icyveins', 'r_flurry', 'multishot', 'crippling', 'hu_volley',
    'consecrate2', 'hallowfire', 'pa_avenger', 'pa_consec', 'pa_seal', 'wl_havoc', 'dr_starfall', 'firenova', 'sh_chain'],
  free: ['thrift', 'g_momentum', 'g_focus', 'fury', 'ragebreak', 'intellect', 'mindfocus', 'm_blink', 'm_arcpower', 'm_blinkstrike', 'vigor', 'relentless', 'r_energy', 'r_recovery', 'focusfire',
    'spirit', 'hu_focus', 'meditation', 'pr_mana', 'pr_surge', 'pr_focus', 'pr_innerfire', 'pa_wisdom', 'darkpact', 'bloodpact', 'soulhunger', 'wl_trance', 'omen', 'dr_serenity', 'dr_innervate',
    'manatide', 'sh_mana', 'sh_elemaster'],
};
for (const [s, ids] of Object.entries(SCHOOL_TALENTS)) for (const id of ids) if (TALENTS[id]) (TALENTS[id].sch ||= []).push(s);

// Kombi-Talente: allgemein, je ein Rang, erst ab 3 Rängen in beiden Schulen
Object.assign(TALENTS, {
  c_burn:    { combo: ['crit', 'dot'], name: 'Brennende Wunden', max: 1, w: 1.5, desc: 'Kritische Treffer verlängern Eure Effekte über Zeit auf dem Ziel um 1 Runde.' },
  c_frost:   { combo: ['control', 'aoe'], name: 'Kältebruch', max: 1, w: 1.5, desc: 'Flächenschaden gegen betäubte, festgehaltene oder verlangsamte Gegner +30%.' },
  c_blood:   { combo: ['execute', 'leech'], name: 'Todesernte', max: 1, w: 1.5, desc: 'Tötet Ihr einen Gegner unter 35% Gesundheit, heilt Ihr Euch um 10% Eurer max. Gesundheit.' },
  c_guard:   { combo: ['pet', 'bulwark'], name: 'Treuer Wächter', max: 1, w: 1.5, desc: 'Eure Begleiter erleiden 20% weniger Schaden.' },
  c_sap:     { combo: ['ambush', 'control'], name: 'Kopfnuss', max: 1, w: 1.5, desc: 'Euer erster Treffer auf einen unverletzten Gegner betäubt ihn 1 Runde (nicht Bosse).' },
  c_clarity: { combo: ['free', 'crit'], name: 'Geistesblitz', max: 1, w: 1.5, desc: 'Kritische Treffer gewähren mit 15% Chance Freizaubern.' },
  c_vamp:    { combo: ['dot', 'leech'], name: 'Zehrende Wunden', max: 1, w: 1.5, desc: 'Euer Schaden über Zeit heilt Euch um 15% des Schadens.' },
  c_sweep:   { combo: ['aoe', 'execute'], name: 'Gemetzel', max: 1, w: 1.5, desc: 'Flächenschaden gegen Gegner unter 35% Gesundheit +30%.' },
  c_pack:    { combo: ['pet', 'crit'], name: 'Leitwolf', max: 1, w: 1.5, desc: 'Eure kritischen Treffer lassen Eure Begleiter 3 Runden lang 20% mehr Schaden verursachen.' },
  c_ward:    { combo: ['bulwark', 'leech'], name: 'Zähigkeit des Bären', max: 1, w: 1.5, desc: 'Unter 50% Gesundheit: −10% erlittener Schaden.' },
  c_shatter: { combo: ['crit', 'control'], name: 'Zersplittern', max: 1, w: 1.5, desc: 'Kritische Treffer gegen betäubte, festgehaltene, verängstigte oder verlangsamte Gegner: +30% Krit-Schaden.' },
  c_fervor:  { combo: ['free', 'bulwark'], name: 'Inbrunst', max: 1, w: 1.5, desc: 'Ein kostenloser Zauber (Freizaubern) gibt Euch einen Schild über 6% Eurer max. Gesundheit.' },
});

// Hauptschulen je Klasse: vier Spielweisen mit genug Klassentalenten (≥ 7 Ränge je Spezialisierung) und je drei Kombi-Talenten darin.
// Alle anderen Schulen sind über allgemeine Talente nur als Beimischung (Stufe 3–6) erreichbar.
const CLASS_SCHOOLS = {
  warrior: ['execute', 'bulwark', 'aoe', 'leech'],
  paladin: ['leech', 'bulwark', 'aoe', 'execute'],
  priest:  ['dot', 'leech', 'bulwark', 'free'],
  mage:    ['crit', 'dot', 'control', 'free'],
  rogue:   ['crit', 'ambush', 'control', 'free'],
  hunter:  ['pet', 'crit', 'ambush', 'control'],
  warlock: ['dot', 'pet', 'crit', 'free'],
  druid:   ['dot', 'leech', 'crit', 'free'],
  shaman:  ['pet', 'bulwark', 'leech', 'crit'],
};
// Klassen, für die eine Schule Hauptschule ist (Tooltip)
const schoolClasses = s => CLASSES.filter(c => (CLASS_SCHOOLS[c.id] || []).includes(s)).map(c => c.name);

// Ränge je Schule (Schlüsseltalente doppelt) – { crit: 4, … }
function schoolRanks(p) {
  const out = {};
  for (const [id, n] of Object.entries((p && p.talents) || {})) {
    const t = TALENTS[id];
    if (!t || !t.sch || !n) continue;
    for (const s of t.sch) out[s] = (out[s] || 0) + n * (t.key ? 2 : 1);
  }
  return out;
}
const schoolRank = (p, s) => schoolRanks(p)[s] || 0;
// Hat der Held die Stufe n der Schule s erreicht?
const sch = (s, n) => !!(RUN && RUN.player && schoolRank(RUN.player, s) >= n);
// Wert der Stufe-3-Wirkung: 0 darunter, v ab Stufe 3, doppelt ab Stufe 12 (Meisterschaft – nur Hauptschulen erreichen sie verlässlich)
// Balance: Schaden über Zeit nur ×1,5 (mit ×2 legte die Schule auf Normal und M+10 je ~8 Punkte zu)
const MASTERY_MULT = { dot: 1.5 };
const t3 = (s, v) => (sch(s, SCHOOL_TIERS[3] || 99) ? (MASTERY_MULT[s] || 2) * v : sch(s, 3) ? v : 0);
// Schulen mit Rängen, stärkste zuerst – [[id, Ränge], …]
const activeSchools = p => Object.entries(schoolRanks(p)).sort((a, b) => b[1] - a[1]);
// Nächste Schwelle (oder null, wenn alle erreicht)
const schoolNext = n => SCHOOL_TIERS.find(x => x > n) || null;
// Kurzform für Auswertung und Teilen: „Hinrichtung 9 · Bollwerk 6“
const schoolSummary = p => activeSchools(p).slice(0, 3).map(([s, n]) => `${T(SCHOOLS[s].name)} ${n}`).join(' · ');
// Kombi-Talent verfügbar?
const comboOpen = (p, t) => !t.combo || t.combo.every(s => schoolRank(p, s) >= SCHOOL_TIERS[0]);
// Teilen zwei Talente eine Schule?
const shareSchool = (a, b) => !!(TALENTS[a].sch && TALENTS[b].sch && TALENTS[a].sch.some(s => TALENTS[b].sch.includes(s)));

// Schwelle der Hinrichtungs-Wirkungen (Hinrichtung 6: 45% statt 35%)
const execHp = () => (sch('execute', 6) ? 0.45 : EXECUTE_HP);
// Kontrolliert: betäubt, festgehalten, verängstigt oder verlangsamt
const isControlled = e => !!(e && e.effects && e.effects.some(f => f.type === 'stun' || f.type === 'fear' || f.type === 'slow'));
// Flächentreffer: Fähigkeit mit Flächenwirkung oder Treffer auf ein Nebenziel
const aoeHit = (src, o) => !!(src && src.kind === 'player' && !o.dot && (o.proc || (RUN.curAb && (RUN.curAb.aoe || RUN.curAb.aoeTarget))));
const isAoeAbility = id => !!(ABILITIES[id] && (ABILITIES[id].aoe || ABILITIES[id].aoeTarget));

// Verursachter Schaden des Helden durch Schulen und Kombi-Talente (in talentDealtMult)
function schoolDealtMult(p, tgt, o) {
  let m = 1;
  if (tgt.faction !== 'enemy') return m;
  const low = tgt.hp < tgt.maxHp * execHp();
  if (low) m *= 1 + t3('execute', 0.25);   // Balance 2026-12-05: 0.2 → 0.25 (schwächste Schule in BG0)
  if (tgt.hp >= tgt.maxHp || (p.ambushNext && !o.dot && !o.proc)) m *= 1 + t3('ambush', 0.25);
  if (sch('control', 6) && isControlled(tgt)) m *= 1.3;
  if (o.dot) m *= 1 + t3('dot', 0.1);
  const area = aoeHit(p, o);
  if (area) m *= 1 + t3('aoe', 0.25);
  if (area && tal('c_frost') && isControlled(tgt)) m *= 1.3;
  if (area && tal('c_sweep') && low) m *= 1.3;
  if (RUN.ccBoost && !o.dot && sch('free', 9)) m *= 1.3;
  return m;
}
// Erlittener Schaden des Helden (in talentTakenMult)
function schoolTakenMult(p) {
  let m = 1;
  m *= 1 - t3('bulwark', 0.04);
  if (tal('c_ward') && p.hp < p.maxHp * 0.5) m *= 0.9;
  return m;
}
// Nach einem kritischen Treffer des Helden (einmal pro Runde – talentOnCrit)
function schoolOnCrit(p, o) {
  if (sch('crit', 6) && o.ability) { const id = abilityIdByName(o.ability); if (id && p.cds[id] > 1) p.cds[id]--; }
  if (tal('c_clarity') && RUN.rng.chance(0.15)) grantClearcast(p);
  if (tal('c_pack')) addEffect(p, { id: 'packlead', type: 'buff', name: 'Leitwolf', turns: 3 });
}
// Ein Gegner stirbt durch den Helden bzw. seine Effekte (kill)
function schoolOnKill(e) {
  const r = RUN, p = r.player;
  if (sch('ambush', 6)) p.ambushNext = true;
  // Ansteckung (Talent): Stirbt ein Gegner mit Schaden über Zeit, trifft es die angrenzenden Gegner
  if (tal('g_contagion') && (e.effects || []).some(f => f.type === 'dot' && (f.turns || 0) > 0))
    for (const m of enemies().filter(m => m !== e && m.hp > 0 && cheb(m, e) <= 1))
      dealDamage(p, m, (3 + p.level / 3) * tal('g_contagion'), { ability: TALENTS.g_contagion.name, proc: true, noCrit: true, color: SCHOOLS.dot.color });
  // Schaden über Zeit 9: Effekte springen auf den nächsten Gegner (höchstens 4 Felder)
  if (sch('dot', 9)) {
    const dots = (e.effects || []).filter(f => f.type === 'dot' && (f.turns || 0) > 0);
    const next = dots.length && enemies().filter(m => m !== e && m.hp > 0 && cheb(m, e) <= 4).sort((a, b) => cheb(a, e) - cheb(b, e))[0];
    if (next) { for (const f of dots) addEffect(next, { ...f }); floater(next, T('Übergesprungen'), SCHOOLS.dot.color); }
  }
}

// ---------------------------------------------------------------- Anzeige
// Tooltip einer Schule: Stufen (erreicht hell, offen grau) und wogegen sie glänzt
function schoolTip(s, n) {
  const S = SCHOOLS[s];
  return `<div class="tt-title" style="color:${S.color}">${esc(T(S.name))} <small>${n}</small></div>` +
    S.tiers.map((d, i) => `<div class="tt-line ${n >= SCHOOL_TIERS[i] ? 'up' : 'muted'}">${SCHOOL_TIERS[i]}: ${esc(T(d))}</div>`).join('') +
    `<div class="tt-desc muted">${esc(T(S.strong))}</div>` +
    `<div class="tt-line muted">${T`Hauptschule von: ${schoolClasses(s).map(esc).join(', ')}`}</div>`;
}
// Symbole der Schulen (32×32, Strich in Schulfarbe) – Talentwahl, Reiter „Talente“, Talentkarten
const SCHOOL_GLYPH = {
  crit: '<circle cx="16" cy="16" r="9"/><path d="M16 3v7M16 22v7M3 16h7M22 16h7"/><circle cx="16" cy="16" r="1.6" fill="currentColor"/>',
  dot: '<path d="M16 4c-4 6-8 10-8 15a8 8 0 0 0 16 0c0-5-4-9-8-15z" fill="currentColor" fill-opacity=".18"/><path d="M12.5 19.5a3.5 3.5 0 0 0 3.5 3.5M25 8l3-1.5M26 13h3M6 8L3 6.5"/>',
  control: '<rect x="4" y="11" width="13" height="10" rx="5"/><rect x="15" y="11" width="13" height="10" rx="5"/>',
  execute: '<path d="M9 28L21 9"/><path d="M17 6c4-3 10-1 11 4-3-1-6 0-7 3l-5-3c0-2 0-3 1-4z" fill="currentColor" fill-opacity=".3"/>',
  ambush: '<path d="M5 27L20 12M17 9l6 6" /><path d="M20 12l6-6 1 5-5 3" fill="currentColor" fill-opacity=".25"/><path d="M3 9c3-3 7-3 10 0-3 3-7 3-10 0z"/><circle cx="8" cy="9" r="1" fill="currentColor"/>',
  pet: '<ellipse cx="16" cy="21" rx="6" ry="5" fill="currentColor" fill-opacity=".25"/><ellipse cx="16" cy="21" rx="6" ry="5"/><circle cx="8" cy="13" r="2.3"/><circle cx="13" cy="8" r="2.3"/><circle cx="19" cy="8" r="2.3"/><circle cx="24" cy="13" r="2.3"/>',
  leech: '<path d="M16 27C8 21 4 17 4 12a6 6 0 0 1 12-2 6 6 0 0 1 12 2c0 5-4 9-12 15z" fill="currentColor" fill-opacity=".2"/><path d="M16 27C8 21 4 17 4 12a6 6 0 0 1 12-2 6 6 0 0 1 12 2c0 5-4 9-12 15z"/><path d="M13 14l1.5 4 1.5-4M19 14l-1.5 4-1.5-4"/>',
  bulwark: '<path d="M7 5h18v10c0 7-4 11-9 13-5-2-9-6-9-13z" fill="currentColor" fill-opacity=".2"/><path d="M7 5h18v10c0 7-4 11-9 13-5-2-9-6-9-13z"/><path d="M7 5v3h4V5M14 5v3h4V5M21 5v3h4"/>',
  aoe: '<circle cx="16" cy="16" r="3.5" fill="currentColor" fill-opacity=".5"/><path d="M9.5 9.5a9 9 0 0 1 13 0M22.5 22.5a9 9 0 0 1-13 0M5 7a14 14 0 0 1 22 0M27 25a14 14 0 0 1-22 0"/>',
  free: '<path d="M16 3l3 10 10 3-10 3-3 10-3-10-10-3 10-3z" fill="currentColor" fill-opacity=".22"/><path d="M16 3l3 10 10 3-10 3-3 10-3-10-10-3 10-3z"/>',
};
const schoolIcon = s => `<svg class="icon" viewBox="0 0 32 32" style="color:${SCHOOLS[s].color}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${SCHOOL_GLYPH[s] || ''}</svg>`;
// Ränge, die ein Talent einer Schule gibt (Schlüsseltalente doppelt)
const talentSchoolAdd = t => (t && t.sch ? (t.key ? 2 : 1) : 0);
// Reihenfolge der Leiste: aktive Schulen (stärkste zuerst), neu hinzukommende, dann die noch leeren Hauptschulen der Klasse
function stripSchools(p, t) {
  const act = activeSchools(p).map(([s]) => s), add = (t && t.sch) || [];
  return [...act, ...add.filter(s => !act.includes(s)), ...(CLASS_SCHOOLS[p.cls.id] || []).filter(s => !act.includes(s) && !add.includes(s))];
}
// Eine Zeile Text zur Schule: was als Nächstes kommt bzw. was die Karte freischaltet
function schoolDetail(p, s, add = 0) {
  const S = SCHOOLS[s], n = schoolRank(p, s), m = n + add;
  const name = `<b style="color:${S.color}">${esc(T(S.name))}</b>`;
  const hit = SCHOOL_TIERS.findIndex(v => n < v && m >= v);
  if (add && hit >= 0) return `${name} ${n}→${m} · <span class="up">${T`Neu: ${esc(T(S.tiers[hit]))}`}</span>`;
  const k = SCHOOL_TIERS.findIndex(v => m < v);
  if (k < 0) return `${name} ${m} · ${T('alle Stufen erreicht')}`;
  return `${name} ${add ? `${n}→${m}` : n}/${SCHOOL_TIERS[k]} · ${T`Nächste Stufe: ${esc(T(S.tiers[k]))}`}`;
}
// Symbolleiste der Schulen: Symbol, Rang, vier Stufenpunkte; t = markierte Talentkarte (Vorschau), focus = hervorgehobene Schule
function schoolStrip(p, { t = null, focus = null, act = false } = {}) {
  const add = talentSchoolAdd(t), list = stripSchools(p, t);
  if (!list.length) return '';
  const tiles = list.map(s => {
    const n = schoolRank(p, s), plus = add && t.sch.includes(s) ? add : 0, m = n + plus;
    const pips = SCHOOL_TIERS.map(v => `<i class="${n >= v ? 'on' : m >= v ? 'new' : ''}"></i>`).join('');
    const cls = ['sch-ico', !m ? 'dim' : '', plus ? 'plus' : '', s === focus ? 'foc' : ''].filter(Boolean).join(' ');
    return `<span class="${cls}" style="--sc:${SCHOOLS[s].color}" data-tip="${esc(schoolTip(s, m))}"${act ? ` data-act="sch:${s}"` : ''}>` +
      `${schoolIcon(s)}<b>${m}${plus ? '<small>▲</small>' : ''}</b><span class="sch-pips">${pips}</span></span>`;
  }).join('');
  // Detailzeile: fokussierte Schule – sonst die von der Karte betroffene (eine freigeschaltete Stufe zuerst) – sonst die stärkste
  let d = focus;
  if (!d && add) d = t.sch.find(s => SCHOOL_TIERS.some(v => schoolRank(p, s) < v && schoolRank(p, s) + add >= v)) || t.sch[0];
  if (!d) d = list.find(s => schoolRank(p, s) > 0 && schoolNext(schoolRank(p, s))) || list[0];
  return `<div class="sch-strip">${tiles}</div><div class="sch-detail">${schoolDetail(p, d, d && add && t.sch.includes(d) ? add : 0)}</div>`;
}
// Talentkarte: Symbol der Schule und „+1“ – ✦, wenn die Karte eine Stufe freischaltet (Name und Stufen im Tooltip)
function schoolChips(p, t) {
  if (t.combo) return `<div class="tc-sch">${T('Kombi')}: ${t.combo.map(x => `<span style="color:${SCHOOLS[x].color}" data-tip="${esc(schoolTip(x, schoolRank(p, x)))}">${schoolIcon(x)}${esc(T(SCHOOLS[x].name))}</span>`).join(' + ')}</div>`;
  if (!t.sch) return '';
  const add = t.key ? 2 : 1;
  // Warnung nur, wenn die Karte wirklich Krit-Chance bringt: selbst oder über Stufe 3 der Krit-Schule
  const critTier = t.sch.includes('crit') && schoolRank(p, 'crit') < SCHOOL_TIERS[0] && schoolRank(p, 'crit') + add >= SCHOOL_TIERS[0];
  const warn = critCapped(p) && (talentGivesCrit(t) || critTier)
    ? `<div class="down">⚠ ${T('Eure kritische Trefferchance liegt bereits an der Grenze – mehr davon bringt kaum noch etwas.')}</div>` : '';
  return '<div class="tc-sch">' + t.sch.map(x => {
    const n = schoolRank(p, x), thr = SCHOOL_TIERS.find(v => n < v && n + add >= v);
    return `<span class="${thr ? 'up' : ''}" style="color:${SCHOOLS[x].color}" data-tip="${esc(schoolTip(x, n + add))}">${schoolIcon(x)}+${add}${thr ? ' ✦' : ''}</span>`;
  }).join(' ') + warn + '</div>';
}
// Kritische Trefferchance an der Grenze (CRIT_CAP): weitere Krit-Chance bringt kaum noch etwas – Hinweis auf der Talentkarte, Bot-Talentwahl
const critCapped = p => rawCrit(p) >= CRIT_CAP;
const talentGivesCrit = t => !!t.critChance;   // Datenfeld in TALENTS (sprachunabhängig)
