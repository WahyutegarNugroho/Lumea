export type BarcodeSymbologyId = 'code128' | 'ean13' | 'ean8' | 'upca' | 'code39' | 'itf14';

export const BARCODE_SCALES = [2, 4, 6] as const;
export type BarcodeScale = (typeof BARCODE_SCALES)[number];

export interface BarcodeSymbologySpec {
  id: BarcodeSymbologyId;
  sample: string;
  nameKey: string;
  descKey: string;
  nameFallback: string;
  descFallback: string;
}

export const BARCODE_SYMBOLOGIES: readonly BarcodeSymbologySpec[] = [
  {
    id: 'code128',
    sample: '1234567890',
    nameKey: 'ui.barcode_code128_name',
    descKey: 'ui.barcode_code128_desc',
    nameFallback: 'Code 128 (General)',
    descFallback: 'Supports all printable ASCII characters',
  },
  {
    id: 'ean13',
    sample: '5901234123457',
    nameKey: 'ui.barcode_ean13_name',
    descKey: 'ui.barcode_ean13_desc',
    nameFallback: 'EAN-13 (Retail)',
    descFallback: 'Requires 12 or 13 numeric digits',
  },
  {
    id: 'ean8',
    sample: '96385074',
    nameKey: 'ui.barcode_ean8_name',
    descKey: 'ui.barcode_ean8_desc',
    nameFallback: 'EAN-8 (Compact Retail)',
    descFallback: 'Requires 7 or 8 numeric digits',
  },
  {
    id: 'upca',
    sample: '012345678905',
    nameKey: 'ui.barcode_upca_name',
    descKey: 'ui.barcode_upca_desc',
    nameFallback: 'UPC-A (North America Retail)',
    descFallback: 'Requires 11 or 12 numeric digits',
  },
  {
    id: 'code39',
    sample: 'LUMEA-2026',
    nameKey: 'ui.barcode_code39_name',
    descKey: 'ui.barcode_code39_desc',
    nameFallback: 'Code 39 (Industrial)',
    descFallback: 'Uppercase A-Z, 0-9, space, and - . $ / + %',
  },
  {
    id: 'itf14',
    sample: '12345678901231',
    nameKey: 'ui.barcode_itf14_name',
    descKey: 'ui.barcode_itf14_desc',
    nameFallback: 'ITF-14 (Logistics)',
    descFallback: 'Requires 13 or 14 numeric digits',
  },
];

export type BarcodeValidationReason =
  | 'empty'
  | 'ascii'
  | 'ean13_digits'
  | 'ean8_digits'
  | 'upca_digits'
  | 'itf14_digits'
  | 'code39_chars';

export interface BarcodeValidationResult {
  valid: boolean;
  reason?: BarcodeValidationReason;
}

const CODE39_RE = /^[0-9A-Z \-.$/+%]+$/;
const PRINTABLE_ASCII_RE = /^[\x20-\x7E]+$/;

/**
 * Validates input strings against barcode symbology syntax rules before calling bwip-js.
 */
export function validateBarcodeInput(
  symbology: BarcodeSymbologyId,
  rawText: string
): BarcodeValidationResult {
  if (!rawText.trim()) {
    return { valid: false, reason: 'empty' };
  }

  switch (symbology) {
    case 'ean13':
      return /^\d{12,13}$/.test(rawText) ? { valid: true } : { valid: false, reason: 'ean13_digits' };
    case 'ean8':
      return /^\d{7,8}$/.test(rawText) ? { valid: true } : { valid: false, reason: 'ean8_digits' };
    case 'upca':
      return /^\d{11,12}$/.test(rawText) ? { valid: true } : { valid: false, reason: 'upca_digits' };
    case 'itf14':
      return /^\d{13,14}$/.test(rawText) ? { valid: true } : { valid: false, reason: 'itf14_digits' };
    case 'code39':
      return CODE39_RE.test(rawText) ? { valid: true } : { valid: false, reason: 'code39_chars' };
    case 'code128':
    default:
      return PRINTABLE_ASCII_RE.test(rawText) ? { valid: true } : { valid: false, reason: 'ascii' };
  }
}

export function getBarcodeErrorKey(reason: BarcodeValidationReason): string {
  switch (reason) {
    case 'empty':
      return 'ui.barcode_content_empty';
    case 'ean13_digits':
      return 'ui.barcode_err_ean13';
    case 'ean8_digits':
      return 'ui.barcode_err_ean8';
    case 'upca_digits':
      return 'ui.barcode_err_upca';
    case 'itf14_digits':
      return 'ui.barcode_err_itf14';
    case 'code39_chars':
      return 'ui.barcode_err_code39';
    case 'ascii':
    default:
      return 'ui.barcode_data_invalid';
  }
}

export function sanitizeBarcodeFilename(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  return cleaned.slice(0, 48) || 'barcode';
}
