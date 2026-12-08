import { describe, expect, it } from 'vitest';
import { parseXml, walkSvg } from '../index.js';

const seen = (svg: string) => {
  const out: [string, string, number, number][] = [];
  walkSvg(parseXml(svg), (node, style) => out.push([node.name, style.fill, style.matrix[4], style.matrix[5]]));
  return out;
};

describe('walkSvg', () => {
  it('passes inherited fill and transform down, in document order, and visits text', () => {
    expect(seen('<svg><g fill="red" transform="translate(2 3)"><rect/><text style="fill: blue">a</text></g><line/></svg>')).toEqual([
      ['svg', '#000000', 0, 0],
      ['g', 'red', 2, 3],
      ['rect', 'red', 2, 3],
      ['text', 'blue', 2, 3],
      ['line', '#000000', 0, 0],
    ]);
  });

  it('leaves out what is hidden or only defined, and follows use, also to a symbol', () => {
    const svg = '<svg><defs><symbol id="s"><circle/></symbol></defs><g display="none"><rect/></g><rect style="visibility:hidden"/><use href="#s" x="5" y="6" fill="green"/></svg>';
    expect(seen(svg).map(([name, fill, x, y]) => `${name} ${fill} ${x},${y}`)).toEqual([
      'svg #000000 0,0',
      'use green 0,0',
      'symbol green 5,6',
      'circle green 5,6',
    ]);
  });

  it('counts hidden elements too', () => {
    const big = `<g id="big">${'<rect display="none"/>'.repeat(2000)}</g>`;
    const fan = '<use href="#big"/>'.repeat(100);
    const started = Date.now();
    expect(() => walkSvg(parseXml(`<svg><defs>${big}</defs>${fan}</svg>`), () => {})).toThrow(/more than/);
    expect(Date.now() - started).toBeLessThan(3000);
  });

  it('stops a use bomb and survives deep nesting and self reference', () => {
    const bomb = Array.from({ length: 8 }, (_, i) => `<g id="g${i}">${`<use href="#g${i + 1}"/>`.repeat(10)}</g>`).join('');
    expect(() => walkSvg(parseXml(`<svg><defs>${bomb}<g id="g8"><rect/></g></defs><use href="#g0"/></svg>`), () => {})).toThrow(/more than/);
    expect(() => seen(`<svg>${'<g>'.repeat(20000)}${'</g>'.repeat(20000)}</svg>`)).not.toThrow();
    expect(seen('<svg><use id="u" href="#u"/></svg>').length).toBeLessThan(20);
  });
});
