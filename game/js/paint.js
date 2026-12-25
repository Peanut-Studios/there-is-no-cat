// The paint job: a cat in a pose at a place, with pots of colour and brush strokes on it.
// Strokes are the truth; `map` is what they add up to: one byte per map pixel (SCALE per logical pixel).
// map values: 0 not cat, 1 coat, 2 second coat colour, 3 + n = colour n of `inks`. Pure: runs in Node.
import { poseMap, POSES } from './poses.js';

export const SCALE = 2;
export const FIRST_INK = 3;
export const BRUSHES = { fat: 24, medium: 12, fine: 6, hair: 2.6 };
export const STAMP_R = 26;
const STAMP_INKS = 4;

const rough = (x, y) => { const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return n - Math.floor(n); };

/** Mean colour of the room around a point: what a pot picks up when dipped. px = { data, w, h } RGBA. */
export function dipColor(px, x, y, r = 2) {
  let R = 0; let G = 0; let B = 0; let n = 0;
  const cx = Math.max(r, Math.min(px.w - 1 - r, Math.round(x))); const cy = Math.max(r, Math.min(px.h - 1 - r, Math.round(y)));
  for (let v = cy - r; v <= cy + r; v++) for (let u = cx - r; u <= cx + r; u++) { const i = (v * px.w + u) * 4; R += px.data[i]; G += px.data[i + 1]; B += px.data[i + 2]; n++; }
  return [Math.round(R / n), Math.round(G / n), Math.round(B / n)];
}

const near3 = (d, i, c, t) => Math.abs(d[i] - c[0]) + Math.abs(d[i + 1] - c[1]) + Math.abs(d[i + 2] - c[2]) < t;
/** What a pot picks up: the colour a person means when they click there. A thin streak, a speck or the line between two
 *  tiles gives way to the colour round it; anything as wide as a chair leg counts. */
export function pickColor(px, x, y, r = 8) {
  const cx = Math.max(r, Math.min(px.w - 1 - r, Math.round(x))); const cy = Math.max(r, Math.min(px.h - 1 - r, Math.round(y))); const d = px.data; const pts = []; const T = 42;
  for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) if (u * u + v * v <= r * r) pts.push(((cy + v) * px.w + cx + u) * 4);
  const group = (c) => { let n = 0; const s = [0, 0, 0]; for (const i of pts) if (near3(d, i, c, T)) { n++; s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; } return { n, rgb: n ? s.map((q) => Math.round(q / n)) : c }; };
  const here = group(dipColor(px, x, y, 1)); if (here.n > pts.length * 0.3) return here.rgb;
  let best = here; for (let k = 0; k < pts.length; k += 9) { const g = group([d[pts[k]], d[pts[k] + 1], d[pts[k] + 2]]); if (g.n > best.n) best = g; } return best.rgb;
}

/** A potato print: a round patch of the room, cut down to four flat colours. */
export function cutStamp(px, sx, sy, r = STAMP_R) {
  const n = r * 2 + 1; const pts = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if ((x - r) ** 2 + (y - r) ** 2 <= r * r) pts.push([x, y, ...dipColor(px, sx - r + x, sy - r + y, 1)]);
  let cs = [pts[0].slice(2)];
  const D = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  while (cs.length < STAMP_INKS) { let far = null; let fd = 900; for (const p of pts) { const c = p.slice(2); const d = Math.min(...cs.map((q) => D(q, c))); if (d > fd) { fd = d; far = c; } } if (!far) break; cs.push(far); }
  const idx = new Uint8Array(n * n);
  for (let it = 0; it < 6; it++) {
    const sum = cs.map(() => [0, 0, 0, 0]);
    for (const p of pts) { const c = p.slice(2); let b = 0; for (let k = 1; k < cs.length; k++) if (D(cs[k], c) < D(cs[b], c)) b = k; idx[p[1] * n + p[0]] = b + 1; const s = sum[b]; s[0] += c[0]; s[1] += c[1]; s[2] += c[2]; s[3]++; }
    cs = cs.map((c, k) => (sum[k][3] ? sum[k].slice(0, 3).map((v) => Math.round(v / sum[k][3])) : c));
  }
  return { r, n, colors: cs, idx };
}

export class PaintJob {
  /** o: { pose, flip, x, y (top left, logical px), coat: [rgb, rgb], pots: how many } */
  constructor({ pose = 'loaf', flip = false, x = 0, y = 0, coat = [[222, 120, 40], [250, 226, 190]], pots = 3 } = {}) {
    Object.assign(this, { pose, flip, x, y, coat });
    this.pots = Array(pots).fill(null); // { rgb, sx, sy }
    this.strokes = [];
    this.stamps = new Map(); // "sx,sy" -> cut stamp
    this.px = null; // the room's pixels, needed for stamps
    this.reset();
  }

  get w() { return POSES[this.pose].w; }
  get h() { return POSES[this.pose].h; }
  get base() { return poseMap(this.pose, SCALE, this.flip); }

  reset() { this.map = this.base.map.slice(); this.inks = []; this.stamps.clear(); for (const s of this.strokes) this.apply(s); }

  setPose(pose, flip = this.flip) { this.pose = pose; this.flip = flip; this.strokes = []; this.reset(); }

  ink(rgb) { let i = this.inks.findIndex((c) => c[0] === rgb[0] && c[1] === rgb[1] && c[2] === rgb[2]); if (i < 0) { i = this.inks.length; this.inks.push(rgb); } return i + FIRST_INK; }

  colorOf(v) { return v === 1 ? this.coat[0] : v === 2 ? this.coat[1] : this.inks[v - FIRST_INK]; }

  /** Is anything painted with this pot? */
  potLocked(i) { return this.strokes.some((s) => s.pot === i); }

  dip(i, px, sx, sy) { const rgb = pickColor(px, sx, sy); this.pots[i] = { rgb, sx: Math.round(sx), sy: Math.round(sy) }; this.recolor(i, rgb); return true; }

  /** Everything painted with pot i takes on its new colour. */
  recolor(i, rgb) { let n = 0; for (const s of this.strokes) if (s.pot === i && s.t !== 'stamp') { s.rgb = rgb; n++; } if (n) this.reset(); return n > 0; }

  /** Adds a stroke: {t:'dunk', pot} | {t:'brush', pot, r, pts:[[x,y],...]} | {t:'stamp', sx, sy, x, y}. Points are in the cat's box. */
  add(s) { this.strokes.push(s); this.apply(s); return s; }

  /** Extends the last brush stroke by a point and paints only the new bit. */
  extend(x, y) { const s = this.strokes[this.strokes.length - 1]; const a = s.pts[s.pts.length - 1]; s.pts.push([x, y]); this.seg(a, [x, y], s.r, this.ink(s.rgb)); }

  undo() { const s = this.strokes.pop(); if (s) this.reset(); return !!s; }
  wash() { this.strokes = []; this.reset(); }

  apply(s) {
    const { map } = this;
    if (s.t === 'stamp') {
      const key = `${s.sx},${s.sy}`; let st = this.stamps.get(key);
      if (!st) { if (!this.px) return; st = cutStamp(this.px, s.sx, s.sy); this.stamps.set(key, st); }
      const { w, h } = this.base; const cols = st.colors.map((c) => this.ink(c));
      const x0 = Math.round((s.x - st.r) * SCALE); const y0 = Math.round((s.y - st.r) * SCALE); const N = st.n * SCALE;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const X = x0 + x; const Y = y0 + y; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const k = st.idx[Math.floor(y / SCALE) * st.n + Math.floor(x / SCALE)]; const i = Y * w + X; if (k && map[i]) map[i] = cols[k - 1]; }
      return;
    }
    if (s.pot !== undefined && !s.rgb) s.rgb = this.pots[s.pot].rgb;
    const v = this.ink(s.rgb);
    if (s.t === 'dunk') { for (let i = 0; i < map.length; i++) if (map[i]) map[i] = v; return; }
    if (s.pts.length === 1) this.seg(s.pts[0], s.pts[0], s.r, v);
    for (let i = 0; i + 1 < s.pts.length; i++) this.seg(s.pts[i], s.pts[i + 1], s.r, v);
  }

  // A round brush swept from a to b, with a slightly ragged edge.
  seg(a, b, r, v) {
    const { w, h } = this.base; const { map } = this; const S = SCALE;
    const ax = a[0] * S; const ay = a[1] * S; const bx = b[0] * S; const by = b[1] * S; const R = r * S;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - R - 1)); const x1 = Math.min(w - 1, Math.ceil(Math.max(ax, bx) + R + 1));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by) - R - 1)); const y1 = Math.min(h - 1, Math.ceil(Math.max(ay, by) + R + 1));
    const dx = bx - ax; const dy = by - ay; const L = dx * dx + dy * dy || 1e-6; const soft = Math.min(2.2, R * 0.16);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * w + x; if (!map[i] || map[i] === v) continue;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L));
      const d = Math.hypot(x - ax - t * dx, y - ay - t * dy);
      if (d < R - soft || (d < R && rough(x >> 1, y >> 1) > (d - R + soft) / soft)) map[i] = v;
    }
  }

  /** How much of the cat still shows its own coat, 0 to 1. */
  bare() { let n = 0; let t = 0; const { map } = this; for (let i = 0; i < map.length; i++) if (map[i]) { t++; if (map[i] < FIRST_INK) n++; } return n / t; }

  toJSON() { const { pose, flip, x, y, coat, pots, strokes } = this; return { pose, flip, x, y, coat, pots, strokes }; }
  static from(o, px) { const j = new PaintJob({ ...o, pots: o.pots.length }); j.pots = o.pots.map((p) => p && { ...p }); j.px = px; j.strokes = o.strokes.map((s) => ({ ...s })); j.reset(); return j; }
}
