// Measures every sound of the game and checks that play() is instant.
// 1. Renders each effect, loop and music mood offline through the real mix (game/js/audio.js) and prints one
//    line per sound: peak, loudness (loudest 100 ms, weighted roughly like a laptop speaker and an ear), onset.
//    Fails on silence, clipping, an onset over 12 ms, or an effect more than 12 dB from the median effect.
// 2. Clicks the page (a real gesture) and checks the live player: every play() starts at currentTime and is
//    cheap, music runs on pre-rendered buffers, mute puts the AudioContext to sleep, no Web Audio is no crash.
// Usage: node tools/audio_check.mjs                      (the checks)
//        node tools/audio_check.mjs --wav out.wav name [seconds] [opts as JSON]   (for listening: music:paint, caught, ...)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { serve } from './serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const GAME = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../game');
const QUIET_OK = new Set(['hover', 'twitch', 'breathin', 'breathout', 'gaze', 'brush', 'tick']); // may be off the median
const TAPS = new Set(['click', 'place', 'dip', 'dunk', 'stamp', 'deny', 'step', 'treat', 'star', 'buy', 'tick', 'found', 'wrong', 'peek']); // must hit at once
const LONG = { door: 2, caught: 2.4, safe: 2.6, unlock: 2.6, mumble: 2.2, purr: 2.2, meow: 1.8 };
const VARIANTS = [
  ...['granny', 'bloom', 'quill', 'oriel', 'otto'].flatMap((who) => ['hmm', 'ask', 'nothing', 'cat'].map((mood) => ['mumble', { who, mood }])),
  ...['bloom', 'quill', 'oriel', 'otto'].map((who) => ['hmm', { who }]),
  ...[1, 2, 3, 4, 5, 6, 7].map((i) => ['meow', { i }]), ['dip', { i: 7 }], ['treat', { i: 7 }], ['star', { i: 1 }], ['star', { i: 2 }], ['step', { near: 0 }], ['step', { near: 1 }], ['tick', { i: 1 }],
];

const server = await serve(GAME);
const url = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch();
const errors = [];
// The page itself calls the module before any gesture: it must stay silent, make no context and not throw.
const PAGE = `<!doctype html><title>audio check</title><body>blank<script type="module">import { audio as a } from '/js/audio.js';
  a.play('click'); a.loop('brush', true); a.music('place'); a.urgency(0.5); window.early = !!a.ctx; window.audio = a;</script></body>`;
async function blank(before) {
  const page = await browser.newPage(); page.on('pageerror', (e) => errors.push(String(e)));
  await page.route('**/blank.html', (r) => r.fulfill({ contentType: 'text/html', body: PAGE }));
  if (before) await page.addInitScript(before);
  await page.goto(`${url}/blank.html`);
  await page.waitForFunction(() => window.audio);
  return page;
}
const page = await blank(() => {
  window.starts = [];
  for (const P of [AudioScheduledSourceNode.prototype, AudioBufferSourceNode.prototype]) {
    if (!Object.hasOwn(P, 'start')) continue;
    const orig = P.start; P.start = function start(when = 0, ...rest) { if (this.context instanceof AudioContext) window.starts.push({ when, now: this.context.currentTime, osc: this instanceof OscillatorNode }); return orig.call(this, when, ...rest); };
  }
});

const wavAt = process.argv.indexOf('--wav');
if (wavAt > 0) {
  const [file, name, sec = '20', opts = '{}'] = process.argv.slice(wavAt + 1);
  const b64 = await page.evaluate(async ([n, s, o]) => {
    const b = await window.audio.renderOffline(n, s, o); const L = b.getChannelData(0); const R = b.getChannelData(1); const v = new Int16Array(L.length * 2);
    for (let i = 0; i < L.length; i++) { v[2 * i] = L[i] * 32767; v[2 * i + 1] = R[i] * 32767; }
    const u = new Uint8Array(v.buffer); let s2 = ''; for (let i = 0; i < u.length; i += 32768) s2 += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s2);
  }, [name, Number(sec), JSON.parse(opts)]);
  const data = Buffer.from(b64, 'base64'); const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(44100, 24); h.writeUInt32LE(176400, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40);
  fs.writeFileSync(file, Buffer.concat([h, data])); console.log(`wrote ${file}`);
  await browser.close(); server.close(); process.exit(0);
}

let fail = 0;
const bad = (msg) => { console.log(`FAIL ${msg}`); fail++; };
const measure = (jobs) => page.evaluate(async (list) => {
  const db = (x) => 20 * Math.log10(Math.max(x, 1e-9)); const out = [];
  for (const [name, sec, opts] of list) {
    const buf = await window.audio.renderOffline(name, sec, opts); const sr = buf.sampleRate; const n = buf.length;
    const o = new OfflineAudioContext(2, n, sr); const s = o.createBufferSource(); s.buffer = buf; const hp = o.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 110; const hs = o.createBiquadFilter(); hs.type = 'highshelf'; hs.frequency.value = 1500; hs.gain.value = 4;
    s.connect(hp); hp.connect(hs); hs.connect(o.destination); s.start(); const w = await o.startRendering();
    const L = buf.getChannelData(0); const R = buf.getChannelData(1); const A = w.getChannelData(0); const B = w.getChannelData(1);
    let peak = 0; let last = 0; for (let i = 0; i < n; i++) { const a = Math.max(Math.abs(L[i]), Math.abs(R[i])); if (a > peak) peak = a; if (a > 0.003) last = i; }
    let head = 0; for (let i = 0; i < sr * 0.2 && i < n; i++) head = Math.max(head, Math.abs(L[i]), Math.abs(R[i]));
    const reach = (v) => { for (let i = 0; i < n; i++) if (Math.abs(L[i]) >= v || Math.abs(R[i]) >= v) return (i / sr) * 1000; return Infinity; };
    const win = Math.floor(sr * 0.1); let acc = 0; let best = 0; let sum = 0; for (let i = 0; i < n; i++) { const e = (A[i] * A[i] + B[i] * B[i]) / 2; acc += e; sum += e; if (i >= win) acc -= (A[i - win] ** 2 + B[i - win] ** 2) / 2; if (acc > best) best = acc; }
    // audible: above -46 dBFS and within 26 dB of the sound's own peak; half: half of the peak of the first 200 ms
    out.push({ name, opts, peak: db(peak), loud: db(Math.sqrt(best / win)), avg: db(Math.sqrt(sum / n)), onset: reach(Math.max(0.005, peak * 0.05)), half: reach(head * 0.5), dur: last / sr });
  }
  return out;
}, jobs);
const f1 = (x) => x.toFixed(1).padStart(6);
const line = (r) => console.log(`${`${r.name} ${Object.values(r.opts || {}).join(' ')}`.padEnd(24)} peak ${f1(r.peak)}  loud ${f1(r.loud)}  onset ${f1(r.onset)} ms  length ${r.dur.toFixed(2)} s`);
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];

const names = await page.evaluate(() => window.audio.names);
const fx = await measure(names.map((n) => [n, LONG[n] || 1.4, {}]));
const vars = await measure(VARIANTS.map(([n, o]) => [n, LONG[n] || 1.4, o]));
const loops = await measure([['brush', 1, { speed: 0.7, size: 0.5 }], ['brush', 1, { speed: 0.15, size: 0 }], ['gaze', 1.5, { level: 0 }], ['gaze', 1.5, { level: 1 }]]);
const mid = median(fx.filter((r) => !QUIET_OK.has(r.name)).map((r) => r.loud));
for (const r of [...fx, ...vars, ...loops]) {
  line(r); const who = `${r.name} ${JSON.stringify(r.opts)}`;
  if (r.peak < -34) bad(`${who} is silent`);
  if (r.peak > -0.2) bad(`${who} clips`);
  if (r.onset > 12) bad(`${who} takes ${r.onset.toFixed(1)} ms to be audible`);
  if (TAPS.has(r.name) && r.half > 25) bad(`${who} takes ${r.half.toFixed(1)} ms to hit`);
  if (!QUIET_OK.has(r.name) && Math.abs(r.loud - mid) > 12) bad(`${who} is ${(r.loud - mid).toFixed(1)} dB from the median effect`);
  if (QUIET_OK.has(r.name) && r.loud < mid - 26) bad(`${who} is too quiet to notice`);
}
console.log(`median effect loudness ${mid.toFixed(1)} dB`);
for (const r of await measure([['music:menu', 20, {}], ['music:place', 20, {}], ['music:paint', 20, { urgency: 0 }], ['music:paint', 20, { urgency: 1 }], ['music:look', 8, {}], ['music:win', 6, {}], ['music:end', 20, {}]])) {
  line(r); const who = `${r.name} ${JSON.stringify(r.opts)}`;
  if (r.peak < -34) bad(`${who} is silent`);
  if (r.peak > -0.2) bad(`${who} clips`);
  if (r.onset > 25) bad(`${who} starts late (${r.onset.toFixed(1)} ms)`);
  if (r.loud > mid + 1 || r.loud < mid - 16) bad(`${who} does not sit under the effects (${(r.loud - mid).toFixed(1)} dB)`);
}

// ---- the live player
if (await page.evaluate(() => !!window.early)) bad('an AudioContext exists before the first gesture');
await page.evaluate(() => addEventListener('pointerdown', () => { const t = performance.now(); window.audio.unlock(); window.unlockMs = performance.now() - t; window.audio.play('click'); }, { once: true }));
await page.mouse.click(50, 50);
await page.waitForFunction(() => window.audio.ctx?.state === 'running', null, { timeout: 5000 }).catch(() => bad('the AudioContext did not start after a click'));
const live = await page.evaluate(() => window.audio.names.map((n) => {
  window.starts.length = 0; const t = performance.now(); const ret = window.audio.play(n, { force: true }); const ms = performance.now() - t;
  return { n, ms, ret, nodes: window.starts.length, lag: Math.min(...window.starts.map((s) => Math.max(0, s.when - s.now))) };
}));
for (const r of live) { if (!r.nodes) bad(`${r.n} started nothing on the live context`); if (r.ret !== undefined) bad(`${r.n} returned something`); if (r.lag > 0.001) bad(`${r.n} starts ${(r.lag * 1000).toFixed(1)} ms after play()`); if (r.ms > 12) bad(`${r.n}: play() took ${r.ms.toFixed(1)} ms`); }
await page.waitForFunction(() => window.audio.deck, null, { timeout: 8000 }).catch(() => bad('music did not start after unlock'));
const rest = await page.evaluate(async () => {
  const a = window.audio; const wait = (ms) => new Promise((r) => setTimeout(r, ms)); const out = { slices: a.g.bank.slowest, perSecond: {} };
  for (const [mood, u] of [['place', 0], ['paint', 0], ['paint', 1], ['look', 0], ['win', 0], ['menu', 0], ['end', 0]]) { const was = a.deck; a.music(mood); a.urgency(u); if (mood === 'paint' && a.deck !== was) out.restarted = true; await wait(250); window.starts.length = 0; await wait(1300); out.perSecond[`${mood}${u || ''}`] = Math.round(window.starts.length / 1.3); out.osc = (out.osc || 0) + window.starts.filter((s) => s.osc).length; }
  const t = performance.now(); for (let i = 0; i < 500; i++) a.loop('brush', true, { speed: i / 500, size: 0.5 }); out.brushMs = (performance.now() - t) / 500; await wait(500); out.resting = a.loops.brush.out.gain.value; a.loop('brush', false); a.loop('gaze', true, { level: 1 }); a.loop('gaze', false);
  a.setMuted(true); await wait(500); out.muted = a.ctx.state; out.timerMuted = !!a.timer; window.starts.length = 0; a.play('click', { force: true }); out.mutedStarts = window.starts.length;
  a.setMuted(false); await wait(400); out.back = a.ctx.state; out.timerBack = !!a.timer; a.music(null); await wait(300); out.timerOff = !!a.timer;
  Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); await wait(200); out.hidden = a.ctx.state;
  return out;
});
console.log(`live: slowest play() ${Math.max(...live.map((r) => r.ms)).toFixed(1)} ms, unlock ${(await page.evaluate(() => window.unlockMs)).toFixed(1)} ms, slowest sample render ${rest.slices.toFixed(1)} ms, brush update ${rest.brushMs.toFixed(3)} ms; music notes a second: ${JSON.stringify(rest.perSecond)}`);
if (rest.osc) bad('music started oscillators (it should only play buffers)');
if (rest.slices > 25) bad('a sample render blocks the main thread too long'); // about 5 ms on a normal PC; CI machines are slow
if (rest.muted !== 'suspended' || rest.timerMuted || rest.mutedStarts) bad(`mute does not put the audio to sleep (${rest.muted})`);
if (rest.back !== 'running' || !rest.timerBack) bad('unmute does not bring the music back');
if (rest.restarted) bad('place -> paint restarts the tune instead of adding to it');
if (rest.resting > 0.01) bad('a resting brush keeps hissing');
if (rest.timerOff) bad('music(null) keeps the timer running');
if (rest.hidden !== 'suspended') bad('a hidden tab keeps the audio running');
const none = await blank(() => { delete window.AudioContext; delete window.webkitAudioContext; });
await none.evaluate(() => { const a = window.audio; a.unlock(); a.play('click'); a.loop('gaze', true, { level: 1 }); a.music('menu'); a.urgency(1); a.setVolume({ sfx: 1, music: 1 }); a.setMuted(true); a.setMuted(false); a.music(null); });

if (errors.length) bad(`page errors: ${errors.join('; ')}`);
await browser.close(); server.close();
console.log(fail ? `AUDIO CHECK FAIL (${fail})` : 'AUDIO CHECK PASS');
process.exit(fail ? 1 : 0);
