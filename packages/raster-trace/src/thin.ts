/**
 * Widths: how thick each component is, and where a shape is thinner than a given width (the
 * printability overlay). The rest of this note is about the overlay.
 *
 * A morphological opening tested through the distance field. A pixel survives the opening when a
 * disc of radius `minWidth / 2` fits inside the shape and covers it; the regions that do not
 * survive are thinner than `minWidth`. Widths are measured to within one pixel. Sharp convex
 * corners are also flagged, as an opening always rounds them.
 */
import type { Mask } from './types.js';
import { componentStats, distanceTransform, type Labeling, type Region } from './morphology.js';

/** Distance of every pixel of `mask` to the nearest background pixel, the image border included. */
function depthOf(mask: Mask): (i: number) => number {
  const { width: w, height: h, data } = mask;
  const inside = distanceTransform(padWithBackground(data.map((v) => (v ? 0 : 1)), w, h), w + 2, h + 2);
  return (i) => inside[(Math.floor(i / w) + 1) * (w + 2) + (i % w) + 1];
}

/**
 * `componentStats` (8-connected) with each region's typical `thickness` in pixels: the median, over
 * the ridge of its distance field (its mid-line), of the width of the largest disc that fits there.
 * A horizontal or vertical stroke of odd width is exact, of even width one less; diagonal and
 * curved strokes give fractional values within about 1.5 pixels. Separates walls or pen strokes
 * from filled areas.
 */
export function componentThickness(mask: Mask): Labeling & { regions: (Region & { thickness: number })[] } {
  const { width: w, height: h } = mask;
  const stats = componentStats(mask, 8);
  const { labels } = stats;
  const depth = depthOf(mask);
  /** No neighbour is deeper: on the mid-line. Every component has at least its deepest pixel. */
  const onRidge = (i: number) => {
    const x = i % w;
    const y = Math.floor(i / w);
    const here = depth(i);
    for (let ny = Math.max(0, y - 1); ny <= Math.min(h - 1, y + 1); ny++) {
      for (let nx = Math.max(0, x - 1); nx <= Math.min(w - 1, x + 1); nx++) {
        if (depth(ny * w + nx) > here) return false;
      }
    }
    return true;
  };
  const widths: number[][] = stats.regions.map(() => []);
  labels.forEach((label, i) => {
    if (label && onRidge(i)) widths[label - 1].push(2 * depth(i) - 1);
  });
  const regions = stats.regions.map((region, k) => {
    const sorted = widths[k].sort((a, b) => a - b);
    return { ...region, thickness: sorted[Math.floor(sorted.length / 2)] };
  });
  return { ...stats, regions };
}

/** Regions of `mask` thinner than `minWidthPx` pixels, as a mask of the same size. */
export function thinFeatures(mask: Mask, minWidthPx: number): Mask {
  const { width: w, height: h, data } = mask;
  const out = new Uint8Array(w * h);
  if (minWidthPx <= 0) return { width: w, height: h, data: out };
  const radius = minWidthPx / 2;
  const depth = depthOf(mask);
  const core = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) core[y * w + x] = data[y * w + x] && depth(y * w + x) >= radius ? 1 : 0;
  const toCore = distanceTransform(core, w, h);
  for (let i = 0; i < out.length; i++) out[i] = data[i] && toCore[i] > radius ? 1 : 0;
  return { width: w, height: h, data: out };
}

/** Surround a feature map with a one-pixel frame of features (the outside counts as background). */
function padWithBackground(feature: Uint8Array, w: number, h: number): Uint8Array {
  const W = w + 2;
  const out = new Uint8Array(W * (h + 2)).fill(1);
  for (let y = 0; y < h; y++) out.set(feature.subarray(y * w, (y + 1) * w), (y + 1) * W + 1);
  return out;
}
