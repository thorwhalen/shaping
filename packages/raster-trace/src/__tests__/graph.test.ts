import { describe, expect, it } from 'vitest';
import { emptyMask, fillPolygon, skeletonGraph, thinMask, type Mask, type Ring } from '../index.js';

/** A mask drawn as text: '#' is on. */
const draw = (...rows: string[]): Mask => ({
  width: rows[0].length,
  height: rows.length,
  data: Uint8Array.from(rows.join(''), (c) => (c === '#' ? 1 : 0)),
});
const rect = (x0: number, y0: number, x1: number, y1: number): Ring => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

describe('skeletonGraph', () => {
  it('reads a straight line and a staircase as one edge each', () => {
    const line = skeletonGraph(draw('.....', '.###.', '.....'), { yUp: false });
    expect(line.nodes).toEqual([[1.5, 1.5], [3.5, 1.5]]);
    expect(line.edges).toMatchObject([{ from: 0, to: 1, length: 2 }]);
    const stairs = skeletonGraph(draw('##....', '.##...', '..##..'));
    expect([stairs.nodes.length, stairs.edges.length]).toEqual([2, 1]);
    expect(stairs.nodes[0][1]).toBe(2.5);
  });

  it('finds a junction, and prunes only branches shorter than minSpur', () => {
    const comb = draw('.....#.......', '.....#.......', '#############', '.............');
    const full = skeletonGraph(comb);
    expect([full.nodes.length, full.edges.length]).toEqual([4, 3]);
    const pruned = skeletonGraph(comb, { minSpur: 4 });
    expect([pruned.nodes.length, pruned.edges.length]).toEqual([2, 1]);
    expect(pruned.edges[0].length).toBeCloseTo(12, 0);
  });

  it('keeps a whole stroke when every branch of a fork is short', () => {
    const fork = draw('#...#', '.#.#.', '..#..', '..#..');
    const graph = skeletonGraph(fork, { minSpur: 50 });
    expect([graph.nodes.length, graph.edges.length]).toEqual([2, 1]);
  });

  it('gives a closed loop one node, and keeps an isolated pixel', () => {
    const graph = skeletonGraph(draw('####..', '#..#..', '#..#.#', '####..'));
    expect(graph.nodes.length).toBe(2);
    expect(graph.edges.length).toBe(1);
    expect(graph.edges[0].from).toBe(graph.edges[0].to);
    expect(graph.edges[0].points.length).toBeGreaterThanOrEqual(12);
  });

  it('turns thinned crossing walls into four arms', () => {
    const plus = emptyMask(80, 80);
    fillPolygon(plus, rect(5, 36, 75, 43), { yUp: false });
    fillPolygon(plus, rect(36, 5, 43, 75), { yUp: false });
    const graph = skeletonGraph(thinMask(plus), { minSpur: 8 });
    expect(graph.edges.length).toBe(4);
    expect(graph.nodes.length).toBe(5);
    for (const edge of graph.edges) expect(edge.length).toBeGreaterThan(25);
  });

  it('keeps the loop of a ring made only of junction pixels', () => {
    const plus = draw('...#...', '...#...', '...#...', '###.###', '...#...', '...#...', '...#...');
    const graph = skeletonGraph(plus);
    expect(graph.edges.length - graph.nodes.length + 1).toBe(1);
  });

  it('joins pieces in order, and treats a minSpur that is not a number as no pruning', () => {
    const comb = draw('..#..#..', '..#..#..', '########', '........');
    const [edge] = skeletonGraph(comb, { minSpur: 3, yUp: false }).edges;
    const xs = edge.points.map((p) => p[0]);
    expect(xs).toEqual([...xs].sort((a, b) => (xs[0] < xs[xs.length - 1] ? a - b : b - a)));
    expect(new Set(xs).size).toBe(xs.length);
    expect(skeletonGraph(comb, { minSpur: Number.NaN }).edges.length).toBe(skeletonGraph(comb).edges.length);
  });

  it('prunes a long comb quickly', () => {
    const w = 48000;
    const comb = emptyMask(w, 6);
    comb.data.fill(1, 3 * w, 4 * w);
    for (let x = 2; x < w - 2; x += 3) for (let y = 1; y < 3; y++) comb.data[y * w + x] = 1;
    const started = Date.now();
    const graph = skeletonGraph(comb, { minSpur: 5 });
    expect(graph.edges.length).toBe(1);
    expect(Date.now() - started).toBeLessThan(4000);
  });
});
