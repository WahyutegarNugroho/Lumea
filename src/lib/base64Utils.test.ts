import { describe, it, expect } from 'vitest';
import {
  decodeBase64,
  encodeBase64,
  getBase64Sample,
  getTextByteLength,
} from './base64Utils';

describe('base64Utils', () => {
  it('encodes and decodes UTF-8 strings including emoji in standard mode', () => {
    const sample = 'Halo dunia! 🚀 Lumea — Café';
    const encoded = encodeBase64(sample, false);
    expect(encoded).toBe('SGFsbyBkdW5pYSEg8J+agCBMdW1lYSDigJQgQ2Fmw6k=');
    expect(decodeBase64(encoded)).toEqual({ ok: true, text: sample });
  });

  it('supports URL-safe Base64 without padding for encode and decode', () => {
    const payload = '{"sub":"123+456/789","ok":true}';
    const urlEncoded = encodeBase64(payload, true);
    expect(urlEncoded).not.toMatch(/[+/=]/);
    expect(decodeBase64(urlEncoded)).toEqual({ ok: true, text: payload });
  });

  it('returns explicit invalid_base64 and invalid_utf8 states instead of throwing', () => {
    expect(decodeBase64('')).toEqual({ ok: true, text: '' });
    expect(decodeBase64('!!!not-valid-base64!!!')).toEqual({
      ok: false,
      reason: 'invalid_base64',
    });
    expect(decodeBase64('ab===')).toEqual({
      ok: false,
      reason: 'invalid_base64',
    });
    expect(decodeBase64('//8=')).toEqual({
      ok: false,
      reason: 'invalid_utf8',
    });
  });

  it('calculates UTF-8 byte lengths and localized samples', () => {
    expect(getTextByteLength('Halo')).toBe(4);
    expect(getTextByteLength('🚀')).toBe(4);
    for (const lang of ['en', 'id', 'es']) {
      const sample = getBase64Sample(lang);
      const decoded = decodeBase64(encodeBase64(sample));
      expect(decoded).toEqual({ ok: true, text: sample });
    }
  });
});
