// Wires the rules (logic.js), the picture (scene.js), the page (ui.js) and the sound together.
import { Game, Round, ROOMS } from './logic.js';
import { Scene, roomPixels, W, H } from './scene.js';
import { SAVE_KEY, HOMES, CATS, CAT, OWNERS, BRUSH_REACH, fmt, fmtRate } from './data.js';
import { strayIn } from './strays.js';
import { dailyRoom } from './roomdata.js';
import { pickColor, BRUSHES, STAMP_R } from './paint.js';
import { SaveStore, encodeSave, decodeSave } from './save.js';
import { packText, unpackText, makeJobs, toCode, fromCode } from './share.js';
import { catCanvas, catFace } from './catart.js';
import { TITLE_CAT } from './titlecat.js';
import { audio } from './audio.js';
import * as ui from './ui.js';

const { $, html, toast, modal, closeModal } = ui;
const store = new SaveStore({ key: SAVE_KEY, db: 'there-is-no-cat' });
const params = new URLSearchParams(location.search);
const state = { screen: 'title', game: new Game(), round: null, home: 0, tab: 'tools', find: null, kept: {} };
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
/** Opens a room. The cats go where they were last time; with `fix` their paint is still on, and painting goes on at once. */
const keyOf = (where) => (where.day ? `d${where.day}` : `r${where.room}`);
function keep(r) { state.kept[keyOf(state.where)] = { cats: r.cats.map(({ cat, job }) => ({ cat, pose: job.pose, flip: job.flip, x: job.x, y: job.y, strokes: job.strokes })), pots: r.pots, rings: r.verdict ? r.verdict.list.filter((q) => ui.marked(q, r.verdict)).map((q) => ({ x: q.c.job.x + q.worst.x, y: q.c.job.y + q.worst.y, r: q.worst.r })) : [] }; }
function startRound(where, fix = false) {
  const g = state.game; const p = pixels(where); const seed = params.has('seed') ? Number(params.get('seed')) : Math.floor(Math.random() * 1e9);
  const r = where.day ? g.dailyRound(roomOf(where), where.day, p.px) : g.round(where.room, p.px, seed); state.round = r; state.where = where; r.seed3 = seed % 97; const old = state.kept[keyOf(where)]; scene.view = { pointer: null }; scene.enter = undefined; go('play'); scene.setRoom(r.room, seedOf(where)); $('card').classList.remove('on');
  const spots = [r.index === 0 ? [890, 190] : [500, 230], [860, 250], [660, 40]]; const cats = where.day ? g.lastCats.slice(0, 1) : g.lastCats.slice(0, r.kit.maxCats); if (fix && old) r.restore(old.cats, old.pots); else cats.forEach((c, i) => { const o = old?.cats[i]; if (o) r.addCat(c, o.pose, o.x, o.y, o.flip); else { r.addCat(c, g.lastPose, ...spots[i]); r.makeRoom(); } if (o && !r.clear(r.active)) r.makeRoom(); });
  Object.assign(tools, { pot: 0, tool: 'dip', size: 'fat', behind: false }); audio.play('open');
  if (fix && old && r.startPaint()) { scene.view.rings = old.rings; audio.music('paint'); tools.tool = r.pots[0] ? 'brush' : 'dip'; drawPlay(); say('The paint is still on. <b>Mend the marked patch.</b> The clock starts with your first stroke.'); return; }
  audio.music('place'); drawPlay(); say(g.seen.place ? null : '<b>Drag the cat</b> to a hiding place. The more there is to paint, the better it pays.');
}
/** Back from painting to choosing a place, while the clock has not started. */
function moveCat() { const r = state.round; if (!r?.unpaint()) return; scene.view.rings = null; $('cur').style.display = 'none'; audio.play('close'); audio.music('place'); drawPlay(); say(null); cursor(); }
let hint = null;
function say(t) { hint = t; drawOver(); }

function drawPlay() {
  const r = state.round; const t = $('tray'); if (!r) return;
  if (r.phase === 'place') { if (html(t, ui.placeTray(state.game, r))) ui.drawIcons(t); $('paintBtn').disabled = !r.allFit; } else if (r.phase === 'paint') html(t, ui.paintTray(r, tools)); else if (r.phase === 'look') html(t, ui.lookTray(r)); else html(t, ui.doneTray(r));
  drawOver(); scene.dirty = true;
}
function drawOver() {
  const r = state.round; const o = $('over'); if (state.screen === 'find') { drawFindOver(); return; } if (!r) return; let s = '';
  if (r.phase === 'place') { s += '<button class="btn small pale back" data-act="map">Contents</button>' + ui.placeStory(r, under(r, 150, 700, 100) ? (under(r, 700, 1270, 100) ? 'thin' : 'right') : ''); r.cats.forEach((c, i) => { const [cls, text] = ui.nerveSign(r, i); const below = c.job.y < 74; s += `<div class="nerve ${cls}" style="left:${Math.max(370, Math.min(1120, c.job.x + c.job.w / 2))}px;top:${below ? c.job.y + c.job.h + 66 : c.job.y - 8}px">${text}</div>`; }); }
  if (r.phase === 'paint') { if (!r.started) s += `<div class="back"><button class="btn small pale" data-act="movecat">Move the cat</button>${r.painted ? '<br><button class="btn small pale" data-act="washall">Wash it all off</button>' : ''}</div>`; s += nameTags(r); s += `<div class="clock ${under(r, 1100, 1270, 100) ? 'left' : ''} ${ptr && nearClock(r) ? 'ghost' : ''}" id="clock"><b>${Math.ceil(r.left)}</b><small>${r.started ? `until ${r.owner.name.split(',')[0]}` : r.painted ? 'starts when you paint' : 'starts at the first dip'}</small></div>`; }
  if (r.phase === 'look' || r.phase === 'done') { const g = r.gaze; const text = r.phase === 'look' ? (g.kind === 'enter' ? r.owner.hello[r.seed3 % r.owner.hello.length] : g.tag || (g.kind === 'think' ? 'Hmm...' : '')) : ''; if (text) s += `<div class="bubble">${text}</div>`; if (r.phase === 'done' && !r.verdict.allSafe && !scene.view.lightsUp) s += `<div class="bubble cat">${r.owner.cat}</div>`; }
  if (r.phase === 'done' && scene.view.marks) s += whyLabels(r);
  if (r.phase === 'paint' && scene.view.peek) s += `<div class="hintbar">${ui.needText(r)}</div>`; else if (hint && r.phase !== 'done') s += `<div class="hintbar ${under(r, 330, 950, 1, 510) ? 'top' : ''}">${hint}</div>`;
  html(o, s);
}

/** Is there a cat in this part of the picture? */
const under = (r, x0, x1, y1, y0 = 0) => (y0 ? r.cats.some(({ job }) => job.y + job.h > y0 && job.x < x1 && job.x + job.w > x0) : r.cats.some(({ job }) => job.y < y1 && job.x < x1 && job.x + job.w > x0));
const nearClock = (r) => { const left = under(r, 1100, 1270, 100); return ptr[1] < 130 && (left ? ptr[0] < 400 : ptr[0] > 1080); };
// With more cats than one: who is who (a click chooses the cat for the bucket), and the match when the mirror is up.
function nameTags(r) {
  const peek = scene.view.peek; if (r.cats.length < 2 && !peek) return ''; if (peek && !peek.match) peek.match = r.cats.map((c) => r.matchOf(c));
  return r.cats.map(({ cat, job }, i) => { const low = job.y < 60; return `<button class="tag ${i === r.active ? 'on' : ''} ${peek ? 'big' : ''}" data-act="pickjob" data-i="${i}" style="left:${job.x + job.w / 2}px;top:${low ? job.y + job.h + 34 : job.y - 6}px">${peek ? `${peek.match[i]}%` : CAT[cat].name}</button>`; }).join('');
}
// What was wrong, beside each crayon ring: never on the ring, on the card or on another label.
function whyLabels(r) {
  const left = $('card').classList.contains('left'); const open = $('card').classList.contains('on') && !$('card').classList.contains('off'); const [x0, x1] = !open ? [330, 1090] : left ? [810, 1110] : [330, 690]; const put = [];
  return r.verdict.list.map((q, i) => { if (!ui.marked(q, r.verdict)) return ''; const cx = q.c.job.x + q.worst.x; const cy = q.c.job.y + q.worst.y; const R = q.worst.r + 26; const x = Math.max(x0, Math.min(x1, cx)); let y = cy + R + 48 > 584 ? cy - R - 46 : cy + R; for (let k = 0; k < 4; k++) for (const [u, v] of put) if (Math.abs(u - x) < 330 && Math.abs(v - y) < 48) y = v < y ? v + 50 : v - 50; put.push([x, y]); return `<div class="why" style="left:${x}px;top:${Math.max(6, Math.min(538, y))}px">${ui.whyText(q, r.seed3 + i)}</div>`; }).join('');
}

function beginPaint() { const r = state.round; if (!r.startPaint()) return; state.game.seen.place = 1; state.game.lastCats = r.cats.map((c) => c.cat); if (!r.daily) state.game.lastPose = r.cur.job.pose; scene.view.pointer = null; audio.play('ready'); audio.urgency(0); audio.music('paint'); drawPlay(); say(state.game.seen.paint ? null : 'A pot is open. <b>Click a colour in the room</b> to fill it.'); }
function peekNow() { const r = state.round; if (scene.view.peek || !r.peek()) return; audio.play('peek'); scene.view.peek = {}; scene.dirty = true; clearTimeout(peekNow.t); peekNow.t = setTimeout(() => { if (state.round !== r || r.phase !== 'paint') return; scene.view.peek = null; scene.dirty = true; drawOver(); }, 2800); drawPlay(); }
function pickPot(i) { const r = state.round; if (!r || i >= r.pots.length) return; const same = tools.pot === i; tools.pot = i; tools.tool = !r.pots[i] || (same && tools.tool !== 'dip') ? 'dip' : 'brush'; audio.play('click'); if (hint && hint.startsWith('Click')) hint = null; if (tools.tool === 'dip' && r.pots[i]) hint = `Click the room to give pot ${i + 1} another colour${r.potLocked(i) ? ', on the cat too' : ''}.`; drawPlay(); cursor(); }
function dunkNow() { const r = state.round; if (r.dunk(tools.pot)) { tools.tool = 'brush'; scene.touch(r.cur.job); scene.burst(r.cur.job.x + r.cur.job.w / 2, r.cur.job.y + r.cur.job.h / 2, [ui.css(r.pots[tools.pot].rgb)], 18); drawPlay(); } }
function undoNow() { const r = state.round; if (r.phase !== 'paint') return; stroke = null; const jobs = r.undo(); if (jobs.length) { audio.play('wash'); jobs.forEach((j) => scene.touch(j)); drawPlay(); } }
function readyNow() { const r = state.round; if (!r.started && !r.painted) return; stroke = null; audio.loop('brush', false); r.ready(); }

// What the rules report, turned into sound and pictures.
function handle(events) {
  const r = state.round; const g = state.game;
  for (const e of events) {
    if (e.t === 'dip') audio.play('dip', { i: e.i }); else if (e.t === 'dunk') audio.play('dunk'); else if (e.t === 'stamp') audio.play('stamp'); else if (e.t === 'cut') audio.play('pose'); else if (e.t === 'tick') audio.play('tick');
    else if (e.t === 'late') toast('Too late. The door!');
    else if (e.t === 'look') { stroke = null; audio.loop('brush', false); $('cur').style.display = 'none'; scene.view.peek = null; scene.view.rings = null; scene.view.hideCats = false; tools.behind = false; scene.g = { x: 300, y: 320, rx: 120, ry: 110 }; audio.play('door'); audio.music('look'); audio.play('mumble', { who: r.ownerId, mood: 'ask' }); drawPlay(); say(g.seen.look ? null : `When ${r.owner.name.split(',')[0]} looks at the cat, <b>hold your breath</b>. A cat that breathes shows almost twice as much.`); } else if (e.t === 'step') { if (e.s.tag && e.s.kind === 'away') audio.play('hmm', { who: r.ownerId }); if (e.s.kind === 'think') audio.play('mumble', { who: r.ownerId, mood: 'hmm' }); drawOver(); } else if (e.t === 'breathin') audio.play('breathin'); else if (e.t === 'breathout') audio.play('breathout'); else if (e.t === 'gasp') { audio.play('gasp'); toast('Out of breath!'); } else if (e.t === 'twitch') audio.play('twitch'); else if (e.t === 'done') finish();
  }
}
function finish() {
  const r = state.round; const g = state.game; const v = r.verdict; const news = r.daily ? { daily: g.finishDaily(r) } : g.finish(r); g.seen.look = 1; if (v.allSafe && !r.daily) g.lastCats = r.cats.map((c) => c.cat); keep(r); save(true);
  audio.loop('gaze', false); scene.doneAt = scene.t; scene.view.marks = true; hint = null; ptr = null; hold(false);
  if (v.allSafe) { audio.play('mumble', { who: r.ownerId, mood: 'nothing' }); setTimeout(() => { audio.play('safe'); audio.music('win'); }, 420); } else { audio.play('mumble', { who: r.ownerId, mood: 'cat' }); setTimeout(() => audio.play('caught'), 260); audio.music(null); }
  drawPlay(); const card = $('card'); const mid = r.cats.reduce((n, c) => n + c.job.x + c.job.w / 2, 0) / r.cats.length; card.className = `${v.allSafe ? '' : 'bad'} ${mid > 740 ? 'left' : ''}`;  card._h = null; html(card, ui.verdictCard(g, r, news));
  setTimeout(() => { if (state.round !== r) return; scene.view.lightsUp = true; card.classList.add('on'); $('toasts').textContent = ''; scene.dirty = true; drawOver(); (news.stars || []).forEach((k, i) => setTimeout(() => audio.play('star', { i: k }), 300 + i * 200)); if (!r.daily) countUp(v.pay); if (news.ending) setTimeout(() => ending(), 1600); }, v.allSafe ? 900 : 1300);
}
function countUp(to) { const el = $('payN'); if (!el) return; const t0 = performance.now(); let k = 0; const f = () => { const t = Math.min(1, (performance.now() - t0) / 700); if (!el.isConnected) return; el.textContent = fmt(to * t * (2 - t)); if (t * 7 > k) { audio.play('treat', { i: k }); k++; } if (t < 1) setTimeout(f, 33); }; f(); }
function ending() { audio.music('end'); modal(ui.endHtml(state.game), true); const c = $('endPic').getContext('2d'); const p = scene.cv; c.drawImage(p, 0, p.height * 0.1, p.width, p.width * (330 / 972), 0, 0, 972, 330); }

// ---------------------------------------------------------------- "find my cat"
async function dare() { const r = state.round; const code = await toCode(packText(r.cats, r.daily ? { day: r.daily } : { room: r.index })); const own = /itch\.zone|github\.io|localhost|127\.0\.0\.1/.test(location.host) ? location.href.split(/[?#]/)[0] : DARE_HOME; modal(ui.dareHtml(`${own}#cat=${code}`, code)); }
async function openFind(text) { const u = await fromCode(text); if (!u || (!u.where.day && !ROOMS[u.where.room])) { toast('That is not a cat I know. Copy the whole code.'); audio.play('deny'); return false; } const p = pixels(u.where); lookFor(u.where, makeJobs(u.cats, p.px), { say: 'Somebody says there is no cat in this picture.' }); return true; }
/** One of today's strays: a bot paints it on the spot, the same one all day. */
function openStray(i) { const day = today(); const { px } = pixels({ room: i }); lookFor({ room: i }, [strayIn(px, day * 31 + i, OWNERS[HOMES[ROOMS[i].home].owner].sight)], { say: `A stray has settled in ${ROOMS[i].name.replace(/^The /, 'the ')}.`, stray: i }); }
function lookFor(where, cats, o) { closeModal(); state.round = null; state.find = { room: roomOf(where), cats, phase: 'find', active: -1, left: 5, t: 0, found: [], marks: [], gaze: null, stray: o.stray }; go('find'); scene.view = {}; scene.enter = undefined; scene.setRoom(state.find.room, seedOf(where)); html($('tray'), `<div class="story">${o.say}<small>Click where you think ${cats.length > 1 ? `the ${cats.length} cats are` : 'the cat is'}.</small></div><button class="btn pale" data-act="leavefind">Leave</button>`); audio.play('open'); audio.music('place'); drawFindOver(); }
function drawFindOver() { const f = state.find; html($('over'), `<div class="clock"><b>${f.left}</b><small>${f.left === 1 ? 'guess' : 'guesses'} left</small></div>${f.over ? `<div class="bubble ${f.won ? '' : 'cat'}" style="left:480px;top:20px">${f.won ? `Found in ${f.t.toFixed(1)} seconds!` : 'There is a cat after all.'}</div>` : ''}`); }
function guess(x, y) {
  const f = state.find; if (!f || f.over) return; const k = f.cats.findIndex(({ job }, i) => !f.found.includes(i) && x >= job.x && y >= job.y && x < job.x + job.w && y < job.y + job.h && job.map[Math.floor((y - job.y) * 2) * job.base.w + Math.floor((x - job.x) * 2)]);
  if (k >= 0) { f.found.push(k); const { job } = f.cats[k]; f.marks.push({ ok: true, x: job.x + job.w / 2, y: job.y + job.h / 2, r: Math.max(job.w, job.h) * 0.5 }); audio.play('found'); } else { f.left--; f.marks.push({ x, y }); audio.play('wrong'); }
  if (f.found.length === f.cats.length) { f.over = true; f.won = true; audio.play('meow', { i: 1 }); if (f.stray !== undefined) { f.pay = state.game.foundStray(today(), f.stray); if (f.pay) audio.play('buy'); save(true); } } else if (f.left <= 0) { f.over = true; f.cats.forEach(({ job }, i) => { if (!f.found.includes(i)) f.marks.push({ ok: true, x: job.x + job.w / 2, y: job.y + job.h / 2, r: Math.max(job.w, job.h) * 0.5 }); }); audio.play('caught'); }
  if (f.over) html($('tray'), `<div class="story">${f.won ? (f.pay ? `You found it, and its <b>${fmt(f.pay)}</b> treats.` : 'You found it. The cat would like you to keep quiet.') : 'It was right there.'}<small>${f.stray === undefined ? 'Now hide one of your own.' : f.won ? 'It has moved on already.' : 'It has not moved. Look again whenever you like.'}</small></div><button class="btn red" data-act="leavefind">${f.stray === undefined ? 'Play There Is No Cat' : 'Go on'}</button>`);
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
  if (r.phase !== 'paint') return; $('scene').setPointerCapture(ev.pointerId); ptr = [x, y]; if (scene.view.peek) { scene.view.peek = null; scene.dirty = true; }
  if (ev.button === 2) { const free = r.pots.findIndex((p) => !p); if (r.pots[tools.pot] && r.potLocked(tools.pot) && free >= 0) tools.pot = free; doDip(x, y); return; }
  if (tools.tool === 'dip') { doDip(x, y); return; }
  if (tools.tool === 'potato') { if (!r.potato) { r.cut(x, y); cursor(); } else { const i = hitCat(r, x, y, STAMP_R); if (i >= 0) { r.select(i); r.stamp(half(x), half(y)); scene.touch(r.cur.job); if (r.prints <= 0) { tools.tool = 'brush'; r.potato = null; } drawPlay(); cursor(); } } return; }
  if (!r.pots[tools.pot]) { tools.tool = 'dip'; drawPlay(); return; }
  if (hitCat(r, x, y, BRUSH_REACH) < 0) { audio.play('deny'); hint = `That is not the cat. To change the colour in pot ${tools.pot + 1}, <b>click the pot again</b>, then the room.`; drawOver(); return; }
  if (r.brush(tools.pot, tools.size, half(x), half(y))) { stroke = { x, y }; r.cats.forEach((c) => scene.touch(c.job)); if (hint) say(null); audio.loop('brush', true, { speed: 0.2, size: BRUSHES[tools.size] / 24 }); if (!state.game.seen.ready) { state.game.seen.paint = 1; say('Cover the whole cat, then add what is behind it. <b>Hide!</b> when you are done.'); state.game.seen.ready = 1; } if (!r.painted || scene.view.rings) drawPlay(); scene.view.rings = null; }
});
function doDip(x, y) { const r = state.round; if (r.dip(tools.pot, x, y)) { tools.tool = 'brush'; scene.burst(x, y, [ui.css(r.pots[tools.pot].rgb)], 8); r.cats.forEach((c) => scene.touch(c.job)); scene.view.rings = null; hint = null; drawPlay(); cursor(); if (!state.game.seen.paint) say('Now <b>paint the cat</b>. The other pots hold other colours.'); } else audio.play('deny'); }

function movePtr(ev) {
  const [x, y] = pos(ev); ptr = [x, y]; const r = state.round; if (!r) return;
  if (r.phase === 'place') { if (dragging) { if (hint) hint = null; r.move(x - dragging[0], y - dragging[1]); r.atDoor = x - dragging[0] < r.cur.job.x - 30 ? r.active : -1; scene.view.pointer = null; scene.dirty = true; drawOver(); $('paintBtn').disabled = !r.allFit; } return; }
  if (r.phase !== 'paint') return; scene.view.pointer = [x, y]; $('clock')?.classList.toggle('ghost', nearClock(r));
  if (stroke) {
    const d = Math.hypot(x - stroke.x, y - stroke.y); if (tools.ruler || tools.shift) { const [fx, fy] = r.line ? r.line.from : [x, y]; let ex = x; let ey = y; const dx = x - fx; const dy = y - fy; const a = Math.atan2(dy, dx); const q = Math.round(a / (Math.PI / 4)) * (Math.PI / 4); if (Math.abs(a - q) < 0.12) { const L = Math.hypot(dx, dy); ex = fx + Math.cos(q) * L; ey = fy + Math.sin(q) * L; } r.straight(half(ex), half(ey)).forEach((j) => scene.touch(j)); } else if (d > 1.2) r.drag(half(x), half(y)).forEach((j) => scene.touch(j)); if (d > 1.2) { audio.loop('brush', true, { speed: Math.min(1, d / 30), size: BRUSHES[tools.size] / 24 }); stroke.x = x; stroke.y = y; }
  } else scene.dirty = true;
  cursor();
}
$('scene').addEventListener('pointermove', (ev) => { const list = stroke && !tools.ruler && !tools.shift && ev.getCoalescedEvents ? ev.getCoalescedEvents() : null; if (list && list.length > 1) list.forEach(movePtr); else movePtr(ev); });
function up() { if (dragging) { dragging = null; if (state.round) state.round.atDoor = -1; scene.view.lifted = false; audio.play('place'); scene.dirty = true; drawPlay(); } if (stroke) { stroke = null; audio.loop('brush', false); drawPlay(); } hold(false); if (tools.behind) setBehind(false); }
window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); window.addEventListener('blur', up);
$('scene').addEventListener('pointerleave', () => { $('cur').style.display = 'none'; if (scene.view.pointer) { scene.view.pointer = null; scene.dirty = true; } });
$('scene').addEventListener('contextmenu', (ev) => ev.preventDefault());
$('scene').addEventListener('wheel', (ev) => { const r = state.round; if (r?.phase !== 'paint') return; const b = r.kit.brushes; const i = b.indexOf(tools.size) + (ev.deltaY > 0 ? 1 : -1); if (b[i]) { tools.size = b[i]; if (tools.tool === 'potato') tools.tool = 'brush'; drawPlay(); cursor(); } }, { passive: true });

// The brush, the dropper or the potato under the pointer: a small element, so moving it does not redraw the room.
let curKey = '';
function cursor() {
  const el = $('cur'); const r = state.round; if (!ptr || r?.phase !== 'paint') { el.style.display = 'none'; $('scene').style.cursor = r?.phase === 'place' ? 'grab' : 'default'; return; } $('scene').style.cursor = 'none'; el.style.display = 'block'; el.style.transform = `translate(${ptr[0]}px, ${ptr[1]}px)`;
  if (tools.tool === 'dip') { const c = ui.css(pickColor(r.px, ptr[0], ptr[1])); if (curKey !== 'dip') { el.innerHTML = '<div class="dot"></div><div class="drop"></div>'; curKey = 'dip'; } el.lastElementChild.style.background = c; } else if (tools.tool === 'potato') { const k = r.potato ? `p${r.potato.sx},${r.potato.sy}` : 'cut'; if (curKey !== k) { curKey = k; el.innerHTML = r.potato ? '' : `<div class="ring" style="width:${STAMP_R * 2}px;height:${STAMP_R * 2}px"></div>`; if (r.potato) el.append(Scene.potatoCanvas(r.px, r.potato)); } } else { const d = Math.max(7, BRUSHES[tools.size] * 2); const p = r.pots[tools.pot]; const k = `b${d}${p ? p.rgb : ''}`; if (curKey !== k) { curKey = k; el.innerHTML = `<div class="ring" style="width:${d}px;height:${d}px"></div>${p ? `<div class="drop" style="background:${ui.css(p.rgb)};width:26px;height:26px;left:${d / 2 + 4}px;top:${-d / 2 - 26}px;border-width:3px"></div>` : ''}`; } }
}
function hold(on) { const r = state.round; if (r?.phase !== 'look') return; r.hold(on); $('hold')?.classList.toggle('on', r.held); scene.dirty = true; }
function setBehind(on) { tools.behind = on; scene.view.hideCats = on; scene.dirty = true; document.querySelector('#tray [data-act="behind"]')?.classList.toggle('on', on); }

// ---------------------------------------------------------------- buttons
const ACT = {
  begin() { audio.play('open'); if (!state.game.hidings && !state.game.roomsDone) startRound({ room: 0 }); else map(state.game.nextRoom >= 0 ? ROOMS[state.game.nextRoom].home : state.game.homes - 1); },
  title, map() { audio.play('close'); const n = state.game.nextRoom; map(state.round?.daily || !state.round ? state.home : state.round.verdict && n >= 0 ? ROOMS[n].home : state.round.room.home); },
  home(d) { audio.play('click'); state.home = Number(d.i); drawMap(); }, tab(d) { audio.play('click'); state.tab = d.id; $('list').scrollTop = 0; drawMap(); },
  move() { if (state.game.openHome()) { audio.play('unlock'); save(true); state.home = state.game.homes - 1; drawMap(); toast(`Welcome to ${HOMES[state.home].name}.`); } },
  up(d) { if (state.game.buy(d.id)) bought(); else broke(); }, cat(d) { if (state.game.buyCat(d.id)) { state.game.lastCats = [d.id]; bought(); audio.play('meow', { i: CATS.findIndex((c) => c.id === d.id) }); } else broke(); }, pose(d) { if (state.game.buyPose(d.id)) { state.game.lastPose = d.id; bought(); audio.play('pose'); } else broke(); },
  room(d) { startRound({ room: Number(d.i) }); }, next() { startRound({ room: state.game.nextRoom }); }, again() { startRound(state.where, !state.round.verdict.allSafe); }, newhome() { audio.play('open'); map(Math.min(HOMES.length - 1, state.game.homes)); }, movecat: moveCat, washall() { state.round.washAll(); state.round.cats.forEach((c) => scene.touch(c.job)); scene.view.rings = null; audio.play('wash'); drawPlay(); }, pickjob(d) { state.round.select(Number(d.i)); audio.play('click'); drawPlay(); }, note() { $('card').classList.toggle('off'); audio.play('click'); document.querySelector('[data-act="note"]').textContent = $('card').classList.contains('off') ? 'Show the note' : 'Hide the note'; drawOver(); }, daily() { startRound({ day: today() }); },
  pickcat(d) { const r = state.round; const k = r.cats.findIndex((c) => c.cat === d.id); if (k >= 0) { if (r.cats.length > 1 && k === r.active) r.removeCat(k); else r.select(k); } else if (r.cats.length < r.kit.maxCats) { r.addCat(d.id, 'loaf', 840, 250); r.makeRoom(); } else r.swapCat(d.id); audio.play('meow', { i: CATS.findIndex((c) => c.id === d.id) }); drawPlay(); },
  pickpose(d) { state.round.setPose(d.id); audio.play('pose'); drawPlay(); }, flip() { const r = state.round; r.setPose(r.cur.job.pose, !r.cur.job.flip); audio.play('pose'); drawPlay(); }, paint: beginPaint,
  pot(d) { pickPot(Number(d.i)); }, brush(d) { tools.size = d.id; tools.tool = state.round.pots[tools.pot] ? 'brush' : 'dip'; audio.play('click'); drawPlay(); }, dunk: dunkNow, ruler() { tools.ruler = !tools.ruler; audio.play('click'); drawPlay(); }, potato() { const r = state.round; tools.tool = 'potato'; r.potato = null; audio.play('click'); drawPlay(); say(state.game.seen.potato ? null : 'Click the room to <b>cut a print</b>, then stamp it on the cat.'); state.game.seen.potato = 1; }, mirror: peekNow, undo: undoNow, ready: readyNow, behind() {},
  owners() { scene.view.peek = !scene.view.peek; scene.view.marks = !scene.view.peek; scene.dirty = true; audio.play('peek'); drawOver(); }, bare() { scene.view.hideCats = !scene.view.hideCats; scene.dirty = true; audio.play('click'); },
  dare, copylink() { copy(`There is no cat in this picture. ${$('dareLink').value}`); }, copycode() { copy($('dareCode').value); }, find() { audio.play('open'); modal(ui.findHtml(state.game, state.game.straysOf(today()))); }, stray(d) { openStray(Number(d.i)); }, findgo() { openFind($('findCode').value); }, leavefind() { const again = state.find?.stray !== undefined; state.find = null; history.replaceState(null, '', location.pathname + location.search); if (state.game.hidings) map(); else title(); if (again && state.game.straysOf(today()).some((s) => !s.found)) ACT.find(); },
  close() { audio.play('close'); closeModal(); if (state.screen === 'map') drawMap(); }, async settings() { audio.play('open'); modal(ui.settingsHtml(state.game)); $('tech').textContent = techLine(); $('saveCode').value = await encodeSave(state.game.toJSON()); }, calm(d) { state.game.settings.calm = d.v === '1'; save(); ACT.settings(); }, fps(d) { state.game.settings.fps = Number(d.v); save(); ACT.settings(); },
  copysave() { copy($('saveCode').value); }, async loadsave() { const o = await decodeSave($('saveCode').value); if (!o) { toast('That is not a save code.'); return; } state.game = Game.fromJSON(o); thumbCache.clear(); save(true); closeModal(); map(0); toast('Loaded.'); }, reset() { modal('<h2>Start over?</h2><p>All treats, cats and pictures go. The cat will not remember a thing.</p><div class="row"><button class="btn red" data-act="reset2">Start over</button><button class="btn pale" data-act="close">Keep playing</button></div>'); }, async reset2() { await store.clear(); state.game = new Game(); thumbCache.clear(); save(true); closeModal(); title(); },
};
/** What this computer does with the picture: z can send this line when something stutters. */
function techLine() { let card = 'unknown graphics'; try { const gl = document.createElement('canvas').getContext('webgl'); const x = gl?.getExtension('WEBGL_debug_renderer_info'); card = gl?.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || card; } catch { /* no graphics card to ask */ } const hz = Math.round(1000 / gapAvg); return `Screen ${hz} Hz, drawn at most ${Math.round(hz / Math.max(1, Math.floor(hz / state.game.settings.fps + 0.1)))} times a second, picture ${scene.cv.width} x ${scene.cv.height}, ${card}.`; }
function bought() { audio.play('buy'); save(); drawMap(); } function broke() { audio.play('deny'); toast('Not enough treats yet.'); }
function copy(t) { const ok = () => { audio.play('buy'); toast('Copied.'); }; const old = () => { const a = document.createElement('textarea'); a.value = t; document.body.append(a); a.select(); document.execCommand('copy'); a.remove(); ok(); }; if (navigator.clipboard?.writeText) navigator.clipboard.writeText(t).then(ok, old); else old(); }

document.addEventListener('pointerdown', (ev) => { audio.unlock(); if (ev.target.closest('#hold')) { hold(true); ev.preventDefault(); } if (ev.target.closest('[data-act="behind"]')) setBehind(true); }, true);
document.addEventListener('click', (ev) => { const t = ev.target.closest('[data-act]'); if (!t || t.disabled) return; tip(null); ACT[t.dataset.act]?.(t.dataset); });
document.addEventListener('input', (ev) => { const k = ev.target.dataset?.set; if (!k) return; state.game.settings[k] = Number(ev.target.value); audio.setVolume({ sfx: state.game.settings.sfx, music: state.game.settings.music }); if (k === 'sfx') audio.play('dip', { i: 2 }); save(); });
document.addEventListener('keydown', (ev) => {
  audio.unlock(); if (ev.key === 'Escape' && $('modal').classList.contains('on')) { ACT.close(); return; } if (/^(INPUT|TEXTAREA)$/.test(ev.target.tagName)) return; const r = state.round; const k = ev.key.toLowerCase(); if (ev.key === 'Shift') tools.shift = true;
  if (state.screen !== 'play' || !r || $('modal').classList.contains('on')) return;
  if (ev.code === 'Space') { ev.preventDefault(); if (ev.repeat) return; if (r.phase === 'look') hold(true); return; } if (ev.repeat && k !== 'z') return;
  if (r.phase === 'place' && k === 'f') ACT.flip(); if (r.phase === 'place' && k === 'v') setBehind(true); if (k === 'escape') moveCat(); if (r.phase !== 'paint') return;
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
    if (r.phase === 'paint' && r.started) { const c = $('clock'); const n = String(Math.ceil(r.left)); const b = c?.firstElementChild; if (b && b.textContent !== n) { b.textContent = n; c.classList.toggle('late', r.left <= 10); const u = 1 - r.left / r.total; audio.urgency(u); if (c.lastElementChild.textContent.startsWith('starts')) drawPlay(); stepAt -= 1; if (stepAt <= 0) { stepAt = u > 0.75 ? 1 : 2; audio.play('step', { near: u }); } } }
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
document.addEventListener('visibilitychange', () => { if (document.hidden) { hiddenAt = Date.now(); up(); save(true); } else { last = performance.now(); idleAt = Date.now(); if (hiddenAt) { const s = (Date.now() - hiddenAt) / 1000; const a = state.game.away(s, 1); if (s > 60 && a.treats >= 1) toast(`Your hidden cats earned <b>${fmt(a.treats)}</b> treats while you looked elsewhere.`); } tickMap(); } });
window.addEventListener('pagehide', () => save(true));

// ---------------------------------------------------------------- start
async function boot() {
  await Promise.all([document.fonts.load("20px 'Londrina Solid'"), document.fonts.load("20px 'Besley'")]).catch(() => {});
  const old = await store.load(); if (old) { state.game = Game.fromJSON(old); const secs = (Date.now() - (old.savedAt || old.meta?.lastSeen || Date.now())) / 1000; const n = state.game.nextRoom; state.home = n >= 0 ? ROOMS[n].home : state.game.homes - 1; if (secs > 120 && state.game.perMinute > 0) { const a = state.game.away(secs); if (a.treats >= 1) setTimeout(() => modal(ui.awayHtml(a.treats, a.secs)), 50); } }
  audio.setVolume({ sfx: state.game.settings.sfx, music: state.game.settings.music }); if (!/#cat=/.test(location.hash) || !(await openFind(location.hash))) title();
  requestAnimationFrame(frame); document.body.dataset.ready = '1';
}
// Hooks for the browser smoke test and the cover.
window.__pw = { state, scene, tools, startRound, advance, drawPlay, drawOver, map, title, openFind, pixels, audio, Round, CAT, manual: false, draws: 0 };
boot();
