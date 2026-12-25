// The playtest bot paints like a person would: dips pots in the room, covers the cat with the fat brush,
// then puts the pattern back with the finest brush it owns. Bad painters check that bad paint gets caught.
import { PaintJob, dipColor, BRUSHES } from './paint.js';
import { labOf } from './judge.js';
import { makeRng } from './rng.js';

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Paints job in place. o: { pots, brushes: ['fat', ...], dunk, seconds, shake, seed }. Returns seconds used. */
export function paintLikeAPerson(px, job, o = {}) {
  const { brushes = ['fat'], dunk = false, seconds = 60, shake = 1.6, seed = 1, speed = 400, keepPots = false } = o;
  const rng = makeRng(seed); const pots = job.pots.length; const jit = () => (rng.next() - 0.5) * 2 * shake;
  const inside = (x, y) => { const { w, h, map, scale } = job.base; const X = Math.round(x * scale); const Y = Math.round(y * scale); return X >= 0 && Y >= 0 && X < w && Y < h && map[Y * w + X] > 0; };
  const at = (x, y) => labOf(dipColor(px, job.x + x, job.y + y, 2));
  // what colours are behind the cat?
  const pts = []; for (let y = 4; y < job.h; y += 7) for (let x = 4; x < job.w; x += 7) if (inside(x, y)) pts.push({ x, y, c: at(x, y) });
  let cs = [pts[Math.floor(pts.length / 2)].c];
  while (cs.length < pots) { let f = null; let fd = 0.09; for (const p of pts) { const near = pts.reduce((n, q) => n + (dist(q.c, p.c) < 0.06), 0); const d = Math.min(...cs.map((c) => dist(c, p.c))); if (d > fd && near > pts.length * 0.04) { fd = d; f = p.c; } } if (!f) break; cs.push(f); }
  for (let it = 0; it < 5; it++) { const s = cs.map(() => [0, 0, 0, 0]); for (const p of pts) { let b = 0; cs.forEach((c, k) => { if (dist(c, p.c) < dist(cs[b], p.c)) b = k; }); p.k = b; s[b][0] += p.c[0]; s[b][1] += p.c[1]; s[b][2] += p.c[2]; s[b][3]++; } cs = cs.map((c, k) => (s[k][3] ? s[k].slice(0, 3).map((v) => v / s[k][3]) : c)); }
  const count = cs.map((_, k) => pts.filter((p) => p.k === k).length); const order = cs.map((_, k) => k).sort((a, b) => count[b] - count[a]);
  let time = 0; const potOf = {};
  if (keepPots && job.pots.every(Boolean)) { cs = job.pots.map((p) => labOf(p.rgb)); order.length = 0; cs.forEach((_, k) => order.push(k)); for (const p of pts) { p.k = 0; cs.forEach((c, k) => { if (dist(c, p.c) < dist(cs[p.k], p.c)) p.k = k; }); } order.sort((a, b) => pts.filter((p) => p.k === b).length - pts.filter((p) => p.k === a).length); order.forEach((k) => { potOf[k] = k; }); } else order.forEach((k, i) => { let best = pts[0]; for (const p of pts) if (dist(p.c, cs[k]) < dist(best.c, cs[k])) best = p; job.dip(i, px, job.x + best.x, job.y + best.y); potOf[k] = i; time += 1.1; });
  // base coat
  const p0 = potOf[order[0]]; if (dunk) { job.add({ t: 'dunk', pot: p0 }); time += 0.8; } else { const r = BRUSHES.fat; for (let y = r * 0.7; y < job.h + r; y += r * 1.5) { job.add({ t: 'brush', pot: p0, r, pts: [[0, y + jit()], [job.w / 2, y + jit()], [job.w, y + jit()]] }); time += 0.2 + job.w / (speed * 1.6); } }
  // the rest: big shapes with the biggest brush that fits, detail with the finest
  const sizes = brushes.map((b) => BRUSHES[b]).sort((a, b) => b - a);
  for (const r of sizes) {
    const step = Math.max(3, r * 1.1);
    for (const k of order) {
      const runs = (vert) => { const out = []; const A = vert ? job.w : job.h; const B = vert ? job.h : job.w; for (let a = step / 2; a < A; a += step) { let st = null; let last = 0; for (let b = 2; b <= B + step; b += Math.max(2, step / 3)) { const x = vert ? a : b; const y = vert ? b : a; let ok = false; if (b <= B && inside(x, y)) { let hit = 0; for (const [u, v] of [[0, 0], [r * 0.6, 0], [-r * 0.6, 0], [0, r * 0.6], [0, -r * 0.6]]) { const c = at(x + u, y + v); let m = 0; cs.forEach((q, i) => { if (dist(q, c) < dist(cs[m], c)) m = i; }); if (m === k) hit++; } ok = hit >= 4; } if (ok) { if (st === null) st = b; last = b; } else if (st !== null) { out.push([a, st, last]); st = null; } } } return out; };
      if (k === order[0] && r === sizes[0]) continue;
      const h = runs(false); const v = runs(true); const vert = v.length < h.length;
      for (const [a, s, e] of vert ? v : h) {
        // skip a run that already has the right colour under it
        const m = (s + e) / 2; const { w, scale } = job.base; let wrong = 0; let tot = 0; for (let t = 0; t <= 4; t++) { const b = s + ((e - s) * t) / 4; const X = Math.round((vert ? a : b) * scale); const Y = Math.round((vert ? b : a) * scale); const val = job.map[Y * w + X]; if (!val) continue; tot++; const c = labOf(job.colorOf(val)); if (dist(c, cs[k]) > 0.05) wrong++; } if (!tot || wrong / tot < 0.4) continue; void m;
        const cost = 0.3 + (e - s) / speed; if (time + cost > seconds) return time; time += cost;
        const p = vert ? [[a + jit(), s], [a + jit(), m], [a + jit(), e]] : [[s, a + jit()], [m, a + jit()], [e, a + jit()]];
        job.add({ t: 'brush', pot: potOf[k], r, pts: p });
      }
    }
  }
  return time;
}

/** One flat colour: the commonest one behind the cat. */
export function paintFlat(px, job) {
  const pts = []; for (let y = 6; y < job.h; y += 11) for (let x = 6; x < job.w; x += 11) if (job.base.map[Math.round(y * 2) * job.base.w + Math.round(x * 2)]) pts.push({ x, y, c: labOf(dipColor(px, job.x + x, job.y + y, 3)) });
  let best = pts[0]; let bn = -1; for (const p of pts) { const n = pts.reduce((a, q) => a + (dist(p.c, q.c) < 0.05), 0); if (n > bn) { bn = n; best = p; } }
  job.dip(0, px, job.x + best.x, job.y + best.y); job.add({ t: 'dunk', pot: 0 }); return 2;
}

/** Random dips and random scribbles. */
export function paintRandom(px, job, seed = 1) { const r = makeRng(seed); for (let i = 0; i < job.pots.length; i++) job.dip(i, px, r.next() * px.w, r.next() * px.h); for (let i = 0; i < 26; i++) job.add({ t: 'brush', pot: i % job.pots.length, r: 24, pts: [[r.next() * job.w, r.next() * job.h], [r.next() * job.w, r.next() * job.h]] }); return 20; }

/** Plays one hiding of `round` (place, paint, look) the way a person with `skill` would. Returns the seconds it took.
 *  skill: { shake, speed, tries: places considered, greedy: wants nerve } */
export function playRound(round, cats, poses, skill = {}, seed = 1) {
  const { shake = 2, speed = 400, tries = 3, margin = 8, sloppy = 0, flat = false } = skill; const rng = makeRng(seed); const k = round.kit;
  round.addCat(cats[0]); let secs = 9;
  const spots = []; for (let i = 0; i < 26; i++) { const pose = rng.pick(poses); round.setPose(pose, rng.next() < 0.5); round.move(rng.int(232, 1200), rng.int(4, 560)); spots.push({ pose, flip: round.cur.job.flip, x: round.cur.job.x, y: round.cur.job.y, n: round.nerveMult(round.cur), flat: round.cur.flat, used: round.cur.used, no: !!round.trouble(0) }); }
  { const fit = spots.filter((s) => !s.no); if (fit.length) spots.splice(0, spots.length, ...fit); } spots.sort((a, b) => (flat ? b.flat - a.flat : a.n - b.n)); const limit = round.seconds; let best = null;
  const opts = { brushes: k.brushes, dunk: k.dunk, seconds: limit - 3, shake, speed };
  for (let i = 0; i < tries; i++) {
    const s = flat ? spots[0] : spots[Math.min(spots.length - 1, Math.round(((i + 0.5) / tries) * (spots.length - 1)))]; const j = new PaintJob({ pose: s.pose, flip: s.flip, x: s.x, y: s.y, coat: round.cur.job.coat, pots: k.pots }); j.px = round.px; const t = flat ? paintFlat(round.px, j) : paintLikeAPerson(round.px, j, { ...opts, seed: seed + i });
    const looks = round.owner.looks.map((l) => round.judgeWith(j, l.sight || 1)); const match = looks.reduce((a, b) => a + b.match, 0) / looks.length; const safe = match > round.need + margin; const pay = round.payFor([{ match, safe, c: { ...round.cur, nerve: 0, used: s.used, job: j }, nm: s.n }]).total; if (!best || (safe && !best.safe) || (safe === best.safe && pay > best.pay)) best = { s, pay, safe, t, seed: seed + i };
  }
  round.setPose(best.s.pose, best.s.flip); round.move(best.s.x, best.s.y);
  for (const c of cats.slice(1)) { if (round.cats.length >= k.maxCats) break; if (!round.addCat(c, best.s.pose)) break; let ok = false; for (let i = 0; i < 60 && !ok; i++) ok = round.move(rng.int(232, 1200), rng.int(4, 560)) && !round.trouble(round.active) && round.nerveMult(round.cur) < 2.4; if (round.trouble(round.active)) round.removeCat(round.active); secs += 5; }
  if (!round.startPaint()) { round.phase = 'paint'; round.left = round.total = round.seconds; } round.started = true; const share = (limit - 3) / round.cats.length; let used = 0;
  round.cats.forEach((c, i) => { if (flat) { used += paintFlat(round.px, c.job); return; } if (sloppy) { c.job.dip(0, round.px, c.job.x + 20, c.job.y + 20); c.job.add({ t: 'brush', pot: 0, r: 24, pts: [[0, 40], [c.job.w * sloppy, 40], [0, c.job.h * 0.7], [c.job.w, c.job.h * 0.8]] }); used += 6; return; } used += paintLikeAPerson(round.px, c.job, { ...opts, seconds: share, seed: best.seed + i * 7, keepPots: i > 0 }); });
  round.left = Math.max(0, round.left - used); secs += used; round.ready();
  while (round.phase === 'look') { const g = round.gaze; round.hold(g.kind === 'cat' && round.stepT > (skill.react ?? 0.3)); round.tick(0.05); secs += 0.05; } round.takeEvents();
  return secs + 7;
}

/** What the bot buys next: tools first, then whatever is cheapest, saving up for the next home once this one is done. */
export function shop(game) {
  let secs = 0;
  for (let n = 0; n < 12; n++) {
    if (game.nextHome && game.homeDone(game.homes - 1)) { if (game.openHome()) { secs += 6; continue; } }
    const saving = game.nextHome && game.homeDone(game.homes - 1) ? game.nextHome.cost : Infinity;
    const list = Object.keys(game.up).map((id) => [id, game.cost(id)]).filter(([id, c]) => c !== null && c < saving * 0.4 && id !== 'mirror' && id !== 'potato' && id !== 'trace').sort((a, b) => a[1] - b[1]);
    if (!list.length || !game.buy(list[0][0])) break; secs += 2.5;
  }
  return secs;
}
