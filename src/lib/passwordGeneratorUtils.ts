export interface PasswordOptions {
  length: number;
  upper: boolean;
  lower: boolean;
  numbers: boolean;
  symbols: boolean;
  excludeAmbiguous?: boolean;
}

export type PasswordStrength = 'weak' | 'fair' | 'strong' | 'very-strong';

export interface EntropyReport {
  bits: number;
  poolSize: number;
  strength: PasswordStrength;
}

const RAW_CHAR_SETS = {
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  lower: 'abcdefghijklmnopqrstuvwxyz',
  numbers: '0123456789',
  symbols: '!@#$%^&*()-_=+[]{};:,.<>?',
} as const;

const AMBIGUOUS_CHARS = new Set(['0', 'O', 'o', '1', 'l', 'I']);

function filterAmbiguous(chars: string, exclude: boolean): string {
  if (!exclude) return chars;
  return Array.from(chars)
    .filter((ch) => !AMBIGUOUS_CHARS.has(ch))
    .join('');
}

function getActiveSets(options: Omit<PasswordOptions, 'length'>): string[] {
  const exclude = Boolean(options.excludeAmbiguous);
  const sets: string[] = [];

  if (options.upper) sets.push(filterAmbiguous(RAW_CHAR_SETS.upper, exclude));
  if (options.lower) sets.push(filterAmbiguous(RAW_CHAR_SETS.lower, exclude));
  if (options.numbers) sets.push(filterAmbiguous(RAW_CHAR_SETS.numbers, exclude));
  if (options.symbols) sets.push(filterAmbiguous(RAW_CHAR_SETS.symbols, exclude));

  if (sets.length === 0) {
    sets.push(filterAmbiguous(RAW_CHAR_SETS.lower, exclude));
  }

  return sets.filter((s) => s.length > 0);
}

/**
 * Generates an unbiased uniform random integer in [0, max) using Web Crypto rejection sampling.
 */
function getUnbiasedRandomInt(max: number): number {
  if (max <= 1) return 0;
  const maxUint = 0x1_0000_0000;
  const limit = Math.floor(maxUint / max) * max;
  const buf = new Uint32Array(1);

  while (true) {
    globalThis.crypto.getRandomValues(buf);
    if (buf[0] < limit) {
      return buf[0] % max;
    }
  }
}

/**
 * Computes cryptographic entropy (bits) and qualitative strength level from active sets and length.
 */
export function calculatePasswordEntropy(
  length: number,
  options: Omit<PasswordOptions, 'length'>
): EntropyReport {
  const safeLength = Math.max(4, Math.min(64, Math.round(length)));
  const pool = getActiveSets(options).join('');
  const poolSize = pool.length;
  const bits = poolSize > 1 ? Math.round(safeLength * Math.log2(poolSize)) : 0;

  let strength: PasswordStrength = 'very-strong';
  if (bits < 40) strength = 'weak';
  else if (bits < 65) strength = 'fair';
  else if (bits < 96) strength = 'strong';

  return { bits, poolSize, strength };
}

/**
 * Generates a cryptographically secure random password with zero modulo bias
 * and guaranteed representation from each enabled character class.
 */
export function generateSecurePassword(options: PasswordOptions): string {
  const safeLength = Math.max(4, Math.min(64, Math.round(options.length)));
  const activeSets = getActiveSets(options);
  const fullPool = activeSets.join('');

  const chars: string[] = [];

  // Guarantee at least one character from each enabled class when length allows
  const guaranteedCount = Math.min(safeLength, activeSets.length);
  for (let i = 0; i < guaranteedCount; i++) {
    const set = activeSets[i];
    chars.push(set[getUnbiasedRandomInt(set.length)]);
  }

  while (chars.length < safeLength) {
    chars.push(fullPool[getUnbiasedRandomInt(fullPool.length)]);
  }

  // Cryptographic Fisher-Yates shuffle
  for (let i = chars.length - 1; i > 0; i--) {
    const j = getUnbiasedRandomInt(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join('');
}
