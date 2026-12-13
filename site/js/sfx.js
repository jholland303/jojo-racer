// Cartoon sound effects and a bouncy music loop, all made with Web Audio (no files to load).
// Soft timbres on purpose: marimba, bells, boings, whooshes, a toy horn. No harsh square waves.

let ac = null, master = null, sfxBus = null, musicBus = null, noiseBuf = null;
let musicOn = true;
try { musicOn = localStorage.getItem('jr-music') !== '0'; } catch {}

function ctx() {
  if (ac) { if (ac.state === 'suspended') ac.resume().catch(() => {}); return ac; }
  try {
    ac = new AudioContext();
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    master = ac.createGain(); master.gain.value = 0.9;
    master.connect(comp).connect(ac.destination);
    sfxBus = ac.createGain(); sfxBus.gain.value = 1; sfxBus.connect(master);
    musicBus = ac.createGain(); musicBus.gain.value = musicOn ? 0.55 : 0; musicBus.connect(master);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch { ac = null; }
  return ac;
}

// one voice: oscillator -> (filter) -> envelope
function tone(f, t, dur, o = {}) {
  const a = ac; if (!a) return;
  const osc = a.createOscillator(), g = a.createGain();
  osc.type = o.type || 'sine';
  osc.frequency.setValueAtTime(f, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide || dur));
  if (o.vib) { const l = a.createOscillator(), lg = a.createGain(); l.frequency.value = o.vibRate || 7; lg.gain.value = o.vib; l.connect(lg).connect(osc.frequency); l.start(t); l.stop(t + dur + 0.05); }
  const v = o.vol ?? 0.2, at = o.attack ?? 0.005;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(v, t + at);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let node = osc;
  if (o.lp) { const fl = a.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(o.lp, t); if (o.lpTo) fl.frequency.exponentialRampToValueAtTime(o.lpTo, t + dur); fl.Q.value = o.q || 1; node.connect(fl); node = fl; }
  node.connect(g).connect(o.bus || sfxBus);
  osc.start(t); osc.stop(t + dur + 0.02);
}
function noise(t, dur, o = {}) {
  const a = ac; if (!a) return;
  const s = a.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const fl = a.createBiquadFilter(); fl.type = o.ft || 'bandpass'; fl.Q.value = o.q || 1.2;
  fl.frequency.setValueAtTime(o.f || 1000, t);
  if (o.to) fl.frequency.exponentialRampToValueAtTime(o.to, t + dur);
  const g = a.createGain(), v = o.vol ?? 0.2;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(v, t + (o.attack ?? 0.01));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(fl).connect(g).connect(o.bus || sfxBus);
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}
// a wooden marimba note: fundamental + quick bright partial
function marimba(f, t, vol = 0.22, bus) {
  tone(f, t, 0.45, { vol, bus });
  tone(f * 4, t, 0.08, { vol: vol * 0.35, bus });
}
// a glassy bell
function bell(f, t, vol = 0.14, dur = 0.9) {
  tone(f, t, dur, { vol });
  tone(f * 2.76, t, dur * 0.5, { vol: vol * 0.4 });
  tone(f * 5.4, t, dur * 0.25, { vol: vol * 0.15 });
}
const N = (n) => 440 * 2 ** ((n - 69) / 12); // midi -> Hz

const S = {
  click() { if (!ctx()) return; const t = ac.currentTime; tone(900, t, 0.06, { vol: 0.12, to: 1400 }); },
  // phone said "ready": a happy pop, pitched per player
  ready(k = 0) { if (!ctx()) return; const t = ac.currentTime; tone(380 + k * 60, t, 0.14, { vol: 0.3, to: 1000 + k * 120, glide: 0.08 }); bell(N(84 + [0, 4, 7, 12][k % 4]), t + 0.06, 0.1, 0.5); },
  // countdown: marimba 3-2-1, then a toy car horn
  count() { if (!ctx()) return; const t = ac.currentTime; marimba(N(67), t, 0.3); marimba(N(79), t, 0.12); },
  go() {
    if (!ctx()) return; const t = ac.currentTime;
    for (const [d, f] of [[0, 1], [0.16, 1]]) { tone(N(72) * f, t + d, 0.14, { type: 'sawtooth', vol: 0.18, lp: 1800, attack: 0.01 }); tone(N(76) * f, t + d, 0.14, { type: 'sawtooth', vol: 0.14, lp: 1800, attack: 0.01 }); }
    [72, 76, 79, 84].forEach((n, i) => marimba(N(n), t + 0.34 + i * 0.07, 0.2));
    noise(t + 0.3, 0.6, { f: 800, to: 4000, vol: 0.12 });
  },
  // drove through a mystery brick: crunch + sparkle
  pickup() {
    if (!ctx()) return; const t = ac.currentTime;
    noise(t, 0.12, { f: 2500, q: 0.8, vol: 0.25 });
    [88, 91, 96].forEach((n, i) => bell(N(n), t + 0.03 + i * 0.05, 0.07, 0.4));
  },
  // the item roulette ticks
  tick(i = 0) { if (!ctx()) return; const t = ac.currentTime; tone(1200 + (i % 3) * 180, t, 0.05, { type: 'triangle', vol: 0.1 }); },
  // roulette stops: ta-da
  got(item) {
    if (!ctx()) return; const t = ac.currentTime;
    const up = item === 'star' ? [72, 76, 79, 84, 88] : item === 'rocket' ? [67, 71, 74, 79] : [72, 79, 84];
    up.forEach((n, i) => marimba(N(n), t + i * 0.06, 0.2));
    bell(N(up[up.length - 1] + 12), t + up.length * 0.06, 0.09, 0.8);
  },
  turbo() { if (!ctx()) return; const t = ac.currentTime; noise(t, 0.7, { f: 300, to: 5000, q: 2, vol: 0.3, attack: 0.05 }); tone(200, t, 0.6, { type: 'triangle', to: 900, vol: 0.15, vib: 20, vibRate: 30 }); },
  pad() { if (!ctx()) return; const t = ac.currentTime; noise(t, 0.4, { f: 600, to: 4000, q: 3, vol: 0.18 }); tone(500, t, 0.3, { to: 1300, vol: 0.08 }); },
  shield() { if (!ctx()) return; const t = ac.currentTime; for (let i = 0; i < 6; i++) bell(N(84 + [0, 4, 7, 11, 14, 19][i]), t + i * 0.045, 0.06, 0.6); tone(300, t, 0.5, { to: 600, vol: 0.08, vib: 15 }); },
  shieldPop() { if (!ctx()) return; const t = ac.currentTime; tone(1400, t, 0.15, { to: 300, vol: 0.2 }); noise(t, 0.12, { f: 3000, vol: 0.15 }); },
  star() {
    if (!ctx()) return; const t = ac.currentTime;
    [72, 76, 79, 84, 79, 84, 88, 91].forEach((n, i) => { marimba(N(n), t + i * 0.08, 0.17); if (i % 2) bell(N(n + 12), t + i * 0.08, 0.05, 0.3); });
  },
  brick() { if (!ctx()) return; const t = ac.currentTime; tone(520, t, 0.12, { to: 180, vol: 0.3 }); tone(160, t + 0.05, 0.12, { type: 'triangle', vol: 0.18 }); }, // plop
  rocket() { if (!ctx()) return; const t = ac.currentTime; noise(t, 0.9, { f: 400, to: 2500, q: 1.5, vol: 0.25 }); tone(300, t, 0.8, { to: 1600, vol: 0.12, vib: 25, vibRate: 9 }); }, // slide whistle up
  boom() { if (!ctx()) return; const t = ac.currentTime; noise(t, 0.5, { ft: 'lowpass', f: 1200, to: 150, vol: 0.4 }); tone(140, t, 0.4, { to: 50, vol: 0.3 }); },
  // got hit / spun out: cartoon "bwoing" falling down
  hit() {
    if (!ctx()) return; const t = ac.currentTime;
    tone(700, t, 0.7, { type: 'triangle', to: 120, vol: 0.28, vib: 40, vibRate: 11 });
    noise(t, 0.15, { f: 1500, vol: 0.2 });
  },
  bump() { if (!ctx()) return; const t = ac.currentTime; tone(240, t, 0.1, { type: 'triangle', to: 120, vol: 0.18 }); noise(t, 0.05, { f: 900, vol: 0.08 }); }, // bonk
  jump() { if (!ctx()) return; const t = ac.currentTime; tone(350, t, 0.35, { to: 1100, vol: 0.13, vib: 10 }); }, // whee
  land() { if (!ctx()) return; const t = ac.currentTime; tone(150, t, 0.35, { to: 90, vol: 0.2, vib: 35, vibRate: 14 }); }, // boing
  lap(final) {
    if (!ctx()) return; const t = ac.currentTime;
    (final ? [72, 74, 76, 79, 84, 84] : [79, 84]).forEach((n, i) => bell(N(n), t + i * 0.1, 0.12, 0.7));
  },
  finish() {
    if (!ctx()) return; const t = ac.currentTime;
    [72, 76, 79, 84, 79, 84].forEach((n, i) => marimba(N(n), t + i * 0.1, 0.22));
    tone(N(84), t + 0.6, 0.6, { type: 'sawtooth', vol: 0.1, lp: 2200, vib: 18, vibRate: 6 }); // party horn
    for (let i = 0; i < 10; i++) noise(t + 0.6 + Math.random() * 1.2, 0.18, { f: 1500 + Math.random() * 3000, vol: 0.08 }); // confetti pops / cheers
    noise(t + 0.5, 1.8, { f: 1100, q: 0.6, vol: 0.08, attack: 0.3 }); // crowd
  },
  fanfare() {
    if (!ctx()) return; const t = ac.currentTime;
    const mel = [[72, 0], [72, 0.15], [72, 0.3], [76, 0.45], [79, 0.75], [76, 1.0], [79, 1.15], [84, 1.4]];
    mel.forEach(([n, d]) => { marimba(N(n), t + d, 0.22); bell(N(n + 12), t + d, 0.04, 0.4); });
    [48, 55, 60].forEach((n) => tone(N(n), t + 1.4, 1.4, { type: 'triangle', vol: 0.12 }));
    for (let i = 0; i < 14; i++) noise(t + 1.3 + Math.random() * 1.5, 0.15, { f: 2000 + Math.random() * 3000, vol: 0.07 });
  },
};

// ---------- music: a happy marimba loop (I - vi - IV - V) ----------
const CHORDS = [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]];
const MEL = [[0, 2, 4, 2, 7, 4, 2, 0], [4, 2, 0, 2, 4, 4, 4, -1], [5, 4, 2, 4, 5, 7, 9, 7], [7, 5, 4, 2, 4, -1, 2, -1]];
const SCALE = [60, 62, 64, 65, 67, 69, 71, 72, 74, 76];
let musicTimer = null, mode = '', nextT = 0, step = 0;
function schedule() {
  if (!ac) return;
  const bpm = mode === 'race' ? 138 : 104, s8 = 60 / bpm / 2;
  while (nextT < ac.currentTime + 0.25) {
    const bar = Math.floor(step / 8) % 4, b8 = step % 8, ch = CHORDS[bar];
    if (b8 === 0 || b8 === 4) tone(N(ch[0] - 24), nextT, s8 * 1.8, { type: 'triangle', vol: 0.22, bus: musicBus });
    if (b8 === 6 && mode === 'race') tone(N(ch[0] - 12), nextT, s8 * 0.9, { type: 'triangle', vol: 0.14, bus: musicBus });
    if (b8 % 2 === 1) ch.forEach((n) => marimba(N(n), nextT, 0.045, musicBus));
    const m = MEL[bar][b8];
    if (m >= 0 && (mode === 'race' || b8 % 2 === 0)) marimba(N(SCALE[m] + 12), nextT, 0.08, musicBus);
    if (mode === 'race' && b8 % 2 === 0) noise(nextT, 0.04, { f: 7000, q: 0.7, vol: 0.03, bus: musicBus }); // shaker
    nextT += s8; step++;
  }
}
export function music(m) {
  if (m === mode) return;
  mode = m;
  if (!m) { clearInterval(musicTimer); musicTimer = null; return; }
  if (!ctx()) return;
  step = 0; nextT = ac.currentTime + 0.1;
  if (!musicTimer) musicTimer = setInterval(schedule, 60);
}
export function setMusic(on) {
  musicOn = on;
  try { localStorage.setItem('jr-music', on ? '1' : '0'); } catch {}
  if (ctx()) musicBus.gain.setTargetAtTime(on ? 0.55 : 0, ac.currentTime, 0.1);
}
export function musicIsOn() { return musicOn; }
export function unlockAudio() { ctx(); }
export const sfx = S;
