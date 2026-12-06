# ADR 0003 — The raster and SVG stages are their own package, `raster-trace`

**Context.** The stages that turn pixels or SVG into polygons (decode, mask, morphology, trace, cluster, the width check, and the DOM-free SVG reader) are pure functions over typed arrays, useful to anyone who vectorises a mask or reads an SVG: a floor-plan reader needs exactly these steps (issue #20). Installing shaping for them pulled about 71 transitive packages (manifold-3d, glTF tooling, native binaries). A fleet search found no other implementation of marching squares, thinning or SVG path parsing in JS/TS or Python, so this is an extraction, not a new component. Evidence: the prior-art record for this issue, rows R1–R14, cited below.

**Decision.**

1. **A workspace package `packages/raster-trace`**, built to `dist`, consumable as `file:../shaping/packages/raster-trace` (R14). Its only dependencies are the decoders, `fast-png` and `jpeg-js` (R12); `raster-trace/svg` loads without them, and a test pins both facts.
2. **The boundary is the kernel.** The package has no solid kernel, no zod, no `perfect-freehand` (R1, R2). Where shaping did a 2D union in the kernel, the package stops one step earlier and returns the un-unioned result: `traceRings` (shaping's `traceMask` adds the union) and `svgToParts` (shaping's `svgToFigure` unions each part). `figure.ts` and `drawing.ts` stay in shaping because they build `Figure`s with the kernel. This is the shape the earlier research recommended: a mask and a contour set as the interchange types, one seam per stage (R7).
3. **The interchange types move with it.** `Vec2`, `Ring`, `Polygon` and `Mask` are defined in `raster-trace`; shaping's `types.ts` re-exports them, so shaping's own imports do not change (R7, R13).
4. **No back-edge to the design schema.** `imageToMask` takes a plain `MaskParams` interface; shaping's zod-derived `PrepareParams` satisfies it structurally (R8).
5. **The SVG surface is wider than the three functions asked for** (R9, R10): `parseXml`, `parseTransform`, `parsePathData` (now over a `PathSink` interface, with `PathBuilder` exported as the flattening implementation), `arcToCubics`, `shapeToPathData`, `ringsToPolygons`, `cssColor`, the transform algebra (`composeTransform`, `applyTransform`, `IDENTITY_TRANSFORM`) and the `XmlNode` type. `parseTransform` keeps shaping's policy: it throws on a malformed or unknown transform.
6. **`thin.ts` is a width check, not a skeleton** (R3). The README says so. Skeleton and centreline extraction is new code, not part of this extraction; the design notes for it (distance-transform thickness, skeleton, spur pruning, snapping; licence verdicts on candidate libraries) are R4–R6 and belong to a follow-up issue.
7. **shaping's `imaging/index.ts` re-exports the package**, so `shaping/imaging`, its tests and the app are unchanged (R13).

**Seams.** None added: the package is one concern with the kernel dependency removed by construction. Surface: library only. Not seams: the file layout, the `./svg` and `./decode` subpath exports.

**Consequences.** shaping now depends on `raster-trace` (`workspace:*`, rewritten to a version range when published), so `raster-trace` must be on npm before the next shaping release; CI refuses to publish shaping until it is. Root `build` and `typecheck` build `raster-trace` first; shaping's tests read it from source through a vitest alias, so they need no build.

Status: accepted, 2026-12-06.
