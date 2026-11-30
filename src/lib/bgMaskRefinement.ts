/**
 * Pure pixel-level alpha mask refinement, edge defringing, and background color decontamination
 * for client-side image segmentation (RMBG-1.4).
 */

export interface RefinementResult {
  baseMask: Uint8Array;
  cleanRgba: Uint8ClampedArray;
  isUniformBackground: boolean;
  bgColor: [number, number, number];
}

export interface AlphaAdjustmentOptions {
  /** Edge blur feather radius in pixels (0 to 4). */
  smoothness: number;
  /** Edge expand/shrink offset (-0.5 to 0.5). Positive expands foreground, negative shrinks. */
  expansion: number;
  /** Refinement slope multiplier (0.5 to 2.0). Higher = crisper edges, lower = softer gradient. */
  refinement: number;
}

/**
 * Computes refined alpha mask and background-decontaminated RGBA pixels from raw model probability output.
 */
export function refineMaskAndDecontaminate(
  imgData: Uint8Array | Uint8ClampedArray,
  rawMask: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  channels: number
): RefinementResult {
  const totalPixels = width * height;
  const maskData = new Uint8Array(rawMask);
  const cleanRgba = new Uint8ClampedArray(totalPixels * 4);

  // Copy RGB channels into output RGBA (alpha will be populated after refinement)
  for (let i = 0; i < totalPixels; i++) {
    const srcIdx = i * channels;
    const dstIdx = i * 4;
    cleanRgba[dstIdx] = imgData[srcIdx];
    cleanRgba[dstIdx + 1] = imgData[srcIdx + 1];
    cleanRgba[dstIdx + 2] = imgData[srcIdx + 2];
    cleanRgba[dstIdx + 3] = maskData[i];
  }

  if (width <= 0 || height <= 0) {
    return { baseMask: maskData, cleanRgba, isUniformBackground: false, bgColor: [255, 255, 255] };
  }

  // Sample perimeter points to estimate whether the background is relatively uniform
  const samplePoints: Array<[number, number]> = [
    [0, 0],
    [width - 1, 0],
    [0, height - 1],
    [width - 1, height - 1],
    [Math.floor(width / 2), 0],
    [0, Math.floor(height / 2)],
    [width - 1, Math.floor(height / 2)],
    [Math.floor(width / 2), height - 1],
    [Math.floor(width / 4), 0],
    [Math.floor((3 * width) / 4), 0],
  ];

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  for (const [sx, sy] of samplePoints) {
    const idx = (sy * width + sx) * channels;
    sumR += imgData[idx];
    sumG += imgData[idx + 1];
    sumB += imgData[idx + 2];
  }
  const bgR = sumR / samplePoints.length;
  const bgG = sumG / samplePoints.length;
  const bgB = sumB / samplePoints.length;
  const bgColor: [number, number, number] = [Math.round(bgR), Math.round(bgG), Math.round(bgB)];

  let variance = 0;
  for (const [sx, sy] of samplePoints) {
    const idx = (sy * width + sx) * channels;
    const dist = Math.hypot(imgData[idx] - bgR, imgData[idx + 1] - bgG, imgData[idx + 2] - bgB);
    variance += dist * dist;
  }
  const stdDev = Math.sqrt(variance / samplePoints.length);
  const isUniformBackground = stdDev < 30;

  if (!isUniformBackground) {
    for (let i = 0; i < totalPixels; i++) {
      if (maskData[i] < 14) {
        maskData[i] = 0;
      }
      cleanRgba[i * 4 + 3] = maskData[i];
    }
    return { baseMask: maskData, cleanRgba, isUniformBackground: false, bgColor };
  }

  // Stage 1: Distance from estimated background and pixel luminance
  const distBg = new Float32Array(totalPixels);
  const lum = new Float32Array(totalPixels);
  for (let i = 0; i < totalPixels; i++) {
    const pidx = i * channels;
    const r = imgData[pidx];
    const g = imgData[pidx + 1];
    const b = imgData[pidx + 2];
    distBg[i] = Math.hypot(r - bgR, g - bgG, b - bgB);
    lum[i] = r * 0.299 + g * 0.587 + b * 0.114;
  }

  // Stage 2: Exterior flood fill from image edges using a zero-allocation Int32Array queue
  const isExteriorBg = new Uint8Array(totalPixels);
  const visited = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);
  let head = 0;
  let tail = 0;

  const enqueueIfBg = (x: number, y: number) => {
    const idx = y * width + x;
    if (visited[idx]) return;
    visited[idx] = 1;
    if (distBg[idx] < 40 && rawMask[idx] < 200) {
      isExteriorBg[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < width; x++) {
    enqueueIfBg(x, 0);
    enqueueIfBg(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    enqueueIfBg(0, y);
    enqueueIfBg(width - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % width;
    const y = (idx - x) / width;

    if (x > 0) enqueueIfBg(x - 1, y);
    if (x < width - 1) enqueueIfBg(x + 1, y);
    if (y > 0) enqueueIfBg(x, y - 1);
    if (y < height - 1) enqueueIfBg(x, y + 1);
  }

  for (let i = 0; i < totalPixels; i++) {
    if (isExteriorBg[i]) {
      maskData[i] = 0;
    } else if (distBg[i] < 20 && rawMask[i] < 150) {
      maskData[i] = 0;
    }
  }

  // Stage 3: Detect mask boundary pixels for targeted edge defringing
  const isEdge = new Uint8Array(totalPixels);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (maskData[idx] === 0) continue;
      if (
        (x > 0 && maskData[idx - 1] === 0) ||
        (x < width - 1 && maskData[idx + 1] === 0) ||
        (y > 0 && maskData[idx - width] === 0) ||
        (y < height - 1 && maskData[idx + width] === 0)
      ) {
        isEdge[idx] = 1;
      }
    }
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (!isEdge[idx]) continue;

      // Preserve genuinely strong foreground edges (e.g. white eyes, highlights)
      if (rawMask[idx] > 180 && distBg[idx] > 20) {
        continue;
      }

      if (distBg[idx] < 40) {
        maskData[idx] = 0;
        continue;
      }

      // Suppress light anti-aliased fringe along dark foreground contours
      let minNeighborLum = 255;
      if (x + 1 < width && maskData[idx + 1] > 0 && !isEdge[idx + 1]) {
        minNeighborLum = Math.min(minNeighborLum, lum[idx + 1]);
      }
      if (x - 1 >= 0 && maskData[idx - 1] > 0 && !isEdge[idx - 1]) {
        minNeighborLum = Math.min(minNeighborLum, lum[idx - 1]);
      }
      if (y + 1 < height && maskData[idx + width] > 0 && !isEdge[idx + width]) {
        minNeighborLum = Math.min(minNeighborLum, lum[idx + width]);
      }
      if (y - 1 >= 0 && maskData[idx - width] > 0 && !isEdge[idx - width]) {
        minNeighborLum = Math.min(minNeighborLum, lum[idx - width]);
      }

      if (minNeighborLum < 70 && lum[idx] > 130) {
        maskData[idx] = 0;
        continue;
      }

      if (distBg[idx] < 65) {
        const factor = (distBg[idx] - 40) / 25;
        maskData[idx] = Math.round(maskData[idx] * factor);
      }
    }
  }

  // Stage 4: Filter isolated low-confidence alpha specks & decontaminate edge RGB channels
  const bgChannels = [bgR, bgG, bgB];
  for (let i = 0; i < totalPixels; i++) {
    if (maskData[i] < 18) {
      maskData[i] = 0;
    }

    const alpha = maskData[i] / 255;
    const dstIdx = i * 4;
    cleanRgba[dstIdx + 3] = maskData[i];

    if (alpha > 0 && alpha < 0.98) {
      for (let c = 0; c < 3; c++) {
        const unmixed = (cleanRgba[dstIdx + c] - (1 - alpha) * bgChannels[c]) / alpha;
        cleanRgba[dstIdx + c] = Math.max(0, Math.min(255, Math.round(unmixed)));
      }
    }
  }

  return { baseMask: maskData, cleanRgba, isUniformBackground: true, bgColor };
}

/**
 * Separable horizontal/vertical box blur applied only to a 1D alpha array for fast feathering.
 */
function blurAlphaBuffer(
  alpha: Uint8Array,
  width: number,
  height: number,
  radius: number
): Uint8Array {
  const r = Math.max(1, Math.round(radius));
  const temp = new Uint8Array(width * height);
  const out = new Uint8Array(width * height);
  const windowSize = r * 2 + 1;

  // Horizontal pass
  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    let sum = 0;
    for (let dx = -r; dx <= r; dx++) {
      const sx = Math.max(0, Math.min(width - 1, dx));
      sum += alpha[rowOffset + sx];
    }
    for (let x = 0; x < width; x++) {
      temp[rowOffset + x] = Math.round(sum / windowSize);
      const outX = Math.max(0, x - r);
      const inX = Math.min(width - 1, x + r + 1);
      sum += alpha[rowOffset + inX] - alpha[rowOffset + outX];
    }
  }

  // Vertical pass
  for (let x = 0; x < width; x++) {
    let sum = 0;
    for (let dy = -r; dy <= r; dy++) {
      const sy = Math.max(0, Math.min(height - 1, dy));
      sum += temp[sy * width + x];
    }
    for (let y = 0; y < height; y++) {
      out[y * width + x] = Math.round(sum / windowSize);
      const outY = Math.max(0, y - r);
      const inY = Math.min(height - 1, y + r + 1);
      sum += temp[inY * width + x] - temp[outY * width + x];
    }
  }

  return out;
}

/**
 * Applies interactive user slider adjustments (edge smoothness, expand/shrink, and refinement contrast)
 * onto an existing base alpha mask without re-running the AI model.
 */
export function buildAdjustedRgba(
  cleanRgba: Uint8ClampedArray,
  baseMask: Uint8Array,
  width: number,
  height: number,
  options: AlphaAdjustmentOptions
): Uint8ClampedArray {
  const totalPixels = width * height;
  const out = new Uint8ClampedArray(cleanRgba);

  const isDefault =
    options.smoothness === 0 &&
    Math.abs(options.expansion) < 0.001 &&
    Math.abs(options.refinement - 1) < 0.001;

  if (isDefault) {
    for (let i = 0; i < totalPixels; i++) {
      out[i * 4 + 3] = baseMask[i];
    }
    return out;
  }

  const feathered =
    options.smoothness >= 0.5
      ? blurAlphaBuffer(baseMask, width, height, options.smoothness)
      : baseMask;

  const offset = options.expansion * 120;
  const slope = Math.max(0.4, Math.min(2.5, options.refinement));

  for (let i = 0; i < totalPixels; i++) {
    const raw = feathered[i];
    if (raw === 0 && offset <= 0) {
      out[i * 4 + 3] = 0;
      continue;
    }
    const shifted = raw + offset;
    const centered = (shifted - 127.5) * slope + 127.5;
    out[i * 4 + 3] = Math.max(0, Math.min(255, Math.round(centered)));
  }

  return out;
}
