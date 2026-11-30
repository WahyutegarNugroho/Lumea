export const DEFAULT_PICKER_COLOR = '#CCB6A3';
export const MAX_COLOR_HISTORY = 12;
export const COLOR_HISTORY_STORAGE_KEY = 'lumea_color_picker_history_v1';

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface HslColor {
  h: number;
  s: number;
  l: number;
}

export interface HsbColor {
  h: number;
  s: number;
  b: number;
}

export interface CmykColor {
  c: number;
  m: number;
  y: number;
  k: number;
}

export interface LabColor {
  l: number;
  a: number;
  b: number;
}

export type PickerAxis = 'H' | 'S' | 'B' | 'R' | 'G' | 'B_RGB';

export type WcagLevel = 'AAA' | 'AA' | 'AA Large' | 'Fail';

export function clamp(val: number, min: number, max: number): number {
  if (Number.isNaN(val)) return min;
  return Math.max(min, Math.min(max, val));
}

/**
 * Normalizes 3-digit or 6-digit HEX strings (with or without leading '#') to uppercase '#RRGGBB'.
 */
export function normalizeHexColor(input: string): string | null {
  const cleaned = input.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(cleaned)) {
    const expanded = cleaned
      .split('')
      .map((ch) => ch + ch)
      .join('');
    return `#${expanded.toUpperCase()}`;
  }
  if (/^[0-9a-f]{6}$/i.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  return null;
}

export function hexToRgb(hex: string): RgbColor {
  const norm = normalizeHexColor(hex);
  if (!norm) return { r: 0, g: 0, b: 0 };
  const raw = norm.slice(1);
  return {
    r: parseInt(raw.slice(0, 2), 16),
    g: parseInt(raw.slice(2, 4), 16),
    b: parseInt(raw.slice(4, 6), 16),
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (v: number) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function snapByteWebSafe(v: number): number {
  return clamp(Math.round(v / 51) * 51, 0, 255);
}

export function snapRgbWebSafe(rgb: RgbColor): RgbColor {
  return {
    r: snapByteWebSafe(rgb.r),
    g: snapByteWebSafe(rgb.g),
    b: snapByteWebSafe(rgb.b),
  };
}

export function snapHexWebSafe(hex: string): string {
  const safe = snapRgbWebSafe(hexToRgb(hex));
  return rgbToHex(safe.r, safe.g, safe.b);
}

export function rgbToHsb(r: number, g: number, b: number): HsbColor {
  const rn = clamp(r, 0, 255) / 255;
  const gn = clamp(g, 0, 255) / 255;
  const bn = clamp(b, 0, 255) / 255;

  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }

  const s = max === 0 ? 0 : (d / max) * 100;
  const v = max * 100;

  return {
    h: Math.round(h) % 360,
    s: Math.round(s),
    b: Math.round(v),
  };
}

export function hsbToRgb(h: number, s: number, b: number): RgbColor {
  const hue = ((h % 360) + 360) % 360;
  const sat = clamp(s, 0, 100) / 100;
  const val = clamp(b, 0, 100) / 100;

  const c = val * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = val - c;

  let rp = 0;
  let gp = 0;
  let bp = 0;

  if (hue < 60) {
    rp = c;
    gp = x;
  } else if (hue < 120) {
    rp = x;
    gp = c;
  } else if (hue < 180) {
    gp = c;
    bp = x;
  } else if (hue < 240) {
    gp = x;
    bp = c;
  } else if (hue < 300) {
    rp = x;
    bp = c;
  } else {
    rp = c;
    bp = x;
  }

  return {
    r: Math.round((rp + m) * 255),
    g: Math.round((gp + m) * 255),
    b: Math.round((bp + m) * 255),
  };
}

export function hexToHsb(hex: string): HsbColor {
  const { r, g, b } = hexToRgb(hex);
  return rgbToHsb(r, g, b);
}

export function hsbToHex(h: number, s: number, b: number): string {
  const { r, g, b: blue } = hsbToRgb(h, s, b);
  return rgbToHex(r, g, blue);
}

export function hexToHsl(hex: string): HslColor {
  let { r, g, b } = hexToRgb(hex);
  r /= 255;
  g /= 255;
  b /= 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
        break;
      case g:
        h = ((b - r) / d + 2) / 6;
        break;
      case b:
        h = ((r - g) / d + 4) / 6;
        break;
    }
  }

  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = clamp(s, 0, 100) / 100;
  const light = clamp(l, 0, 100) / 100;

  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = light - c / 2;

  let rPrime = 0;
  let gPrime = 0;
  let bPrime = 0;

  if (hue < 60) {
    rPrime = c;
    gPrime = x;
  } else if (hue < 120) {
    rPrime = x;
    gPrime = c;
  } else if (hue < 180) {
    gPrime = c;
    bPrime = x;
  } else if (hue < 240) {
    gPrime = x;
    bPrime = c;
  } else if (hue < 300) {
    rPrime = x;
    bPrime = c;
  } else {
    rPrime = c;
    bPrime = x;
  }

  return rgbToHex((rPrime + m) * 255, (gPrime + m) * 255, (bPrime + m) * 255);
}

export function rgbToCmyk(r: number, g: number, b: number): CmykColor {
  const rn = clamp(r, 0, 255) / 255;
  const gn = clamp(g, 0, 255) / 255;
  const bn = clamp(b, 0, 255) / 255;

  const k = 1 - Math.max(rn, gn, bn);
  if (k >= 1 - 1e-6) {
    return { c: 0, m: 0, y: 0, k: 100 };
  }

  const c = (1 - rn - k) / (1 - k);
  const m = (1 - gn - k) / (1 - k);
  const y = (1 - bn - k) / (1 - k);

  return {
    c: Math.round(c * 100),
    m: Math.round(m * 100),
    y: Math.round(y * 100),
    k: Math.round(k * 100),
  };
}

export function cmykToRgb(c: number, m: number, y: number, k: number): RgbColor {
  const cn = clamp(c, 0, 100) / 100;
  const mn = clamp(m, 0, 100) / 100;
  const yn = clamp(y, 0, 100) / 100;
  const kn = clamp(k, 0, 100) / 100;

  return {
    r: Math.round(255 * (1 - cn) * (1 - kn)),
    g: Math.round(255 * (1 - mn) * (1 - kn)),
    b: Math.round(255 * (1 - yn) * (1 - kn)),
  };
}

function srgbByteToLinear(byte: number): number {
  const v = clamp(byte, 0, 255) / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function linearToSrgbByte(linear: number): number {
  const v = clamp(linear, 0, 1);
  const srgb = v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
  return Math.round(clamp(srgb, 0, 1) * 255);
}

/**
 * Converts sRGB (0..255) to CIE L*a*b* using D65 standard illuminant.
 */
export function rgbToLab(r: number, g: number, b: number): LabColor {
  const rl = srgbByteToLinear(r);
  const gl = srgbByteToLinear(g);
  const bl = srgbByteToLinear(b);

  // sRGB -> XYZ (D65 reference white: X=0.95047, Y=1.00000, Z=1.08883)
  const x = (rl * 0.4124564 + gl * 0.3575761 + bl * 0.1804375) / 0.95047;
  const y = (rl * 0.2126729 + gl * 0.7151522 + bl * 0.072175) / 1.0;
  const z = (rl * 0.0193339 + gl * 0.119192 + bl * 0.9503041) / 1.08883;

  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);

  return {
    l: Math.round(116 * fy - 16),
    a: Math.round(clamp(500 * (fx - fy), -128, 127)),
    b: Math.round(clamp(200 * (fy - fz), -128, 127)),
  };
}

/**
 * Converts CIE L*a*b* (D65) back to clamped sRGB (0..255).
 */
export function labToRgb(l: number, a: number, b: number): RgbColor {
  const ln = clamp(l, 0, 100);
  const an = clamp(a, -128, 127);
  const bn = clamp(b, -128, 127);

  const fy = (ln + 16) / 116;
  const fx = an / 500 + fy;
  const fz = fy - bn / 200;

  const invF = (t: number) => {
    const t3 = t * t * t;
    return t3 > 0.008856 ? t3 : (t - 16 / 116) / 7.787;
  };

  const x = invF(fx) * 0.95047;
  const y = invF(fy) * 1.0;
  const z = invF(fz) * 1.08883;

  const rl = x * 3.2404542 + y * -1.5371385 + z * -0.4985314;
  const gl = x * -0.969266 + y * 1.8760108 + z * 0.041556;
  const bl = x * 0.0556434 + y * -0.2040259 + z * 1.0572252;

  return {
    r: linearToSrgbByte(rl),
    g: linearToSrgbByte(gl),
    b: linearToSrgbByte(bl),
  };
}

export function formatRgbString(hex: string): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgb(${r}, ${g}, ${b})`;
}

export function formatHslString(hex: string): string {
  const { h, s, l } = hexToHsl(hex);
  return `hsl(${h}, ${s}%, ${l}%)`;
}

export function formatCmykString(hex: string): string {
  const { r, g, b } = hexToRgb(hex);
  const { c, m, y, k } = rgbToCmyk(r, g, b);
  return `cmyk(${c}%, ${m}%, ${y}%, ${k}%)`;
}

function linearizeChannel(channelByte: number): number {
  const c = channelByte / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/**
 * Calculates WCAG 2.x relative luminance in the range [0, 1].
 */
export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  return (
    0.2126 * linearizeChannel(r) +
    0.7152 * linearizeChannel(g) +
    0.0722 * linearizeChannel(b)
  );
}

/**
 * Calculates WCAG 2.x contrast ratio between two HEX colors, rounded to 2 decimals.
 */
export function getContrastRatio(hex1: string, hex2: string): number {
  const l1 = getRelativeLuminance(hex1);
  const l2 = getRelativeLuminance(hex2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  const raw = (lighter + 0.05) / (darker + 0.05);
  return Math.round(raw * 100) / 100;
}

export function getWcagLevel(ratio: number): WcagLevel {
  if (ratio >= 7) return 'AAA';
  if (ratio >= 4.5) return 'AA';
  if (ratio >= 3) return 'AA Large';
  return 'Fail';
}

export function getAccessibleTextColor(bgHex: string): '#FFFFFF' | '#111827' {
  const whiteContrast = getContrastRatio(bgHex, '#FFFFFF');
  const darkContrast = getContrastRatio(bgHex, '#111827');
  return whiteContrast >= darkContrast ? '#FFFFFF' : '#111827';
}

const LIGHTNESS_STOPS = [92, 80, 66, 50, 38, 26, 16] as const;

export function generateShadesAndTints(hex: string): string[] {
  const { h, s } = hexToHsl(hex);
  return LIGHTNESS_STOPS.map((light) => hslToHex(h, s, light));
}

export function generateRandomHexColor(): string {
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.getRandomValues === 'function'
  ) {
    const bytes = new Uint8Array(3);
    globalThis.crypto.getRandomValues(bytes);
    return rgbToHex(bytes[0], bytes[1], bytes[2]);
  }
  const rand = () => Math.floor(Math.random() * 256);
  return rgbToHex(rand(), rand(), rand());
}

/**
 * Maps normalized 2D field coordinates (x: 0..1, y: 0..1 top->bottom) and strip coordinate (slider: 0..1 top->bottom)
 * into concrete HSB + RGB values for the chosen Photoshop projection axis.
 */
export function resolveColorFromAxisCoordinates(
  axis: PickerAxis,
  xNorm: number,
  yNorm: number,
  sliderNorm: number,
  webSafe = false
): { hsb: HsbColor; rgb: RgbColor; hex: string } {
  const x = clamp(xNorm, 0, 1);
  const yInv = clamp(1 - yNorm, 0, 1);
  const sInv = clamp(1 - sliderNorm, 0, 1);

  let hsb: HsbColor;
  let rgb: RgbColor;

  switch (axis) {
    case 'H': {
      hsb = { h: Math.round(sInv * 360) % 360, s: Math.round(x * 100), b: Math.round(yInv * 100) };
      rgb = hsbToRgb(sInv * 360, x * 100, yInv * 100);
      break;
    }
    case 'S': {
      hsb = { h: Math.round(x * 360) % 360, s: Math.round(sInv * 100), b: Math.round(yInv * 100) };
      rgb = hsbToRgb(x * 360, sInv * 100, yInv * 100);
      break;
    }
    case 'B': {
      hsb = { h: Math.round(x * 360) % 360, s: Math.round(yInv * 100), b: Math.round(sInv * 100) };
      rgb = hsbToRgb(x * 360, yInv * 100, sInv * 100);
      break;
    }
    case 'R': {
      rgb = {
        r: Math.round(sInv * 255),
        g: Math.round(yInv * 255),
        b: Math.round(x * 255),
      };
      hsb = rgbToHsb(rgb.r, rgb.g, rgb.b);
      break;
    }
    case 'G': {
      rgb = {
        r: Math.round(yInv * 255),
        g: Math.round(sInv * 255),
        b: Math.round(x * 255),
      };
      hsb = rgbToHsb(rgb.r, rgb.g, rgb.b);
      break;
    }
    case 'B_RGB': {
      rgb = {
        r: Math.round(x * 255),
        g: Math.round(yInv * 255),
        b: Math.round(sInv * 255),
      };
      hsb = rgbToHsb(rgb.r, rgb.g, rgb.b);
      break;
    }
  }

  if (webSafe) {
    rgb = snapRgbWebSafe(rgb);
    hsb = rgbToHsb(rgb.r, rgb.g, rgb.b);
  }

  return { hsb, rgb, hex: rgbToHex(rgb.r, rgb.g, rgb.b) };
}

/**
 * Computes normalized (0..1) cursor positions for the 2D field and vertical slider from current HSB + RGB state.
 */
export function getAxisCoordinates(
  axis: PickerAxis,
  hsb: HsbColor,
  rgb: RgbColor
): { x: number; y: number; slider: number } {
  switch (axis) {
    case 'H':
      return {
        x: clamp(hsb.s / 100, 0, 1),
        y: clamp(1 - hsb.b / 100, 0, 1),
        slider: clamp(1 - hsb.h / 360, 0, 1),
      };
    case 'S':
      return {
        x: clamp(hsb.h / 360, 0, 1),
        y: clamp(1 - hsb.b / 100, 0, 1),
        slider: clamp(1 - hsb.s / 100, 0, 1),
      };
    case 'B':
      return {
        x: clamp(hsb.h / 360, 0, 1),
        y: clamp(1 - hsb.s / 100, 0, 1),
        slider: clamp(1 - hsb.b / 100, 0, 1),
      };
    case 'R':
      return {
        x: clamp(rgb.b / 255, 0, 1),
        y: clamp(1 - rgb.g / 255, 0, 1),
        slider: clamp(1 - rgb.r / 255, 0, 1),
      };
    case 'G':
      return {
        x: clamp(rgb.b / 255, 0, 1),
        y: clamp(1 - rgb.r / 255, 0, 1),
        slider: clamp(1 - rgb.g / 255, 0, 1),
      };
    case 'B_RGB':
      return {
        x: clamp(rgb.r / 255, 0, 1),
        y: clamp(1 - rgb.g / 255, 0, 1),
        slider: clamp(1 - rgb.b / 255, 0, 1),
      };
  }
}

/**
 * Fills an RGBA Uint8ClampedArray for the 2D Photoshop color field.
 */
export function fill2dFieldPixels(
  axis: PickerAxis,
  sliderNorm: number,
  width: number,
  height: number,
  webSafe: boolean,
  data: Uint8ClampedArray
): void {
  const sInv = clamp(1 - sliderNorm, 0, 1);
  const wDenom = Math.max(1, width - 1);
  const hDenom = Math.max(1, height - 1);

  for (let py = 0; py < height; py++) {
    const yInv = 1 - py / hDenom;
    for (let px = 0; px < width; px++) {
      const x = px / wDenom;
      let rgb: RgbColor;

      if (axis === 'H') rgb = hsbToRgb(sInv * 360, x * 100, yInv * 100);
      else if (axis === 'S') rgb = hsbToRgb(x * 360, sInv * 100, yInv * 100);
      else if (axis === 'B') rgb = hsbToRgb(x * 360, yInv * 100, sInv * 100);
      else if (axis === 'R') rgb = { r: Math.round(sInv * 255), g: Math.round(yInv * 255), b: Math.round(x * 255) };
      else if (axis === 'G') rgb = { r: Math.round(yInv * 255), g: Math.round(sInv * 255), b: Math.round(x * 255) };
      else rgb = { r: Math.round(x * 255), g: Math.round(yInv * 255), b: Math.round(sInv * 255) };

      if (webSafe) rgb = snapRgbWebSafe(rgb);

      const offset = (py * width + px) * 4;
      data[offset] = rgb.r;
      data[offset + 1] = rgb.g;
      data[offset + 2] = rgb.b;
      data[offset + 3] = 255;
    }
  }
}

/**
 * Fills an RGBA Uint8ClampedArray for the vertical Photoshop axis strip.
 */
export function fillAxisStripPixels(
  axis: PickerAxis,
  hsb: HsbColor,
  rgb: RgbColor,
  width: number,
  height: number,
  webSafe: boolean,
  data: Uint8ClampedArray
): void {
  const hDenom = Math.max(1, height - 1);

  for (let py = 0; py < height; py++) {
    const sInv = 1 - py / hDenom;
    let c: RgbColor;

    if (axis === 'H') c = hsbToRgb(sInv * 360, 100, 100);
    else if (axis === 'S') c = hsbToRgb(hsb.h, sInv * 100, hsb.b);
    else if (axis === 'B') c = hsbToRgb(hsb.h, hsb.s, sInv * 100);
    else if (axis === 'R') c = { r: Math.round(sInv * 255), g: rgb.g, b: rgb.b };
    else if (axis === 'G') c = { r: rgb.r, g: Math.round(sInv * 255), b: rgb.b };
    else c = { r: rgb.r, g: rgb.g, b: Math.round(sInv * 255) };

    if (webSafe) c = snapRgbWebSafe(c);

    for (let px = 0; px < width; px++) {
      const offset = (py * width + px) * 4;
      data[offset] = c.r;
      data[offset + 1] = c.g;
      data[offset + 2] = c.b;
      data[offset + 3] = 255;
    }
  }
}
