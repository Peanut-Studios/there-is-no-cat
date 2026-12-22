// The playtest: checks the rules, the owner's eye, saving and sharing in plain Node, on simple made-up rooms.
// The bots on the real rooms run in the browser (tests/rooms.mjs), because the rooms are painted there.
import { Game, Round, sizeMult } from '../game/js/logic.js';
import { ROOMS, W, H, DOOR, dailyRoom } from '../game/js/roomdata.js';
import { HOMES, OWNERS, UPGRADES, CATS, STAY, MERCY, fmt, roomPay, nerveMult } from '../game/js/data.js';
import { POSES, POSE_IDS, poseMap } from '../game/js/poses.js';
import { PaintJob } from '../game/js/paint.js';
import { judge, nerve } from '../game/js/judge.js';
import { paintLikeAPerson, paintFlat, paintRandom, playRound } from '../game/js/bot.js';
import { packText, unpackText, toCode, fromCode, makeJobs } from '../game/js/share.js';
import { encodeSave, decodeSave } from '../game/js/save.js';

let n = 0; let bad = 0;
const ok = (c, what) => { n++; if (!c) { bad++; console.log(`  FAIL ${what}`); } };
const group = (t) => console.log(`- ${t}`);

// ---- made-up rooms: f(x, y) gives a colour
const paintPx = (f) => { const d = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = f(x, y); d.set(c, (y * W + x) * 4); d[(y * W + x) * 4 + 3] = 255; } return { data: d, w: W, h: H }; };
const PLAIN = paintPx(() => [240, 200, 90]);
const STRIPES = paintPx((x) => (Math.floor(x / 34) % 2 ? [190, 60, 50] : [245, 235, 210]));
const ROOM = paintPx((x, y) => (y > 420 ? (Math.floor(x / 60) % 2 ? [200, 70, 50] : [240, 230, 205]) : x > 700 && x < 900 && y > 150 ? [30, 110, 110] : [240, 200, 90]));

group('room and home data');
ok(ROOMS.length === 30, '30 rooms'); ok(new Set(ROOMS.map((r) => r.id)).size === 30, 'room ids are unique');
HOMES.forEach((h, i) => { ok(ROOMS.filter((r) => r.home === i).length === 6, `${h.id} has 6 rooms`); ok(OWNERS[h.owner], `${h.id} has an owner`); if (i) ok(h.cost > HOMES[i - 1].cost, `${h.id} costs more than the home before`); });
ROOMS.forEach((r) => { ok(r.name && r.broke, `${r.id} has a name and a story`); ok(!/[\u2013\u2014]/.test(r.name + r.broke), `${r.id} text has no dashes`); });
{ const o = Object.values(OWNERS); for (let i = 1; i < o.length; i++) ok(o[i].need >= o[i - 1].need && o[i].sight <= o[i - 1].sight, `${o[i].name} is at least as strict as ${o[i - 1].name}`); }
{ const a = JSON.stringify(dailyRoom(20261222)); ok(a === JSON.stringify(dailyRoom(20261222)), 'the room of the day is the same for everyone'); ok(a !== JSON.stringify(dailyRoom(20261223)), 'and another one tomorrow'); }

group('poses');
POSE_IDS.forEach((p, i) => { const m = poseMap(p, 1); ok(m.area > 12000 && m.area < 60000, `${p} is a sensible size (${m.area})`); if (i) { ok(POSES[p].cost > POSES[POSE_IDS[i - 1]].cost, `${p} costs more than the pose before`); ok(sizeMult(p) > sizeMult(POSE_IDS[i - 1]), `${p} pays more than the pose before`); } const f = poseMap(p, 1, true); ok(Math.abs(f.area - m.area) < 60, `${p} is the same size turned round`); });

group("the owner's eye");
for (const [name, px] of [['plain', PLAIN], ['stripes', STRIPES], ['room', ROOM]]) for (const pose of ['loaf', 'sit', 'arch']) {
  const mk = () => { const j = new PaintJob({ pose, x: 640, y: 230, pots: 5 }); j.px = px; return j; }; const none = mk(); const flat = mk(); paintFlat(px, flat); const rnd = mk(); paintRandom(px, rnd, 4); const good = mk(); paintLikeAPerson(px, good, { brushes: ['fat', 'medium', 'fine'], dunk: true, seconds: 90, shake: 1.2 });
  const s = [none, rnd, flat, good].map((j) => judge(px, j, 9).match); ok(s[3] >= (name === 'plain' ? 95 : 60), `${name}, ${pose}: careful paint matches (${s[3]})`); ok(s[3] > s[1] + 20 || name === 'plain', `${name}, ${pose}: careful beats random (${s})`); ok(s[3] >= s[2], `${name}, ${pose}: careful is no worse than flat (${s})`); ok(s[0] < 45, `${name}, ${pose}: a bare cat is seen (${s[0]})`);
  const far = judge(px, good, 14).match; const near = judge(px, good, 4).match; ok(far >= near - 1, `${name}, ${pose}: sharper eyes are never kinder (${near} near, ${far} far)`);
}
{ const j = new PaintJob({ pose: 'loaf', x: 640, y: 200, pots: 3 }); paintFlat(PLAIN, j); ok(judge(PLAIN, j, 9).match === 100, 'the exact colour on a plain wall is a perfect match'); j.add({ t: 'brush', pot: 0, r: 24, pts: [[10, 10], [20, 20]] }); ok(judge(PLAIN, j, 9).match === 100, 'more of the same colour changes nothing');
  j.pots[1] = { rgb: [30, 60, 160], sx: 0, sy: 0 }; j.add({ t: 'brush', pot: 1, r: 24, pts: [[180, 110], [190, 112]] }); const v = judge(PLAIN, j, 9); ok(v.match < 80, `one blue blot shows (${v.match})`); ok(v.worst && Math.hypot(v.worst.x - 185, v.worst.y - 111) < 36, `and the red ring lands on it (${v.worst?.x}, ${v.worst?.y})`); j.undo(); ok(judge(PLAIN, j, 9).match === 100, 'undo takes it back'); }
ok(nerve(PLAIN, 'loaf', false, 640, 200, 9) < 0.02, 'a plain wall takes no nerve'); ok(nerve(STRIPES, 'loaf', false, 640, 200, 6) > nerve(PLAIN, 'loaf', false, 640, 200, 6) + 0.2, 'stripes take nerve'); ok(nerveMult(0) === 1 && nerveMult(0.8) > 3, 'nerve pays');

group('one hiding');
const hide = (g, px, paint, holdIt = true, i = 0) => { const r = g.round(i, px, 5); r.addCat('marmalade', 'loaf', 640, 200); r.startPaint(); paint(r); r.started = true; r.ready(); while (r.phase === 'look') { r.hold(holdIt && r.gaze.kind === 'cat' && r.stepT > 0.3); r.tick(0.05); } return r; };
const flatPaint = (r) => { r.dip(0, 700, 280); r.dunk(0); if (!r.kit.dunk) for (let y = 0; y < 180; y += 30) { r.brush(0, 'fat', 630, 200 + y); r.drag(900, 200 + y); } };
{ const g = new Game(); const r = hide(g, PLAIN, flatPaint); ok(r.verdict.allSafe, 'a well painted cat is not seen'); const f = g.finish(r); ok(f.firstTime && g.rooms.kitchen.hid && g.treats > 0, 'the room is done and pays'); ok(g.perMinute > 0, 'the cat stays and earns'); ok(g.roomOpen(1) && !g.roomOpen(2), 'the next room opens, not the one after');
  const t = g.treats; g.idle(60); ok(Math.abs(g.treats - t - g.rooms.kitchen.best.pay * STAY) < 1e-6, 'a minute in hiding pays its share'); }
{ const g = new Game(); const r = hide(g, PLAIN, () => {}); ok(!r.verdict.allSafe, 'an unpainted cat is seen'); g.finish(r); ok(!g.rooms.kitchen.hid && !g.roomOpen(1), 'and the room is not done'); }
{ const g = new Game(); const j = (r) => { flatPaint(r); r.dip(1, 700, 280); r.pots[1] = { rgb: [225, 170, 80], sx: 1, sy: 1 }; for (let y = 0; y < 180; y += 14) { r.brush(1, 'fat', 630, 200 + y); r.drag(780, 200 + y); } }; const a = hide(g, PLAIN, j, true); const b = hide(g, PLAIN, j, false); ok(b.verdict.list[0].sus > a.verdict.list[0].sus * 1.3, `holding your breath matters (${a.verdict.list[0].sus.toFixed(2)} held, ${b.verdict.list[0].sus.toFixed(2)} not)`); }
{ const g = new Game(); const r = g.round(0, PLAIN, 1); r.addCat('marmalade'); ok(!r.addCat('soot'), 'one cat at first'); r.move(-500, 9000); ok(r.cur.job.x > DOOR.x + DOOR.w && r.cur.job.y + r.cur.job.h <= H, 'a cat stays in the room and out of the doorway'); r.startPaint(); r.tick(100); ok(r.phase === 'paint', 'the clock waits for the first dip'); r.dip(0, 600, 300); r.brush(0, 'fat', r.cur.job.x + 100, r.cur.job.y + 100); ok(!r.dip(0, 700, 300), 'a pot in use cannot be dipped again'); ok(!r.brush(0, 'hair', 600, 300), 'a brush you do not own does nothing'); r.undo(); ok(r.dip(0, 700, 300), 'undo frees the pot'); r.tick(100); ok(r.phase === 'look', 'when the time is up the owner comes in'); }
{ const g = new Game(); g.up.friend = 2; g.cats.push('soot', 'biscuit'); const r = g.round(0, PLAIN, 1); r.addCat('marmalade', 'loaf', 500, 200); r.addCat('soot', 'loaf', 520, 210); ok(!r.allClear && !r.startPaint(), 'cats may not overlap'); ok(r.makeRoom() && r.allClear, 'and the game finds room for the second'); r.addCat('biscuit', 'arch', 520, 210); ok(r.makeRoom() && r.startPaint(), 'and the third'); }
{ const g = new Game(); g.rooms.kitchen = { hid: false, stars: [false, false, false], best: null, tries: 3 }; ok(g.round(0, PLAIN, 1).need < OWNERS.granny.need, 'caught again and again: the owner tires'); g.rooms.kitchen.tries = 99; ok(g.mercy(0) === MERCY.max, 'but only so far'); g.rooms.kitchen.hid = true; ok(g.mercy(0) === 0, 'and not once the room is done'); }

group('shop');
for (const u of UPGRADES) { let last = 0; for (let l = 0; l < u.max; l++) { const c = u.cost(l); ok(Number.isFinite(c) && c > last, `${u.id} ${l + 1} costs more than the one before (${c})`); last = c; } if (u.stat) for (let l = 0; l <= u.max; l++) ok(!/undefined|NaN/.test(u.stat(l)), `${u.id} ${l} has a label`); }
{ const g = new Game(); ok(!g.buy('jar') && !g.buyCat('soot') && !g.buyPose('sit') && !g.buyCat('nobody'), 'nothing is free'); g.treats = 1e12; ok(g.buy('jar') && g.buyCat('soot') && g.buyPose('sit') && !g.buyCat('nobody'), 'money buys everything but Nobody'); ok(!g.openHome(), 'a home opens only when the one before is done'); ROOMS.slice(0, 6).forEach((r) => { g.rooms[r.id] = { hid: true, stars: [true, false, false], best: null, tries: 1 }; }); ok(g.openHome() && g.homes === 2, 'then it does'); }
ok(fmt(9999) === '9,999' && fmt(12345) === '12.3K' && fmt(4.5e9) === '4.50B', 'numbers read well'); ok(roomPay(29) > roomPay(0) * 1000, 'later rooms pay far more'); ok(CATS.filter((c) => c.end).length === 1, 'one cat waits for the ending');

group('saving and sharing');
{ const g = new Game(); g.treats = 5; const r = hide(g, STRIPES, (q) => { q.dip(0, 640, 100); for (let y = 0; y < 180; y += 30) { q.brush(0, 'fat', 630, 200 + y); q.drag(700, 205 + y); q.drag(900, 200 + y); } }); r.verdict.allSafe = true; g.finish(r); const o = JSON.parse(JSON.stringify(g.toJSON())); const h = Game.fromJSON(o); ok(h.treats === g.treats && h.rooms.kitchen.best.code === g.rooms.kitchen.best.code, 'a save comes back the same');
  const code = await encodeSave(g.toJSON()); const back = await decodeSave(code); ok(back && Game.fromJSON(back).treats === g.treats, 'so does a save code'); ok((await decodeSave('nonsense')) === null, 'nonsense is refused');
  const u = unpackText(g.rooms.kitchen.best.code); const [m] = makeJobs(u.cats, STRIPES); ok(judge(STRIPES, m.job, 9).match === judge(STRIPES, r.cats[0].job, 9).match, 'a kept picture matches exactly as well as the original'); const c = await toCode(packText(r.cats, { day: 20261222 })); const f = await fromCode(`https://example.com/#cat=${c}`); ok(f && f.where.day === 20261222 && f.cats[0].cat === 'marmalade', 'a dare link opens again'); ok(!(await fromCode('hello there')), 'a wrong link is refused'); }
for (const junk of [{}, null, { treats: 'x', up: { jar: 999, pots: -3 }, cats: ['dog'], poses: [], rooms: {}, homes: 77 }, { treats: NaN, lastCats: ['tiger'] }]) { const g = Game.fromJSON(junk); ok(Number.isFinite(g.treats) && g.cats[0] === 'marmalade' && g.up.jar <= 20 && g.up.pots >= 0 && g.homes <= 5 && g.lastCats.every((c) => g.cats.includes(c)), 'a damaged save is repaired'); }
{ const g = new Game(); g.rooms.kitchen = { hid: true, stars: [true, false, false], best: { pay: 1000, cats: [] }, tries: 1 }; const a = g.away(3600 * 50); ok(a.secs === 3600, 'the cats earn for an hour at most without a nap'); g.up.nap = 4; ok(g.away(3600 * 50).secs === 8 * 3600, 'and for eight with every nap'); ok(g.away(-5).treats === 0, 'a clock set back costs nothing'); }

group('room of the day');
{ const g = new Game(); const r = g.dailyRound(dailyRoom(20261222), 20261222, PLAIN); r.addCat('marmalade', 'loaf', 640, 200); r.startPaint(); flatPaint(r); r.ready(); while (r.phase === 'look') { r.hold(r.gaze.kind === 'cat' && r.stepT > 0.3); r.tick(0.05); } const a = g.finishDaily(r); ok(r.verdict.allSafe && a.pay > 0 && a.d.best === r.verdict.score, 'the first safe hiding of the day pays'); ok(g.finishDaily(r).pay === 0, 'and only the first'); ok(!Object.keys(g.rooms).length, 'it does not count as a room'); }

group('bots on the made-up room');
{ const run = (skill) => { let safe = 0; for (let s = 1; s <= 6; s++) { const g = new Game(); g.up.medium = 1; const r = g.round(0, ROOM, s); playRound(r, ['marmalade'], ['loaf', 'sit'], skill, s); safe += r.verdict.allSafe; } return safe; }; const a = run({ shake: 1.4, speed: 480, tries: 4 }); const b = run({ sloppy: 0.8, tries: 1 }); console.log(`  careful bot safe ${a} of 6, scribbling bot ${b} of 6`); ok(a >= 5, 'a careful bot gets away with it'); ok(b === 0, 'a scribbling bot never does'); }

void Round; console.log(bad ? `PLAYTEST FAIL: ${bad} of ${n} checks` : `PLAYTEST PASS: ${n} checks`); process.exit(bad ? 1 : 0);
