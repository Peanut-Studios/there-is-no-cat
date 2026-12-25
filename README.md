# There Is No Cat

Your cat did it, and the owner is on the stairs. Paint the cat to match the wallpaper, hold your breath, and there is no cat.

A browser game: plain JavaScript modules, HTML and CSS, no build step. `game/` is the web build. Every room, cat, owner and sound is made in code.

- `node tools/serve.mjs game 8080` and open http://127.0.0.1:8080/
- `tools/verify.sh` runs every check (needs Node 20+ and Playwright's Chromium)
- `GAME.md` is the design, `docs/ARCHITECTURE.md` how the code fits together, `CREDITS.md` the fonts

The game has no itch.io page of its own right now, so uploads are switched off. `tools/itch_page.sh on` turns them back on.
