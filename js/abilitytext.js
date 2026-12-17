'use strict';
// Fähigkeitsbeschreibungen mit den aktuell berechneten Werten: Stufe, Zaubermacht, Waffe, Rüstung und Talente sind
// schon eingerechnet; in Klammern steht der Anteil der Zusatzwerte. Mit gedrückter Shift-Taste zeigt der Tooltip
// die Formel (ABILITIES[id].desc) und den Rechenweg jedes Werts. Ohne Helden (Klassenwahl, Kompendium) gilt die Formel.

const fmtV = v => fmtNum(v, Math.abs(v - Math.round(v)) < 0.05 ? 0 : 1);
const fmtRange = (lo, hi) => (lo === hi ? fmtV(lo) : `${fmtV(lo)}–${fmtV(hi)}`);

// Ein Wert mit Rechenweg. base: Zahl, [lo, hi] oder { v: [lo, hi], label } · adds: [[Name, Wert], …] (leere/0 entfallen)
// muls: [[Name, Faktor], …] auf die Summe · Ergebnis: toString() = Anzeige, .calc = Rechenweg
function abVal(base, adds = [], muls = []) {
  const b = typeof base === 'number' ? { v: [base, base] } : Array.isArray(base) ? { v: base } : base;
  const A = adds.filter(a => a && a[1]), M = muls.filter(m => m && m[1] !== 1);
  const sum = A.reduce((s, a) => s + a[1], 0), f = M.reduce((s, m) => s * m[1], 1);
  const lo = Math.round((b.v[0] + sum) * f), hi = Math.round((b.v[1] + sum) * f);
  const range = fmtRange(lo, hi), bonus = sum * f;
  const html = `<b class="ab-val">${range}</b>` + (Math.round(bonus) ? ` <span class="ab-add">(+${fmtV(bonus)})</span>` : '');
  // Grundwert: mit Beschriftung (z. B. „Waffe 4–8 × 160%“) und – nur bei einem Faktor – dem Zwischenergebnis
  let calc = !b.label ? fmtRange(b.v[0], b.v[1]) : b.label.includes('×') ? `${b.label} (${fmtRange(b.v[0], b.v[1])})` : b.label;
  calc += A.map(a => ` + ${a[0] ? `${a[0]} ` : ''}${fmtV(a[1])}`).join('');
  if (M.length) calc = (A.length ? `(${calc})` : calc) + M.map(m => ` × ${m[0]} ${fmtV(m[1])}`).join('');
  return { lo, hi, calc: calc + ` = <b>${range}</b>`, toString: () => html };
}
// Bausteine: Waffenschaden × Faktor, Stufe/Zaubermacht/Rüstung mit Faktor, Talente (Rang × Wert bzw. Faktor)
const abWpn = (p, m = 1) => ({ v: [p.atk[0] * m, p.atk[1] * m], label: `${T('Waffe')} ${p.atk[0]}–${p.atk[1]}${m !== 1 ? ` × ${Math.round(m * 100)}%` : ''}` });
const abPart = (name, val, k = 1, floor = false) => { const x = val * k; return [k === 1 ? name : `${fmtV(k)} × ${name}`, floor ? Math.floor(x) : x]; };
const abLvl = (p, k = 1, floor = false) => abPart(T('Stufe'), p.level, k, floor);
const abSp = (p, k = 1, floor = false) => abPart(T('Zaubermacht'), p.spell, k, floor);
const abBoth = (p, div) => [T`(Stufe + Zaubermacht) / ${div}`, Math.floor((p.level + p.spell) / div)];
// Talente, deren Wirkung im Livetext schon eingerechnet ist – der Fähigkeits-Tooltip listet sie nicht noch einmal
const AB_TAL_LIVE = new Set(['thunderclap']);
const abTal = (id, per) => (AB_TAL_LIVE.add(id), tal(id) ? [TALENTS[id].name, per * tal(id)] : null);
// Rang eines Talents, dessen Wirkung im Text steckt (z. B. Dauer, Anzahl) – ebenfalls aus der Talentliste des Tooltips nehmen
const abT = id => (AB_TAL_LIVE.add(id), tal(id));
const abTalMul = (id, per) => (AB_TAL_LIVE.add(id), tal(id) ? [TALENTS[id].name, 1 + per * tal(id)] : null);
// Faktor eines Heldentalents ab Rang II (bzw. einer Spezialisierung), sonst nichts
const abTal2 = (id, f) => (tal(id) >= 2 ? [TALENTS[id].name, f] : null);
const abSpec = (p, id, f) => (p.spec === id && SPECS[id] ? [SPECS[id].name, f] : null);

// id → p => [Text, ...Werte]; jeder Wert erscheint mit Shift als Zeile des Rechenwegs
const ABILITY_LIVE = {
  missiles: p => { const a = abVal([3, 5], [abBoth(p, 2)], [abTalMul('m_missiles', 0.12)]), n = 3 + abT('barrage'); return [T`${n} Geschosse, je ${a} Arkanschaden. Fällt das Ziel, springen die übrigen auf den nächsten Gegner über.`, a]; },
  volley: p => { const a = abVal(abWpn(p, 0.8), [['', 2]]); return [abT('crippling') ? T`${a} Schaden am Ziel und allen Gegnern im Umkreis von 2 Feldern darum, verlangsamt sie 2 Runden.` : T`${a} Schaden am Ziel und allen Gegnern im Umkreis von 2 Feldern darum.`, a]; },
  heroic: p => { const a = abVal(abWpn(p, 1.6), [['', 2]]); return [T`${a} Schaden.`, a]; },
  thunder: p => { const a = abVal(abWpn(p, 0.8)), r = 1 + tal('thunderclap'); return [r > 1 ? T`${a} Schaden an allen Gegnern im Umkreis von ${r} Feldern, verlangsamt sie 3 Runden.` : T`${a} Schaden an allen angrenzenden Gegnern, verlangsamt sie 3 Runden.`, a]; },
  fireball: p => {
    const a = abVal([4, 7], [abLvl(p), abSp(p), abTal('firepower', 2)]), b = abVal(2, [abLvl(p, 1 / 3, true), abTal('ignite', 1)]), c = abVal(3, [abTal('ignite', 2)]);
    return [T`${a} Feuerschaden, danach ${c} Runden lang ${b} Brandschaden pro Runde.`, a, b, c];
  },
  frostnova: p => { const a = abVal([2, 4], [abLvl(p, 0.5, true), abSp(p, 0.5, true)]), n = 3 + abT('frostgrip'); return [T`${a} Frostschaden an allen Gegnern im Umkreis von 2 Feldern, friert sie ${n} Runden lang ein. Direkter Schaden befreit sie.`, a]; },
  sinister: p => { const a = abVal(abWpn(p, 1.4), [['', 2]]); return [T`${a} Schaden. Erzeugt 1 Combopunkt.`, a]; },
  evis: p => {
    const per = abVal(4, [abLvl(p)]), five = abVal(abWpn(p), [[T('5 Combopunkte'), 5 * (4 + p.level)]], [abTalMul('ruthless', 0.15)]);
    const h = Math.round(p.maxHp * 0.05);   // Genesung
    return [T`Finishing-Move: Waffenschaden + ${per} je Combopunkt – mit 5 Punkten ${five} Schaden. Genesung: heilt Euch um ${h} Gesundheit je Combopunkt.`, per, five];
  },
  arcane: p => { const a = abVal(abWpn(p, 1.2), [['', 3], abTal('marksman', 2)]); return [T`${a} Arkanschaden.`, a]; },
  concussive: p => {
    const a = abVal(abWpn(p, abT('hu_loose') ? 2.5 : 0.5), [['', 1]]);   // Lockerer Schuss
    return [abT('concuss2') ? T`${a} Schaden, verlangsamt das Ziel 4 Runden und betäubt es 1 Runde.` : T`${a} Schaden, verlangsamt das Ziel 4 Runden.`, a];
  },
  mend: () => {
    const pet = RUN && RUN.pet;
    if (!pet || pet.hp <= 0) return null;
    const a = abVal({ v: [pet.maxHp * 0.5, pet.maxHp * 0.5], label: `${T('Gesundheit des Begleittiers')} ${pet.maxHp} × 50%` });
    return [T`Ruft Euer Begleittier herbei, falls es gefallen ist – sonst wird es um ${a} Gesundheit geheilt.`, a];
  },
  swp: p => {
    const n = 6 + 2 * abT('painbringer'), a = abVal(2, [abBoth(p, 2), abTal('swp2', 1)], [abTalMul('h_shadowform', 0.2)]), all = abVal(a.lo * n, [], []);
    return [T`${n} Runden lang ${a} Schattenschaden pro Runde (insgesamt ${all}).`, a];
  },
  flash: p => { const a = abVal(10, [abLvl(p, 3), abSp(p, 1.5), abTal('blessed', 5)], [abTal2('h_prayer', 1.25)]); return [T`Heilt das verletzteste Ziel in 5 Feldern (auch Euch) um ${a} Gesundheit.`, a]; },
  pws: p => { const a = abVal(12, [abLvl(p, 2), abSp(p, 1.5), abTal('shield2', 6)], [abTalMul('pr_shield', 0.1), abSpec(p, 'disc', 1.4), abTal2('h_barrier', 1.25)]); return [T`Ein Schild um das verletzteste Ziel in 5 Feldern (auch Euch) absorbiert 10 Runden lang ${a} Schaden.`, a]; },
  crusader: p => { const a = abVal(abWpn(p, 1.4), [['', 2], abSp(p, 0.5), abTal('zeal', 2)]); return [T`${a} Schaden.`, a]; },
  consecrate: p => {
    const avg = (p.atk[0] + p.atk[1]) / 2;
    const a = abVal({ v: [avg * 0.4, avg * 0.4], label: `${T('Waffe Ø')} ${fmtV(avg)} × 40%` }, [abSp(p, 0.4), ['', 1], abTal('hallowfire', 1)]);
    return [T`Weiht den Boden um Euch (3×3 Felder) für 5 Runden: Gegner darauf erleiden pro Runde ${a} Heiligschaden.`, a];
  },
  holylight: p => { const a = abVal(12, [abLvl(p, 3), abSp(p)], [abTalMul('purity', 0.15), abSpec(p, 'holypal', 1.3)]); return [T`Heilt das verletzteste Ziel in 5 Feldern (auch Euch) um ${a} Gesundheit.`, a]; },
  corruption: p => {
    const a = abVal(2, [abBoth(p, 2), abTal('agony', 1)]), all = abVal(a.lo * 6);
    return [T`6 Runden lang ${a} Schattenschaden pro Runde (insgesamt ${all}).`, a];
  },
  shadowbolt: p => { const a = abVal([5, 8], [abLvl(p), abSp(p), abTal('bane', 2)]); return [T`${a} Schattenschaden.`, a]; },
  lifetap: p => {
    const pct = 0.15 - 0.03 * abT('bloodpact'), hp = abVal({ v: [Math.ceil(p.maxHp * pct), Math.ceil(p.maxHp * pct)], label: `${T('Max. Gesundheit')} ${p.maxHp} × ${Math.round(pct * 100)}%` });
    const mana = abVal({ v: [p.resMax * 0.35, p.resMax * 0.35], label: `${T('Max. Mana')} ${p.resMax} × 35%` }, [tal('darkpact') ? [TALENTS.darkpact.name, p.resMax * 0.1 * tal('darkpact')] : null]);
    return [T`Opfert ${hp} Gesundheit für ${mana} Mana.`, hp, mana];
  },
  wrathbolt: p => { const a = abVal([4, 7], [abLvl(p), abSp(p), abTal('moonkin', 2)]); return [T`${a} Naturschaden.`, a]; },
  moonfire: p => {
    const a = abVal(3, [abLvl(p, 0.5, true), abSp(p, 0.5)]), b = abVal(2, [abLvl(p, 0.5, true), abTal('starlight', 1)]), n = 4 + 2 * abT('moonglow') + (p.spec === 'balance' ? 2 : 0);
    return [T`${a} Arkanschaden, danach ${n} Runden lang ${b} pro Runde.`, a, b];
  },
  regrowth: p => {
    const a = abVal(8, [abLvl(p, 2), abSp(p, 0.5)], [abTalMul('nature', 0.15)]), b = abVal(3, [abLvl(p, 1 / 3, true), abTal('nature', 1)]);
    const n = 4 + (p.spec === 'resto' ? 2 : 0);   // Wildwuchs (Wiederherstellung)
    return [T`Heilt das verletzteste Ziel in 5 Feldern (auch Euch) um ${a} Gesundheit, danach ${n} Runden lang um ${b} pro Runde.`, a, b];
  },
  roots: () => [T`Hält das Ziel und alle angrenzenden Gegner ${3 + abT('thornvines')} Runden lang fest. Direkter Schaden befreit sie.`],
  shieldwall: () => [T`${4 + 2 * abT('unstoppable')} Runden lang −50% erlittener Schaden.` + (tal('unstoppable') ? ' ' + T('Heilt Euch um 20% Eurer max. Gesundheit.') : '')],
  charge: () => { const n = 1 + abT('charge2'), w = 25 + 10 * abT('ragebreak');
    return [n === 1 ? T`Stürmt auf das Ziel zu, betäubt es 1 Runde und erzeugt ${w} Wut.` : T`Stürmt auf das Ziel zu, betäubt es ${n} Runden und erzeugt ${w} Wut.`]; },
  lightning: p => { const a = abVal([5, 8], [abLvl(p), abSp(p), abTal('concussion', 3)]); return [T`${a} Naturschaden.`, a]; },
  searing: p => {
    const a = abVal(2, [abLvl(p, 0.5), abSp(p, 1 / 3), abTal('glowtotem', 2)]);
    return [T`Totem (${totemTurns(p, 'searing')} Runden): feuert pro Runde auf den nächsten Gegner im Umkreis von 4 Feldern: ${a} Feuerschaden.`, a];
  },
  healingstream: p => {
    const a = abVal(2, [abLvl(p, 1 / 3), abSp(p, 0.25)], [abTalMul('sh_stream', 0.2), abSpec(p, 'restosham', 1.5), abTal2('h_cloudburst', 1.5)]);
    return [T`Totem (${totemTurns(p, 'healingstream')} Runden): heilt Euch und Eure Begleiter im Umkreis von 3 Feldern pro Runde um ${a} Gesundheit.`, a];
  },
  earthbind: p => {
    const t = totemTurns(p, 'earthbind');
    return [T`Totem (${t} Runden): verlangsamt Gegner im Umkreis von 3 Feldern.`];
  },
  // Spezialisierungen
  mortal: p => { const a = abVal(abWpn(p, 2.2), [['', 4]]); return [T`${a} Schaden. Tödliche Wunden: halbiert 4 Runden lang die Heilung des Ziels.`, a]; },
  shieldslam: p => { const a = abVal(abWpn(p, 1.2), [abPart(T('Rüstung'), p.armor, 0.5)]); return [T`${a} Schaden, betäubt das Ziel 1 Runde.`, a]; },
  pyro: p => {
    const a = abVal([12, 18], [abLvl(p, 2), abSp(p, 1.5)]), b = abVal(3, [abLvl(p, 1 / 3, true)]);
    return [T`${a} Feuerschaden, danach 4 Runden lang ${b} Brandschaden pro Runde.`, a, b];
  },
  icelance: p => {
    const a = abVal([6, 9], [abLvl(p), abSp(p)]), x3 = abVal([6, 9], [abLvl(p), abSp(p)], [[T('bewegungsunfähig'), 3]]);
    return [T`${a} Frostschaden – ${x3} gegen bewegungsunfähige Ziele.`, a, x3];
  },
  mutilate: p => { const a = abVal(abWpn(p)); return [T`Zwei Stiche mit je ${a} Schaden. Erzeugt 2 Combopunkte.`, a]; },
  flurry: p => { const a = abVal(abWpn(p, 1.2)); return [T`${a} Schaden an allen angrenzenden Gegnern.`, a]; },
  wrath: () => {
    const pet = RUN && RUN.pet;
    if (!pet) return null;
    const a = abVal({ v: [pet.maxHp * 0.2, pet.maxHp * 0.2], label: `${T('Gesundheit des Begleittiers')} ${pet.maxHp} × 20%` });
    if (tal('h_primal')) return [T`Euer Begleittier wird um ${a} Gesundheit geheilt und verursacht 12 Runden lang 40% mehr Schaden. Ihr werdet um ${tal('h_primal') >= 2 ? 35 : 20}% Eurer max. Gesundheit geheilt.`, a];   // Urinstinkt
    return [T`Euer Begleittier wird um ${a} Gesundheit geheilt und verursacht 6 Runden lang 40% mehr Schaden.`, a];
  },
  aimed: p => { const a = abVal(abWpn(p, 2.5), [['', 5]]); return [T`${a} Schaden.`, a]; },
  renew: p => {
    const a = abVal(4, [abLvl(p, 0.5), abSp(p, 0.5)]), all = abVal(a.lo * 8);
    return [T`Heilt das verletzteste Ziel in 5 Feldern (auch Euch) 8 Runden lang um ${a} Gesundheit pro Runde (insgesamt ${all}).`, a];
  },
  mindblast: p => { const a = abVal([8, 12], [abLvl(p), abSp(p, 1.5)]); return [T`${a} Schattenschaden.`, a]; },
  verdict: p => {
    const a = abVal(abWpn(p, 2), [abSp(p)]), b = abVal(abWpn(p, 2), [abSp(p)], [['', 0.5]]);
    return [T`${a} Heiligschaden, Gegner neben dem Ziel erleiden ${b}. Heilt Euch um 30% des Schadens am Ziel.`, a, b];
  },
  avenger: p => { const a = abVal(abWpn(p, 1.5)); return [T`Der Schild springt vom Ziel auf bis zu 2 weitere Gegner: je ${a} Schaden.`, a]; },
  drain: p => {
    const h = tal('h_soulharvest'), a = abVal([6, 10], [abLvl(p), abSp(p)], h >= 2 ? [[TALENTS.h_soulharvest.name, 1.3]] : undefined);
    return h ? [T`${a} Schattenschaden. Heilt Euch um 150% des verursachten Schadens.`, a] : [T`${a} Schattenschaden. Heilt Euch um den verursachten Schaden.`, a];   // Seelenernte
  },
  chaosbolt: p => { const a = abVal([7, 10], [abLvl(p), abSp(p, 0.5)]); return [T`${a} Chaosschaden, trifft immer kritisch.`, a]; },
  maul: p => {
    const a = abVal(abWpn(p, 1.8), [abSp(p)]), b = abVal(2, [abLvl(p, 0.5, true)]);
    return [T`${a} Schaden, danach 4 Runden lang ${b} Blutungsschaden pro Runde. Erzeugt 1 Combopunkt.`, a, b];
  },
  claw: p => { const a = abVal(abWpn(p, 1.3)); return [T`${a} Schaden. Erzeugt 1 Combopunkt.`, a]; },
  bite: p => { const a = abVal(5, [abLvl(p)]), h = Math.round(p.maxHp * BITE_HEAL); return [T`Finishing-Move: Waffenschaden + ${a} je Combopunkt. Raubtierinstinkt: heilt Euch um ${h} Gesundheit je Combopunkt.`, a]; },
  chainlightning: p => {
    // Elementarfokus (Heldentalent): mehr Sprünge, weniger Abschwächung
    const f = tal('h_elemfocus'), n = [2, 4, 6][f], k = [0.8, 0.9, 1][f];
    const a = abVal([6, 10], [abLvl(p), abSp(p)]), b = abVal([6, 10], [abLvl(p), abSp(p)], [['', k]]), c = abVal([6, 10], [abLvl(p), abSp(p)], [['', k * k]]);
    return f ? [T`${a} Naturschaden, springt auf bis zu ${n} weitere Gegner in der Nähe (${b}, dann ${c} …).`, a, b, c] : [T`${a} Naturschaden, springt auf bis zu 2 weitere Gegner in der Nähe (${b}, dann ${c}).`, a, b, c];
  },
  stormstrike: p => { const a = abVal(abWpn(p, 1.2), [abSp(p, 0.5)]); return [T`Zwei Schläge mit je ${a} Schaden.`, a]; },
  rejuv: p => {
    const a = abVal(3, [abBoth(p, 3)]);
    return [T`Heilt Euch und Eure Begleiter im Umkreis von 5 Feldern 8 Runden lang um ${a} Gesundheit pro Runde.`, a];
  },
  bloodthirst: p => { const a = abVal(abWpn(p, 1.6)), h = Math.round(p.maxHp * 0.04); return [T`${a} Schaden, heilt Euch um ${h} Gesundheit.`, a]; },
  arcaneblast: p => {
    const n = (getEffect(p, 'arcanecharge') || {}).stacks || 0;
    const a = abVal([7, 11], [abLvl(p), abSp(p)], [n ? [T`${n}× Arkane Aufladung`, 1 + 0.2 * n] : null]);
    return [T`${a} Arkanschaden. Jede Arkane Aufladung (bis 4, hält 6 Runden) erhöht den Schaden um 20% und die Kosten um 15%.`, a];
  },
  shadowstrike: p => { const a = abVal(abWpn(p, 2)), b = abVal(abWpn(p, 3.5)); return [T`${a} Schaden, gegen Gegner, die Euch noch nicht bemerkt haben, ${b}. Erzeugt 2 Combopunkte.`, a, b]; },
  wildfire: p => {
    const a = abVal(abWpn(p, 1.2)), b = abVal(2, [abLvl(p, 1 / 3, true)]);
    return [T`${a} Schaden am Ziel und allen Gegnern neben ihm, danach 3 Runden lang ${b} Brandschaden pro Runde.`, a, b];
  },
  penance: p => { const a = abVal([4, 6], [abLvl(p, 0.5), abSp(p, 0.5)]); return [T`Drei Strahlen heiligen Lichts: je ${a} Heiligschaden.`, a]; },
  holyshock: p => { const a = abVal([8, 12], [abLvl(p), abSp(p)]); return [T`${a} Heiligschaden. Heilt Euch um den verursachten Schaden.`, a]; },
  handofguldan: p => {
    const a = abVal([7, 11], [abLvl(p), abSp(p)], [abTal2('h_implosion', 1.3)]);
    return [T`${a} Schattenflammenschaden am Ziel und allen Gegnern neben ihm. Euer Leerwandler verursacht 6 Runden lang 40% mehr Schaden.`, a];
  },
  starfire: p => {
    const a = abVal([12, 18], [abLvl(p, 1.5), abSp(p)]), b = abVal([12, 18], [abLvl(p, 1.5), abSp(p)], [[ABILITIES.moonfire.name, 1.5]]);
    return [T`${a} Arkanschaden, ${b} gegen Ziele mit Mondfeuer.`, a, b];
  },
  riptide: p => {
    const a = abVal(8, [abLvl(p), abSp(p)], [abTalMul('h_earthliving', 0.5)]), b = abVal(2, [abLvl(p, 1 / 3)]);
    return [T`Heilt das verletzteste Ziel in 5 Feldern (auch Euch) sofort um ${a} Gesundheit, danach 5 Runden lang um ${b} pro Runde.`, a, b];
  },
  mangle: p => { const a = abVal(abWpn(p, 1.3), [abSp(p)]); return [T`${a} Schaden. Erzeugt 15 Wut.`, a]; },
  swipe: p => { const a = abVal(abWpn(p, 0.9)); return [T`${a} Schaden an allen angrenzenden Gegnern.`, a]; },
  frenzied: p => { const h = Math.round(p.maxHp * 0.05 * (1 + 0.2 * abT('dr_frenzied'))); return [T`Heilt Euch 5 Runden lang um ${h} Gesundheit pro Runde.`]; },
};

// Nur der berechnete Text (z. B. auf Karten im Talentfenster) – ohne Held die Formel
function abilityLiveText(id, p = RUN && RUN.player) {
  const f = p && ABILITY_LIVE[id];
  let live = null;
  if (f) { try { live = f(p); } catch { live = null; } }
  return live ? live[0] : esc(ABILITIES[id].desc);
}

// Beschreibung für Tooltips: mit Held die berechneten Werte (Shift: Formel + Rechenweg), sonst die Formel
function abilityDescHtml(id, p = RUN && RUN.player) {
  const ab = ABILITIES[id], f = p && ABILITY_LIVE[id];
  let live = null;
  if (f) { try { live = f(p); } catch { live = null; } }
  if (!live) return `<div class="tt-desc">${esc(ab.desc)}</div>`;
  const [text, ...vals] = live;
  if (!vals.length) return `<div class="tt-desc">${text}</div>`;   // nichts zu berechnen – keine Shift-Ansicht
  return `<div class="tt-desc tt-live">${text}</div>` +
    `<div class="tt-calc"><div class="tt-desc">${esc(ab.desc)}</div>${vals.map(v => `<div class="tt-calc-line">${v.calc}</div>`).join('')}` +
    `<div class="tt-line muted">${T('Vor Rüstung, kritischen Treffern und sonstigen Modifikatoren')}</div></div>` +
    `<div class="tt-cx tt-live">${T('[⇧] Berechnung anzeigen')}</div>`;
}
