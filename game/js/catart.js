// Draws the painted cat: its paint, brush texture, pencil lines and face.
import { POSES } from './poses.js';
import { SCALE } from './paint.js';
import { brushOver } from './gouache.js';

const INK = '#2b2438';

/** The paint itself on a canvas of the job's map size (with the same brush texture as the room). */
export function catCanvas(job, cv = document.createElement('canvas')) {
  const { w, h } = job.base; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const c = cv.getContext('2d'); const im = c.createImageData(w, h); const d = new Uint32Array(im.data.buffer);
  const pal = [0, job.coat[0], job.coat[1], ...job.inks].map((q) => (q ? (255 << 24) | (q[2] << 16) | (q[1] << 8) | q[0] : 0));
  const { map } = job; for (let i = 0; i < d.length; i++) d[i] = pal[map[i]];
  c.globalCompositeOperation = 'source-over'; c.putImageData(im, 0, 0); c.globalCompositeOperation = 'source-atop'; c.save(); c.scale(SCALE, SCALE); brushOver(c, 0, 0, w / SCALE, h / SCALE); c.restore();
  return cv;
}

/** Pencil lines and face on top. o: { eyes: 'open' | 'shut' | 'wide', look: [x, y] in the cat's box, lines: 0..1 } */
export function catFace(c, job, o = {}) {
  const p = POSES[job.pose]; const { eyes = 'open', look = null, lines = 0.5, face = 1 } = o;
  c.save(); if (job.flip) { c.translate(p.w, 0); c.scale(-1, 1); }
  const lk = look && (job.flip ? [p.w - look[0], look[1]] : look);
  c.lineCap = 'round'; c.lineJoin = 'round';
  if (lines > 0) { c.globalAlpha = lines; c.strokeStyle = INK; c.lineWidth = 2; for (const l of p.lines) { c.beginPath(); c.moveTo(l[0][0], l[0][1]); c.quadraticCurveTo(l[1][0], l[1][1], l[2][0], l[2][1]); c.stroke(); } }
  c.globalAlpha = face; c.translate(p.face.x, p.face.y); c.rotate(p.face.tilt); c.scale(p.face.s, p.face.s);
  for (const d of [-1, 1]) {
    const X = d * 20; const Y = -4;
    if (eyes === 'shut') { c.strokeStyle = INK; c.lineWidth = 2.6; c.beginPath(); c.moveTo(X - 9, Y); c.quadraticCurveTo(X, Y + 7, X + 9, Y); c.stroke(); } else {
      const big = eyes === 'wide' ? 1.25 : 1; c.fillStyle = '#f7e08a'; c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.moveTo(X - 12 * big, Y + 2); c.quadraticCurveTo(X, Y - 15 * big, X + 12 * big, Y - 1); c.quadraticCurveTo(X, Y + 13 * big, X - 12 * big, Y + 2); c.fill(); c.stroke();
      let dx = 0; let dy = 0; if (lk) { const vx = lk[0] - p.face.x; const vy = lk[1] - p.face.y; const l = Math.hypot(vx, vy) || 1; dx = (vx / l) * Math.min(4.5, l / 20); dy = (vy / l) * Math.min(3, l / 24); }
      c.fillStyle = INK; c.beginPath(); c.ellipse(X + dx, Y + dy, eyes === 'wide' ? 5.5 : 3.4, 6.4, 0, 0, 7); c.fill();
    }
  }
  c.fillStyle = '#d9646a'; c.beginPath(); c.moveTo(-5, 9); c.lineTo(5, 9); c.lineTo(0, 14); c.fill();
  c.strokeStyle = INK; c.lineWidth = 1.8; c.beginPath(); c.moveTo(0, 14); c.quadraticCurveTo(-2, 20, -9, 18); c.moveTo(0, 14); c.quadraticCurveTo(2, 20, 9, 18); c.stroke();
  c.lineWidth = 1.2; c.globalAlpha = face * 0.7; for (const d of [-1, 1]) for (const k of [-1, 0, 1]) { c.beginPath(); c.moveTo(d * 16, 14 + k * 4); c.lineTo(d * 46, 12 + k * 9); c.stroke(); }
  c.restore();
}

export function drawCat(c, job, cv, o = {}) { c.save(); c.translate(job.x, job.y); c.drawImage(cv, 0, 0, job.w, job.h); catFace(c, job, o); c.restore(); }
