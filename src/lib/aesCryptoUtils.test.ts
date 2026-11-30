import { describe, it, expect } from 'vitest';
import {
  decryptAesGcm,
  encryptAesGcm,
  generatePassphrase,
  getAesSamplePlaintext,
} from './aesCryptoUtils';

describe('aesCryptoUtils', () => {
  it('encrypts and decrypts UTF-8 text cleanly with AES-GCM 256-bit', async () => {
    const secret = 'kunci-rahasia-lumea-2026';
    const message = 'Rahasia Lumea 🚀 AES-GCM & UTF-8 Café';

    const cipher1 = await encryptAesGcm(message, secret);
    const cipher2 = await encryptAesGcm(message, secret);

    // Random salt + IV ensure two encryptions of the same message never match
    expect(cipher1).not.toBe(cipher2);

    const decoded = await decryptAesGcm(cipher1, secret);
    expect(decoded).toEqual({ ok: true, plaintext: message });
  });

  it('rejects wrong passphrase and tampered/invalid ciphertext gracefully', async () => {
    const cipher = await encryptAesGcm('payload aman', 'pass-1');

    expect(await decryptAesGcm(cipher, 'wrong-pass')).toEqual({
      ok: false,
      code: 'decrypt_failed',
    });

    // Tamper last byte of ciphertext
    const tampered = cipher.slice(0, -2) + (cipher.endsWith('AA') ? 'BB' : 'AA');
    const tamperedResult = await decryptAesGcm(tampered, 'pass-1');
    expect(tamperedResult.ok).toBe(false);

    expect(await decryptAesGcm('not-base64!!!', 'pass-1')).toEqual({
      ok: false,
      code: 'invalid_payload',
    });
    expect(await decryptAesGcm('', 'pass-1')).toEqual({
      ok: false,
      code: 'empty_input',
    });
  });

  it('generates cryptographically strong passphrases and localized samples', () => {
    const key1 = generatePassphrase(24);
    const key2 = generatePassphrase(24);
    expect(key1).toHaveLength(24);
    expect(key1).not.toBe(key2);

    for (const lang of ['en', 'id', 'es']) {
      expect(getAesSamplePlaintext(lang).length).toBeGreaterThan(20);
    }
  });
});
