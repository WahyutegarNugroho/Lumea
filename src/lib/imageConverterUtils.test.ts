import { describe, expect, it } from 'vitest';
import {
  buildConvertedFilename,
  computeContainPlacement,
  computeSizeDeltaPercent,
  deduplicateZipFilename,
  encodePngEntriesToIco,
  getIcoSizesForOption,
  getTargetMimeType,
  isLossyTargetFormat,
} from './imageConverterUtils';

describe('imageConverterUtils', () => {
  it('maps target format strings to valid canvas/ICO MIME types', () => {
    expect(getTargetMimeType('png')).toBe('image/png');
    expect(getTargetMimeType('jpg')).toBe('image/jpeg');
    expect(getTargetMimeType('webp')).toBe('image/webp');
    expect(getTargetMimeType('ico')).toBe('image/x-icon');
    expect(isLossyTargetFormat('png')).toBe(false);
    expect(isLossyTargetFormat('ico')).toBe(false);
    expect(isLossyTargetFormat('jpg')).toBe(true);
    expect(isLossyTargetFormat('webp')).toBe(true);
  });

  it('builds safe converted filenames including ico and multi-dot names', () => {
    expect(buildConvertedFilename('avatar.v2.png', 'webp')).toBe('converted-avatar.v2.webp');
    expect(buildConvertedFilename('brand-logo.svg', 'ico')).toBe('converted-brand-logo.ico');
    expect(buildConvertedFilename('noext', 'jpg')).toBe('converted-noext.jpg');
  });

  it('deduplicates colliding ZIP entry filenames cleanly', () => {
    const used = new Set<string>();
    expect(deduplicateZipFilename('converted-photo.webp', used)).toBe('converted-photo.webp');
    expect(deduplicateZipFilename('converted-photo.webp', used)).toBe('converted-photo (2).webp');
    expect(deduplicateZipFilename('converted-photo.webp', used)).toBe('converted-photo (3).webp');
  });

  it('computes signed percentage delta safely', () => {
    expect(computeSizeDeltaPercent(1000, 400)).toBe(-60);
    expect(computeSizeDeltaPercent(1000, 1500)).toBe(50);
    expect(computeSizeDeltaPercent(0, 100)).toBe(0);
  });

  it('centers non-square images inside square ICO box without distortion', () => {
    expect(computeContainPlacement(200, 100, 64)).toEqual({ dx: 0, dy: 16, dw: 64, dh: 32 });
    expect(getIcoSizesForOption('multi')).toEqual([16, 32, 48, 256]);
    expect(getIcoSizesForOption(64)).toEqual([64]);
  });

  it('encodes multi-size PNG entries into a valid binary ICO container', () => {
    const payloadA = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2]);
    const payloadB = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 3, 4, 5, 6]);
    const ico = encodePngEntriesToIco([
      { size: 32, pngData: payloadA },
      { size: 256, pngData: payloadB },
    ]);

    const view = new DataView(ico.buffer);
    expect(view.getUint16(0, true)).toBe(0);
    expect(view.getUint16(2, true)).toBe(1);
    expect(view.getUint16(4, true)).toBe(2);

    // Entry 0 (32px)
    expect(ico[6]).toBe(32);
    expect(ico[7]).toBe(32);
    expect(view.getUint32(6 + 8, true)).toBe(payloadA.byteLength);
    expect(view.getUint32(6 + 12, true)).toBe(6 + 32);

    // Entry 1 (256 encoded as 0)
    expect(ico[22]).toBe(0);
    expect(ico[23]).toBe(0);
    expect(view.getUint32(22 + 8, true)).toBe(payloadB.byteLength);
    expect(view.getUint32(22 + 12, true)).toBe(6 + 32 + payloadA.byteLength);

    // Payload slices match intact
    expect(Array.from(ico.slice(38, 38 + payloadA.byteLength))).toEqual(Array.from(payloadA));
    expect(Array.from(ico.slice(38 + payloadA.byteLength))).toEqual(Array.from(payloadB));
  });
});
