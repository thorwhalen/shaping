/**
 * From an SVG document to a `Figure`. The reading (XML, transforms, paths, fills) is
 * `svgToParts` in `raster-trace`; this adds the kernel union of each part's overlapping shapes.
 */
import { svgToParts } from 'raster-trace';
import type { SvgSource } from '../design.js';
import type { Kernel } from '../kernel/types.js';
import type { Figure } from '../types.js';
import type { ImagingContext } from './figure.js';

/** Parse an SVG document into a figure (y up). Throws a helpful error for text and for stroke-only artwork. */
export function svgToFigure(svgText: string, ctx: ImagingContext): Figure {
  const { units, frame, parts } = svgToParts(svgText);
  const union = (kernel: Kernel, polygons: Figure['parts'][number]['polygons']) => kernel.scope(() => kernel.polygons(kernel.region(polygons)));
  return { units, ...(frame ? { frame } : {}), parts: parts.map((p) => ({ id: p.id, polygons: union(ctx.kernel, p.polygons), color: p.color })) };
}

/** Adapter for the `svg` slot of `SourceResolvers`. */
export const svgSourceToFigure = (source: SvgSource, ctx: ImagingContext): Figure => svgToFigure(source.svg, ctx);
