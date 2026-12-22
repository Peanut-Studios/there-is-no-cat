#!/usr/bin/env bash
# Done means this passes: no script errors, the playtest passes, the web build is made, bots do well (and badly)
# on the real rooms, the sounds check out, and the bot can play the page in a real browser.
# Usage: tools/verify.sh   (needs Node 20+ and Playwright's Chromium)
set -euo pipefail
cd "$(dirname "$0")/.."

echo "== template leftovers (the sample game must not ship as this game)"
node tools/check_sample.mjs

echo "== syntax"
for f in game/js/*.js tests/*.mjs tools/*.mjs; do node --check "$f"; done

echo "== playtest (rules + bot runs)"
node tests/playtest.mjs

echo "== web build"
rm -rf build/web
mkdir -p build/web
cp -r game/. build/web/
size=$(du -sk build/web | cut -f1)
echo "build/web: ${size} KB"
[ "$size" -lt 10240 ] || { echo "web build over 10 MB"; exit 1; }

echo "== in the browser: bots on the real rooms, the sounds, and the bot playing the page by mouse"
mkdir -p build/logs
node tests/rooms.mjs > build/logs/rooms.txt 2>&1 & rooms=$!
node tools/audio_check.mjs > build/logs/audio.txt 2>&1 & audio=$!
fail=0
node tests/smoke.mjs build/web || fail=1
wait $rooms || fail=1
wait $audio || fail=1
cat build/logs/rooms.txt
tail -n 6 build/logs/audio.txt
[ "$fail" = 0 ] || { echo "VERIFY FAIL"; exit 1; }

echo "VERIFY PASS"
