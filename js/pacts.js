'use strict';
// Pakte (Fluch und Segen): Nach jedem besiegten Boss wird beim Betreten der nächsten Ebene eine Wahl aus drei Pakten angeboten.
// Jeder Pakt hat einen Vorteil und einen Nachteil; ablehnen ist erlaubt. Jeder höchstens einmal je Abenteuer (p.pacts).
// apply: einmalig beim Annehmen (dauerhafte Werte) · alles andere wird im Code per pactOn(id) abgefragt.
const PACTS = {
  blood:     { name: 'Blutschwur', color: '#ff4040', good: '+15% Schaden.', bad: 'Heiltränke heilen 30% weniger.' },
  greed:     { name: 'Goldgier', color: '#ffd100', good: '+50% Gold und +10% Erfahrung.', bad: 'Händler und Dienste sind 25% teurer.', apply(p) { p.goldMult += 0.5; p.xpMult += 0.1; } },
  // Wissensdurst und Eisenhaut: dauerhafter Faktor auf die max. Gesundheit (p.hpPct, in refreshAttrs) – wächst mit
  wisdom:    { name: 'Wissensdurst', color: '#80b0ff', good: '+25% Erfahrung.', bad: '−10% max. Gesundheit.',
    apply(p) { p.xpMult += 0.25; p.hpPct = (p.hpPct || 0) - 0.1; } },
  shadow:    { name: 'Schattenschritt', color: '#a080d0', good: '+10% Ausweichen.', bad: '−1 Sichtweite.', apply(p) { p.dodge += 0.1; } },
  frenzy:    { name: 'Ungeduld', color: '#ff8040', good: 'Abklingzeiten −1 Runde.', bad: 'Fähigkeiten kosten 20% mehr.' },
  vampire:   { name: 'Vampirhunger', color: '#c03050', good: '4% Eures direkten Schadens heilen Euch.', bad: 'Gesundheitsregeneration außerhalb des Kampfes halbiert.' },
  iron:      { name: 'Eisenhaut', color: '#c0c0c0', good: '+25% max. Gesundheit.', bad: '−5% Schaden.', apply(p) { p.hpPct = (p.hpPct || 0) + 0.25; } },
  storm:     { name: 'Sturmseele', color: '#80d0ff', good: '+15% kritische Trefferchance.', bad: '+3% erlittener Schaden.', apply(p) { p.crit += 0.15; } },   // Balance 2026-12-05: Nachteil +10% → +5% (BG0/DT1: −10 Punkte Siegquote), Krit +8% → +12% (R1: noch −8,5); 1.0.2: +15% / +3% (R3: noch −8)
  fortune:   { name: 'Glücksritter', color: '#1eff00', good: '+25% Chance auf bessere Truhen.', bad: 'Elite-Gegner haben 20% mehr Gesundheit.', apply(p) { p.luck = (p.luck || 0) + 1; } },
  // Ahnenruf: auch schon erhaltene Segen verdoppeln sich; ein Gefährte aus der Taverne geht (seine Ausrüstung kommt zurück)
  ancestors: { name: 'Ahnenruf', color: '#60e0ff', good: 'Schreinsegen wirken doppelt stark, auch erhaltene.', bad: 'Keine Gefährten aus der Taverne – ein vorhandener geht.',
    apply(p) {
      for (const b of p.blessings || []) { const B = BLESSINGS[b.id]; if (B) { B.apply(p, b.v); b.v *= 2; } }
      if (RUN.ally && RUN.ally.comp) dismissAlly(T('kehrt in die Taverne zurück.'));
    } },
};
const PACT_CHOICES = 3;

const pactOn = id => !!(RUN && RUN.player.pacts && RUN.player.pacts.includes(id));

// Schadens-Faktoren der Pakte – für dealDamage (verursacht bzw. erlitten)
const pactDealtMult = () => (pactOn('blood') ? 1.15 : 1) * (pactOn('iron') ? 0.95 : 1);
const pactTakenMult = () => (pactOn('storm') ? 1.03 : 1);

// Nach einem Boss: beim Betreten der nächsten Ebene drei noch nicht gewählte Pakte anbieten (RUN.pactOffer, gespeichert)
function offerPacts() {
  const r = RUN, p = r.player, pool = Object.keys(PACTS).filter(id => !(p.pacts || []).includes(id));
  if (!pool.length) return;
  const picks = [];
  while (picks.length < PACT_CHOICES && pool.length) picks.push(pool.splice(r.rng.int(0, pool.length - 1), 1)[0]);
  r.pactOffer = picks;
  picks.forEach(id => Codex.seePact(id));
  log(T('Ein Pakt wird Euch angeboten …'), 'epic');
}

// Pakt annehmen (id) oder ablehnen (null)
function takePact(id) {
  const r = RUN, p = r.player;
  if (!r.pactOffer) return;
  r.pactOffer = null;
  if (!id || !PACTS[id]) { log(T('Ihr lehnt den Pakt ab.'), 'info'); return; }
  const P = PACTS[id];
  (p.pacts ||= []).push(id);
  if (P.apply) { P.apply(p); refreshAttrs(p); }
  Codex.takePact(id);
  log(T`Pakt geschlossen: ${P.name} – ▲ ${P.good} ▼ ${P.bad}`, 'epic');
  chronicle(T`Pakt: ${P.name}`, P.color, 'pact');
  floater(p, P.name, P.color, true);
  Sound.play('quest');
  Meta.check();
}
