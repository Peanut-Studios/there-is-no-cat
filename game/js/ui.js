// The page around the picture: title, contents, shop, tray, verdict card, dialogs. Only builds HTML and small canvases;
// what a click does lives in main.js (data-act).
import { HOMES, OWNERS, UPGRADES, CATS, CAT, WHY, fmt, fmtRate, STAR_MATCH, STAR_NERVE, STAY_OFFLINE, WELL, BUSTED, CAUGHT_SHARE, matchMult } from './data.js';
import { ROOMS } from './roomdata.js';
import { POSES, POSE_IDS } from './poses.js';
import { PaintJob } from './paint.js';
import { sizeMult } from './logic.js';
import { catCanvas, catFace } from './catart.js';
import { ownerSprite, ownerFace } from './owners.js';
import { ICON, STAR, stars, potSvg } from './icons.js';

export const $ = (id) => document.getElementById(id);
export const css = (c) => `rgb(${c.join(',')})`;
const T = '<i class="treat"></i>';
const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
/** Sets innerHTML only when it changed, so a button is never swapped between press and release. */
export function html(el, s) { if (el._h !== s) { el._h = s; el.innerHTML = s; return true; } return false; }
export function show(id) { for (const s of document.querySelectorAll('.screen')) s.classList.toggle('on', s.id === id); }

export function toast(text) { const d = document.createElement('div'); d.className = 'toast'; d.innerHTML = text; const box = $('toasts'); while (box.children.length > 1) box.firstChild.remove(); box.append(d); setTimeout(() => d.remove(), 3100); }
export function modal(content, wide = false) { const c = $('modalCard'); c.className = `modal-card${wide ? ' wide' : ''}`; c._h = null; c.innerHTML = content; $('modal').classList.add('on'); }
export function closeModal() { $('modal').classList.remove('on'); $('modalCard').innerHTML = ''; }

// ---------------------------------------------------------------- little portraits
/** A cat in a pose on a small canvas. */
export function drawCatIcon(cv, cat, pose = 'loaf', eyes = 'open') {
  const s = 2; const w = cv.clientWidth || cv.width; const h = cv.clientHeight || cv.height; cv.width = w * s; cv.height = h * s; const c = cv.getContext('2d'); const p = POSES[pose]; const k = Math.min((w * s) / p.w, (h * s) / p.h) * 0.96;
  const coat = CAT[cat].coat ? CAT[cat].coat.map(rgb) : [[236, 224, 196], [236, 224, 196]]; const job = new PaintJob({ pose, coat, pots: 1 }); c.translate((w * s - p.w * k) / 2, (h * s - p.h * k) / 2); c.scale(k, k); c.imageSmoothingQuality = 'high'; if (!CAT[cat].coat) c.globalAlpha = 0.5; c.drawImage(catCanvas(job), 0, 0, p.w, p.h); c.globalAlpha = 1; catFace(c, job, { eyes, lines: 0.5 });
}
export function drawIcons(root) { for (const cv of root.querySelectorAll('canvas[data-cat]')) if (!cv._d) { cv._d = true; drawCatIcon(cv, cv.dataset.cat, cv.dataset.pose || 'loaf'); } for (const cv of root.querySelectorAll('canvas[data-owner]')) if (!cv._d) { cv._d = true; const id = cv.dataset.owner; cv.width = 140; cv.height = 140; const b = ownerSprite(id, 1); const x = b.getContext('2d'); ownerFace(x, id, { look: [0.4, 0.1] }); const y0 = { granny: 34, bloom: 10, quill: 18, oriel: 22, otto: 30 }[id]; cv.getContext('2d').drawImage(b, 66, y0, 148, 148, 0, 0, 140, 140); } }

// ---------------------------------------------------------------- title
export function titleHtml(game, day) {
  const on = game.hidings > 0 || game.roomsDone > 0;
  return `<canvas id="cover" width="1280" height="720"></canvas><div class="words"><h1><span>There</span><span>Is No</span><span>Cat</span></h1><p class="sub">Your cat did it. The owner is on the stairs. Paint the cat like the wallpaper.</p>
  <div class="row"><button class="btn red big" data-act="begin">${on ? 'Carry on' : 'Hide the cat'}</button>${on ? `<button class="btn pale" data-act="daily">Room of the day</button>` : ''}</div></div>`;
}

// ---------------------------------------------------------------- contents page and shop
export function topHtml(game) { return `<h1 data-act="title">There Is No Cat</h1><div class="money">${T} <span id="money">${fmt(game.treats)}</span></div><div class="rate" data-tip="Every room keeps your best-paid cat. It stays in hiding and earns treats every minute. While the game is closed it earns ${Math.round(STAY_OFFLINE * 100)}% of that, for up to ${game.offlineHours} ${game.offlineHours === 1 ? 'hour' : 'hours'}."><b id="rate">${fmtRate(game.perMinute)}</b> a minute from<br>${game.roomsDone} ${game.roomsDone === 1 ? 'cat' : 'cats'} still in hiding</div><div class="rate" data-tip="Each star makes every hiding pay 2% more."><b>${game.stars}</b> of 90 stars<br>+${game.stars * 2}% pay</div><div class="grow"></div><button class="btn small red" data-act="daily">Room of the day</button><button class="btn small" data-act="find">Find a cat</button><button class="btn small pale" data-act="settings">Settings</button>`; }

export function homesHtml(game, sel) { return HOMES.map((h, i) => `<button data-act="home" data-i="${i}" class="${i === sel ? 'on' : ''} ${i < game.homes ? '' : 'shut'} ${h.ink ? 'ink' : ''}" style="--c:${h.color}">${i <= game.homes ? h.name : '?'}</button>`).join(''); }

const starTip = (s) => [['Not seen', 0], [`A match of ${STAR_MATCH}% or more`, 1], [`Nerve of x${STAR_NERVE} or more`, 2]].map(([t, k]) => `${s?.[k] ? '★' : '☆'} ${t}`).join('<br>');

export function pageHtml(game, sel) {
  const h = HOMES[sel]; const o = OWNERS[h.owner];
  if (sel >= game.homes) {
    const next = sel === game.homes; const done = game.homeDone(game.homes - 1);
    return `<div class="locked"><div><h2>${next ? h.name : 'Turn the page later'}</h2><p>${!next ? 'One home at a time.' : done ? `The cat has heard good things about it.<br>The move costs ${T} <b>${fmt(h.cost)}</b>.` : `First hide in every room of ${HOMES[sel - 1].name}.`}</p>${next && done ? `<button class="btn red big" data-act="move" id="moveBtn" ${game.treats >= h.cost ? '' : 'disabled'}>Move in</button>` : ''}</div></div>`;
  }
  const next = game.nextRoom; const left = ROOMS.filter((r) => r.home === sel && !game.rooms[r.id]?.hid).length; const to = sel === game.homes - 1 ? game.nextHome : null;
  const goal = to ? `<button class="goal" data-act="home" data-i="${game.homes}"><b>${left ? `${left} more ${left === 1 ? 'room' : 'rooms'}, then` : 'Next home'}</b>${to.name}<br>${T} ${fmt(to.cost)}</button>` : '';
  return `<div class="who"><canvas data-owner="${h.owner}"></canvas><div><h2>${o.name}</h2><p>${o.quirk}</p></div>${goal}</div><div class="rooms">${ROOMS.map((r, i) => { if (r.home !== sel) return ''; const open = game.roomOpen(i); const s = game.rooms[r.id];
    return `<button class="rcard ${i === next ? 'next' : ''}" data-act="room" data-i="${i}" ${open ? '' : 'disabled'} ${s?.hid ? `data-tip="${starTip(s.stars)}"` : ''}>${open ? `<canvas data-room="${i}" width="444" height="244"></canvas>` : '<div class="blank">?</div>'}${i === next ? '<span class="tag">Hide here</span>' : ''}<b>${open ? r.name : 'Not yet'}</b>${s?.hid && s.best ? `<span class="st">${stars(s.stars)}</span><small>${s.best.match}% match, nerve x${s.best.nerve}<br>${T} ${fmtRate(game.stayRate(r.id))} a minute</small>` : `<small>${open ? r.broke : 'Hide in the room before it.'}</small>`}</button>`; }).join('')}</div>`;
}

const TABS = [['tools', 'Paint'], ['house', 'House'], ['treats', 'Treats'], ['cats', 'Cats'], ['poses', 'Poses']];
export function canAny(game, tab) { if (tab === 'cats') return CATS.some((c) => !game.cats.includes(c.id) && !c.end && game.treats >= c.cost); if (tab === 'poses') return POSE_IDS.some((p) => !game.poses.includes(p) && game.treats >= POSES[p].cost); return UPGRADES.some((u) => u.group === tab && game.cost(u.id) !== null && game.treats >= game.cost(u.id)); }
export function shopHtml(game, tab) {
  const row = (act, id, pic, name, text, cost, own, extra = '') => `<button class="item ${own ? 'own' : ''}" data-act="${act}" data-id="${id}" ${own ? 'disabled' : ''} data-cost="${cost ?? ''}">${pic}<span><b>${name}${extra ? `<em>${extra}</em>` : ''}</b><small>${text}</small></span><span class="price">${own ? 'Yours' : `${T} ${fmt(cost)}`}</span></button>`;
  let body = '';
  if (tab === 'cats') body = CATS.filter((c) => !c.end || game.cats.includes(c.id) || game.ended).map((c) => row('cat', c.id, `<canvas data-cat="${c.id}" width="58" height="58"></canvas>`, c.name, c.text, c.cost, game.cats.includes(c.id))).join('');
  else if (tab === 'poses') body = POSE_IDS.map((p) => { const own = game.poses.includes(p); return row('pose', p, `<canvas data-cat="marmalade" data-pose="${p}" width="58" height="58"></canvas>`, POSES[p].name, POSE_TEXT[p], POSES[p].cost, own, `pays x${sizeMult(p).toFixed(1)}`); }).join('');
  else body = UPGRADES.filter((u) => u.group === tab).map((u) => { const l = game.up[u.id]; const c = game.cost(u.id); const st = u.stat ? (c === null ? u.stat(l) : `${u.stat(l)} → ${u.stat(l + 1)}`) : ''; return row('up', u.id, ICON[u.id], u.name, u.text, c, c === null, st); }).join('');
  return { tabs: TABS.map(([id, n]) => `<button data-act="tab" data-id="${id}" class="${id === tab ? 'on' : ''}">${n}<i></i></button>`).join(''), body };
}
const POSE_TEXT = { loaf: 'Paws in. Fits almost anywhere.', sit: 'Tall and proud, like a vase.', curl: 'Round. Lovely on rugs, plates and clocks.', stretch: 'Up the wall. Made for stripes and curtains.', long: 'Long and low, for shelves and skirting boards.', sprawl: 'All four corners. The most cat, and the most pay.', arch: 'The room shows through underneath. For cats with nothing to lose.' };

// ---------------------------------------------------------------- the tray under the picture
const first = (o) => o.name.split(',')[0];
/** How good is good enough, in words. */
export const needText = (round) => `${first(round.owner)} lets a match of <b>${round.need}%</b> pass if the cat holds its breath, <b>${round.needLoose}%</b> if it does not.`;
/** What the cat did, and what to know about this hiding. */
export const placeStory = (round, cls) => `<div class="cap ${cls}">${round.room.broke}<small>${needText(round)}${round.daily ? ' The same room and paint box for everyone today.' : round.kit.mercy ? ' Tired of looking, and less strict than before.' : ''}</small></div>`;
/** The sign over a cat that looks for a place. */
export function nerveSign(round, i) {
  const c = round.cats[i]; const t = round.trouble(i); const n = round.nerveMult(c); const sign = (cls, big, small) => [cls, `<b>${big}</b>${i === round.active || t ? `<small>${small}</small>` : ''}`];
  if (round.atDoor === i) return sign('n3', 'Not in the doorway', `That is where ${first(round.owner)} comes in`);
  if (t === 'close') return sign('n3', 'Too close', 'Cats may not overlap');
  if (t === 'plain') return sign('n3', 'Too plain', `One colour would do here. ${first(round.owner)} always checks such places`);
  const used = round.spotMult(c); return sign(n < 1.8 ? 'n1' : n < 2.9 ? 'n2' : 'n3', `Nerve x${n.toFixed(1)}`, used < 1 ? `Hidden here before: pays x${used.toFixed(1)}` : n < 1.2 ? 'Little to paint, little pay' : n < 1.8 ? 'A few shapes to paint' : n < 2.9 ? 'A good deal to paint' : 'A lot to paint, and it pays');
}
export function placeTray(game, round) {
  const daily = !!round.daily; const taken = round.cats.map((c) => c.cat); const poses = daily ? POSE_IDS : game.poses; const cats = game.cats; const cur = round.cur; const many = round.kit.maxCats > 1;
  return `<div class="group"><div><div class="pickrow">${cats.map((c) => { const on = taken.includes(c); const act = many && on && c === cur.cat; return `<button class="pick tiny ${on ? 'on' : ''} ${act ? 'act' : ''}" data-act="pickcat" data-id="${c}" data-tip="<b>${CAT[c].name}</b><br>${CAT[c].text}${act && taken.length > 1 ? '<br><i>Click again to leave this cat at home.</i>' : ''}"><canvas data-cat="${c}" width="54" height="54"></canvas></button>`; }).join('')}</div><div class="lab">${many ? `${taken.length} of ${round.kit.maxCats} cats${taken.length > 1 ? `. Moving ${CAT[cur.cat].name}, click again to leave it at home` : taken.length < cats.length ? '. Click another to bring it too' : ''}` : CAT[cur.cat].name}</div></div></div><div class="sep"></div>
  <div class="group"><div><div class="pickrow">${poses.map((p) => `<button class="pick tiny ${cur.job.pose === p ? 'on' : ''}" data-act="pickpose" data-id="${p}" data-tip="<b>${POSES[p].name}</b>: pays x${sizeMult(p).toFixed(1)}"><canvas data-cat="${cur.cat}" data-pose="${p}" width="54" height="54"></canvas></button>`).join('')}</div><div class="lab">Pose</div></div><button class="tool" data-act="flip" data-tip="Turn the cat round (F)">${ICON.flip}<span>Turn</span></button><button class="tool" data-act="behind" data-tip="Hold to see what is behind the cat (V)">${ICON.eye}<span>Behind</span></button></div>
  <div style="flex:1"></div><button class="btn red" data-act="paint" id="paintBtn">Paint!</button>`;
}

export const BRUSH_NAMES = { fat: 'Fat', medium: 'Medium', fine: 'Fine', hair: 'Whisker' };
const ALL_BRUSHES = ['fat', 'medium', 'fine', 'hair']; const MOST_POTS = 8;
/** Everything has its own place in the box, so nothing moves when something new is bought. */
export function paintTray(round, ui) {
  const k = round.kit; const t = ui.tool; const tool = (act, icon, name, on, n, dis, tip) => `<button class="tool ${on ? 'on' : ''}" data-act="${act}" ${dis ? 'disabled' : ''} data-tip="${tip}">${ICON[icon]}<span>${name}</span>${n !== null ? `<em>${n}</em>` : ''}</button>`; const none = '<span class="tool none"></span>';
  const pots = Array.from({ length: MOST_POTS }, (_, i) => { if (i >= round.pots.length) return `<span class="pot none">${potSvg(null)}</span>`; const p = round.pots[i]; return `<button class="pot ${ui.pot === i ? 'on' : ''} ${ui.pot === i && t === 'dip' ? 'dip' : ''}" data-act="pot" data-i="${i}" data-tip="${p ? (round.potLocked(i) ? 'Click again, then click the room, to change this colour. It changes on the cat too.' : 'Click again to pick a different colour.') : 'Click, then click a colour in the room.'}">${potSvg(p && css(p.rgb))}<span class="n">${i + 1}</span></button>`; }).join('');
  return `<div class="group tight">${pots}</div><div class="sep"></div>
  <div class="group">${ALL_BRUSHES.map((b) => (k.brushes.includes(b) ? `<button class="tool ${t === 'brush' && ui.size === b ? 'on' : ''}" data-act="brush" data-id="${b}" data-tip="${BRUSH_NAMES[b]} brush (B or mouse wheel)">${ICON[b]}<span>${BRUSH_NAMES[b]}</span></button>` : none)).join('')}</div><div class="sep"></div>
  <div class="group">${tool('undo', 'undo', 'Undo', false, null, !round.painted, 'Take back the last stroke (Z)')}${tool('behind', 'eye', 'Behind', ui.behind, null, false, 'Hold to see what is behind the cat (V)')}${k.dunk ? tool('dunk', 'dunk', 'Dunk', false, null, !round.pots[ui.pot], `${round.cats.length > 1 ? CAT[round.cur.cat].name : 'The whole cat'} in the chosen colour (D)`) : none}${k.ruler ? tool('ruler', 'ruler', 'Ruler', ui.ruler, null, false, 'Straight strokes (R, or hold Shift)') : none}${k.peeks ? tool('mirror', 'mirror', 'Mirror', false, round.peeks, round.peeks <= 0, 'What the owner will see, and the match so far (M)') : none}${k.prints ? tool('potato', 'potato', 'Print', t === 'potato', round.prints, round.prints <= 0, 'Click the room to cut a potato, then stamp the cat (E). Click here again to cut a new one.') : none}</div>
  <div style="flex:1"></div><button class="btn red" data-act="ready" ${round.started || round.painted ? '' : 'disabled'}>Hide!</button>`;
}

export function lookTray(round) { return `<div class="breath"><label>Your breath</label><div class="bar" id="breathBar"><i></i></div></div><button class="btn" id="hold">Hold your breath<small>while the light is on the cat (or Space)</small></button><div class="breath sus"><label>${first(round.owner)} suspects something</label><div class="bar" id="susBar"><i></i></div></div>`; }

const pick = (a, n) => a[n % a.length];
const x2 = (n) => `x${n < 0.095 ? n.toFixed(3) : n.toFixed(2)}`;
/** The verdict. Its lines multiply (one cat) or add up (more) to the pay. */
export function verdictCard(game, round, news) {
  const v = round.verdict; const o = round.owner; const ok = v.allSafe; const one = v.list.length === 1; const seen = v.list.find((r) => !r.safe); const base = round.base * round.kit.pay;
  const why = ok ? `${round.need}% gets past ${first(o)} with a held breath, ${round.needLoose}% without.` : seen.breath ? `${seen.match}% is enough for ${first(o)}, but only for a cat that holds its breath. Without that it takes ${round.needLoose}%.` : `${one ? 'The cat' : CAT[seen.cat].name} matched ${seen.match}%. ${first(o)} lets ${round.need}% pass.`;
  const crumbs = (r) => CAUGHT_SHARE * (r.match / 100) ** 2; const row = (a, b) => `<span>${a}</span><b>${b}</b>`; let lines = round.daily ? '' : row('This room pays', fmt(base));
  if (one) { const r = v.list[0]; const p = round.perk(r.c, 'pay'); lines += row('Nerve', `x${r.nerveMult.toFixed(1)}`) + (r.size !== 1 ? row('Pose', `x${r.size.toFixed(1)}`) : '') + (p && !round.daily ? row(CAT[r.cat].name, `x${p.toFixed(2)}`) : '') + (r.spot < 1 && !round.daily ? row('Hidden here before', x2(r.spot)) : '') + (ok ? row(`Match of ${r.match}%`, round.daily ? '' : x2(matchMult(r.match))) : row(`Seen at ${r.match}%: crumbs`, x2(crumbs(r)))); } else lines += v.list.map((r) => row(`${CAT[r.cat].name}: ${r.match}%, nerve x${r.nerveMult.toFixed(1)}${r.safe ? '' : ', <u>seen</u>'}${r.spot < 1 ? ', here before' : ''}`, round.daily ? '' : fmt(r.pay))).join('') + (ok ? row('Everybody hidden', `x${v.bonus.toFixed(2)}`) : row('One seen, all found', 'crumbs'));
  const got = []; const have = round.daily ? null : game.rooms[round.room.id]?.stars; const names = ['Not seen', `Match of ${STAR_MATCH}% or more`, `Nerve of x${STAR_NERVE} or more`];
  if (have && ok) names.forEach((t, k) => { if (news.stars?.includes(k)) got.push(`<div class="got">${STAR}${t}: +2% pay for good</div>`); else if (!have[k]) got.push(`<div class="got want">${STAR}Still to get: ${t.toLowerCase()}</div>`); });
  if (news.bestPay && !news.firstTime) got.push('<div class="got">Your best hiding here. This cat stays.</div>'); if (news.daily?.pay) got.push(`<div class="got">First safe hiding of the day: ${T} ${fmt(news.daily.pay)}</div>`);
  const next = !round.daily && game.nextRoom >= 0 && ok; const home = !round.daily && ok && game.nextRoom < 0 ? game.nextHome : null;
  if (home) got.push(`<div class="got"><span>${home.name} costs ${T} <b>${fmt(home.cost)}</b>. You have ${fmt(game.treats)}.</span></div>`);
  return `<h2>${ok ? pick(o.nothing, round.seed3 || 0) : o.cat}</h2><p class="whyp">${why}</p><div class="sum">${lines}</div>${round.daily ? `<div class="pay">${v.score} <span style="font-size:22px;color:var(--soft)">points, best ${news.daily.d.best}</span></div>` : `<div class="pay">${T}<span>+<span id="payN">${fmt(v.pay)}</span></span></div>`}${got.join('')}
  <div class="btns">${next ? `<button class="btn red wide" data-act="next">Next room: ${ROOMS[game.nextRoom].name}</button>` : ''}${home ? `<button class="btn red wide" data-act="newhome">Next home: ${home.name}</button>` : ''}<button class="btn ${next || home ? 'pale' : 'red'}" data-act="again">${ok ? 'Hide again' : 'Fix it'}</button><button class="btn pale" data-act="map">Contents</button></div>`;
}
/** Does this cat get a crayon ring? After a loss only the cats that were seen do. */
export const marked = (r, v) => !!r.worst && (v.allSafe ? r.worst.amount > 0.1 : !r.safe);
export const doneTray = (round) => { const v = round.verdict; return `<div class="story">${pick(v.allSafe ? WELL : BUSTED, round.seed3 || 0)}<small>${!v.allSafe ? 'The red crayon shows what gave it away. "Fix it" keeps the paint.' : v.list.some((r) => marked(r, v)) ? 'The red crayon shows the weakest spot.' : 'Not a hair out of place.'}</small></div><button class="btn small" data-act="dare" data-tip="A link that lets a friend look for your ${v.list.length > 1 ? 'cats' : 'cat'}">Dare a friend</button><button class="btn small pale" data-act="note">Hide the note</button><button class="btn small pale" data-act="owners" data-tip="The room as the owner sees it">Through their eyes</button><button class="btn small pale" data-act="bare">With no cat</button>`; };
export const whyText = (r, n) => `${pick(WHY[r.worst.why], n)}${['missing', 'color', 'light', 'dark'].includes(r.worst.why) ? `<i style="background:${css(r.worst.was)}"></i>` : ''}`;

// ---------------------------------------------------------------- dialogs
export const settingsHtml = (g) => `<h2>Settings</h2><div class="set"><span>Sounds</span><input type="range" min="0" max="1" step="0.05" value="${g.settings.sfx}" data-set="sfx"><span>Music</span><input type="range" min="0" max="1" step="0.05" value="${g.settings.music}" data-set="music"><span>Clock</span><div class="seg"><button class="btn small ${g.settings.calm ? 'pale' : ''}" data-act="calm" data-v="0">Normal</button><button class="btn small ${g.settings.calm ? '' : 'pale'}" data-act="calm" data-v="1">Twice as long</button></div><span>Drawing</span><div class="seg"><button class="btn small ${g.settings.fps === 60 ? '' : 'pale'}" data-act="fps" data-v="60">60 a second</button><button class="btn small ${g.settings.fps === 30 ? '' : 'pale'}" data-act="fps" data-v="30">30, runs cooler</button></div></div><p class="tech" id="tech"></p><p>Save code: copy it to move your game to another computer, or paste one here.</p><textarea id="saveCode" rows="3" spellcheck="false"></textarea><div class="row"><button class="btn small" data-act="copysave">Copy</button><button class="btn small pale" data-act="loadsave">Load this code</button><button class="btn small pale" data-act="reset">Start over</button><div style="flex:1"></div><button class="btn small red" data-act="close">Done</button></div>`;
/** `link` is empty where the page's own address can't carry a picture: then only the code is offered. */
export const dareHtml = (link, code) => `<h2>Dare a friend</h2>${link ? `<p>This link opens your picture. They get five guesses to find the cat.</p><input type="text" readonly id="dareLink" value="${link}"><p>If the link does not open for them, they can press "Find a cat" in the game and paste this:</p>` : '<p>They get five guesses to find the cat. They press "Find a cat" in the game and paste this:</p>'}<textarea readonly id="dareCode" rows="3">${code}</textarea><div class="row">${link ? '<button class="btn red" data-act="copylink">Copy the link</button>' : ''}<button class="btn ${link ? 'pale' : 'red'}" data-act="copycode">Copy the code</button><button class="btn pale" data-act="close">Close</button></div>`;
export const findHtml = (game, list) => `<h2>Find a cat</h2><p>${list.length ? 'You are not the only one who hides cats. Three strays a day settle in rooms you know. Find one in five guesses and its treats are yours.' : 'Strays settle in rooms where you have hidden a cat. Hide in your first room, then come and look for them.'}</p>${list.length ? `<div class="strays">${list.map(({ room, found }) => `<button class="stray" data-act="stray" data-i="${room}" ${found ? 'disabled' : ''}><b>${ROOMS[room].name}</b><span>${found ? 'Found' : `${T} ${fmt(game.strayPay(room))}`}</span></button>`).join('')}</div>` : ''}<p>Or paste a friend's link or code:</p><textarea id="findCode" rows="2" spellcheck="false" placeholder="Paste it here"></textarea><div class="row"><button class="btn red small" data-act="findgo">Look for a friend's cat</button><button class="btn small pale" data-act="close">Close</button></div>`;
export const awayHtml = (t, secs) => `<h2>While you were out</h2><p>Your cats stayed in hiding for ${secs >= 3600 ? `${(secs / 3600).toFixed(1)} hours` : `${Math.max(1, Math.round(secs / 60))} minutes`}. Nobody saw a thing. While the game is closed they earn ${Math.round(STAY_OFFLINE * 100)}% of the usual rate.</p><h2 style="color:var(--ochre2)">${T} +${fmt(t)}</h2><div class="row"><button class="btn red" data-act="close">Good cats</button></div>`;
export const endHtml = (g) => `<h2 style="font-size:60px">The End</h2><canvas id="endPic" width="972" height="330" style="width:972px;height:330px;border-radius:12px;margin-top:14px"></canvas><p style="font-size:21px">Thirty rooms, five owners, and not one of them has a cat. Otto wrote it in the night book: <i>all quiet, no cat.</i> The cat read it over his shoulder.</p><p>${fmt(g.hidings)} hidings, ${fmt(g.fooled)} times unseen, ${fmt(g.earned)} treats, ${g.stars} of 90 stars. A new cat has moved in: <b>Nobody</b>.</p><div class="row"><button class="btn red" data-act="close">There is no cat</button></div>`;

