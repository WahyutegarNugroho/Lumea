export type CropAspectPreset = 'free' | '1:1' | '4:3' | '16:9' | '9:16' | '3:2';

export type CropDragHandle = 'move' | 'nw' | 'ne' | 'sw' | 'se';

export interface CropBoxPercent {
  x: number;
  y: number;
  width: number;
  height: number;
}

const ASPECT_MAP: Record<Exclude<CropAspectPreset, 'free'>, number> = {
  '1:1': 1,
  '4:3': 4 / 3,
  '16:9': 16 / 9,
  '9:16': 9 / 16,
  '3:2': 3 / 2,
};

export function getAspectNumericValue(preset: CropAspectPreset): number | null {
  if (preset === 'free') return null;
  return ASPECT_MAP[preset];
}

/**
 * Computes a centered crop rectangle (in 0-100 container percent coordinates) matching
 * the desired output pixel aspect ratio inside a container of `containerAspect` (width / height).
 */
export function fitCenteredCropForAspect(
  containerAspect: number,
  preset: CropAspectPreset
): CropBoxPercent {
  const targetRatio = getAspectNumericValue(preset);
  if (!targetRatio || !Number.isFinite(containerAspect) || containerAspect <= 0) {
    return { x: 10, y: 10, width: 80, height: 80 };
  }

  // In normalized percentage coordinates: (wPct * containerW) / (hPct * containerH) = targetRatio
  // => wPct / hPct = targetRatio / containerAspect
  const pctRatio = targetRatio / containerAspect;
  const maxSpan = 84;

  let width: number;
  let height: number;
  if (pctRatio >= 1) {
    width = maxSpan;
    height = maxSpan / pctRatio;
  } else {
    height = maxSpan;
    width = maxSpan * pctRatio;
  }

  width = Math.min(96, Math.max(8, width));
  height = Math.min(96, Math.max(8, height));

  return {
    x: (100 - width) / 2,
    y: (100 - height) / 2,
    width,
    height,
  };
}

export interface CropDragParams {
  prev: CropBoxPercent;
  dragType: CropDragHandle;
  pointerPct: { x: number; y: number };
  moveOffsetPct: { x: number; y: number };
  targetAspect: number | null;
  containerAspect: number;
  minSizePct?: number;
}

/**
 * Updates the crop box during move or corner drag while preserving opposite corner anchoring
 * and accurate aspect-ratio locking without jumping.
 */
export function computeCropDragUpdate({
  prev,
  dragType,
  pointerPct,
  moveOffsetPct,
  targetAspect,
  containerAspect,
  minSizePct = 5,
}: CropDragParams): CropBoxPercent {
  const safeMin = Math.max(2, minSizePct);

  if (dragType === 'move') {
    const x = Math.max(0, Math.min(pointerPct.x - moveOffsetPct.x, 100 - prev.width));
    const y = Math.max(0, Math.min(pointerPct.y - moveOffsetPct.y, 100 - prev.height));
    return { ...prev, x, y };
  }

  // Pin opposite corner in container percent coordinates
  const anchorX = dragType === 'nw' || dragType === 'sw' ? prev.x + prev.width : prev.x;
  const anchorY = dragType === 'nw' || dragType === 'ne' ? prev.y + prev.height : prev.y;

  const isLeftDrag = dragType === 'nw' || dragType === 'sw';
  const isTopDrag = dragType === 'nw' || dragType === 'ne';

  const clampedPtrX = Math.max(0, Math.min(100, pointerPct.x));
  const clampedPtrY = Math.max(0, Math.min(100, pointerPct.y));

  const maxAvailW = isLeftDrag ? anchorX : 100 - anchorX;
  const maxAvailH = isTopDrag ? anchorY : 100 - anchorY;

  let width = Math.max(safeMin, Math.min(maxAvailW, isLeftDrag ? anchorX - clampedPtrX : clampedPtrX - anchorX));
  let height = Math.max(safeMin, Math.min(maxAvailH, isTopDrag ? anchorY - clampedPtrY : clampedPtrY - anchorY));

  if (targetAspect !== null && containerAspect > 0) {
    const pctRatio = targetAspect / containerAspect;
    height = width / pctRatio;
    if (height > maxAvailH) {
      height = maxAvailH;
      width = height * pctRatio;
    }
    if (width > maxAvailW) {
      width = maxAvailW;
      height = width / pctRatio;
    }
    if (width < safeMin) {
      width = Math.min(safeMin, maxAvailW);
      height = width / pctRatio;
    }
    if (height < safeMin) {
      height = Math.min(safeMin, maxAvailH);
      width = height * pctRatio;
    }
  }

  const x = isLeftDrag ? anchorX - width : anchorX;
  const y = isTopDrag ? anchorY - height : anchorY;

  return {
    x: Math.max(0, Math.min(100 - width, x)),
    y: Math.max(0, Math.min(100 - height, y)),
    width,
    height,
  };
}

/**
 * Nudges or resets the crop box from keyboard arrow keys on the frame or handle.
 */
export function nudgeCropBox(
  prev: CropBoxPercent,
  dxPct: number,
  dyPct: number
): CropBoxPercent {
  const x = Math.max(0, Math.min(100 - prev.width, prev.x + dxPct));
  const y = Math.max(0, Math.min(100 - prev.height, prev.y + dyPct));
  return { ...prev, x, y };
}

/**
 * Converts percentage crop coordinates to exact clamped pixel coordinates for canvas export.
 */
export function computeCropPixelRect(
  crop: CropBoxPercent,
  imageWidth: number,
  imageHeight: number
): { sx: number; sy: number; sw: number; sh: number } {
  const safeImgW = Math.max(1, Math.round(imageWidth));
  const safeImgH = Math.max(1, Math.round(imageHeight));

  const sx = Math.max(0, Math.min(safeImgW - 1, Math.round((crop.x / 100) * safeImgW)));
  const sy = Math.max(0, Math.min(safeImgH - 1, Math.round((crop.y / 100) * safeImgH)));
  const sw = Math.max(1, Math.min(safeImgW - sx, Math.round((crop.width / 100) * safeImgW)));
  const sh = Math.max(1, Math.min(safeImgH - sy, Math.round((crop.height / 100) * safeImgH)));

  return { sx, sy, sw, sh };
}
