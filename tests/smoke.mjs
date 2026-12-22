// The browser smoke test: the bot plays the real page with the mouse. It opens the game, hides in the first room by dipping and
// painting with real clicks and drags, gets caught on purpose, shops, clears the first home, does the room of the day, dares a
// friend, finds that cat again, plays the ending, reloads, and checks the page stands still when nothing moves.
// Any script error fails it. Pictures go to build/screens. Usage: node tests/smoke.mjs [folder=game]
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { serve } from '../tools/serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const server = await serve(process.argv[2] || 'game'); const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }); const page = await ctx.newPage();
const errors = []; let n = 0; const watch = (p) => { p.on('pageerror', (e) => errors.push(e.stack || String(e))); p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); }; watch(page);
const ok = (c, what) => { n++; if (!c) { errors.push(what); console.log(`  FAIL ${what}`); } };
fs.mkdirSync('build/screens', { recursive: true }); const shot = (name) => page.screenshot({ path: `build/screens/${name}.png` });
const base = `http://127.0.0.1:${server.address().port}/`; const wait = (ms) => page.waitForTimeout(ms);
const click = (sel) => page.click(sel, { timeout: 5000 }); const S = (f, a) => page.evaluate(f, a); const step = (t) => console.log(`- ${t}`);
const advance = (secs) => S((s) => { for (let i = 0; i < s * 20; i++) __pw.advance(0.05); }, secs);

// Plans a paint job with the bot on a copy of the cat, then carries it out with the mouse.
async function paintByHand() {
  const plan = await S(async () => { const { paintLikeAPerson } = await import('./js/bot.js'); const { PaintJob, BRUSHES } = await import('./js/paint.js'); const r = __pw.state.round; const j = r.cur.job; const c = new PaintJob({ pose: j.pose, flip: j.flip, x: j.x, y: j.y, coat: j.coat, pots: r.kit.pots }); c.px = r.px; paintLikeAPerson(r.px, c, { brushes: r.kit.brushes, dunk: r.kit.dunk, seconds: r.seconds - 4, shake: 1.2 }); const size = Object.fromEntries(Object.entries(BRUSHES).map(([k, v]) => [v, k])); const pot = (rgb) => c.pots.findIndex((p) => p && p.rgb.join() === rgb.join()); return { pots: c.pots.map((p) => p && [p.sx, p.sy]), strokes: c.strokes.map((s) => ({ t: s.t, pot: pot(s.rgb), size: size[s.r], pts: s.pts?.map(([x, y]) => [x + j.x, y + j.y]) })) }; });
  let pot = -1; let size = 'fat';
  for (let i = 0; i < plan.pots.length; i++) if (plan.pots[i]) { await click(`[data-act=pot][data-i="${i}"]`); await page.mouse.click(...plan.pots[i]); pot = i; }
  for (const s of plan.strokes) {
    if (s.pot !== pot) { await click(`[data-act=pot][data-i="${s.pot}"]`); pot = s.pot; }
    if (s.t === 'dunk') { await click('[data-act=dunk]'); continue; }
    if (s.size !== size) { await click(`[data-act=brush][data-id=${s.size}]`); size = s.size; }
    const p = s.pts.map(([x, y]) => [Math.max(1, Math.min(1279, x)), Math.max(1, Math.min(588, y))]); await page.mouse.move(...p[0]); await page.mouse.down(); for (const q of p.slice(1)) await page.mouse.move(...q); await page.mouse.up();
  }
  return plan.strokes.length;
}
/** Hides and holds the breath with Space whenever the owner looks at the cat. */
async function hideNow() { await click('[data-act=ready]'); for (let i = 0; i < 60; i++) { const g = await S(() => { const r = __pw.state.round; return r.phase !== 'look' ? null : [r.gaze.kind, r.stepT]; }); if (!g) break; if (g[0] === 'cat') { await page.keyboard.down('Space'); await S(() => { const r = __pw.state.round; const k = r.step; for (let j = 0; j < 200 && r.phase === 'look' && r.step === k; j++) __pw.advance(0.05); }); await page.keyboard.up('Space'); } else await S(() => { const r = __pw.state.round; const k = r.step; for (let j = 0; j < 200 && r.phase === 'look' && r.step === k; j++) __pw.advance(0.05); }); } await page.waitForSelector('#card.on', { timeout: 5000 }); return S(() => { const v = __pw.state.round.verdict; return { safe: v.allSafe, match: v.match, pay: v.pay }; }); }

step('title and first hiding, by hand');
await page.goto(`${base}?seed=5`); await page.waitForSelector('body[data-ready]', { timeout: 20000 }); await S(() => { __pw.manual = true; }); await wait(250); await shot('1-title');
await click('[data-act=begin]'); const box = await S(() => { const j = __pw.state.round.cur.job; return [j.x + j.w / 2, j.y + j.h / 2]; }); await page.mouse.move(...box); await page.mouse.down(); await page.mouse.move(790, 130, { steps: 5 }); await page.mouse.up(); ok(await S(() => __pw.state.round.cur.job.x > 600), 'the cat can be dragged'); await wait(80); await shot('2-place');
await click('[data-act=paint]'); const strokes = await paintByHand(); ok(await S(() => __pw.state.round.cur.job.strokes.length) >= strokes * 0.8, 'the mouse strokes land on the cat'); await wait(80); await shot('3-paint');
await click('[data-act=ready]'); await advance(3.4); await wait(80); await shot('4-look'); await S(() => { __pw.state.round.phase = 'paint'; __pw.state.round.started = true; __pw.drawPlay(); });
const first = await hideNow(); ok(first.safe && first.pay > 0, `the first hiding works (${first.match}%)`); await wait(900); await shot('5-safe'); console.log(`  ${strokes} strokes by mouse, match ${first.match}%, ${first.pay} treats`);

step('getting caught');
await click('#card [data-act=next]'); await click('[data-act=paint]'); await page.mouse.click(700, 500); const caught = await hideNow(); ok(!caught.safe, 'a bare cat is caught'); await advance(1); await wait(500); await shot('6-caught'); await click('[data-act=owners]'); await wait(60); await shot('7-owner-eyes');

step('shop, then the rest of the first home');
await click('#card [data-act=map]'); await S(() => { __pw.state.game.treats += 700; }); await wait(1100); await click('[data-act=up][data-id=medium]'); await click('[data-act=up][data-id=dunk]'); await click('[data-act=tab][data-id=house]'); await click('[data-act=up][data-id=stairs]'); await click('[data-act=tab][data-id=poses]'); await click('[data-act=pose][data-id=sit]'); ok(await S(() => { const g = __pw.state.game; return g.up.medium && g.up.dunk && g.up.stairs && g.poses.includes('sit') && g.treats < 700; }), 'buying works'); await wait(400); await shot('8-map');
let tries = 0; while (await S(() => !__pw.state.game.homeDone(0)) && tries++ < 12) { await S(() => { const g = __pw.state.game; g.lastPose = 'loaf'; }); const i = await S(() => __pw.state.game.nextRoom); if (await page.locator('#map.on').count()) await click(`[data-act=room][data-i="${i}"]`); else await click(`#card [data-act=${(await page.locator('#card [data-act=next]').count()) ? 'next' : 'again'}]`); await click('[data-act=paint]'); await paintByHand(); const v = await hideNow(); console.log(`  room ${i + 1}: ${v.match}%${v.safe ? '' : ', caught'}`); }
ok(await S(() => __pw.state.game.homeDone(0)), 'the first home is done'); await click('#card [data-act=map]'); await S(() => { __pw.state.game.treats += 1500; }); await click('[data-act=home][data-i="1"]'); await click('[data-act=move]'); ok(await S(() => __pw.state.game.homes === 2), 'the cat moves house'); await wait(900); await shot('9-second-home');

step('room of the day, dare, find');
await click('#top [data-act=daily]'); await click('[data-act=paint]'); await paintByHand(); const day = await hideNow(); await shot('10-daily'); console.log(`  match ${day.match}%`); await click('#card [data-act=dare]'); await page.waitForSelector('#dareLink'); const link = await page.inputValue('#dareLink'); ok(link.includes('#cat=') && link.length < 6000, `the dare link is short enough (${link.length} characters)`); const code = await page.inputValue('#dareCode'); await click('#modal [data-act=close]');
const friend = await ctx.newPage(); watch(friend); await friend.goto(link.replace(/^[^#]*/, base)); await friend.waitForSelector('body[data-ready]', { timeout: 20000 }); await friend.waitForTimeout(200); await friend.screenshot({ path: 'build/screens/11-find.png' }); ok(await friend.evaluate(() => __pw.state.screen === 'find'), 'the link opens the picture'); await friend.mouse.click(1255, 575); const at = await friend.evaluate(() => { const { job } = __pw.state.find.cats[0]; for (let y = 0; y < job.h; y += 4) for (let x = job.w >> 1; x < job.w; x += 4) if (job.map[y * 2 * job.base.w + x * 2]) return [job.x + x, job.y + y + 3]; return null; }); await friend.mouse.click(...at); ok(await friend.evaluate(() => __pw.state.find.won), 'the cat can be found'); await friend.close();
await click('#card [data-act=map]'); await click('[data-act=find]'); await page.fill('#findCode', code); await click('[data-act=findgo]'); await wait(200); ok(await S(() => __pw.state.screen === 'find'), 'so does the pasted code'); await click('[data-act=leavefind]');

step('the last room and the ending');
await S(async () => { const { ROOMS } = await import('./js/roomdata.js'); const g = __pw.state.game; ROOMS.slice(0, 29).forEach((r) => { g.rooms[r.id] = g.rooms[r.id] || { hid: true, stars: [true, false, false], best: null, tries: 1 }; g.rooms[r.id].hid = true; }); g.homes = 5; Object.assign(g.up, { pots: 5, fine: 1, stairs: 8, lungs: 5, bulb: 5, friend: 2, trace: 2, mirror: 2, potato: 2, ruler: 1, hair: 1 }); g.cats.push('soot', 'biscuit'); g.lastCats = ['marmalade', 'soot', 'biscuit']; __pw.startRound({ room: 29 }); __pw.state.round.kit.mercy = 24; });
ok(await S(() => __pw.state.round.cats.length === 3 && __pw.state.round.allClear), 'three cats start clear of each other'); const visible = async (sel) => { const b = await page.locator(sel).boundingBox(); return b && b.x >= 0 && b.x + b.width <= 1280 && b.y + b.height <= 720; }; ok(await visible('[data-act=paint]'), 'the Paint button is on the page with every cat'); await click('[data-act=paint]'); ok(await visible('[data-act=ready]') && await visible('[data-act=undo]'), 'Hide and Undo are on the page with every tool');
await S(async () => { const { paintLikeAPerson } = await import('./js/bot.js'); const r = __pw.state.round; r.started = true; r.cats.forEach((c, i) => { paintLikeAPerson(r.px, c.job, { brushes: r.kit.brushes, dunk: true, seconds: 80, shake: 1, keepPots: i > 0 }); __pw.scene.touch(c.job); }); __pw.drawPlay(); }); await page.keyboard.press('m'); await wait(60); await shot('12-mirror'); const last = await hideNow(); console.log(`  weakest cat ${last.match}%`); ok(last.safe, 'the last room can be done'); await page.waitForSelector('#endPic', { timeout: 6000 }); await wait(200); await shot('13-end'); await click('#modal [data-act=close]'); await click('#card [data-act=map]'); ok(await S(() => __pw.state.game.ended && __pw.state.game.cats.includes('nobody')), 'the ending brings Nobody'); await wait(1500); await shot('14-museum');

step('runs light');
await S(() => { __pw.manual = false; __pw.draws = 0; }); await wait(1500); const mapDraws = await S(() => __pw.draws); ok(mapDraws === 0, `the contents page draws nothing (${mapDraws})`); await S(() => { __pw.startRound({ room: 0 }); }); await wait(300); await S(() => { __pw.draws = 0; }); await wait(2000); const still = await S(() => __pw.draws); ok(still <= 6, `a room where nothing moves is hardly drawn (${still} times in 2 s)`);
await S(() => { const r = __pw.state.round; r.startPaint(); r.dip(0, 700, 300); __pw.draws = 0; }); await wait(2000); const paintDraws = await S(() => __pw.draws); ok(paintDraws <= 24, `painting with the brush at rest draws rarely (${paintDraws} times in 2 s)`);
const cost = await S(() => { const r = __pw.state.round; r.ready(); for (let i = 0; i < 70; i++) __pw.advance(0.05); const c = __pw.scene.c; const t = performance.now(); for (let i = 0; i < 40; i++) { __pw.advance(0.001); __pw.scene.dirty = true; __pw.scene.draw(r); } c.getImageData(0, 0, 1, 1); return (performance.now() - t) / 40; }); console.log(`  contents page ${mapDraws} draws, resting room ${still / 2} a second, painting ${paintDraws / 2} a second; the owner's look takes ${cost.toFixed(1)} ms a frame without a graphics card`); ok(cost < 25, `a frame is cheap (${cost.toFixed(1)} ms)`);

step('reload');
await S(() => __pw.map()); await S(() => { __pw.manual = true; window.dispatchEvent(new Event('pagehide')); }); const before = await S(() => [__pw.state.game.hidings, __pw.state.game.roomsDone]); await wait(500); await page.reload(); await page.waitForSelector('body[data-ready]', { timeout: 20000 }); ok(JSON.stringify(await S(() => [__pw.state.game.hidings, __pw.state.game.roomsDone])) === JSON.stringify(before), 'the game is still there after a reload');
await page.setViewportSize({ width: 844, height: 390 }); await wait(400); await shot('15-phone');
await browser.close(); server.close();
if (errors.length) { console.log(`SMOKE FAIL (${errors.length})`); for (const e of errors) console.log(`  ${e}`); process.exit(1); } console.log(`SMOKE PASS: ${n} checks, no script errors`);
