import { describe, it, expect } from 'vitest';
import { refineMaskAndDecontaminate, buildAdjustedRgba } from '../../lib/bgMaskRefinement';

describe('bgMaskRefinement', () => {
  it('clears uniform exterior background pixels and preserves foreground center', () => {
    const w = 5;
    const h = 5;
    const ch = 3;
    const img = new Uint8Array(w * h * ch);
    const mask = new Uint8Array(w * h);

    // Fill uniform white background around border, dark red square in center
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const p = i * ch;
        const isCenter = x >= 1 && x <= 3 && y >= 1 && y <= 3;
        if (isCenter) {
          img[p] = 180;
          img[p + 1] = 20;
          img[p + 2] = 20;
          mask[i] = 240;
        } else {
          img[p] = 250;
          img[p + 1] = 250;
          img[p + 2] = 250;
          mask[i] = 90; // weak false positive along border
        }
      }
    }

    const res = refineMaskAndDecontaminate(img, mask, w, h, ch);
    expect(res.isUniformBackground).toBe(true);
    // Border pixel should be zeroed out
    expect(res.baseMask[0]).toBe(0);
    // Center foreground pixel stays opaque
    expect(res.baseMask[2 * w + 2]).toBe(240);
  });

  it('decontaminates semi-transparent edges per RGB channel accurately', () => {
    // Edge pixel has 50% mix of pure green foreground [0, 200, 0] and white studio background [255, 255, 255]
    const w = 3;
    const h = 3;
    const ch = 3;
    const img = new Uint8Array(w * h * ch);
    const mask = new Uint8Array(w * h);

    for (let i = 0; i < w * h; i++) {
      img[i * 3] = 255;
      img[i * 3 + 1] = 255;
      img[i * 3 + 2] = 255;
      mask[i] = 0;
    }

    // Center foreground pixel with partial alpha (~128 / 255 ≈ 0.5)
    // Mixed RGB ≈ [127, 227, 127] over white [255, 255, 255]
    const center = 4;
    img[center * 3] = 127;
    img[center * 3 + 1] = 227;
    img[center * 3 + 2] = 127;
    mask[center] = 128;

    const res = refineMaskAndDecontaminate(img, mask, w, h, ch);
    // Green channel unmixed should remain distinctly higher than R and B channels (fixes bgR-only bug)
    const r = res.cleanRgba[center * 4];
    const g = res.cleanRgba[center * 4 + 1];
    const b = res.cleanRgba[center * 4 + 2];
    expect(g).toBeGreaterThan(r + 150);
    expect(g).toBeGreaterThan(b + 150);
  });

  it('applies edge offset and smoothness adjustments cleanly within 0..255', () => {
    const cleanRgba = new Uint8ClampedArray([
      10, 20, 30, 120,
      40, 50, 60, 255,
      70, 80, 90, 0,
      100, 110, 120, 180,
    ]);
    const baseMask = new Uint8Array([120, 255, 0, 180]);

    const expanded = buildAdjustedRgba(cleanRgba, baseMask, 2, 2, {
      smoothness: 1,
      expansion: 0.3,
      refinement: 1.4,
    });

    for (let i = 0; i < 4; i++) {
      const a = expanded[i * 4 + 3];
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThanOrEqual(255);
    }
  });
});
