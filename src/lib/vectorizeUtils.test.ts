import { describe, expect, it } from 'vitest';
import {
  buildImageTracerOptions,
  countSvgPaths,
  createInitialPresetConfigs,
  despeckleIndexedGrid,
  edgePreservingDenoise,
  extractMedianCutPalette,
  sanitizeSvgOutput,
  serializeTracedDataToSvg,
} from './vectorizeUtils';

describe('vectorizeUtils', () => {
  it('strips active scripting elements and dangerous handlers from SVG', () => {
    const dirty =
      '<!-- banner --><svg viewBox="0 0 10 10" onload="alert(1)"><script>alert(1)</script><foreignObject><div>bad</div></foreignObject><a xlink:href="javascript:alert(1)"><path d="M0 0L5 5Z" onclick="evil()" fill="#000" /></a></svg>';
    const clean = sanitizeSvgOutput(dirty);

    expect(clean.startsWith('<svg')).toBe(true);
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('<foreignObject');
    expect(clean).not.toContain('onload=');
    expect(clean).not.toContain('onclick=');
    expect(clean).not.toContain('javascript:');
    expect(clean).toContain('<path');
  });

  it('returns empty string when input contains no svg element', () => {
    expect(sanitizeSvgOutput('<div>not an svg</div>')).toBe('');
  });

  it('counts svg path tags without confusing path-prefixed elements', () => {
    const svg =
      '<svg><path d="M0 0"/><path d="M1 1"/><pathAnimation /><path\nd="M2 2"/></svg>';
    expect(countSvgPaths(svg)).toBe(3);
  });

  it('builds deterministic ImageTracer options with hole-safe low pathomit and B&W palette', () => {
    const configs = createInitialPresetConfigs();
    const bwOptions = buildImageTracerOptions('bw', configs.bw);
    expect(bwOptions.viewbox).toBe(true);
    expect(bwOptions.pathomit).toBe(3);
    expect(bwOptions.roundcoords).toBe(2);
    expect(bwOptions.pal).toHaveLength(2);

    const logoOptions = buildImageTracerOptions('logo', configs.logo);
    expect(logoOptions.pal).toBeUndefined();
    expect(logoOptions.numberofcolors).toBe(configs.logo.colors);
  });

  it('flattens small grain below threshold while preserving sharp edges', () => {
    const w = 5;
    const h = 3;
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const isBrightEdge = x >= 3;
        const val = isBrightEdge ? 240 : x === 1 && y === 1 ? 26 : 20;
        rgba[idx] = val;
        rgba[idx + 1] = val;
        rgba[idx + 2] = val;
        rgba[idx + 3] = 255;
      }
    }

    const denoised = edgePreservingDenoise(rgba, w, h, 28);
    // Mild +6 grain dot gets smoothed closer to dark surround 20
    expect(denoised[(1 * w + 1) * 4]).toBeLessThan(26);
    // Sharp bright pixel stays isolated from dark region because diff >> 28
    expect(denoised[(1 * w + 3) * 4]).toBe(240);
  });

  it('extracts Median-Cut palette preserving distinct accent colors even on large dark backgrounds', () => {
    const w = 10;
    const h = 10;
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      const idx = i * 4;
      const isAccent = i < 4;
      rgba[idx] = isAccent ? 240 : 18;
      rgba[idx + 1] = isAccent ? 220 : 18;
      rgba[idx + 2] = isAccent ? 180 : 22;
      rgba[idx + 3] = 255;
    }

    const palette = extractMedianCutPalette(rgba, w, h, 4);
    expect(palette.some((c) => c.r > 180)).toBe(true);
    expect(palette.some((c) => c.r < 40)).toBe(true);
  });

  it('merges isolated islands into surrounding color index without creating holes', () => {
    // 5x5 padded grid (3x3 interior surrounded by -1)
    const grid = [
      [-1, -1, -1, -1, -1],
      [-1, 0, 0, 0, -1],
      [-1, 0, 2, 0, -1],
      [-1, 0, 0, 0, -1],
      [-1, -1, -1, -1, -1],
    ];
    despeckleIndexedGrid(grid, 2);
    expect(grid[2][2]).toBe(0);
  });

  it('serializes hole paths using configured decimal precision and skips alpha-0 layers', () => {
    const configs = createInitialPresetConfigs();
    const opts = buildImageTracerOptions('default', configs.default);
    const svg = serializeTracedDataToSvg(
      {
        width: 10,
        height: 10,
        palette: [
          { r: 0, g: 0, b: 0, a: 0 },
          { r: 20, g: 24, b: 30, a: 255 },
        ],
        layers: [
          [{ segments: [{ type: 'L', x1: 0, y1: 0, x2: 2, y2: 0 }], holechildren: [] }],
          [
            {
              segments: [
                { type: 'L', x1: 0, y1: 0, x2: 10, y2: 0 },
                { type: 'L', x1: 10, y1: 0, x2: 10, y2: 10 },
              ],
              holechildren: [1],
            },
            {
              isholepath: true,
              segments: [
                { type: 'L', x1: 2.25, y1: 2.25, x2: 5.75, y2: 2.25 },
                { type: 'L', x1: 5.75, y1: 2.25, x2: 5.75, y2: 5.75 },
              ],
              holechildren: [],
            },
          ],
        ],
      },
      opts
    );

    expect(svg).toContain('5.75');
    expect(svg).toContain('2.25');
    expect(svg).not.toContain('fill="rgb(0,0,0)"');
  });
});
