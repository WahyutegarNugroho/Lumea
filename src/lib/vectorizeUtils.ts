export const MAX_TRACE_DIMENSION = 1280;

export type VectorPresetId = 'default' | 'logo' | 'photo' | 'bw';

export interface VectorPresetConfig {
  colors: number;
  blur: number;
  curveTolerance: number;
  pathOmit: number;
}

export interface VectorPreset extends VectorPresetConfig {
  id: VectorPresetId;
  nameKey: string;
}

export const VECTOR_PRESETS: readonly VectorPreset[] = [
  {
    id: 'default',
    nameKey: 'ui.vector_preset_default',
    colors: 16,
    blur: 0,
    curveTolerance: 0.75,
    pathOmit: 8,
  },
  {
    id: 'logo',
    nameKey: 'ui.vector_preset_logo',
    colors: 6,
    blur: 0,
    curveTolerance: 0.5,
    pathOmit: 12,
  },
  {
    id: 'photo',
    nameKey: 'ui.vector_preset_photo',
    colors: 48,
    blur: 1,
    curveTolerance: 0.5,
    pathOmit: 6,
  },
  {
    id: 'bw',
    nameKey: 'ui.vector_preset_bw',
    colors: 2,
    blur: 0,
    curveTolerance: 0.75,
    pathOmit: 8,
  },
];

export function createInitialPresetConfigs(): Record<VectorPresetId, VectorPresetConfig> {
  return {
    default: { ...VECTOR_PRESETS[0] },
    logo: { ...VECTOR_PRESETS[1] },
    photo: { ...VECTOR_PRESETS[2] },
    bw: { ...VECTOR_PRESETS[3] },
  };
}

export interface ImageTracerPaletteColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface ImageTracerOptions {
  viewbox: boolean;
  desc: boolean;
  numberofcolors: number;
  blurradius: number;
  blurdelta: number;
  pathomit: number;
  ltres: number;
  qtres: number;
  roundcoords: number;
  strokewidth: number;
  colorsampling: number;
  mincolorratio: number;
  colorquantcycles: number;
  pal?: ImageTracerPaletteColor[];
}

export interface TracedPathSegment {
  type: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  x3?: number;
  y3?: number;
}

export interface TracedPath {
  segments: TracedPathSegment[];
  holechildren: number[];
  isholepath?: boolean;
}

export interface TracedVectorData {
  width: number;
  height: number;
  palette: ImageTracerPaletteColor[];
  layers: TracedPath[][];
}

export function buildImageTracerOptions(
  presetId: VectorPresetId,
  config: VectorPresetConfig,
  overridePalette?: ImageTracerPaletteColor[]
): ImageTracerOptions {
  const customPalette =
    overridePalette && overridePalette.length > 0
      ? overridePalette
      : presetId === 'bw' && config.colors === 2
        ? [
            { r: 0, g: 0, b: 0, a: 255 },
            { r: 255, g: 255, b: 255, a: 255 },
          ]
        : undefined;

  return {
    viewbox: true,
    desc: false,
    numberofcolors: config.colors,
    blurradius: config.blur,
    blurdelta: 24,
    // Despeckling is handled upstream via hole-free connected-component merging,
    // so only degenerate <= 2-segment micro-loops remain filtered here.
    pathomit: config.pathOmit > 0 ? 3 : 0,
    ltres: config.curveTolerance,
    qtres: config.curveTolerance,
    roundcoords: 2,
    strokewidth: 0.5,
    colorsampling: 2,
    mincolorratio: 0,
    colorquantcycles: customPalette && presetId === 'bw' && config.colors === 2 ? 1 : 3,
    pal: customPalette,
  };
}

/**
 * Edge-preserving 3x3 selective denoise pass that flattens subtle JPEG grain and
 * gradient banding before color quantization while keeping sharp edges crisp.
 */
export function edgePreservingDenoise(
  source: Uint8ClampedArray,
  width: number,
  height: number,
  threshold = 28
): Uint8ClampedArray {
  if (width < 3 || height < 3 || threshold <= 0) {
    return new Uint8ClampedArray(source);
  }

  const out = new Uint8ClampedArray(source.length);
  out.set(source);

  const offsets = [
    [-1, -1],
    [0, -1],
    [1, -1],
    [-1, 0],
    [0, 0],
    [1, 0],
    [-1, 1],
    [0, 1],
    [1, 1],
  ];

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const centerIdx = (y * width + x) * 4;
      const cr = source[centerIdx];
      const cg = source[centerIdx + 1];
      const cb = source[centerIdx + 2];
      const ca = source[centerIdx + 3];

      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let aSum = 0;
      let count = 0;

      for (let k = 0; k < offsets.length; k++) {
        const nx = x + offsets[k][0];
        const ny = y + offsets[k][1];
        const nIdx = (ny * width + nx) * 4;
        const nr = source[nIdx];
        const ng = source[nIdx + 1];
        const nb = source[nIdx + 2];
        const na = source[nIdx + 3];

        const diff =
          Math.abs(nr - cr) + Math.abs(ng - cg) + Math.abs(nb - cb) + Math.abs(na - ca);
        if (diff <= threshold) {
          rSum += nr;
          gSum += ng;
          bSum += nb;
          aSum += na;
          count++;
        }
      }

      if (count > 1) {
        out[centerIdx] = Math.round(rSum / count);
        out[centerIdx + 1] = Math.round(gSum / count);
        out[centerIdx + 2] = Math.round(bSum / count);
        out[centerIdx + 3] = Math.round(aSum / count);
      }
    }
  }

  return out;
}

interface ColorBucket {
  pixels: number[];
}

function getBucketStats(
  pixels: number[],
  data: Uint8ClampedArray
): { channel: number; range: number; midpoint: number } {
  let minR = 255;
  let maxR = 0;
  let minG = 255;
  let maxG = 0;
  let minB = 255;
  let maxB = 0;

  for (let i = 0; i < pixels.length; i++) {
    const idx = pixels[i];
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    if (r < minR) minR = r;
    if (r > maxR) maxR = r;
    if (g < minG) minG = g;
    if (g > maxG) maxG = g;
    if (b < minB) minB = b;
    if (b > maxB) maxB = b;
  }

  const rRange = maxR - minR;
  const gRange = maxG - minG;
  const bRange = maxB - minB;

  if (rRange >= gRange && rRange >= bRange) {
    return { channel: 0, range: rRange, midpoint: (minR + maxR) / 2 };
  }
  if (gRange >= rRange && gRange >= bRange) {
    return { channel: 1, range: gRange, midpoint: (minG + maxG) / 2 };
  }
  return { channel: 2, range: bRange, midpoint: (minB + maxB) / 2 };
}

/**
 * Extracts a balanced Median-Cut seed palette across sampled image pixels using
 * value-midpoint splitting so smaller high-contrast details keep color slots even
 * on large dark or uniform backgrounds.
 */
export function extractMedianCutPalette(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  targetColors: number
): ImageTracerPaletteColor[] {
  const totalPixels = width * height;
  const maxSamples = 36000;
  const stride = Math.max(1, Math.floor(totalPixels / maxSamples));

  const opaqueOffsets: number[] = [];
  let hasTransparent = false;

  for (let p = 0; p < totalPixels; p += stride) {
    const idx = p * 4;
    if (data[idx + 3] < 128) {
      hasTransparent = true;
    } else {
      opaqueOffsets.push(idx);
    }
  }

  if (opaqueOffsets.length === 0) {
    return [{ r: 0, g: 0, b: 0, a: 0 }];
  }

  const opaqueBudget = Math.max(1, targetColors - (hasTransparent ? 1 : 0));
  const buckets: ColorBucket[] = [{ pixels: opaqueOffsets }];

  while (buckets.length < opaqueBudget) {
    let bestIdx = -1;
    let bestRange = -1;
    let bestChannel = 0;
    let bestMidpoint = 127.5;

    for (let i = 0; i < buckets.length; i++) {
      if (buckets[i].pixels.length < 2) continue;
      const { channel, range, midpoint } = getBucketStats(buckets[i].pixels, data);
      if (range > bestRange) {
        bestRange = range;
        bestIdx = i;
        bestChannel = channel;
        bestMidpoint = midpoint;
      }
    }

    if (bestIdx === -1 || bestRange <= 0) break;

    const chosen = buckets.splice(bestIdx, 1)[0];
    const left: number[] = [];
    const right: number[] = [];

    for (let i = 0; i < chosen.pixels.length; i++) {
      const px = chosen.pixels[i];
      if (data[px + bestChannel] <= bestMidpoint) {
        left.push(px);
      } else {
        right.push(px);
      }
    }

    if (left.length === 0 || right.length === 0) {
      chosen.pixels.sort((a, b) => data[a + bestChannel] - data[b + bestChannel]);
      const mid = Math.floor(chosen.pixels.length / 2);
      buckets.push({ pixels: chosen.pixels.slice(0, mid) });
      buckets.push({ pixels: chosen.pixels.slice(mid) });
    } else {
      buckets.push({ pixels: left });
      buckets.push({ pixels: right });
    }
  }

  const palette: ImageTracerPaletteColor[] = buckets.map((bucket) => {
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    for (let i = 0; i < bucket.pixels.length; i++) {
      const idx = bucket.pixels[i];
      rSum += data[idx];
      gSum += data[idx + 1];
      bSum += data[idx + 2];
    }
    const len = bucket.pixels.length;
    return {
      r: Math.round(rSum / len),
      g: Math.round(gSum / len),
      b: Math.round(bSum / len),
      a: 255,
    };
  });

  if (hasTransparent) {
    palette.push({ r: 0, g: 0, b: 0, a: 0 });
  }

  return palette;
}

/**
 * Merges small connected islands on ImageTracer's padded color-index matrix into their
 * dominant neighboring color index so noise removal never leaves transparent pinholes.
 */
export function despeckleIndexedGrid(grid: number[][], minIslandArea: number): void {
  if (minIslandArea <= 1 || grid.length < 3 || grid[0].length < 3) return;

  const paddedH = grid.length;
  const paddedW = grid[0].length;
  const visited = new Uint8Array(paddedW * paddedH);
  const stack = new Int32Array(paddedW * paddedH);
  const component = new Int32Array(paddedW * paddedH);
  const neighborCounts = new Map<number, number>();

  for (let sy = 1; sy < paddedH - 1; sy++) {
    for (let sx = 1; sx < paddedW - 1; sx++) {
      const startFlat = sy * paddedW + sx;
      if (visited[startFlat]) continue;

      const colorIdx = grid[sy][sx];
      if (colorIdx < 0) continue;

      visited[startFlat] = 1;
      let sp = 0;
      let compLen = 0;
      stack[sp++] = startFlat;
      neighborCounts.clear();

      while (sp > 0) {
        const curr = stack[--sp];
        component[compLen++] = curr;

        const cy = Math.floor(curr / paddedW);
        const cx = curr - cy * paddedW;

        const neighbors = [
          [cx - 1, cy],
          [cx + 1, cy],
          [cx, cy - 1],
          [cx, cy + 1],
        ];

        for (let n = 0; n < 4; n++) {
          const nx = neighbors[n][0];
          const ny = neighbors[n][1];
          if (nx < 1 || nx >= paddedW - 1 || ny < 1 || ny >= paddedH - 1) continue;

          const nColor = grid[ny][nx];
          if (nColor < 0) continue;

          if (nColor === colorIdx) {
            const nFlat = ny * paddedW + nx;
            if (!visited[nFlat]) {
              visited[nFlat] = 1;
              stack[sp++] = nFlat;
            }
          } else {
            neighborCounts.set(nColor, (neighborCounts.get(nColor) || 0) + 1);
          }
        }
      }

      if (compLen <= minIslandArea && neighborCounts.size > 0) {
        let bestNeighbor = colorIdx;
        let bestCount = -1;
        for (const [candidate, count] of neighborCounts) {
          if (count > bestCount) {
            bestCount = count;
            bestNeighbor = candidate;
          }
        }
        for (let i = 0; i < compLen; i++) {
          const cell = component[i];
          const py = Math.floor(cell / paddedW);
          const px = cell - py * paddedW;
          grid[py][px] = bestNeighbor;
        }
      }
    }
  }
}

function roundTo(val: number, places: number): number {
  if (places < 0) return val;
  return +val.toFixed(places);
}

/**
 * Serializes traced layers to clean SVG while fixing imagetracerjs's missing `roundcoords`
 * precision argument on inner hole paths and skipping fully transparent palette layers.
 */
export function serializeTracedDataToSvg(
  tracedata: TracedVectorData,
  options: ImageTracerOptions
): string {
  const parts: string[] = [
    `<svg ${
      options.viewbox
        ? `viewBox="0 0 ${tracedata.width} ${tracedata.height}"`
        : `width="${tracedata.width}" height="${tracedata.height}"`
    } version="1.1" xmlns="http://www.w3.org/2000/svg">`,
  ];

  const places = options.roundcoords;

  for (let lcnt = 0; lcnt < tracedata.layers.length; lcnt++) {
    const color = tracedata.palette[lcnt];
    if (!color || color.a <= 0) continue;

    const fillColor = `rgb(${color.r},${color.g},${color.b})`;
    const opacityAttr = color.a < 255 ? ` opacity="${roundTo(color.a / 255, 3)}"` : '';
    const strokeAttrs =
      options.strokewidth > 0
        ? ` stroke="${fillColor}" stroke-width="${options.strokewidth}" stroke-linejoin="round"`
        : '';

    const layer = tracedata.layers[lcnt];
    for (let pcnt = 0; pcnt < layer.length; pcnt++) {
      const smp = layer[pcnt];
      if (!smp || smp.isholepath || !smp.segments || smp.segments.length === 0) continue;

      const dParts: string[] = [
        `M ${roundTo(smp.segments[0].x1, places)} ${roundTo(smp.segments[0].y1, places)}`,
      ];

      for (let s = 0; s < smp.segments.length; s++) {
        const seg = smp.segments[s];
        if (seg.x3 !== undefined && seg.y3 !== undefined) {
          dParts.push(
            `${seg.type} ${roundTo(seg.x2, places)} ${roundTo(seg.y2, places)} ${roundTo(seg.x3, places)} ${roundTo(seg.y3, places)}`
          );
        } else {
          dParts.push(`${seg.type} ${roundTo(seg.x2, places)} ${roundTo(seg.y2, places)}`);
        }
      }
      dParts.push('Z');

      if (smp.holechildren && smp.holechildren.length > 0) {
        for (let h = 0; h < smp.holechildren.length; h++) {
          const hsmp = layer[smp.holechildren[h]];
          if (!hsmp || !hsmp.segments || hsmp.segments.length === 0) continue;

          const lastSeg = hsmp.segments[hsmp.segments.length - 1];
          if (lastSeg.x3 !== undefined && lastSeg.y3 !== undefined) {
            dParts.push(`M ${roundTo(lastSeg.x3, places)} ${roundTo(lastSeg.y3, places)}`);
          } else {
            dParts.push(`M ${roundTo(lastSeg.x2, places)} ${roundTo(lastSeg.y2, places)}`);
          }

          for (let s = hsmp.segments.length - 1; s >= 0; s--) {
            const seg = hsmp.segments[s];
            if (seg.x3 !== undefined && seg.y3 !== undefined) {
              dParts.push(
                `${seg.type} ${roundTo(seg.x2, places)} ${roundTo(seg.y2, places)} ${roundTo(seg.x1, places)} ${roundTo(seg.y1, places)}`
              );
            } else {
              dParts.push(`${seg.type} ${roundTo(seg.x1, places)} ${roundTo(seg.y1, places)}`);
            }
          }
          dParts.push('Z');
        }
      }

      parts.push(`<path fill="${fillColor}"${strokeAttrs}${opacityAttr} d="${dParts.join(' ')}" />`);
    }
  }

  parts.push('</svg>');
  return parts.join('');
}

/**
 * Counts `<path` elements with a linear `indexOf` scan to avoid allocating a large
 * regex match array on detailed SVGs containing tens of thousands of paths.
 */
export function countSvgPaths(svg: string): number {
  let count = 0;
  let pos = 0;
  const lower = svg.toLowerCase();
  while (true) {
    const idx = lower.indexOf('<path', pos);
    if (idx === -1) break;
    const nextChar = lower[idx + 5];
    if (
      nextChar === ' ' ||
      nextChar === '\t' ||
      nextChar === '\n' ||
      nextChar === '\r' ||
      nextChar === '>' ||
      nextChar === '/'
    ) {
      count += 1;
    }
    pos = idx + 5;
  }
  return count;
}

/**
 * Worker-safe SVG markup sanitizer that removes active scripting vectors without
 * requiring a main-thread DOMParser/DOMPurify pass on multi-megabyte SVG outputs.
 */
export function sanitizeSvgOutput(rawSvg: string): string {
  const start = rawSvg.search(/<svg[\s>]/i);
  if (start === -1) return '';

  const sliced = rawSvg.slice(start);
  return sliced
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject\b[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<(iframe|object|embed)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|foreignObject|iframe|object|embed)\b[^>]*\/?>/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(
      /(?:href|xlink:href)\s*=\s*(?:"\s*(?:javascript|vbscript|data:text\/html)[^"]*"|'\s*(?:javascript|vbscript|data:text\/html)[^']*')/gi,
      ''
    );
}
