'use strict';
// Geräusche: kleine Synthesizer-Klänge über die Web-Audio-Schnittstelle – keine Dateien nötig.
// Abschaltbar in den Einstellungen (Settings.sound, Settings.volume). Der Browser erlaubt Ton erst nach der ersten Eingabe.

// Klänge: Folge von Tönen [Frequenz Hz, Dauer s, Wellenform, Lautstärke, Tonhöhe am Ende (optional)]
const SOUNDS = {
  hit:     [[180, 0.06, 'square', 0.25, 90]],
  crit:    [[260, 0.05, 'square', 0.3, 120], [520, 0.08, 'triangle', 0.25]],
  hurt:    [[120, 0.12, 'sawtooth', 0.3, 60]],
  loot:    [[660, 0.07, 'triangle', 0.25], [880, 0.09, 'triangle', 0.25]],
  level:   [[523, 0.1, 'triangle', 0.3], [659, 0.1, 'triangle', 0.3], [784, 0.18, 'triangle', 0.3]],
  quest:   [[587, 0.08, 'sine', 0.3], [880, 0.16, 'sine', 0.3]],
  boss:    [[110, 0.25, 'sawtooth', 0.35, 55], [220, 0.3, 'square', 0.25]],
  descend: [[392, 0.09, 'sine', 0.2, 300], [294, 0.14, 'sine', 0.2, 220]],
  trap:    [[900, 0.04, 'square', 0.25, 300], [200, 0.1, 'sawtooth', 0.25]],
  death:   [[220, 0.3, 'sine', 0.3, 110], [147, 0.5, 'sine', 0.3, 70]],
  victory: [[523, 0.12, 'triangle', 0.3], [659, 0.12, 'triangle', 0.3], [784, 0.12, 'triangle', 0.3], [1047, 0.35, 'triangle', 0.3]],
  // Heilung: weicher Aufstieg · Zauber: kurzes Flirren · Warnung: zwei tiefe Stöße (Boss holt aus)
  heal:    [[440, 0.08, 'sine', 0.18, 660], [660, 0.12, 'sine', 0.15, 880]],
  cast:    [[700, 0.05, 'triangle', 0.14, 1100], [1100, 0.07, 'sine', 0.1, 900]],
  warn:    [[160, 0.12, 'sawtooth', 0.3], [160, 0.16, 'sawtooth', 0.3, 120]],
  // Wertvolle Beute: episch funkelt, legendär klingt voll aus · Erfolg: kleine Fanfare
  epic:    [[784, 0.07, 'triangle', 0.25], [988, 0.07, 'triangle', 0.25], [1319, 0.16, 'triangle', 0.25]],
  legend:  [[523, 0.1, 'triangle', 0.3], [784, 0.1, 'triangle', 0.3], [1047, 0.1, 'triangle', 0.3], [1568, 0.4, 'sine', 0.25]],
  achv:    [[659, 0.09, 'square', 0.15], [880, 0.09, 'square', 0.15], [1319, 0.22, 'triangle', 0.22]],
  // Bosstod: tiefer Fall, dann ein heller Ton
  bossdeath: [[196, 0.3, 'sawtooth', 0.3, 65], [392, 0.15, 'triangle', 0.22], [784, 0.35, 'sine', 0.22]],
  // Münzen (Kauf, Verkauf, Gold) · kurzer Fehlerton · Quest-Abgabe (feierlicher als die Annahme) · Trank (Schluck)
  coin:    [[1320, 0.04, 'square', 0.12], [1760, 0.07, 'triangle', 0.14]],
  error:   [[220, 0.06, 'square', 0.12, 180]],
  turnin:  [[523, 0.08, 'triangle', 0.25], [784, 0.08, 'triangle', 0.25], [1047, 0.22, 'sine', 0.25]],
  potion:  [[300, 0.06, 'sine', 0.2, 500], [420, 0.08, 'sine', 0.18, 700]],
};

const Sound = {
  ctx: null,
  last: {},   // pro Klang: Zeit des letzten Abspielens (gegen Überlagerung bei vielen Treffern auf einmal)

  play(name) {
    if (!Settings.sound || !SOUNDS[name] || typeof AudioContext === 'undefined') return;
    const now = performance.now();
    if (now - (this.last[name] || 0) < 70) return;
    this.last[name] = now;
    try {
      this.ctx ||= new AudioContext();
      if (this.ctx.state === 'suspended') this.ctx.resume();
      let t = this.ctx.currentTime;
      for (const [freq, dur, type, vol, end] of SOUNDS[name]) {
        const o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(freq, t);
        if (end) o.frequency.exponentialRampToValueAtTime(end, t + dur);
        g.gain.setValueAtTime(vol * (Settings.volume ?? 0.5), t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g).connect(this.ctx.destination);
        o.start(t); o.stop(t + dur + 0.02);
        t += dur * 0.85;
      }
    } catch { /* ohne Ton weiterspielen */ }
  },
};

// Im Hintergrund-Tab ruht der Audio-Kontext, danach geht es weiter
document.addEventListener('visibilitychange', () => {
  const ctx = Sound.ctx;
  if (!ctx) return;
  if (document.hidden) ctx.suspend().catch(() => {}); else ctx.resume().catch(() => {});
});
