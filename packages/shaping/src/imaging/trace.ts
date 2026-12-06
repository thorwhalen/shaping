/**
 * The kernel half of tracing: `raster-trace` extracts contours (`traceRings`), and this finishes
 * them with a 2D union in the kernel, because simplified contours can touch.
 */
import { traceRings, type TraceOptions } from 'raster-trace';
import type { Kernel } from '../kernel/types.js';
import type { Mask, Polygon } from '../types.js';

/** Trace a mask into clean polygons: contours, simplification, nesting, then a 2D union in the kernel. */
export function traceMask(mask: Mask, opts: TraceOptions, kernel: Kernel): Polygon[] {
  const polygons = traceRings(mask, opts);
  if (polygons.length === 0) return [];
  return kernel.scope(() => kernel.polygons(kernel.region(polygons)));
}
