// The cat's poses. Each pose is a few overlapping outlines in a W x H box, facing left.
// `parts` make the silhouette (what has to be painted); `lines`, `face` are only drawn, never judged;
// `marks` are the coat's second colour (stripes, socks, bib), and paint covers them.
import { flatten, fillPoly } from './shapes.js';

const head = (x, y, s = 1, tilt = 0) => {
  // A picture-book cat head: a wide wedge with two sharp ears. x, y is its centre.
  const p = [[-44, -46, 1], [-22, -32], [0, -36], [22, -32], [44, -46, 1], [49, -4], [36, 24], [0, 36], [-36, 24], [-49, -4]];
  const c = Math.cos(tilt); const n = Math.sin(tilt);
  return p.map(([a, b, k]) => [x + (a * c - b * n) * s, y + (a * n + b * c) * s, k || 0]);
};

// A tube along a line of points [x, y, radius]: tails, legs, long cats.
const tube = (pts) => {
  const L = []; const R = [];
  pts.forEach(([x, y, r], i) => {
    const a = pts[Math.max(0, i - 1)]; const b = pts[Math.min(pts.length - 1, i + 1)];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; const nx = -(b[1] - a[1]) / d; const ny = (b[0] - a[0]) / d;
    L.push([x + nx * r, y + ny * r]); R.push([x - nx * r, y - ny * r]);
  });
  const e = pts[pts.length - 1]; const f = pts[pts.length - 2];
  const d = Math.hypot(e[0] - f[0], e[1] - f[1]) || 1;
  const tip = [e[0] + ((e[0] - f[0]) / d) * e[2], e[1] + ((e[1] - f[1]) / d) * e[2]];
  return [...L, tip, ...R.reverse()];
};

const stripe = (x, y, len, w, ang) => {
  const c = Math.cos(ang); const s = Math.sin(ang);
  return [[-len / 2, 0, 1], [0, -w / 2], [len / 2, 0, 1], [0, w / 2]].map(([a, b, k]) => [x + a * c - b * s, y + a * s + b * c, k || 0]);
};

const POSES_RAW = {
  loaf: {
    name: 'Loaf', w: 250, h: 176, cost: 0, pay: 1,
    parts: [
      [[34, 160], [22, 128], [40, 86], [92, 62], [160, 58], [214, 84], [234, 128], [222, 162], [130, 170]],
      head(66, 66, 1.12),
    ],
    tail: tube([[214, 150, 15], [226, 120, 13], [236, 92, 11], [232, 68, 9]]),
    tip: [232, 72, 24],
    face: { x: 66, y: 68, s: 1.12, tilt: 0 },
    lines: [[[104, 164], [92, 148], [104, 134]], [[60, 166], [50, 150], [62, 138]], [[176, 166], [158, 140], [180, 112]]],
    marks: [stripe(150, 74, 54, 17, 1.45), stripe(182, 82, 56, 17, 1.3), stripe(208, 104, 46, 15, 1.1), stripe(66, 36, 26, 11, 1.57), stripe(50, 40, 20, 8, 1.3), stripe(82, 40, 20, 8, 1.84)],
  },
  sit: {
    name: 'Sit', w: 176, h: 246, cost: 40, pay: 1.1,
    parts: [
      [[52, 236], [24, 214], [26, 170], [48, 122], [62, 88], [112, 88], [128, 124], [150, 172], [152, 214], [126, 236], [88, 240]],
      head(87, 62, 1.15),
    ],
    tail: tube([[136, 226, 15], [160, 208, 13], [164, 176, 11], [152, 152, 9]]),
    tip: [156, 160, 24],
    face: { x: 87, y: 64, s: 1.15, tilt: 0 },
    lines: [[[72, 236], [74, 200], [70, 168]], [[104, 236], [102, 200], [106, 168]]],
    marks: [[[66, 108], [88, 122], [110, 108], [104, 150], [88, 166], [72, 150]], stripe(40, 168, 34, 13, 0.3), stripe(138, 168, 34, 13, -0.3), stripe(36, 196, 34, 13, 0.2), stripe(142, 196, 34, 13, -0.2), stripe(87, 32, 26, 11, 1.57), stripe(70, 36, 20, 8, 1.3), stripe(104, 36, 20, 8, 1.84)],
  },
  curl: {
    name: 'Curl', w: 216, h: 176, cost: 120, pay: 1.2,
    parts: [
      [[108, 8], [160, 18], [200, 58], [206, 106], [176, 150], [112, 168], [48, 156], [12, 114], [14, 64], [50, 22]],
      head(64, 104, 0.98, -0.28),
    ],
    tail: tube([[178, 140, 17], [140, 160, 16], [100, 162, 14], [66, 154, 10]]),
    tip: [74, 156, 22],
    face: { x: 64, y: 106, s: 0.98, tilt: -0.28 },
    lines: [[[110, 130], [150, 118], [168, 84]], [[116, 156], [96, 146], [84, 142]]],
    marks: [stripe(108, 28, 44, 16, 1.5), stripe(146, 38, 44, 16, 2.1), stripe(176, 66, 44, 16, 2.6), stripe(186, 102, 40, 15, 3.1), stripe(54, 80, 22, 10, 1.3), stripe(70, 74, 22, 9, 1.3)],
  },
  stretch: {
    name: 'Stretch', w: 150, h: 340, cost: 300, pay: 1.3,
    parts: [
      [[46, 326], [32, 270], [42, 200], [38, 140], [44, 96], [92, 92], [104, 140], [106, 200], [120, 270], [112, 326], [80, 318]],
      tube([[48, 130, 15], [30, 86, 14], [22, 44, 14], [26, 16, 13]]),
      tube([[92, 130, 15], [112, 86, 14], [120, 44, 14], [114, 16, 13]]),
      head(72, 88, 0.98),
    ],
    tail: tube([[108, 300, 13], [132, 288, 12], [138, 256, 10], [128, 228, 8]]),
    tip: [131, 238, 22],
    face: { x: 72, y: 90, s: 0.98, tilt: 0 },
    lines: [[[76, 322], [76, 290], [80, 262]]],
    marks: [stripe(48, 180, 34, 13, 0.15), stripe(100, 180, 30, 13, -0.15), stripe(50, 214, 34, 13, 0.15), stripe(100, 214, 30, 13, -0.15), stripe(46, 250, 34, 13, 0.15), stripe(108, 250, 30, 13, -0.15), stripe(72, 64, 24, 10, 1.57)],
  },
  long: {
    name: 'Noodle', w: 400, h: 130, cost: 2500, pay: 1.5,
    parts: [
      tube([[70, 92, 26], [130, 88, 28], [200, 90, 28], [270, 88, 29], [322, 94, 27]]),
      tube([[92, 104, 13], [64, 114, 11], [30, 116, 10]]),
      tube([[330, 104, 16], [356, 114, 12], [378, 117, 10]]),
      head(62, 62, 1.02),
    ],
    tail: tube([[336, 84, 13], [362, 74, 12], [380, 52, 10], [376, 28, 8]]),
    tip: [377, 36, 22],
    face: { x: 62, y: 64, s: 1.02, tilt: 0 },
    lines: [[[150, 112], [170, 104], [196, 108]], [[290, 112], [300, 96], [318, 90]]],
    marks: [150, 182, 214, 246, 278, 308].map((x) => stripe(x, 72, 36, 14, 1.5)),
  },
  sprawl: {
    name: 'Rug', w: 320, h: 250, cost: 30000, pay: 1.8,
    parts: [
      [[108, 70], [160, 56], [212, 70], [226, 124], [214, 180], [160, 200], [106, 180], [94, 124]],
      tube([[120, 90, 23], [76, 64, 20], [40, 40, 19]]), tube([[200, 90, 23], [244, 64, 20], [280, 40, 19]]),
      tube([[120, 168, 25], [76, 194, 21], [40, 214, 19]]), tube([[200, 168, 25], [244, 194, 21], [280, 214, 19]]),
      head(160, 48, 1.04),
    ],
    tail: tube([[160, 190, 14], [166, 214, 12], [186, 228, 10], [208, 230, 8]]),
    tip: [198, 230, 22],
    face: { x: 160, y: 50, s: 1.04, tilt: 0 },
    lines: [[[134, 176], [120, 150], [124, 122]], [[186, 176], [200, 150], [196, 122]]],
    marks: [stripe(160, 104, 78, 15, 0), stripe(160, 130, 84, 16, 0), stripe(160, 156, 74, 15, 0), stripe(160, 24, 24, 10, 1.57)],
  },
  arch: {
    name: 'Bridge', w: 300, h: 226, cost: 400000, pay: 2.2,
    parts: [
      [[62, 218, 1], [58, 160], [78, 96], [136, 56], [200, 62], [240, 108], [250, 160], [248, 218, 1], [212, 218, 1], [208, 172], [184, 128], [146, 120], [112, 142], [100, 180], [100, 218, 1]],
      head(62, 92, 1.02),
    ],
    tail: tube([[236, 116, 14], [262, 90, 13], [274, 56, 11], [264, 24, 9]]),
    tip: [267, 34, 22],
    face: { x: 62, y: 94, s: 1.02, tilt: 0 },
    lines: [],
    marks: [stripe(136, 82, 46, 15, 1.4), stripe(166, 78, 46, 15, 1.57), stripe(196, 84, 46, 15, 1.8), stripe(226, 116, 40, 14, 2.3), stripe(62, 66, 24, 10, 1.57)],
  },
};

const cache = new Map();
/** Pose with its silhouette rasterised at `scale` pixels per unit. map: 0 outside, 1 coat, 2 second coat colour. */
export function poseMap(id, scale = 1, flip = false) {
  const key = `${id}:${scale}:${flip ? 1 : 0}`;
  let m = cache.get(key);
  if (m) return m;
  const p = POSES[id];
  const w = Math.round(p.w * scale); const h = Math.round(p.h * scale);
  const map = new Uint8Array(w * h);
  for (const poly of p.polys) fillPoly(map, w, h, poly, 1, scale);
  for (const poly of p.markPolys) fillPoly(map, w, h, poly, 2, scale, map);
  if (flip) for (let y = 0; y < h; y++) map.subarray(y * w, y * w + w).reverse();
  let area = 0; for (let i = 0; i < map.length; i++) if (map[i]) area++;
  m = { id, w, h, scale, flip, map, area: area / (scale * scale) };
  cache.set(key, m);
  return m;
}

export const POSES = Object.fromEntries(Object.entries(POSES_RAW).map(([id, p]) => [id, {
  id, ...p,
  polys: [...(p.tail ? [flatten(p.tail, 5)] : []), ...p.parts.map((q) => flatten(q, 5))],
  markPolys: p.marks.map((q) => flatten(q, 5)),
}]));
export const POSE_IDS = Object.keys(POSES);
