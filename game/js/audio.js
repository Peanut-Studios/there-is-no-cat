// There Is No Cat: all sound, made in code (no audio files). A small 1960s combo and a cat.
//
// Effects are little Web Audio graphs started at ctx.currentTime the moment play() is called.
// The combo (vibraphone, upright bass, clarinet, bassoon, brushes, finger snaps) is a sampler: its
// notes are rendered in JS into AudioBuffers once, a few milliseconds at a time after the first
// gesture, so a music note costs one buffer source and one gain.
//
//   effects, brush and gaze loops -> sfx bus ----------------------------\
//        \-> send -> small room reverb (idle when nothing rings)          +-> master -> soft clipper -> out
//   music decks (one per tune, cross-faded) -> duck -> music bus --------/
//
// There is no compressor on purpose: DynamicsCompressor looks ahead 6 ms and would delay every click.
// The same graph renders offline (renderOffline) so tools/audio_check.mjs can measure every sound.

const TAU = Math.PI * 2;
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, Number.isFinite(+x) ? +x : a));
let rnd = Math.random; // swapped for a seeded one in offline renders, so measurements repeat
const pick = (a) => a[Math.floor(rnd() * a.length)];
const vary = (amt) => 1 + (rnd() * 2 - 1) * amt;
function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let x = a; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
}
const hash = (s) => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
const clock = () => (typeof performance === 'undefined' ? Date.now() : performance.now());

// ---------------------------------------------------------------- sample rendering helpers

const SN = 4096; const SIN = new Float32Array(SN + 1); for (let i = 0; i <= SN; i++) SIN[i] = Math.sin((i / SN) * TAU);
function fsin(x) { let v = (x * SN) / TAU; v -= Math.floor(v / SN) * SN; const i = v | 0; return SIN[i] + (SIN[i + 1] - SIN[i]) * (v - i); }

// RBJ biquad, in place.
function biquad(d, type, f, q, rate) {
  const w = TAU * Math.min(f, rate * 0.45) / rate; const cw = Math.cos(w); const al = Math.sin(w) / (2 * q);
  let b0; let b1; let b2;
  if (type === 'lowpass') { b1 = 1 - cw; b0 = b1 / 2; b2 = b0; } else if (type === 'highpass') { b1 = -(1 + cw); b0 = (1 + cw) / 2; b2 = b0; } else { b0 = al;
    b1 = 0; b2 = -al; }
  const a0 = 1 + al; const a1 = -2 * cw / a0; const a2 = (1 - al) / a0; b0 /= a0; b1 /= a0; b2 /= a0;
  let x1 = 0; let x2 = 0; let y1 = 0; let y2 = 0;
  for (let i = 0; i < d.length; i++) { const x = d[i]; const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; d[i] = y; }
  return d;
}
function finish(d, rate, peak, fade = 0.1) {
  const n = Math.min(d.length, Math.floor(rate * fade)); for (let i = 0; i < n; i++) d[d.length - 1 - i] *= i / n;
  let m = 1e-9; for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i]));
  for (let i = 0; i < d.length; i++) d[i] *= peak / m;
  return d;
}
// A small damped-comb room baked into a sample (free at play time).
function room(d, rate, mix) {
  const out = new Float32Array(d.length);
  for (const [sec, fb] of [[0.0297, 0.68], [0.0371, 0.66], [0.0437, 0.62]]) {
    const D = Math.floor(sec * rate); const line = new Float32Array(D); let j = 0; let lp = 0;
    for (let i = 0; i < d.length; i++) { const y = line[j]; lp += 0.35 * (y - lp); line[j] = d[i] + lp * fb; if (++j === D) j = 0; out[i] += y * 0.33; }
  }
  for (let i = 0; i < d.length; i++) d[i] += out[i] * mix;
  return d;
}
const noiseBuf = (n, r) => { const d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = r() * 2 - 1; return d; };

// ---------------------------------------------------------------- the combo (each note rendered once)

// Harmonic recipes: used for the sampled winds and for the owners' "voices".
const WAVES = {
  clarinet: [1, 0.05, 0.58, 0.06, 0.34, 0.07, 0.17, 0.06, 0.08, 0.04, 0.04],
  bassoon: [0.75, 1, 0.95, 0.62, 0.36, 0.3, 0.2, 0.14, 0.1, 0.07, 0.05],
  oboe: [0.5, 0.75, 1, 0.85, 0.6, 0.42, 0.34, 0.24, 0.17, 0.12, 0.08],
  trumpet: [0.45, 0.6, 0.75, 0.85, 1, 0.95, 0.8, 0.62, 0.48, 0.36, 0.27, 0.2, 0.14, 0.1],
  tuba: [0.8, 1, 0.8, 0.5, 0.32, 0.2, 0.12, 0.08, 0.05],
};
const TABLES = {};
function waveTable(name, harmonics) {
  const key = name + harmonics;
  if (!TABLES[key]) {
    const t = new Float32Array(1025);
    WAVES[name].slice(0, harmonics).forEach((a, h) => { for (let i = 0; i <= 1024; i++) t[i] += a * Math.sin((TAU * (h + 1) * i) / 1024 + h * h * 0.9); });
    TABLES[key] = t;
  }
  return TABLES[key];
}
// Vibraphone: a soft mallet, the bar's double octave, and the motor's slow tremolo.
function renderVib(m, rate, r) {
  const f = mtof(m); const n = Math.floor(rate * 2.2); const d = new Float32Array(n);
  const tau = 0.85 * Math.min(1.3, (440 / f) ** 0.35); const k1 = Math.exp(-1 / (tau * rate)); const k4 = Math.exp(-9 / rate); const k10 = Math.exp(-45 / rate);
  const w = (TAU * f) / rate; const hi = f * 10 < rate * 0.45; const four = f * 4 < rate * 0.45;
  let e1 = 1; let e4 = 1; let e10 = 1;
  for (let i = 0; i < n; i++) {
    const p = i * w; const trem = 1 - 0.16 * (1 - fsin((i * TAU * 5.2) / rate + 1.6));
    let x = fsin(p) * e1 * trem + (four ? 0.2 * fsin(4 * p) * e4 : 0) + (hi ? 0.08 * fsin(9.9 * p) * e10 : 0);
    if (i < rate * 0.006) x += (r() * 2 - 1) * 0.1 * (1 - i / (rate * 0.006));
    if (i < rate * 0.0015) x *= i / (rate * 0.0015);
    d[i] = x; e1 *= k1; e4 *= k4; e10 *= k10;
  }
  return finish(room(d, rate, 0.2), rate, 0.6, 0.3);
}
// Upright bass, plucked: harmonics that die at their own speed, a finger thump, a hint of pitch drop.
function renderBass(m, rate, r) {
  const f = mtof(m); const n = Math.floor(rate * 1.5); const d = new Float32Array(n);
  const H = 7; const env = []; const k = [];
  for (let h = 0; h < H; h++) { env.push([0.8, 1, 0.62, 0.4, 0.26, 0.16, 0.1][h]); k.push(Math.exp(-(1.7 + h * 1.5) / rate)); }
  let p = 0;
  for (let i = 0; i < n; i++) {
    let x = 0; for (let h = 0; h < H; h++) { x += env[h] * fsin(p * (h + 1)); env[h] *= k[h]; }
    if (i < rate * 0.02) x += (r() * 2 - 1) * 0.5 * (1 - i / (rate * 0.02));
    if (i < rate * 0.002) x *= i / (rate * 0.002);
    d[i] = x; p += ((TAU * f) / rate) * (1 + 0.012 * Math.exp((-i / rate) * 30));
  }
  return finish(room(biquad(d, 'lowpass', 1500, 0.6, rate), rate, 0.1), rate, 0.75, 0.2);
}
// Clarinet and bassoon: one wave cycle, a tongued start with a little breath, late shy vibrato.
function renderWind(name, m, rate, r) {
  const f = mtof(m); const n = Math.floor(rate * 2.4); const d = new Float32Array(n);
  const table = waveTable(name, Math.max(1, Math.min(14, Math.floor((rate * 0.42) / f))));
  let p = 0; let br = 0; const att = name === 'bassoon' ? 0.012 : 0.022;
  for (let i = 0; i < n; i++) {
    const t = i / rate; const vd = t < 0.35 ? 0 : Math.min(1, (t - 0.35) / 0.4) * 0.005;
    p += (f / rate) * (1 + vd * fsin(TAU * 5 * t) - 0.02 * Math.exp(-t * 70)); if (p >= 1) p -= 1;
    const x = p * 1024; const j = x | 0; br += 0.2 * ((r() * 2 - 1) - br);
    d[i] = (table[j] + (table[j + 1] - table[j]) * (x - j) + br * (0.1 + 0.5 * Math.exp(-t * 60))) * Math.min(1, t / att) * (0.82 + 0.18 * Math.exp(-t * 6));
  }
  return finish(room(biquad(d, 'lowpass', name === 'bassoon' ? 1900 : 2800, 0.6, rate), rate, 0.22), rate, 0.5, 0.25);
}
// Brushes, hat, snaps and the heartbeat: noise and a body, each with its own envelope.
const DRUMS = {
  swish: (rate, r) => shapeNoise(rate, r, 0.42, [['highpass', 1500, 0.6], ['lowpass', 6500, 0.6]], (t) => Math.min(1, t / 0.01) * (0.35 + 0.65 * Math.sin(Math.min(1, t / 0.4) * Math.PI))),
  tap: (rate, r) => shapeNoise(rate, r, 0.3, [['bandpass', 2700, 0.5]], (t) => Math.exp(-t * 17), (t) => 0.22 * fsin(TAU * 195 * t) * Math.exp(-t * 26)),
  ride: (rate, r) => shapeNoise(rate, r, 0.7, [['highpass', 4800, 0.8]], (t) => 0.8 * Math.exp(-t * 7) + Math.exp(-t * 60), (t) => 0.05 * (fsin(TAU * 3170 * t) + fsin(TAU * 4330 * t)) * Math.exp(-t * 6)),
  hat: (rate, r) => shapeNoise(rate, r, 0.12, [['highpass', 5800, 0.8]], (t) => Math.exp(-t * 48)),
  snap: (rate, r) => room(shapeNoise(rate, r, 0.35, [['bandpass', 2100, 1.6]], (t) => Math.exp(-t * 300) * 0.5 + (t > 0.011 ? Math.exp(-(t - 0.011) * 75) : 0)), rate, 0.35),
  heart: (rate) => { // a soft chest thump, with enough overtone to be heard on a laptop
    const d = new Float32Array(Math.floor(rate * 0.4)); let p = 0;
    for (let i = 0; i < d.length; i++) { const t = i / rate; p += (TAU * (56 + 40 * Math.exp(-t * 35))) / rate;
      d[i] = Math.tanh(2.2 * fsin(p) * Math.exp(-t * 11)) * Math.min(1, t / 0.004); }
    return biquad(d, 'lowpass', 420, 0.7, rate);
  },
};
function shapeNoise(rate, r, len, filters, env, body) {
  const d = noiseBuf(Math.floor(rate * len), r); for (const [type, f, q] of filters) biquad(d, type, f, q, rate);
  for (let i = 0; i < d.length; i++) { const t = i / rate; d[i] = d[i] * env(t) + (body ? body(t) : 0); }
  return d;
}
// Dry bristles on paper: noise broken into irregular little scratches, looped.
function renderBristle(rate, r) {
  const F = Math.floor(rate * 0.1); const L = Math.floor(rate * 1.7); const d = noiseBuf(L + F, r); let a = 0.6; let goal = 0.6;
  for (let i = 0; i < d.length; i++) { if (r() < 170 / rate) goal = 0.25 + r() * r() * 1.2; a += (goal - a) * 0.012; d[i] *= a; }
  biquad(d, 'highpass', 500, 0.7, rate); biquad(d, 'lowpass', 7000, 0.7, rate);
  const out = d.slice(0, L); for (let i = 0; i < F; i++) { const x = i / F; out[i] = d[i] * Math.sqrt(x) + d[L + i] * Math.sqrt(1 - x); }
  return finish(out, rate, 0.8, 0);
}
function renderImpulse(rate, r) { // a carpeted room, 0.9 s
  return [0, 1].map(() => {
    const d = new Float32Array(Math.floor(rate * 0.9)); let lp = 0;
    for (let i = Math.floor(rate * 0.008); i < d.length; i++) { const x = i / d.length; lp += (0.5 - 0.4 * x) * ((r() * 2 - 1) - lp);
      d[i] = lp * (1 - x) ** 2 * Math.exp(-x * 4); }
    return d;
  });
}

// Lowest and highest sampled note per instrument; the player folds notes into this range.
const RANGE = { vib: [54, 90], bass: [27, 51], clar: [51, 84], bsn: [36, 66] };
const RENDER = {
  vib: renderVib, bass: renderBass, clar: (m, rate, r) => renderWind('clarinet', m, rate, r), bsn: (m, rate, r) => renderWind('bassoon', m, rate, r),
};
// Every buffer, one set per sample rate. `warm` renders the whole combo in small slices.
class Bank {
  constructor(rate) { this.rate = rate; this.lo = rate >= 44100 ? rate / 2 : rate; this.items = new Map(); this.ready = false; this.slowest = 0; }
  make(key, fn, rate) {
    let b = this.items.get(key); if (b) return b;
    const t0 = clock(); let chans = fn(rate, seeded(hash(key))); if (!Array.isArray(chans)) chans = [chans];
    b = new AudioBuffer({ numberOfChannels: chans.length, length: chans[0].length, sampleRate: rate });
    chans.forEach((d, c) => b.copyToChannel(d, c));
    this.items.set(key, b); this.slowest = Math.max(this.slowest, clock() - t0);
    return b;
  }
  white() { return this.make('white', (rate, r) => noiseBuf(rate, r), this.rate); }
  bristle() { return this.make('bristle', renderBristle, this.lo); }
  impulse() { return this.make('impulse', renderImpulse, this.rate); }
  drum(name) { return this.make(name, (rate, r) => finish(DRUMS[name](rate, r), rate, 0.7, 0.03), this.lo); }
  note(kind, m) { // sampled every 3 semitones, bent by at most one
    const [a, b] = RANGE[kind]; while (m < a) m += 12; while (m > b) m -= 12;
    const base = 3 * Math.round(m / 3);
    return { buf: this.make(kind + base, (rate, r) => RENDER[kind](base, rate, r), this.lo), rate: 2 ** ((m - base) / 12) };
  }
  warm(done) {
    if (this.ready) { done(); return; }
    const jobs = [() => this.bristle(), ...Object.keys(DRUMS).map((n) => () => this.drum(n))];
    for (const kind of ['bass', 'vib', 'clar', 'bsn']) for (let m = RANGE[kind][0]; m <= RANGE[kind][1]; m += 3) jobs.push(() => this.note(kind, m));
    jobs.unshift(() => { for (let i = 0; i < 4; i++) renderWind('clarinet', 60 + i, 4000, seeded(i)); }); // tiny ones first, so the JIT is warm: real ones take ~5 ms
    const step = () => {
      const t0 = clock(); do jobs.shift()(); while (jobs.length && clock() - t0 < 1.5);
      if (jobs.length) setTimeout(step, 4); else { this.ready = true; done(); }
    };
    setTimeout(step, 30);
  }
}
const BANKS = new Map();
const bankFor = (rate) => { if (!BANKS.has(rate)) BANKS.set(rate, new Bank(rate)); return BANKS.get(rate); };

// ---------------------------------------------------------------- the mixing graph

const MUSIC_LEVEL = 0.78;
const curveOf = (v) => clamp(v) ** 1.5; // slider position -> gain

function buildGraph(ctx, live) {
  const g = { ctx, bank: bankFor(ctx.sampleRate), waves: {} };
  const gain = (v, to) => { const n = ctx.createGain(); n.gain.value = v; n.connect(to); return n; };
  const clip = ctx.createWaveShaper(); const c = new Float32Array(2049); const a = 0.6; const top = 0.94; // linear to 0.6, then rounds off below 0.94
  for (let i = 0; i < c.length; i++) { const x = i / 1024 - 1; const ax = Math.abs(x) * 2;
    c[i] = Math.sign(x) * (ax < a ? ax : a + (top - a) * Math.tanh((ax - a) / (top - a))); }
  clip.curve = c; clip.connect(ctx.destination); g.master = gain(1, gain(0.5, clip)); // halved, so the curve covers -2..2
  g.sfx = gain(1, g.master); g.music = gain(MUSIC_LEVEL, g.master); g.duck = gain(1, g.music);
  const conv = ctx.createConvolver(); const wet = gain(0.9, g.sfx); conv.connect(wet); g.rev = gain(1, conv);
  g.setReverb = () => { if (!conv.buffer) conv.buffer = g.bank.impulse(); };
  if (!live) g.setReverb();
  g.wave = (name) => { // a wind instrument as an oscillator shape
    if (!g.waves[name]) {
      const h = WAVES[name]; const re = new Float32Array(h.length + 1); const im = new Float32Array(h.length + 1);
      h.forEach((v, i) => { re[i + 1] = v * Math.sin(i * i * 0.9); im[i + 1] = v * Math.cos(i * i * 0.9); });
      g.waves[name] = ctx.createPeriodicWave(re, im);
    }
    return g.waves[name];
  };
  return g;
}

// ---------------------------------------------------------------- effect voice kit

// One Kit per played sound. When its last source ends, the whole little graph is let go.
class Kit {
  constructor(g, level) {
    this.g = g; this.c = g.ctx; this.last = null; this.endT = 0;
    this.dry = this.gain(level); this.dry.connect(g.sfx); this.wet = this.gain(level); this.wet.connect(g.rev);
  }
  gain(v = 0) { const n = this.c.createGain(); n.gain.value = v; return n; }
  filt(type, f, q = 0.7) { const n = this.c.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; }
  run(src, t, end, offset) { if (offset === undefined) src.start(t); else src.start(t, offset); src.stop(end); if (end > this.endT) { this.endT = end;
      this.last = src; } return src; }
  done() { if (this.last) this.last.onended = () => { this.dry.disconnect(); this.wet.disconnect(); }; }
  osc(type, t, end) { const o = this.c.createOscillator(); if (WAVES[type]) o.setPeriodicWave(this.g.wave(type)); else o.type = type; return this.run(o, t, end); }
  out(node, { pan = 0, rev = 0.15 } = {}) {
    let n = node; if (pan) { n = this.c.createStereoPanner(); n.pan.value = clamp(pan, -1, 1); node.connect(n); }
    n.connect(this.dry); if (rev) { const s = this.gain(rev); n.connect(s); s.connect(this.wet); }
  }
  // Ramps a parameter through [fraction of len, value] points.
  curve(param, t, len, pts, mul = 1) { pts.forEach(([x, v], i) => { if (i) param.linearRampToValueAtTime(v * mul, t + x * len);
      else param.setValueAtTime(v * mul, t); }); }
  // g0: jump to this part of the level at once, then swell (for breaths: audible at the first moment).
  env(p, t, { a = 0.003, hold = 0, d = 0.2, g = 0.3, g0 = 0 }) {
    p.setValueAtTime(0, t); if (g0) p.linearRampToValueAtTime(g * g0, t + 0.006);
    p.linearRampToValueAtTime(g, t + a); if (hold) p.setValueAtTime(g, t + a + hold);
    p.exponentialRampToValueAtTime(g * 0.005, t + a + hold + d); p.linearRampToValueAtTime(0, t + a + hold + d + 0.02);
    return t + a + hold + d + 0.02;
  }
  lfo(param, t, end, rate, depth, type = 'sine') { const o = this.osc(type, t, end); o.frequency.value = rate; const d = this.gain(depth); o.connect(d);
    d.connect(param); return d; }
  // One note. f2 + glide: slide; vib: depth as a ratio; lp: lowpass.
  tone(t, f, o = {}) {
    const amp = this.gain(); const end = this.env(amp.gain, t, o) + 0.03; const s = this.osc(o.type || 'sine', t, end);
    s.frequency.setValueAtTime(f, t); if (o.f2) s.frequency.exponentialRampToValueAtTime(o.f2, t + (o.glide || 0.05));
    if (o.vib) this.lfo(s.frequency, t, end, o.vibRate || 6, f * o.vib);
    let n = s; if (o.lp) { n = this.filt('lowpass', o.lp, o.q); s.connect(n); }
    n.connect(amp); this.out(amp, o);
  }
  noise(t, o = {}) {
    const amp = this.gain(); const end = this.env(amp.gain, t, o) + 0.03; const s = this.c.createBufferSource(); s.buffer = this.g.bank.white(); s.loop = true;
    const f = this.filt(o.type || 'bandpass', o.f || 2000, o.q ?? 1); f.frequency.setValueAtTime(o.f || 2000, t);
    if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + (o.glide || 0.1));
    if (o.flutter) { const am = this.gain(0.6); this.lfo(am.gain, t, end, o.flutter, 0.4); s.connect(am); am.connect(f); } else s.connect(f);
    f.connect(amp); this.out(amp, o); this.run(s, t, end, rnd() * 0.9);
  }
  // Vibraphone, played live: bar, double octave, mallet.
  vib(t, m, { g = 0.3, d = 0.7, rev = 0.3, pan = 0 } = {}) {
    const f = mtof(m); d *= 1.5; this.tone(t, f, { g, d, a: 0.002, rev, pan }); this.tone(t, f * 4, { g: g * 0.18, d: d * 0.25, a: 0.001, rev, pan });
    this.noise(t, { f: 2500, q: 0.8, a: 0.001, d: 0.012, g: g * 0.3, rev: 0, pan });
  }
  knock(t, { p = 1, g = 1 } = {}) { // wood
    this.tone(t, 210 * p, { f2: 110 * p, glide: 0.05, a: 0.001, d: 0.13, g: 0.7 * g }); this.tone(t, 540 * p, { type: 'triangle', a: 0.001, d: 0.05, g: 0.28 * g });
    this.noise(t, { f: 950 * p, q: 2, a: 0.001, d: 0.04, g: 0.45 * g });
  }
  bubble(t, f, g = 0.4, pan = 0) { this.tone(t, f, { f2: f * 2.3, glide: 0.07, a: 0.003, d: 0.08, g, rev: 0.2, pan }); }
  // A dry hinge: a slow buzz through two wooden resonances.
  creak(t, len, pts, { f = 60, fc = 850, g = 0.5 } = {}) {
    const end = t + len + 0.05; const s = this.osc('sawtooth', t, end); this.curve(s.frequency, t, len, pts, f);
    this.lfo(s.frequency, t, end, 13, f * 0.12, 'triangle');
    const amp = this.gain(); this.curve(amp.gain, t, len, [[0, 0], [0.02, 0.6], [0.3, 1], [0.55, 0.55], [0.8, 0.9], [1, 0]], g);
    for (const [mul, q, v] of [[1, 7, 1], [2.1, 9, 0.7], [3.4, 8, 0.3]]) { const b = this.filt('bandpass', fc * mul, q);
      this.curve(b.frequency, t, len, [[0, 0.85], [0.5, 1.15], [1, 0.95]], fc * mul); const w = this.gain(v); s.connect(b); b.connect(w); w.connect(amp); }
    this.out(amp, { rev: 0.3 });
  }
  // A cat's throat: a buzz through mouth shapes that open and close ("m-ia-ow").
  cat(t, { f = 520, len = 0.55, g = 0.8, size = 1, pitch = [[0, 0.8], [0.25, 1.15], [0.55, 1.05], [1, 0.7]], open = 1, vib = 0.012, rough = 0, pan = 0, rev = 0.2 } = {}) {
    const end = t + len + 0.08; const s = this.osc('sawtooth', t, end); this.curve(s.frequency, t, len, pitch, f); this.lfo(s.frequency, t, end, 7, f * vib);
    const am = this.gain(1 - rough / 2); if (rough) this.lfo(am.gain, t, end, 47, rough / 2, 'triangle'); s.connect(am);
    const amp = this.gain(); this.curve(amp.gain, t, len, [[0, 0], [0.01, 0.4], [0.2, 1], [0.6, 0.85], [1, 0]], g);
    for (const [pts, q, v] of [
      [[[0, 380], [0.22, 700 + 400 * open], [0.55, 900], [1, 430]], 3, 1],
      [[[0, 1100], [0.22, 2350], [0.55, 1750], [1, 850]], 5, 0.8], [[[0, 3000], [1, 3400]], 6, 0.25],
    ]) { const b = this.filt('bandpass', 1000, q); this.curve(b.frequency, t, len, pts, size); const w = this.gain(v); am.connect(b); b.connect(w); w.connect(amp); }
    const low = this.filt('lowpass', 700); const lw = this.gain(0.25); am.connect(low); low.connect(lw); lw.connect(amp);
    this.out(amp, { pan, rev });
  }
  purr(t, len, g = 1) { // breath and throat, pulsed ~25 times a second
    const rate = 25 * vary(0.08); const end = t + len + 0.03; const pulse = this.gain(0.5); this.lfo(pulse.gain, t, end, rate, 0.5, 'triangle');
    const s = this.c.createBufferSource(); s.buffer = this.g.bank.white(); s.loop = true; this.run(s, t, end, rnd()); const bp = this.filt('bandpass', 300, 0.9);
    s.connect(bp); bp.connect(pulse);
    const hum = this.osc('triangle', t, end); hum.frequency.value = rate * 5; const hg = this.gain(0.3); hum.connect(hg); hg.connect(pulse);
    const amp = this.gain(); this.curve(amp.gain, t, len, [[0, 0], [0.01, 0.6], [0.2, 1], [0.48, 0.65], [0.6, 0.95], [0.8, 0.7], [1, 0]], g); pulse.connect(amp);
    this.out(amp, { rev: 0.05 });
  }
  // Somebody talking through an instrument. notes: [semitone, seconds, bend at the end, silence after].
  talk(t, who, notes, { g = 0.5, bright = 1, shake = 0 } = {}) {
    const w = WHO[who] || WHO.granny; g *= w.amp; const total = notes.reduce((s, n) => s + n[1] + (n[3] || 0), 0); const end = t + total + 0.15;
    const s = this.osc(w.wave, t, end); const lp = this.filt('lowpass', w.open, 1.2); const amp = this.gain(); this.lfo(s.detune, t, end, w.vib, 14 + shake * 90);
    let at = t; s.frequency.setValueAtTime(mtof(w.base + notes[0][0]) * 0.96, t); amp.gain.setValueAtTime(0, t);
    for (const [m, len, bend = 0, gap = 0] of notes) {
      const f = mtof(w.base + m); const e = at + len; // scoop up into the note, speak it, let it go
      s.frequency.linearRampToValueAtTime(f, at + 0.025); s.frequency.setValueAtTime(f, at + len * 0.5);
      s.frequency.linearRampToValueAtTime(f * 2 ** (bend / 12), e);
      amp.gain.linearRampToValueAtTime(g, at + 0.012); amp.gain.linearRampToValueAtTime(g * 0.85, at + len * 0.6);
      amp.gain.linearRampToValueAtTime(g * (gap ? 0 : 0.12), e + gap * 0.5);
      lp.frequency.setValueAtTime(w.closed * bright, at); lp.frequency.linearRampToValueAtTime(w.open * bright, at + Math.min(0.09, len * 0.4));
      lp.frequency.linearRampToValueAtTime(w.closed * bright, e);
      at = e + gap; if (gap) amp.gain.setValueAtTime(0, at);
    }
    amp.gain.linearRampToValueAtTime(0, end - 0.05); s.connect(lp);
    if (w.nose) { const b = this.filt('peaking', w.nose, 2.5); b.gain.value = 11; lp.connect(b); b.connect(amp); } else lp.connect(amp);
    this.out(amp, { rev: 0.22 });
  }
}

// The owners. base: middle of the voice (MIDI); closed/open: how far the "mouth" moves (Hz);
// amp: evens out how loud they speak.
const WHO = {
  granny: { wave: 'clarinet', base: 65, closed: 900, open: 2600, vib: 5.5, amp: 1 },
  bloom: { wave: 'bassoon', base: 46, closed: 500, open: 1500, vib: 4.5, amp: 0.86 },
  quill: { wave: 'oboe', base: 70, closed: 1300, open: 3600, vib: 6, nose: 1300, amp: 0.36 },
  oriel: { wave: 'trumpet', base: 62, closed: 550, open: 3200, vib: 5.8, nose: 1700, amp: 0.34 },
  otto: { wave: 'tuba', base: 41, closed: 330, open: 1000, vib: 4, amp: 0.86 },
};
const PHRASES = {
  hmm: [
    [[0, 0.17, 0, 0.05], [0, 0.1], [3, 0.12], [1, 0.42, -1]],
    [[3, 0.13], [0, 0.13, 0, 0.09], [-2, 0.13], [0, 0.4, 1]],
    [[0, 0.12], [-2, 0.12], [0, 0.12, 0, 0.12], [4, 0.13], [3, 0.36, -1]],
  ],
  ask: [
    [[0, 0.12], [2, 0.1], [0, 0.11], [4, 0.13], [7, 0.32, 3]],
    [[4, 0.12], [2, 0.11, 0, 0.06], [2, 0.1], [5, 0.12], [9, 0.3, 2]],
    [[0, 0.1], [0, 0.1], [5, 0.14, 0, 0.05], [3, 0.11], [5, 0.11], [8, 0.34, 2]],
  ],
  nothing: [
    [[7, 0.15], [5, 0.12], [4, 0.13, 0, 0.06], [2, 0.13], [0, 0.42, -1]],
    [[4, 0.12], [7, 0.16, 0, 0.05], [5, 0.12], [2, 0.12], [-1, 0.12], [0, 0.4]],
    [[9, 0.14], [7, 0.13], [4, 0.17, 0, 0.07], [0, 0.42, -1]],
  ],
  cat: [
    [[2, 0.07], [14, 0.36, -2, 0.05], [11, 0.09], [15, 0.4, -4]],
    [[7, 0.07, 0, 0.03], [7, 0.07, 0, 0.03], [16, 0.5, -5]],
    [[0, 0.06], [5, 0.06], [12, 0.3, 1, 0.05], [12, 0.08], [17, 0.38, -7]],
  ],
};
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16]; // pentatonic steps for sounds with an index
const CATS = [[520, 0.55, 1], [640, 0.42, 1.12], [400, 0.68, 0.88], [760, 0.3, 1.2], [470, 0.85, 0.95], [580, 0.36, 1.05], [340, 0.6, 0.8], [690, 0.62, 1.15]];
// pitch, length, head size
const idx = (o, n) => Math.abs(Math.floor(o.i || 0)) % n;

// ---------------------------------------------------------------- the effects
// level: gain into the mix, set with tools/audio_check.mjs so all effects are similarly loud.
// gap: shortest time between two of the same; duck: how long the music makes way.

const SOUNDS = {
  click: { level: 0.977, gap: 0.03, fn(k, t) {
    k.tone(t, 900 * vary(0.04), { f2: 560, glide: 0.03, a: 0.001, d: 0.07, g: 0.5, rev: 0.08 });
    k.tone(t, 320, { type: 'triangle', a: 0.001, d: 0.06, g: 0.4, rev: 0 }); k.noise(t, { f: 2200, q: 1.2, a: 0.001, d: 0.018, g: 0.3, rev: 0 }); } },
  hover: { level: 0.715, gap: 0.05, fn(k, t) {
    k.tone(t, 660 * vary(0.05), { a: 0.001, d: 0.05, g: 0.3, rev: 0 }); k.noise(t, { f: 2600, q: 1, a: 0.001, d: 0.012, g: 0.12, rev: 0 }); } },
  open: { level: 1.38, gap: 0.08, fn(k, t) { // a page turns: slide, flutter, settle
    k.noise(t, { f: 1300, f2: 4200, glide: 0.2, q: 0.8, a: 0.12, g0: 0.35, d: 0.14, g: 0.5, flutter: 31, pan: 0.2 });
    k.noise(t + 0.2, { f: 2600, f2: 900, glide: 0.09, q: 0.7, a: 0.004, d: 0.11, g: 0.6, pan: -0.2 });
    k.tone(t + 0.21, 170, { f2: 110, a: 0.002, d: 0.07, g: 0.25 }); } },
  close: { level: 0.696, gap: 0.08, fn(k, t) {
    k.noise(t, { f: 3400, f2: 1100, glide: 0.11, q: 0.8, a: 0.03, g0: 0.5, d: 0.09, g: 0.4, flutter: 34 });
    k.tone(t + 0.1, 190, { f2: 95, a: 0.002, d: 0.12, g: 0.6 }); k.noise(t + 0.1, { f: 900, q: 0.8, a: 0.001, d: 0.05, g: 0.4 }); } },
  place: { level: 0.629, gap: 0.06, fn(k, t) {
    [0, 0.045, 0.1].forEach((d, i) => { k.tone(t + d, (190 - i * 22) * vary(0.05), { f2: 95, glide: 0.06, a: 0.002, d: 0.1, g: 0.5 + i * 0.12, rev: 0.08 });
      k.noise(t + d, { type: 'lowpass', f: 1100, q: 0.6, a: 0.001, d: 0.045, g: 0.35, rev: 0.05 }); }); } },
  lift: { level: 1.16, gap: 0.06, fn(k, t) {
    k.tone(t, 230, { f2: 520, glide: 0.11, a: 0.003, d: 0.14, g: 0.45, type: 'triangle', lp: 1800 });
    k.noise(t, { f: 900, f2: 2400, glide: 0.1, q: 0.8, a: 0.004, d: 0.11, g: 0.25 });
    k.cat(t + 0.05, { f: 640 * vary(0.06), len: 0.16, g: 0.35, pitch: [[0, 0.85], [1, 1.25]] }); } },
  pose: { level: 0.751, gap: 0.05, fn(k, t) { // a rubbery stretch
    const f = 420 * vary(0.12); const end = t + 0.26; const s = k.osc('triangle', t, end);
    k.curve(s.frequency, t, 0.22, [[0, 1], [0.35, 1.25], [0.5, 1.2], [1, 2.05]], f); k.lfo(s.frequency, t, end, 38, f * 0.09, 'triangle');
    const b = k.filt('bandpass', 1300, 1.2); const amp = k.gain(); k.curve(amp.gain, t, 0.24, [[0, 0], [0.02, 0.8], [0.7, 1], [1, 0]], 0.9); s.connect(b);
    b.connect(amp); k.out(amp, { rev: 0.12 }); k.tone(t, f / 2, { f2: f, glide: 0.2, a: 0.003, d: 0.2, g: 0.2, type: 'triangle' }); } },
  dip: { level: 0.902, gap: 0.04, fn(k, t, o) {
    const p = 2 ** (SCALE[idx(o, 8)] / 12); k.bubble(t, 330 * p, 0.6); k.noise(t, { f: 1500 * p, f2: 700, glide: 0.06, q: 1, a: 0.001, d: 0.05, g: 0.35 });
    k.bubble(t + 0.075, 520 * p, 0.3, 0.2); } },
  dunk: { level: 0.465, gap: 0.15, fn(k, t) {
    k.tone(t, 240, { f2: 70, glide: 0.12, a: 0.002, d: 0.2, g: 0.8 });
    k.noise(t, { type: 'lowpass', f: 5200, f2: 700, glide: 0.45, q: 0.6, a: 0.003, d: 0.5, g: 0.75, rev: 0.3 });
    for (let i = 0; i < 8; i++) k.bubble(t + 0.09 + i * 0.055 * vary(0.3), 260 + rnd() * 600, 0.32 - i * 0.025, rnd() - 0.5); } },
  stamp: { level: 0.625, gap: 0.05, fn(k, t) {
    k.tone(t, 165, { f2: 68, glide: 0.07, a: 0.001, d: 0.16, g: 0.9, rev: 0.1 });
    k.noise(t, { type: 'lowpass', f: 1400, q: 0.7, a: 0.001, d: 0.05, g: 0.6, rev: 0.05 });
    k.noise(t + 0.1, { f: 2300, f2: 3300, glide: 0.04, q: 2, a: 0.004, d: 0.045, g: 0.16 }); } },
  wash: { level: 1.67, gap: 0.12, fn(k, t) {
    [[0, 1100, 2100, -0.3], [0.16, 2100, 1000, 0.3]].forEach(([d, f, f2, pan]) => k.noise(t + d, { f, f2, glide: 0.15, q: 0.9, a: 0.06, g0: 0.4, d: 0.12, g: 0.6, flutter: 24, pan }));
    k.bubble(t + 0.2, 480, 0.2); } },
  deny: { level: 0.597, gap: 0.12, fn(k, t) {
    k.talk(t, 'bloom', [[7, 0.1, 0, 0.035], [2, 0.2, -1]], { g: 0.5 }); k.tone(t, 150, { type: 'triangle', a: 0.002, d: 0.08, g: 0.35, rev: 0 }); } },
  peek: { level: 0.842, gap: 0.1, fn(k, t) {
    [[91, 0], [96, 0.045], [100, 0.09], [103, 0.135]].forEach(([m, d], i) => k.tone(t + d, mtof(m), { a: 0.002, d: 0.3 + i * 0.08, g: 0.24, rev: 0.45, pan: i * 0.2 - 0.3, vib: 0.004, vibRate: 9 }));
    k.noise(t, { type: 'highpass', f: 5000, q: 0.6, a: 0.002, d: 0.16, g: 0.12, rev: 0.3 }); } },
  ready: { level: 0.652, gap: 0.2, fn(k, t) {
    k.noise(t, { type: 'highpass', f: 3800, q: 0.8, a: 0.004, d: 0.1, g: 0.35 }); k.talk(t, 'oriel', [[3, 0.09, 0, 0.05], [8, 0.24]], { g: 0.5 });
    k.talk(t, 'oriel', [[-1, 0.09, 0, 0.05], [5, 0.24]], { g: 0.35 }); } },
  step: { level: 0.684, gap: 0.08, fn(k, t, o) { // near: louder, brighter, with the stair's own complaint
    const n = clamp(o.near ?? 0.7); const g = 0.45 + 0.75 * n;
    k.tone(t, 130 * vary(0.08), { f2: 62, glide: 0.07, a: 0.001, d: 0.17, g: 0.9 * g, rev: 0.35 - 0.2 * n });
    k.tone(t, 300 * vary(0.06), { f2: 210, type: 'triangle', a: 0.001, d: 0.07, g: 0.35 * g });
    k.noise(t, { type: 'lowpass', f: 500 + 1900 * n * n, q: 0.8, a: 0.001, d: 0.05, g: 0.65 * g });
    if (rnd() < 0.35 + 0.3 * n) k.creak(t + 0.09, 0.17, [[0, 1], [1, pick([1.4, 0.7])]], { f: 75 * vary(0.2), fc: 620, g: 0.35 * g }); } },
  door: { level: 1.37, gap: 0.3, duck: 1, fn(k, t) {
    k.knock(t, { p: 1.5, g: 0.5 }); k.noise(t, { f: 3000, q: 3, a: 0.001, d: 0.03, g: 0.4 });
    k.creak(t + 0.05, 1.05, [[0, 0.7], [0.3, 1.25], [0.5, 0.95], [0.75, 1.6], [1, 2.1]], { g: 0.8 }); } },
  doorclose: { level: 0.683, gap: 0.3, fn(k, t) {
    k.creak(t, 0.2, [[0, 1.6], [1, 0.9]], { g: 0.45 }); k.knock(t + 0.17, { p: 0.62, g: 1.2 });
    k.noise(t + 0.17, { type: 'lowpass', f: 1300, a: 0.001, d: 0.12, g: 0.5, rev: 0.35 }); k.noise(t + 0.25, { f: 2800, q: 3, a: 0.001, d: 0.03, g: 0.4 }); } },
  mumble: { level: 0.663, gap: 0.1, duck: 0.9, fn(k, t, o) {
    const mood = PHRASES[o.mood] ? o.mood : 'hmm'; const hot = mood === 'cat'; const tr = pick([-1, 0, 0, 1]); const tempo = vary(0.08);
    k.talk(t, o.who, pick(PHRASES[mood]).map(([m, d, b, gap]) => [m + tr, d * tempo, b, gap]), hot ? { g: 0.62, bright: 1.7, shake: 1 } : { g: 0.5 }); } },
  hmm: { level: 0.594, gap: 0.2, duck: 0.6, fn(k, t, o) { k.talk(t, o.who, [[pick([0, 1, 2]), 0.5, pick([-1.5, 1.5, 2])]], { g: 0.5 }); } },
  breathin: { level: 0.676, gap: 0.2, fn(k, t) {
    k.noise(t, { f: 700, f2: 1900, glide: 0.75, q: 1.1, a: 0.65, g0: 0.25, d: 0.14, g: 0.6, rev: 0.05 });
    k.noise(t, { f: 3000, f2: 4200, glide: 0.7, q: 1.5, a: 0.6, g0: 0.2, d: 0.12, g: 0.22, rev: 0 }); } },
  breathout: { level: 0.675, gap: 0.2, fn(k, t) {
    k.noise(t, { f: 1500, f2: 480, glide: 0.8, q: 0.9, a: 0.08, g0: 0.4, hold: 0.25, d: 0.8, g: 0.7, rev: 0.05 });
    k.noise(t, { f: 3300, f2: 2000, glide: 0.6, q: 1.2, a: 0.06, d: 0.5, g: 0.16, rev: 0 }); } },
  gasp: { level: 0.96, gap: 0.3, duck: 0.6, fn(k, t) {
    k.noise(t, { f: 700, f2: 3400, glide: 0.24, q: 1, a: 0.16, g0: 0.45, d: 0.1, g: 0.6 });
    k.cat(t, { f: 720, len: 0.28, g: 0.5, pitch: [[0, 0.8], [0.6, 1.5], [1, 1.7]] }); k.cat(t + 0.36, { f: 560, len: 0.24, g: 0.5 }); } },
  twitch: { level: 1.12, gap: 0.08, fn(k, t) {
    [[0, -0.2], [0.075, 0.2]].forEach(([d, pan]) => k.noise(t + d, { f: 1900, f2: 3600, glide: 0.05, q: 1.2, a: 0.012, g0: 0.4, d: 0.05, g: 0.5, pan, rev: 0.05 })); } },
  safe: { level: 0.967, gap: 0.5, duck: 1.4, fn(k, t) {
    [65, 69, 72, 74, 77, 81].forEach((m, i) => k.vib(t + i * 0.07, m, { g: 0.26, d: 0.9, rev: 0.4, pan: i * 0.14 - 0.35 }));
    [84, 81, 77].forEach((m) => k.vib(t + 0.52, m, { g: 0.16, d: 1.3, rev: 0.45 })); k.tone(t, mtof(41), { type: 'triangle', lp: 700, d: 0.5, g: 0.4 });
    k.purr(t + 0.45, 1.5, 0.8); } },
  caught: { level: 0.849, gap: 0.5, duck: 1.8, fn(k, t) {
    k.cat(t, { f: 600, len: 0.75, g: 0.95, pitch: [[0, 0.9], [0.12, 1.5], [0.35, 1.3], [0.55, 1.6], [1, 0.75]], vib: 0.045, rough: 0.6 });
    k.noise(t, { f: 2600, q: 0.7, a: 0.001, d: 0.09, g: 0.5 });
    const s = t + 0.16; const end = s + 1.35; const lp = k.filt('lowpass', 700, 1.5); const amp = k.gain(); // the trombone slides off its chair
    for (const det of [-6, 6]) { const b = k.osc('sawtooth', s, end); b.detune.value = det;
      k.curve(b.frequency, s, 1.2, [[0, 200], [0.07, 294], [0.28, 294], [1, 82]]); k.lfo(b.frequency, s + 0.25, end, 6.5, 9); b.connect(lp); }
    k.curve(lp.frequency, s, 1.2, [[0, 500], [0.08, 2400], [0.3, 1500], [1, 420]]);
    k.curve(amp.gain, s, 1.25, [[0, 0], [0.02, 0.3], [0.3, 0.26], [0.85, 0.2], [1, 0]]); lp.connect(amp); k.out(amp, { rev: 0.25 });
    k.knock(t + 1.4, { p: 0.55, g: 0.7 }); } },
  purr: { level: 1.03, gap: 0.5, fn(k, t) { k.purr(t, 1.7, 1); } },
  meow: { level: 0.924, gap: 0.1, fn(k, t, o) {
    const [f, len, size] = CATS[idx(o, 8)];
    k.cat(t, { f: f * vary(0.05), len: len * vary(0.1), size, g: 0.9, vib: 0.018, pitch: pick([[[0, 0.8], [0.25, 1.15], [0.55, 1.05], [1, 0.7]], [[0, 0.75], [0.4, 1.05], [0.75, 1.25], [1, 1.1]], [[0, 1], [0.2, 1.25], [0.6, 0.95], [1, 0.75]]]) }); } },
  treat: { level: 0.925, gap: 0.04, fn(k, t, o) {
    const p = 2 ** ((SCALE[idx(o, 8)] + 12 * Math.floor(Math.min(15, o.i || 0) / 8)) / 12) * vary(0.01);
    [[0, 1], [0.085, 0.45], [0.14, 0.22]].forEach(([d, g]) => { for (const [r, v, dec] of [[1, 0.4, 0.13], [2.32, 0.24, 0.09], [3.71, 0.12, 0.05]]) k.tone(t + d, 620 * p * r, { a: 0.001, d: dec, g: v * g, rev: 0.12 });
      k.noise(t + d, { f: 3000, q: 1, a: 0.001, d: 0.012, g: 0.3 * g, rev: 0 }); }); } },
  star: { level: 0.739, gap: 0.05, fn(k, t, o) {
    const i = idx(o, 3); const m = [72, 76, 79][i]; k.vib(t, m, { g: 0.4, d: 0.8 }); k.vib(t + 0.05, m + 12, { g: 0.26, d: 0.9, pan: i * 0.3 - 0.3 });
    if (i === 2) { k.vib(t + 0.12, 84, { g: 0.3, d: 1.2, rev: 0.45 }); k.vib(t + 0.19, 88, { g: 0.24, d: 1.2, rev: 0.45 }); } } },
  buy: { level: 0.695, gap: 0.1, fn(k, t) {
    k.knock(t, { p: 1.3, g: 0.6 }); k.noise(t + 0.05, { f: 3500, q: 1.5, a: 0.001, d: 0.03, g: 0.3 });
    [[88, 0.1], [93, 0.17]].forEach(([m, d]) => { k.vib(t + d, m, { g: 0.3, d: 0.6 }); k.tone(t + d, mtof(m) * 2.76, { a: 0.001, d: 0.2, g: 0.08, rev: 0.3 }); }); } },
  unlock: { level: 0.634, gap: 0.5, duck: 1.6, fn(k, t) {
    [60, 64, 67, 71, 74, 79].forEach((m, i) => k.vib(t + i * 0.08, m, { g: 0.26, d: 0.9, rev: 0.4, pan: i * 0.14 - 0.35 }));
    for (const [w, m, g] of [['granny', 11, 0.24], ['bloom', 21, 0.3], ['granny', 14, 0.18]]) k.talk(t + 0.5, w, [[m, 0.75]], { g });
    k.tone(t + 0.5, mtof(48), { type: 'triangle', lp: 800, d: 0.8, g: 0.45 });
    [84, 88, 91].forEach((m, i) => k.vib(t + 0.55 + i * 0.09, m, { g: 0.2, d: 1.2, rev: 0.45 })); } },
  tick: { level: 0.918, gap: 0.05, fn(k, t, o) {
    const p = (o.i || 0) % 2 ? 0.8 : 1; k.tone(t, 1750 * p, { a: 0.001, d: 0.035, g: 0.5, rev: 0.08 });
    k.tone(t, 820 * p, { type: 'triangle', a: 0.001, d: 0.05, g: 0.4, rev: 0.08 }); k.noise(t, { f: 3200 * p, q: 2, a: 0.001, d: 0.014, g: 0.4, rev: 0 }); } },
  found: { level: 0.697, gap: 0.08, fn(k, t) {
    k.vib(t, 77, { g: 0.36, d: 0.4 }); k.vib(t + 0.08, 84, { g: 0.36, d: 0.8 });
    k.cat(t + 0.12, { f: 600 * vary(0.1), len: 0.24, g: 0.5, pitch: [[0, 0.8], [0.6, 1.3], [1, 1.35]] }); } },
  wrong: { level: 0.743, gap: 0.08, fn(k, t) {
    k.knock(t, { p: 1.15, g: 0.7 }); k.knock(t + 0.1, { p: 0.85, g: 0.8 }); k.tone(t, 233, { f2: 165, glide: 0.18, type: 'triangle', lp: 900, d: 0.2, g: 0.35 }); } },
};

// ---------------------------------------------------------------- continuous sounds

const LOOPS = {
  // Bristles on paper. Fades by itself ~0.15 s after the last update, so a resting brush is silent.
  brush: {
    level: 0.75,
    make(g) { const c = g.ctx; const s = c.createBufferSource(); s.buffer = g.bank.bristle(); s.loop = true; const f = c.createBiquadFilter(); f.type = 'bandpass';
      f.Q.value = 0.6; const out = c.createGain(); out.gain.value = 0; s.connect(f); f.connect(out); return { srcs: [s], f, s, out }; },
    set(n, t, o, level, live) {
      const v = clamp(o.speed ?? 0.6); const z = clamp(o.size ?? 0.5); n.f.frequency.setTargetAtTime((3400 - 1900 * z) * (0.75 + 0.6 * v), t, 0.03);
      n.s.playbackRate.setTargetAtTime(0.75 + 0.55 * v, t, 0.04);
      const p = n.out.gain; p.cancelScheduledValues(t); p.setTargetAtTime(level * v ** 0.7 * (0.75 + 0.4 * z), t, 0.012);
      if (live) p.setTargetAtTime(0, t + 0.12, 0.05);
    },
  },
  // Two close notes and a tremolo that quickens and brightens with suspicion.
  gaze: {
    level: 0.22,
    make(g) {
      const c = g.ctx; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; const trem = c.createGain(); trem.gain.value = 0.65; const out = c.createGain();
      out.gain.value = 0; const srcs = []; const mix = [];
      for (const [m, v] of [[57, 0.5], [64, 0.3], [65, 0]]) { const o = c.createOscillator(); o.setPeriodicWave(g.wave('oboe')); o.frequency.value = mtof(m);
        const a = c.createGain(); a.gain.value = v; o.connect(a); a.connect(lp); srcs.push(o); mix.push(a); }
      const lfo = c.createOscillator(); const d = c.createGain(); d.gain.value = 0.35; lfo.connect(d); d.connect(trem.gain); srcs.push(lfo); lp.connect(trem);
      trem.connect(out); return { srcs, lp, lfo, sour: mix[2], out };
    },
    set(n, t, o, level) { const v = clamp(o.level ?? 0.5); n.lfo.frequency.setTargetAtTime(5 + 7 * v, t, 0.1);
      n.lp.frequency.setTargetAtTime(500 + 2200 * v * v, t, 0.1); n.sour.gain.setTargetAtTime(0.4 * v, t, 0.1);
      n.out.gain.setTargetAtTime(level * (0.35 + 0.65 * v), t, 0.02); },
  },
};

// ---------------------------------------------------------------- the tunes (all original)
// Chords: one token per bar ("Em7b5/A7b9" splits it). Melody: note.length in swung eighths, -n rests.

const TUNES = {
  waltz: { // menu: "Wallpaper Waltz"
    beats: 3, bpm: 112, forms: ['VAEBE', 'ASBE', 'BESE', 'AEBS', 'VSBAE'], keys: [0, 0, -2, 3],
    V: { ch: 'F6 Bb7 F6 C7' },
    A: { ch: 'Fmaj7 Bb7 Fmaj7 D7b9 Gm7 C7 Am7/D7b9 Gm7/C7',
      mel: 'C5.3 A4.1 D5.2 | Ab4.4 -2 | C5.3 A4.1 E5.2 | F#4.4 -1 A4.1 | Bb4.2 D5.1 F5.3 | E5.1 D5.1 Bb4.2 G4.2 | A4.3 C5.1 F#5.2 | G5.2 E5.1 C5.3' },
    E: { ch: 'Fmaj7 Bb7 Fmaj7 D7b9 Gm7 Bbm6 Gm7/C7 F6',
      mel: 'C5.3 A4.1 D5.2 | Ab4.4 -2 | C5.3 A4.1 E5.2 | F#4.4 -1 A4.1 | Bb4.2 D5.1 G5.3 | F5.1 Db5.1 Bb4.4 | Bb4.1 A4.1 G4.2 E4.2 | F4.4 -2' },
    B: { ch: 'Bbmaj7 Bbm6 Am7 Abdim Gm7 Eb7 Fmaj7 C7',
      mel: '-2 F5.2 D5.2 | Db5.4 Bb4.2 | -2 E5.2 C5.2 | B4.4 Ab4.2 | -2 D5.2 Bb4.2 | G4.3 Bb4.1 Db5.2 | C5.2 A4.1 F4.3 | G4.3 -3' },
  },
  tiptoe: { // place, paint: "Tiptoe on the Third Stair"
    beats: 4, bpm: 112, forms: ['VAABA', 'VABSA', 'ASBA', 'VSAB', 'AVBSA'], keys: [0, 0, -2, 3, 5],
    V: { ch: 'Dm6 Eb7 Dm6 A7b9' },
    A: { ch: 'Dm6 Dm6 Gm7 A7b9 Dm6 Bb7 Em7b5/A7b9 Dm6',
      mel: 'A4.1 -1 F4.1 -1 D5.2 -1 B4.1 | A4.1 -1 F4.1 -1 E4.1 -3 | Bb4.1 -1 G4.1 -1 Eb5.2 -1 D5.1 | C#5.1 -1 Bb4.1 -1 G4.2 -2 | A4.1 -1 F4.1 -1 D5.2 -1 E5.1 | F5.2 D5.1 -1 Ab4.2 -1 Bb4.1 | G4.1 Bb4.1 -1 E5.1 -1 C#5.1 -2 | D5.1 -7' },
    B: { ch: 'Gm7 C7 Fmaj7 D7b9 Gm7 Bbm6 Em7b5 A7b9',
      mel: '-1 D5.1 F5.2 E5.1 D5.1 Bb4.2 | C5.3 E5.1 G4.4 | -1 C5.1 E5.2 D5.1 C5.1 A4.2 | F#4.3 A4.1 C5.4 | -1 Bb4.1 D5.2 F5.2 G5.2 | F5.3 Db5.1 Bb4.4 | -1 G4.1 Bb4.2 D5.2 E5.2 | C#5.2 -1 A4.1 -4' },
  },
  warm: { // end: the same stairs, going down to breakfast
    beats: 4, bpm: 96, forms: ['ABA', 'ASBA', 'BSA'], keys: [0, 0, 3, -2],
    A: { ch: 'F6 Bbmaj7 Gm7 C7 Am7 D7b9 Gm7/C7 F6',
      mel: 'A4.2 F4.1 -1 D5.3 C5.1 | D5.2 Bb4.1 -1 F5.4 | Bb4.2 G4.1 -1 D5.3 E5.1 | E5.2 D5.1 Bb4.1 G4.4 | A4.2 C5.1 -1 E5.3 D5.1 | C5.2 A4.1 -1 F#4.4 | G4.1 Bb4.1 D5.2 E5.2 C5.2 | F5.4 -4' },
    B: { ch: 'Bbmaj7 Bbm6 Am7 D7b9 Gm7 Bbm6 Am7/D7b9 Gm7/C7',
      mel: '-1 D5.1 F5.2 E5.1 D5.1 A4.2 | Db5.3 F5.1 G4.4 | -1 C5.1 E5.2 D5.1 C5.1 G4.2 | F#4.3 A4.1 Eb5.4 | -1 Bb4.1 D5.2 F5.2 A5.2 | G5.3 F5.1 Db5.4 | C5.2 E5.2 Eb5.2 C5.2 | Bb4.2 A4.1 G4.1 E4.4' },
  },
  tag: { beats: 4, bpm: 138, forms: ['T'], keys: [0], once: true, T: { ch: 'F6 Gm7/C7 F6', mel: 'A4.1 -1 F4.1 -1 D5.2 -1 E5.1 | F5.1 D5.1 Bb4.1 G4.1 A4.1 C5.1 E5.2 | F5.1 -2 F5.1 -4' } }, // win
  heart: { beats: 1, bpm: 54, forms: ['H'], keys: [0], H: { ch: 'Dm6' } }, // look
};
const MOOD = { menu: 'waltz', place: 'tiptoe', paint: 'tiptoe', look: 'heart', win: 'tag', end: 'warm' };
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const pc = (s) => PC[s[0]] + (s[1] === '#' ? 1 : s[1] === 'b' ? -1 : 0);
const QUAL = { maj7: [4, 7, 11, 14], 6: [4, 7, 9, 14], m7: [3, 7, 10, 14], m6: [3, 7, 9, 14], 7: [4, 9, 10, 14], '7b9': [4, 7, 10, 13], m7b5: [3, 6, 10, 12], dim: [3, 6, 9, 12] };
function parseBar(text, beats) { // "A4.1 -1 D5.2": a note, a rest, a longer note
  let at = 0; const out = [];
  for (const w of text.trim().split(/\s+/)) {
    if (w[0] === '-') { at += +w.slice(1); continue; }
    const [n, len] = w.split('.'); out.push({ at, len: +len, m: 12 * (+n.slice(-1) + 1) + pc(n) }); at += +len;
  }
  if (at !== beats * 2) throw new Error(`bad bar: ${text}`);
  return out;
}
const parseChord = (x, j) => { const [, root, q] = x.match(/^([A-G][b#]?)(.*)$/); return { beat: j * 2, root: pc(root), q: QUAL[q] }; };
for (const T of Object.values(TUNES)) {
  for (const S of Object.values(T).filter((x) => x.ch)) {
    const mel = S.mel ? S.mel.split('|').map((b) => parseBar(b, T.beats)) : [];
    S.bars = S.ch.split(' ').map((c, i) => ({ mel: mel[i] || null, chords: c.split('/').map(parseChord) }));
  }
}

// One playing tune with its own bus. It plans a bar at a time in beats; notes are started a
// fraction of a second ahead, so tempo (urgency) and layers (mood) follow the game quickly.
const MIX = { bass: [0.62, 0], vib: [0.5, 0.22], clar: [0.34, -0.2], bsn: [0.4, -0.08], drum: [0.34, 0.1] };
class Deck {
  constructor(g, mood, t, solo) {
    const c = g.ctx; this.g = g; this.mood = mood; this.kind = MOOD[mood]; this.T = TUNES[this.kind]; this.urge = 0; this.stopAt = Infinity;
    this.out = c.createGain(); this.out.connect(g.duck); this.bus = {};
    for (const [k, [v, pan]] of Object.entries(MIX)) {
      const b = c.createGain(); b.gain.value = solo && solo !== k ? 0 : v; const p = c.createStereoPanner(); p.pan.value = pan;
      b.connect(p); p.connect(this.out); this.bus[k] = b;
    }
    this.bpm = this.T.bpm; this.t0 = t; this.b0 = 0; this.upTo = 0; this.bar = 0; this.q = [];
    this.form = []; this.formName = ''; this.low = 38; this.over = false;
  }
  time(b) { return this.t0 + ((b - this.b0) * 60) / this.bpm; }
  beatAt(t) { return this.b0 + ((t - this.t0) * this.bpm) / 60; }
  nextBeat(now) { return this.kind === 'heart' || this.over ? now : this.time(Math.ceil(this.beatAt(now + 0.01))); }
  level() { return this.mood === 'place' ? 0 : 1 + this.urge; } // 0 sneaking, 1 painting, 2 almost out of time
  fade(t, len) { this.stopAt = t; const p = this.out.gain; p.setValueAtTime(1, t); p.linearRampToValueAtTime(0, t + len); }
  // Starts everything due before `until`.
  run(now, until) {
    const at = this.time(this.upTo); if (at < now - 0.05) this.t0 += now - at + 0.03; // we slept: rejoin the clock
    const want = this.T.bpm * (1 + (this.kind === 'tiptoe' && this.mood === 'paint' ? 0.2 : 0) * this.urge);
    if (Math.abs(want - this.bpm) > 0.2) { this.t0 = this.time(this.upTo); this.b0 = this.upTo; this.bpm += clamp(want - this.bpm, -1.5, 1.5); }
    const end = Math.min(until, this.stopAt - 0.001);
    for (let guard = 0; guard < 2000; guard++) {
      if (!this.q.length) { if (this.over || this.time(this.bar) >= end) break; this.plan(); continue; }
      const e = this.q[0]; const t = this.time(e.b); if (t >= end) break;
      this.q.shift(); const l = this.level(); if (l >= e.lo && l < e.hi) e.fn(Math.max(now, t + (rnd() - 0.4) * 0.01));
    }
    this.upTo = Math.max(this.upTo, this.beatAt(end));
  }
  hit(bus, buf, t, g, rate = 1, dur = 9, rel = 0.12) {
    const c = this.g.ctx; const s = c.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate; const a = c.createGain(); a.gain.value = g;
    let end = t + buf.duration / rate;
    if (t + dur + rel < end) { a.gain.setValueAtTime(g, t + dur); a.gain.linearRampToValueAtTime(0, t + dur + rel); end = t + dur + rel; }
    s.connect(a); a.connect(this.bus[bus]); s.start(t); s.stop(end + 0.01); s.onended = () => a.disconnect();
  }
  // Queue helpers. slot: swung eighth in this bar; lo/hi: only at these intensity levels.
  at(slot, fn, lo = 0, hi = 9) { this.q.push({ b: this.bar + Math.floor(slot / 2) + (slot % 2 ? 0.64 : 0), fn, lo, hi }); }
  note(kind, slot, m, len, g, lo, hi, rel) {
    const v = g * vary(0.1);
    this.at(slot, (t) => {
      const sec = (len * 30) / this.bpm; const n = this.g.bank.note(kind, m);
      this.hit(kind, n.buf, t, v, n.rate, kind === 'vib' ? Math.max(0.5, sec) : sec * 0.92, rel);
    }, lo, hi);
  }
  drum(name, slot, g, lo, hi) { const v = g * vary(0.15); const r = vary(0.04); this.at(slot, (t) => this.hit('drum', this.g.bank.drum(name), t, v, r), lo, hi); }
  // The bar's chord at a beat; a chord tone near a pitch.
  chord(B, beat) { return B.chords.filter((c) => c.beat <= beat).pop(); }
  near(ch, target, ivs = ch.q) {
    const at = (iv) => { const p = ch.root + this.tr + iv; return p + 12 * Math.round((target - p) / 12); };
    return [0, ...ivs].map(at).reduce((a, m) => (Math.abs(m - target) < Math.abs(a - target) ? m : a));
  }
  root(ch, prev = this.low) { const p = ch.root + this.tr; let m = p + 12 * Math.round((prev - p) / 12); while (m < 28) m += 12; while (m > 48) m -= 12; return m; }
  grow() { // the next chorus: another form, now and then another key
    const T = this.T; const names = T.forms.filter((f) => f !== this.formName); const first = !this.formName;
    this.formName = first ? T.forms[0] : pick(names.length ? names : T.forms); const tr = first ? 0 : pick(T.keys);
    for (const sec of this.formName) {
      const solo = sec === 'S'; const bars = T[solo ? 'A' : sec].bars; const lead = solo ? pick(['vib', 'clar']) : null;
      bars.forEach((b, i) => this.form.push({ ...b, sec, i, solo, lead, tr, last: i === bars.length - 1 }));
    }
  }
  plan() {
    if (!this.form.length) { if (this.T.once && this.formName) { this.over = true; return; } this.grow(); }
    const B = this.form.shift(); this.tr = B.tr; B.next = (this.form[0] || B).chords[0];
    if (B.solo) B.mel = this.improvise(B); else if (B.mel) B.mel = this.ornament(B);
    this[this.kind](B); this.q.sort((x, y) => x.b - y.b); this.bar += this.T.beats;
  }
  ornament(B) { // never quite the same twice: a dropped note, a split one, a neighbour before it
    const out = [];
    for (const n0 of B.mel) {
      const n = { ...n0, m: n0.m + this.tr }; const x = rnd();
      if (x < 0.06 && n0.at) continue;
      if (x > 0.9 && n.len >= 2) out.push({ ...n, len: 1 }, { ...n, at: n.at + 1, len: n.len - 1 });
      else if (x > 0.82 && n.at && !out.some((p) => p.at + p.len > n.at - 1)) out.push({ at: n.at - 1, len: 1, m: n.m + pick([-1, 2]) }, n);
      else out.push(n);
    }
    return out;
  }
  improvise(B) { // two-bar phrases: a rhythm, walked through the chord tones, then answered
    const slots = this.T.beats * 2;
    if (B.i % 2 === 0 || !this.idea) this.idea = pick(slots === 8 ? [[0, 3, 4, 6], [1, 2, 3, 6], [0, 1, 3, 5], [2, 3, 5, 7]] : [[0, 2, 3], [1, 2, 4], [0, 3, 5]]);
    if (B.i % 4 === 3 && rnd() < 0.7) return [];
    let m = (this.line ?? 74) + pick([-2, 0, 2]); const out = [];
    this.idea.forEach((at, i) => {
      m = this.near(this.chord(B, at / 2), clamp(m + pick([-4, -3, 3, 4]), 65, 84));
      out.push({ at, len: (this.idea[i + 1] ?? slots) - at, m });
    });
    this.line = m; return out;
  }
  sing(B, kind, g, { oct = 0, stac = 1, lo, hi, rel } = {}) { for (const n of B.mel || []) this.note(kind, n.at, n.m + oct, n.len * stac, g * (n.at % 2 ? 0.85 : 1), lo, hi, rel); }
  comp(B, slots, len, g, lo, hi) { // two-note chords on the vibraphone
    for (const s of slots) {
      const ch = this.chord(B, s / 2); const a = this.near(ch, 59, ch.q); let b = this.near(ch, 64, ch.q); if (b === a) b = this.near(ch, 67);
      this.note('vib', s, a, len, g, lo, hi); this.note('vib', s, b, len, g * 0.9, lo, hi);
    }
  }
  pad(B, g, lo, hi) { // bassoon and clarinet hold the chord
    B.chords.forEach((ch, i) => {
      const s = ch.beat * 2; const len = (B.chords[i + 1]?.beat ?? this.T.beats) * 2 - s;
      this.note('bsn', s, this.near(ch, 53, ch.q.slice(0, 3)), len, g, lo, hi, 0.25);
      this.note('clar', s, this.near(ch, 60, ch.q.slice(1, 3)), len, g * 0.8, lo, hi, 0.25);
    });
  }
  walk(B, g, lo, hi) { // root, two chord tones, a step into the next root
    const n = this.T.beats; const goal = this.root(B.next); let m = this.low;
    for (let b = 0; b < n; b++) {
      const ch = this.chord(B, b);
      if (ch.beat === b) m = this.root(ch, m); else if (b === n - 1) m = goal + pick([-1, 1, 1, 2]); else m = this.near(ch, clamp(m + pick([-5, 4, 5, 3]), 29, 47), ch.q.slice(0, 3));
      this.note('bass', b * 2, m, 1.9, g * (b % 2 ? 0.88 : 1), lo, hi);
    }
    if (rnd() < 0.18) this.note('bass', 2 * n - 1, m, 0.8, g * 0.5, lo, hi); this.low = clamp(m, 33, 44);
  }

  // ---- arrangements, one per tune
  waltz(B) {
    const r = this.root(B.chords[0]); const lead = B.solo ? B.lead : B.sec === 'B' ? 'clar' : B.sec === 'E' ? 'vib' : 'clar'; const calm = B.sec === 'V';
    this.note('bass', 0, r, 3.6, 0.85);
    if (rnd() < 0.6) this.note('bass', 4, B.chords[1] ? this.root(B.chords[1], r) : this.near(B.chords[0], r + 5, [7]), 1.6, 0.55);
    this.drum('swish', 0, 0.5); this.drum('tap', 2, 0.3); if (rnd() < 0.75) this.drum('tap', pick([3, 4]), 0.24); if (B.last) this.drum('ride', 0, 0.35);
    this.comp(B, calm ? [0, 3] : pick([[2], [3], [2, 5]]), calm ? 3 : 1.6, calm ? 0.42 : 0.26);
    this.sing(B, lead, lead === 'vib' ? 0.85 : 0.8, { rel: 0.18 }); if (B.sec === 'B' && B.i % 2) this.note('bsn', 1, this.near(B.chords[0], 55), 4, 0.4, 0, 9, 0.2);
  }
  tiptoe(B) {
    const ch = B.chords[0]; const r = this.root(ch, 38); const c2 = this.chord(B, 2); const five = this.near(c2, r + 6, [7]);
    // sneaking: bass on its toes, brushes, a snap; a bassoon tries bits of the tune
    const toes = pick([[[0, r], [3, five], [4, c2 === ch ? r : this.root(c2, r)]], [[0, r], [4, five], [7, r + 12 > 50 ? r : r + 12]], [[0, r], [3, r], [6, five]]]);
    toes.forEach(([s, m], i) => this.note('bass', s, m, 1, i ? 0.68 : 0.9, 0, 1.35));
    this.drum('swish', 2, 0.42); this.drum('swish', 6, 0.42); if (B.i % 2) this.drum('snap', 6, 0.75, 0, 1.6); if (B.i % 4 === 3) { this.drum('tap', 5, 0.25);
      this.drum('tap', 7, 0.3); }
    if (B.i % 4 < 2 || B.sec === 'B') this.sing(B, 'bsn', 0.75, { oct: -12, stac: 0.6, hi: 1 });
    else if (B.sec === 'V' && rnd() < 0.5) this.note('vib', 5, this.near(ch, 77), 3, 0.4, 0, 1);
    // painting: the vibraphone takes the tune, then the rest of the band comes in as time runs out
    const lead = B.solo ? B.lead : B.sec === 'B' ? 'clar' : 'vib'; this.sing(B, lead, 0.88, { lo: 1, rel: 0.1 });
    if (B.sec === 'V') { const up = B.i % 2 ? [2, 3, 6] : [0, 3, 5];
      up.forEach((s, i) => this.note('vib', s, this.near(this.chord(B, s / 2), 69 + i * 4), 2, 0.6, 1)); }
    this.comp(B, pick([[3], [3, 6], [1, 5]]), 1, lead === 'vib' ? 0.24 : 0.36, 1); [2, 6].forEach((s) => this.drum('tap', s, 0.5, 1));
    [0, 4].forEach((s) => this.drum('hat', s, 0.22, 1.15));
    this.walk(B, 0.88, 1.35); [0, 2, 3, 4, 6, 7].forEach((s) => this.drum('ride', s, s % 4 === 2 ? 0.4 : 0.28, 1.35));
    if (lead === 'vib') { if (B.i % 2) this.note('clar', 5, this.near(c2, 72), 3, 0.55, 1.55); } else this.note('vib', 6, this.near(c2, 79), 2, 0.5, 1.55);
    [1, 3, 5, 7].forEach((s) => this.note('bsn', s, this.near(this.chord(B, s / 2), s % 4 === 1 ? 50 : 57), 0.6, 0.5, 1.75));
    for (let s = 0; s < 8; s++) this.drum('hat', s, s % 2 ? 0.4 : 0.26, 1.75);
  }
  warm(B) {
    const lead = B.solo ? B.lead : B.sec === 'B' ? 'vib' : 'clar'; this.sing(B, lead, 0.92, { rel: 0.2 });
    if (B.sec === 'A' && B.i > 3) this.sing(B, 'vib', 0.5, { oct: 12 });
    this.pad(B, 0.5); this.comp(B, pick([[0, 5], [3, 6], [0, 3]]), 2.5, 0.28);
    if (B.sec === 'A' && B.i < 4) { this.note('bass', 0, this.root(B.chords[0]), 3.6, 0.9);
      this.note('bass', 4, this.near(this.chord(B, 2), this.low + 5, [7]), 3.4, 0.7); } else this.walk(B, 0.85);
    [0, 4].forEach((s) => this.drum('swish', s, 0.45)); [2, 6].forEach((s) => this.drum('tap', s, 0.42));
    [0, 2, 3, 4, 6, 7].forEach((s) => this.drum('ride', s, s % 2 ? 0.16 : 0.24)); if (B.last) this.drum('snap', 6, 0.5);
  }
  tag(B) {
    this.sing(B, 'vib', 0.9, { oct: 12 }); this.sing(B, 'clar', 0.8, { stac: 0.85 });
    if (B.last) { [0, 3].forEach((s) => { this.note('bass', s, s ? 29 : 41, 1.5, 0.95); this.drum('tap', s, 0.8); this.comp(B, [s], s ? 5 : 1, 0.6);
        this.note('bsn', s, 53, 0.9, 0.7); }); this.drum('ride', 3, 0.6); } else { this.walk(B, 0.9); [2, 6].forEach((s) => this.drum('snap', s, 0.7));
      [0, 2, 3, 4, 6, 7].forEach((s) => this.drum('ride', s, 0.35)); }
  }
  heart() { // the last note hangs in the air, then only a heartbeat
    if (!this.bar) { this.at(0, (t) => { for (const [k, m, g] of [['clar', 57, 0.62], ['bsn', 41, 0.6], ['bass', 38, 0.8], ['vib', 77, 0.4]]) { const n = this.g.bank.note(k, m);
          this.hit(k, n.buf, t, g, n.rate, 0.7, 1.3); } }); return; }
    const hit = (g, r) => (t) => this.hit('bass', this.g.bank.drum('heart'), t, g, r); this.at(0, hit(1.1, 1));
    this.q.push({ b: this.bar + 0.3, fn: hit(0.75, 0.88), lo: 0, hi: 9 });
  }
}

// ---------------------------------------------------------------- the player

const AHEAD = 0.4; // seconds of music started in advance; the timer runs every 120 ms
const HAS_DOM = typeof window !== 'undefined' && typeof document !== 'undefined';

export const audio = {
  names: Object.keys(SOUNDS),
  moods: Object.keys(MOOD),
  muted: false,
  ctx: null,
  vol: { sfx: 0.9, music: 0.7 },
  mood: null, deck: null, timer: null, urge: 0, loops: {}, last: {}, asked: -1e9,

  // Call inside every pointerdown / keydown. The first one creates the context; later ones return at once.
  unlock() {
    if (!HAS_DOM || (this.ctx && this.ctx.state === 'running')) return;
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        this.ctx = new AC({ latencyHint: 'interactive' }); this.g = buildGraph(this.ctx, true); this.g.bank.white(); this.levels(true);
        const s = this.ctx.createBufferSource(); s.buffer = this.ctx.createBuffer(1, 1, this.ctx.sampleRate); s.connect(this.ctx.destination); s.start();
        // wakes iOS
        document.addEventListener('visibilitychange', () => this.sync()); this.ctx.addEventListener('statechange', () => this.sync());
        setTimeout(() => this.g.setReverb(), 0); this.g.bank.warm(() => this.sync());
      }
      this.sync();
    } catch { /* no sound is fine, a broken game is not */ }
  },
  // Makes the context and the music timer match the state of the game: awake only when it can be heard.
  sync() {
    const c = this.ctx; if (!c || c.state === 'closed') return;
    const awake = !this.muted && !document.hidden;
    if (awake && c.state !== 'running') { this.asked = clock(); c.resume().catch(() => {}); }
    if (!awake && c.state === 'running') { clearTimeout(this.sleep);
      this.sleep = setTimeout(() => { if ((this.muted || document.hidden) && c.state === 'running') c.suspend().catch(() => {}); }, document.hidden ? 0 : 120); }
    const run = awake && c.state === 'running' && this.g.bank.ready && this.vol.music > 0 && this.mood;
    if (run && !this.deck && this.mood !== this.played) this.start(c.currentTime + 0.03);
    if (run && this.deck && !this.timer) { this.timer = setInterval(() => this.tick(), 120); this.tick(); }
    if ((!run || !this.deck) && this.timer) { clearInterval(this.timer); this.timer = null; }
  },
  tick() {
    const d = this.deck; if (!d) { this.sync(); return; }
    const now = this.ctx.currentTime; d.urge = this.urge; d.run(now, now + AHEAD);
    if (d.over && now > d.time(d.bar) + 3) { d.out.disconnect(); this.deck = null; this.sync(); }
  },
  start(t) { this.played = this.mood; this.deck = new Deck(this.g, this.mood, t); this.deck.urge = this.urge; },

  play(name, opts) {
    const def = SOUNDS[name]; if (!def || this.muted || !HAS_DOM || document.hidden) return;
    if (!this.ctx && navigator.userActivation && navigator.userActivation.isActive) this.unlock();
    const c = this.ctx; if (!c || (c.state !== 'running' && clock() - this.asked > 400)) return; // blocked: drop it, do not pile up
    const t = c.currentTime; const o = opts || {}; if (t - (this.last[name] ?? -9) < def.gap && !o.force) return;
    this.last[name] = t;
    try {
      const k = new Kit(this.g, def.level * (o.gain ?? 1)); def.fn(k, t, o); k.done();
      if (def.duck) { const p = this.g.duck.gain; p.cancelScheduledValues(t); p.setTargetAtTime(0.45, t, 0.02); p.setTargetAtTime(1, t + def.duck, 0.25); }
    } catch { /* never break the game for a sound */ }
  },
  // Continuous sounds. Call again with new opts as often as you like.
  loop(name, on, opts) {
    const L = LOOPS[name]; const c = this.ctx; if (!L || !c) return;
    const t = c.currentTime; let n = this.loops[name];
    if (!on) { if (n) { n.out.gain.cancelScheduledValues(t); n.out.gain.setTargetAtTime(0, t, 0.03); for (const s of n.srcs) s.stop(t + 0.25);
        n.srcs[0].onended = () => n.out.disconnect(); this.loops[name] = null; } return; }
    if (this.muted || c.state !== 'running') return;
    if (!n) { n = L.make(this.g); n.out.connect(this.g.sfx); for (const s of n.srcs) s.start(t); this.loops[name] = n; } else if (t - n.t < 0.012) return;
    n.t = t; L.set(n, t, opts || {}, L.level, true);
  },
  // null fades out. place <-> paint keep playing the same tune; other changes land on the next beat.
  music(mood) {
    const m = MOOD[mood] ? mood : null; if (m === this.mood) return;
    this.mood = m; this.played = null; const d = this.deck;
    if (d && m && d.kind === MOOD[m]) { d.mood = m; this.played = m; return; }
    if (d) {
      const now = this.ctx.currentTime; const beat = d.nextBeat(now); const t = beat - now <= 0.5 ? Math.max(now + 0.01, beat) : now + 0.02;
      const len = !m ? 0.9 : m === 'look' ? 0.12 : 0.35;
      d.fade(t, len); setTimeout(() => d.out.disconnect(), (t - now + len) * 1000 + 200); this.deck = null; if (m && this.timer) { this.start(t); this.tick(); }
    }
    this.sync();
  },
  urgency(x) { this.urge = clamp(x); },
  levels(now) {
    if (!this.g) return; const t = this.ctx.currentTime;
    for (const [p, v] of [[this.g.master.gain, this.muted ? 0 : 1], [this.g.sfx.gain, curveOf(this.vol.sfx)], [this.g.music.gain, curveOf(this.vol.music) * MUSIC_LEVEL]]) if (now) p.value = v;
    else p.setTargetAtTime(v, t, 0.02);
  },
  setVolume({ sfx, music } = {}) { if (sfx !== undefined) this.vol.sfx = clamp(sfx); if (music !== undefined) this.vol.music = clamp(music); this.levels();
    this.sync(); },
  setMuted(b) { this.muted = !!b; this.levels(); this.sync(); },

  // Renders an effect ('click'), a loop ('brush', 'gaze') or a mood ('music:paint') through the real
  // mix at full volume. opts go to the sound; for music: urgency, solo ('bass' | 'vib' | ...), seed.
  async renderOffline(name, seconds = 2, opts = {}) {
    const ctx = new OfflineAudioContext(2, Math.ceil(44100 * seconds), 44100); const g = buildGraph(ctx, false); const keep = rnd; rnd = seeded(opts.seed ?? 7);
    try {
      if (name.startsWith('music:')) {
        const d = new Deck(g, name.slice(6), 0, opts.solo); d.urge = clamp(opts.urgency ?? 0); if (d.mood === 'paint') d.bpm *= 1 + 0.2 * d.urge;
        for (let t = 0; t < seconds; t += 0.4) d.run(t, t + 0.4);
      } else if (LOOPS[name]) {
        const L = LOOPS[name]; const n = L.make(g); n.out.connect(g.sfx); for (const s of n.srcs) s.start(0); L.set(n, 0, opts, L.level, false);
      } else { const k = new Kit(g, SOUNDS[name].level); SOUNDS[name].fn(k, 0, opts); }
    } finally { rnd = keep; }
    return ctx.startRendering();
  },
};
