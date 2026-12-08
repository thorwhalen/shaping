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

  it('returns nothing for an empty mask', () => {
    expect(componentThickness(emptyMask(5, 5)).regions).toEqual([]);
  });
});
