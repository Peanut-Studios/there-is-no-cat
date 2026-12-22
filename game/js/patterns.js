// Wallpapers, floors and fabrics. Each is (g, x, y, w, h, colors, size) and is drawn inside a clip.
import { dark, light, mix } from './gouache.js';

const flat = { tex: 0, pool: 0 };
const each = (x, y, w, h, s, f, sy = s) => { let j = 0; for (let v = y; v < y + h + sy; v += sy, j++) { let i = 0; for (let u = x; u < x + w + s; u += s, i++) f(u, v, i, j); } };

export const PATTERNS = {
  plain() {},
  stripes(g, x, y, w, h, c, s = 44) { for (let i = 0, u = x; u < x + w; u += s, i++) if (i % c.length) g.rect(u, y - 4, s, h + 8, c[i % c.length], { ...flat, wob: 1.6 }); },
  pinstripe(g, x, y, w, h, c, s = 46) { for (let u = x + s / 2; u < x + w; u += s) { g.rect(u, y - 4, s * 0.2, h + 8, c[1], flat); if (c[2]) g.rect(u + s * 0.32, y - 4, s * 0.09, h + 8, c[2], flat); } },
  bands(g, x, y, w, h, c, s = 44) { for (let i = 0, v = y; v < y + h; v += s, i++) if (i % c.length) g.rect(x - 4, v, w + 8, s, c[i % c.length], flat); },
  check(g, x, y, w, h, c, s = 46) { each(x, y, w, h, s, (u, v, i, j) => { if ((i + j) % 2) g.rect(u, v, s, s, c[1], { ...flat, wob: 1 }); }); },
  gingham(g, x, y, w, h, c, s = 34) {
    const m = mix(c[0], c[1], 0.5);
    each(x, y, w, h, s, (u, v, i, j) => { const k = (i % 2) + (j % 2); if (k) g.rect(u, v, s, s, k === 2 ? c[1] : m, { ...flat, wob: 0.8 }); });
  },
  diamonds(g, x, y, w, h, c, s = 64) { each(x, y, w, h, s, (u, v, i, j) => { const col = c[1 + ((i + j) % (c.length - 1))]; g.poly([[u, v - s * 0.72], [u + s / 2, v], [u, v + s * 0.72], [u - s / 2, v]], col, flat); }, s * 1.44); },
  polka(g, x, y, w, h, c, s = 58) { each(x, y, w, h, s, (u, v, i, j) => g.ell(u + (j % 2 ? s / 2 : 0), v, s * 0.23, s * 0.23, c[1 + ((i + j) % (c.length - 1))], flat), s * 0.8); },
  zigzag(g, x, y, w, h, c, s = 46) {
    for (let j = 0, v = y - s; v < y + h + s; v += s * 0.82, j++) {
      if (j % c.length === 0) continue;
      const a = []; const b = []; for (let i = 0, u = x - s; u < x + w + s; u += s / 2, i++) { const d = i % 2 ? s * 0.36 : 0; a.push([u, v + d]); b.push([u, v + d + s * 0.8]); }
      g.poly([...a, ...b.reverse()], c[j % c.length], { ...flat, wob: 0.8 });
    }
  },
  scallop(g, x, y, w, h, c, s = 60) {
    const rows = Math.ceil(h / (s * 0.42)) + 2;
    for (let j = rows; j >= 0; j--) for (let u = x - s + (j % 2 ? s / 2 : 0); u < x + w + s; u += s) { const v = y + j * s * 0.42; g.ell(u, v - s * 0.3, s * 0.52, s * 0.52, c[j % 2 ? 1 : 0], { ...flat, wob: 0.6 }); g.ell(u, v - s * 0.2, s * 0.24, s * 0.24, c[2] || dark(c[1]), { ...flat, wob: 0.5 }); }
  },
  daisies(g, x, y, w, h, c, s = 96) {
    each(x + s * 0.4, y + s * 0.4, w, h, s, (u, v, i, j) => {
      const cx = u + (j % 2 ? s / 2 : 0); const k = 1 + ((i + 2 * j) % (c.length - 2)); const n = 7; const a0 = g.rnd(0, 1);
      for (let p = 0; p < n; p++) { const a = a0 + (p / n) * Math.PI * 2; g.ell(cx + Math.cos(a) * s * 0.2, v + Math.sin(a) * s * 0.2, s * 0.15, s * 0.085, c[k], { ...flat, rot: a, wob: 0.6 }); }
      g.ell(cx, v, s * 0.1, s * 0.1, c[c.length - 1], { ...flat, wob: 0.5 });
    }, s * 0.86);
  },
  leaves(g, x, y, w, h, c, s = 88) {
    each(x, y, w, h, s, (u, v, i, j) => {
      const cx = u + (j % 2 ? s / 2 : 0); const f = (i + j) % 2 ? 1 : -1; const col = c[1 + ((i + j) % (c.length - 1))];
      g.line([[cx, v + s * 0.4], [cx + f * 3, v - s * 0.34]], 2.6, dark(col, 0.25));
      for (let k = -1; k < 3; k++) for (const d of [-1, 1]) g.ell(cx + d * s * 0.17, v + k * s * 0.17 - s * 0.1, s * 0.17, s * 0.068, col, { ...flat, rot: -d * 0.62, wob: 0.6 });
    }, s * 0.84);
  },
  atoms(g, x, y, w, h, c, s = 110) {
    each(x + s * 0.4, y + s * 0.4, w, h, s, (u, v, i, j) => {
      const cx = u + (j % 2 ? s / 2 : 0); const n = 8; const a0 = 0.2;
      for (let p = 0; p < n; p++) { const a = a0 + (p / n) * Math.PI * 2; const r = p % 2 ? 0.36 : 0.24; g.line([[cx, v], [cx + Math.cos(a) * s * r, v + Math.sin(a) * s * r]], 3, c[1]); g.ell(cx + Math.cos(a) * s * r, v + Math.sin(a) * s * r, s * 0.045, s * 0.045, c[2 + (p % (c.length - 2))], { ...flat, wob: 0.3 }); }
      g.ell(cx, v, s * 0.075, s * 0.075, c[2], { ...flat, wob: 0.4 });
    }, s * 0.8);
  },
  waves(g, x, y, w, h, c, s = 40) {
    for (let j = 0, v = y - s; v < y + h + s; v += s, j++) {
      if (j % c.length === 0) continue;
      const a = []; const b = []; for (let u = x - 10; u < x + w + 10; u += 10) { const d = Math.sin(u / (s * 0.62)) * s * 0.3; a.push([u, v + d]); b.push([u, v + d + s]); }
      g.poly([...a, ...b.reverse()], c[j % c.length], { ...flat, wob: 0.6 });
    }
  },
  tiles(g, x, y, w, h, c, s = 48) { each(x, y, w, h, s, (u, v, i, j) => { g.rect(u + 2, v + 2, s - 4, s - 4, (i * 7 + j * 5) % 11 === 0 && c[2] ? c[2] : g.r.next() < 0.3 ? light(c[1], 0.08) : c[1], { ...flat, wob: 0.8 }); }); },
  bricks(g, x, y, w, h, c, s = 60) { const t = s * 0.42; each(x - s, y, w + s, h, s, (u, v, i, j) => { g.rect(u + (j % 2 ? s / 2 : 0) + 2, v + 2, s - 4, t - 4, c[1 + (g.r.int(0, 99) % (c.length - 1))], { ...flat, wob: 1 }); }, t); },
  planks(g, x, y, w, h, c, s = 34) { for (let j = 0, v = y; v < y + h; v += s, j++) { g.rect(x - 4, v, w + 8, s - 3, c[1 + (j % (c.length - 1))], flat); g.dry(x, v, w, s, dark(c[1], 0.3), Math.ceil(w / 160), { a: 0.25, w: 1.6 }); for (let u = x + ((j * 137) % 220); u < x + w; u += 260) g.rect(u, v, 3, s, dark(c[0], 0.2), flat); } },
  panels(g, x, y, w, h, c, s = 92) { for (let u = x; u < x + w; u += s) { g.rect(u + 10, y + 14, s - 20, h - 28, c[1], flat); g.rect(u + 18, y + 22, s - 36, h - 44, c[0], flat); } },
  trellis(g, x, y, w, h, c, s = 70) {
    for (let u = x - h; u < x + w + h; u += s) { g.line([[u, y], [u + h, y + h]], 5, c[1]); g.line([[u, y + h], [u + h, y]], 5, c[1]); }
    if (c[2]) each(x, y, w, h, s, (u, v, i, j) => g.ell(u + (j % 2 ? s / 2 : 0) - ((h % s) / 2), v, 8, 8, c[2], flat), s / 2);
  },
  confetti(g, x, y, w, h, c, s = 40) { each(x, y, w, h, s, (u, v, i) => { const a = g.rnd(0, 3); const px = u + g.rnd(-9, 9); const py = v + g.rnd(-9, 9); g.line([[px, py], [px + Math.cos(a) * s * 0.4, py + Math.sin(a) * s * 0.4]], s * 0.15, c[1 + ((i + g.r.int(0, 9)) % (c.length - 1))]); }); },
};
