// Strays: painted cats to find, when no friend sends one. A bot hides one in a room, the same one all day. Pure.
import { CATS } from './data.js';
import { POSES } from './poses.js';
import { DOOR, W, H } from './roomdata.js';
import { PaintJob } from './paint.js';
import { judge, nerve } from './judge.js';
import { paintLikeAPerson } from './bot.js';
import { makeRng } from './rng.js';

const KIT = { brushes: ['fat', 'medium', 'fine'], dunk: true, seconds: 60, shake: 2, speed: 420 };
const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };

/** The stray of a seed: { cat, job }. It takes a busy place, and the best painted of three tries. */
export function strayIn(px, seed, sight) {
  const rng = makeRng(seed); const who = rng.pick(CATS.filter((c) => c.coat)); let best = null; const spots = [];
  for (let i = 0; i < 14; i++) { const pose = rng.pick(['loaf', 'sit', 'curl', 'stretch', 'long']); const flip = rng.next() < 0.5; const { w, h } = POSES[pose]; const x = rng.int(DOOR.x + DOOR.w + 70, W - w - 4); const y = rng.int(70, H - h - 4); spots.push({ pose, flip, x, y, n: nerve(px, pose, flip, x, y, sight).flat }); }
  spots.sort((a, b) => b.n - a.n);
  for (const s of spots.slice(2, 5)) { const job = new PaintJob({ ...s, coat: who.coat.map(rgb), pots: 6 }); job.px = px; paintLikeAPerson(px, job, { ...KIT, seed }); const m = judge(px, job, sight).match; if (!best || m > best.m) best = { m, job }; }
  return { cat: who.id, job: best.job };
}
