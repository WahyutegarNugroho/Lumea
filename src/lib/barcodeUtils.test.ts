import { describe, expect, it } from 'vitest';
import {
  BARCODE_SYMBOLOGIES,
  getBarcodeErrorKey,
  sanitizeBarcodeFilename,
  validateBarcodeInput,
} from './barcodeUtils';

describe('barcodeUtils', () => {
  it('validates symbology digit and character rules', () => {
    expect(validateBarcodeInput('code128', 'ABC-123')).toEqual({ valid: true });
    expect(validateBarcodeInput('code128', '   ')).toEqual({ valid: false, reason: 'empty' });
    expect(validateBarcodeInput('ean13', '1234567890')).toEqual({
      valid: false,
      reason: 'ean13_digits',
    });
    expect(validateBarcodeInput('ean13', '5901234123457')).toEqual({ valid: true });
    expect(validateBarcodeInput('ean8', '96385074')).toEqual({ valid: true });
    expect(validateBarcodeInput('upca', '012345678905')).toEqual({ valid: true });
    expect(validateBarcodeInput('itf14', '12345678901231')).toEqual({ valid: true });
    expect(validateBarcodeInput('code39', 'lower')).toEqual({
      valid: false,
      reason: 'code39_chars',
    });
    expect(validateBarcodeInput('code39', 'LUMEA-2026')).toEqual({ valid: true });
  });

  it('provides valid samples for every supported symbology', () => {
    for (const spec of BARCODE_SYMBOLOGIES) {
      expect(validateBarcodeInput(spec.id, spec.sample)).toEqual({ valid: true });
    }
  });

  it('maps validation reasons to i18n keys and sanitizes filenames', () => {
    expect(getBarcodeErrorKey('ean13_digits')).toBe('ui.barcode_err_ean13');
    expect(getBarcodeErrorKey('empty')).toBe('ui.barcode_content_empty');
    expect(sanitizeBarcodeFilename('SKU / 001?')).toBe('SKU-001');
    expect(sanitizeBarcodeFilename('   ')).toBe('barcode');
  });
});
