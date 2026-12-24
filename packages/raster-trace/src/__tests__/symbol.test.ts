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
});
