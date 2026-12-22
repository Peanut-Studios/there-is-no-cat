// Bots play whole careers on the real rooms and print how long everything takes.
// Usage: node tools/balance.mjs [skills=good,normal,lazy] [seeds=1] [maxMinutes=240]
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const [skills = 'good,normal,lazy', seeds = '1', max = '240'] = process.argv.slice(2);
const server = await serve('.'); const browser = await chromium.launch();
const jobs = skills.split(',').flatMap((s) => Array.from({ length: Number(seeds) }, (_, i) => [s, i + 1]));
const run = async () => { for (;;) { const j = jobs.shift(); if (!j) return; const page = await browser.newPage(); page.on('pageerror', (e) => { console.log(`ERR ${e.stack}`); process.exitCode = 1; }); await page.goto(`http://127.0.0.1:${server.address().port}/tools/lab.html`); await page.waitForSelector('body[data-ready]', { state: 'attached', timeout: 10000 }); const r = await page.evaluate(([s, i, m]) => window.career(s, i, m), [...j, Number(max)]); await page.close(); console.log(`${r.skill} #${r.seed}: ${r.ended ? 'ended' : 'NOT ended'} at ${r.min} min, ${r.rounds} hidings (${r.caught} caught), ${r.done}/30 rooms, ${r.stars} stars, ${r.poses} poses, ${r.cats} cats, treats ${r.treats}, idle ${r.idleShare}/min\n   ${r.log.join(', ')}\n   up ${JSON.stringify(r.up)}\n   ${Object.entries(r.per).map(([k, v]) => `${k} ${v.join(' ')}`).join(' | ')}`); } };
await Promise.all([run(), run(), run(), run()]);
await browser.close(); server.close();
