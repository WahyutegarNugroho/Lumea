/**
 * LibreOffice WebAssembly (WASM) Client-Side Conversion Engine
 * Powered by @matbee/libreoffice-converter (MPL-2.0).
 * Runs 100% locally in the browser with zero server costs, Vercel-compatible.
 */

export interface LibreOfficeProgressInfo {
  percent: number;
  stage: 'downloading' | 'decompressing' | 'initializing' | 'converting' | 'done';
  message: string;
}

export type LibreOfficeProgressCallback = (progress: LibreOfficeProgressInfo) => void;

const CACHE_NAME = 'lumea-libreoffice-wasm-v1';

/**
 * Checks if the current browser environment supports WebAssembly and Web Workers
 * required to execute LibreOffice WASM.
 */
export function isLibreOfficeWasmSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof Worker !== 'undefined' &&
    typeof WebAssembly !== 'undefined' &&
    typeof caches !== 'undefined'
  );
}

// In-memory Blob URL cache for the current session to bypass SW dependency if needed
let cachedWasmBlobUrl: string | null = null;
let cachedDataBlobUrl: string | null = null;

/**
 * Helper to fetch a .gz asset, track progress, decompress via native DecompressionStream,
 * and save into CacheStorage as well as return an in-memory Blob URL.
 */
async function fetchAndCacheGzAsset(
  gzPath: string,
  cacheKey: string,
  mimeType: string,
  weight: number,
  basePercent: number,
  onProgress?: LibreOfficeProgressCallback
): Promise<string> {
  // 1. Check if already in persistent CacheStorage
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(CACHE_NAME);
      const match = await cache.match(cacheKey);
      if (match) {
        const blob = await match.blob();
        return URL.createObjectURL(blob);
      }
    } catch {
      // Ignore cache lookup errors, fallback to network
    }
  }

  // 2. Fetch the .gz compressed file with stream progress tracking
  const response = await fetch(gzPath);
  if (!response.ok || !response.body) {
    throw new Error(`Failed to fetch ${gzPath}: HTTP ${response.status}`);
  }

  const contentLength = Number(response.headers.get('Content-Length')) || 40 * 1024 * 1024;
  let receivedBytes = 0;

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      receivedBytes += value.length;
      if (onProgress) {
        const streamRatio = Math.min(1, receivedBytes / contentLength);
        const currentPercent = Math.round(basePercent + streamRatio * weight);
        onProgress({
          percent: currentPercent,
          stage: 'downloading',
          message: `Mengunduh mesin dokumen (${Math.round(receivedBytes / (1024 * 1024))} MB)...`
        });
      }
    }
  }

  // Combine chunks into full gz buffer
  const totalGz = new Uint8Array(receivedBytes);
  let offset = 0;
  for (const chunk of chunks) {
    totalGz.set(chunk, offset);
    offset += chunk.length;
  }

  // 3. Decompress if still gzip (magic bytes 0x1f, 0x8b)
  // If browser HTTP client transparently decompressed it via Content-Encoding: gzip, use directly!
  const isStillGzip = totalGz.length >= 2 && totalGz[0] === 0x1f && totalGz[1] === 0x8b;

  let decompressedBlob: Blob;
  if (isStillGzip) {
    if (onProgress) {
      onProgress({
        percent: Math.round(basePercent + weight),
        stage: 'decompressing',
        message: 'Mengekstrak mesin dokumen...'
      });
    }

    if (typeof DecompressionStream !== 'undefined') {
      const ds = new DecompressionStream('gzip');
      const writer = ds.writable.getWriter();
      writer.write(totalGz);
      writer.close();
      decompressedBlob = await new Response(ds.readable, {
        headers: { 'Content-Type': mimeType }
      }).blob();
    } else {
      const { gunzipSync } = await import('fflate');
      const decompressedU8 = gunzipSync(totalGz);
      decompressedBlob = new Blob([decompressedU8], { type: mimeType });
    }
  } else {
    // Already transparently decompressed by browser networking layer
    decompressedBlob = new Blob([totalGz], { type: mimeType });
  }

  // 4. Save into CacheStorage for instant future use
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(CACHE_NAME);
      const cacheResponse = new Response(decompressedBlob, {
        headers: {
          'Content-Type': mimeType,
          'Cache-Control': 'public, max-age=31536000, immutable'
        }
      });
      await cache.put(cacheKey, cacheResponse);
    } catch {
      // Ignore cache write errors
    }
  }

  return URL.createObjectURL(decompressedBlob);
}

/**
 * Pre-downloads, decompresses, and warms up the LibreOffice WASM assets in local cache.
 */
export async function ensureLibreOfficeWasmReady(
  onProgress?: LibreOfficeProgressCallback
): Promise<{ wasmUrl: string; dataUrl: string }> {
  if (cachedWasmBlobUrl && cachedDataBlobUrl) {
    if (onProgress) {
      onProgress({ percent: 100, stage: 'done', message: 'Mesin siap digunakan.' });
    }
    return { wasmUrl: cachedWasmBlobUrl, dataUrl: cachedDataBlobUrl };
  }

  if (onProgress) {
    onProgress({ percent: 5, stage: 'downloading', message: 'Menyiapkan mesin dokumen LibreOffice...' });
  }

  // Download and decompress soffice.wasm (47MB gz -> 147MB) - 55% of progress weight
  cachedWasmBlobUrl = await fetchAndCacheGzAsset(
    '/wasm/soffice.wasm.gz',
    '/wasm/soffice.wasm',
    'application/wasm',
    55,
    5,
    onProgress
  );

  // Download and decompress soffice.data (27MB gz -> 99MB) - 35% of progress weight
  cachedDataBlobUrl = await fetchAndCacheGzAsset(
    '/wasm/soffice.data.gz',
    '/wasm/soffice.data',
    'application/octet-stream',
    35,
    60,
    onProgress
  );

  if (onProgress) {
    onProgress({ percent: 95, stage: 'initializing', message: 'Menginisialisasi mesin...' });
  }

  return { wasmUrl: cachedWasmBlobUrl, dataUrl: cachedDataBlobUrl };
}

/**
 * Converts any Word document (.doc, .docx) or supported office format to high-fidelity PDF
 * entirely in the browser using LibreOffice WebAssembly.
 */
export async function convertDocxWithLibreOfficeWasm(
  fileData: ArrayBuffer | Uint8Array,
  filename: string = 'document.docx',
  onProgress?: LibreOfficeProgressCallback
): Promise<Uint8Array> {
  if (!isLibreOfficeWasmSupported()) {
    throw new Error('Browser tidak mendukung WebAssembly atau Web Worker.');
  }

  // 1. Ensure WASM assets are downloaded and cached
  const { wasmUrl, dataUrl } = await ensureLibreOfficeWasmReady(onProgress);

  if (onProgress) {
    onProgress({ percent: 90, stage: 'initializing', message: 'Memulai mesin konversi di Web Worker...' });
  }

  // 2. Load WorkerBrowserConverter
  const { WorkerBrowserConverter } = await import('@matbee/libreoffice-converter/browser');

  const converter = new WorkerBrowserConverter({
    browserWorkerJs: '/wasm/browser.worker.global.js',
    sofficeJs: '/wasm/soffice.js',
    sofficeWasm: wasmUrl,
    sofficeData: dataUrl,
    sofficeWorkerJs: '/wasm/soffice.worker.js',
    verbose: false,
    enableProgressTracking: true,
    onProgress: (p: { phase?: string; percent?: number; message?: string }) => {
      if (onProgress) {
        if (p.phase === 'converting') {
          const rawPct = typeof p.percent === 'number' ? p.percent : 50;
          const scaled = Math.min(99, Math.max(95, Math.round(95 + (rawPct / 100) * 4)));
          onProgress({
            percent: scaled,
            stage: 'converting',
            message: p.message || 'Mengonversi dokumen Word ke PDF...'
          });
        } else {
          onProgress({
            percent: 92,
            stage: 'initializing',
            message: p.message || 'Menginisialisasi mesin dokumen...'
          });
        }
      }
    }
  });

  try {
    let dynamicPct = 90;
    const progressTimer = setInterval(() => {
      if (dynamicPct < 98) {
        dynamicPct += 1;
        if (onProgress) {
          const isConverting = dynamicPct >= 95;
          onProgress({
            percent: dynamicPct,
            stage: isConverting ? 'converting' : 'initializing',
            message: isConverting
              ? `Menyusun dan merender halaman PDF (${dynamicPct}%)...`
              : `Memuat mesin LibreOffice WASM (${dynamicPct}%)...`
          });
        }
      }
    }, 1400);

    try {
      // 1. Initialize with 45s timeout guard
      await Promise.race([
        converter.initialize(),
        new Promise<never>((_, reject) =>
          setTimeout(
            () => reject(new Error('WASM initialization timed out (browser resource limit)')),
            45000
          )
        )
      ]);

      if (onProgress) {
        dynamicPct = Math.max(dynamicPct, 95);
        onProgress({
          percent: dynamicPct,
          stage: 'converting',
          message: `Mengonversi dokumen Word ke PDF (${dynamicPct}%)...`
        });
      }

      const u8Input = fileData instanceof Uint8Array ? fileData : new Uint8Array(fileData);
      
      // 2. Conversion with 50s timeout guard (protect against >1GB WASM memory ceilings on massive files)
      const conversionPromise = converter.convert(u8Input, { outputFormat: 'pdf' }, filename);
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => {
          reject(
            new Error(
              'Dokumen sangat besar (>50 halaman) dan melampaui batas memori WebAssembly browser. Silakan gunakan tombol "Print / Save Vector PDF" untuk konversi instan seluruh halaman.'
            )
          );
        }, 50000)
      );

      const result = await Promise.race([conversionPromise, timeoutPromise]);

      if (onProgress) {
        onProgress({ percent: 100, stage: 'done', message: 'Konversi berhasil! Mengunduh berkas PDF...' });
      }

      return result.data;
    } finally {
      clearInterval(progressTimer);
    }
  } finally {
    try {
      if (converter && typeof (converter as { destroy?: () => Promise<void> }).destroy === 'function') {
        await Promise.race([
          (converter as { destroy: () => Promise<void> }).destroy(),
          new Promise((resolve) => setTimeout(resolve, 1500))
        ]);
      }
    } catch {
      // Ignore worker cleanup error
    }
  }
}
