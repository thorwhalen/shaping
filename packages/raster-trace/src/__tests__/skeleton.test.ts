import { describe, expect, it } from 'vitest';
import { emptyMask, fillPolygon, labelComponents, maskArea, parseXml, thinMask, type Ring } from '../index.js';

const rect = (x0: number, y0: number, x1: number, y1: number): Ring => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

describe('thinMask', () => {
  it('thins a thick bar to one row near its middle, without changing the input', () => {
    const bar = fillPolygon(emptyMask(60, 20), rect(5, 6, 55, 13), { yUp: false });
    const before = maskArea(bar);
    const skeleton = thinMask(bar);
    expect(maskArea(bar)).toBe(before);
    const on = [...skeleton.data.keys()].filter((i) => skeleton.data[i]);
    expect(new Set(on.map((i) => Math.floor(i / 60))).size).toBe(1);
    expect(Math.floor(on[0] / 60)).toBeGreaterThanOrEqual(8);
    expect(Math.floor(on[0] / 60)).toBeLessThanOrEqual(10);
    expect(on.length).toBeGreaterThan(38);
  });

  it('keeps a thick diagonal stroke its length (plain Zhang-Suen eats it to a dot)', () => {
    const stroke = fillPolygon(emptyMask(40, 40), [[3, 8], [8, 3], [36, 31], [31, 36]], { yUp: false });
    expect(maskArea(thinMask(stroke))).toBeGreaterThan(25);
    for (const width of [2, 4]) {
      const steps = emptyMask(50, 44);
      for (let y = 2; y < 42; y++) steps.data.fill(1, y * 50 + y, y * 50 + y + width);
      expect(maskArea(thinMask(steps))).toBeGreaterThan(35);
    }
  });

  it('thins a large blob without re-reading all of it on every pass', () => {
    const blob = fillPolygon(emptyMask(600, 600), rect(10, 10, 590, 590), { yUp: false });
    const started = Date.now();
    expect(maskArea(thinMask(blob))).toBeGreaterThan(0);
    expect(Date.now() - started).toBeLessThan(4000); // it took 6.7 s before
  });

  it('keeps a ring closed and connected, and touches the mask border safely', () => {
    const ring = fillPolygon(emptyMask(30, 30), { outer: rect(0, 0, 30, 30), holes: [rect(7, 7, 23, 23)] }, { yUp: false });
    const skeleton = thinMask(ring);
    expect(labelComponents(skeleton).count).toBe(1);
    expect(labelComponents({ ...skeleton, data: skeleton.data.map((v) => 1 - v) }, 4).count).toBeGreaterThanOrEqual(2);
    expect(maskArea(skeleton)).toBeLessThan(maskArea(ring) / 4);
  });

  it('never erases a whole component: discs and notched squares keep a pixel', () => {
    for (let r = 2; r < 40; r++) {
      const n = 2 * r + 4;
      const disc = emptyMask(n, n);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if ((x - n / 2) ** 2 + (y - n / 2) ** 2 <= r * r) disc.data[y * n + x] = 1;
      expect(maskArea(thinMask(disc)), `disc of radius ${r}`).toBeGreaterThan(0);
    }
    for (let side = 3; side < 18; side++) {
      const notched = fillPolygon(emptyMask(side + 4, side + 5), rect(2, 2, side + 2, side + 3), { yUp: false });
      notched.data[2 * (side + 4) + 2] = 0;
      const skeleton = thinMask(notched);
      expect(labelComponents(skeleton).count, `${side} x ${side + 1}`).toBe(1);
    }
    const dots = fillPolygon(fillPolygon(emptyMask(12, 6), rect(1, 1, 3, 3), { yUp: false }), rect(7, 2, 9, 4), { yUp: false });
    expect(labelComponents(thinMask(dots)).count).toBe(2);
  });

  it('leaves a one-pixel line and an empty mask alone', () => {
    const line = fillPolygon(emptyMask(10, 5), rect(1, 2, 9, 3), { yUp: false });
    expect(Array.from(thinMask(line).data)).toEqual(Array.from(line.data));
    expect(maskArea(thinMask(emptyMask(4, 4)))).toBe(0);
  });
});

describe('parseXml text and entities', () => {
  it('decodes entities in attributes and text, and keeps CDATA literal', () => {
    const svg = parseXml('<svg data-a="a &amp;lt; b &#65;&#x42;&nbsp;">\n  <text>R&amp;D <tspan>x</tspan> end</text><desc><![CDATA[<raw &amp;>]]></desc><g> </g></svg>');
    expect(svg.attrs['data-a']).toBe('a &lt; b AB&nbsp;');
    const [text, desc, g] = svg.children;
    expect(text.text).toBe('R&D ');
    expect(text.children[0].text).toBe('x');
    expect(text.children[0].tail).toBe(' end');
    expect(desc.text).toBe('<raw &amp;>');
    expect(svg.text).toBeUndefined();
    expect(g).not.toHaveProperty('text');
  });

  it('leaves forbidden references as written, keeps a non-breaking space, and nests deeply', () => {
    const svg = parseXml('<svg a="&#0;&#xD800;&#X41;"><g>&#160;</g></svg>');
    expect(svg.attrs.a).toBe('&#0;&#xD800;&#X41;');
    expect(svg.children[0].text).toBe('\u00a0');
    expect(() => parseXml(`<svg>${'<g>'.repeat(20000)}${'</g>'.repeat(20000)}</svg>`)).not.toThrow();
  });
});
