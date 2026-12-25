// Draws the stage: the room (painted once and kept), the cats, the doorway, the owner and their eyes.
// It only draws when something changed (see `dirty`), so a still page costs nothing.
import { paintRoom, W, H, DOOR } from './rooms.js';
import { catCanvas, catFace } from './catart.js';
import { ownerSprite, ownerFace, eyesOf, OW, OH } from './owners.js';
import { POSES } from './poses.js';
import { SCALE, STAMP_R, cutStamp } from './paint.js';

const INK = '#2b2438'; const CRAYON = '#d8232f';
const ease = (t) => (t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t));
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/** The room's true pixels at 1280 x 590: what pots pick up and what the owner compares with. */
export function roomPixels(room, seed) { const cv = mk(W, H); const c = cv.getContext('2d', { willReadFrequently: true }); paintRoom(c, room, seed); return { px: { data: c.getImageData(0, 0, W, H).data, w: W, h: H }, cv }; }

export class Scene {
  constructor(canvas) { this.cv = canvas; this.c = canvas.getContext('2d'); this.s = 1; this.dirty = true; this.t = 0; this.cats = new Map(); this.edges = new Map(); this.owners = new Map(); this.view = {}; this.dim = mk(W / 2, H / 2); this.g = { x: 600, y: 300, rx: 120, ry: 110 }; this.particles = []; }

  resize(s) { s = Math.max(0.5, Math.min(1.75, s)); const w = Math.round(W * s); if (w === this.cv.width && this.room) return; this.s = s; this.cv.width = w; this.cv.height = Math.round(H * s); this.owners.clear(); if (this.room) this.paintBack(); this.dirty = true; }
  setRoom(room, seed) { this.room = room; this.seed = seed; this.cats.clear(); this.particles = []; this.traceKey = null; this.paintBack(); this.dirty = true; }
  paintBack() { this.back = this.back || mk(1, 1); this.back.width = this.cv.width; this.back.height = this.cv.height; const c = this.back.getContext('2d'); c.save(); c.scale(this.s, this.s); paintRoom(c, this.room, this.seed); c.restore(); }

  owner(id) { let o = this.owners.get(id); if (!o) { const body = ownerSprite(id, this.s); const sh = mk(body.width, body.height); const c = sh.getContext('2d'); c.drawImage(body, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = '#120c1c'; c.fillRect(0, 0, sh.width, sh.height); o = { body, sh }; this.owners.set(id, o); } return o; }

  /** The cat's paint as a canvas, redone only when `touch`ed. */
  paintOf(job) { let e = this.cats.get(job); if (!e) { e = { cv: mk(1, 1), old: true }; this.cats.set(job, e); } if (e.old || e.base !== job.base) { catCanvas(job, e.cv); e.old = false; e.base = job.base; } return e.cv; }
  touch(job) { const e = this.cats.get(job); if (e) e.old = true; this.dirty = true; }

  // A thin line around the cat, so the painter does not lose a good paint job.
  edge(job) {
    const b = job.base; let e = this.edges.get(b); if (e) return e;
    e = mk(b.w, b.h); const c = e.getContext('2d'); const im = c.createImageData(b.w, b.h); const at = (x, y) => x >= 0 && y >= 0 && x < b.w && y < b.h && b.map[y * b.w + x];
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (at(x, y) && !(at(x - 2, y) && at(x + 2, y) && at(x, y - 2) && at(x, y + 2))) { const i = (y * b.w + x) * 4; im.data[i] = 43; im.data[i + 1] = 36; im.data[i + 2] = 56; im.data[i + 3] = 255; }
    c.putImageData(im, 0, 0); this.edges.set(b, e); return e;
  }

  // Tracing paper: pencil lines where the room behind the cat changes colour.
  trace(job, px, level) {
    const key = `${job.pose}${job.flip}${job.x},${job.y},${level}`; if (this.traceKey?.[key]) return this.traceKey[key]; const b = job.base; const cv = mk(b.w, b.h); const c = cv.getContext('2d'); const im = c.createImageData(b.w, b.h); const lim = level > 1 ? 34 : 74; const w = job.w; const h = job.h; const d = px.data; const D = 2;
    const at = (x, y) => (Math.max(0, Math.min(px.h - 1, y)) * px.w + Math.max(0, Math.min(px.w - 1, x))) * 4; const avg = (x, y, k) => (d[at(x, y) + k] + d[at(x + 1, y) + k] + d[at(x, y + 1) + k] + d[at(x + 1, y + 1) + k]) / 4;
    const e = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let gx = 0; let gy = 0; for (let k = 0; k < 3; k++) { gx += Math.abs(avg(job.x + x + D, job.y + y, k) - avg(job.x + x - D, job.y + y, k)); gy += Math.abs(avg(job.x + x, job.y + y + D, k) - avg(job.x + x, job.y + y - D, k)); } e[y * w + x] = Math.max(gx, gy); }
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; const v = e[i]; if (v < lim || !((v >= e[i - 1] && v >= e[i + 1]) || (v >= e[i - w] && v >= e[i + w]))) continue; for (let q = 0; q < 2; q++) for (let p = 0; p < 2; p++) { const m = (y * 2 + q) * b.w + x * 2 + p; if (b.map[m]) { im.data[m * 4] = 43; im.data[m * 4 + 1] = 36; im.data[m * 4 + 2] = 56; im.data[m * 4 + 3] = Math.min(190, 60 + v); } } }
    c.putImageData(im, 0, 0); // a pale line beside every pencil line, for cats as dark as the pencil
    const pale = mk(b.w, b.h); const q = pale.getContext('2d'); q.drawImage(cv, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = '#fff3d6'; q.fillRect(0, 0, b.w, b.h); c.globalCompositeOperation = 'destination-over'; c.drawImage(pale, 2, 2); this.traceKey = { ...(this.traceKey || {}), [key]: cv }; return cv;
  }

  burst(x, y, colors, n = 14) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28; const v = 40 + Math.random() * 150; this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, r: 3 + Math.random() * 6, c: colors[i % colors.length], t: 0, life: 0.5 + Math.random() * 0.4 }); } this.dirty = true; }

  /** Moves whatever moves. Returns true while something is moving. */
  update(dt, round) {
    this.t += dt; let live = false;
    if (this.particles.length) { for (const p of this.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt; } this.particles = this.particles.filter((p) => p.t < p.life); live = true; }
    if (round) {
      if (round.phase === 'look') {
        const s = round.gaze; const g = this.g; let tx = g.x; let ty = g.y; let rx = 125; let ry = 112;
        if (s.kind === 'cat') { const { job } = round.cats[s.cat]; tx = s.x; ty = s.y; rx = job.w * 0.62 + 26; ry = job.h * 0.62 + 26; } else if (s.kind === 'away') { tx = s.x; ty = s.y; } else if (s.kind === 'enter') { tx = 360; ty = 330; }
        const k = 1 - Math.exp(-dt * 9); g.x += (tx - g.x) * k; g.y += (ty - g.y) * k; g.rx += (rx - g.rx) * k; g.ry += (ry - g.ry) * k; live = true;
      } else if (round.phase === 'paint' && round.started) live = this.t % 0.2 < dt; // the shadow in the doorway
      if (this.enter !== undefined && round.phase !== 'look' && round.phase !== 'done') this.enter = undefined;
      if (round.phase === 'look' && this.enter === undefined) this.enter = 0;
      if (this.enter !== undefined && this.enter < 1) { this.enter = Math.min(1, this.enter + dt / 1.1); live = true; }
      if (round.phase === 'done' && this.t - (this.doneAt || 0) < 1.2) live = true;
    }
    if (live) this.dirty = true;
    return live;
  }

  draw(round) {
    if (!this.dirty || !this.room) return false; this.dirty = false;
    const { c, s, view: v } = this; c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(this.back, 0, 0); c.setTransform(s, 0, 0, s, 0, 0);
    this.doorway(round);
    if (round) {
      round.cats.forEach((k, i) => this.drawCat(round, k, i));
      if (round.phase === 'look' || round.phase === 'done') { if (round.phase === 'look' || (round.phase === 'done' && !v.lightsUp)) this.eyes(round); this.drawOwner(round); }
      if (v.marks) this.marks(round);
      if (v.rings) { c.save(); for (const q of v.rings) this.ring(q.x, q.y, q.r + 10); c.restore(); }
      if (v.peek) this.blurred(round.sight * (round.owner.looks[round.owner.looks.length - 1].sight || 1));
    }
    if (v.found) this.foundMarks(v.found);
    for (const p of this.particles) { c.globalAlpha = 1 - p.t / p.life; c.fillStyle = p.c; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill(); } c.globalAlpha = 1;
    return true;
  }

  drawCat(round, k, i) {
    const { c, view: v } = this; const { job } = k; const ph = round.phase; const on = i === round.active; let dx = 0; let dy = 0; let eyes = 'open'; let edge = 0; let lines = 0.5; let face = 1;
    const g = round.gaze; const looked = g && g.kind === 'cat' && g.cat === i;
    if (ph === 'place') { edge = 0.5; if (v.lifted && on) { dy = -7; c.save(); c.globalAlpha = 0.22; c.fillStyle = INK; c.beginPath(); c.ellipse(job.x + job.w / 2, job.y + job.h - 2, job.w * 0.42, 9, 0, 0, 7); c.fill(); c.restore(); } }
    if (ph === 'paint') { edge = on ? 0.42 : 0.2; lines = 0.34; }
    if (ph === 'look') { lines = 0.12; eyes = round.held ? 'shut' : looked ? 'wide' : 'open'; if (round.gasp > 0) { eyes = 'wide'; dx = Math.sin(this.t * 60) * 2; } else if (looked && !round.held) dx = Math.sin(this.t * 38) * 1.2; }
    if (ph === 'find') { eyes = 'shut'; lines = 0.12; face = 0.55; }
    if (ph === 'done') { lines = 0.3; eyes = k.seen ? 'wide' : 'shut'; if (v.marks) edge = 0.3; }
    if (v.hideCats) { c.save(); c.globalAlpha = 0.5; c.drawImage(this.edge(job), job.x, job.y, job.w, job.h); c.restore(); return; }
    c.save(); c.translate(job.x + dx, job.y + dy); if (ph === 'place' && !round.clear(i)) c.globalAlpha = 0.55;
    c.drawImage(this.paintOf(job), 0, 0, job.w, job.h);
    if (ph === 'paint' && round.kit.trace) { c.save(); c.globalAlpha = 0.5; c.drawImage(this.trace(job, round.px, round.kit.trace), 0, 0, job.w, job.h); c.restore(); }
    if (ph === 'look' && looked && !round.held) this.tail(job);
    if (edge) { c.save(); c.globalAlpha = edge; c.drawImage(this.edge(job), 0, 0, job.w, job.h); c.restore(); }
    catFace(c, job, { eyes: v.blink && eyes === 'open' ? 'shut' : eyes, lines, face, look: v.pointer && [v.pointer[0] - job.x, v.pointer[1] - job.y] });
    c.restore();
  }

  // The tail tip swishes when the cat is looked at and not holding still.
  tail(job) { const { c } = this; const p = POSES[job.pose]; const [tx, ty, r] = p.tip; const x = job.flip ? p.w - tx : tx; c.save(); c.translate(x, ty + r * 0.8); c.rotate(Math.sin(this.t * 14) * 0.32); c.translate(-x, -ty - r * 0.8); c.beginPath(); c.arc(x, ty - 4, r, 0, 7); c.clip(); c.drawImage(this.paintOf(job), 0, 0, job.w, job.h); c.restore(); }

  // Inside the doorway: the stairs' light, and the owner's shadow, which grows as the time runs out.
  doorway(round) {
    const { c } = this; const D = DOOR; const h = this.room.fy - D.y + 4; c.save(); c.beginPath(); c.rect(D.x, D.y, D.w, h); c.clip();
    c.fillStyle = '#231a30'; c.fillRect(D.x, D.y, D.w, h); c.fillStyle = '#5b3a2f'; c.beginPath(); c.moveTo(D.x + 26, D.y + h); c.lineTo(D.x + 50, D.y + 40); c.lineTo(D.x + 96, D.y + 40); c.lineTo(D.x + D.w, D.y + h); c.fill(); c.fillStyle = '#a8683c'; c.beginPath(); c.moveTo(D.x + 48, D.y + h); c.lineTo(D.x + 62, D.y + 56); c.lineTo(D.x + 90, D.y + 56); c.lineTo(D.x + 112, D.y + h); c.fill();
    c.fillStyle = 'rgba(30,18,38,.55)'; for (let i = 0; i < 7; i++) c.fillRect(D.x, D.y + h - 12 - i * 27 * (1 - i * 0.05), D.w, 5);
    if (round && round.phase === 'paint') { const k = round.started ? 1 - round.left / round.total : 0; const { sh } = this.owner(round.ownerId); const z = 0.16 + 0.62 * k ** 1.4; const bob = Math.abs(Math.sin(round.left * 3.1)) * 5 * (round.started ? 1 : 0); const w = OW * z; const hh = OH * z; c.globalAlpha = 0.35 + 0.65 * k; c.drawImage(sh, D.x + D.w * 0.58 - w / 2, D.y + h - 14 - (1 - k) * 92 - hh - bob + 12, w, hh); }
    c.restore();
  }

  drawOwner(round) {
    const { c } = this; const id = round.ownerId; const { body } = this.owner(id); const e = ease(this.enter ?? 1); const walk = e < 1 ? Math.abs(Math.sin(this.t * 9)) * 9 : 0; const seen = round.cats.some((k) => k.seen); const x = -300 + e * 276; const jump = seen && round.phase === 'done' ? Math.max(0, 26 * Math.sin(Math.min(1, (this.t - (this.doneAt || 0)) / 0.35) * Math.PI)) : 0; const y = H - OH + 6 - walk - jump;
    c.drawImage(body, x, y, OW, OH); const [ex, ey] = eyesOf(id); let look = [0.8, 0]; const s = round.gaze; if (s) { const vx = this.g.x - (x + ex); const vy = this.g.y - (y + ey); const l = Math.hypot(vx, vy) || 1; look = [vx / l, vy / l]; }
    const sus = round.suspicion || 0; let mouth = 'flat'; if (seen) mouth = 'o'; else if (round.phase === 'done') mouth = 'smile'; else if (s?.kind === 'enter') mouth = 'open';
    c.save(); c.translate(x, y); ownerFace(c, id, { look, mouth, brow: seen ? 1 : s?.kind === 'cat' ? 1 - sus * 2 : 0 }); c.restore();
    if (round.phase === 'look' && sus > 0.12) { c.save(); c.font = `${Math.round(40 + sus * 70)}px 'Londrina Solid'`; c.textAlign = 'center'; c.lineWidth = 9; c.strokeStyle = '#fff6df'; c.lineJoin = 'round'; c.fillStyle = sus > 0.7 ? CRAYON : '#e3a72f'; const qx = x + ex + 78; const qy = y + ey - 34; c.translate(qx, qy); c.rotate(Math.sin(this.t * 7) * 0.1 * sus); c.strokeText('?', 0, 0); c.fillText('?', 0, 0); c.restore(); }
  }

  // Where the owner looks: everything else goes dim (or dark, for the night guard's torch).
  eyes(round) {
    const { c, dim, g } = this; const d = dim.getContext('2d'); const night = round.ownerId === 'otto'; const e = ease((this.enter ?? 1) * 1.2 - 0.2); d.globalCompositeOperation = 'source-over'; d.clearRect(0, 0, dim.width, dim.height); d.save(); d.scale(0.5, 0.5); d.fillStyle = night ? `rgba(14,10,28,${0.86 * e})` : `rgba(28,20,48,${0.42 * e})`; d.fillRect(0, 0, W, H);
    d.globalCompositeOperation = 'destination-out'; const ey = 190; const ex = 150;
    if (night) { const a = Math.atan2(g.y - 330, g.x - 190); const nx = -Math.sin(a); const ny = Math.cos(a); d.globalAlpha = 0.34; d.beginPath(); d.moveTo(190, 326); d.lineTo(g.x + nx * g.ry, g.y + ny * g.ry); d.lineTo(g.x - nx * g.ry, g.y - ny * g.ry); d.fill(); }
    for (const [k, al] of [[1.07, 0.35], [1, 1]]) { d.globalAlpha = al; d.beginPath(); d.ellipse(g.x, g.y, g.rx * k, g.ry * k, 0, 0, 7); d.fill(); } d.restore(); c.drawImage(dim, 0, 0, W, H);
    if (!night && e > 0.9) { c.save(); c.strokeStyle = '#fff6df'; c.globalAlpha = 0.75; c.lineWidth = 3; c.setLineDash([3, 11]); c.lineCap = 'round'; c.lineDashOffset = -this.t * 30; const a = Math.atan2(g.y - ey, g.x - ex); c.beginPath(); c.moveTo(ex + 40, ey); c.lineTo(g.x - Math.cos(a) * g.rx, g.y - Math.sin(a) * g.ry); c.stroke(); c.restore(); }
  }

  // A red crayon ring: hand drawn, twice round.
  ring(x, y, r, grow = 1) { const { c } = this; c.save(); c.strokeStyle = CRAYON; c.lineWidth = 5; c.lineCap = 'round'; c.globalAlpha = 0.92; c.beginPath(); const n = 60; for (let i = 0; i <= n * grow; i++) { const a = -1.9 + (i / n) * 11.4; const q = r * (1.06 + Math.sin(a * 1.7 + r) * 0.045 + (i / n) * 0.07); c[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q * 1.08, y + Math.sin(a) * q); } c.stroke(); c.restore(); }
  marks(round) { const k = Math.min(1, (this.t - (this.doneAt || 0) - 0.2) / 0.5); if (k <= 0) return; for (const r of round.verdict.list) if (r.worst && (round.verdict.allSafe ? r.worst.amount > 0.1 : !r.safe)) this.ring(r.c.job.x + r.worst.x, r.c.job.y + r.worst.y, r.worst.r + 10, k); }
  foundMarks(list) { for (const f of list) { if (f.ok) this.ring(f.x, f.y, f.r); else { const { c } = this; c.save(); c.strokeStyle = CRAYON; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(f.x - 13, f.y - 13); c.lineTo(f.x + 13, f.y + 13); c.moveTo(f.x + 13, f.y - 13); c.lineTo(f.x - 13, f.y + 13); c.stroke(); c.restore(); } } }

  // Everything through the owner's eyes: shrunk and stretched back, which blurs like their sight does.
  blurred(sigma) { const { c, cv, s } = this; const f = Math.max(1, sigma * 0.95); const w = Math.max(8, Math.round(W / f)); const h = Math.max(4, Math.round(H / f)); const a = this.ba || (this.ba = mk(1, 1)); const b = this.bb || (this.bb = mk(1, 1)); a.width = W / 2; a.height = H / 2; a.getContext('2d').drawImage(cv, 0, 0, W / 2, H / 2); b.width = w; b.height = h; const q = b.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(a, 0, 0, w, h); c.save(); c.setTransform(s, 0, 0, s, 0, 0); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(b, 0, 0, W, H); c.restore(); }

  /** The potato in the hand: its print, ready to stamp. */
  static potatoCanvas(px, p) { const st = cutStamp(px, p.sx, p.sy); const cv = mk(st.n, st.n); const c = cv.getContext('2d'); const im = c.createImageData(st.n, st.n); for (let i = 0; i < st.idx.length; i++) if (st.idx[i]) { const q = st.colors[st.idx[i] - 1]; im.data.set([q[0], q[1], q[2], 255], i * 4); } c.putImageData(im, 0, 0); return cv; }
}
export { W, H, SCALE, STAMP_R };
