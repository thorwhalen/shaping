import { describe, expect, it } from 'vitest';
import { parseXml, svgToParts, walkSvg } from '../index.js';

/** The bounding box [x0, y0, x1, y1] of the first part, back in the SVG's y-down units. */
const box = (body: string, root = 'viewBox="0 0 100 100"') => {
  const { parts } = svgToParts(`<svg ${root}>${body}<rect x="99" y="99" width="1" height="1"/></svg>`);
  const points = parts[0].polygons.flatMap((p) => p.outer);
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => 100 - p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};
const symbol = (attrs: string) => `<symbol id="s" ${attrs}><rect width="10" height="10"/></symbol>`;

describe('svgToParts and <symbol>', () => {
  it('draws what walkSvg visits through a use', () => {
    const svg = `<svg viewBox="0 0 100 100"><defs>${symbol('')}</defs><use href="#s" x="5" y="6"/></svg>`;
    const walked: string[] = [];
    walkSvg(parseXml(svg), (node) => walked.push(node.name));
    expect(walked).toContain('rect');
    expect(svgToParts(svg).parts).toHaveLength(1);
    expect(box(`${symbol('')}<use href="#s" x="5" y="6"/>`)).toEqual([5, 6, 15, 16]);
  });

  it('maps the viewBox into the size the use gives, else the symbol, else the page', () => {
    expect(box(`${symbol('viewBox="0 0 10 10"')}<use href="#s" x="5" y="6" width="20" height="20"/>`)).toEqual([5, 6, 25, 26]);
    expect(box(`${symbol('viewBox="0 0 10 10" width="30" height="30"')}<use href="#s"/>`)).toEqual([0, 0, 30, 30]);
    expect(box(`${symbol('viewBox="0 0 10 10"')}<use href="#s" width="50%" height="50%"/>`)).toEqual([0, 0, 50, 50]);
    expect(box(`${symbol('viewBox="0 0 20 20"')}<use href="#s"/>`)).toEqual([0, 0, 50, 50]);
  });

  it('keeps the aspect ratio as preserveAspectRatio says', () => {
    const use = '<use href="#s" width="40" height="20"/>';
    expect(box(symbol('viewBox="0 0 10 10"') + use)).toEqual([10, 0, 30, 20]);
    expect(box(symbol('viewBox="0 0 10 10" preserveAspectRatio="xMaxYMin"') + use)).toEqual([20, 0, 40, 20]);
    expect(box(symbol('viewBox="0 0 10 10" preserveAspectRatio="none"') + use)).toEqual([0, 0, 40, 20]);
    expect(box(symbol('viewBox="0 0 10 10" preserveAspectRatio="xMinYMin slice"') + use)).toEqual([0, 0, 40, 40]);
  });

  it('draws nothing for an empty viewport, and never a symbol on its own', () => {
    const rect = '<rect width="1" height="1"/>';
    expect(svgToParts(`<svg>${symbol('')}${rect}</svg>`).parts).toHaveLength(1);
    expect(svgToParts(`<svg>${symbol('viewBox="0 0 0 10"')}<use href="#s"/>${rect}</svg>`).parts).toHaveLength(1);
    expect(svgToParts(`<svg>${symbol('')}<use href="#s" width="0"/>${rect}</svg>`).parts).toHaveLength(1);
  });

  it('reads font-relative and CSS sizes, and refuses a unit it does not know', () => {
    const viewed = symbol('viewBox="0 0 10 10"');
    expect(box(`${viewed}<use href="#s" width="2em" height="2em"/>`)).toEqual([0, 0, 32, 32]);
    expect(box(`${viewed}<use href="#s" style="width:20px; height:20px"/>`)).toEqual([0, 0, 20, 20]);
    expect(() => box(`${viewed}<use href="#s" width="2vw"/>`)).toThrow(/not supported/);
    expect(() => box(`${viewed}<use href="#s" width="5constructor"/>`)).toThrow(/not supported/);
    for (const odd of ['', ' auto ', 'AUTO', 'inherit', 'calc(1px)']) {
      expect(box(`${viewed}<use href="#s" width="${odd}" height="${odd}"/>`)).toEqual([0, 0, 100, 100]);
    }
    expect(box(`${viewed}<use href="#s" width="20" height="20" style="width:nonsense; height:20px !important"/>`)).toEqual([0, 0, 20, 20]);
  });

  it('composes nested symbols, a viewBox with its own origin and a millimetre page', () => {
    const nested = '<symbol id="a" viewBox="5 5 10 10"><rect x="5" y="5" width="10" height="10"/></symbol><symbol id="s"><use href="#a" width="20" height="20"/></symbol>';
    expect(box(`${nested}<use href="#s" x="1" y="2"/>`)).toEqual([1, 2, 21, 22]);
    const { units, parts } = svgToParts(`<svg width="100mm" height="100mm" viewBox="0 0 100 100">${nested}<use href="#s"/></svg>`);
    expect(units).toBe('mm');
    expect(Math.max(...parts[0].polygons[0].outer.map((p) => p[0]))).toBe(20);
  });

  it('stops a symbol that multiplies itself', () => {
    const bomb = `<symbol id="s">${'<use href="#s"/>'.repeat(12)}<rect width="1" height="1"/></symbol>`;
    expect(() => svgToParts(`<svg>${bomb}<use href="#s"/></svg>`)).toThrow(/more than/);
  });

  it('does not limit a large flat drawing', () => {
    const rects = '<rect width="1" height="1"/>'.repeat(100_001);
    expect(svgToParts(`<svg><g id="all">${rects}</g></svg>`).parts).toHaveLength(1);
  });

  it('does not limit many uses of a plain group', () => {
    const group = `<g id="g">${'<rect width="1" height="1"/>'.repeat(200)}</g>`;
    expect(svgToParts(`<svg><defs>${group}</defs>${'<use href="#g"/>'.repeat(600)}</svg>`).parts).toHaveLength(600);
  });
});
