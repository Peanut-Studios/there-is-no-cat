// The owners, drawn with the gouache kit into a 260 x 480 box (feet at the bottom). The body is painted once;
// eyes, brows and mouth are drawn live, so they can look about.
import { Gouache, dark, light } from './gouache.js';
import { PATTERNS } from './patterns.js';

const INK = '#2b2438'; const SKIN = '#eebf98';
export const OW = 260; export const OH = 480;

// face: centre of the face, eye spacing, eye size; used by the live features.
const FACE = {
  granny: { x: 138, y: 132, d: 17, e: 7, brow: '#e9e4da', nose: '#dc8f74', squint: 0.62 },
  bloom: { x: 140, y: 92, d: 16, e: 8, brow: '#5a3524', nose: '#dc9a78', stache: '#5a3524' },
  quill: { x: 138, y: 112, d: 20, e: 8, brow: '#f1ece0', nose: '#d99a7c', glasses: '#e3a72f' },
  oriel: { x: 142, y: 122, d: 16, e: 7.5, brow: '#8d2a2a', nose: '#d99a7c', lips: '#c4302f', glasses: '#1f6f6f', cat: true },
  otto: { x: 142, y: 116, d: 18, e: 7.5, brow: '#3a2a22', nose: '#d0836a', stache: '#3a2a22' },
};

const BODY = {
  granny(g) {
    g.line([[222, 478], [214, 300], [196, 282], [186, 296]], 9, '#6b3f2a');
    g.ell(100, 470, 26, 11, INK); g.ell(166, 470, 26, 11, INK);
    g.shape([[96, 196], [138, 186], [180, 196], [206, 330], [224, 452], [130, 464], [38, 452], [66, 330]], '#6d3a5a', { inside: () => PATTERNS.polka(g, 20, 180, 230, 290, ['#6d3a5a', '#e99a8f'], 34) });
    g.shape([[104, 268], [172, 268], [186, 436], [138, 446], [90, 436]], '#fff3d6'); g.rect(110, 350, 56, 40, '#f3e0b4');
    g.shape([[72, 216], [138, 186], [204, 216], [196, 270], [138, 292], [80, 270]], '#1f6f6f'); g.shape([[122, 262], [138, 326], [154, 262]], dark('#1f6f6f', 0.15));
    g.shape([[186, 236], [214, 262], [206, 300], [184, 300]], '#1f6f6f'); g.ell(194, 304, 12, 12, SKIN);
    g.ell(138, 70, 30, 26, '#e9e4da'); g.ell(138, 116, 58, 50, '#e9e4da'); g.ell(138, 134, 46, 46, SKIN); g.ell(106, 150, 11, 8, '#e88f7a', { a: 0.6, pool: 0 }); g.ell(170, 150, 11, 8, '#e88f7a', { a: 0.6, pool: 0 });
    g.shape([[90, 118], [110, 92], [138, 86], [166, 92], [186, 118], [160, 104], [138, 100], [114, 104]], '#e9e4da');
  },
  bloom(g) {
    g.ell(104, 470, 32, 11, '#d9482b'); g.ell(174, 470, 32, 11, '#d9482b');
    g.rect(92, 326, 38, 142, '#4a4a60'); g.rect(146, 326, 38, 142, '#4a4a60');
    g.shape([[84, 166], [140, 154], [196, 166], [212, 260], [204, 352], [140, 360], [76, 352], [68, 260]], '#e3a72f'); g.shape([[118, 158], [140, 218], [162, 158]], '#fff3d6'); g.shape([[132, 166], [148, 166], [152, 226], [140, 242], [128, 226]], '#1f6f6f'); for (const y of [262, 294, 326]) g.ell(140, y, 5, 5, '#6b3f2a'); g.line([[140, 244], [140, 356]], 2.5, dark('#e3a72f', 0.4));
    g.shape([[76, 184], [92, 190], [78, 262], [100, 304], [82, 318], [48, 268]], dark('#e3a72f', 0.1)); g.ell(94, 312, 13, 13, SKIN); g.shape([[204, 184], [188, 190], [202, 262], [180, 304], [198, 318], [232, 268]], dark('#e3a72f', 0.1)); g.ell(186, 312, 13, 13, SKIN);
    g.rect(124, 126, 32, 36, dark(SKIN, 0.08)); g.shape([[98, 74], [106, 40], [140, 28], [174, 40], [182, 74], [176, 118], [140, 138], [104, 118]], SKIN); g.ell(96, 92, 9, 13, SKIN); g.ell(184, 92, 9, 13, SKIN); g.shape([[96, 82], [94, 58], [106, 48], [108, 76]], '#5a3524'); g.shape([[184, 82], [186, 58], [174, 48], [172, 76]], '#5a3524'); g.curve([[130, 34], [146, 22], [160, 32]], 3, '#5a3524');
  },
  quill(g) {
    g.ell(108, 470, 28, 10, INK); g.ell(172, 470, 28, 10, INK); g.rect(96, 380, 32, 88, '#8a6a4a'); g.rect(150, 380, 32, 88, '#8a6a4a');
    g.shape([[86, 186], [138, 174], [192, 186], [206, 300], [216, 420], [138, 432], [62, 420], [72, 300]], '#3f6a4f', { inside: () => PATTERNS.gingham(g, 50, 170, 180, 270, ['#3f6a4f', '#33573f'], 18) });
    g.shape([[112, 178], [138, 262], [164, 178]], '#fff3d6'); g.poly([[110, 186], [138, 200], [166, 186], [166, 212], [138, 200], [110, 212]], '#d9482b'); g.line([[138, 262], [138, 428]], 2.5, '#22402e'); g.rect(158, 250, 30, 8, '#22402e'); g.line([[166, 252], [170, 232]], 4, '#e3a72f');
    g.shape([[80, 206], [96, 210], [84, 290], [112, 330], [94, 344], [54, 296]], '#33573f'); g.ell(106, 338, 13, 13, SKIN); g.rect(88, 330, 58, 40, '#b5532c', { turn: 0 }); g.shape([[196, 206], [182, 210], [196, 290], [178, 326], [194, 340], [226, 296]], '#33573f'); g.ell(184, 334, 13, 13, SKIN);
    for (const [a, b, r] of [[84, 78, 27], [104, 50, 28], [138, 38, 30], [172, 50, 28], [192, 78, 27], [82, 108, 22], [196, 108, 22]]) g.ell(a, b, r, r, '#f1ece0'); g.shape([[94, 98], [106, 70], [138, 60], [170, 70], [184, 98], [178, 138], [138, 166], [98, 138]], SKIN); g.shape([[106, 142], [138, 150], [170, 142], [160, 186], [138, 200], [116, 186]], '#f1ece0');
  },
  oriel(g) {
    g.poly([[104, 470], [128, 470], [124, 440], [110, 440]], '#c4302f'); g.poly([[152, 470], [178, 470], [172, 440], [158, 440]], '#c4302f'); g.rect(110, 390, 14, 56, SKIN); g.rect(158, 390, 14, 56, SKIN);
    g.shape([[100, 184], [142, 174], [184, 184], [178, 262], [196, 396], [142, 404], [88, 396], [106, 262]], '#1e2f4a'); g.rect(104, 262, 76, 13, '#e3a72f'); g.shape([[118, 180], [142, 214], [166, 180], [156, 174], [128, 174]], '#fff3d6'); g.ell(142, 216, 7, 7, '#e3a72f');
    g.shape([[96, 196], [112, 200], [96, 262], [66, 232], [58, 246], [92, 296], [110, 280]], '#1e2f4a'); g.ell(62, 234, 12, 12, SKIN); g.line([[60, 236], [34, 150]], 6, '#6b3f2a'); for (const [a, b, r] of [[30, 140, 20], [22, 116, 20], [44, 118, 19], [32, 96, 18]]) g.ell(a, b, r, r, '#e99a8f'); g.shape([[188, 196], [172, 200], [190, 262], [178, 306], [192, 312], [212, 262]], '#1e2f4a'); g.ell(184, 314, 11, 12, SKIN);
    g.rect(130, 156, 24, 26, dark(SKIN, 0.08)); g.shape([[98, 122], [92, 70], [112, 20], [142, 6], [172, 20], [192, 70], [186, 122], [190, 150], [94, 150]], '#b5322c'); for (let i = 0; i < 4; i++) g.curve([[104, 100 - i * 22], [142, 84 - i * 22], [180, 100 - i * 22]], 3, dark('#b5322c', 0.35)); g.shape([[104, 104], [142, 88], [180, 104], [176, 144], [142, 168], [108, 144]], light(SKIN, 0.2)); g.ell(102, 152, 5, 7, '#e3a72f'); g.ell(182, 152, 5, 7, '#e3a72f');
  },
  otto(g) {
    g.ell(98, 470, 34, 11, INK); g.ell(184, 470, 34, 11, INK); g.rect(74, 340, 56, 128, '#26304a'); g.rect(152, 340, 56, 128, '#26304a');
    g.shape([[58, 184], [142, 164], [226, 184], [238, 290], [226, 372], [142, 382], [58, 372], [46, 290]], '#34507a'); g.rect(60, 334, 164, 18, INK); g.rect(128, 332, 28, 22, '#e3a72f'); g.line([[142, 180], [142, 332]], 2.5, '#1e2f4a'); for (const y of [214, 254, 294]) g.ell(152, y, 5, 5, '#e3a72f'); g.poly([[92, 220], [118, 220], [114, 246], [105, 254], [96, 246]], '#e3a72f'); g.shape([[122, 168], [142, 206], [162, 168]], '#fff3d6'); g.poly([[137, 178], [147, 178], [150, 218], [142, 226], [134, 218]], INK);
    g.shape([[62, 200], [80, 208], [66, 292], [96, 330], [78, 346], [32, 296]], '#2a4468'); g.ell(90, 340, 15, 15, SKIN); g.shape([[224, 200], [204, 208], [214, 262], [196, 268], [200, 290], [246, 280]], '#2a4468'); g.ell(196, 280, 15, 15, SKIN); g.poly([[186, 270], [206, 264], [214, 296], [194, 302]], '#4a4a56'); g.poly([[190, 268], [180, 246], [212, 236], [208, 262]], '#e3a72f');
    g.rect(122, 146, 40, 30, dark(SKIN, 0.1)); g.shape([[92, 92], [142, 78], [192, 92], [196, 132], [176, 164], [142, 174], [108, 164], [88, 132]], SKIN); g.ell(88, 122, 9, 13, SKIN); g.ell(196, 122, 9, 13, SKIN); g.shape([[84, 88], [82, 46], [142, 28], [202, 46], [200, 88], [142, 78]], '#26304a'); g.shape([[80, 88], [142, 74], [204, 88], [196, 102], [142, 90], [88, 102]], INK); g.ell(142, 58, 12, 12, '#e3a72f');
  },
};

/** Paints an owner's body on a fresh canvas. s = pixels per unit. */
export function ownerSprite(id, s = 1) {
  const cv = document.createElement('canvas'); cv.width = Math.round(OW * s); cv.height = Math.round(OH * s);
  const c = cv.getContext('2d'); c.scale(s, s); BODY[id](new Gouache(c, id.length * 31 + 5)); return cv;
}

/** Live face. o: { look: [dx, dy] each -1..1, mouth: 'flat'|'open'|'smile'|'o', blink, brow: -1..1 } in the owner's box. */
export function ownerFace(c, id, o = {}) {
  const f = FACE[id]; const [lx, ly] = o.look || [0, 0]; const ox = f.x + lx * 9; const oy = f.y + ly * 6; const shock = o.mouth === 'o';
  c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
  for (const d of [-1, 1]) {
    const x = ox + d * f.d; const y = oy - 6; const r = f.e * (shock ? 1.35 : 1); const sq = o.blink ? 0.08 : (shock ? 1 : f.squint || 1);
    c.fillStyle = '#fffdf4'; c.beginPath(); c.ellipse(x, y, r, r * 1.05 * sq, 0, 0, 7); c.fill();
    c.fillStyle = INK; c.beginPath(); c.ellipse(x + lx * r * 0.5, y + ly * r * 0.45 * sq, r * 0.46, r * 0.5 * Math.min(1, sq * 1.3), 0, 0, 7); c.fill();
    if (f.glasses) { c.strokeStyle = f.glasses; c.lineWidth = 3.4; c.beginPath(); if (f.cat) { c.moveTo(x - r * 1.7, y - 2); c.quadraticCurveTo(x, y + r * 2.3, x + r * 1.7, y - 2); c.lineTo(x + d * r * 2.5, y - r * 1.7); c.lineTo(x - d * r * 1.5, y - r * 1.1); c.closePath(); } else c.ellipse(x, y, r * 1.8, r * 1.8, 0, 0, 7); c.stroke(); }
    c.strokeStyle = f.brow; c.lineWidth = id === 'quill' ? 7 : 4.6; const b = (o.brow || 0) * 4 + (shock ? 6 : 0); c.beginPath(); c.moveTo(x - 9, y - r - 8 - b + (d < 0 ? 0 : 2)); c.lineTo(x + 9, y - r - 8 - b + (d < 0 ? 2 : 0)); c.stroke();
  }
  if (f.glasses) { c.strokeStyle = f.glasses; c.lineWidth = 3; c.beginPath(); c.moveTo(ox - 4, oy - 7); c.lineTo(ox + 4, oy - 7); c.stroke(); }
  c.fillStyle = f.nose; c.beginPath(); c.ellipse(ox + lx * 5, oy + 9, 8.5, 9.5, 0, 0, 7); c.fill();
  const my = oy + 27; c.strokeStyle = f.lips || '#8d3a3a'; c.fillStyle = '#7a2230'; c.lineWidth = f.lips ? 5 : 3.4;
  c.beginPath(); if (o.mouth === 'open' || shock) { c.ellipse(ox + lx * 2, my, shock ? 9 : 8, shock ? 12 : 5, 0, 0, 7); c.fill(); if (f.lips) c.stroke(); } else if (o.mouth === 'smile') { c.moveTo(ox - 11, my - 2); c.quadraticCurveTo(ox, my + 8, ox + 11, my - 2); c.stroke(); } else { c.moveTo(ox - 9, my); c.lineTo(ox + 9, my); c.stroke(); }
  if (f.stache) { c.fillStyle = f.stache; c.beginPath(); c.moveTo(ox, oy + 16); c.quadraticCurveTo(ox - 16, oy + 13, ox - 25, oy + 26); c.quadraticCurveTo(ox - 10, oy + 27, ox, oy + 21); c.quadraticCurveTo(ox + 10, oy + 27, ox + 25, oy + 26); c.quadraticCurveTo(ox + 16, oy + 13, ox, oy + 16); c.fill(); }
  c.restore();
}
export const eyesOf = (id) => [FACE[id].x, FACE[id].y - 6];
