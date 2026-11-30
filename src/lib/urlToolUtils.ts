export type UrlEncodeMode = 'component' | 'full';

export type UrlEncodeResult =
  | { ok: true; encoded: string }
  | { ok: false };

export type UrlDecodeResult =
  | { ok: true; decoded: string }
  | { ok: false };

/**
 * Encodes plain text or URLs using either `encodeURIComponent` (`component`)
 * or `encodeURI` (`full`). Handles lone surrogate errors gracefully.
 */
export function encodeUrlText(
  raw: string,
  mode: UrlEncodeMode = 'component'
): UrlEncodeResult {
  if (!raw) return { ok: true, encoded: '' };
  try {
    const encoded = mode === 'full' ? encodeURI(raw) : encodeURIComponent(raw);
    return { ok: true, encoded };
  } catch {
    return { ok: false };
  }
}

/**
 * Decodes percent-encoded URLs or query components safely without throwing.
 * When `treatPlusAsSpace` is enabled, `+` signs are converted to `%20` first.
 */
export function decodeUrlText(
  encoded: string,
  mode: UrlEncodeMode = 'component',
  treatPlusAsSpace: boolean = false
): UrlDecodeResult {
  if (!encoded) return { ok: true, decoded: '' };
  try {
    const normalized = treatPlusAsSpace ? encoded.replace(/\+/g, '%20') : encoded;
    const decoded =
      mode === 'full' ? decodeURI(normalized) : decodeURIComponent(normalized);
    return { ok: true, decoded };
  } catch {
    return { ok: false };
  }
}

/**
 * Returns a localized URL sample containing query parameters, spaces, and fragments.
 */
export function getUrlSample(lang: string): string {
  if (lang === 'id') {
    return 'https://lumea.app/cari?q=alat pengembang&pesan=Halo Dunia!#atas';
  }
  if (lang === 'es') {
    return 'https://lumea.app/buscar?q=herramientas web&nota=¡Hola Mundo!#arriba';
  }
  return 'https://lumea.app/search?q=developer tools&note=Hello World!#top';
}
