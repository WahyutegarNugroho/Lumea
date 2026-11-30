const UTF8_ENCODER = new TextEncoder();
const UTF8_DECODER = new TextDecoder('utf-8', { fatal: true });

export type DecodeBase64Result =
  | { ok: true; text: string }
  | { ok: false; reason: 'invalid_base64' | 'invalid_utf8' };

/**
 * Encodes a UTF-8 string into standard or URL-safe Base64.
 */
export function encodeBase64(text: string, urlSafe: boolean = false): string {
  if (!text) return '';
  const bytes = UTF8_ENCODER.encode(text);
  let bin = '';
  const CHUNK_SIZE = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK_SIZE));
  }
  const standard = btoa(bin);
  if (!urlSafe) return standard;
  return standard.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

/**
 * Decodes standard or URL-safe Base64 back into UTF-8 text with explicit error status.
 */
export function decodeBase64(encoded: string): DecodeBase64Result {
  const compact = encoded.replace(/\s+/g, '');
  if (!compact) return { ok: true, text: '' };

  let normalized = compact.replace(/-/g, '+').replace(/_/g, '/');
  const mod = normalized.length % 4;
  if (mod === 1) {
    return { ok: false, reason: 'invalid_base64' };
  }
  if (mod === 2) normalized += '==';
  else if (mod === 3) normalized += '=';

  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(normalized)) {
    return { ok: false, reason: 'invalid_base64' };
  }

  let bin: string;
  try {
    bin = atob(normalized);
  } catch {
    return { ok: false, reason: 'invalid_base64' };
  }

  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }

  try {
    return { ok: true, text: UTF8_DECODER.decode(bytes) };
  } catch {
    return { ok: false, reason: 'invalid_utf8' };
  }
}

/**
 * Computes character count and UTF-8 byte size for Base64/plain panels.
 */
export function getTextByteLength(text: string): number {
  return UTF8_ENCODER.encode(text).length;
}

/**
 * Returns a localized starter sample string for Base64 encoding tests.
 */
export function getBase64Sample(lang: string): string {
  if (lang === 'id') {
    return 'Halo Lumea! Teks UTF-8 (✓) dienkode aman secara lokal di browser.';
  }
  if (lang === 'es') {
    return '¡Hola Lumea! Texto UTF-8 (✓) codificado localmente en tu navegador.';
  }
  return 'Hello Lumea! UTF-8 text (✓) encoded safely inside your browser.';
}
