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
