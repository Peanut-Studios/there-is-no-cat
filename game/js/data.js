// All the numbers and words of the game that are not drawings.
export const SAVE_KEY = 'there-is-no-cat.save.v1';

// The owners. sight: how blurred they see (px; bigger = shorter-sighted). keen: how little of a mismatch they put up with
// (the least match, in percent, that still gets past them). looks: how often they look at each cat; each entry is a look:
// secs, and what is special about it (sight/speed multipliers).
export const OWNERS = {
  granny: { name: 'Granny Pym', sight: 13, need: 55, looks: [{ secs: 2.6 }], quirk: 'She has lost her glasses. Rough shapes in the right colours will do.', hello: ['Pusskins?', 'Was that you, dear?', 'I heard a crash.'], nothing: ['There is no cat.', 'Just the wind.', 'I must be hearing things.'], cat: 'PUSSKINS!' },
  bloom: { name: 'Mr Bloom', sight: 10, need: 58, looks: [{ secs: 1.7 }, { secs: 1.7, tag: 'Hang on...' }], quirk: 'He looks twice. The second look comes when you think it is over.', hello: ['Right. Who did this?', 'Where is that cat?', 'I know you are in here.'], nothing: ['There is no cat.', 'Must have been the pipes.', 'Hm. No cat.'], cat: 'AHA! CAT!' },
  quill: { name: 'Professor Quill', sight: 10, need: 62, looks: [{ secs: 1.8 }, { secs: 2.0, sight: 0.55, tag: 'My other glasses...' }], quirk: 'After the first look the Professor changes glasses, and sees much sharper.', hello: ['Fascinating. A paw print.', 'By my calculations, a cat.', 'Observe: chaos.'], nothing: ['Conclusion: there is no cat.', 'The data shows no cat.', 'Hypothesis rejected.'], cat: 'EUREKA! A CAT!' },
  oriel: { name: 'Madame Oriel', sight: 7, need: 65, looks: [{ secs: 1.5 }, { secs: 2.6, sight: 0.8, tag: 'Let me see...' }], quirk: 'She inspects hotels for a living. She looks long, and she looks close.', hello: ['Hair. On my carpet.', 'This hotel does not have a cat.', 'Something has been sat upon.'], nothing: ['There is no cat. Naturally.', 'Spotless.', 'As I said. No cat.'], cat: 'A CAT! IN MY HOTEL!' },
  otto: { name: 'Otto, the night guard', sight: 5.5, need: 68, looks: [{ secs: 1.3 }, { secs: 1.3, tag: 'What was that?' }, { secs: 1.9, sight: 0.85, tag: 'Once more round...' }], quirk: 'Lights out, torch on. He goes round three times.', hello: ['Halt. Who goes meow?', 'Nothing moves on my shift.', 'I heard purring.'], nothing: ['There is no cat.', 'All art, no cat.', 'Quiet night. No cat.'], cat: 'STOP! CAT!' },
};

export const HOMES = [
  { id: 'cottage', name: "Granny Pym's cottage", owner: 'granny', cost: 0, color: '#f0c75e', ink: true },
  { id: 'flat', name: 'The Blooms, flat\u00a09', owner: 'bloom', cost: 1500, color: '#d9634a' },
  { id: 'quill', name: "Professor Quill's house", owner: 'quill', cost: 45000, color: '#3b8a84' },
  { id: 'hotel', name: 'Hotel Miramar', owner: 'oriel', cost: 2000000, color: '#e09aa8', ink: true },
  { id: 'museum', name: 'The City Museum', owner: 'otto', cost: 90000000, color: '#6b4a86' },
];

export const ROOM_BASE = 26; // treats for the first room at nerve x1, a perfect match and a loaf-sized cat
export const ROOM_GROWTH = 1.44; // each room pays this much more than the one before
export const roomPay = (i) => ROOM_BASE * ROOM_GROWTH ** i;

/** n: how hard a place is (0 to 1): how much a cat in one flat colour would show, and how much of the place is edges. */
export const nerveMult = (n) => Math.round((0.5 + 4.1 * Math.max(0, n) ** 1.5) * 10) / 10;
export const matchMult = (m) => 0.4 + 0.6 * (m / 100) ** 1.5;
export const STAR_MATCH = 85; export const STAR_NERVE = 3;
export const STAR_BONUS = 0.02; // each star adds this to all pay

export const MILK = 1.15; // each saucer: cats in hiding earn this much more

// The paint box. kind 'tool' and 'level' both use levels; cost(l) is the price of the next one.
const geo = (a, r) => (l) => Math.round(a * r ** l);
const list = (...c) => (l) => c[l];
export const UPGRADES = [
  { id: 'medium', name: 'Medium brush', group: 'tools', max: 1, cost: list(45), text: 'Half as wide as the fat one. Good for stripes and furniture.' },
  { id: 'dunk', name: 'Dunking bucket', group: 'tools', max: 1, cost: list(90), text: 'Dips the whole cat in one colour. Once or as often as you dare.' },
  { id: 'pots', name: 'Paint pot', group: 'tools', max: 5, cost: list(70, 600, 9000, 260000, 9000000), text: 'One more colour for every hiding.', stat: (l) => `${3 + l} pots` },
  { id: 'ruler', name: 'Ruler', group: 'tools', max: 1, cost: list(240), text: 'Hold Shift, or press the ruler, for dead straight strokes.' },
  { id: 'mirror', name: 'Hand mirror', group: 'tools', max: 4, cost: list(380, 4200, 90000, 3000000), text: "Shows you what the owner will see: your cat through their eyes, before they come in.", stat: (l) => `${l} ${l === 1 ? 'peek' : 'peeks'}` },
  { id: 'trace', name: 'Tracing paper', group: 'tools', max: 2, cost: list(150, 5200), text: 'Pencil lines on the cat show what is behind it. The second sheet shows the fainter lines too.', stat: (l) => (l ? `sheet ${l}` : 'none') },
  { id: 'fine', name: 'Fine brush', group: 'tools', max: 1, cost: list(2600), text: 'For edges, handles and the insides of teacups.' },
  { id: 'potato', name: 'Potato print', group: 'tools', max: 4, cost: list(9500, 120000, 2500000, 40000000), text: 'Cut a round piece of the room into a potato, then stamp it on the cat.', stat: (l) => `${l + 1} prints` },
  { id: 'hair', name: 'Whisker brush', group: 'tools', max: 1, cost: list(800000), text: 'Three hairs wide. The cat supplied them.' },
  { id: 'stairs', name: 'Squeaky stairs', group: 'house', max: 8, cost: geo(110, 3.1), text: 'The owner takes them slowly. 6 more seconds to paint.', stat: (l) => `${45 + 6 * l} s` },
  { id: 'lungs', name: 'Big lungs', group: 'house', max: 5, cost: geo(160, 4.4), text: 'Hold your breath 20% longer.', stat: (l) => `${(3 * 1.2 ** l).toFixed(1)} s` },
  { id: 'bulb', name: 'Dim light bulb', group: 'house', max: 5, cost: geo(700, 9), text: 'Every owner sees 7% less sharply.', stat: (l) => `-${Math.round((1 - 1 / 1.07 ** l) * 100)}%` },
  { id: 'jar', name: 'Bigger treat jar', group: 'treats', max: 20, cost: geo(60, 2.75), text: 'All hidings pay 20% more.', stat: (l) => `+${Math.round((1.2 ** l - 1) * 100)}%` },
  { id: 'milk', name: 'Saucer of milk', group: 'treats', max: 14, cost: geo(130, 3.3), text: 'Cats who stayed in hiding earn 15% more a minute.', stat: (l) => `+${Math.round((MILK ** l - 1) * 100)}%` },
  { id: 'nap', name: 'Long nap', group: 'treats', max: 4, cost: geo(2000, 14), text: 'Hidden cats keep earning longer while the game is closed.', stat: (l) => `${[1, 2, 4, 6, 8][l]} h` },
  { id: 'friend', name: 'Bring a friend', group: 'treats', max: 2, cost: list(60000, 7000000), text: 'Hide one more cat in the same room, with the same pots and the same clock. Each cat pays, and a full house pays extra.', stat: (l) => (l ? `${1 + l} cats` : '1 cat') },
];
export const UP = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));
export const FRIEND_BONUS = 0.25; // per extra cat that got away with it

// The cats. coat: [main, second]. perk: what it does (see logic.js).
export const CATS = [
  { id: 'marmalade', name: 'Marmalade', coat: ['#de7828', '#fae2be'], cost: 0, perk: {}, text: 'A classic. Did it, and would do it again.' },
  { id: 'soot', name: 'Soot', coat: ['#2b2838', '#4a4660'], cost: 500, perk: { breath: 1.35 }, text: 'Sits very still. Holds a breath 35% longer.' },
  { id: 'biscuit', name: 'Biscuit', coat: ['#f1e2c4', '#d9b98a'], cost: 6000, perk: { pay: 1.12 }, text: 'Nobody believes it was Biscuit. Pays 12% more.' },
  { id: 'pickle', name: 'Pickle', coat: ['#8a7a4a', '#4f4630'], cost: 70000, perk: { time: 6 }, text: 'Left a toy on the stairs. 6 more seconds.' },
  { id: 'duchess', name: 'Duchess', coat: ['#cfd3dc', '#f6f1ea'], cost: 900000, perk: { nerve: 1.2 }, text: 'Hides only where it is dangerous. Nerve pays 20% more.' },
  { id: 'tiger', name: 'Tiger', coat: ['#e8b23a', '#3a2a22'], cost: 12000000, perk: { stay: 2 }, text: 'Loves a long stay. Earns double a minute in hiding.' },
  { id: 'plum', name: 'Plum', coat: ['#7a5670', '#b48aa4'], cost: 150000000, perk: { sight: 1.12 }, text: 'Oddly hard to look at. Owners see 12% less sharply.' },
  { id: 'nobody', name: 'Nobody', coat: null, cost: 0, end: true, perk: { pay: 1.25 }, text: 'There is, in fact, no cat. Takes on the colour of the wall it is put against.' },
];
export const CAT = Object.fromEntries(CATS.map((c) => [c.id, c]));

// The room of the day: everybody gets the same room and the same paint box.
export const DAILY_KIT = { pots: 5, brushes: ['fat', 'medium', 'fine'], dunk: true, ruler: true, peeks: 1, prints: 2, trace: 1, seconds: 60, breath: 3.6, dim: 1, pay: 1, maxCats: 1, slow: 1, noPerks: true };

export const BASE = { pots: 3, seconds: 45, breath: 3, offlineHours: 1 };
export const STAY = 0.05; // a hidden cat earns this share of its hiding's pay every minute
export const STAY_OFFLINE = 0.35; // and this much of that while the game is closed
export const CAUGHT_SHARE = 0.15; // caught: this much, and that only for a perfect match (a cat without paint earns next to nothing)
// Owners remember: hiding within `near` pixels of one of the last `keep` hidings in a room pays `again` times as much, for each of them.
export const SPOT = { near: 110, keep: 4, again: 0.4, least: 0.1 };
// Strays: other people's cats to find, a few a day, in rooms that are done. Each pays this share of a hiding in its room.
export const STRAYS = 3; export const STRAY_PAY = 1.2;
// Caught twice in a room you have not cleared? The owner starts to doubt themselves: each further try needs this much less.
export const MERCY = { after: 1, step: 5, max: 10 };
export const PLAIN = MERCY.max; // a place is too plain when one flat colour comes this close to what the owner lets pass: so however tired the owner, one colour is never enough

export const BRUSH_REACH = 60; // a pull of the brush may begin this far from a cat; further out it is taken for a click on the room

// Breath: holding it drains the breath, letting go fills it. A cat that is looked at and not held twitches.
export const BREATH = { refill: 1.9, twitch: 1.9, gasp: 2.4, gaspSecs: 0.9 };

export const WHY = {
  bare: ['You missed a bit.', 'That is just cat.'],
  color: ['Wrong colour. It should be', 'What is behind it is'],
  light: ['Too light. It should be', 'A shade too light. It is'],
  dark: ['Too dark. It should be', 'A shade too dark. It is'],
  missing: ['Something is missing here', 'There is something behind here'],
  extra: ['This does not belong here.', 'Too much of this.'],
  pattern: ['The pattern does not line up.', 'Right colours, wrong places.'],
};

// What the narrator says under a verdict.
export const WELL = ['And so the matter was closed.', 'The cat did not say a word.', 'Tea was served. Nobody mentioned it again.', 'The wallpaper purred, very quietly.', 'Some walls are warmer than others.', 'The cat considers this its best work.', 'The dog next door got the blame.'];
export const BUSTED = ['The cat was asked to explain itself. It would not.', 'The cat looked at the ceiling.', 'The cat says it has never seen this paint before.', 'There were words. The cat ignored them.', 'The cat would like to try that again.', 'A bath was mentioned. The cat has gone out.'];

/** A rate a minute: small ones keep a decimal. */
export const fmtRate = (n) => (n > 0 && n < 100 ? n.toFixed(1) : fmt(n));
export function fmt(n) {
  n = Math.floor(n); if (n < 10000) return n.toLocaleString('en-US');
  const u = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi']; let i = 0; let v = n; while (v >= 1000 && i < u.length - 1) { v /= 1000; i++; }
  return `${v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)}${u[i]}`;
}
