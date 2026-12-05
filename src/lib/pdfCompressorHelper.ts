import {
  PDFDocument,
  PDFName,
  PDFDict,
  PDFRawStream,
  PDFStream,
  PDFRef,
  PDFNumber,
} from 'pdf-lib';
import { Unzlib } from 'fflate';

const MAX_PDF_IMAGE_DIMENSION = 16384;
const MAX_PDF_COMPRESSED_STREAM_BYTES = 32 * 1024 * 1024;
const MAX_PDF_UNCOMPRESSED_STREAM_BYTES = 100 * 1024 * 1024;

function safeUnzlibRaster(streamContents: Uint8Array, maxOutputBytes: number): Uint8Array | null {
  if (
    streamContents.byteLength === 0 ||
    streamContents.byteLength > MAX_PDF_COMPRESSED_STREAM_BYTES ||
    maxOutputBytes <= 0 ||
    maxOutputBytes > MAX_PDF_UNCOMPRESSED_STREAM_BYTES
  ) {
    return null;
  }

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    const inflater = new Unzlib((chunk) => {
      totalBytes += chunk.byteLength;
      if (totalBytes > maxOutputBytes) {
        throw new Error('ZLIB_LIMIT_EXCEEDED');
      }
      chunks.push(chunk);
    });
    inflater.push(streamContents, true);

    const result = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      result.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return result;
  } catch {
    return null;
  }
}

export type CompressionLevel = 'low' | 'medium' | 'high';

export interface CompressionPreset {
  maxDimension: number;
  quality: number;
  useObjectStreams: boolean;
}

export interface CompressionProgress {
  percent: number;
  stage: 'parsing' | 'images' | 'saving' | 'complete';
  currentImage?: number;
  totalImages?: number;
  message?: string;
}

export interface CompressionResult {
  blob: Blob;
  size: number;
  originalSize: number;
  reductionRatio: number;
  imagesFound: number;
  imagesCompressed: number;
}

export interface CompressionOptions {
  level: CompressionLevel;
}

export const COMPRESSION_PRESETS: Record<CompressionLevel, CompressionPreset> = {
  low: {
    maxDimension: 1600,
    quality: 0.75,
    useObjectStreams: true,
  },
  medium: {
    maxDimension: 1280,
    quality: 0.55,
    useObjectStreams: true,
  },
  high: {
    maxDimension: 960,
    quality: 0.35,
    useObjectStreams: true,
  },
};

/**
 * Calculates new width and height maintaining aspect ratio,
 * ensuring neither dimension exceeds maxDimension.
 */
export function calculateTargetDimensions(
  origWidth: number,
  origHeight: number,
  maxDim: number
): { width: number; height: number } {
  if (origWidth <= 0 || origHeight <= 0 || maxDim <= 0) {
    return { width: Math.max(1, origWidth), height: Math.max(1, origHeight) };
  }

  if (origWidth <= maxDim && origHeight <= maxDim) {
    return { width: origWidth, height: origHeight };
  }

  if (origWidth >= origHeight) {
    const height = Math.max(1, Math.round((origHeight * maxDim) / origWidth));
    return { width: maxDim, height };
  } else {
    const width = Math.max(1, Math.round((origWidth * maxDim) / origHeight));
    return { width, height: maxDim };
  }
}

/**
 * Checks if the byte buffer starts with standard JPEG SOI marker (0xFF, 0xD8, 0xFF).
 */
export function isJpegBuffer(bytes: Uint8Array): boolean {
  return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

/**
 * Checks if the byte buffer starts with standard PNG header (0x89, 0x50, 0x4E, 0x47).
 */
export function isPngBuffer(bytes: Uint8Array): boolean {
  return (
    bytes.length > 4 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  );
}

/**
 * Paeth filter algorithm for PNG predictor reconstruction.
 */
function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

/**
 * Unfilters raw scanlines with PNG predictor (filter types 0 to 4).
 */
export function unfilterPngPredictor(
  raw: Uint8Array,
  width: number,
  height: number,
  channels: number
): Uint8Array {
  const bytesPerPixel = channels;
  const stride = width * bytesPerPixel;
  const rowBytes = stride + 1;
  if (raw.length < rowBytes * height) return raw;

  const out = new Uint8Array(width * height * bytesPerPixel);
  let prevRow = new Uint8Array(stride);

  for (let y = 0; y < height; y++) {
    const rowStart = y * rowBytes;
    const filterType = raw[rowStart];
    const currentRow = new Uint8Array(stride);

    for (let x = 0; x < stride; x++) {
      const rawByte = raw[rowStart + 1 + x];
      const left = x >= bytesPerPixel ? currentRow[x - bytesPerPixel] : 0;
      const up = prevRow[x];
      const upLeft = x >= bytesPerPixel ? prevRow[x - bytesPerPixel] : 0;

      let val = 0;
      switch (filterType) {
        case 0:
          val = rawByte;
          break;
        case 1:
          val = (rawByte + left) & 0xff;
          break;
        case 2:
          val = (rawByte + up) & 0xff;
          break;
        case 3:
          val = (rawByte + Math.floor((left + up) / 2)) & 0xff;
          break;
        case 4:
          val = (rawByte + paethPredictor(left, up, upLeft)) & 0xff;
          break;
        default:
          val = rawByte;
      }
      currentRow[x] = val;
    }

    out.set(currentRow, y * stride);
    prevRow = currentRow;
  }

  return out;
}

/**
 * Converts raw decompressed pixel buffer (RGB, RGBA, or Grayscale) to a JPEG buffer.
 * Downscales dimensions if exceeding maxDimension and encodes at target quality.
 */
export async function transcodeRawPixelsToJpeg(
  pixels: Uint8Array,
  width: number,
  height: number,
  channels: 1 | 3 | 4,
  maxDimension: number,
  quality: number
): Promise<Uint8Array | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return null;
  }

  try {
    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = width;
    srcCanvas.height = height;
    const srcCtx = srcCanvas.getContext('2d');
    if (!srcCtx) return null;

    const imgData = srcCtx.createImageData(width, height);
    const data = imgData.data;
    const totalPixels = width * height;

    if (channels === 3) {
      let s = 0;
      let d = 0;
      for (let i = 0; i < totalPixels; i++) {
        data[d] = pixels[s];
        data[d + 1] = pixels[s + 1];
        data[d + 2] = pixels[s + 2];
        data[d + 3] = 255;
        s += 3;
        d += 4;
      }
    } else if (channels === 1) {
      let s = 0;
      let d = 0;
      for (let i = 0; i < totalPixels; i++) {
        const g = pixels[s++];
        data[d] = g;
        data[d + 1] = g;
        data[d + 2] = g;
        data[d + 3] = 255;
        d += 4;
      }
    } else if (channels === 4) {
      data.set(pixels.subarray(0, totalPixels * 4));
    } else {
      return null;
    }

    srcCtx.putImageData(imgData, 0, 0);

    const targetDim = calculateTargetDimensions(width, height, maxDimension);
    let targetCanvas = srcCanvas;

    if (targetDim.width !== width || targetDim.height !== height) {
      targetCanvas = document.createElement('canvas');
      targetCanvas.width = targetDim.width;
      targetCanvas.height = targetDim.height;
      const targetCtx = targetCanvas.getContext('2d');
      if (!targetCtx) return null;
      targetCtx.drawImage(srcCanvas, 0, 0, targetDim.width, targetDim.height);
    }

    if (typeof targetCanvas.toBlob !== 'function') {
      return null;
    }

    return new Promise((resolve) => {
      targetCanvas.toBlob(
        async (blob) => {
          if (!blob) {
            resolve(null);
            return;
          }
          try {
            const buf = await blob.arrayBuffer();
            resolve(new Uint8Array(buf));
          } catch {
            resolve(null);
          }
        },
        'image/jpeg',
        quality
      );
    });
  } catch {
    return null;
  }
}

/**
 * Transcodes standard image container bytes (JPEG or PNG) using HTML5 Canvas.
 */
export async function transcodeImage(
  imageBytes: Uint8Array,
  maxDimension: number,
  quality: number,
  mimeType: 'image/jpeg' | 'image/png' = 'image/jpeg'
): Promise<Uint8Array | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return null;
  }

  return new Promise((resolve) => {
    try {
      const blob = new Blob([imageBytes as BlobPart], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const img = new Image();

      const cleanup = () => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // ignore cleanup errors
        }
      };

      img.onload = () => {
        cleanup();
        const origWidth = img.naturalWidth || img.width;
        const origHeight = img.naturalHeight || img.height;

        if (!origWidth || !origHeight) {
          resolve(null);
          return;
        }

        const { width, height } = calculateTargetDimensions(origWidth, origHeight, maxDimension);

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);

        if (typeof canvas.toBlob !== 'function') {
          resolve(null);
          return;
        }

        canvas.toBlob(
          async (compressedBlob) => {
            if (!compressedBlob) {
              resolve(null);
              return;
            }

            // Only accept if strictly smaller than original
            if (compressedBlob.size >= imageBytes.byteLength && width === origWidth && height === origHeight) {
              resolve(null);
              return;
            }

            try {
              const buffer = await compressedBlob.arrayBuffer();
              resolve(new Uint8Array(buffer));
            } catch {
              resolve(null);
            }
          },
          'image/jpeg',
          quality
        );
      };

      img.onerror = () => {
        cleanup();
        resolve(null);
      };

      img.src = url;
    } catch {
      resolve(null);
    }
  });
}

/**
 * Extracts a numeric attribute safely from a PDF stream dictionary.
 */
function getDictNumber(dict: PDFDict, name: string): number | null {
  const val = dict.lookup(PDFName.of(name));
  if (val instanceof PDFNumber) {
    return val.asNumber();
  }
  if (typeof val?.toString === 'function') {
    const num = Number(val.toString());
    if (!isNaN(num) && num > 0) return num;
  }
  return null;
}

/**
 * Main Hybrid Compressor function.
 * 100% client-side in browser memory.
 * Preserves vector text, links, layout, and transparent PNGs (SMask/Mask)
 * while transcoding heavy opaque raster photos & screenshots.
 */
export async function compressPdfDocument(
  fileOrBuffer: File | ArrayBuffer | Uint8Array,
  options: CompressionOptions,
  onProgress?: (progress: CompressionProgress) => void
): Promise<CompressionResult> {
  const preset = COMPRESSION_PRESETS[options.level] || COMPRESSION_PRESETS.medium;

  onProgress?.({
    percent: 5,
    stage: 'parsing',
    message: 'Membaca struktur dokumen PDF...',
  });

  let arrayBuffer: ArrayBuffer;
  let originalSize = 0;

  if (fileOrBuffer instanceof File) {
    originalSize = fileOrBuffer.size;
    arrayBuffer = await fileOrBuffer.arrayBuffer();
  } else if (fileOrBuffer instanceof Uint8Array) {
    originalSize = fileOrBuffer.byteLength;
    arrayBuffer = fileOrBuffer.buffer.slice(
      fileOrBuffer.byteOffset,
      fileOrBuffer.byteOffset + fileOrBuffer.byteLength
    ) as ArrayBuffer;
  } else {
    originalSize = fileOrBuffer.byteLength;
    arrayBuffer = fileOrBuffer;
  }

  const pdfDoc = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true });
  const pages = pdfDoc.getPages();

  onProgress?.({
    percent: 15,
    stage: 'parsing',
    message: 'Menganalisis sumber daya gambar...',
  });

  const processedImages = new Map<string, PDFRef>();
  let imagesFound = 0;
  let imagesCompressed = 0;

  interface ImageTask {
    xObjectKey: PDFName;
    xObjectsDict: PDFDict;
    ref: PDFRef;
    stream: PDFRawStream | PDFStream;
  }

  const tasks: ImageTask[] = [];

  // Helper to recursively collect image tasks from resources dictionaries (including nested /Subtype /Form)
  function scanResources(res: PDFDict | undefined, visitedForms = new Set<string>()) {
    if (!(res instanceof PDFDict)) return;
    const xObjects = res.lookup(PDFName.of('XObject'));
    if (!(xObjects instanceof PDFDict)) return;

    for (const [key, val] of xObjects.entries()) {
      if (!(val instanceof PDFRef)) continue;

      const stream = pdfDoc.context.lookup(val);
      if (!(stream instanceof PDFRawStream) && !(stream instanceof PDFStream)) continue;

      const subtype = stream.dict.lookup(PDFName.of('Subtype'));
      const subtypeStr = subtype instanceof PDFName ? subtype.asString() : '';

      if (subtypeStr === '/Image') {
        imagesFound++;
        tasks.push({
          xObjectKey: key,
          xObjectsDict: xObjects,
          ref: val,
          stream,
        });
      } else if (subtypeStr === '/Form') {
        const formKey = val.toString();
        if (!visitedForms.has(formKey)) {
          visitedForms.add(formKey);
          const formResources = stream.dict.lookup(PDFName.of('Resources'));
          if (formResources instanceof PDFDict) {
            scanResources(formResources, visitedForms);
          }
        }
      }
    }
  }

  for (let pageIndex = 0; pageIndex < pages.length; pageIndex++) {
    const page = pages[pageIndex];
    scanResources(page.node.Resources());
  }

  const totalTasks = tasks.length;

  for (let i = 0; i < totalTasks; i++) {
    const task = tasks[i];
    const refKey = task.ref.toString();

    if (i % 2 === 0) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }

    const currentPercent = 15 + Math.round(((i + 1) / Math.max(1, totalTasks)) * 70);
    onProgress?.({
      percent: currentPercent,
      stage: 'images',
      currentImage: i + 1,
      totalImages: totalTasks,
      message: `Mengompresi gambar ${i + 1} dari ${totalTasks}...`,
    });

    if (processedImages.has(refKey)) {
      const existingNewRef = processedImages.get(refKey)!;
      task.xObjectsDict.set(task.xObjectKey, existingNewRef);
      continue;
    }

    try {
      // Transparency Guard: Check if image has Soft Mask (/SMask) or /Mask
      const smask = task.stream.dict.lookup(PDFName.of('SMask'));
      const mask = task.stream.dict.lookup(PDFName.of('Mask'));
      const hasTransparency = Boolean(smask || mask);

      // NEVER convert transparent images (logos/icons/illustrations) to JPEG
      // because JPEG does not support alpha channel and renders transparent pixels as solid black
      if (hasTransparency) {
        continue;
      }

      const streamContents = task.stream.getContents();
      const filterObj = task.stream.dict.lookup(PDFName.of('Filter'));
      const filterName = filterObj instanceof PDFName ? filterObj.asString() : '';
      let compressedBytes: Uint8Array | null = null;

      // 1. Case A: Standard JPEG stream (DCTDecode or JPEG magic bytes)
      if (isJpegBuffer(streamContents) || filterName === '/DCTDecode') {
        compressedBytes = await transcodeImage(
          streamContents,
          preset.maxDimension,
          preset.quality,
          'image/jpeg'
        );
      }
      // 2. Case B: Container PNG stream (only if completely opaque)
      else if (isPngBuffer(streamContents)) {
        compressedBytes = await transcodeImage(
          streamContents,
          preset.maxDimension,
          preset.quality,
          'image/png'
        );
      }
      // 3. Case C: FlateDecode raw raster stream (uncompressed bitmap compressed with zlib)
      else if (filterName === '/FlateDecode') {
        const width = getDictNumber(task.stream.dict, 'Width');
        const height = getDictNumber(task.stream.dict, 'Height');

        if (
          width &&
          height &&
          width > 0 &&
          height > 0 &&
          width <= MAX_PDF_IMAGE_DIMENSION &&
          height <= MAX_PDF_IMAGE_DIMENSION
        ) {
          const expectedMaxBytes = (width * 3 + 1) * height;
          let unzipped = safeUnzlibRaster(streamContents, expectedMaxBytes);

          if (unzipped) {
            let channels: 1 | 3 | null = null;
            if (unzipped.length === width * height * 3) {
              channels = 3;
            } else if (unzipped.length === width * height) {
              channels = 1;
            } else if (unzipped.length === (width * 3 + 1) * height) {
              unzipped = unfilterPngPredictor(unzipped, width, height, 3);
              channels = 3;
            } else if (unzipped.length === (width + 1) * height) {
              unzipped = unfilterPngPredictor(unzipped, width, height, 1);
              channels = 1;
            }

            // Only transcode opaque RGB or Grayscale streams to JPEG
            if (channels) {
              compressedBytes = await transcodeRawPixelsToJpeg(
                unzipped,
                width,
                height,
                channels,
                preset.maxDimension,
                preset.quality
              );
            }
          }
        }
      }

      if (compressedBytes && compressedBytes.byteLength < streamContents.byteLength) {
        const embeddedImg = await pdfDoc.embedJpg(compressedBytes);
        task.xObjectsDict.set(task.xObjectKey, embeddedImg.ref);
        processedImages.set(refKey, embeddedImg.ref);
        imagesCompressed++;
      }
    } catch {
      // Safe fallback: preserve original image if transcode fails
    }
  }

  onProgress?.({
    percent: 88,
    stage: 'saving',
    message: 'Menyusun dokumen PDF baru & mengemas data...',
  });

  const newPdfDoc = await PDFDocument.create();
  const copiedPages = await newPdfDoc.copyPages(pdfDoc, pdfDoc.getPageIndices());
  copiedPages.forEach((page) => newPdfDoc.addPage(page));

  const pdfBytes = await newPdfDoc.save({
    useObjectStreams: preset.useObjectStreams,
    addDefaultPage: false,
  });

  const blob = new Blob([pdfBytes.buffer] as BlobPart[], { type: 'application/pdf' });
  const finalSize = blob.size;
  const reductionRatio = originalSize > 0 ? Math.max(0, (originalSize - finalSize) / originalSize) : 0;

  onProgress?.({
    percent: 100,
    stage: 'complete',
    message: 'Kompresi selesai!',
  });

  return {
    blob,
    size: finalSize,
    originalSize,
    reductionRatio,
    imagesFound,
    imagesCompressed,
  };
}
