import { describe, expect, it } from 'vitest';
import { ensureSvgExplicitSize, parseSvgNaturalSize } from './svgToPngUtils';

describe('svgToPngUtils', () => {
  it('extracts natural dimensions from viewBox when width and height are omitted', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 120"><rect /></svg>';
    expect(parseSvgNaturalSize(svg)).toEqual({ width: 200, height: 120 });
  });

  it('ignores percentage width/height and falls back cleanly to viewBox', () => {
    const svg = '<svg width="100%" height="100%" viewBox="0 0 400 250"><circle /></svg>';
    expect(parseSvgNaturalSize(svg)).toEqual({ width: 400, height: 250 });
  });

  it('computes missing dimension proportionally when only width or height is given', () => {
    const svg = '<svg width="600px" viewBox="0 0 300 150"></svg>';
    expect(parseSvgNaturalSize(svg)).toEqual({ width: 600, height: 300 });
  });

  it('injects explicit width, height, xmlns, and viewBox for reliable canvas rasterization', () => {
    const svg = '<svg viewBox="0 0 200 120"><rect /></svg>';
    const prepared = ensureSvgExplicitSize(svg, 800, 480);
    expect(prepared).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(prepared).toContain('width="800"');
    expect(prepared).toContain('height="480"');
    expect(prepared).toContain('viewBox="0 0 200 120"');
  });
});
