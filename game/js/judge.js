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

// The room behind a box, as mean linear colour per cell.
function behind(px, x, y, cw, ch) {
  const out = new Float32Array(cw * ch * 3); const X0 = Math.round(x); const Y0 = Math.round(y);
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
    let r = 0; let g = 0; let b = 0;
    for (let v = 0; v < CELL; v++) for (let u = 0; u < CELL; u++) {
      const xx = Math.max(0, Math.min(px.w - 1, X0 + i * CELL + u)); const yy = Math.max(0, Math.min(px.h - 1, Y0 + j * CELL + v)); const k = (yy * px.w + xx) * 4;
      r += LIN[px.data[k]]; g += LIN[px.data[k + 1]]; b += LIN[px.data[k + 2]];
    }
    const n = CELL * CELL; const o = (j * cw + i) * 3; out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n;
  }
  return out;
}

function blur(d, cw, ch, sigma) {
  if (sigma < 0.3) return d;
  const R = Math.ceil(sigma * 2.4); const k = []; let s = 0; for (let i = -R; i <= R; i++) { const v = Math.exp(-(i * i) / (2 * sigma * sigma)); k.push(v); s += v; } for (let i = 0; i < k.length; i++) k[i] /= s;
  const t = new Float32Array(d.length); const o = new Float32Array(d.length);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) for (let i = -R; i <= R; i++) { const xx = x + i; if (xx < 0 || xx >= cw) continue; const a = (y * cw + x) * 3; const b = (y * cw + xx) * 3; const q = k[i + R]; t[a] += d[b] * q; t[a + 1] += d[b + 1] * q; t[a + 2] += d[b + 2] * q; }
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) for (let i = -R; i <= R; i++) { const yy = y + i; if (yy < 0 || yy >= ch) continue; const a = (y * cw + x) * 3; const b = (yy * cw + x) * 3; const q = k[i + R]; o[a] += t[b] * q; o[a + 1] += t[b + 1] * q; o[a + 2] += t[b + 2] * q; }
  return o;
}

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const LOW = 0.028; const HIGH = 0.17; // a difference below LOW is invisible, above HIGH it is glaring

// Turns per-cell colour differences into how noticeable the cat is, 0 to 1.
function notice(diff, cover, cw, ch, sharp) {
  const b = blur(diff, cw, ch, sharp / CELL); const n = new Float32Array(cw * ch); const list = []; let sum = 0; let wt = 0;
  for (let i = 0; i < n.length; i++) { const c = cover[i]; const v = smooth(LOW, HIGH, Math.hypot(b[i * 3], b[i * 3 + 1], b[i * 3 + 2])); n[i] = v; if (c > 0.35) { list.push(v); sum += v * c; wt += c; } }
  list.sort((p, q) => q - p); const top = Math.max(1, Math.round(list.length * 0.16)); let t = 0; for (let i = 0; i < top; i++) t += list[i];
  return { cells: n, blurred: b, notice: Math.min(1, 0.5 * (sum / wt) + 0.5 * (t / top)) };
}

/** Compares a paint job with the room. sharp = blur radius of the owner's eyes in pixels (big = short-sighted). */
export function judge(px, job, sharp = 8) {
  const base = job.base; const cw = Math.ceil(job.w / CELL); const ch = Math.ceil(job.h / CELL);
  const bg = behind(px, job.x, job.y, cw, ch); const diff = new Float32Array(cw * ch * 3); const cover = new Float32Array(cw * ch); const bare = new Float32Array(cw * ch);
  const C = CELL * SCALE; const pal = [null, job.coat[0], job.coat[1], ...job.inks].map((c) => c && [LIN[c[0]], LIN[c[1]], LIN[c[2]]]);
  const A = [0, 0, 0]; const B = [0, 0, 0];
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
    let r = 0; let g = 0; let b = 0; let n = 0; let u = 0; const q = j * cw + i;
    for (let y = j * C; y < (j + 1) * C; y++) for (let x = i * C; x < (i + 1) * C; x++) { if (x >= base.w || y >= base.h) continue; const v = job.map[y * base.w + x]; if (!v) continue; const c = pal[v]; r += c[0]; g += c[1]; b += c[2]; n++; if (v < FIRST_INK) u++; }
    if (!n) continue; const f = n / (C * C); cover[q] = f; bare[q] = u / n;
    const k = q * 3; lab(bg[k], bg[k + 1], bg[k + 2], A, 0);
    lab((r / n) * f + bg[k] * (1 - f), (g / n) * f + bg[k + 1] * (1 - f), (b / n) * f + bg[k + 2] * (1 - f), B, 0);
    diff[k] = B[0] - A[0]; diff[k + 1] = B[1] - A[1]; diff[k + 2] = B[2] - A[2];
  }
  const res = notice(diff, cover, cw, ch, sharp);
  return { notice: res.notice, match: Math.round((1 - res.notice) * 100), cw, ch, cells: res.cells, cover, worst: worst(res, cover, bare, diff, cw, ch, sharp) };
}

// The patch that gave the cat away, and why.
function worst(res, cover, bare, diff, cw, ch, sharp) {
  const R = 5; let best = null; let bs = 0; const n = res.cells;
  for (let y = 2; y < ch - 1; y += 2) for (let x = 2; x < cw - 1; x += 2) {
    let s = 0; let c = 0; for (let v = -R; v <= R; v++) for (let u = -R; u <= R; u++) { const X = x + u; const Y = y + v; if (X < 0 || Y < 0 || X >= cw || Y >= ch || u * u + v * v > R * R) continue; const i = Y * cw + X; if (cover[i] > 0.35) { s += n[i]; c++; } }
    if (c > 14 && s / (c + 12) > bs) { bs = s / (c + 12); best = [x, y]; }
  }
  if (!best) return null;
  let L = 0; let aL = 0; let U = 0; let c = 0; let H = 0;
  for (let v = -R; v <= R; v++) for (let u = -R; u <= R; u++) { const X = best[0] + u; const Y = best[1] + v; if (X < 0 || Y < 0 || X >= cw || Y >= ch) continue; const i = Y * cw + X; if (cover[i] <= 0.35) continue; L += diff[i * 3]; aL += Math.hypot(diff[i * 3], diff[i * 3 + 1], diff[i * 3 + 2]); H += Math.hypot(diff[i * 3 + 1], diff[i * 3 + 2]); U += bare[i]; c++; }
  void sharp;
  const mean = L / c; let why = 'color';
  if (U / c > 0.45) why = 'bare'; else if (Math.abs(mean) < 0.045 && aL / c > 0.07) why = 'pattern'; else if (mean > 0.05 && Math.abs(mean) > (H / c) * 0.8) why = 'light'; else if (mean < -0.05 && Math.abs(mean) > (H / c) * 0.8) why = 'dark';
  return { x: best[0] * CELL, y: best[1] * CELL, r: R * CELL, amount: bs, why };
}

/** How hard a place is: how much a cat painted in one flat colour (the room's average there) would still stand out. */
export function nerve(px, pose, flip, x, y, sharp = 8) {
  const m = poseMap(pose, 1, flip); const cw = Math.ceil(m.w / CELL); const ch = Math.ceil(m.h / CELL); const bg = behind(px, x, y, cw, ch);
  const cover = new Float32Array(cw * ch); let r = 0; let g = 0; let b = 0; let n = 0; const L = new Float32Array(cw * ch * 3);
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) { let c = 0; for (let v = 0; v < CELL; v++) for (let u = 0; u < CELL; u++) { const X = i * CELL + u; const Y = j * CELL + v; if (X < m.w && Y < m.h && m.map[Y * m.w + X]) c++; } const q = j * cw + i; const f = c / 16; cover[q] = f; lab(bg[q * 3], bg[q * 3 + 1], bg[q * 3 + 2], L, q * 3); r += L[q * 3] * f; g += L[q * 3 + 1] * f; b += L[q * 3 + 2] * f; n += f; }
  // two candidates: the average, and the commonest colour (the cell nearest to most others)
  const tryFlat = (c0) => { const d = new Float32Array(cw * ch * 3); for (let q = 0; q < cover.length; q++) for (let k = 0; k < 3; k++) d[q * 3 + k] = (c0[k] - L[q * 3 + k]) * cover[q]; return notice(d, cover, cw, ch, sharp).notice; };
  let best = tryFlat([r / n, g / n, b / n]); const seen = []; const step = Math.max(1, Math.floor(cover.length / 14));
  for (let q = step >> 1; q < cover.length; q += step) if (cover[q] > 0.6) { const c = [L[q * 3], L[q * 3 + 1], L[q * 3 + 2]]; if (seen.some((s) => Math.hypot(s[0] - c[0], s[1] - c[1], s[2] - c[2]) < 0.05)) continue; seen.push(c); best = Math.min(best, tryFlat(c)); }
  return best;
}
