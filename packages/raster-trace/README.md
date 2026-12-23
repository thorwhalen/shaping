# raster-trace

From pixels to polygons, and from SVG to polygons, as pure functions over typed arrays. Runs in Node, in browsers and in Web Workers. No solid kernel, no schema library, no framework: the only dependencies are the two image decoders (`fast-png`, `jpeg-js`), used by `raster-trace/decode` alone; the main entry and `raster-trace/svg` load without them.

```ts
import { imageToMask, traceRings } from 'raster-trace';
import { decodeImage } from 'raster-trace/decode';

const image = await decodeImage(bytes, 'image/png', 768);          // RGBA pixels, longest side <= 768
const { mask } = imageToMask(image, { mode: 'auto', threshold: null, invert: false, color: '#000000', tolerance: 0.25, window: 31, offset: 5 });
const polygons = traceRings(mask, { grow: 0, smooth: 1.5, simplify: 0.6 });   // [{ outer, holes }], pixels, y up
```

Already have a mask (a segmentation output, say)? Skip the first two lines: a `Mask` is `{ width, height, data: Uint8Array }`, non-zero meaning foreground.

## What is in it

| Stage | Functions |
|---|---|
| decode (`raster-trace/decode`) | `decodeImage`, `sniffFormat`, `resizeImage` (PNG and JPEG anywhere; the browser's decoder for WebP and HEIC) |
| mask | `imageToMask` (alpha, Otsu luminance, key colour, adaptive), `otsuThreshold`, `luminance` |
| morphology | `labelComponents`, `componentStats` (area, bounding box, centroid and edge contact per component), `removeSmallComponents`, `fillHoles`, `distanceTransform`, `signedDistanceField`, `gaussianBlur`, `boxBlur` |
| trace | `traceRings` (mask to polygons: one contour extraction on one smoothed signed distance field, so grow, shrink and smooth are one dial), `marchingSquares`, `simplifyRing`, `nestRings`, `signedArea`, `polygonArea` |
| fill | `fillPolygon(mask, ringOrPolygon, { value, yUp })`: polygons back into pixels (pixel centres, even-odd), the inverse of `traceRings` |
| cluster | `clusterColors` (seeded k-means, to split a figure by colour) |
| width check | `thinFeatures(mask, minWidthPx)`: where is the shape thinner than a width? A printability overlay, **not** a skeleton or centreline extractor |
| width | `componentThickness(mask)`: the component statistics plus each one's typical stroke width |
| skeleton | `thinMask(mask)`: Zhang-Suen thinning to a one-pixel skeleton ; `skeletonGraph(skeleton, { minSpur })`: its nodes and polyline edges, with short branches pruned |
| SVG walk | `walkSvg(parseXml(text), (node, style) => …)`: every displayed element with its inherited transform and fill, `use` followed |
| SVG | `svgToParts`, `parseXml`, `parseTransform`, `parsePathData`, `PathBuilder`, `arcToCubics`, `shapeToPathData`, `ringsToPolygons`, `cssColor`, and the transform algebra (`composeTransform`, `applyTransform`, `IDENTITY_TRANSFORM`) |

Simplified contours can touch. `traceRings` does not union them (that needs a 2D boolean engine); run the result through whichever one you have.

## Reading SVG without a DOM

```ts
import { svgToParts, parseXml, parseTransform, parsePathData, PathBuilder } from 'raster-trace/svg';

const { units, frame, parts } = svgToParts(svgText);   // parts: [{ id, polygons, color }], y up
```

Walk the tree yourself when you need more than filled shapes (annotations, ids, attributes):

```ts
const svg = parseXml(svgText);                          // { name, attrs, children }
const matrix = parseTransform(node.attrs.transform);    // [a, b, c, d, e, f]
const builder = new PathBuilder(matrix, 0.01);          // or any object with moveTo / lineTo / cubicTo / close
parsePathData(node.attrs.d, builder);                   // relative commands, shorthand curves and arcs resolved
builder.subs;                                           // [{ points, closed }] in final coordinates
```

Supported: `path`, `rect`, `circle`, `ellipse`, `polygon`, `polyline`, `g`, `use`, nested transforms, `fill-rule`, view boxes and physical units. Not supported, with an error saying what to do: text (convert it to paths) and stroke-only shapes. Ignored: classes, gradients, clipping, masks.

## Install

From npm, once its first version is out: `npm install raster-trace`. From a sibling checkout (the package builds to `dist`; run `pnpm build` once in the shaping workspace):

```json
{ "dependencies": { "raster-trace": "file:../shaping/packages/raster-trace" } }
```

Either way you get the package and its two decoders (`fast-png`, `jpeg-js`, and their `fflate` and `iobuffer`): five packages in all. For a sibling checkout with npm, add `--install-links`, or npm links the folder and does not install its dependencies.

MIT licence. Dependencies: `fast-png` and its `iobuffer` and `fflate` (MIT), `jpeg-js` (BSD-3-Clause, with Apache-2.0 code in its decoder; keep its notices when you bundle). Part of the [shaping](https://github.com/thorwhalen/shaping) workspace, which uses it for its image, SVG and drawing sources.
