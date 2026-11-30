export const OCR_LANGUAGES = [
  { code: 'eng', name: 'English' },
  { code: 'ind', name: 'Bahasa Indonesia' },
  { code: 'spa', name: 'Español' },
] as const;

export type OcrLanguageCode = (typeof OCR_LANGUAGES)[number]['code'];

export interface OcrTextStats {
  words: number;
  characters: number;
}

/**
 * Strips non-printable/control noise from Tesseract output and normalizes blank lines.
 */
export function cleanOcrText(raw: string): string {
  return raw
    .replace(/[^\x20-\x7E\n\r\t\u00A0-\u00FF\u0100-\u017F\u0180-\u024F]/g, '')
    .replace(/[ \t]+\r?\n/g, '\n')
    .replace(/\n\s*\n/g, '\n\n')
    .trim();
}

export function getOcrTextStats(text: string): OcrTextStats {
  const trimmed = text.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  return {
    words,
    characters: text.length,
  };
}

/**
 * Applies in-place luminance thresholding to RGBA image data for faint/scanned documents.
 */
export function binarizeImageData(data: Uint8ClampedArray, threshold = 128): void {
  for (let i = 0; i < data.length; i += 4) {
    const avg = (data[i] + data[i + 1] + data[i + 2]) / 3;
    const val = avg > threshold ? 255 : 0;
    data[i] = val;
    data[i + 1] = val;
    data[i + 2] = val;
  }
}

export function buildOcrTxtFilename(originalName: string): string {
  const base = originalName.replace(/\.[^/.]+$/, '').trim() || 'extracted-text';
  const safeBase = base.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'extracted-text';
  return `${safeBase.slice(0, 48)}-ocr.txt`;
}
