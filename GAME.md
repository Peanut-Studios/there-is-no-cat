# There Is No Cat

**One sentence:** your cat did it, the owner is on the stairs, and you have a minute to paint the cat like the wallpaper.

z picked this from three pitches on 2026-12-22. It must stay a game about painting your cat to match the room.

## The loop (1 to 2 minutes)
1. **Place.** Drag the cat to a hiding place and choose a pose. The nerve number says how much there is to paint. Hard places pay more. Bare walls are refused after the first room: the owner checks them first.
2. **Paint.** Fill a few pots by clicking colours in the room, then paint the cat. A pot in use can be dipped again, and then its colour changes on the cat too, so a hiding never has more colours than pots: choosing them is the puzzle. The clock starts at the first dip.
3. **Hold your breath.** The owner comes in and looks around. When they look at the cat, hold; let go in between. A cat that is not held twitches, which makes every flaw count almost twice.
4. **Verdict.** "There is no cat", or a red crayon ring round the patch that gave the cat away, with the reason and the colour that belongs there. "Fix it" keeps the place and the paint.

The best cat in every room **stays in hiding** and earns treats every minute (also for a while when the game is closed). Treats buy brushes, pots, poses, cats and more; new homes cost treats.

## Rules that keep it fair
- The owner compares the real pixels: painted cat against the room behind it, blurred to that owner's eyesight (`judge.js`). No dice.
- The comparison asks two things of every bit of the cat: is this colour near here in the room, and is the room's colour near here on the cat? So wobbly edges and thin slivers are forgiven, and a missing stripe, dot or mug never is.
- No place where one flat colour would do (`tooPlain`), so one dunk never clears a room after the kitchen.
- The game says what match is enough, with and without a held breath, before, during (mirror) and after.
- One cat seen gives all of them away. Being caught pays crumbs that shrink with the match, so it never beats painting.
- The same place again pays less (`SPOT`) until four other hidings in that room.
- The verdict always shows the worst patch and why. "Through the owner's eyes" shows what they saw.
- Nerve is the same judge applied to the best single colour, so "hard to match" means just that.
- Caught twice or more in a room that is not done yet: the owner tires and lets a little more pass (`MERCY`). Scribbles and flat colour still never pass.
- Settings can double the clock.

## Progress
- 30 rooms in 5 homes. Owners get stricter: Granny Pym (no glasses), Mr Bloom (looks twice), Professor Quill (changes glasses), Madame Oriel (long and close), Otto the night guard (torch, three rounds).
- 16 upgrades, 7 poses (each pays more), 8 cats with a perk each, up to 3 cats at once, 90 stars (+2% pay each).
- Ending: hide in the Grand Gallery. The cat called Nobody moves in.
- Pace: bots finish in 65 to 80 minutes. People will take longer. Cats in hiding earn about a tenth of a hiding a minute at first and a whole one near the end.
- Room of the day: same room and same paint box for everyone, scored in points.
- Find a cat: three strays a day (painted by the bot, the same all day) in rooms that are done. Five guesses, pays treats.
- Dare a friend: the painting is packed into the link. No server.

## Out of scope
Leaderboards, multiplayer, room editor, story scenes.
