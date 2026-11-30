export const MAX_RESIZE_DIMENSION = 12000;

export const SCALE_PRESETS = [25, 50, 75, 100, 150, 200] as const;

export type ResizeOutputFormat = 'original' | 'image/png' | 'image/jpeg' | 'image/webp';

export function parseDimensionValue(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) return null;
  if (parsed < 1 || parsed > MAX_RESIZE_DIMENSION) return null;
  return parsed;
}

export function computeProportionalHeight(width: number, aspectRatio: number): number {
  if (!Number.isFinite(width) || width < 1) return 1;
  if (!Number.isFinite(aspectRatio) || aspectRatio <= 0) return Math.round(width);
  return Math.max(1, Math.min(MAX_RESIZE_DIMENSION, Math.round(width / aspectRatio)));
}

export function computeProportionalWidth(height: number, aspectRatio: number): number {
  if (!Number.isFinite(height) || height < 1) return 1;
  if (!Number.isFinite(aspectRatio) || aspectRatio <= 0) return Math.round(height);
  return Math.max(1, Math.min(MAX_RESIZE_DIMENSION, Math.round(height * aspectRatio)));
}

export function computeScaledDimensions(
  originalWidth: number,
  originalHeight: number,
  percent: number
): { width: number; height: number } {
  const factor = percent / 100;
  return {
    width: Math.max(1, Math.min(MAX_RESIZE_DIMENSION, Math.round(originalWidth * factor))),
    height: Math.max(1, Math.min(MAX_RESIZE_DIMENSION, Math.round(originalHeight * factor))),
  };
}

export function resolveOutputFormat(
  originalMime: string,
  choice: ResizeOutputFormat
): { mime: string; ext: string; supportsQuality: boolean } {
  let mime = choice === 'original' ? originalMime : choice;
  if (mime === 'image/jpg') mime = 'image/jpeg';

  if (mime === 'image/jpeg') {
    return { mime: 'image/jpeg', ext: 'jpg', supportsQuality: true };
  }
  if (mime === 'image/webp') {
    return { mime: 'image/webp', ext: 'webp', supportsQuality: true };
  }
  return { mime: 'image/png', ext: 'png', supportsQuality: false };
}

export function formatResizeBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}
