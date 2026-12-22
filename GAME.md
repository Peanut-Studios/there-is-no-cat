# There Is No Cat

**One sentence:** your cat did it, the owner is on the stairs, and you have a minute to paint the cat like the wallpaper.

z picked this from three pitches on 2026-12-22. It must stay a game about painting your cat to match the room.

## The loop (1 to 2 minutes)
1. **Place.** Drag the cat to a hiding place and choose a pose. The nerve number says how hard the place is to match. Hard places pay more.
2. **Paint.** Fill a few pots by clicking colours in the room, then paint the cat. A pot that is in use is locked (undo frees it), so choosing colours is the puzzle. The clock starts at the first dip.
3. **Hold your breath.** The owner comes in and looks around. When they look at the cat, hold; let go in between. A cat that is not held twitches, which makes every flaw count almost twice.
4. **Verdict.** "There is no cat", or a red crayon ring round the patch that gave the cat away, with the reason.

The best cat in every room **stays in hiding** and earns treats every minute (also for a while when the game is closed). Treats buy brushes, pots, poses, cats and more; new homes cost treats.

## Rules that keep it fair
- The owner compares the real pixels: painted cat against the room behind it, blurred to that owner's eyesight (`judge.js`). No dice.
- The verdict always shows the worst patch and why. "Through the owner's eyes" shows what they saw.
- Nerve is the same judge applied to the best single colour, so "hard to match" means just that.
- Caught twice or more in a room that is not done yet: the owner tires and lets a little more pass (`MERCY`). Scribbles still never pass.
- Settings can double the clock.

## Progress
- 30 rooms in 5 homes. Owners get stricter: Granny Pym (no glasses), Mr Bloom (looks twice), Professor Quill (changes glasses), Madame Oriel (long and close), Otto the night guard (torch, three rounds).
- 16 upgrades, 7 poses (each pays more), 8 cats with a perk each, up to 3 cats at once, 90 stars (+2% pay each).
- Ending: hide in the Grand Gallery. The cat called Nobody moves in.
- Pace: bots finish in 55 to 70 minutes. People will take longer.
- Room of the day: same room and same paint box for everyone, scored in points.
- Dare a friend: the painting is packed into the link. No server.

## Out of scope
Leaderboards, multiplayer, room editor, story scenes.
