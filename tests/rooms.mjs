// Bots on the real rooms, in the browser that paints them.
// 1. In every room, each owner must tell a careful painter from one flat colour, scribbles and no paint at all.
// 2. Careful, normal and lazy bots play the start of a game; it must neither stall nor race. A scribbling bot must get nowhere.
// The full careers (to the ending) are printed by tools/balance.mjs.
import { createRequire } from 'node:module';
import { serve } from '../tools/serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const server = await serve('.'); const browser = await chromium.launch(); let bad = 0; let n = 0;
const ok = (c, what) => { n++; if (!c) { bad++; console.log(`  FAIL ${what}`); } };
const lab = async () => { const page = await browser.newPage(); page.on('pageerror', (e) => { bad++; console.log(`  ERR ${e.stack || e}`); }); await page.goto(`http://127.0.0.1:${server.address().port}/tools/lab.html`); await page.waitForSelector('body[data-ready]', { state: 'attached', timeout: 15000 }); return page; };

const eyes = async (from, to) => { const page = await lab(); const r = await page.evaluate(([a, b]) => window.eyes(a, b), [from, to]); await page.close(); return r; };
const career = async (skill, min) => { const page = await lab(); const r = await page.evaluate(([s, m]) => window.career(s, 1, m), [skill, min]); await page.close(); return r; };
const [e1, e2, good, normal, lazy, flat, sloppy] = await Promise.all([eyes(0, 15), eyes(15, 30), career('good', 16), career('normal', 20), career('lazy', 16), career('flat', 14), career('sloppy', 12)]);

const all = [...e1, ...e2]; const mean = (k) => all.reduce((s, r) => s + r[k], 0) / all.length;
for (const r of all) { ok(r.none < r.need, `${r.id}: a bare cat gets past the owner (${r.none}%)`); ok(r.random < r.need, `${r.id}: scribbles get past the owner (${r.random}%)`); ok(r.careful >= r.flat - 3, `${r.id}: flat colour (${r.flat}%) beats careful paint (${r.careful}%)`); ok(r.careful > r.random + 15, `${r.id}: careful paint (${r.careful}%) is hardly better than scribbles (${r.random}%)`); }
console.log(`  30 rooms, mean match: no paint ${mean('none').toFixed(0)}%, scribbles ${mean('random').toFixed(0)}%, one flat colour ${mean('flat').toFixed(0)}%, careful ${mean('careful').toFixed(0)}%`);
ok(mean('careful') > mean('flat') + 15, 'careful paint is clearly better than one flat colour'); ok(mean('flat') < 50, 'one flat colour gets past nobody on average');

for (const c of [good, normal, lazy, flat, sloppy]) console.log(`  ${c.skill} bot after ${c.min} min: ${c.done} rooms in ${c.rounds} hidings, caught ${c.caught} times; ${c.log.join(', ') || 'still in the first home'}`);
const firstMove = (c) => Number(/home 2 at (\d+)m/.exec(c.log.join())?.[1] ?? 99);
ok(firstMove(good) >= 4 && firstMove(good) <= 12, `the careful bot moves out of the cottage in 4 to 12 minutes (${firstMove(good)})`); ok(firstMove(normal) <= 14, `the normal bot in under 14 (${firstMove(normal)})`); ok(lazy.done >= 5, `the lazy bot still gets on (${lazy.done} rooms)`); ok(flat.done <= 1, `one flat colour gets no further than the first room, however plain the wall (${flat.done} rooms)`); ok(sloppy.done === 0, `the scribbling bot gets nowhere (${sloppy.done} rooms)`);
await browser.close(); server.close(); console.log(bad ? `ROOMS FAIL: ${bad} of ${n} checks` : `ROOMS PASS: ${n} checks`); process.exit(bad ? 1 : 0);
