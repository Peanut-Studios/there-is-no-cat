# How the code fits together

The room is 1280 x 590 logical pixels, the tray below it 130, together a fixed 1280 x 720 stage that is scaled to the window.

| File (`game/js/`) | What it does | DOM |
|---|---|---|
| `data.js` | every number and word: owners, homes, prices, cats, pay | no |
| `roomdata.js` | the 30 rooms as lists of items; `dailyRoom(yyyymmdd)` | no |
| `poses.js`, `shapes.js` | cat silhouettes, and the pixel map of a pose | no |
| `paint.js` | `PaintJob`: a cat with pots and strokes; `map` holds one byte per half pixel | no |
| `judge.js` | the owner's eye: `judge(px, job, sharp)`, `nerve(...)` | no |
| `logic.js` | `Game` (saved) and `Round` (place, paint, look, done) | no |
| `share.js`, `save.js` | cats packed as text; the save (localStorage and IndexedDB) and save codes | no |
| `bot.js` | the bot painters and the bot shopper | no |
| `gouache.js`, `patterns.js`, `items.js`, `rooms.js` | the painting kit; `paintRoom(ctx, room, seed)` | canvas |
| `catart.js`, `owners.js`, `icons.js` | cats, owners, icons | canvas |
| `scene.js` | draws the stage, only when `dirty` | canvas |
| `audio.js` | all sound: `play(name)`, `loop(name, on)`, `music(mood)` | WebAudio |
| `ui.js` | builds HTML; clicks are `data-act` names | yes |
| `main.js` | connects everything: input, frames, saving | yes |

## Contracts
- **Room pixels** are painted once at scale 1 with a fixed seed (`room index + 1`, or the date). Pots, potatoes, nerve and the judge all read these pixels, so changing how a room is drawn changes old pictures (they are kept as strokes).
- **Stroke** = `{ t: 'dunk' | 'brush' | 'stamp', ... }`. Strokes are the truth; the map is rebuilt from them. `share.js` packs them (`VERSION` must go up when the format changes). Pose, cat and brush order in the lists is part of the format: only append.
- **Round events** come from `round.takeEvents()`; `main.js` turns them into sound and pictures.
- **Save**: `Game.fromJSON` repairs missing or broken fields. Add new state with a default in the constructor.
- **Test hooks**: `window.__pw` (`manual`, `advance(seconds)`, `draws`, `startRound({ room } | { day })`, `state`).

## Load
Nothing is drawn unless something changed. The contents page does not draw at all; painting redraws one cat; only the owner's look runs every frame. Frames are an even share of the screen's own rate (60 or 30 in Settings) and the picture is capped at 1.75 times the logical size.

## Tools
- `node tools/balance.mjs good,normal,lazy 1 100` bots play to the ending and print the timeline
- `node tests/rooms.mjs` every owner against four painters in every room
- `node tools/audio_check.mjs` level, onset and length of every sound
- `node tools/cover.mjs` the itch.io cover
