export type QrErrorCorrectionLevel = 'L' | 'M' | 'Q' | 'H';

export const QR_ERROR_CORRECTION_OPTIONS: readonly {
  level: QrErrorCorrectionLevel;
  redundancy: string;
}[] = [
  { level: 'L', redundancy: '7%' },
  { level: 'M', redundancy: '15%' },
  { level: 'Q', redundancy: '25%' },
  { level: 'H', redundancy: '30%' },
];

export const QR_SIZE_PRESETS = [512, 1000, 2000] as const;

export const DEFAULT_QR_TEXT = 'https://lumea.app';
export const DEFAULT_QR_FG = '#000000';
export const DEFAULT_QR_BG = '#ffffff';

const HEX_6_RE = /^#([0-9a-fA-F]{6})$/;
const HEX_3_RE = /^#([0-9a-fA-F]{3})$/;

/**
 * Normalizes a `#RGB` or `#RRGGBB` hex string (with or without leading `#`) to lowercase `#rrggbb`.
 * Returns `null` for incomplete or invalid hex values.
 */
export function normalizeHexColor(raw: string): string | null {
  const trimmed = raw.trim();
  const prefixed = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;

  if (HEX_6_RE.test(prefixed)) {
    return prefixed.toLowerCase();
  }

  const shortMatch = HEX_3_RE.exec(prefixed);
  if (shortMatch) {
    const [r, g, b] = shortMatch[1].toLowerCase().split('');
    return `#${r}${r}${g}${g}${b}${b}`;
  }

  return null;
}

function linearizeChannel(channelByte: number): number {
  const srgb = channelByte / 255;
  return srgb <= 0.03928 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
}

/**
 * Computes WCAG 2.x relative luminance (0 to 1) from a valid hex color.
 */
export function getRelativeLuminance(hex: string): number {
  const normalized = normalizeHexColor(hex);
  if (!normalized) return 0;

  const r = parseInt(normalized.slice(1, 3), 16);
  const g = parseInt(normalized.slice(3, 5), 16);
  const b = parseInt(normalized.slice(5, 7), 16);

  return (
    0.2126 * linearizeChannel(r) +
    0.7152 * linearizeChannel(g) +
    0.0722 * linearizeChannel(b)
  );
}

/**
 * Computes WCAG contrast ratio (1.0 to 21.0) between two hex colors.
 */
export function getContrastRatio(fgHex: string, bgHex: string): number {
  const l1 = getRelativeLuminance(fgHex);
  const l2 = getRelativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Math.round(((lighter + 0.05) / (darker + 0.05)) * 100) / 100;
}

export interface QrContrastEvaluation {
  ratio: number;
  isScannable: boolean;
}

/**
 * Evaluates whether QR foreground and background colors provide enough luminance contrast
 * for reliable camera scanning (minimum 3.0:1).
 */
export function evaluateQrContrast(fgHex: string, bgHex: string): QrContrastEvaluation {
  const ratio = getContrastRatio(fgHex, bgHex);
  return {
    ratio,
    isScannable: ratio >= 3,
  };
}

export function isQrContentValid(value: string): boolean {
  return value.trim().length > 0;
}
