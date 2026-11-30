import { describe, it, expect } from 'vitest';
import {
  decodeUrlText,
  encodeUrlText,
  getUrlSample,
} from './urlToolUtils';

describe('urlToolUtils', () => {
  it('encodes and decodes component vs full URI modes accurately', () => {
    const url = 'https://lumea.app/search?q=hello world&lang=en#top';

    const comp = encodeUrlText(url, 'component');
    expect(comp).toEqual({
      ok: true,
      encoded: 'https%3A%2F%2Flumea.app%2Fsearch%3Fq%3Dhello%20world%26lang%3Den%23top',
    });

    const full = encodeUrlText(url, 'full');
    expect(full).toEqual({
      ok: true,
      encoded: 'https://lumea.app/search?q=hello%20world&lang=en#top',
    });

    if (comp.ok) {
      expect(decodeUrlText(comp.encoded, 'component')).toEqual({
        ok: true,
        decoded: url,
      });
    }
    if (full.ok) {
      expect(decodeUrlText(full.encoded, 'full')).toEqual({
        ok: true,
        decoded: url,
      });
    }
  });

  it('supports optional + as space decoding without corrupting literal %2B', () => {
    expect(decodeUrlText('a+b%2Bc', 'component', true)).toEqual({
      ok: true,
      decoded: 'a b+c',
    });
    expect(decodeUrlText('a+b%2Bc', 'component', false)).toEqual({
      ok: true,
      decoded: 'a+b+c',
    });
  });

  it('handles malformed percent encoding and lone surrogates without throwing', () => {
    expect(decodeUrlText('https://lumea.app/?bad=%ZZ', 'component')).toEqual({
      ok: false,
    });
    expect(encodeUrlText('\uD800', 'component')).toEqual({
      ok: false,
    });
  });

  it('provides localized sample URLs across en, id, es', () => {
    for (const lang of ['en', 'id', 'es']) {
      const sample = getUrlSample(lang);
      const res = encodeUrlText(sample, 'full');
      expect(res.ok).toBe(true);
    }
  });
});
