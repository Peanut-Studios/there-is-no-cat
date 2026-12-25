#!/usr/bin/env bash
# The switch for this game's itch.io page. One folder name decides:
#   itch/         builds of main upload to itch.io, and the studio PC applies the cover, embed size and store text
#   itch-paused/  nothing in this repo reaches itch.io
# Usage: tools/itch_page.sh on|off|status   then commit and push.
# Before "on": the page has to belong to this game again. If its address is not the repo name, set the ITCH_GAME repo variable.
set -euo pipefail
cd "$(dirname "$0")/.."
case "${1:-status}" in
  on)  [ -d itch ] || git mv itch-paused itch ;;
  off) [ -d itch-paused ] || git mv itch itch-paused ;;
  status) ;;
  *) echo "usage: tools/itch_page.sh on|off|status"; exit 1 ;;
esac
if [ -d itch-paused ]; then echo "itch.io: OFF"; else echo "itch.io: ON"; fi
