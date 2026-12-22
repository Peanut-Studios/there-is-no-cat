// The gouache kit: flat, opaque shapes with hand-cut edges, brush streaks and pooled pigment.
// Everything in the rooms is drawn with it, in logical pixels (the stage is 1280 x 590).
import { makeRng } from './rng.js';
import { flatten } from './shapes.js';

export const hex = (c) => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
export const toHex = (r, g, b) => `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
export function mix(a, b, t) { const p = hex(a); const q = hex(b); return toHex(...p.map((v, i) => v + (q[i] - v) * t)); }
export const dark = (c, t = 0.18) => mix(c, '#1c1a2e', t);
export const light = (c, t = 0.18) => mix(c, '#fff6df', t);

let TEX = null;
// Streaky brush noise: one dark and one light canvas (alpha = noise), tiled over every shape.
function textures() {
  if (TEX) return TEX;
  const N = 512; const rng = makeRng(7);
  const layer = (gx, gy) => {
    const v = new Float32Array(gx * gy); for (let i = 0; i < v.length; i++) v[i] = rng.next();
    const out = new Float32Array(N * N); const s = (t) => t * t * (3 - 2 * t);
    for (let y = 0; y < N; y++) {
      const fy = (y / N) * gy; const y0 = fy | 0; const ty = s(fy - y0); const y1 = (y0 + 1) % gy;
      for (let x = 0; x < N; x++) {
        const fx = (x / N) * gx; const x0 = fx | 0; const tx = s(fx - x0); const x1 = (x0 + 1) % gx;
        const a = v[y0 * gx + x0]; const b = v[y0 * gx + x1]; const c = v[y1 * gx + x0]; const d = v[y1 * gx + x1];
        out[y * N + x] = a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
      }
    }
    return out;
  };
  const a = layer(5, 7); const b = layer(12, 90); const c = layer(30, 200); const d = layer(256, 256);
  const mk = (rgb, f) => {
    const cv = document.createElement('canvas'); cv.width = N; cv.height = N; const x = cv.getContext('2d'); const im = x.createImageData(N, N);
    for (let i = 0; i < N * N; i++) {
      const v = a[i] * 0.34 + b[i] * 0.3 + c[i] * 0.2 + d[i] * 0.16 - 0.5;
      im.data[i * 4] = rgb[0]; im.data[i * 4 + 1] = rgb[1]; im.data[i * 4 + 2] = rgb[2]; im.data[i * 4 + 3] = Math.max(0, Math.min(255, f(v) * 255));
    }
    x.putImageData(im, 0, 0); return cv;
  };
  TEX = { dark: mk([40, 24, 50], (v) => Math.max(0, v) * 1.5), light: mk([255, 246, 220], (v) => Math.max(0, -v) * 1.7) };
  return TEX;
}

/** Lays the brush texture over whatever is already on ctx (used for the painted cat, so it matches the room). */
export function brushOver(ctx, x, y, w, h, amt = 1) {
  const t = textures(); ctx.save(); ctx.globalAlpha = 0.27 * amt;
  ctx.fillStyle = ctx.createPattern(t.dark, 'repeat'); ctx.fillRect(x, y, w, h);
  ctx.fillStyle = ctx.createPattern(t.light, 'repeat'); ctx.fillRect(x, y, w, h);
  ctx.restore();
}

export class Gouache {
  constructor(ctx, seed = 1) { this.c = ctx; this.r = makeRng(seed); this.t = textures(); }

  rnd(a, b) { return a + (b - a) * this.r.next(); }

  // A polygon with a slightly wandering, hand-cut edge.
  edge(poly, wob) {
    const out = []; const n = poly.length; const r = this.r;
    let ox = 0; let oy = 0; const jx = []; const total = [];
    for (let i = 0; i < n; i++) {
      const a = poly[i]; const b = poly[(i + 1) % n]; const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const k = Math.max(1, Math.round(d / 13));
      for (let j = 0; j < k; j++) { total.push([a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k]); }
    }
    for (const p of total) {
      ox = ox * 0.72 + (r.next() - 0.5) * wob * 1.3; oy = oy * 0.72 + (r.next() - 0.5) * wob * 1.3; jx.push([ox, oy]);
      out.push([p[0] + ox, p[1] + oy]);
    }
    return out;
  }

  path(poly) { const p = new Path2D(); poly.forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1]))); p.closePath(); return p; }

  /** Fills a polygon like a gouache shape. o: wob edge wobble, tex texture strength, pool edge pigment, inside(g) draws clipped content. */
  poly(poly, color, o = {}) {
    const c = this.c; const { wob = 1.4, tex = 1, pool = 1, inside = null } = o;
    const p = this.path(wob ? this.edge(poly, wob) : poly);
    c.save(); c.globalAlpha = o.a ?? 1; c.fillStyle = color; c.fill(p); c.clip(p);
    if (inside) inside(this);
    if (tex) {
      const dx = this.rnd(0, 512) | 0; const dy = this.rnd(0, 512) | 0; const turn = o.turn;
      c.save(); c.translate(dx, dy); if (turn) c.rotate(turn);
      c.globalAlpha = 0.27 * tex; c.fillStyle = c.createPattern(this.t.dark, 'repeat'); c.fillRect(-2600, -2600, 5200, 5200);
      c.fillStyle = c.createPattern(this.t.light, 'repeat'); c.fillRect(-2600, -2600, 5200, 5200); c.restore();
    }
    if (pool) { c.globalAlpha = 0.13 * pool; c.strokeStyle = '#2a1830'; c.lineWidth = 3; c.lineJoin = 'round'; c.stroke(p); }
    c.restore();
    return p;
  }

  shape(pts, color, o) { return this.poly(flatten(pts, 7), color, o); }
  rect(x, y, w, h, color, o) { return this.poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], color, o); }
  quad(a, b, c, d, color, o) { return this.poly([a, b, c, d], color, o); }
  ell(x, y, rx, ry, color, o = {}) {
    const n = Math.max(10, Math.round((rx + ry) / 5)); const p = []; const a0 = o.rot || 0;
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; const u = Math.cos(a) * rx; const v = Math.sin(a) * ry; p.push([x + u * Math.cos(a0) - v * Math.sin(a0), y + u * Math.sin(a0) + v * Math.cos(a0)]); }
    return this.poly(p, color, { wob: Math.min(1.4, (rx + ry) / 26), ...o });
  }
  round(x, y, w, h, r, color, o) {
    const p = []; r = Math.min(r, w / 2, h / 2);
    for (const [cx, cy, a0] of [[x + w - r, y + r, -Math.PI / 2], [x + w - r, y + h - r, 0], [x + r, y + h - r, Math.PI / 2], [x + r, y + r, Math.PI]]) for (let i = 0; i <= 6; i++) { const a = a0 + (i / 6) * (Math.PI / 2); p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    return this.poly(p, color, o);
  }
  /** A brush stroke along points, w wide, with a dry, ragged end when dry > 0. */
  line(pts, w, color, o = {}) {
    const c = this.c; c.save(); c.strokeStyle = color; c.lineCap = o.cap || 'round'; c.lineJoin = 'round'; c.globalAlpha = o.a ?? 1;
    const seg = []; for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i]; const b = pts[i + 1]; const k = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 12)); for (let j = 0; j < k; j++) seg.push([a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k]); }
    seg.push(pts[pts.length - 1]);
    const q = seg.map((p) => [p[0] + this.rnd(-0.5, 0.5), p[1] + this.rnd(-0.5, 0.5)]);
    for (let i = 0; i + 1 < q.length; i++) { c.lineWidth = Math.max(0.6, w * this.rnd(0.86, 1.1)); c.beginPath(); c.moveTo(q[i][0], q[i][1]); c.lineTo(q[i + 1][0], q[i + 1][1]); c.stroke(); }
    c.restore();
  }
  curve(pts, w, color, o) { const f = flatten(pts, 8); return this.line(f.slice(0, Math.max(2, Math.ceil(f.length * (1 - 1 / pts.length)))), w, color, o); }
  /** Dry-brush hatching: a few broken bristle lines, for highlights and wood grain. */
  dry(x, y, w, h, color, n = 5, o = {}) {
    for (let i = 0; i < n; i++) {
      const v = o.v; const a = this.rnd(0, 0.35); const b = this.rnd(0.6, 1); const t = (i + this.rnd(0.2, 0.8)) / n;
      const p = v ? [[x + t * w, y + a * h], [x + t * w + this.rnd(-1, 1), y + b * h]] : [[x + a * w, y + t * h], [x + b * w, y + t * h + this.rnd(-1, 1)]];
      this.line(p, o.w || 2, color, { a: o.a ?? 0.5 });
    }
  }
}
