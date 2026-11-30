import { AutoModel, AutoProcessor, RawImage, env } from '@huggingface/transformers';
import { refineMaskAndDecontaminate } from './bgMaskRefinement';

export type WorkerInMessage =
  | { type: 'init' }
  | { type: 'process'; id: string; file: Blob };

export type WorkerOutMessage =
  | { type: 'progress'; progress: number; stage?: string }
  | { type: 'ready' }
  | { type: 'processing_start'; id: string }
  | {
      type: 'processing_done';
      id: string;
      width: number;
      height: number;
      cleanRgbaBuffer: ArrayBuffer;
      baseMaskBuffer: ArrayBuffer;
    }
  | { type: 'error'; id?: string; error: string };

interface DownloadProgressEvent {
  status?: string;
  file?: string;
  progress?: number;
  loaded?: number;
  total?: number;
}

// Configure Transformers.js for browser Web Worker runtime
env.allowLocalModels = false;
if (env.backends?.onnx?.wasm) {
  env.backends.onnx.wasm.proxy = false;
  if (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) {
    env.backends.onnx.wasm.numThreads = Math.min(4, Math.max(1, navigator.hardwareConcurrency));
  }
}

const MODEL_ID = 'briaai/RMBG-1.4';
const MAX_INPUT_DIMENSION = 2048;

class BgModelSingleton {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  static model: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  static processor: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  static loadingPromise: Promise<{ model: any; processor: any }> | null = null;

  static async getInstance(onProgress?: (msg: WorkerOutMessage) => void) {
    if (this.model && this.processor) {
      return { model: this.model, processor: this.processor };
    }
    if (this.loadingPromise) {
      return this.loadingPromise;
    }

    this.loadingPromise = (async () => {
      const fileBytes = new Map<string, { loaded: number; total: number }>();

      const handleProgress = (evt: DownloadProgressEvent) => {
        if (!onProgress) return;
        const fileKey = evt.file || 'model';
        if (evt.status === 'progress' && typeof evt.loaded === 'number' && typeof evt.total === 'number' && evt.total > 0) {
          fileBytes.set(fileKey, { loaded: evt.loaded, total: evt.total });
          let totalLoaded = 0;
          let totalSize = 0;
          fileBytes.forEach((v) => {
            totalLoaded += v.loaded;
            totalSize += v.total;
          });
          const pct = totalSize > 0 ? Math.min(99, Math.round((totalLoaded / totalSize) * 100)) : Math.round(evt.progress ?? 0);
          onProgress({ type: 'progress', progress: pct, stage: evt.file });
        } else if (evt.status === 'progress' && typeof evt.progress === 'number') {
          onProgress({ type: 'progress', progress: Math.min(99, Math.round(evt.progress)), stage: evt.file });
        }
      };

      const processor = await AutoProcessor.from_pretrained(MODEL_ID, {
        progress_callback: handleProgress,
      });

      const model = await AutoModel.from_pretrained(MODEL_ID, {
        dtype: 'q8',
        device: 'wasm',
        progress_callback: handleProgress,
      });

      this.processor = processor;
      this.model = model;
      onProgress?.({ type: 'progress', progress: 100 });
      return { model, processor };
    })();

    try {
      return await this.loadingPromise;
    } catch (err) {
      this.loadingPromise = null;
      throw err;
    }
  }
}

async function processImage(id: string, fileBlob: Blob) {
  self.postMessage({ type: 'processing_start', id } satisfies WorkerOutMessage);

  const { model, processor } = await BgModelSingleton.getInstance((msg) => {
    self.postMessage(msg);
  });

  let image = await RawImage.fromBlob(fileBlob);

  // Cap ultra-high-resolution photos so mobile browser memory stays safe
  if (image.width > MAX_INPUT_DIMENSION || image.height > MAX_INPUT_DIMENSION) {
    const scale = MAX_INPUT_DIMENSION / Math.max(image.width, image.height);
    const targetW = Math.max(1, Math.round(image.width * scale));
    const targetH = Math.max(1, Math.round(image.height * scale));
    image = await image.resize(targetW, targetH);
  }

  const { pixel_values } = await processor(image);
  const { output } = await model({ input: pixel_values });

  const mask = await RawImage.fromTensor(output[0].mul(255).to('uint8')).resize(
    image.width,
    image.height
  );

  const refined = refineMaskAndDecontaminate(
    image.data,
    mask.data,
    image.width,
    image.height,
    image.channels
  );

  const cleanRgbaBuffer = refined.cleanRgba.buffer as ArrayBuffer;
  const baseMaskBuffer = refined.baseMask.buffer as ArrayBuffer;

  const payload: WorkerOutMessage = {
    type: 'processing_done',
    id,
    width: image.width,
    height: image.height,
    cleanRgbaBuffer,
    baseMaskBuffer,
  };

  self.postMessage(payload, { transfer: [cleanRgbaBuffer, baseMaskBuffer] });
}

self.addEventListener('message', async (event: MessageEvent<WorkerInMessage>) => {
  const message = event.data;

  if (message.type === 'init') {
    try {
      await BgModelSingleton.getInstance((msg) => self.postMessage(msg));
      self.postMessage({ type: 'ready' } satisfies WorkerOutMessage);
    } catch (err) {
      self.postMessage({
        type: 'error',
        error: err instanceof Error ? err.message : 'Failed to initialize AI model.',
      } satisfies WorkerOutMessage);
    }
  } else if (message.type === 'process') {
    try {
      await processImage(message.id, message.file);
    } catch (err) {
      self.postMessage({
        type: 'error',
        id: message.id,
        error: err instanceof Error ? err.message : 'Failed to process image.',
      } satisfies WorkerOutMessage);
    }
  }
});
