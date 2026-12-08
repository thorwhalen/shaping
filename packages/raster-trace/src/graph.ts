/**
 * A one-pixel skeleton (see `thinMask`) as a graph: nodes where strokes end or meet, edges as the
 * polylines between them, with short side branches (thinning's whiskers) pruned.
 */
import type { Mask, Vec2 } from './types.js';

export interface SkeletonEdge {
  /** Indices into `nodes`; equal for a closed loop. */
  from: number;
  to: number;
  /** From node `from` to node `to`, both ends included. */
  points: Vec2[];
  length: number;
}

export interface SkeletonGraph {
  nodes: Vec2[];
  edges: SkeletonEdge[];
}

export interface SkeletonGraphOptions {
  /** Drop branches that end freely, start at a junction and are shorter than this, in pixels. */
  minSpur?: number;
  /** As in `traceRings`: y up (default), or image coordinates. Points are pixel centres. */
  yUp?: boolean;
}

const SIDES: ReadonlyArray<readonly [number, number]> = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const CORNERS: ReadonlyArray<readonly [number, number]> = [[1, 1], [-1, 1], [-1, -1], [1, -1]];

const lengthOf = (points: Vec2[]) =>
  points.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) : 0), 0);

export function skeletonGraph(skeleton: Mask, { minSpur = 0, yUp = true }: SkeletonGraphOptions = {}): SkeletonGraph {
  const { width: w, height: h, data } = skeleton;
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && data[y * w + x] !== 0;
  const centre = (x: number, y: number): Vec2 => [x + 0.5, yUp ? h - y - 0.5 : y + 0.5];
  const point = (i: number) => centre(i % w, Math.floor(i / w));

  // A diagonal neighbour counts only when no side pixel already joins the two, so that a
  // staircase is a line and not a row of junctions.
  const neighbours = (i: number) => {
    const x = i % w;
    const y = Math.floor(i / w);
    const out: number[] = [];
    for (const [dx, dy] of SIDES) if (on(x + dx, y + dy)) out.push((y + dy) * w + x + dx);
    for (const [dx, dy] of CORNERS) if (on(x + dx, y + dy) && !on(x + dx, y) && !on(x, y + dy)) out.push((y + dy) * w + x + dx);
    return out;
  };

  const pixels: number[] = [];
  for (let i = 0; i < data.length; i++) if (data[i]) pixels.push(i);
  const degree = new Map(pixels.map((i) => [i, neighbours(i).length]));

  // Nodes: every end or isolated pixel, and every cluster of touching junction pixels (at its mean).
  const nodes: Vec2[] = [];
  const nodeOf = new Map<number, number>();
  const members: number[][] = [];
  for (const i of pixels) {
    if (degree.get(i) === 2 || nodeOf.has(i)) continue;
    const id = nodes.length;
    const cluster = [i];
    nodeOf.set(i, id);
    if (degree.get(i)! > 2) {
      for (let k = 0; k < cluster.length; k++) {
        for (const j of neighbours(cluster[k])) {
          if (degree.get(j)! > 2 && !nodeOf.has(j)) {
            nodeOf.set(j, id);
            cluster.push(j);
          }
        }
      }
    }
    const sum = cluster.reduce(([sx, sy], j) => [sx + point(j)[0], sy + point(j)[1]], [0, 0]);
    nodes.push([sum[0] / cluster.length, sum[1] / cluster.length]);
    members.push(cluster);
  }

  const edges: (SkeletonEdge | null)[] = [];
  const at: Set<number>[] = nodes.map(() => new Set());
  const addEdge = (from: number, to: number, points: Vec2[]) => {
    at[from].add(edges.length);
    at[to].add(edges.length);
    edges.push({ from, to, points, length: lengthOf(points) });
  };
  const walked = new Set<number>();
  const direct = new Set<string>();
  const follow = (from: number, start: number, first: number) => {
    const points = [nodes[from]];
    let previous = start;
    let current = first;
    while (!nodeOf.has(current)) {
      walked.add(current);
      points.push(point(current));
      const next = neighbours(current).find((j) => j !== previous)!;
      previous = current;
      current = next;
    }
    const to = nodeOf.get(current)!;
    points.push(nodes[to]);
    addEdge(from, to, points);
  };
  members.forEach((cluster, from) => {
    for (const i of cluster) {
      for (const j of neighbours(i)) {
        const to = nodeOf.get(j);
        if (to === undefined) {
          if (!walked.has(j)) follow(from, i, j);
        } else if (to !== from) {
          const key = from < to ? `${from} ${to}` : `${to} ${from}`;
          if (!direct.has(key)) {
            direct.add(key);
            addEdge(from, to, [nodes[from], nodes[to]]);
          }
        }
      }
    }
  });
  // What is left has no end or junction at all: closed loops, each given one node.
  for (const i of pixels) {
    if (nodeOf.has(i) || walked.has(i)) continue;
    const id = nodes.length;
    nodes.push(point(i));
    nodeOf.set(i, id);
    at.push(new Set());
    follow(id, i, neighbours(i)[0]);
  }

  const ends = (node: number) => [...at[node]].reduce((n, e) => n + (edges[e]!.from === edges[e]!.to ? 2 : 1), 0);
  const removeEdge = (e: number) => {
    at[edges[e]!.from].delete(e);
    at[edges[e]!.to].delete(e);
    edges[e] = null;
  };
  const removed = new Set<number>();
  /** A node joining exactly two different edges is not a node: make them one edge. */
  const join = (node: number) => {
    if (at[node].size !== 2 || ends(node) !== 2) return;
    const [a, b] = [...at[node]];
    const first = edges[a]!;
    const second = edges[b]!;
    const head = first.to === node ? first.points : [...first.points].reverse();
    const tail = second.from === node ? second.points : [...second.points].reverse();
    const from = first.to === node ? first.from : first.to;
    const to = second.from === node ? second.to : second.from;
    removeEdge(a);
    removeEdge(b);
    removed.add(node);
    addEdge(from, to, head.concat(tail.slice(1)));
  };
  nodes.forEach((_, node) => join(node));

  const isSpur = (edge: SkeletonEdge | null) => {
    if (!edge || edge.from === edge.to || edge.length >= minSpur) return false;
    const [a, b] = [ends(edge.from), ends(edge.to)];
    return (a === 1 && b > 2) || (b === 1 && a > 2);
  };
  // Shortest first, one at a time: once a fork's shorter branch goes, the other is the stroke's end.
  for (let pruned = true; pruned; ) {
    pruned = false;
    const spurs = edges.map((_, e) => e).filter((e) => isSpur(edges[e]));
    spurs.sort((a, b) => edges[a]!.length - edges[b]!.length);
    for (const e of spurs) {
      if (!isSpur(edges[e])) continue;
      const { from, to } = edges[e]!;
      const [tip, junction] = ends(from) === 1 ? [from, to] : [to, from];
      removeEdge(e);
      removed.add(tip);
      join(junction);
      pruned = true;
    }
  }

  const index = new Map<number, number>();
  const kept = nodes.filter((_, node) => {
    if (removed.has(node)) return false;
    index.set(node, index.size);
    return true;
  });
  return {
    nodes: kept,
    edges: edges.flatMap((e) => (e ? [{ ...e, from: index.get(e.from)!, to: index.get(e.to)! }] : [])),
  };
}
