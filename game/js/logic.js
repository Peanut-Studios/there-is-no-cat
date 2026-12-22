// The rules. Game = everything that is saved (treats, upgrades, rooms). Round = one hiding: place, paint, look, verdict.
// No DOM. The room's pixels come in as { data, w, h }.
import { DAILY_KIT, OWNERS, HOMES, UPGRADES, UP, CATS, CAT, BASE, STAY, STAY_OFFLINE, CAUGHT_SHARE, BREATH, FRIEND_BONUS, STAR_MATCH, STAR_NERVE, STAR_BONUS, MERCY, roomPay, nerveMult, matchMult } from './data.js';
import { ROOMS, W, H, DOOR } from './roomdata.js';
import { POSES, POSE_IDS, poseMap } from './poses.js';
import { PaintJob, dipColor, BRUSHES, STAMP_R } from './paint.js';
import { judge, nerve } from './judge.js';
import { packText } from './share.js';
import { makeRng } from './rng.js';

const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const SETTLE = 0.45; // the eyes need this long to arrive on a cat: the cue to hold your breath
export const sizeMult = (pose) => POSES[pose].pay;

export class Game {
  constructor(o = {}) {
    this.treats = 0; this.earned = 0; this.hidings = 0; this.fooled = 0; this.caught = 0;
    this.up = Object.fromEntries(UPGRADES.map((u) => [u.id, 0]));
    this.cats = ['marmalade']; this.poses = ['loaf']; this.lastCats = ['marmalade']; this.lastPose = 'loaf';
    this.homes = 1; this.rooms = {}; // id -> { hid, stars: [b,b,b], best: { pay, match, nerve, code } , tries }
    this.ended = false; this.daily = {}; this.seen = {}; this.playSecs = 0;
    this.settings = { sfx: 0.9, music: 0.6, muted: false, calm: false, fps: 60 };
    Object.assign(this, structuredClone(o));
  }

  static fromJSON(o) {
    const d = new Game(); const g = new Game();
    for (const k of Object.keys(d)) if (o && o[k] !== undefined && typeof o[k] === typeof d[k]) g[k] = structuredClone(o[k]);
    for (const k of ['treats', 'earned']) if (!Number.isFinite(g[k])) g[k] = 0;
    g.up = { ...d.up, ...g.up }; for (const u of UPGRADES) g.up[u.id] = Math.max(0, Math.min(u.max, g.up[u.id] | 0));
    g.settings = { ...d.settings, ...g.settings };
    g.cats = g.cats.filter((c) => CAT[c]); if (!g.cats.includes('marmalade')) g.cats.unshift('marmalade');
    g.poses = g.poses.filter((p) => POSES[p]); if (!g.poses.includes('loaf')) g.poses.unshift('loaf');
    g.lastCats = g.lastCats.filter((c) => g.cats.includes(c)); if (!g.lastCats.length) g.lastCats = ['marmalade'];
    if (!g.poses.includes(g.lastPose)) g.lastPose = 'loaf';
    g.homes = Math.max(1, Math.min(HOMES.length, g.homes | 0));
    return g;
  }

  toJSON() { return { ...this, meta: { lastSeen: Date.now() } }; }

  // ---------------------------------------------------------------- what the player has
  get pots() { return BASE.pots + this.up.pots; }
  get brushes() { return ['fat', ...['medium', 'fine', 'hair'].filter((b) => this.up[b])]; }
  get maxCats() { return 1 + this.up.friend; }
  get stars() { return Object.values(this.rooms).reduce((n, r) => n + r.stars.filter(Boolean).length, 0); }
  get payMult() { return 1.2 ** this.up.jar * (1 + STAR_BONUS * this.stars); }
  get offlineHours() { return [1, 2, 4, 6, 8][this.up.nap]; }
  get roomsDone() { return ROOMS.filter((r) => this.rooms[r.id]?.hid).length; }

  roomOpen(i) { const r = ROOMS[i]; if (!r || r.home >= this.homes) return false; return i === 0 || ROOMS[i - 1].home !== r.home || !!this.rooms[ROOMS[i - 1].id]?.hid; }
  /** The next room that has not been done, or -1. */
  get nextRoom() { return ROOMS.findIndex((r, i) => this.roomOpen(i) && !this.rooms[r.id]?.hid); }
  homeDone(h) { return ROOMS.every((r) => r.home !== h || this.rooms[r.id]?.hid); }
  get nextHome() { return this.homes < HOMES.length ? HOMES[this.homes] : null; }
  canOpenHome() { return !!this.nextHome && this.homeDone(this.homes - 1) && this.treats >= this.nextHome.cost; }
  openHome() { if (!this.canOpenHome()) return false; this.treats -= this.nextHome.cost; this.homes++; return true; }

  // ---------------------------------------------------------------- the shop
  cost(id) { const u = UP[id]; const l = this.up[id]; return l >= u.max ? null : u.cost(l); }
  buy(id) { const c = this.cost(id); if (c === null || this.treats < c) return false; this.treats -= c; this.up[id]++; return true; }
  buyCat(id) { const c = CAT[id]; if (!c || this.cats.includes(id) || (c.end && !this.ended) || this.treats < c.cost) return false; this.treats -= c.cost; this.cats.push(id); return true; }
  buyPose(id) { const p = POSES[id]; if (!p || this.poses.includes(id) || this.treats < p.cost) return false; this.treats -= p.cost; this.poses.push(id); return true; }

  // ---------------------------------------------------------------- cats who stay in hiding
  stayRate(id) { const b = this.rooms[id]?.best; if (!b) return 0; const tiger = (b.cats || []).some((c) => CAT[c]?.perk.stay); return b.pay * STAY * (tiger ? 2 : 1) * 1.25 ** this.up.milk; }
  get perMinute() { let s = 0; for (const id in this.rooms) s += this.stayRate(id); return s; }
  gain(n) { this.treats += n; this.earned += n; return n; }
  idle(secs) { this.playSecs += secs; return this.gain((this.perMinute * secs) / 60); }
  away(secs) { const s = Math.max(0, Math.min(secs, this.offlineHours * 3600)); return { secs: s, treats: this.gain((this.perMinute * STAY_OFFLINE * s) / 60) }; }

  // ---------------------------------------------------------------- one hiding
  round(i, px, seed) { return new Round({ room: ROOMS[i], index: i, px, seed, kit: { ...this.kit(), mercy: this.mercy(i) }, base: roomPay(i) }); }
  /** How much less certain the owner has become after catching the cat here again and again (match points). */
  mercy(i) { const r = this.rooms[ROOMS[i].id]; return !r || r.hid ? 0 : Math.max(0, Math.min(MERCY.max, (r.tries - MERCY.after) * MERCY.step)); }

  dailyRound(room, day, px) { return new Round({ room, px, seed: day, kit: { ...DAILY_KIT, slow: this.settings.calm ? 2 : 1 }, base: 1, daily: day }); }
  /** The first safe hiding of the day pays well. */
  finishDaily(round) { const v = round.verdict; const d = this.daily[round.daily] || (this.daily = { [round.daily]: { best: 0, tries: 0, paid: false } })[round.daily]; d.tries++; const best = v.allSafe && v.score > d.best; if (best) d.best = v.score; let pay = 0; if (v.allSafe && !d.paid) { d.paid = true; const n = Math.max(0, this.nextRoom < 0 ? this.roomsDone - 1 : this.nextRoom); pay = this.gain(Math.round(roomPay(n) * this.payMult * 4)); } this.hidings++; if (v.allSafe) this.fooled++; else this.caught++; return { best, pay, d }; }

  kit() {
    const u = this.up;
    return { pots: this.pots, brushes: this.brushes, dunk: !!u.dunk, ruler: !!u.ruler, peeks: u.mirror, prints: u.potato ? u.potato + 1 : 0, trace: u.trace, seconds: BASE.seconds + 6 * u.stairs, breath: BASE.breath * 1.2 ** u.lungs, dim: 1.07 ** u.bulb, pay: this.payMult, maxCats: this.maxCats, slow: this.settings.calm ? 2 : 1 };
  }

  /** Books a finished round and returns what is new. */
  finish(round) {
    const v = round.verdict; const out = { stars: [], firstTime: false, bestPay: false, ending: false };
    this.hidings++; if (v.allSafe) this.fooled++; else this.caught++;
    this.gain(v.pay); if (round.daily) return out;
    const id = round.room.id; const r = this.rooms[id] || (this.rooms[id] = { hid: false, stars: [false, false, false], best: null, tries: 0 }); r.tries++;
    if (v.allSafe) {
      out.firstTime = !r.hid; r.hid = true;
      const got = [true, v.match >= STAR_MATCH, v.nerveMult >= STAR_NERVE];
      got.forEach((g, k) => { if (g && !r.stars[k]) { r.stars[k] = true; out.stars.push(k); } });
      if (!r.best || v.pay > r.best.pay) { out.bestPay = true; r.best = { pay: v.pay, match: v.match, nerve: v.nerveMult, cats: round.cats.map((c) => c.cat), code: packText(round.cats, { room: round.index }) }; }
      if (id === ROOMS[ROOMS.length - 1].id && !this.ended) { this.ended = true; out.ending = true; if (!this.cats.includes('nobody')) this.cats.push('nobody'); }
    }
    return out;
  }
}

/** One hiding. phase: place -> paint -> look -> done. */
export class Round {
  constructor({ room, index = -1, px, kit, base, seed = 1, daily = null }) {
    Object.assign(this, { room, index, px, kit, base, daily }); this.rng = makeRng(seed);
    this.owner = OWNERS[room.owner || HOMES[room.home].owner]; this.ownerId = room.owner || HOMES[room.home].owner;
    this.phase = 'place'; this.cats = []; this.active = 0; this.peeks = kit.peeks; this.prints = kit.prints; this.cuts = []; this.events = [];
    this.pots = Array(kit.pots).fill(null); this.verdict = null;
  }

  perk(c, k) { return this.kit.noPerks ? undefined : CAT[c.cat].perk[k]; }
  emit(t, o = {}) { this.events.push({ t, ...o }); }
  takeEvents() { const e = this.events; this.events = []; return e; }
  get sight() { const perk = Math.max(1, ...this.cats.map((c) => this.perk(c, 'sight') || 1)); return this.owner.sight * this.kit.dim * perk; }
  get seconds() { return (this.kit.seconds + this.cats.reduce((n, c) => n + (this.perk(c, 'time') || 0), 0)) * this.kit.slow; }
  get breathMax() { return this.kit.breath * Math.max(1, ...this.cats.map((c) => this.perk(c, 'breath') || 1)); }
  get cur() { return this.cats[this.active]; }

  // ------------------------------------------------ place
  addCat(cat, pose = 'loaf', x = 560, y = 260, flip = false) {
    if (this.phase !== 'place' || this.cats.length >= this.kit.maxCats || this.cats.some((c) => c.cat === cat)) return null;
    const def = CAT[cat]; const coat = def.coat ? def.coat.map(rgb) : null;
    const job = new PaintJob({ pose, flip, x, y, coat: coat || [[200, 200, 200], [210, 210, 210]], pots: this.kit.pots }); job.pots = this.pots; job.px = this.px;
    const c = { cat, job, nerve: 0 }; this.cats.push(c); this.active = this.cats.length - 1; this.move(x, y); return c;
  }
  removeCat(i) { if (this.phase !== 'place' || this.cats.length < 2) return false; this.cats.splice(i, 1); this.active = Math.min(this.active, this.cats.length - 1); return true; }
  swapCat(cat) { const c = this.cur; if (this.phase !== 'place' || this.cats.some((q) => q.cat === cat)) return false; c.cat = cat; const d = CAT[cat]; c.job.coat = d.coat ? d.coat.map(rgb) : c.job.coat; this.measure(c); return true; }

  /** Moves the active cat, kept inside the room and out of the doorway. Returns whether it stands clear of the other cats. */
  move(x, y) {
    const { job } = this.cur; const minX = DOOR.x + DOOR.w + 70;
    job.x = Math.round(Math.max(minX, Math.min(W - job.w - 4, x))); job.y = Math.round(Math.max(4, Math.min(H - job.h - 4, y))); this.measure(this.cur); return this.clear(this.active);
  }
  setPose(pose, flip = this.cur.job.flip) { const { job } = this.cur; const cx = job.x + job.w / 2; const foot = job.y + job.h; job.setPose(pose, flip); this.move(cx - job.w / 2, foot - job.h); }
  measure(c) {
    c.nerve = nerve(this.px, c.job.pose, c.job.flip, c.job.x, c.job.y, this.sight);
    if (!CAT[c.cat].coat) { const q = dipColor(this.px, c.job.x + c.job.w / 2, c.job.y + c.job.h / 2, 12); c.job.coat = [q, q.map((v) => Math.min(255, v + 10))]; }
  }
  nerveMult(c) { return Math.round(nerveMult(c.nerve) * (this.perk(c, 'nerve') || 1) * 10) / 10; }
  // Two cats may not overlap: compares silhouettes.
  clear(i) {
    const a = this.cats[i].job; const A = poseMap(a.pose, 1, a.flip);
    return this.cats.every((c, k) => { if (k === i) return true; const b = c.job; const B = poseMap(b.pose, 1, b.flip); const x0 = Math.max(a.x, b.x); const x1 = Math.min(a.x + A.w, b.x + B.w); const y0 = Math.max(a.y, b.y); const y1 = Math.min(a.y + A.h, b.y + B.h); for (let y = y0; y < y1; y += 3) for (let x = x0; x < x1; x += 3) if (A.map[(y - a.y) * A.w + x - a.x] && B.map[(y - b.y) * B.w + x - b.x]) return false; return true; });
  }
  /** Moves the active cat to the nearest place where it touches no other cat. */
  makeRoom() {
    if (this.clear(this.active)) return true; const { x: x0, y: y0 } = this.cur.job; const spots = [];
    for (let y = 10; y < H - this.cur.job.h; y += 40) for (let x = 230; x < W - this.cur.job.w; x += 40) spots.push([x, y, Math.hypot(x - x0, y - y0)]);
    return spots.sort((a, b) => a[2] - b[2]).some(([x, y]) => this.move(x, y));
  }
  get allClear() { return this.cats.every((_, i) => this.clear(i)); }
  /** What this hiding pays if nobody is seen and every cat is matched perfectly. */
  offer() { return this.payFor(this.cats.map((c) => ({ match: 100, safe: true, c }))); }

  startPaint() { if (this.phase !== 'place' || !this.cats.length || !this.allClear) return false; this.phase = 'paint'; this.left = this.seconds; this.total = this.left; this.started = false; this.emit('paint'); return true; }

  // ------------------------------------------------ paint
  potLocked(i) { return this.cats.some((c) => c.job.potLocked(i)); }
  dip(i, x, y) { if (this.phase !== 'paint' || i < 0 || i >= this.pots.length || this.potLocked(i)) return false; this.started = true; this.pots[i] = { rgb: dipColor(this.px, x, y), sx: Math.round(x), sy: Math.round(y) }; this.emit('dip', { i }); return true; }
  dunk(i) { if (this.phase !== 'paint' || !this.kit.dunk || !this.pots[i]) return false; this.started = true; this.cur.job.add({ t: 'dunk', pot: i }); this.emit('dunk'); return true; }
  brush(i, size, x, y) { if (this.phase !== 'paint' || !this.pots[i] || !this.kit.brushes.includes(size)) return false; this.started = true; const { job } = this.cur; job.add({ t: 'brush', pot: i, r: BRUSHES[size], pts: [[x - job.x, y - job.y]] }); return true; }
  drag(x, y) { const { job } = this.cur; const s = job.strokes[job.strokes.length - 1]; if (!s || s.t !== 'brush') return; job.extend(x - job.x, y - job.y); }
  /** Cuts a potato from the room (the print is only used up when it is stamped). */
  cut(x, y) { if (this.phase !== 'paint' || this.prints <= 0) return null; this.started = true; const R = STAMP_R; this.potato = { sx: Math.round(Math.max(R, Math.min(W - R, x))), sy: Math.round(Math.max(R, Math.min(H - R, y))) }; this.emit('cut'); return this.potato; }
  stamp(x, y) { if (this.phase !== 'paint' || !this.potato || this.prints <= 0) return false; const { job } = this.cur; this.prints--; job.add({ t: 'stamp', ...this.potato, x: x - job.x, y: y - job.y }); this.emit('stamp'); return true; }
  undo() { if (this.phase !== 'paint') return false; const { job } = this.cur; const s = job.strokes[job.strokes.length - 1]; if (!s) return false; if (s.t === 'stamp') this.prints++; return job.undo(); }
  peek() { if (this.phase !== 'paint' || this.peeks <= 0) return false; this.peeks--; this.emit('peek'); return true; }
  select(i) { if (this.cats[i]) this.active = i; }

  // ------------------------------------------------ look
  ready() {
    if (this.phase !== 'paint') return false;
    this.phase = 'look'; this.t = 0; this.breath = this.breathMax; this.held = false; this.gasp = 0; this.suspicion = 0;
    const { looks } = this.owner;
    for (const c of this.cats) { c.looks = looks.map((l) => judge(this.px, c.job, this.sight * (l.sight || 1))); c.sus = 0; c.seen = false; }
    // the owner's eyes wander: a few stops that are not the cat, then each cat, once per look
    const steps = [{ kind: 'enter', secs: 1.5 }]; const far = () => { for (let i = 0; i < 30; i++) { const x = this.rng.int(260, 1180); const y = this.rng.int(120, 480); if (this.cats.every((c) => Math.hypot(c.job.x + c.job.w / 2 - x, c.job.y + c.job.h / 2 - y) > 230)) return [x, y]; } return [this.rng.int(260, 1180), 60]; };
    looks.forEach((l, k) => {
      const [x, y] = far(); steps.push({ kind: 'away', x, y, secs: k ? 1.0 : 1.3, tag: l.tag, look: k });
      const order = this.rng.pickDistinct(this.cats.map((_, i) => i), this.cats.length);
      order.forEach((i, n) => { if (n) { const [u, v] = far(); steps.push({ kind: 'away', x: u, y: v, secs: 0.75, look: k }); } const { job } = this.cats[i]; steps.push({ kind: 'cat', cat: i, look: k, x: job.x + job.w / 2, y: job.y + job.h / 2, secs: l.secs + SETTLE, sight: l.sight || 1 }); });
    });
    steps.push({ kind: 'think', secs: 1.0 }); this.steps = steps; this.step = 0; this.stepT = 0; this.lookTotal = this.cats.map((_, i) => steps.filter((s) => s.cat === i).reduce((a, s) => a + s.secs - SETTLE, 0));
    this.emit('look'); return true;
  }
  hold(on) { if (this.phase !== 'look') return; if (on && !this.held && this.gasp <= 0) { this.held = true; this.emit('breathin'); } else if (!on && this.held) { this.held = false; this.emit('breathout'); } }
  get gaze() { return this.phase === 'look' ? this.steps[this.step] : null; }
  /** Tolerance in notice units: the owner is sure (suspicion 1) when a calm cat's mismatch reaches this. */
  get need() { return this.owner.need - (this.kit.mercy || 0); }
  get limit() { return 1 - this.need / 100; }

  tick(dt) {
    if (this.phase === 'paint') { if (!this.started) return; const was = this.left; this.left = Math.max(0, this.left - dt); if (this.left <= 10 && Math.ceil(this.left) < Math.ceil(was)) this.emit('tick', { n: Math.ceil(this.left) }); if (this.left <= 0) { this.emit('late'); this.ready(); } return; }
    if (this.phase !== 'look') return;
    this.t += dt; this.gasp = Math.max(0, this.gasp - dt);
    if (this.held) { this.breath -= dt; if (this.breath <= 0) { this.breath = 0; this.held = false; this.gasp = BREATH.gaspSecs; this.emit('gasp'); } } else this.breath = Math.min(this.breathMax, this.breath + dt * BREATH.refill * (this.breathMax / 3));
    const s = this.steps[this.step]; this.stepT += dt;
    if (s.kind === 'cat' && this.stepT > SETTLE) {
      const c = this.cats[s.cat]; const calm = this.held ? 1 : this.gasp > 0 ? BREATH.gasp : BREATH.twitch;
      const n = c.looks[s.look].notice; c.sus += (n / this.limit) * calm * (dt / this.lookTotal[s.cat]);
      if (!this.held && this.gasp <= 0 && !s.twitched) { s.twitched = true; this.emit('twitch', { cat: s.cat }); }
      if (c.sus >= 1 && !c.seen) { c.seen = true; this.emit('seen', { cat: s.cat }); this.finish(); return; }
    }
    this.suspicion = Math.max(0, ...this.cats.map((c) => Math.min(1, c.sus)));
    if (this.stepT >= s.secs) { this.stepT = 0; this.step++; if (this.step >= this.steps.length) this.finish(); else this.emit('step', { s: this.steps[this.step] }); }
  }

  judgeWith(job, sight = 1) { return judge(this.px, job, this.sight * sight); }
  // list: { match, safe, c, nm?: a nerve multiplier to use instead of the cat's own }
  payFor(list) {
    const safe = list.filter((r) => r.safe).length; let sum = 0;
    const per = list.map(({ match, safe: ok, c, nm }) => { const p = this.base * this.kit.pay * (nm ?? this.nerveMult(c)) * sizeMult(c.job.pose) * matchMult(match) * (this.perk(c, 'pay') || 1) * (ok ? 1 : CAUGHT_SHARE); sum += p; return p; });
    const bonus = safe === list.length ? 1 + FRIEND_BONUS * (list.length - 1) : 1;
    return { total: Math.round(sum * bonus), per, bonus };
  }

  finish() {
    // When one cat is seen the others slip away: they count as safe if they had not been noticed.
    const list = this.cats.map((c) => { const all = c.looks; const worst = all.reduce((a, b) => (b.notice > a.notice ? b : a)); const match = Math.round(all.reduce((a, b) => a + b.match, 0) / all.length); return { cat: c.cat, c, match, safe: !c.seen, sus: Math.min(1, c.sus), worst: worst.worst, nerveMult: this.nerveMult(c), size: sizeMult(c.job.pose) }; });
    const pay = this.payFor(list); list.forEach((r, i) => { r.pay = Math.round(pay.per[i]); });
    this.verdict = { list, allSafe: list.every((r) => r.safe), pay: pay.total, bonus: pay.bonus, match: Math.min(...list.map((r) => r.match)), nerveMult: Math.max(...list.map((r) => r.nerveMult)), score: Math.round(list.reduce((a, r) => a + r.match * r.nerveMult * r.size * (r.safe ? 1 : 0.2), 0) * 2) };
    this.phase = 'done'; this.emit('done', { safe: this.verdict.allSafe });
  }
}

export { ROOMS, POSE_IDS, CATS, HOMES };
