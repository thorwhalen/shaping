import { describe, expect, it } from 'vitest';
import {
  IDENTITY_TRANSFORM,
  PathBuilder,
  applyTransform,
  composeTransform,
  cssColor,
  imageToMask,
  labelComponents,
  maskArea,
  nestRings,
  parsePathData,
  parseTransform,
  parseXml,
  polygonArea,
  signedDistanceField,
  svgToParts,
  thinFeatures,
  traceRings,
  type Mask,
  type MaskParams,
  type RGBAImage,
} from '../index.js';

const TRACE = { grow: 0, smooth: 1, simplify: 0.5 };
const MASK_PARAMS: MaskParams = { mode: 'auto', threshold: null, invert: false, color: '#000000', tolerance: 0.25, window: 31, offset: 5 };

/** A mask from a per-pixel predicate. */
function mask(width: number, height: number, inside: (x: number, y: number) => boolean): Mask {
  const data = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data[y * width + x] = inside(x + 0.5, y + 0.5) ? 1 : 0;
  return { width, height, data };
}

const area = (polygons: ReturnType<typeof traceRings>) => polygons.reduce((s, p) => s + polygonArea(p), 0);

describe('mask to polygons', () => {
  it('traces a wall-like bar to its area, y up', () => {
    const bar = mask(80, 40, (x, y) => x > 10 && x < 70 && y > 15 && y < 25);
    const polygons = traceRings(bar, TRACE);
    expect(polygons).toHaveLength(1);
    expect(area(polygons)).toBeGreaterThan(0.9 * maskArea(bar));
    expect(area(polygons)).toBeLessThan(1.1 * maskArea(bar));
    for (const [, y] of polygons[0].outer) expect(y).toBeGreaterThan(40 - 25 - 1); // row 15..25 from the top is y 15..25 from the bottom
  });

  it('nests a room outline around its hole and keeps two rooms apart', () => {
    const rooms = mask(100, 50, (x, y) => (x > 5 && x < 45 && y > 5 && y < 45 && !(x > 15 && x < 35 && y > 15 && y < 35)) || (x > 60 && x < 90 && y > 10 && y < 40));
    const polygons = traceRings(rooms, TRACE);
    expect(polygons).toHaveLength(2);
    expect(polygons.map((p) => p.holes.length).sort()).toEqual([0, 1]);
    expect(labelComponents(rooms).count).toBe(2);
  });

  it('grows and shrinks with one dial', () => {
    const disc = mask(60, 60, (x, y) => Math.hypot(x - 30, y - 30) < 12);
    const base = area(traceRings(disc, TRACE));
    expect(area(traceRings(disc, { ...TRACE, grow: 3 }))).toBeGreaterThan(base * 1.3);
    expect(area(traceRings(disc, { ...TRACE, grow: -3 }))).toBeLessThan(base * 0.7);
  });

  it('measures the distance to the edge and flags thin features', () => {
    const bar = mask(60, 30, (x, y) => x > 5 && x < 55 && y > 12 && y < 18);
    const field = signedDistanceField(bar);
    expect(Math.max(...field)).toBeGreaterThan(2);
    expect(maskArea(thinFeatures(bar, 10))).toBeGreaterThan(0.9 * maskArea(bar));
    expect(maskArea(thinFeatures(bar, 3))).toBe(0);
  });

  it('thresholds an image by alpha, and by luminance at Otsu', () => {
    const image = (f: (x: number, y: number) => number[]): RGBAImage => {
      const data = new Uint8ClampedArray(20 * 20 * 4);
      for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) data.set(f(x, y), (y * 20 + x) * 4);
      return { width: 20, height: 20, data };
    };
    const dark = image((x) => (x < 10 ? [20, 20, 20, 255] : [240, 240, 240, 255]));
    const darkCount = imageToMask(dark, MASK_PARAMS).mask.data.reduce((a, b) => a + b, 0);
    expect(darkCount).toBeGreaterThan(160); // the slight blur before Otsu softens the edge
    expect(darkCount).toBeLessThanOrEqual(200);
    const alpha = image((x) => [0, 0, 0, x < 10 ? 255 : 0]);
    expect(imageToMask(alpha, MASK_PARAMS).mask.data.reduce((a, b) => a + b, 0)).toBe(200);
  });

  it('nests rings by containment', () => {
    const square = (a: number, b: number): [number, number][] => [[a, a], [b, a], [b, b], [a, b]];
    const polygons = nestRings([square(0, 10), [...square(3, 7)].reverse()]);
    expect(polygons).toHaveLength(1);
    expect(polygons[0].holes).toHaveLength(1);
  });
});

describe('SVG helpers', () => {
  it('parses an XML tree down to attributes', () => {
    const svg = parseXml('<?xml version="1.0"?><svg viewBox="0 0 10 10"><g id="a"><path d="M0 0L1 1"/></g></svg>');
    expect(svg.name).toBe('svg');
    expect(svg.children[0].attrs.id).toBe('a');
    expect(() => parseXml('<html/>')).toThrow(/Not an SVG/);
  });

  it('parses and composes transforms', () => {
    expect(parseTransform('translate(10 5) scale(2)')).toEqual([2, 0, 0, 2, 10, 5]);
    const turned = applyTransform(parseTransform('rotate(90)'), [1, 0]);
    expect(turned[0]).toBeCloseTo(0);
    expect(turned[1]).toBeCloseTo(1);
    expect(composeTransform(IDENTITY_TRANSFORM, [1, 0, 0, 1, 3, 4])).toEqual([1, 0, 0, 1, 3, 4]);
    expect(() => parseTransform('matrix(1 2 3)')).toThrow(/6 numbers/);
    expect(() => parseTransform('wobble(1)')).toThrow(/Unknown/);
  });

  it('feeds path data, with relative commands and arcs, to a builder', () => {
    const builder = new PathBuilder(IDENTITY_TRANSFORM, 0.01);
    parsePathData('M 0 0 h 10 v 10 H 0 z M 20 0 a 5 5 0 1 1 10 0 a 5 5 0 1 1 -10 0 z', builder);
    expect(builder.subs).toHaveLength(2);
    expect(builder.subs[0].points).toEqual([[0, 0], [10, 0], [10, 10], [0, 10]]);
    expect(builder.subs[0].closed).toBe(true);
    const circle = builder.subs[1].points;
    for (const [x, y] of circle) expect(Math.hypot(x - 25, y)).toBeCloseTo(5, 1);
  });

  it('accepts any sink, so a reader can collect segments itself', () => {
    const calls: string[] = [];
    parsePathData('M1 2 L3 4 Z', { moveTo: () => calls.push('m'), lineTo: () => calls.push('l'), cubicTo: () => calls.push('c'), close: () => calls.push('z') });
    expect(calls).toEqual(['m', 'l', 'z']);
  });

  it('normalises colours', () => {
    expect(cssColor('red')).toBe('#ff0000');
    expect(cssColor('#0f0')).toBe('#00ff00');
    expect(cssColor('rgb(0, 0, 255)')).toBe('#0000ff');
    expect(cssColor('url(#g)')).toBeUndefined();
  });

  it('reads a whole document into parts of polygons, y up, with the view box as frame', () => {
    const { units, frame, parts } = svgToParts(
      '<svg xmlns="http://www.w3.org/2000/svg" width="20mm" height="10mm" viewBox="0 0 20 10"><g id="room" transform="translate(2 1)"><rect width="6" height="4" fill="#336699"/></g><path fill="none" d="M0 0L5 5"/></svg>',
    );
    expect(units).toBe('mm');
    expect(frame).toEqual({ min: [0, 0], max: [20, 10] });
    expect(parts).toHaveLength(1);
    expect(parts[0].id).toBe('room');
    expect(parts[0].color).toBe('#336699');
    const xs = parts[0].polygons[0].outer.map((p) => p[0]);
    const ys = parts[0].polygons[0].outer.map((p) => p[1]);
    expect([Math.min(...xs), Math.max(...xs)]).toEqual([2, 8]);
    expect([Math.min(...ys), Math.max(...ys)]).toEqual([5, 9]); // y flipped: rows 1..5 from the top
  });

  it('shares no mutable transform between calls', () => {
    expect(Object.isFrozen(IDENTITY_TRANSFORM)).toBe(true);
    expect(() => (parseTransform('') as unknown as number[]).push(1)).toThrow();
  });

  it('gives every part a distinct id, even when an element id looks generated', () => {
    const { parts } = svgToParts('<svg><rect id="s2" width="1" height="1"/><rect width="2" height="2"/><rect id="s2" width="3" height="3"/></svg>');
    expect(new Set(parts.map((p) => p.id)).size).toBe(3);
    expect(parts[0].id).toBe('s2');
  });

  it('refuses text and stroke-only artwork with advice', () => {
    expect(() => svgToParts('<svg><text>a</text></svg>')).toThrow(/convert it to paths/);
    expect(() => svgToParts('<svg><path fill="none" stroke="#000" d="M0 0L5 5"/></svg>')).toThrow(/no filled shapes/);
  });
});
