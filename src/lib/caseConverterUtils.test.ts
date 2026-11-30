import { describe, expect, it } from 'vitest';
import { transformTextCase } from './caseConverterUtils';

describe('caseConverterUtils', () => {
  it('converts uppercase, lowercase, and toggle case cleanly', () => {
    expect(transformTextCase('Halo Dunia!', 'upper')).toBe('HALO DUNIA!');
    expect(transformTextCase('HALO DUNIA!', 'lower')).toBe('halo dunia!');
    expect(transformTextCase('Halo Dunia', 'toggle')).toBe('hALO dUNIA');
  });

  it('preserves internal apostrophes and handles Unicode in capitalize and title case', () => {
    expect(transformTextCase("halo don't uji-coba API café", 'capital')).toBe(
      "Halo Don't Uji-Coba API Café"
    );
    expect(transformTextCase("HALO DON'T UJI-COBA CAFÉ", 'title')).toBe(
      "Halo Don't Uji-Coba Café"
    );
  });

  it('capitalizes sentence starts cleanly without breaking quotes or blank lines', () => {
    expect(transformTextCase('HALO DUNIA! APA KABAR?\n\n"INI KUTIPAN."', 'sentence')).toBe(
      'Halo dunia! Apa kabar?\n\n"Ini kutipan."'
    );
  });
});
