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

/** A polyline while branches are being joined: a tree of pieces, flattened once at the end. */
type Path = { flip?: boolean } & ({ points: Vec2[] } | { head: Path; tail: Path });

const reversed = (path: Path): Path => ({ ...path, flip: !path.flip });

function flatten(path: Path): Vec2[] {
  const out: Vec2[] = [];
  const stack: [Path, boolean][] = [[path, false]];
  while (stack.length) {
    const [piece, flipped] = stack.pop()!;
    const flip = flipped !== !!piece.flip;
    if ('points' in piece) {
      const points = flip ? [...piece.points].reverse() : piece.points;
      // Two joined pieces share the node between them (the same array): keep it once.
      for (let i = points[0] === out[out.length - 1] ? 1 : 0; i < points.length; i++) out.push(points[i]);
    } else {
      const [first, second] = flip ? [piece.tail, piece.head] : [piece.head, piece.tail];
      stack.push([second, flip], [first, flip]);
    }
  }
  return out.map(([x, y]) => [x, y]);
}

const lengthOf = (points: Vec2[]) =>
  points.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) : 0), 0);

/**
 * The graph of a skeleton. The input must be one pixel wide, as `thinMask` returns: on a thick
 * shape the result is not meaningful.
 */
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
  const addNode = (cluster: number[]) => {
    for (const j of cluster) nodeOf.set(j, nodes.length);
    const sum = cluster.reduce(([sx, sy], j) => [sx + point(j)[0], sy + point(j)[1]], [0, 0]);
    nodes.push([sum[0] / cluster.length, sum[1] / cluster.length]);
    members.push(cluster);
  };
  /** The filled 2 x 2 squares among these pixels, each by its four members. */
  const squaresIn = (inside: Set<number>) =>
    [...inside].filter((i) => i % w < w - 1 && inside.has(i + 1) && inside.has(i + w) && inside.has(i + w + 1)).map((i) => [i, i + 1, i + w, i + w + 1]);
  /**
   * Touching junction pixels are one node, unless they go round a hole: merging a ring would lose
   * its loop. Then each pixel is a node, except that a filled square (round nothing) stays one.
   */
  const groups = (cluster: number[]): number[][] => {
    if (cluster.length === 1) return [cluster];
    const inside = new Set(cluster);
    const squares = squaresIn(inside);
    const links = cluster.reduce((n, i) => n + neighbours(i).filter((j) => inside.has(j)).length, 0) / 2;
    if (links - cluster.length + 1 <= squares.length) return [cluster];
    const parent = new Map(cluster.map((i) => [i, i]));
    // iterative, with path compression: a thick (unthinned) input makes clusters of thousands
    const root = (i: number): number => {
      let r = i;
      while (parent.get(r) !== r) r = parent.get(r)!;
      for (let next = parent.get(i)!; next !== r; i = next, next = parent.get(i)!) parent.set(i, r);
      return r;
    };
    for (const [first, ...rest] of squares) for (const other of rest) parent.set(root(other), root(first));
    const byRoot = new Map<number, number[]>();
    for (const i of cluster) {
      const r = root(i);
      const group = byRoot.get(r);
      if (group) group.push(i);
      else byRoot.set(r, [i]);
    }
    return [...byRoot.values()];
  };
  const seen = new Set<number>();
  for (const i of pixels) {
    if (degree.get(i) === 2 || seen.has(i)) continue;
    const cluster = [i];
    seen.add(i);
    if (degree.get(i)! > 2) {
      for (let k = 0; k < cluster.length; k++) {
        for (const j of neighbours(cluster[k])) {
          if (degree.get(j)! > 2 && !seen.has(j)) {
            seen.add(j);
            cluster.push(j);
          }
        }
      }
    }
    groups(cluster).forEach(addNode);
  }

  type Link = { from: number; to: number; path: Path; length: number };
  const edges: (Link | null)[] = [];
  const at: Set<number>[] = nodes.map(() => new Set());
  const addEdge = (from: number, to: number, path: Path, length: number) => {
    at[from].add(edges.length);
    at[to].add(edges.length);
    edges.push({ from, to, path, length });
  };
  const walked = new Set<number>();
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
    addEdge(from, to, { points }, lengthOf(points));
  };
  members.forEach((cluster, from) => {
    for (const i of cluster) {
      for (const j of neighbours(i)) {
        const to = nodeOf.get(j);
        if (to === undefined) {
          if (!walked.has(j)) follow(from, i, j);
        } else if (to !== from && i < j) {
          // Once per pair of pixels, not per pair of nodes: two links between the same two nodes
          // go round a hole.
          addEdge(from, to, { points: [nodes[from], nodes[to]] }, lengthOf([nodes[from], nodes[to]]));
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
    const head = first.to === node ? first.path : reversed(first.path);
    const tail = second.from === node ? second.path : reversed(second.path);
    const from = first.to === node ? first.from : first.to;
    const to = second.from === node ? second.to : second.from;
    removeEdge(a);
    removeEdge(b);
    removed.add(node);
    addEdge(from, to, { head, tail }, first.length + second.length);
  };
  nodes.forEach((_, node) => join(node));

  const isSpur = (edge: Link | null) => {
    if (!edge || edge.from === edge.to || !(edge.length < minSpur)) return false;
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
    nodes: kept.map(([x, y]) => [x, y]),
    edges: edges.flatMap((e) => (e ? [{ from: index.get(e.from)!, to: index.get(e.to)!, points: flatten(e.path), length: e.length }] : [])),
  };
}
