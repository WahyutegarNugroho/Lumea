const PAYLOAD_VERSION = 0x01;
const SALT_BYTES = 16;
const IV_BYTES = 12;
const GCM_TAG_BYTES = 16;
const MIN_PAYLOAD_BYTES = 1 + SALT_BYTES + IV_BYTES + GCM_TAG_BYTES;
const PBKDF2_ITERATIONS = 210_000;

const UTF8_ENCODER = new TextEncoder();
const UTF8_DECODER = new TextDecoder('utf-8', { fatal: true });

export type AesCryptoErrorCode =
  | 'empty_input'
  | 'empty_passphrase'
  | 'invalid_payload'
  | 'decrypt_failed';

export type AesDecryptResult =
  | { ok: true; plaintext: string }
  | { ok: false; code: AesCryptoErrorCode };

function createOwnedBytes(length: number): Uint8Array<ArrayBuffer> {
  return new Uint8Array(new ArrayBuffer(length));
}

function toOwnedBytes(source: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = createOwnedBytes(source.byteLength);
  out.set(source);
  return out;
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  const CHUNK_SIZE = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK_SIZE));
  }
  return btoa(bin);
}

function base64ToBytes(encoded: string): Uint8Array<ArrayBuffer> | null {
  const compact = encoded.replace(/\s+/g, '');
  if (!compact || compact.length % 4 === 1) return null;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(compact)) return null;

  try {
    const bin = atob(compact);
    const bytes = createOwnedBytes(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

async function deriveAesKey(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
  usage: KeyUsage[]
): Promise<CryptoKey> {
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    toOwnedBytes(UTF8_ENCODER.encode(passphrase)),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return globalThis.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    usage
  );
}

/**
 * Encrypts UTF-8 plaintext using AES-GCM 256-bit and a PBKDF2-derived key
 * with a fresh random 16-byte salt and 12-byte IV per call.
 */
export async function encryptAesGcm(
  plaintext: string,
  passphrase: string
): Promise<string> {
  if (!plaintext) throw new Error('empty_input');
  if (!passphrase) throw new Error('empty_passphrase');

  const salt = globalThis.crypto.getRandomValues(createOwnedBytes(SALT_BYTES));
  const iv = globalThis.crypto.getRandomValues(createOwnedBytes(IV_BYTES));
  const key = await deriveAesKey(passphrase, salt, ['encrypt']);

  const plainBytes = toOwnedBytes(UTF8_ENCODER.encode(plaintext));
  const encryptedBuffer = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    plainBytes
  );
  const cipherBytes = new Uint8Array(encryptedBuffer);

  const payload = createOwnedBytes(1 + SALT_BYTES + IV_BYTES + cipherBytes.byteLength);
  payload[0] = PAYLOAD_VERSION;
  payload.set(salt, 1);
  payload.set(iv, 1 + SALT_BYTES);
  payload.set(cipherBytes, 1 + SALT_BYTES + IV_BYTES);

  return bytesToBase64(payload);
}

/**
 * Decrypts a Base64 AES-GCM payload created by `encryptAesGcm`.
 */
export async function decryptAesGcm(
  encodedPayload: string,
  passphrase: string
): Promise<AesDecryptResult> {
  if (!encodedPayload.trim()) return { ok: false, code: 'empty_input' };
  if (!passphrase) return { ok: false, code: 'empty_passphrase' };

  const payload = base64ToBytes(encodedPayload);
  if (
    !payload ||
    payload.byteLength < MIN_PAYLOAD_BYTES ||
    payload[0] !== PAYLOAD_VERSION
  ) {
    return { ok: false, code: 'invalid_payload' };
  }

  const salt = toOwnedBytes(payload.subarray(1, 1 + SALT_BYTES));
  const iv = toOwnedBytes(payload.subarray(1 + SALT_BYTES, 1 + SALT_BYTES + IV_BYTES));
  const cipherBytes = toOwnedBytes(payload.subarray(1 + SALT_BYTES + IV_BYTES));

  try {
    const key = await deriveAesKey(passphrase, salt, ['decrypt']);
    const decryptedBuffer = await globalThis.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      cipherBytes
    );
    const plaintext = UTF8_DECODER.decode(new Uint8Array(decryptedBuffer));
    return { ok: true, plaintext };
  } catch {
    return { ok: false, code: 'decrypt_failed' };
  }
}

const KEY_ALPHABET =
  'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*-_';

/**
 * Generates a cryptographically random passphrase via Web Crypto API
 * using rejection sampling to avoid modulo bias.
 */
export function generatePassphrase(length: number = 24): string {
  const safeLength = Math.max(12, Math.min(64, length));
  const alphabetLen = KEY_ALPHABET.length;
  const maxValidByte = Math.floor(256 / alphabetLen) * alphabetLen;
  let result = '';
  while (result.length < safeLength) {
    const batch = globalThis.crypto.getRandomValues(createOwnedBytes((safeLength - result.length) * 2));
    for (let i = 0; i < batch.length && result.length < safeLength; i++) {
      if (batch[i] < maxValidByte) {
        result += KEY_ALPHABET[batch[i] % alphabetLen];
      }
    }
  }
  return result;
}

/**
 * Returns a localized starter plaintext message for testing AES encryption.
 */
export function getAesSamplePlaintext(lang: string): string {
  if (lang === 'id') {
    return '{"pesan":"Kunci API rahasia atau catatan sensitif terenkripsi AES-GCM 256-bit lokal."}';
  }
  if (lang === 'es') {
    return '{"mensaje":"Nota privada o token cifrado localmente con AES-GCM de 256 bits."}';
  }
  return '{"message":"Private note or token encrypted locally with 256-bit AES-GCM."}';
}
