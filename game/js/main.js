// Wires the rules (logic.js), the picture (scene.js), the page (ui.js) and the sound together.
import { Game, Round, ROOMS } from './logic.js';
import { Scene, roomPixels, W, H } from './scene.js';
import { SAVE_KEY, HOMES, CATS, CAT, fmt, fmtRate } from './data.js';
import { dailyRoom } from './roomdata.js';
import { dipColor, BRUSHES, STAMP_R } from './paint.js';
import { SaveStore, encodeSave, decodeSave } from './save.js';
import { packText, unpackText, makeJobs, toCode, fromCode } from './share.js';
import { catCanvas, catFace } from './catart.js';
import { TITLE_CAT } from './titlecat.js';
import { audio } from './audio.js';
import * as ui from './ui.js';

const { $, html, toast, modal, closeModal } = ui;
const store = new SaveStore({ key: SAVE_KEY, db: 'there-is-no-cat' });
const params = new URLSearchParams(location.search);
const state = { screen: 'title', game: new Game(), round: null, home: 0, tab: 'tools', find: null };
const tools = { pot: 0, tool: 'dip', size: 'fat', ruler: false, behind: false, shift: false };
const scene = new Scene($('scene'));
const DARE_HOME = 'https://mibingy.itch.io/there-is-no-cat';
let scale = 1;

// ---------------------------------------------------------------- saving
let saveSoon = 0;
function save(now = false) { if (now) { clearTimeout(saveSoon); saveSoon = 0; store.write(state.game.toJSON()); } else if (!saveSoon) saveSoon = setTimeout(() => { saveSoon = 0; store.write(state.game.toJSON()); }, 800); }
const today = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };

// ---------------------------------------------------------------- rooms: painted once, kept
const seedOf = (where) => (where.day ? where.day : where.room + 1);
const roomOf = (where) => (where.day ? dailyRoom(where.day) : ROOMS[where.room]);
const pxCache = new Map();
function pixels(where) { const k = where.day ? `d${where.day}` : `r${where.room}`; let v = pxCache.get(k); if (!v) { v = roomPixels(roomOf(where), seedOf(where)); pxCache.set(k, v); if (pxCache.size > 5) pxCache.delete(pxCache.keys().next().value); } return v; }

// ---------------------------------------------------------------- screens
function go(screen) { state.screen = screen; ui.show(screen === 'find' ? 'play' : screen); $('cur').style.display = 'none'; if (screen !== 'play') $('card').classList.remove('on'); }

function title() { go('title'); html($('title'), ui.titleHtml(state.game, today())); drawCover($('cover')); audio.music('menu'); }
/** The title picture: the parlour, with a cat that is hardly there. Its eyes follow the pointer. */
let cover = null;
function drawCover(cv) {
  const { cv: room, px } = pixels({ room: 1 }); const k = 720 / H; const back = document.createElement('canvas'); back.width = 1280; back.height = 720; const c = back.getContext('2d'); const { job } = makeJobs(unpackText(TITLE_CAT).cats, px)[0];
  c.save(); c.scale(k, k); c.translate(-180, 0); c.drawImage(room, 0, 0); c.drawImage(room, 735, 150, 56, 34, 735, 203, 56, 34); c.translate(job.x, job.y); c.drawImage(catCanvas(job), 0, 0, job.w, job.h); c.restore();
  const g = c.createLinearGradient(0, 0, 640, 0); g.addColorStop(0, 'rgba(31,79,80,.97)'); g.addColorStop(0.6, 'rgba(31,79,80,.9)'); g.addColorStop(1, 'rgba(31,79,80,0)'); c.fillStyle = g; c.fillRect(0, 0, 640, 720);
  cover = { cv, back, job, k, blink: 2, look: null }; coverFace();
}
function coverFace(eyes = 'open') { const { cv, back, job, k, look } = cover; const c = cv.getContext('2d'); c.drawImage(back, 0, 0); c.save(); c.scale(k, k); c.translate(job.x - 180, job.y); catFace(c, job, { eyes, lines: 0.4, look }); c.restore(); }
document.addEventListener('pointermove', (ev) => { if (state.screen !== 'title' || !cover) return; const b = $('stage').getBoundingClientRect(); cover.look = [(ev.clientX - b.left) / scale / cover.k + 180 - cover.job.x, (ev.clientY - b.top) / scale / cover.k - cover.job.y]; coverFace(); });
setInterval(() => { if (state.screen === 'title' && cover && !document.hidden) { coverFace('shut'); setTimeout(() => { if (state.screen === 'title') coverFace(); }, 140); } }, 4200);

function map(home = state.home) {
  state.home = home; state.round = null; go('map'); audio.music('menu'); audio.loop('gaze', false);
  if (!$('map').firstChild) $('map').innerHTML = '<div class="top" id="top"></div><div class="homes" id="homes"></div><div class="page" id="page"></div><div class="box"><div class="tabs" id="tabs"></div><div class="list" id="list"></div></div>';
  drawMap();
}
function drawMap() {
  const g = state.game; html($('top'), ui.topHtml(g)); html($('homes'), ui.homesHtml(g, state.home)); $('page').style.setProperty('--c', HOMES[state.home].color);
  if (html($('page'), ui.pageHtml(g, state.home))) { ui.drawIcons($('page')); thumbs(); } drawShop(); tickMap();
}
function drawShop() { const s = ui.shopHtml(state.game, state.tab); html($('tabs'), s.tabs); if (html($('list'), s.body)) ui.drawIcons($('list')); }
// Numbers that run: updated in place, once a second.
function tickMap() {
  if (state.screen !== 'map') return; const g = state.game; $('money').textContent = fmt(g.treats); $('rate').textContent = fmtRate(g.perMinute);
  for (const b of $('list').querySelectorAll('.item')) b.classList.toggle('can', b.dataset.cost !== '' && !b.disabled && g.treats >= Number(b.dataset.cost));
  for (const b of $('tabs').querySelectorAll('button')) b.lastElementChild.classList.toggle('on', ui.canAny(g, b.dataset.id)); const m = $('moveBtn'); if (m) m.disabled = !g.canOpenHome();
}

// Room pictures on the cards, with the cats that stayed. One per frame, kept as small canvases.
const thumbCache = new Map(); let thumbRun = 0;
function thumbOf(i) { const r = state.game.rooms[ROOMS[i].id]; const key = `${i}:${r?.best?.pay || 0}`; if (thumbCache.has(key)) return thumbCache.get(key); const p = pixels({ room: i }); const t = document.createElement('canvas'); t.width = 444; t.height = 244; const c = t.getContext('2d'); c.imageSmoothingQuality = 'high'; const k = 244 / H; c.scale(k, k); c.translate(-(W - 444 / k) * 0.55, 0); c.drawImage(p.cv, 0, 0); if (r?.best?.code) try { for (const { job } of makeJobs(unpackText(r.best.code).cats, p.px)) { c.save(); c.translate(job.x, job.y); c.drawImage(catCanvas(job), 0, 0, job.w, job.h); catFace(c, job, { eyes: 'shut', lines: 0.2, face: 0.8 }); c.restore(); } } catch { /* an old picture: show the room */ } thumbCache.set(key, t); return t; }
function thumbs() { const run = ++thumbRun; const list = [...$('page').querySelectorAll('canvas[data-room]')]; const step = () => { if (run !== thumbRun || state.screen !== 'map') return; const cv = list.shift(); if (!cv) return; cv.getContext('2d').drawImage(thumbOf(Number(cv.dataset.room)), 0, 0); if (list.length) setTimeout(step, 0); }; step(); }

// ---------------------------------------------------------------- one hiding
function startRound(where) {
  const g = state.game; const p = pixels(where); const seed = params.has('seed') ? Number(params.get('seed')) : Math.floor(Math.random() * 1e9);
  const r = where.day ? g.dailyRound(roomOf(where), where.day, p.px) : g.round(where.room, p.px, seed); state.round = r; state.where = where; r.seed3 = seed % 97; scene.view = { pointer: null }; scene.enter = undefined; go('play'); scene.setRoom(r.room, seedOf(where)); $('card').classList.remove('on');
  const spots = [[500, 230], [860, 250], [660, 40]]; const cats = where.day ? g.lastCats.slice(0, 1) : g.lastCats.slice(0, r.kit.maxCats); cats.forEach((c, i) => { r.addCat(c, g.lastPose, ...spots[i]); r.makeRoom(); }); if (!g.poses.includes(g.lastPose) && !where.day) r.setPose('loaf');
  Object.assign(tools, { pot: 0, tool: 'dip', size: 'fat', behind: false }); audio.play('open'); audio.music('place'); drawPlay(); say(g.seen.place ? null : '<b>Drag the cat</b> to a hiding place. Busy places take more nerve, and pay more.');
}
let hint = null;
function say(t) { hint = t; drawOver(); }

function drawPlay() {
  const r = state.round; const t = $('tray'); if (!r) return;
  if (r.phase === 'place') { if (html(t, ui.placeTray(state.game, r))) ui.drawIcons(t); $('paintBtn').disabled = !r.allClear; } else if (r.phase === 'paint') html(t, ui.paintTray(r, tools)); else if (r.phase === 'look') html(t, ui.lookTray(r)); else html(t, ui.doneTray(r));
  drawOver(); scene.dirty = true;
}
function drawOver() {
  const r = state.round; const o = $('over'); if (state.screen === 'find') { drawFindOver(); return; } if (!r) return; let s = '';
  if (r.phase === 'place') { s += '<button class="btn small pale back" data-act="map">Contents</button>' + ui.placeStory(r); r.cats.forEach((c, i) => { const n = r.nerveMult(c); const clear = r.clear(i); const below = c.job.y < 74; s += `<div class="nerve ${n < 1.8 ? 'n1' : n < 2.9 ? 'n2' : 'n3'}" style="left:${Math.max(330, Math.min(1180, c.job.x + c.job.w / 2))}px;top:${below ? c.job.y + c.job.h + 66 : c.job.y - 8}px">${clear ? `<b>Nerve x${n.toFixed(1)}</b><small>${n < 1.8 ? 'Easy to match' : n < 2.9 ? 'Some detail behind it' : 'Hard to match'}</small>` : '<b>Too close</b><small>Cats may not overlap</small>'}</div>`; }); }
  if (r.phase === 'paint') s += `<div class="clock" id="clock"><b>${Math.ceil(r.left)}</b><small>${r.started ? `until ${r.owner.name.split(',')[0]}` : 'starts at the first dip'}</small></div>`;
  if (r.phase === 'look' || r.phase === 'done') { const g = r.gaze; const text = r.phase === 'look' ? (g.kind === 'enter' ? r.owner.hello[r.seed3 % r.owner.hello.length] : g.tag || (g.kind === 'think' ? 'Hmm...' : '')) : ''; if (text) s += `<div class="bubble">${text}</div>`; if (r.phase === 'done' && !r.verdict.allSafe && !scene.view.lightsUp) s += `<div class="bubble cat">${r.owner.cat}</div>`; }
  if (r.phase === 'done' && scene.view.marks) r.verdict.list.forEach((q, i) => { if (q.worst && (!q.safe || q.worst.amount > 0.22)) s += `<div class="why" style="left:${Math.max($('card').classList.contains('left') ? 790 : 330, Math.min($('card').classList.contains('left') ? 1140 : 710, q.c.job.x + q.worst.x))}px;top:${Math.min(540, q.c.job.y + q.worst.y + q.worst.r + 26)}px">${ui.whyText(q, r.seed3 + i)}</div>`; });
  if (hint && r.phase !== 'done') s += `<div class="hintbar">${hint}</div>`;
  html(o, s);
}

function beginPaint() { const r = state.round; if (!r.startPaint()) return; state.game.seen.place = 1; state.game.lastCats = r.cats.map((c) => c.cat); if (!r.daily) state.game.lastPose = r.cur.job.pose; audio.play('ready'); audio.urgency(0); audio.music('paint'); drawPlay(); say(state.game.seen.paint ? null : 'A pot is open. <b>Click a colour in the room</b> to fill it.'); }
function peekNow() { const r = state.round; if (!r.peek()) return; audio.play('peek'); scene.view.peek = true; scene.dirty = true; clearTimeout(peekNow.t); peekNow.t = setTimeout(() => { scene.view.peek = false; scene.dirty = true; }, 2600); drawPlay(); }
function pickPot(i) { const r = state.round; if (!r || i >= r.pots.length) return; const same = tools.pot === i; tools.pot = i; if (!r.pots[i] || (same && tools.tool !== 'dip' && !r.potLocked(i))) tools.tool = 'dip'; else tools.tool = 'brush'; audio.play('click'); drawPlay(); cursor(); }
function dunkNow() { const r = state.round; if (r.dunk(tools.pot)) { tools.tool = 'brush'; scene.touch(r.cur.job); scene.burst(r.cur.job.x + r.cur.job.w / 2, r.cur.job.y + r.cur.job.h / 2, [ui.css(r.pots[tools.pot].rgb)], 18); drawPlay(); } }
function undoNow() { const r = state.round; if (r.phase !== 'paint') return; if (!r.cur.job.strokes.length) { const k = r.cats.findIndex((c) => c.job.strokes.length); if (k < 0) return; r.select(k); } if (r.undo()) { audio.play('wash'); scene.touch(r.cur.job); drawPlay(); } }
function readyNow() { const r = state.round; if (!r.started) return; stroke = null; audio.loop('brush', false); r.ready(); }

// What the rules report, turned into sound and pictures.
function handle(events) {
  const r = state.round; const g = state.game;
  for (const e of events) {
    if (e.t === 'dip') audio.play('dip', { i: e.i }); else if (e.t === 'dunk') audio.play('dunk'); else if (e.t === 'stamp') audio.play('stamp'); else if (e.t === 'cut') audio.play('pose'); else if (e.t === 'tick') audio.play('tick');
    else if (e.t === 'late') toast('Too late. The door!');
    else if (e.t === 'look') { stroke = null; audio.loop('brush', false); $('cur').style.display = 'none'; scene.view.peek = false; scene.view.hideCats = false; tools.behind = false; scene.g = { x: 300, y: 320, rx: 120, ry: 110 }; audio.play('door'); audio.music('look'); audio.play('mumble', { who: r.ownerId, mood: 'ask' }); drawPlay(); say(g.seen.look ? null : `When ${r.owner.name.split(',')[0]} looks at the cat, <b>hold your breath</b>. Let go to breathe.`); } else if (e.t === 'step') { if (e.s.tag && e.s.kind === 'away') audio.play('hmm', { who: r.ownerId }); if (e.s.kind === 'think') audio.play('mumble', { who: r.ownerId, mood: 'hmm' }); drawOver(); } else if (e.t === 'breathin') audio.play('breathin'); else if (e.t === 'breathout') audio.play('breathout'); else if (e.t === 'gasp') { audio.play('gasp'); toast('Out of breath!'); } else if (e.t === 'twitch') audio.play('twitch'); else if (e.t === 'done') finish();
  }
}
function finish() {
  const r = state.round; const g = state.game; const v = r.verdict; const news = r.daily ? { daily: g.finishDaily(r) } : g.finish(r); g.seen.look = 1; save(true);
  audio.loop('gaze', false); scene.doneAt = scene.t; scene.view.marks = true; hint = null; hold(false);
  if (v.allSafe) { audio.play('mumble', { who: r.ownerId, mood: 'nothing' }); setTimeout(() => { audio.play('safe'); audio.music('win'); }, 420); } else { audio.play('mumble', { who: r.ownerId, mood: 'cat' }); setTimeout(() => audio.play('caught'), 260); audio.music(null); }
  drawPlay(); const card = $('card'); const mid = r.cats.reduce((n, c) => n + c.job.x + c.job.w / 2, 0) / r.cats.length; card.className = `${v.allSafe ? '' : 'bad'} ${mid > 740 ? 'left' : ''}`;  card._h = null; html(card, ui.verdictCard(g, r, news));
  setTimeout(() => { if (state.round !== r) return; scene.view.lightsUp = true; card.classList.add('on'); $('toasts').textContent = ''; scene.dirty = true; drawOver(); (news.stars || []).forEach((k, i) => setTimeout(() => audio.play('star', { i: k }), 300 + i * 200)); if (!r.daily) countUp(v.pay); if (news.ending) setTimeout(() => ending(), 1600); }, v.allSafe ? 900 : 1300);
}
function countUp(to) { const el = $('payN'); if (!el) return; const t0 = performance.now(); let k = 0; const f = () => { const t = Math.min(1, (performance.now() - t0) / 700); if (!el.isConnected) return; el.textContent = fmt(to * t * (2 - t)); if (t * 7 > k) { audio.play('treat', { i: k }); k++; } if (t < 1) setTimeout(f, 33); }; f(); }
function ending() { audio.music('end'); modal(ui.endHtml(state.game), true); const c = $('endPic').getContext('2d'); const p = scene.cv; c.drawImage(p, 0, p.height * 0.1, p.width, p.width * (330 / 972), 0, 0, 972, 330); }

// ---------------------------------------------------------------- "find my cat"
async function dare() { const r = state.round; const code = await toCode(packText(r.cats, r.daily ? { day: r.daily } : { room: r.index })); const own = /itch\.zone|github\.io|localhost|127\.0\.0\.1/.test(location.host) ? location.href.split(/[?#]/)[0] : DARE_HOME; modal(ui.dareHtml(`${own}#cat=${code}`, code)); }
async function openFind(text) { const u = await fromCode(text); if (!u || (!u.where.day && !ROOMS[u.where.room])) { toast('That is not a cat I know. Copy the whole code.'); audio.play('deny'); return false; } const p = pixels(u.where); closeModal(); state.round = null; state.find = { room: roomOf(u.where), cats: makeJobs(u.cats, p.px), phase: 'find', active: -1, left: 5, t: 0, found: [], marks: [], gaze: null }; go('find'); scene.view = {}; scene.enter = undefined; scene.setRoom(state.find.room, seedOf(u.where)); html($('tray'), `<div class="story">Somebody says there is no cat in this picture.<small>Click where you think it is.</small></div><button class="btn pale" data-act="leavefind">Leave</button>`); audio.play('open'); audio.music('place'); drawFindOver(); return true; }
function drawFindOver() { const f = state.find; html($('over'), `<div class="clock"><b>${f.left}</b><small>${f.left === 1 ? 'guess' : 'guesses'} left</small></div>${f.over ? `<div class="bubble ${f.won ? '' : 'cat'}" style="left:480px;top:20px">${f.won ? `Found in ${f.t.toFixed(1)} seconds!` : 'There is a cat after all.'}</div>` : ''}`); }
function guess(x, y) {
  const f = state.find; if (!f || f.over) return; const k = f.cats.findIndex(({ job }, i) => !f.found.includes(i) && x >= job.x && y >= job.y && x < job.x + job.w && y < job.y + job.h && job.map[Math.floor((y - job.y) * 2) * job.base.w + Math.floor((x - job.x) * 2)]);
  if (k >= 0) { f.found.push(k); const { job } = f.cats[k]; f.marks.push({ ok: true, x: job.x + job.w / 2, y: job.y + job.h / 2, r: Math.max(job.w, job.h) * 0.5 }); audio.play('found'); } else { f.left--; f.marks.push({ x, y }); audio.play('wrong'); }
  if (f.found.length === f.cats.length) { f.over = true; f.won = true; audio.play('meow', { i: 1 }); } else if (f.left <= 0) { f.over = true; f.cats.forEach(({ job }, i) => { if (!f.found.includes(i)) f.marks.push({ ok: true, x: job.x + job.w / 2, y: job.y + job.h / 2, r: Math.max(job.w, job.h) * 0.5 }); }); audio.play('caught'); }
  if (f.over) html($('tray'), `<div class="story">${f.won ? 'You found it. The cat would like you to keep quiet.' : 'It was right there.'}<small>Now hide one of your own.</small></div><button class="btn red" data-act="leavefind">Play There Is No Cat</button>`);
  scene.view.found = f.marks; scene.dirty = true; drawFindOver();
}

// ---------------------------------------------------------------- pointer
let stroke = null; let dragging = null; let ptr = null;
function pos(ev) { const b = $('scene').getBoundingClientRect(); return [((ev.clientX - b.left) / b.width) * W, ((ev.clientY - b.top) / b.height) * H]; }
const half = (v) => Math.round(v * 2) / 2;
function hitCat(r, x, y, pad = 0) { let best = -1; r.cats.forEach(({ job }, i) => { if (x < job.x - pad || y < job.y - pad || x > job.x + job.w + pad || y > job.y + job.h + pad) return; const X = Math.floor((x - job.x) * 2); const Y = Math.floor((y - job.y) * 2); const on = X >= 0 && Y >= 0 && X < job.base.w && Y < job.base.h && job.map[Y * job.base.w + X]; if (on || best < 0) best = i; }); return best; }

$('scene').addEventListener('pointerdown', (ev) => {
  const [x, y] = pos(ev); const r = state.round; ev.preventDefault(); if (state.screen === 'find') { guess(x, y); return; } if (!r) return;
  if (r.phase === 'place') { const i = hitCat(r, x, y, 6); if (i < 0) return; r.select(i); $('scene').setPointerCapture(ev.pointerId); dragging = [x - r.cur.job.x, y - r.cur.job.y]; scene.view.lifted = true; audio.play('lift'); drawPlay(); return; }
  if (r.phase === 'look') { hold(true); return; }
  if (r.phase !== 'paint') return; $('scene').setPointerCapture(ev.pointerId); ptr = [x, y];
  if (ev.button === 2) { const i = r.pots[tools.pot] && r.potLocked(tools.pot) ? r.pots.findIndex((p) => !p) : tools.pot; if (i >= 0) { tools.pot = i; doDip(x, y); } else { audio.play('deny'); toast('Every pot is in use. Undo to free one.'); } return; }
  if (tools.tool === 'dip') { doDip(x, y); return; }
  if (tools.tool === 'potato') { if (!r.potato) { r.cut(x, y); cursor(); } else { const i = hitCat(r, x, y, STAMP_R); if (i >= 0) { r.select(i); r.stamp(half(x), half(y)); scene.touch(r.cur.job); if (r.prints <= 0) { tools.tool = 'brush'; r.potato = null; } drawPlay(); cursor(); } } return; }
  if (!r.pots[tools.pot]) { tools.tool = 'dip'; drawPlay(); return; }
  const i = hitCat(r, x, y, 40); if (i >= 0) r.select(i); if (r.brush(tools.pot, tools.size, half(x), half(y))) { stroke = { x, y, from: [half(x), half(y)], n: 0 }; scene.touch(r.cur.job); audio.loop('brush', true, { speed: 0.2, size: BRUSHES[tools.size] / 24 }); if (hint) { state.game.seen.paint = 1; say(state.game.seen.ready ? null : 'Cover the whole cat, then add what is behind it. <b>Hide!</b> when you are done.'); state.game.seen.ready = 1; } }
});
function doDip(x, y) { const r = state.round; if (r.dip(tools.pot, x, y)) { tools.tool = 'brush'; scene.burst(x, y, [ui.css(r.pots[tools.pot].rgb)], 8); drawPlay(); cursor(); if (!state.game.seen.paint) say('Now <b>paint the cat</b>. The other pots hold other colours.'); } else audio.play('deny'); }

function movePtr(ev) {
  const [x, y] = pos(ev); ptr = [x, y]; const r = state.round; if (!r) return;
  if (r.phase === 'place') { if (dragging) { r.move(x - dragging[0], y - dragging[1]); scene.view.pointer = null; scene.dirty = true; drawOver(); $('paintBtn').disabled = !r.allClear; } return; }
  if (r.phase !== 'paint') return; scene.view.pointer = [x, y];
  if (stroke) {
    const d = Math.hypot(x - stroke.x, y - stroke.y); if (tools.ruler || tools.shift) { const { job } = r.cur; const s = job.strokes[job.strokes.length - 1]; let ex = x; let ey = y; const dx = x - stroke.from[0]; const dy = y - stroke.from[1]; const a = Math.atan2(dy, dx); const q = Math.round(a / (Math.PI / 4)) * (Math.PI / 4); if (Math.abs(a - q) < 0.12) { const L = Math.hypot(dx, dy); ex = stroke.from[0] + Math.cos(q) * L; ey = stroke.from[1] + Math.sin(q) * L; } job.strokes.pop(); job.reset(); job.add({ ...s, pts: [[stroke.from[0] - job.x, stroke.from[1] - job.y], [half(ex) - job.x, half(ey) - job.y]] }); scene.touch(job); } else if (d > 1.2) r.drag(half(x), half(y)); if (d > 1.2) { scene.touch(r.cur.job); audio.loop('brush', true, { speed: Math.min(1, d / 30), size: BRUSHES[tools.size] / 24 }); stroke.x = x; stroke.y = y; }
  } else scene.dirty = true;
  cursor();
}
$('scene').addEventListener('pointermove', (ev) => { const list = stroke && !tools.ruler && !tools.shift && ev.getCoalescedEvents ? ev.getCoalescedEvents() : null; if (list && list.length > 1) list.forEach(movePtr); else movePtr(ev); });
function up() { if (dragging) { dragging = null; scene.view.lifted = false; audio.play('place'); scene.dirty = true; drawPlay(); } if (stroke) { stroke = null; audio.loop('brush', false); drawPlay(); } hold(false); if (tools.behind) setBehind(false); }
window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); window.addEventListener('blur', up);
$('scene').addEventListener('pointerleave', () => { $('cur').style.display = 'none'; if (scene.view.pointer) { scene.view.pointer = null; scene.dirty = true; } });
$('scene').addEventListener('contextmenu', (ev) => ev.preventDefault());
$('scene').addEventListener('wheel', (ev) => { const r = state.round; if (r?.phase !== 'paint') return; const b = r.kit.brushes; const i = b.indexOf(tools.size) + (ev.deltaY > 0 ? 1 : -1); if (b[i]) { tools.size = b[i]; if (tools.tool === 'potato') tools.tool = 'brush'; drawPlay(); cursor(); } }, { passive: true });

// The brush, the dropper or the potato under the pointer: a small element, so moving it does not redraw the room.
let curKey = '';
function cursor() {
  const el = $('cur'); const r = state.round; if (!ptr || r?.phase !== 'paint') { el.style.display = 'none'; $('scene').style.cursor = r?.phase === 'place' ? 'grab' : 'default'; return; } $('scene').style.cursor = 'none'; el.style.display = 'block'; el.style.transform = `translate(${ptr[0]}px, ${ptr[1]}px)`;
  if (tools.tool === 'dip') { const c = ui.css(dipColor(r.px, ptr[0], ptr[1])); if (curKey !== 'dip') { el.innerHTML = '<div class="dot"></div><div class="drop"></div>'; curKey = 'dip'; } el.lastElementChild.style.background = c; } else if (tools.tool === 'potato') { const k = r.potato ? `p${r.potato.sx},${r.potato.sy}` : 'cut'; if (curKey !== k) { curKey = k; el.innerHTML = r.potato ? '' : `<div class="ring" style="width:${STAMP_R * 2}px;height:${STAMP_R * 2}px"></div>`; if (r.potato) el.append(Scene.potatoCanvas(r.px, r.potato)); } } else { const d = Math.max(7, BRUSHES[tools.size] * 2); const p = r.pots[tools.pot]; const k = `b${d}${p ? p.rgb : ''}`; if (curKey !== k) { curKey = k; el.innerHTML = `<div class="ring" style="width:${d}px;height:${d}px"></div>${p ? `<div class="drop" style="background:${ui.css(p.rgb)};width:26px;height:26px;left:${d / 2 + 4}px;top:${-d / 2 - 26}px;border-width:3px"></div>` : ''}`; } }
}
function hold(on) { const r = state.round; if (r?.phase !== 'look') return; r.hold(on); $('hold')?.classList.toggle('on', r.held); scene.dirty = true; }
function setBehind(on) { tools.behind = on; scene.view.hideCats = on; scene.dirty = true; if (state.round?.phase === 'paint') document.querySelector('[data-act="behind"]')?.classList.toggle('on', on); }

// ---------------------------------------------------------------- buttons
const ACT = {
  begin() { audio.play('open'); if (!state.game.hidings) startRound({ room: 0 }); else map(ROOMS[Math.max(0, state.game.nextRoom)].home); },
  title, map() { audio.play('close'); const n = state.game.nextRoom; map(state.round?.daily || !state.round ? state.home : state.round.verdict && n >= 0 ? ROOMS[n].home : state.round.room.home); },
  home(d) { audio.play('click'); state.home = Number(d.i); drawMap(); }, tab(d) { audio.play('click'); state.tab = d.id; $('list').scrollTop = 0; drawMap(); },
  move() { if (state.game.openHome()) { audio.play('unlock'); save(true); state.home = state.game.homes - 1; drawMap(); toast(`Welcome to ${HOMES[state.home].name}.`); } },
  up(d) { if (state.game.buy(d.id)) bought(); else broke(); }, cat(d) { if (state.game.buyCat(d.id)) { state.game.lastCats = [d.id]; bought(); audio.play('meow', { i: CATS.findIndex((c) => c.id === d.id) }); } else broke(); }, pose(d) { if (state.game.buyPose(d.id)) { state.game.lastPose = d.id; bought(); audio.play('pose'); } else broke(); },
  room(d) { startRound({ room: Number(d.i) }); }, next() { startRound({ room: state.game.nextRoom }); }, again() { startRound(state.where); }, daily() { startRound({ day: today() }); },
  pickcat(d) { const r = state.round; const k = r.cats.findIndex((c) => c.cat === d.id); if (k >= 0) { if (r.cats.length > 1 && k === r.active) r.removeCat(k); else r.select(k); } else if (r.cats.length < r.kit.maxCats) { r.addCat(d.id, 'loaf', 840, 250); r.makeRoom(); } else r.swapCat(d.id); audio.play('meow', { i: CATS.findIndex((c) => c.id === d.id) }); drawPlay(); },
  pickpose(d) { state.round.setPose(d.id); audio.play('pose'); drawPlay(); }, flip() { const r = state.round; r.setPose(r.cur.job.pose, !r.cur.job.flip); audio.play('pose'); drawPlay(); }, paint: beginPaint,
  pot(d) { pickPot(Number(d.i)); }, brush(d) { tools.size = d.id; tools.tool = state.round.pots[tools.pot] ? 'brush' : 'dip'; audio.play('click'); drawPlay(); }, dunk: dunkNow, ruler() { tools.ruler = !tools.ruler; audio.play('click'); drawPlay(); }, potato() { const r = state.round; tools.tool = 'potato'; r.potato = null; audio.play('click'); drawPlay(); say(state.game.seen.potato ? null : 'Click the room to <b>cut a print</b>, then stamp it on the cat.'); state.game.seen.potato = 1; }, mirror: peekNow, undo: undoNow, ready: readyNow, behind() {},
  owners() { scene.view.peek = !scene.view.peek; scene.view.marks = !scene.view.peek; scene.dirty = true; audio.play('peek'); drawOver(); }, bare() { scene.view.hideCats = !scene.view.hideCats; scene.dirty = true; audio.play('click'); },
  dare, copylink() { copy(`There is no cat in this picture. ${$('dareLink').value}`); }, copycode() { copy($('dareCode').value); }, find() { audio.play('open'); modal(ui.findHtml()); $('findCode').focus(); }, findgo() { openFind($('findCode').value); }, leavefind() { state.find = null; history.replaceState(null, '', location.pathname + location.search); if (state.game.hidings) map(); else title(); },
  close() { audio.play('close'); closeModal(); if (state.screen === 'map') drawMap(); }, async settings() { audio.play('open'); modal(ui.settingsHtml(state.game)); $('saveCode').value = await encodeSave(state.game.toJSON()); }, calm(d) { state.game.settings.calm = d.v === '1'; save(); ACT.settings(); }, fps(d) { state.game.settings.fps = Number(d.v); save(); ACT.settings(); },
  copysave() { copy($('saveCode').value); }, async loadsave() { const o = await decodeSave($('saveCode').value); if (!o) { toast('That is not a save code.'); return; } state.game = Game.fromJSON(o); thumbCache.clear(); save(true); closeModal(); map(0); toast('Loaded.'); }, reset() { modal('<h2>Start over?</h2><p>All treats, cats and pictures go. The cat will not remember a thing.</p><div class="row"><button class="btn red" data-act="reset2">Start over</button><button class="btn pale" data-act="close">Keep playing</button></div>'); }, async reset2() { await store.clear(); state.game = new Game(); thumbCache.clear(); save(true); closeModal(); title(); },
};
function bought() { audio.play('buy'); save(); drawMap(); } function broke() { audio.play('deny'); toast('Not enough treats yet.'); }
function copy(t) { const ok = () => { audio.play('buy'); toast('Copied.'); }; const old = () => { const a = document.createElement('textarea'); a.value = t; document.body.append(a); a.select(); document.execCommand('copy'); a.remove(); ok(); }; if (navigator.clipboard?.writeText) navigator.clipboard.writeText(t).then(ok, old); else old(); }

document.addEventListener('pointerdown', (ev) => { audio.unlock(); if (ev.target.closest('#hold')) { hold(true); ev.preventDefault(); } if (ev.target.closest('[data-act="behind"]')) setBehind(true); }, true);
document.addEventListener('click', (ev) => { const t = ev.target.closest('[data-act]'); if (!t || t.disabled) return; tip(null); ACT[t.dataset.act]?.(t.dataset); });
document.addEventListener('input', (ev) => { const k = ev.target.dataset?.set; if (!k) return; state.game.settings[k] = Number(ev.target.value); audio.setVolume({ sfx: state.game.settings.sfx, music: state.game.settings.music }); if (k === 'sfx') audio.play('dip', { i: 2 }); save(); });
document.addEventListener('keydown', (ev) => {
  audio.unlock(); if (/^(INPUT|TEXTAREA)$/.test(ev.target.tagName)) return; const r = state.round; const k = ev.key.toLowerCase(); if (ev.key === 'Shift') tools.shift = true; if (ev.key === 'Escape' && $('modal').classList.contains('on')) { ACT.close(); return; }
  if (state.screen !== 'play' || !r || $('modal').classList.contains('on')) return;
  if (ev.code === 'Space') { ev.preventDefault(); if (ev.repeat) return; if (r.phase === 'look') hold(true); return; } if (ev.repeat && k !== 'z') return;
  if (r.phase === 'place' && k === 'f') ACT.flip(); if (r.phase !== 'paint') return;
  if (k >= '1' && k <= '8') pickPot(Number(k) - 1); else if (k === 'z') undoNow(); else if (k === 'b') { const b = r.kit.brushes; tools.size = b[(b.indexOf(tools.size) + 1) % b.length]; ACT.brush({ id: tools.size }); } else if (k === 'd') dunkNow(); else if (k === 'r' && r.kit.ruler) ACT.ruler(); else if (k === 'e' && r.prints > 0) ACT.potato(); else if (k === 'm') peekNow(); else if (k === 'v') setBehind(true); cursor();
});
document.addEventListener('keyup', (ev) => { if (ev.key === 'Shift') tools.shift = false; if (ev.code === 'Space') { ev.preventDefault(); hold(false); } if (ev.key.toLowerCase() === 'v') setBehind(false); });

function tip(el, ev) { const t = $('tip'); if (!el) { t.classList.remove('on'); return; } if (t._for !== el.dataset.tip) { t._for = el.dataset.tip; t.innerHTML = el.dataset.tip; } t.classList.add('on'); const b = $('stage').getBoundingClientRect(); const x = (ev.clientX - b.left) / scale; const y = (ev.clientY - b.top) / scale; t.style.left = `${Math.max(6, Math.min(1274 - t.offsetWidth, x - t.offsetWidth / 2))}px`; t.style.top = `${y > 360 ? y - t.offsetHeight - 16 : y + 22}px`; }
document.addEventListener('mousemove', (ev) => tip(stroke || dragging ? null : ev.target.closest?.('[data-tip]'), ev));

// ---------------------------------------------------------------- size and frames
let fitT = 0;
function fit() { scale = Math.min(window.innerWidth / 1280, window.innerHeight / 720); $('stage').style.transform = `scale(${scale}) translate(-50%, -50%)`; clearTimeout(fitT); fitT = setTimeout(() => scene.resize(scale * (window.devicePixelRatio || 1)), scene.room ? 180 : 0); }
window.addEventListener('resize', fit); fit(); scene.resize(scale * (window.devicePixelRatio || 1));

let last = performance.now(); let blinkAt = 3; let stepAt = 0;
/** Moves the game on by dt seconds (the tests call it directly). */
function advance(dt) {
  const r = state.round; if (state.screen !== 'play' && state.screen !== 'find') return; const pseudo = state.screen === 'find' ? state.find : r; if (state.find && !state.find.over) state.find.t += dt;
  if (r && !$('modal').classList.contains('on')) {
    r.tick(dt); handle(r.takeEvents());
    if (r.phase === 'paint' && r.started) { const c = $('clock'); const n = String(Math.ceil(r.left)); const b = c?.firstElementChild; if (b && b.textContent !== n) { b.textContent = n; c.classList.toggle('late', r.left <= 10); const u = 1 - r.left / r.total; audio.urgency(u); if (c.lastElementChild.textContent.startsWith('starts')) drawOver(); stepAt -= 1; if (stepAt <= 0) { stepAt = u > 0.75 ? 1 : 2; audio.play('step', { near: u }); } } }
    if (r.phase === 'look') { const s = r.gaze; const on = s.kind === 'cat'; const b = $('breathBar'); if (b) { b.firstElementChild.style.transform = `scaleX(${r.breath / r.breathMax})`; b.classList.toggle('low', r.breath < r.breathMax * 0.3); const q = $('susBar'); q.firstElementChild.style.transform = `scaleX(${r.suspicion})`; q.classList.toggle('hot', r.suspicion > 0.7); $('hold').classList.toggle('now', on && !r.held); $('hold').classList.toggle('on', r.held); } audio.loop('gaze', on, { level: r.suspicion }); }
  }
  blinkAt -= dt; if (blinkAt < 0) { const b = scene.view.blink; scene.view.blink = !b; blinkAt = b ? 2.5 + Math.random() * 3 : 0.13; if (r && (r.phase === 'place' || r.phase === 'paint')) scene.dirty = true; }
  scene.update(dt, pseudo);
}
// Draws an even share of the screen's own frames (every one, every second, ...), never by the clock: that would stutter on 75 or 144 Hz.
let shown = 0; let gapAvg = 16.7; let prev = 0;
function frame(now) {
  requestAnimationFrame(frame); const g = now - prev; prev = now; if (g > 2 && g < 40) gapAvg += (g - gapAvg) * 0.05;
  const share = Math.max(1, Math.floor(1000 / gapAvg / state.game.settings.fps + 0.1)); if (++shown % share) return; const dt = Math.min(0.1, (now - last) / 1000); last = now; if (document.hidden || (state.screen !== 'play' && state.screen !== 'find')) return;
  if (!window.__pw?.manual) advance(dt); if (scene.draw(state.screen === 'find' ? state.find : state.round)) window.__pw.draws++;
}

let idleAt = Date.now();
setInterval(() => { const now = Date.now(); const s = Math.min(5, (now - idleAt) / 1000); idleAt = now; if (document.hidden) return; state.game.idle(s); tickMap(); if (Math.floor(now / 1000) % 20 === 0) save(); }, 1000);
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => { if (document.hidden) { hiddenAt = Date.now(); up(); save(true); } else { last = performance.now(); idleAt = Date.now(); if (hiddenAt) state.game.away((Date.now() - hiddenAt) / 1000); tickMap(); } });
window.addEventListener('pagehide', () => save(true));

// ---------------------------------------------------------------- start
async function boot() {
  await Promise.all([document.fonts.load("20px 'Londrina Solid'"), document.fonts.load("20px 'Besley'")]).catch(() => {});
  const old = await store.load(); if (old) { state.game = Game.fromJSON(old); const secs = (Date.now() - (old.savedAt || old.meta?.lastSeen || Date.now())) / 1000; const n = state.game.nextRoom; state.home = n >= 0 ? ROOMS[n].home : state.game.homes - 1; if (secs > 120 && state.game.perMinute > 0) { const a = state.game.away(secs); if (a.treats >= 1) setTimeout(() => modal(ui.awayHtml(a.treats, a.secs)), 50); } }
  audio.setVolume({ sfx: state.game.settings.sfx, music: state.game.settings.music }); if (!/#cat=/.test(location.hash) || !(await openFind(location.hash))) title();
  requestAnimationFrame(frame); document.body.dataset.ready = '1';
}
// Hooks for the browser smoke test and the cover.
window.__pw = { state, scene, tools, startRound, advance, drawPlay, map, title, openFind, pixels, audio, Round, CAT, manual: false, draws: 0 };
boot();
