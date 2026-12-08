/**
 * Thinning: a thick shape down to a one-pixel-wide skeleton, the first step of finding centrelines
 * (of walls, of pen strokes). Zhang and Suen, "A fast parallel algorithm for thinning digital
 * patterns", Communications of the ACM 27(3), 1984, with the correction of Lu and Wang (1986):
 * a pixel needs at least three neighbours to be peeled, so diagonal strokes are not eaten away.
 */
import type { Mask } from './types.js';

/** Neighbour offsets as [dx, dy], clockwise from north: P2..P9 in the paper. */
const RING: ReadonlyArray<readonly [number, number]> = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];

/**
 * A new mask holding the skeleton of `mask` (1 on the skeleton, 0 elsewhere). Each pass peels
 * boundary pixels whose removal keeps the shape connected, until none can go. Diagonal strokes
 * can stay two pixels wide. A blob the parallel peel would erase whole (a disc or square that
 * shrinks to a 2 x 2 core, whose four pixels all go in one step) keeps its last-peeled pixel,
 * so every component of `mask` has at least one skeleton pixel.
 */
export function thinMask(mask: Mask): Mask {
  const { width: w, height: h } = mask;
  const data = Uint8Array.from(mask.data, (v) => (v ? 1 : 0));
  const at = (x: number, y: number) => (x >= 0 && y >= 0 && x < w && y < h ? data[y * w + x] : 0);
  const p = new Array<number>(RING.length);

  const removable = (x: number, y: number, step: 0 | 1) => {
    let count = 0;
    for (let i = 0; i < RING.length; i++) count += p[i] = at(x + RING[i][0], y + RING[i][1]);
    if (count < 3 || count > 6) return false;
    let crossings = 0;
    for (let i = 0; i < RING.length; i++) if (!p[i] && p[(i + 1) % RING.length]) crossings++;
    if (crossings !== 1) return false;
    const [north, , east, , south, , west] = p;
    return step === 0 ? !(north && east && south) && !(east && south && west) : !(north && east && west) && !(north && south && west);
  };

  // A pixel that cannot go in a step cannot until a neighbour goes, so after the first look only the
  // neighbours of removed pixels are looked at again (one queue per step). Flags and plain arrays,
  // not Sets: a Set holds at most 2^24 entries, fewer than the pixels of a large scan.
  const queued = [new Uint8Array(w * h), new Uint8Array(w * h)];
  const queues: number[][] = [[], []];
  const enqueue = (n: number) => {
    for (const step of [0, 1] as const) {
      if (queued[step][n]) continue;
      queued[step][n] = 1;
      queues[step].push(n);
    }
  };
  for (let i = 0; i < data.length; i++) if (data[i]) enqueue(i);
  /** When each pixel was peeled (0 = never), to give back the last one of a blob erased whole. */
  const peeledAt = new Uint32Array(w * h);
  let round = 0;
  while (queues[0].length || queues[1].length) {
    for (const step of [0, 1] as const) {
      round++;
      const look = queues[step];
      queues[step] = [];
      for (const i of look) queued[step][i] = 0;
      // Decide for every pixel before removing any: the algorithm is parallel.
      const peel: number[] = [];
      for (const i of look) if (data[i] && removable(i % w, Math.floor(i / w), step)) peel.push(i);
      for (const i of peel) {
        data[i] = 0;
        peeledAt[i] = round;
      }
      for (const i of peel) {
        const x = i % w;
        const y = Math.floor(i / w);
        for (const [dx, dy] of RING) if (at(x + dx, y + dy)) enqueue((y + dy) * w + x + dx);
      }
    }
  }
  keepOnePerComponent(mask, data, peeledAt, w, h);
  return { width: w, height: h, data };
}

/** Give back the last-peeled pixel of every 8-connected component of `mask` left with none. */
function keepOnePerComponent(mask: Mask, data: Uint8Array, peeledAt: Uint32Array, w: number, h: number) {
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  for (let start = 0; start < data.length; start++) {
    if (seen[start] || !mask.data[start]) continue;
    let kept = false;
    let last = start;
    seen[start] = 1;
    stack.push(start);
    while (stack.length) {
      const i = stack.pop()!;
      if (data[i]) kept = true;
      else if (peeledAt[i] > peeledAt[last]) last = i;
      const x = i % w;
      const y = Math.floor(i / w);
      for (const [dx, dy] of RING) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const n = ny * w + nx;
        if (!seen[n] && mask.data[n]) {
          seen[n] = 1;
          stack.push(n);
        }
      }
    }
    if (!kept) data[last] = 1;
  }
}
