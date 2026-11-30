export type TargetImageFormat = 'png' | 'jpg' | 'webp' | 'ico';
export type JpgBackgroundColor = '#ffffff' | '#000000';
export type IcoSizeOption = 'multi' | 32 | 64 | 128 | 256;

export const TARGET_IMAGE_FORMATS: readonly TargetImageFormat[] = ['png', 'jpg', 'webp', 'ico'];
export const ICO_MULTI_SIZES = [16, 32, 48, 256] as const;

export function getTargetMimeType(format: TargetImageFormat): string {
  if (format === 'jpg') return 'image/jpeg';
  if (format === 'webp') return 'image/webp';
  if (format === 'ico') return 'image/x-icon';
  return 'image/png';
}

export function isLossyTargetFormat(format: TargetImageFormat): boolean {
  return format === 'jpg' || format === 'webp';
}

export function getIcoSizesForOption(option: IcoSizeOption): readonly number[] {
  if (option === 'multi') return ICO_MULTI_SIZES;
  return [option];
}

export function computeContainPlacement(
  srcW: number,
  srcH: number,
  boxSize: number
): { dx: number; dy: number; dw: number; dh: number } {
  const safeW = Math.max(1, srcW);
  const safeH = Math.max(1, srcH);
  const scale = Math.min(boxSize / safeW, boxSize / safeH);
  const dw = Math.max(1, Math.round(safeW * scale));
  const dh = Math.max(1, Math.round(safeH * scale));
  return {
    dx: Math.round((boxSize - dw) / 2),
    dy: Math.round((boxSize - dh) / 2),
    dw,
    dh,
  };
}

export interface IcoPngEntry {
  size: number;
  pngData: Uint8Array;
}

/**
 * Encodes one or more square PNG buffers into a valid Windows/Favicon `.ico` binary
 * (6-byte ICONDIR header + 16-byte ICONDIRENTRY table + PNG image payloads).
 */
export function encodePngEntriesToIco(entries: readonly IcoPngEntry[]): Uint8Array {
  if (entries.length === 0) {
    throw new Error('At least one PNG entry is required to build an ICO file');
  }

  const headerSize = 6;
  const dirEntrySize = 16;
  const dirTotalSize = dirEntrySize * entries.length;
  const payloadTotalSize = entries.reduce((sum, entry) => sum + entry.pngData.byteLength, 0);
  const totalBytes = headerSize + dirTotalSize + payloadTotalSize;

  const out = new Uint8Array(totalBytes);
  const view = new DataView(out.buffer);

  // ICONDIR header: reserved = 0, type = 1 (ICO), count = entries.length
  view.setUint16(0, 0, true);
  view.setUint16(2, 1, true);
  view.setUint16(4, entries.length, true);

  let dataOffset = headerSize + dirTotalSize;

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const encodedSide = entry.size >= 256 ? 0 : Math.max(1, Math.round(entry.size));
    const entryOffset = headerSize + i * dirEntrySize;

    out[entryOffset] = encodedSide; // width (0 means 256)
    out[entryOffset + 1] = encodedSide; // height (0 means 256)
    out[entryOffset + 2] = 0; // color palette count
    out[entryOffset + 3] = 0; // reserved
    view.setUint16(entryOffset + 4, 1, true); // color planes
    view.setUint16(entryOffset + 6, 32, true); // bits per pixel
    view.setUint32(entryOffset + 8, entry.pngData.byteLength, true); // image payload bytes
    view.setUint32(entryOffset + 12, dataOffset, true); // payload byte offset

    out.set(entry.pngData, dataOffset);
    dataOffset += entry.pngData.byteLength;
  }

  return out;
}

export function buildConvertedFilename(originalName: string, targetFormat: TargetImageFormat): string {
  const cleaned = originalName.trim() || 'image';
  const lastDot = cleaned.lastIndexOf('.');
  const stem = lastDot > 0 ? cleaned.slice(0, lastDot) : cleaned;
  return `converted-${stem}.${targetFormat}`;
}

export function deduplicateZipFilename(filename: string, usedNames: Set<string>): string {
  if (!usedNames.has(filename)) {
    usedNames.add(filename);
    return filename;
  }

  const lastDot = filename.lastIndexOf('.');
  const stem = lastDot > 0 ? filename.slice(0, lastDot) : filename;
  const ext = lastDot > 0 ? filename.slice(lastDot) : '';

  let counter = 2;
  let candidate = `${stem} (${counter})${ext}`;
  while (usedNames.has(candidate)) {
    counter += 1;
    candidate = `${stem} (${counter})${ext}`;
  }
  usedNames.add(candidate);
  return candidate;
}

export function computeSizeDeltaPercent(originalBytes: number, convertedBytes: number): number {
  if (!Number.isFinite(originalBytes) || originalBytes <= 0) return 0;
  return Math.round(((convertedBytes - originalBytes) / originalBytes) * 100);
}
