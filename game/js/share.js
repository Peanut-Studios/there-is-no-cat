// Packs painted cats into short text: for the save file and for "find my cat" links. Pure except deflate.
// Bytes: version, room (255 = room of the day + yyyymmdd as 4 bytes), cats, then per cat: who, pose + flip, x, y, coat,
// colours, strokes. Points are half pixels, stored as differences.
import { PaintJob, BRUSHES } from './paint.js';
import { POSE_IDS } from './poses.js';
import { CATS } from './data.js';

const VERSION = 1; const SIZES = Object.values(BRUSHES);

class Writer {
  constructor() { this.b = []; }
  u8(v) { this.b.push(v & 255); } u16(v) { this.u8(v >> 8); this.u8(v); }
  vu(v) { while (v > 127) { this.b.push((v & 127) | 128); v >>>= 7; } this.b.push(v); }
  vi(v) { this.vu(v < 0 ? -v * 2 - 1 : v * 2); }
}
class Reader {
  constructor(b) { this.b = b; this.i = 0; }
  u8() { if (this.i >= this.b.length) throw new Error('short'); return this.b[this.i++]; } u16() { return (this.u8() << 8) | this.u8(); }
  vu() { let v = 0; let s = 0; for (;;) { const c = this.u8(); v |= (c & 127) << s; if (c < 128) return v; s += 7; if (s > 28) throw new Error('bad'); } }
  vi() { const v = this.vu(); return v & 1 ? -(v + 1) / 2 : v / 2; }
}

/** Drops points that lie on a straight line (within tol). */
export function thin(pts, tol = 0.7) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = 1; keep[pts.length - 1] = 1; const st = [[0, pts.length - 1]];
  while (st.length) { const [a, b] = st.pop(); const [ax, ay] = pts[a]; const dx = pts[b][0] - ax; const dy = pts[b][1] - ay; const L = Math.hypot(dx, dy); let m = tol; let k = -1; for (let i = a + 1; i < b; i++) { const px = pts[i][0] - ax; const py = pts[i][1] - ay; const t = L ? Math.max(0, Math.min(1, (px * dx + py * dy) / (L * L))) : 0; const d = Math.hypot(px - t * dx, py - t * dy); if (d > m) { m = d; k = i; } } if (k > 0) { keep[k] = 1; st.push([a, k], [k, b]); } }
  return pts.filter((_, i) => keep[i]);
}

/** cats: [{ cat, job }], where: { room: index } or { day: yyyymmdd } */
export function pack(cats, where) {
  const w = new Writer(); w.u8(VERSION);
  if (where.day) { w.u8(255); w.u16(where.day >>> 16); w.u16(where.day & 65535); } else w.u8(where.room);
  w.u8(cats.length);
  for (const { cat, job } of cats) {
    w.u8(CATS.findIndex((c) => c.id === cat)); w.u8(POSE_IDS.indexOf(job.pose) * 2 + (job.flip ? 1 : 0)); w.u16(job.x); w.u16(job.y); for (const c of job.coat) c.forEach((v) => w.u8(v));
    const cols = []; const ci = (c) => { let i = cols.findIndex((q) => q.join() === c.join()); if (i < 0) { i = cols.length; cols.push(c); } return i; };
    const list = job.strokes.map((s) => ({ s, c: s.rgb ? ci(s.rgb) : 0 }));
    w.u8(cols.length); cols.forEach((c) => c.forEach((v) => w.u8(v))); w.vu(list.length);
    for (const { s, c } of list) {
      if (s.t === 'dunk') { w.u8(0); w.u8(c); } else if (s.t === 'stamp') { w.u8(1); w.u16(s.sx); w.u16(s.sy); w.vi(Math.round(s.x * 2)); w.vi(Math.round(s.y * 2)); } else { w.u8(2 + Math.max(0, SIZES.indexOf(s.r))); w.u8(c); const p = thin(s.pts); w.vu(p.length); let x = 0; let y = 0; for (const q of p) { const u = Math.round(q[0] * 2); const v = Math.round(q[1] * 2); w.vi(u - x); w.vi(v - y); x = u; y = v; } }
    }
  }
  return Uint8Array.from(w.b);
}

/** Reads what pack() wrote: { where, cats: [{ cat, data }] }; makeJobs() turns that into paint jobs once the room's pixels exist. */
export function unpack(bytes) {
  const r = new Reader(bytes); if (r.u8() !== VERSION) throw new Error('version');
  const rm = r.u8(); const where = rm === 255 ? { day: r.u16() * 65536 + r.u16() } : { room: rm }; const n = r.u8(); if (n < 1 || n > 3) throw new Error('cats'); const cats = [];
  for (let i = 0; i < n; i++) {
    const who = CATS[r.u8()]; const pf = r.u8(); const pose = POSE_IDS[pf >> 1]; if (!who || !pose) throw new Error('cat');
    const o = { cat: who.id, pose, flip: !!(pf & 1), x: r.u16(), y: r.u16(), coat: [[r.u8(), r.u8(), r.u8()], [r.u8(), r.u8(), r.u8()]], strokes: [] };
    const cols = []; const k = r.u8(); for (let j = 0; j < k; j++) cols.push([r.u8(), r.u8(), r.u8()]);
    const m = r.vu(); if (m > 4000) throw new Error('strokes');
    for (let j = 0; j < m; j++) { const t = r.u8(); if (t === 0) o.strokes.push({ t: 'dunk', rgb: cols[r.u8()] }); else if (t === 1) o.strokes.push({ t: 'stamp', sx: r.u16(), sy: r.u16(), x: r.vi() / 2, y: r.vi() / 2 }); else { const s = { t: 'brush', r: SIZES[t - 2], rgb: cols[r.u8()], pts: [] }; if (!s.r || !s.rgb) throw new Error('brush'); const c = r.vu(); if (c > 4000) throw new Error('points'); let x = 0; let y = 0; for (let q = 0; q < c; q++) { x += r.vi(); y += r.vi(); s.pts.push([x / 2, y / 2]); } if (s.pts.length) o.strokes.push(s); } }
    if (o.strokes.some((s) => s.t === 'dunk' && !s.rgb)) throw new Error('ink');
    cats.push(o);
  }
  return { where, cats };
}
export function makeJobs(cats, px) { return cats.map((o) => { const job = new PaintJob({ pose: o.pose, flip: o.flip, x: o.x, y: o.y, coat: o.coat, pots: 0 }); job.px = px; job.strokes = o.strokes; job.reset(); return { cat: o.cat, job }; }); }

const b64 = (b) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const pipe = async (b, S) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new S('deflate-raw'))).arrayBuffer());

export const packText = (cats, where) => `a${b64(pack(cats, where))}`; // for the save
export const unpackText = (t) => unpack(unb64(t.slice(1)));
/** The shortest text for a link. */
export async function toCode(text) { if (typeof CompressionStream !== 'function') return text; const z = `z${b64(await pipe(unb64(text.slice(1)), CompressionStream))}`; return z.length < text.length ? z : text; }
/** Reads a code or a whole link; null if it is not one. */
export async function fromCode(s) {
  try { const m = /(?:cat=)?([az][\w-]{20,})\s*$/.exec(String(s).trim()); if (!m) return null; const t = m[1]; if (t.length > 60000) return null; return unpack(t[0] === 'z' ? await pipe(unb64(t.slice(1)), DecompressionStream) : unb64(t.slice(1))); } catch { return null; }
}
