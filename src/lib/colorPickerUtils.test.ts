import { describe, expect, it } from 'vitest';
import {
  cmykToRgb,
  DEFAULT_PICKER_COLOR,
  fill2dFieldPixels,
  fillAxisStripPixels,
  formatCmykString,
  formatHslString,
  formatRgbString,
  generateRandomHexColor,
  generateShadesAndTints,
  getAxisCoordinates,
  getContrastRatio,
  getWcagLevel,
  hexToHsb,
  hexToHsl,
  hexToRgb,
  hsbToRgb,
  labToRgb,
  normalizeHexColor,
  resolveColorFromAxisCoordinates,
  rgbToCmyk,
  rgbToHsb,
  rgbToLab,
  snapHexWebSafe,
} from './colorPickerUtils';

describe('colorPickerUtils', () => {
  it('normalizes 3-digit and 6-digit HEX strings and rejects invalid input', () => {
    expect(normalizeHexColor(' #ccb6a3 ')).toBe('#CCB6A3');
    expect(normalizeHexColor('fff')).toBe('#FFFFFF');
    expect(normalizeHexColor('#abc')).toBe('#AABBCC');
    expect(normalizeHexColor('#12345')).toBeNull();
    expect(normalizeHexColor('not-a-color')).toBeNull();
  });

  it('converts Photoshop reference #CCB6A3 cleanly across RGB, HSB, CMYK, and Lab', () => {
    expect(hexToRgb(DEFAULT_PICKER_COLOR)).toEqual({ r: 204, g: 182, b: 163 });
    expect(hexToHsb(DEFAULT_PICKER_COLOR)).toEqual({ h: 28, s: 20, b: 80 });
    expect(rgbToCmyk(204, 182, 163)).toEqual({ c: 0, m: 11, y: 20, k: 20 });
    expect(cmykToRgb(0, 11, 20, 20)).toEqual({ r: 204, g: 182, b: 163 });

    const lab = rgbToLab(204, 182, 163);
    expect(lab.l).toBeGreaterThanOrEqual(75);
    expect(lab.l).toBeLessThanOrEqual(77);
    const roundTrip = labToRgb(lab.l, lab.a, lab.b);
    expect(Math.abs(roundTrip.r - 204)).toBeLessThanOrEqual(3);
    expect(Math.abs(roundTrip.g - 182)).toBeLessThanOrEqual(3);
    expect(Math.abs(roundTrip.b - 163)).toBeLessThanOrEqual(3);

    expect(formatRgbString('#10B981')).toBe('rgb(16, 185, 129)');
    expect(hexToHsl('#10B981')).toEqual({ h: 160, s: 84, l: 39 });
    expect(formatHslString('#10B981')).toBe('hsl(160, 84%, 39%)');
    expect(formatCmykString('#10B981')).toBe('cmyk(91%, 0%, 30%, 27%)');
  });

  it('calculates WCAG contrast ratio and level correctly', () => {
    expect(getContrastRatio('#FFFFFF', '#000000')).toBe(21);
    expect(getWcagLevel(21)).toBe('AAA');
    expect(getWcagLevel(4.6)).toBe('AA');
    expect(getWcagLevel(3.2)).toBe('AA Large');
    expect(getWcagLevel(2.5)).toBe('Fail');
  });

  it('snaps to web-safe palette and renders axis coordinates & pixel buffers cleanly', () => {
    expect(snapHexWebSafe('#10B981')).toBe('#00CC99');
    expect(hsbToRgb(28, 20, 80)).toEqual({ r: 204, g: 182, b: 163 });
    expect(rgbToHsb(204, 182, 163)).toEqual({ h: 28, s: 20, b: 80 });

    const coords = getAxisCoordinates('H', { h: 180, s: 50, b: 50 }, { r: 64, g: 128, b: 128 });
    expect(coords.x).toBeCloseTo(0.5, 2);
    expect(coords.y).toBeCloseTo(0.5, 2);
    expect(coords.slider).toBeCloseTo(0.5, 2);

    const resolved = resolveColorFromAxisCoordinates('H', 1, 0, 0, false);
    expect(resolved.hex).toBe('#FF0000');

    const fieldBuf = new Uint8ClampedArray(16 * 16 * 4);
    fill2dFieldPixels('H', 0, 16, 16, false, fieldBuf);
    expect(fieldBuf[0]).toBe(255); // top-left = white

    const stripBuf = new Uint8ClampedArray(4 * 16 * 4);
    fillAxisStripPixels('H', { h: 0, s: 100, b: 100 }, { r: 255, g: 0, b: 0 }, 4, 16, false, stripBuf);
    expect(stripBuf[0]).toBe(255);

    const scale = generateShadesAndTints(DEFAULT_PICKER_COLOR);
    expect(scale).toHaveLength(7);
    expect(generateRandomHexColor()).toMatch(/^#[0-9A-F]{6}$/);
  });
});
