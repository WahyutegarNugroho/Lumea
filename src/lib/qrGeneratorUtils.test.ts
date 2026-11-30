import { describe, expect, it } from 'vitest';
import {
  evaluateQrContrast,
  getContrastRatio,
  isQrContentValid,
  normalizeHexColor,
} from './qrGeneratorUtils';

describe('qrGeneratorUtils', () => {
  it('normalizes 3-digit and 6-digit hex codes with or without hash', () => {
    expect(normalizeHexColor('#ABC')).toBe('#aabbcc');
    expect(normalizeHexColor('1e3a8a')).toBe('#1e3a8a');
    expect(normalizeHexColor('  #00ff88  ')).toBe('#00ff88');
    expect(normalizeHexColor('#12')).toBeNull();
    expect(normalizeHexColor('not-a-hex')).toBeNull();
  });

  it('computes WCAG contrast ratios accurately', () => {
    expect(getContrastRatio('#000000', '#ffffff')).toBe(21);
    expect(getContrastRatio('#ffffff', '#ffffff')).toBe(1);
    expect(getContrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
  });

  it('flags low-contrast QR color pairs below 3.0:1', () => {
    expect(evaluateQrContrast('#000000', '#ffffff')).toEqual({ ratio: 21, isScannable: true });
    const low = evaluateQrContrast('#999999', '#ffffff');
    expect(low.isScannable).toBe(false);
    expect(low.ratio).toBeLessThan(3);
  });

  it('validates non-empty QR text content', () => {
    expect(isQrContentValid('https://lumea.app')).toBe(true);
    expect(isQrContentValid('')).toBe(false);
    expect(isQrContentValid('   \n\t  ')).toBe(false);
  });
});
