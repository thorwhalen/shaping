/**
 * The plain data every stage of this package reads and writes: points, rings, polygons and masks.
 *
 * Everything is JSON or typed arrays, so it crosses a worker boundary and runs in Node and in the
 * browser unchanged. Coordinates of a traced shape have y pointing up; a mask's row 0 is its top row.
 */

/** A point in the plane, `[x, y]`, with y pointing up (mathematical orientation). */
export type Vec2 = [number, number];

/** A closed ring of points. The closing edge is implicit: the last point is not repeated. */
export type Ring = Vec2[];

/** An outer ring plus the rings of its holes. Outer rings are counter-clockwise, holes clockwise. */
export interface Polygon {
  outer: Ring;
  holes: Ring[];
}

/** A bitonal image: one byte per pixel, non-zero means foreground. Row 0 is the top row. */
export interface Mask {
  width: number;
  height: number;
  data: Uint8Array;
}
