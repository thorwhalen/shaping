/**
 * Polygons back into pixels: the inverse of `traceRings`, for drawing ground-truth masks from
 * vector annotations and scoring a segmentation against them.
 */
import type { Mask, Polygon, Ring } from './types.js';

export interface FillOptions {
  /** The byte written to covered pixels; 0 erases. */
  value?: number;
  /**
   * Whether the points have y pointing up, as `traceRings` returns them (the default). Pass `false`
   * for image coordinates (y counted down from the top row).
   */
  yUp?: boolean;
}

/**
 * Paint a ring, or a polygon with its holes, into `mask`, and return that same mask (it is changed
 * in place, so several shapes can be painted into one). A pixel is covered when its centre is
 * inside by the even-odd rule; parts outside the mask are ignored.
 *
 * Mind the default `yUp: true`: it flips about the height of this mask, so image coordinates need
 * `yUp: false`.
 */
export function fillPolygon(mask: Mask, shape: Ring | Polygon, { value = 1, yUp = true }: FillOptions = {}): Mask {
  const { width: w, height: h, data } = mask;
  if (!Number.isInteger(value) || value < 0 || value > 255) throw new RangeError(`fillPolygon: value must be a byte (0-255), not ${value}`);
  const rings = Array.isArray(shape) ? [shape] : [shape.outer, ...(shape.holes ?? [])];

  // Each edge once, lower end first: two shapes sharing an edge then compute the very same crossing
  // whichever way each walks it, so they neither overlap nor leave a gap.
  const edges: { from: number; to: number; x: number; y: number; slope: number }[] = [];
  rings.forEach((ring, r) => {
    for (let i = 0; i < ring.length; i++) {
      let [ax, ay] = ring[i];
      let [bx, by] = ring[(i + 1) % ring.length];
      if (!Number.isFinite(ax) || !Number.isFinite(ay)) throw new RangeError(`fillPolygon: ring ${r}, point ${i} is not finite: [${ax}, ${ay}]`);
      if (ay === by) continue;
      if (ay > by) [ax, ay, bx, by] = [bx, by, ax, ay];
      // The rows whose centre lies in [ay, by): half-open, so a shared vertex is counted once.
      const from = Math.max(0, yUp ? Math.floor(h - 0.5 - by) + 1 : Math.ceil(ay - 0.5));
      const to = Math.min(h, yUp ? Math.floor(h - 0.5 - ay) + 1 : Math.ceil(by - 0.5));
      if (to > from) edges.push({ from, to, x: ax, y: ay, slope: (bx - ax) / (by - ay) });
    }
  });
  edges.sort((a, b) => a.from - b.from);

  let next = 0;
  let active: typeof edges = [];
  const xs: number[] = [];
  for (let row = edges[0]?.from ?? h; row < h && (next < edges.length || active.length > 0); row++) {
    while (next < edges.length && edges[next].from <= row) active.push(edges[next++]);
    active = active.filter((e) => e.to > row);
    const cy = yUp ? h - row - 0.5 : row + 0.5;
    xs.length = 0;
    for (const e of active) xs.push(e.x + (cy - e.y) * e.slope);
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      // Half-open in x too: a centre exactly on the right edge is outside.
      const from = Math.max(0, Math.ceil(xs[k] - 0.5));
      const to = Math.min(w, Math.ceil(xs[k + 1] - 0.5));
      if (to > from) data.fill(value, row * w + from, row * w + to);
    }
  }
  return mask;
}
