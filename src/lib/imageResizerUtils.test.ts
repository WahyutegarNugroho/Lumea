import { describe, expect, it } from 'vitest';
import {
  MAX_RESIZE_DIMENSION,
  computeProportionalHeight,
  computeProportionalWidth,
  computeScaledDimensions,
  formatResizeBytes,
  parseDimensionValue,
  resolveOutputFormat,
} from './imageResizerUtils';

describe('imageResizerUtils', () => {
  it('validates positive integer dimensions within allowed bounds', () => {
    expect(parseDimensionValue('')).toBeNull();
    expect(parseDimensionValue('0')).toBeNull();
    expect(parseDimensionValue('-10')).toBeNull();
    expect(parseDimensionValue('12.5')).toBeNull();
    expect(parseDimensionValue(String(MAX_RESIZE_DIMENSION + 1))).toBeNull();
    expect(parseDimensionValue('1920')).toBe(1920);
  });

  it('computes proportional dimensions without returning zero or exceeding cap', () => {
    const ratio = 16 / 9;
    expect(computeProportionalHeight(1920, ratio)).toBe(1080);
    expect(computeProportionalWidth(1080, ratio)).toBe(1920);
    expect(computeProportionalHeight(1, 100)).toBe(1);
    expect(computeProportionalWidth(MAX_RESIZE_DIMENSION, 4)).toBe(MAX_RESIZE_DIMENSION);
  });

  it('scales original dimensions accurately for percentage presets', () => {
    expect(computeScaledDimensions(1024, 764, 50)).toEqual({ width: 512, height: 382 });
    expect(computeScaledDimensions(100, 100, 200)).toEqual({ width: 200, height: 200 });
  });

  it('resolves output mime, file extension, and lossy quality support', () => {
    expect(resolveOutputFormat('image/jpeg', 'original')).toEqual({
      mime: 'image/jpeg',
      ext: 'jpg',
      supportsQuality: true,
    });
    expect(resolveOutputFormat('image/png', 'image/webp')).toEqual({
      mime: 'image/webp',
      ext: 'webp',
      supportsQuality: true,
    });
    expect(resolveOutputFormat('image/gif', 'original')).toEqual({
      mime: 'image/png',
      ext: 'png',
      supportsQuality: false,
    });
  });

  it('formats byte sizes cleanly', () => {
    expect(formatResizeBytes(2048)).toBe('2.0 KB');
    expect(formatResizeBytes(2 * 1024 * 1024)).toBe('2.00 MB');
  });
});
