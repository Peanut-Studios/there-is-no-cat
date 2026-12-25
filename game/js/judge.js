// The owner's eye. It compares the painted cat with the room that is really behind it, pixel by pixel,
// after both are blurred to the owner's eyesight. Pure: runs in Node.
import { SCALE, FIRST_INK } from './paint.js';
import { poseMap } from './poses.js';

export const CELL = 4; // logical pixels per comparison cell
const LIN = new Float32Array(256); for (let i = 0; i < 256; i++) { const c = i / 255; LIN[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }

// Linear RGB to OKLab, with colour differences weighted up so a wrong hue counts as much as a wrong tone.
const HUE = 1.8;
function lab(r, g, b, out, i) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b); const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b); const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  out[i] = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s; out[i + 1] = HUE * (1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s); out[i + 2] = HUE * (0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s);
}
export function labOf(rgb) { const o = [0, 0, 0]; lab(LIN[rgb[0]], LIN[rgb[1]], LIN[rgb[2]], o, 0); return o; }

// The room behind a box and a margin round it, as mean linear colour per cell.
function behind(px, x, y, gw, gh) {
  const out = new Float32Array(gw * gh * 3); const X0 = Math.round(x) - PAD * CELL; const Y0 = Math.round(y) - PAD * CELL;
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    let r = 0; let g = 0; let b = 0;
    for (let v = 0; v < CELL; v++) for (let u = 0; u < CELL; u++) {
      const xx = Math.max(0, Math.min(px.w - 1, X0 + i * CELL + u)); const yy = Math.max(0, Math.min(px.h - 1, Y0 + j * CELL + v)); const k = (yy * px.w + xx) * 4;
      r += LIN[px.data[k]]; g += LIN[px.data[k + 1]]; b += LIN[px.data[k + 2]];
    }
    const n = CELL * CELL; const o = (j * gw + i) * 3; out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n;
  }
  return out;
}

/** Blurs ch channels of a gw x gh grid; sigma in cells. Outside the grid counts as the edge. */
function blur(d, gw, gh, sigma, ch = 3) {
  if (sigma < 0.3) return d;
  const R = Math.ceil(sigma * 2.4); const k = []; let s = 0; for (let i = -R; i <= R; i++) { const v = Math.exp(-(i * i) / (2 * sigma * sigma)); k.push(v); s += v; } for (let i = 0; i < k.length; i++) k[i] /= s;
  const t = new Float32Array(d.length); const o = new Float32Array(d.length); const cl = (v, m) => (v < 0 ? 0 : v > m ? m : v);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) for (let i = -R; i <= R; i++) { const a = (y * gw + x) * ch; const b = (y * gw + cl(x + i, gw - 1)) * ch; const q = k[i + R]; for (let c = 0; c < ch; c++) t[a + c] += d[b + c] * q; }
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) for (let i = -R; i <= R; i++) { const a = (y * gw + x) * ch; const b = (cl(y + i, gh - 1) * gw + x) * ch; const q = k[i + R]; for (let c = 0; c < ch; c++) o[a + c] += t[b + c] * q; }
  return o;
}
function toLab(d) { const o = new Float32Array(d.length); for (let i = 0; i < d.length; i += 3) lab(d[i], d[i + 1], d[i + 2], o, i); return o; }

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const LOW = 0.026; const HIGH = 0.13; // a difference below LOW is invisible, above HIGH it is glaring
const PAD = 5; // cells of the room round the cat that the eye takes in too
const WOBBLE = 1.05; // how far a shape may be off its place before it is noticed, as a share of the blur
const TOP = 0.16; // the worst part of the cat counts as much as all of it together

// The cells within r of the middle one.
const discs = new Map();
function disc(r, gw) { const key = `${r.toFixed(2)},${gw}`; let d = discs.get(key); if (!d) { d = []; const R = Math.min(PAD, Math.floor(r)); for (let v = -R; v <= R; v++) for (let u = -R; u <= R; u++) if (u * u + v * v <= r * r + 0.01) d.push(v * gw + u); d.sort((a, b) => Math.abs(a) - Math.abs(b)); discs.set(key, d); } return d; }

/** How the eye compares two pictures (OKLab per cell). For every cell of the cat it asks two things: is this colour anywhere
 *  near here in the room (if not, it is `extra`), and is the room's colour anywhere near here on the picture (if not, something
 *  is `missing`)? "Near" forgives wobbly shapes and thin slivers at the cat's edge, but never a shape that is not there at all. */
function compare(A, B, cover, gw, gh, near) {
  const D = disc(near, gw); const n = new Float32Array(cover.length); const missing = new Float32Array(cover.length); const extra = new Float32Array(cover.length); const list = []; let sum = 0; let wt = 0;
  for (let y = PAD; y < gh - PAD; y++) for (let x = PAD; x < gw - PAD; x++) {
    const i = y * gw + x; const c = cover[i]; if (c < 0.02) continue; const k = i * 3; let m = 9; let e = 9;
    for (const d of D) { const q = k + d * 3; const a = (A[k] - B[q]) ** 2 + (A[k + 1] - B[q + 1]) ** 2 + (A[k + 2] - B[q + 2]) ** 2; if (a < m) m = a; const b = (B[k] - A[q]) ** 2 + (B[k + 1] - A[q + 1]) ** 2 + (B[k + 2] - A[q + 2]) ** 2; if (b < e) e = b; if (m < 1e-4 && e < 1e-4) break; }
    missing[i] = Math.sqrt(m); extra[i] = Math.sqrt(e); const v = smooth(LOW, HIGH, Math.max(missing[i], extra[i])); n[i] = v; if (c > 0.35) { list.push(v); sum += v * c; wt += c; }
  }
  list.sort((p, q) => q - p); const top = Math.max(1, Math.round(list.length * TOP)); let t = 0; for (let i = 0; i < top; i++) t += list[i];
  return { cells: n, missing, extra, notice: Math.min(1, 0.5 * (sum / wt) + 0.5 * (t / top)) };
}

/** Compares a paint job with the room. sharp = blur radius of the owner's eyes in pixels (big = short-sighted). */
export function judge(px, job, sharp = 8) {
  const base = job.base; const gw = Math.ceil(job.w / CELL) + PAD * 2; const gh = Math.ceil(job.h / CELL) + PAD * 2; const cover = new Float32Array(gw * gh); const bare = new Float32Array(gw * gh);
  const bg = behind(px, job.x, job.y, gw, gh); const pic = bg.slice(); const C = CELL * SCALE; const pal = [null, job.coat[0], job.coat[1], ...job.inks].map((c) => c && [LIN[c[0]], LIN[c[1]], LIN[c[2]]]);
  for (let j = PAD; j < gh - PAD; j++) for (let i = PAD; i < gw - PAD; i++) {
    let r = 0; let g = 0; let b = 0; let n = 0; let u = 0; const q = j * gw + i; const X = (i - PAD) * C; const Y = (j - PAD) * C;
    for (let y = Y; y < Y + C && y < base.h; y++) for (let x = X; x < X + C && x < base.w; x++) { const v = job.map[y * base.w + x]; if (!v) continue; const c = pal[v]; r += c[0]; g += c[1]; b += c[2]; n++; if (v < FIRST_INK) u++; }
    if (!n) continue; const f = n / (C * C); cover[q] = f; bare[q] = u / n; const k = q * 3; pic[k] = (r / n) * f + bg[k] * (1 - f); pic[k + 1] = (g / n) * f + bg[k + 1] * (1 - f); pic[k + 2] = (b / n) * f + bg[k + 2] * (1 - f);
  }
  const A = toLab(blur(bg, gw, gh, sharp / CELL)); const B = toLab(blur(pic, gw, gh, sharp / CELL)); const res = compare(A, B, cover, gw, gh, (sharp / CELL) * WOBBLE);
  return { notice: res.notice, match: Math.round((1 - res.notice) * 100), worst: worst(res, cover, bare, A, B, bg, gw, gh) };
}

// The patch that gave the cat away, and why. was: the colour that belongs there.
function worst(res, cover, bare, A, B, bg, gw, gh) {
  const R = 5; let best = null; let bs = 0; const n = res.cells;
  for (let y = PAD + 1; y < gh - PAD; y += 2) for (let x = PAD + 1; x < gw - PAD; x += 2) {
    let s = 0; let c = 0; for (let v = -R; v <= R; v++) for (let u = -R; u <= R; u++) { const X = x + u; const Y = y + v; if (X < 0 || Y < 0 || X >= gw || Y >= gh || u * u + v * v > R * R) continue; const i = Y * gw + X; if (cover[i] > 0.35) { s += n[i]; c++; } }
    if (c > 14 && s / (c + 12) > bs) { bs = s / (c + 12); best = [x, y]; }
  }
  if (!best) return null;
  let L = 0; let H = 0; let U = 0; let mi = 0; let ex = 0; let c = 0; let top = 0; let ti = 0; const near = [];
  for (let v = -R; v <= R; v++) for (let u = -R; u <= R; u++) { const X = best[0] + u; const Y = best[1] + v; if (X < 0 || Y < 0 || X >= gw || Y >= gh) continue; const i = Y * gw + X; if (cover[i] <= 0.35) continue; const k = i * 3; L += B[k] - A[k]; H += Math.hypot(B[k + 1] - A[k + 1], B[k + 2] - A[k + 2]); U += bare[i]; mi += res.missing[i]; ex += res.extra[i]; c++; near.push(i); if (res.missing[i] > top) { top = res.missing[i]; ti = i; } }
  L /= c; H /= c; mi /= c; ex /= c; let why = 'color';
  if (U / c > 0.45) why = 'bare'; else if (mi > ex * 1.5 && top > HIGH * 0.6) why = 'missing'; else if (ex > mi * 1.5) why = 'extra'; else if (Math.abs(L) > 0.05 && Math.abs(L) > H * 0.8) why = L > 0 ? 'light' : 'dark'; else if (Math.abs(L) < 0.03 && H < 0.05) why = 'pattern';
  // the colour that belongs there: the mean of what is behind the most wrong cells
  const w = near.filter((i) => res.missing[i] > top * 0.7); const was = [0, 1, 2].map((k) => gamma((w.length ? w : [ti]).reduce((a, i) => a + bg[i * 3 + k], 0) / Math.max(1, w.length)));
  return { x: (best[0] - PAD + 0.5) * CELL, y: (best[1] - PAD + 0.5) * CELL, r: R * CELL, amount: bs, why, was };
}
const gamma = (v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));

/** How hard a place is. flat: how much a cat painted in the best single colour would still stand out, 0 to 1.
 *  busy: how much of the place is edges, 0 to 1 (one straight edge is little, a pattern is a lot). */
export function nerve(px, pose, flip, x, y, sharp = 8) {
  const m = poseMap(pose, 1, flip); const gw = Math.ceil(m.w / CELL) + PAD * 2; const gh = Math.ceil(m.h / CELL) + PAD * 2; const bg = behind(px, x, y, gw, gh); const cover = new Float32Array(gw * gh); const rest = bg.slice(); const sum = [0, 0, 0]; let n = 0;
  for (let j = PAD; j < gh - PAD; j++) for (let i = PAD; i < gw - PAD; i++) { let c = 0; for (let v = 0; v < CELL; v++) for (let u = 0; u < CELL; u++) { const X = (i - PAD) * CELL + u; const Y = (j - PAD) * CELL + v; if (X < m.w && Y < m.h && m.map[Y * m.w + X]) c++; } const q = j * gw + i; const f = c / (CELL * CELL); cover[q] = f; for (let k = 0; k < 3; k++) { sum[k] += bg[q * 3 + k] * f; rest[q * 3 + k] *= 1 - f; } n += f; }
  const sg = sharp / CELL; const A = toLab(blur(bg, gw, gh, sg)); const R = blur(rest, gw, gh, sg); const F = blur(cover, gw, gh, sg, 1); const near = sg * WOBBLE; const pic = new Float32Array(bg.length);
  const tryFlat = (c) => { for (let q = 0; q < cover.length; q++) for (let k = 0; k < 3; k++) pic[q * 3 + k] = R[q * 3 + k] + c[k] * F[q]; return compare(A, toLab(pic), cover, gw, gh, near).notice; };
  // candidates: the average, and the colours that are really there
  const seen = []; let flat = tryFlat(sum.map((v) => v / n)); const step = Math.max(1, Math.floor(cover.length / 40));
  for (let q = step >> 1; q < cover.length && seen.length < 6; q += step) if (cover[q] > 0.6) { const c = [A[q * 3], A[q * 3 + 1], A[q * 3 + 2]]; if (seen.some((s) => Math.hypot(s[0] - c[0], s[1] - c[1], s[2] - c[2]) < 0.06)) continue; seen.push(c); flat = Math.min(flat, tryFlat([bg[q * 3], bg[q * 3 + 1], bg[q * 3 + 2]])); }
  let e = 0; let t = 0; for (let j = PAD; j < gh - PAD; j++) for (let i = PAD; i < gw - PAD; i++) { const q = j * gw + i; if (cover[q] < 0.35) continue; t++; const k = q * 3; const d = (o) => Math.hypot(A[k + 3 * o] - A[k - 3 * o], A[k + 1 + 3 * o] - A[k + 1 - 3 * o], A[k + 2 + 3 * o] - A[k + 2 - 3 * o]); e += smooth(0.03, 0.12, Math.max(d(1), d(gw)) * (sg > 1 ? sg : 1)); }
  return { flat, busy: Math.min(1, e / t / 0.55) };
}
