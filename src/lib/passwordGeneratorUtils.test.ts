import { describe, it, expect } from 'vitest';
import {
  calculatePasswordEntropy,
  generateSecurePassword,
} from './passwordGeneratorUtils';

describe('passwordGeneratorUtils', () => {
  it('guarantees exact requested length and inclusion of all enabled character sets', () => {
    for (let run = 0; run < 20; run++) {
      const pwd = generateSecurePassword({
        length: 8,
        upper: true,
        lower: true,
        numbers: true,
        symbols: true,
      });
      expect(pwd).toHaveLength(8);
      expect(/[A-Z]/.test(pwd)).toBe(true);
      expect(/[a-z]/.test(pwd)).toBe(true);
      expect(/[0-9]/.test(pwd)).toBe(true);
      expect(/[^A-Za-z0-9]/.test(pwd)).toBe(true);
    }
  });

  it('excludes ambiguous characters when requested', () => {
    for (let run = 0; run < 15; run++) {
      const pwd = generateSecurePassword({
        length: 40,
        upper: true,
        lower: true,
        numbers: true,
        symbols: false,
        excludeAmbiguous: true,
      });
      expect(pwd).toHaveLength(40);
      expect(/[0Oo1lI]/.test(pwd)).toBe(false);
    }
  });

  it('computes accurate entropy bits and strength tiers', () => {
    const weak = calculatePasswordEntropy(6, {
      upper: false,
      lower: true,
      numbers: false,
      symbols: false,
    });
    expect(weak.strength).toBe('weak');
    expect(weak.bits).toBeLessThan(40);

    const strong = calculatePasswordEntropy(16, {
      upper: true,
      lower: true,
      numbers: true,
      symbols: true,
    });
    expect(strong.strength).toBe('very-strong');
    expect(strong.bits).toBeGreaterThanOrEqual(96);
    expect(strong.poolSize).toBe(26 + 26 + 10 + 25);
  });
});
