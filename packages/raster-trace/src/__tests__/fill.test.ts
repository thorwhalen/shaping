import { describe, expect, it } from 'vitest';
import { componentStats, emptyMask, fillPolygon, maskArea, polygonArea, traceRings, type Ring } from '../index.js';

const square = (x0: number, y0: number, side: number): Ring => [[x0, y0], [x0 + side, y0], [x0 + side, y0 + side], [x0, y0 + side]];

describe('fillPolygon', () => {
  it('fills a square by pixel centres, and tracing it gives the square back', () => {
    const mask = fillPolygon(emptyMask(40, 30), square(5, 3, 20));
    expect(maskArea(mask)).toBe(400);
    const [polygon] = traceRings(mask, { grow: 0, smooth: 0, simplify: 0.5 });
    expect(Math.abs(polygonArea(polygon) - 400)).toBeLessThan(25); // the tracer rounds the corners
    const ys = polygon.outer.map((p) => p[1]);
    expect(Math.min(...ys)).toBeCloseTo(3, 0);
    expect(Math.max(...ys)).toBeCloseTo(23, 0);
  });

  it('leaves holes empty, clips to the mask, and can erase', () => {
    const mask = fillPolygon(emptyMask(20, 20), { outer: square(-5, -5, 30), holes: [square(5, 5, 4)] });
    expect(maskArea(mask)).toBe(400 - 16);
    fillPolygon(mask, square(0, 0, 20), { value: 0 });
    expect(maskArea(mask)).toBe(0);
  });

  it('reads image coordinates with yUp: false', () => {
    const mask = fillPolygon(emptyMask(4, 4), square(0, 0, 1), { yUp: false });
    expect(mask.data[0]).toBe(1);
    expect(fillPolygon(emptyMask(4, 4), square(0, 0, 1)).data[12]).toBe(1);
  });

  it('abutting shapes cover each pixel once, even with edges on pixel centres', () => {
    const left = fillPolygon(emptyMask(6, 2), square(0.5, 0, 2));
    const right = fillPolygon(emptyMask(6, 2), square(2.5, 0, 2));
    expect(left.data.every((v, i) => !(v && right.data[i]))).toBe(true);
    expect(maskArea(left) + maskArea(right)).toBe(8);
  });
});

describe('fillPolygon, hard cases', () => {
  it.each([
    [[3.3, 24.7], [8.8, 31.7]],
    [[0.3, 14.1], [13.1, 27.7]],
  ] as [number, number][][])('splits a slanted shared edge exactly (%j to %j)', (a, b) => {
    for (const yUp of [true, false]) {
      const left = fillPolygon(emptyMask(40, 40), [a, b, [0, b[1]], [0, a[1]]], { yUp });
      const right = fillPolygon(emptyMask(40, 40), [b, a, [30, a[1]], [30, b[1]]], { yUp });
      const both = fillPolygon(emptyMask(40, 40), [[0, a[1]], [30, a[1]], [30, b[1]], [0, b[1]]], { yUp });
      expect(Array.from(left.data, (v, i) => v + right.data[i])).toEqual(Array.from(both.data));
    }
  });

  it('gets back exactly the pixels it was traced from', () => {
    let seed = 7;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    for (let n = 0; n < 40; n++) {
      const mask = emptyMask(12, 9);
      for (let i = 0; i < mask.data.length; i++) mask.data[i] = random() < 0.5 ? 1 : 0;
      // All rings at once under even-odd, so an island inside a hole stays.
      const rings = traceRings(mask, { grow: 0, smooth: 0, simplify: 0 }).flatMap((p) => [p.outer, ...p.holes]);
      const back = fillPolygon(emptyMask(12, 9), { outer: rings[0], holes: rings.slice(1) });
      expect(Array.from(back.data)).toEqual(Array.from(mask.data));
    }
  });

  it('refuses points that are not finite and values that are not bytes', () => {
    expect(() => fillPolygon(emptyMask(4, 4), [[0, 0], [Number.NaN, 2], [3, 3]])).toThrow(/ring 0, point 1/);
    expect(() => fillPolygon(emptyMask(4, 4), square(0, 0, 2), { value: 256 })).toThrow(/byte/);
  });
});

describe('componentStats', () => {
  it('measures two components, one on the edge', () => {
    const mask = fillPolygon(emptyMask(20, 10), square(0, 0, 3), { yUp: false });
    fillPolygon(mask, square(10, 4, 4), { yUp: false });
    const { regions, count, labels } = componentStats(mask);
    expect(count).toBe(2);
    expect(labels).toHaveLength(200);
    expect(regions[0]).toEqual({ label: 1, area: 9, bbox: { x0: 0, y0: 0, x1: 2, y1: 2 }, centroid: [expect.closeTo(1.5), expect.closeTo(1.5)], touchesEdge: true });
    expect(regions[1]).toEqual({ label: 2, area: 16, bbox: { x0: 10, y0: 4, x1: 13, y1: 7 }, centroid: [expect.closeTo(12), expect.closeTo(6)], touchesEdge: false });
  });

  it('is empty for an empty mask', () => {
    expect(componentStats(emptyMask(3, 3)).regions).toEqual([]);
  });
});
