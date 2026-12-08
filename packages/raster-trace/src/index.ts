/**
 * `raster-trace`: from pixels to polygons, and from SVG to polygons, in plain typed arrays.
 *
 * ```ts
 * import { imageToMask, traceRings } from 'raster-trace';
 * import { decodeImage } from 'raster-trace/decode';
 * const image = await decodeImage(bytes, 'image/png', 768);
 * const { mask } = imageToMask(image, { mode: 'auto', threshold: null, invert: false, color: '#000000', tolerance: 0.25, window: 31, offset: 5 });
 * const polygons = traceRings(mask, { grow: 0, smooth: 1.5, simplify: 0.6 });
 * ```
 *
 * Pipeline: decode (`raster-trace/decode`) -> mask (threshold cascade) -> morphology (components, holes, distance field)
 * -> trace (marching squares on a smoothed signed distance field, simplified, holes nested).
 * `fillPolygon` goes the other way (polygons into a mask).
 * `svgToParts` and the SVG helpers read vector input without a DOM. Everything is a pure function
 * over typed arrays and plain objects: it runs in a Web Worker, in the browser and in Node, and it
 * has no solid kernel, no schema library and no framework. Only `raster-trace/decode` has
 * dependencies (`fast-png`, `jpeg-js`), and nothing else in the package imports it, so this entry
 * and `raster-trace/svg` load without them.
 */
export * from './types.js';
// Decoding has dependencies (`fast-png`, `jpeg-js`), so its functions are in `raster-trace/decode`; the types are here.
export type { ImageFormat, RGBAImage } from './decode.js';
export * from './mask.js';
export * from './morphology.js';
export * from './trace.js';
export * from './fill.js';
export * from './cluster.js';
export * from './thin.js';
export * from './skeleton.js';
export * from './graph.js';
export * from './svg.js';
