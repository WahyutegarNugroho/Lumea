// @ts-expect-error -- imagetracerjs has no bundled TypeScript declarations
import ImageTracerModule from 'imagetracerjs';
import {
  buildImageTracerOptions,
  countSvgPaths,
  despeckleIndexedGrid,
  edgePreservingDenoise,
  extractMedianCutPalette,
  sanitizeSvgOutput,
  serializeTracedDataToSvg,
  type ImageTracerOptions,
  type ImageTracerPaletteColor,
  type TracedPath,
  type VectorPresetConfig,
  type VectorPresetId,
} from './vectorizeUtils';

export interface VectorizerTraceRequest {
  type: 'trace';
  id: string;
  width: number;
  height: number;
  rgbaBuffer: ArrayBuffer;
  presetId: VectorPresetId;
  config: VectorPresetConfig;
}

export type VectorizerWorkerInMessage = VectorizerTraceRequest;

export type VectorizerWorkerOutMessage =
  | {
      type: 'trace_done';
      id: string;
      svgString: string;
      bytes: number;
      paths: number;
    }
  | {
      type: 'error';
      id: string;
      error: string;
    };

interface QuantizedResult {
  array: number[][];
  palette: ImageTracerPaletteColor[];
}

interface ImageTracerEngine {
  checkoptions: (options?: ImageTracerOptions) => ImageTracerOptions;
  colorquantization: (
    imgd: { data: Uint8ClampedArray; width: number; height: number },
    options: ImageTracerOptions
  ) => QuantizedResult;
  layering: (quantized: QuantizedResult) => number[][][];
  batchpathscan: (layers: number[][][], pathomit: number) => unknown[];
  batchinternodes: (bpaths: unknown[], options: ImageTracerOptions) => unknown[];
  batchtracelayers: (binternodes: unknown[], ltres: number, qtres: number) => TracedPath[][];
  imagedataToSVG: (
    imgd: { data: Uint8ClampedArray; width: number; height: number },
    options?: ImageTracerOptions
  ) => string;
}

function resolveImageTracer(): ImageTracerEngine {
  const globalCandidate = (self as unknown as { ImageTracer?: ImageTracerEngine }).ImageTracer;
  const modCandidate = ImageTracerModule as unknown as
    | ImageTracerEngine
    | { default?: ImageTracerEngine }
    | undefined;

  if (modCandidate && 'colorquantization' in modCandidate && typeof modCandidate.colorquantization === 'function') {
    return modCandidate;
  }
  if (
    modCandidate &&
    'default' in modCandidate &&
    modCandidate.default &&
    typeof modCandidate.default.colorquantization === 'function'
  ) {
    return modCandidate.default;
  }
  if (globalCandidate && typeof globalCandidate.colorquantization === 'function') {
    return globalCandidate;
  }

  throw new Error('ImageTracer engine failed to load in worker');
}

self.addEventListener('message', (event: MessageEvent<VectorizerWorkerInMessage>) => {
  const msg = event.data;
  if (!msg || msg.type !== 'trace') return;

  try {
    const tracer = resolveImageTracer();
    const rawRgba = new Uint8ClampedArray(msg.rgbaBuffer);
    // Denoise low-contrast grain while preserving sharp illustration/text edges
    const preparedRgba =
      msg.config.pathOmit > 0
        ? edgePreservingDenoise(rawRgba, msg.width, msg.height, 28)
        : rawRgba;

    const imageData = {
      data: preparedRgba,
      width: msg.width,
      height: msg.height,
    };

    const seedPalette =
      msg.presetId === 'bw' && msg.config.colors === 2
        ? undefined
        : extractMedianCutPalette(preparedRgba, msg.width, msg.height, msg.config.colors);

    const options = tracer.checkoptions(
      buildImageTracerOptions(msg.presetId, msg.config, seedPalette)
    );

    const quantized = tracer.colorquantization(imageData, options);

    // Absorb tiny noise islands into adjacent colors BEFORE layering so no empty holes appear
    if (msg.config.pathOmit > 0) {
      despeckleIndexedGrid(quantized.array, msg.config.pathOmit);
    }

    const layers = tracer.layering(quantized);
    const scannedPaths = tracer.batchpathscan(layers, options.pathomit);
    const internodes = tracer.batchinternodes(scannedPaths, options);
    const tracedLayers = tracer.batchtracelayers(internodes, options.ltres, options.qtres);

    const rawSvg = serializeTracedDataToSvg(
      {
        width: msg.width,
        height: msg.height,
        palette: quantized.palette,
        layers: tracedLayers,
      },
      options
    );
    const svgString = sanitizeSvgOutput(rawSvg);

    if (!svgString || !svgString.includes('<svg')) {
      throw new Error('Empty SVG output');
    }

    const bytes = new Blob([svgString], { type: 'image/svg+xml' }).size;
    const paths = countSvgPaths(svgString);

    const response: VectorizerWorkerOutMessage = {
      type: 'trace_done',
      id: msg.id,
      svgString,
      bytes,
      paths,
    };
    self.postMessage(response);
  } catch (error) {
    const response: VectorizerWorkerOutMessage = {
      type: 'error',
      id: msg.id,
      error: error instanceof Error ? error.message : 'Vectorization failed',
    };
    self.postMessage(response);
  }
});
