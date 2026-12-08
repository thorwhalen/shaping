import { describe, expect, it } from 'vitest';
import { componentThickness, emptyMask, fillPolygon, type Ring } from '../index.js';

const rect = (x0: number, y0: number, x1: number, y1: number): Ring => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

describe('componentThickness', () => {
  it('measures strokes of different widths, and one on the border', () => {
    const mask = emptyMask(80, 80);
    for (const ring of [rect(0, 0, 70, 3), rect(5, 10, 70, 17), rect(5, 25, 75, 55), rect(5, 62, 70, 66), rect(76, 76, 78, 78)]) {
      fillPolygon(mask, ring, { yUp: false });
    }
    const { regions } = componentThickness(mask);
    expect(regions.map((r) => r.thickness)).toEqual([3, 7, expect.any(Number), 3, 1]);
    expect(regions[2].thickness).toBeGreaterThanOrEqual(29);
    expect(regions[2].thickness).toBeLessThanOrEqual(31);
    expect(regions[0].area).toBe(210);
  });

  it.each([3, 7, 11])('is close for a diagonal stroke and a ring of width %i', (width) => {
    const d = width / Math.SQRT2;
    const diagonal = fillPolygon(emptyMask(120, 120), [[10, 10 + d], [10 + d, 10], [100 + d, 100], [100, 100 + d]], { yUp: false });
    const circle = (r: number): Ring => Array.from({ length: 200 }, (_, i) => [60 + r * Math.cos((i / 200) * 2 * Math.PI), 60 + r * Math.sin((i / 200) * 2 * Math.PI)]);
    const ring = fillPolygon(emptyMask(120, 120), { outer: circle(40 + width / 2), holes: [circle(40 - width / 2)] }, { yUp: false });
    for (const mask of [diagonal, ring]) {
      const [region] = componentThickness(mask).regions;
      expect(Math.abs(region.thickness - width)).toBeLessThanOrEqual(1.5);
    }
  });

  it('is quick on a large filled shape', () => {
    const solid = fillPolygon(emptyMask(1000, 1000), rect(5, 5, 995, 995), { yUp: false });
    const started = Date.now();
    expect(componentThickness(solid).regions[0].thickness).toBeGreaterThan(950);
    expect(Date.now() - started).toBeLessThan(1200);
  });

  it('returns nothing for an empty mask', () => {
    expect(componentThickness(emptyMask(5, 5)).regions).toEqual([]);
  });
});
