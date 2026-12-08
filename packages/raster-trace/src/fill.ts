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
 */
export function fillPolygon(mask: Mask, shape: Ring | Polygon, { value = 1, yUp = true }: FillOptions = {}): Mask {
  const { width: w, height: h, data } = mask;
  const rings = Array.isArray(shape) ? [shape] : [shape.outer, ...shape.holes];
  for (let row = 0; row < h; row++) {
    const cy = yUp ? h - row - 0.5 : row + 0.5;
    const xs: number[] = [];
    for (const ring of rings) {
      for (let i = 0; i < ring.length; i++) {
        const [ax, ay] = ring[i];
        const [bx, by] = ring[(i + 1) % ring.length];
        // Half-open in y, so a vertex shared by two edges is counted once.
        if ((ay <= cy && by > cy) || (by <= cy && ay > cy)) xs.push(ax + ((cy - ay) / (by - ay)) * (bx - ax));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      // Half-open in x too: a centre exactly on the right edge is outside, so abutting shapes never overlap.
      const from = Math.max(0, Math.ceil(xs[k] - 0.5));
      const to = Math.min(w, Math.ceil(xs[k + 1] - 0.5));
      if (to > from) data.fill(value, row * w + from, row * w + to);
    }
  }
  return mask;
}
