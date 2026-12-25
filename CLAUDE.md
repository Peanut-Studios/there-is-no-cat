# Game repo rules

This repo is one small game made from the studio web template (`MiBingy/web-game-template`). Read `GAME.md` first: it is the design and the scope.

## Scope
- One core verb (paint the cat), a 1 to 2 minute hiding, inside a long incremental (30 rooms, about an hour or more). `GAME.md` is the scope.
- Cut features before cutting polish. If it is not in `GAME.md`, it is out of scope.

## Stack and layout
- Plain JavaScript ES modules, HTML and CSS. No bundler, no framework, no build step: `game/` is the web build.
- `game/index.html` the page, `game/css/style.css` the interface, `game/js/` code, `game/assets/` fonts, `tests/` the playtest, `tools/` scripts.
- Keep the rules pure and runnable in Node (`data.js`, `logic.js`: no DOM). `docs/ARCHITECTURE.md` is the contract between modules; change it together with the code. Drawing lives in `scene.js`, the page in `index.html` and `main.js`. Split `main.js` (for example a `ui.js`) once it grows past ~300 lines.
- `window.__pw` exposes the game for the browser smoke test. Keep it working.

## Look (this game: a 1960s picture book in gouache; z asked for a distinct style per game. NOT pixel art)
- Everything is painted in code: wobbly flat shapes with dry-brush streaks (`gouache.js`) in a small palette of ochre, teal, brick red, cream and ink. No image files and no audio files.
- The interface is the same book in crisp HTML and CSS: cream paper cards, chunky buttons, Londrina Solid for headings, buttons and numbers, Besley for text. Red crayon only for the verdict.
- Words are short, dry and kind. Owners never shout at the cat for long. No dashes as punctuation in game text.
- The painted cat keeps its eyes and whiskers: that is the joke. Cats and owners look at what matters (pointer, each other).
- Colors: the `:root` variables in `style.css`, `HOMES[].color` in `data.js`.
- Every asset not made in this repo gets a line in `CREDITS.md` with its source and license. No asset without a known license.

## Fairness (the heart of the game)
- The owner judges real pixels and never rolls dice. After changing `judge.js`, `OWNERS`, brushes or a room, run `node tests/rooms.mjs`: careful paint must beat flat colour, flat must beat scribbles, and scribbles never pass.
- Every loss shows the patch that gave the cat away.
- Rooms, poses, cats and brushes are part of saved pictures and dare links: append, never reorder (see `docs/ARCHITECTURE.md`).

## Runs light (z's PC fans went loud on two games)
- Draw only when something changed. The smoke test counts draws on a resting page; keep it at zero on the contents page.

## itch.io is switched OFF (since 2026-12-25)
- Another game is using this game's itch.io page until itch.io allows more pages, so nothing here may reach it. The folder `itch/` is named `itch-paused/` for now: builds skip the upload and the studio PC finds no cover or store text to apply. Never create `itch/` by hand.
- To turn it back on, once this game has a page again: `tools/itch_page.sh on`, commit, push. If the page's address is not `there-is-no-cat`, the `ITCH_GAME` repo variable has to be set first.
- Until then, the private play page (a claude.ai artifact) is how z plays. Read `itch/` below as `itch-paused/`.

## Done means
- `tools/verify.sh` passes: syntax check, the playtest (rules), the web build (under 10 MB), the bots on the real rooms, the sound check and the browser smoke test, where the bot plays a whole run by clicking the real interface with no script errors.
- Look at the screenshots in `build/screens/` before calling a visual change done.
- The playtest bot (`game/js/bot.js`) still plays the real mechanic. When the mechanic changes, update the bot and keep (or add) checks. Never delete a check to get green.
- `itch/cover.png` (630x500) is up to date: run `node tools/cover.mjs` after art changes. The studio PC uploads it to itch.io by itself within 15 minutes of the change reaching `main`, so never ask the person to upload it.
- `itch/embed.json` holds the itch.io embed size (default 1280x720). Keep it matching the game's layout; the studio PC applies it to the itch.io page automatically.
- `itch/page.json` is the itch.io store page: `tagline`, `genre` (action, adventure, puzzle, platformer, shooter, simulation, strategy, survival, rpg, other, ...), up to 10 `tags` (itch.io tag slugs people search, such as `roguelite` or `pixel-art`; not the genre or platform) and `description` (blank lines split paragraphs, `## ` starts a heading, `- ` lines make a list). Write it from `GAME.md` and keep it up to date. The studio PC applies it automatically.
- `itch/devlog/YYYY-MM-DD-short-name.md` tells players about an update. Add one in the same change whenever the game is public on itch.io and a player would notice what is new or fixed. Leave it out for internal, docs or store page work and before the game is public. The studio PC publishes it as an itch.io devlog by itself once that build is live, so never post by hand. The file starts with a `---` line, `title: ...`, `type: general` (`major` only for real new content, never for fixes) and another `---` line, then the text (same markup as the `page.json` description, plus `**bold**`). Keep it short and in plain words for players: what changed and what they had complained about. Only claim what this update contains and you have checked, and name known problems that are still open. One file per update; a posted file is never posted again.
- Work on a `claude/*` branch and push it. A green build of the branch ships it: `automerge.yml` merges its PR, or opens one itself (or merges the branch straight into main) when none is open, and `main` auto-ships to itch.io. Open a PR when your session can; it is fine if it cannot. Never ask the person to click or merge. To keep a branch from shipping, open it as a draft PR or label its PR `hold`.

## Git
- Small commits with plain messages. PR description: what changed, how it was verified (paste the playtest output).
