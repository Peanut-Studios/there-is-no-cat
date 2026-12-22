// Paints a room from its data (roomdata.js) with the furniture box (items.js).
import { Gouache, light } from './gouache.js';
import { PATTERNS } from './patterns.js';
import { ITEMS } from './items.js';
import { ROOMS, W, H, DOOR } from './roomdata.js';

export { ROOMS, W, H, DOOR };

/** Paints a room, 1280 x 590 logical pixels, on ctx (already scaled). */
export function paintRoom(ctx, room, seed = 1) {
  const g = new Gouache(ctx, seed);
  const { wall, floor, fy } = room;
  g.rect(-20, -20, W + 40, fy + 30, wall.c[0], { inside: () => PATTERNS[wall.p](g, -20, -20, W + 40, fy + 40, wall.c, wall.s) });
  if (room.dado) { const d = room.dado; g.rect(-20, d.y, W + 40, fy - d.y + 6, d.c[0], { inside: () => PATTERNS[d.p](g, -20, d.y, W + 40, fy - d.y + 6, d.c, d.s) }); g.rect(-20, d.y - 8, W + 40, 12, d.rail || light(d.c[0], 0.4)); }
  g.rect(-20, fy, W + 40, H - fy + 30, floor.c[0], { inside: () => PATTERNS[floor.p](g, -20, fy, W + 40, H - fy + 30, floor.c, floor.s) });
  g.rect(-20, fy - 14, W + 40, 18, room.skirt || light(wall.c[0], 0.5));
  // the doorway: the dark inside is drawn live by scene.js
  const D = DOOR; const dc = room.door || '#6b3f2a';
  g.rect(D.x - 18, D.y - 20, D.w + 36, fy - D.y + 24, dc); g.rect(D.x, D.y, D.w, fy - D.y + 4, '#2a2036');
  for (const [k, x, y, o] of room.items) ITEMS[k](g, x, y, o);
}
