export type ImageBase64Format = 'data-uri' | 'raw' | 'html-img' | 'css-url';

export const MAX_IMAGE_FILE_BYTES = 25 * 1024 * 1024;

const SUPPORTED_MIME_SET = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/svg+xml',
  'image/gif',
  'image/x-icon',
  'image/vnd.microsoft.icon',
]);

const SUPPORTED_EXT_REGEX = /\.(png|jpe?g|webp|svg|gif|ico)$/i;

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Validates whether a File appears to be a supported raster or vector image.
 */
export function isSupportedImageFile(file: { name: string; type: string }): boolean {
  if (file.type) {
    if (SUPPORTED_MIME_SET.has(file.type.toLowerCase())) return true;
  }
  return SUPPORTED_EXT_REGEX.test(file.name);
}

/**
 * Extracts the raw Base64 payload from a Data URI string.
 */
export function extractRawBase64(dataUri: string): string {
  const commaIdx = dataUri.indexOf(',');
  if (commaIdx === -1) return dataUri.trim();
  return dataUri.slice(commaIdx + 1).trim();
}

/**
 * Formats a Data URI into a developer-ready snippet matching the chosen output tab.
 */
export function formatImageBase64Snippet(
  format: ImageBase64Format,
  dataUri: string,
  metadata?: { fileName?: string; width?: number; height?: number }
): string {
  if (!dataUri) return '';

  if (format === 'raw') {
    return extractRawBase64(dataUri);
  }

  if (format === 'html-img') {
    const cleanAlt = escapeHtmlAttr(
      (metadata?.fileName || 'image').replace(/\.[^.]+$/, '')
    );
    const dimAttrs =
      metadata?.width && metadata?.height
        ? ` width="${metadata.width}" height="${metadata.height}"`
        : '';
    return `<img src="${escapeHtmlAttr(dataUri)}" alt="${cleanAlt}"${dimAttrs} />`;
  }

  if (format === 'css-url') {
    return `background-image: url("${dataUri}");`;
  }

  return dataUri;
}

/**
 * Computes percentage size increase of Base64 relative to original binary bytes.
 */
export function calculateBase64OverheadPercent(
  originalBytes: number,
  base64Length: number
): number {
  if (originalBytes <= 0) return 0;
  return Math.round(((base64Length - originalBytes) / originalBytes) * 100);
}

/**
 * Reads an image File into a Data URI using browser FileReader.
 */
export function readFileAsDataUri(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read file as Data URI'));
      }
    };
    reader.onerror = () => reject(reader.error || new Error('File read error'));
    reader.readAsDataURL(file);
  });
}

/**
 * Creates a clean local sample SVG File so users can test immediately without uploading.
 */
export function createSampleImageFile(): File {
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">',
    '<rect width="160" height="160" rx="32" fill="#0B57D0"/>',
    '<circle cx="80" cy="64" r="24" fill="#D3E3FD"/>',
    '<path d="M40 124c8-20 24-30 40-30s32 10 40 30" fill="#7FCFFF"/>',
    '</svg>',
  ].join('');
  return new File([svg], 'lumea-sample.svg', { type: 'image/svg+xml' });
}
