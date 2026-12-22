// Pure geometry: smooth closed outlines and filled masks. No DOM, so the rules run in Node.
// An outline is a list of points [x, y] (smooth) or [x, y, 1] (a corner).

/** Flattens a closed outline into a polygon [[x, y], ...]. */
export function flatten(pts, step = 8) {
  const n = pts.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i + n - 1) % n]; const p1 = pts[i]; const p2 = pts[(i + 1) % n]; const p3 = pts[(i + 2) % n];
    const m1x = p1[2] ? 0 : (p2[0] - p0[0]) / 2; const m1y = p1[2] ? 0 : (p2[1] - p0[1]) / 2;
    const m2x = p2[2] ? 0 : (p3[0] - p1[0]) / 2; const m2y = p2[2] ? 0 : (p3[1] - p1[1]) / 2;
    const k = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let j = 0; j < k; j++) {
      const t = j / k; const t2 = t * t; const t3 = t2 * t;
      const a = 2 * t3 - 3 * t2 + 1; const b = t3 - 2 * t2 + t; const c = -2 * t3 + 3 * t2; const d = t3 - t2;
      out.push([a * p1[0] + b * m1x + c * p2[0] + d * m2x, a * p1[1] + b * m1y + c * p2[1] + d * m2y]);
    }
  }
  return out;
}

/** Fills a polygon (even-odd) into a Uint8Array mask of size w x h with `value`. scale maps local units to mask pixels. */
export function fillPoly(mask, w, h, poly, value = 1, scale = 1, only = null) {
  const n = poly.length;
  let y0 = Infinity; let y1 = -Infinity;
  for (const p of poly) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  const ya = Math.max(0, Math.floor(y0 * scale)); const yb = Math.min(h - 1, Math.ceil(y1 * scale));
  const xs = [];
  for (let y = ya; y <= yb; y++) {
    const yy = (y + 0.5) / scale; xs.length = 0;
    for (let i = 0; i < n; i++) {
      const a = poly[i]; const b = poly[(i + 1) % n];
      if ((a[1] <= yy) !== (b[1] <= yy)) xs.push(a[0] + ((yy - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const xa = Math.max(0, Math.ceil(xs[k] * scale - 0.5)); const xb = Math.min(w - 1, Math.floor(xs[k + 1] * scale - 0.5));
      for (let x = xa; x <= xb; x++) { const i = y * w + x; if (!only || only[i]) mask[i] = value; }
    }
  }
}
