/**
 * Thinning: a thick shape down to a one-pixel-wide skeleton, the first step of finding centrelines
 * (of walls, of pen strokes). Zhang and Suen, "A fast parallel algorithm for thinning digital
 * patterns", Communications of the ACM 27(3), 1984.
 */
import type { Mask } from './types.js';

/** Neighbour offsets as [dx, dy], clockwise from north: P2..P9 in the paper. */
const RING: ReadonlyArray<readonly [number, number]> = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];

/**
 * A new mask holding the skeleton of `mask` (1 on the skeleton, 0 elsewhere). Each pass peels
 * boundary pixels whose removal keeps the shape connected, until none can go. As with any
 * Zhang-Suen thinning, a few very small blobs (a 2 x 2 square) vanish entirely, and diagonal
 * strokes can stay two pixels wide in places.
 */
export function thinMask(mask: Mask): Mask {
  const { width: w, height: h } = mask;
  const data = Uint8Array.from(mask.data, (v) => (v ? 1 : 0));
  const at = (x: number, y: number) => (x >= 0 && y >= 0 && x < w && y < h ? data[y * w + x] : 0);
  const p = new Array<number>(RING.length);

  const removable = (x: number, y: number, step: 0 | 1) => {
    let count = 0;
    for (let i = 0; i < RING.length; i++) count += p[i] = at(x + RING[i][0], y + RING[i][1]);
    if (count < 2 || count > 6) return false;
    let crossings = 0;
    for (let i = 0; i < RING.length; i++) if (!p[i] && p[(i + 1) % RING.length]) crossings++;
    if (crossings !== 1) return false;
    const [north, , east, , south, , west] = p;
    return step === 0 ? !(north && east && south) && !(east && south && west) : !(north && east && west) && !(north && south && west);
  };

  let candidates: number[] = [];
  for (let i = 0; i < data.length; i++) if (data[i]) candidates.push(i);
  for (let changed = true; changed; ) {
    changed = false;
    for (const step of [0, 1] as const) {
      // Decide for every pixel before removing any: the algorithm is parallel.
      const peel = candidates.filter((i) => removable(i % w, Math.floor(i / w), step));
      for (const i of peel) data[i] = 0;
      if (peel.length) {
        changed = true;
        candidates = candidates.filter((i) => data[i]);
      }
    }
  }
  return { width: w, height: h, data };
}
