import { withErrorBoundary } from '../ui/withErrorBoundary';
import { PrivacyShieldCard } from '../ui/PrivacyShieldCard';
import toast from 'react-hot-toast';
import { useState, useRef, useEffect, useCallback } from 'react';
import { Dropzone } from '../ui/Dropzone';
import {
  Download,
  Zap,
  Palette,
  Loader2,
  Copy,
  Check,
  RotateCcw,
  FileCode2,
  AlertCircle,
} from 'lucide-react';
import { useTranslations } from '../../lib/i18n';
import { useDownload } from '../../lib/hooks/useDownload';
import { useCopyToClipboard } from '../../lib/hooks/useCopyToClipboard';
import {
  MAX_TRACE_DIMENSION,
  VECTOR_PRESETS,
  createInitialPresetConfigs,
  type VectorPreset,
  type VectorPresetConfig,
  type VectorPresetId,
} from '../../lib/vectorizeUtils';
import type {
  VectorizerTraceRequest,
  VectorizerWorkerOutMessage,
} from '../../lib/vectorizerWorker';

interface Props {
  lang?: string;
}

type PreviewView = 'result' | 'original';
type PreviewBackdrop = 'checker' | 'light' | 'dark';

const FALLBACKS: Record<'en' | 'id' | 'es', Record<string, string>> = {
  en: {
    'ui.vector_action': 'Trace to SVG',
    'ui.vector_tracing': 'Tracing SVG...',
    'ui.copy_svg': 'Copy SVG Code',
    'ui.vector_presets_label': 'Tracing Presets',
    'ui.vector_color_count': 'Color Count',
    'ui.vector_smoothing': 'Curve Smoothing',
    'ui.vector_despeckle': 'Noise Filter',
    'ui.vector_reset_preset': 'Reset',
    'ui.vector_privacy_desc':
      'Your images stay on your device. Vector path tracing runs 100% locally in your browser without server uploads.',
    'ui.vector_paths_label': 'paths',
    'ui.bg_backdrop_checker': 'Transparent',
    'ui.bg_backdrop_light': 'Light',
    'ui.bg_backdrop_dark': 'Dark',
    'ui.original': 'Original',
    'ui.result': 'SVG Result',
    'ui.copied': 'Copied!',
    'ui.error_vector_failed': 'Failed to vectorize image.',
  },
  id: {
    'ui.vector_action': 'Konversi ke SVG',
    'ui.vector_tracing': 'Melacak Vektor...',
    'ui.copy_svg': 'Salin Kode SVG',
    'ui.vector_presets_label': 'Preset Vektorisasi',
    'ui.vector_color_count': 'Jumlah Warna',
    'ui.vector_smoothing': 'Kehalusan Kurva',
    'ui.vector_despeckle': 'Filter Bintik',
    'ui.vector_reset_preset': 'Reset',
    'ui.vector_privacy_desc':
      'Gambar Anda tetap di perangkat Anda. Pelacakan jalur vektor berjalan 100% lokal di browser tanpa unggahan server.',
    'ui.vector_paths_label': 'jalur',
    'ui.bg_backdrop_checker': 'Transparan',
    'ui.bg_backdrop_light': 'Terang',
    'ui.bg_backdrop_dark': 'Gelap',
    'ui.original': 'Asli',
    'ui.result': 'Hasil SVG',
    'ui.copied': 'Tersalin!',
    'ui.error_vector_failed': 'Gagal melakukan vektorisasi gambar.',
  },
  es: {
    'ui.vector_action': 'Vectorizar a SVG',
    'ui.vector_tracing': 'Trazando SVG...',
    'ui.copy_svg': 'Copiar Código SVG',
    'ui.vector_presets_label': 'Ajustes Preestablecidos',
    'ui.vector_color_count': 'Cantidad de Colores',
    'ui.vector_smoothing': 'Suavizado de Curva',
    'ui.vector_despeckle': 'Filtro de Ruido',
    'ui.vector_reset_preset': 'Restablecer',
    'ui.vector_privacy_desc':
      'Sus imágenes permanecen en su dispositivo. El trazado vectorial se ejecuta 100% localmente en su navegador.',
    'ui.vector_paths_label': 'trazos',
    'ui.bg_backdrop_checker': 'Transparente',
    'ui.bg_backdrop_light': 'Claro',
    'ui.bg_backdrop_dark': 'Oscuro',
    'ui.original': 'Original',
    'ui.result': 'Resultado SVG',
    'ui.copied': '¡Copiado!',
    'ui.error_vector_failed': 'Error al vectorizar la imagen.',
  },
};

function formatByteSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function isPresetModified(preset: VectorPreset, current: VectorPresetConfig): boolean {
  return (
    preset.colors !== current.colors ||
    preset.blur !== current.blur ||
    preset.curveTolerance !== current.curveTolerance ||
    preset.pathOmit !== current.pathOmit
  );
}

const PREVIEW_RASTER_MAX_SIDE = 1200;

/**
 * Rasterizes an SVG markup string once into a lightweight PNG bitmap Object URL
 * so Chromium/Firefox paint a single GPU texture on scroll/hover instead of
 * re-evaluating thousands of vector `<path>` nodes per frame.
 */
async function createSvgBitmapPreviewUrl(svgString: string): Promise<string> {
  const svgBlobUrl = URL.createObjectURL(new Blob([svgString], { type: 'image/svg+xml' }));

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode SVG preview'));
      el.src = svgBlobUrl;
    });

    const vbMatch = svgString.match(/viewBox="0\s+0\s+([\d.]+)\s+([\d.]+)"/i);
    const natW = vbMatch ? Math.max(1, Number(vbMatch[1])) : img.naturalWidth || 800;
    const natH = vbMatch ? Math.max(1, Number(vbMatch[2])) : img.naturalHeight || 600;
    const scale = PREVIEW_RASTER_MAX_SIDE / Math.max(natW, natH);
    const targetW = Math.max(1, Math.round(natW * scale));
    const targetH = Math.max(1, Math.round(natH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return svgBlobUrl;

    ctx.drawImage(img, 0, 0, targetW, targetH);

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/png')
    );
    if (!pngBlob) return svgBlobUrl;

    const bitmapUrl = URL.createObjectURL(pngBlob);
    URL.revokeObjectURL(svgBlobUrl);
    return bitmapUrl;
  } catch {
    return svgBlobUrl;
  }
}

interface TraceSuccessPayload {
  svgString: string;
  bytes: number;
  paths: number;
}

function Vectorizer({ lang = 'en' }: Props) {
  const rawT = useTranslations(lang);
  const safeLang = (['en', 'id', 'es'].includes(lang) ? lang : 'en') as 'en' | 'id' | 'es';
  const t = useCallback(
    (key: string): string => {
      const val = rawT(key);
      if (!val || val === key || val.startsWith('ui.') || val.startsWith('tool.')) {
        return FALLBACKS[safeLang]?.[key] || FALLBACKS.en[key] || key;
      }
      return val;
    },
    [rawT, safeLang]
  );

  const { download } = useDownload();
  const { copied, copy } = useCopyToClipboard();

  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);

  const [presetId, setPresetId] = useState<VectorPresetId>('default');
  const [presetConfigs, setPresetConfigs] = useState<Record<VectorPresetId, VectorPresetConfig>>(
    createInitialPresetConfigs
  );
  const activeConfig = presetConfigs[presetId];
  const activePresetMeta =
    VECTOR_PRESETS.find((preset) => preset.id === presetId) ?? VECTOR_PRESETS[0];

  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hasResult, setHasResult] = useState(false);
  const [svgPreviewUrl, setSvgPreviewUrl] = useState<string | null>(null);
  const [svgStats, setSvgStats] = useState<{ bytes: number; paths: number } | null>(null);

  const [previewView, setPreviewView] = useState<PreviewView>('result');
  const [backdrop, setBackdrop] = useState<PreviewBackdrop>('checker');

  const activePreviewUrlRef = useRef<string | null>(null);
  const activeSvgPreviewUrlRef = useRef<string | null>(null);
  const resultSvgRef = useRef<string | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const latestJobIdRef = useRef<string | null>(null);
  const pendingJobsRef = useRef<
    Map<
      string,
      {
        resolve: (payload: TraceSuccessPayload) => void;
        reject: (reason: Error) => void;
      }
    >
  >(new Map());

  const setManagedPreviewUrl = useCallback((nextUrl: string | null) => {
    if (activePreviewUrlRef.current) {
      URL.revokeObjectURL(activePreviewUrlRef.current);
    }
    activePreviewUrlRef.current = nextUrl;
    setPreviewUrl(nextUrl);
  }, []);

  const setManagedSvgOutput = useCallback(
    (nextSvg: string | null, nextPreviewUrl: string | null) => {
      if (activeSvgPreviewUrlRef.current) {
        URL.revokeObjectURL(activeSvgPreviewUrlRef.current);
        activeSvgPreviewUrlRef.current = null;
      }

      if (!nextSvg || !nextPreviewUrl) {
        resultSvgRef.current = null;
        setHasResult(false);
        setSvgPreviewUrl(null);
        return;
      }

      resultSvgRef.current = nextSvg;
      activeSvgPreviewUrlRef.current = nextPreviewUrl;
      setHasResult(true);
      setSvgPreviewUrl(nextPreviewUrl);
    },
    []
  );

  const terminateWorker = useCallback(() => {
    latestJobIdRef.current = null;
    pendingJobsRef.current.clear();
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }
  }, []);

  const ensureWorker = useCallback((): Worker => {
    if (workerRef.current) return workerRef.current;

    const worker = new Worker(new URL('../../lib/vectorizerWorker.ts', import.meta.url), {
      type: 'module',
    });

    worker.onmessage = (event: MessageEvent<VectorizerWorkerOutMessage>) => {
      const msg = event.data;
      if (!msg || !msg.id) return;

      const handlers = pendingJobsRef.current.get(msg.id);
      if (!handlers) return;
      pendingJobsRef.current.delete(msg.id);

      if (msg.type === 'trace_done') {
        handlers.resolve({
          svgString: msg.svgString,
          bytes: msg.bytes,
          paths: msg.paths,
        });
      } else {
        handlers.reject(new Error(msg.error || 'Vectorization failed'));
      }
    };

    worker.onerror = (event: ErrorEvent) => {
      const err = new Error(event.message || 'Vectorizer worker crashed');
      for (const [, handlers] of pendingJobsRef.current) {
        handlers.reject(err);
      }
      pendingJobsRef.current.clear();
      worker.terminate();
      if (workerRef.current === worker) {
        workerRef.current = null;
      }
    };

    workerRef.current = worker;
    return worker;
  }, []);

  // Revoke object URLs & terminate worker strictly on unmount
  useEffect(() => {
    return () => {
      if (activePreviewUrlRef.current) {
        URL.revokeObjectURL(activePreviewUrlRef.current);
        activePreviewUrlRef.current = null;
      }
      if (activeSvgPreviewUrlRef.current) {
        URL.revokeObjectURL(activeSvgPreviewUrlRef.current);
        activeSvgPreviewUrlRef.current = null;
      }
      terminateWorker();
    };
  }, [terminateWorker]);

  const handleFiles = (files: File[]) => {
    const selected = files[0];
    if (!selected) return;

    const url = URL.createObjectURL(selected);
    setFile(selected);
    setManagedPreviewUrl(url);
    setManagedSvgOutput(null, null);
    setSvgStats(null);
    setErrorMsg(null);
    setPreviewView('result');

    const img = new Image();
    img.onload = () => setDimensions({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => setDimensions(null);
    img.src = url;
  };

  const clearState = () => {
    terminateWorker();
    setManagedPreviewUrl(null);
    setManagedSvgOutput(null, null);
    setFile(null);
    setDimensions(null);
    setSvgStats(null);
    setErrorMsg(null);
    setIsProcessing(false);
    setPreviewView('result');
  };

  const selectPreset = (preset: VectorPreset) => {
    setPresetId(preset.id);
  };

  const updateActiveConfig = (patch: Partial<VectorPresetConfig>) => {
    setPresetConfigs((prev) => ({
      ...prev,
      [presetId]: {
        ...prev[presetId],
        ...patch,
      },
    }));
  };

  const resetActivePreset = () => {
    const { colors, blur, curveTolerance, pathOmit } = activePresetMeta;
    setPresetConfigs((prev) => ({
      ...prev,
      [presetId]: { colors, blur, curveTolerance, pathOmit },
    }));
  };

  const vectorize = async () => {
    if (!file || !previewUrl || isProcessing) return;
    setIsProcessing(true);
    setErrorMsg(null);

    const jobId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    latestJobIdRef.current = jobId;

    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Failed to decode raster image'));
        el.src = previewUrl;
      });

      const scale =
        Math.max(img.naturalWidth, img.naturalHeight) > MAX_TRACE_DIMENSION
          ? MAX_TRACE_DIMENSION / Math.max(img.naturalWidth, img.naturalHeight)
          : 1;
      const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
      const targetH = Math.max(1, Math.round(img.naturalHeight * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable');

      ctx.drawImage(img, 0, 0, targetW, targetH);
      const imageData = ctx.getImageData(0, 0, targetW, targetH);

      const worker = ensureWorker();
      const result = await new Promise<TraceSuccessPayload>((resolve, reject) => {
        pendingJobsRef.current.set(jobId, { resolve, reject });
        const payload: VectorizerTraceRequest = {
          type: 'trace',
          id: jobId,
          width: targetW,
          height: targetH,
          rgbaBuffer: imageData.data.buffer,
          presetId,
          config: activeConfig,
        };
        worker.postMessage(payload, [imageData.data.buffer]);
      });

      if (latestJobIdRef.current !== jobId) return;

      const bitmapPreviewUrl = await createSvgBitmapPreviewUrl(result.svgString);
      if (latestJobIdRef.current !== jobId) {
        URL.revokeObjectURL(bitmapPreviewUrl);
        return;
      }

      setManagedSvgOutput(result.svgString, bitmapPreviewUrl);
      setSvgStats({ bytes: result.bytes, paths: result.paths });
      setPreviewView('result');
    } catch (error) {
      if (latestJobIdRef.current !== jobId) return;
      console.error('Vectorization failed:', error);
      const msg = t('ui.error_vector_failed');
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      if (latestJobIdRef.current === jobId) {
        setIsProcessing(false);
      }
    }
  };

  const downloadSvg = () => {
    const svg = resultSvgRef.current;
    if (!svg || !file) return;
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const baseName = file.name.replace(/\.[^/.]+$/, '');
    download(blob, `vector-${baseName}.svg`);
  };

  const handleCopySvg = async () => {
    const svg = resultSvgRef.current;
    if (!svg) return;
    await copy(svg);
    toast.success(t('ui.copied'));
  };

  if (!file) {
    return (
      <div className="space-y-6">
        <Dropzone
          onFilesSelected={handleFiles}
          accept="image/jpeg,image/png,image/webp"
          lang={lang}
        />
        <PrivacyShieldCard t={t} descKey="ui.vector_privacy_desc" decorIcon={Zap} />
      </div>
    );
  }

  const backdropClass =
    backdrop === 'light'
      ? 'bg-white'
      : backdrop === 'dark'
      ? 'bg-slate-950'
      : 'bg-[repeating-conic-gradient(#d4d4d8_0%_25%,#f4f4f5_0%_50%)] dark:bg-[repeating-conic-gradient(#27272a_0%_25%,#18181b_0%_50%)] [background-size:20px_20px]';

  return (
    <div className="space-y-6">
      {/* Top Workbench Bar */}
      <div className="bg-m3-surface-container rounded-[28px] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-m3-primary-container flex items-center justify-center shrink-0 text-m3-on-primary-container">
            <FileCode2 size={20} />
          </div>
          <div className="min-w-0">
            <h3 className="font-bold text-m3-on-surface text-sm sm:text-base truncate">
              {file.name}
            </h3>
            <p className="text-xs text-m3-on-surface-variant tabular-nums">
              {formatByteSize(file.size)}
              {dimensions ? ` · ${dimensions.width} × ${dimensions.height}px` : ''}
              {svgStats
                ? ` → SVG ${formatByteSize(svgStats.bytes)} (${svgStats.paths} ${t('ui.vector_paths_label')})`
                : ''}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={clearState}
          disabled={isProcessing}
          className="tool-button-secondary min-h-[44px] w-full sm:w-auto px-4 py-2 text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0"
        >
          <RotateCcw size={14} />
          <span>{t('ui.clear')}</span>
        </button>
      </div>

      {/* Main Workbench Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 lg:items-start">
        {/* Preview Stage */}
        <div className="lg:col-span-7 bg-m3-surface-container rounded-[28px] p-4 sm:p-6 flex flex-col gap-4 min-h-[400px] lg:min-h-[520px]">
          {/* Preview Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-m3-outline-variant/40">
            <div className="flex items-center gap-1 bg-m3-surface-low p-1 rounded-full">
              <button
                type="button"
                onClick={() => setPreviewView('original')}
                aria-pressed={!hasResult || previewView === 'original'}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
                  !hasResult || previewView === 'original'
                    ? 'bg-m3-secondary-container text-m3-on-secondary-container'
                    : 'text-m3-on-surface-variant hover:text-m3-on-surface'
                }`}
              >
                {t('ui.original')}
              </button>
              <button
                type="button"
                onClick={() => setPreviewView('result')}
                disabled={!hasResult}
                aria-pressed={Boolean(hasResult && previewView === 'result')}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
                  hasResult && previewView === 'result'
                    ? 'bg-m3-secondary-container text-m3-on-secondary-container'
                    : 'text-m3-on-surface-variant hover:text-m3-on-surface'
                }`}
              >
                {t('ui.result')}
              </button>
            </div>

            {hasResult && previewView === 'result' && (
              <div className="flex items-center gap-1 bg-m3-surface-low p-1 rounded-full">
                {(['checker', 'light', 'dark'] as PreviewBackdrop[]).map((bg) => {
                  const key =
                    bg === 'checker'
                      ? 'ui.bg_backdrop_checker'
                      : bg === 'light'
                      ? 'ui.bg_backdrop_light'
                      : 'ui.bg_backdrop_dark';
                  return (
                    <button
                      key={bg}
                      type="button"
                      onClick={() => setBackdrop(bg)}
                      aria-pressed={backdrop === bg}
                      className={`min-h-[36px] px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
                        backdrop === bg
                          ? 'bg-m3-primary text-m3-on-primary'
                          : 'text-m3-on-surface-variant hover:text-m3-on-surface'
                      }`}
                    >
                      {t(key)}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Graphic Display Area */}
          <div
            className={`flex-1 flex items-center justify-center relative rounded-2xl overflow-hidden p-4 min-h-[320px] lg:min-h-[420px] [contain:layout_paint] ${
              hasResult && previewView === 'result' ? backdropClass : 'bg-m3-surface-low'
            }`}
          >
            {(!svgPreviewUrl || previewView === 'original') && previewUrl && (
              <img
                src={previewUrl}
                decoding="async"
                className="max-h-[440px] max-w-full w-auto h-auto object-contain rounded-xl shadow-xs"
                alt={t('ui.original')}
              />
            )}

            {svgPreviewUrl && previewView === 'result' && (
              <img
                src={svgPreviewUrl}
                decoding="async"
                className="max-h-[440px] max-w-full w-auto h-auto object-contain block select-none"
                alt={t('ui.result')}
              />
            )}

            {isProcessing && (
              <div
                role="status"
                aria-live="polite"
                className="absolute inset-0 bg-m3-surface-container/80 backdrop-blur-xs flex flex-col items-center justify-center gap-3 p-6 text-center z-20"
              >
                <Loader2 size={28} className="animate-spin text-m3-primary" />
                <p className="text-sm font-bold text-m3-on-surface">{t('ui.vector_tracing')}</p>
              </div>
            )}
          </div>
        </div>

        {/* Settings & Export Sidebar */}
        <div className="lg:col-span-5 space-y-5 lg:sticky lg:top-6">
          <div className="bg-m3-surface-container rounded-[28px] p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <h3
                id="vector-presets-heading"
                className="font-bold text-m3-on-surface flex items-center gap-2 text-xs uppercase tracking-wider"
              >
                <Palette size={17} className="text-m3-primary" />
                <span>{t('ui.vector_presets_label')}</span>
              </h3>

              {isPresetModified(activePresetMeta, activeConfig) && (
                <button
                  type="button"
                  onClick={resetActivePreset}
                  disabled={isProcessing}
                  className="text-xs font-semibold text-m3-primary hover:underline cursor-pointer disabled:opacity-40"
                >
                  {t('ui.vector_reset_preset')}
                </button>
              )}
            </div>

            <div
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2"
              role="group"
              aria-labelledby="vector-presets-heading"
            >
              {VECTOR_PRESETS.map((p) => {
                const isSelected = presetId === p.id;
                const cfg = presetConfigs[p.id];
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => selectPreset(p)}
                    disabled={isProcessing}
                    aria-pressed={isSelected}
                    className={`min-h-[56px] w-full p-3.5 rounded-2xl text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
                      isSelected
                        ? 'bg-m3-secondary-container text-m3-on-secondary-container font-bold'
                        : 'bg-m3-surface-high text-m3-on-surface-variant hover:text-m3-on-surface'
                    }`}
                  >
                    <div className="font-bold text-sm">{t(p.nameKey)}</div>
                    <div
                      className={`text-xs mt-0.5 tabular-nums ${
                        isSelected ? 'opacity-85' : 'text-m3-on-surface-variant'
                      }`}
                    >
                      {cfg.colors} {t('ui.colors')} · {cfg.blur > 0 ? t('ui.smooth') : t('ui.sharp')}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Fine Controls */}
            <div className="space-y-4 pt-4 border-t border-m3-outline-variant/40">
              <div className="space-y-2">
                <div className="flex justify-between items-center gap-2">
                  <label
                    htmlFor="vector-color-count"
                    className="text-xs font-bold text-m3-on-surface-variant uppercase tracking-wider"
                  >
                    {t('ui.vector_color_count')}
                  </label>
                  <span className="text-xs font-mono tabular-nums font-bold px-2.5 py-0.5 rounded-full bg-m3-primary-container text-m3-on-primary-container">
                    {activeConfig.colors}
                  </span>
                </div>
                <input
                  id="vector-color-count"
                  type="range"
                  min={2}
                  max={64}
                  step={1}
                  value={activeConfig.colors}
                  disabled={isProcessing}
                  aria-valuetext={`${activeConfig.colors} ${t('ui.colors')}`}
                  onChange={(e) => updateActiveConfig({ colors: Number(e.target.value) })}
                  className="w-full h-8 accent-m3-primary cursor-pointer rounded-lg"
                />
              </div>

              <div className="space-y-2">
                <div className="flex justify-between items-center gap-2">
                  <label
                    htmlFor="vector-blur"
                    className="text-xs font-bold text-m3-on-surface-variant uppercase tracking-wider"
                  >
                    {t('ui.vector_smoothing')}
                  </label>
                  <span className="text-xs font-mono tabular-nums font-bold px-2.5 py-0.5 rounded-full bg-m3-primary-container text-m3-on-primary-container">
                    {activeConfig.blur}px
                  </span>
                </div>
                <input
                  id="vector-blur"
                  type="range"
                  min={0}
                  max={5}
                  step={1}
                  value={activeConfig.blur}
                  disabled={isProcessing}
                  aria-valuetext={`${activeConfig.blur}px`}
                  onChange={(e) => updateActiveConfig({ blur: Number(e.target.value) })}
                  className="w-full h-8 accent-m3-primary cursor-pointer rounded-lg"
                />
              </div>

              <div className="space-y-2">
                <div className="flex justify-between items-center gap-2">
                  <label
                    htmlFor="vector-despeckle"
                    className="text-xs font-bold text-m3-on-surface-variant uppercase tracking-wider"
                  >
                    {t('ui.vector_despeckle')}
                  </label>
                  <span className="text-xs font-mono tabular-nums font-bold px-2.5 py-0.5 rounded-full bg-m3-primary-container text-m3-on-primary-container">
                    {activeConfig.pathOmit}px
                  </span>
                </div>
                <input
                  id="vector-despeckle"
                  type="range"
                  min={0}
                  max={64}
                  step={2}
                  value={activeConfig.pathOmit}
                  disabled={isProcessing}
                  aria-valuetext={`${activeConfig.pathOmit}px`}
                  onChange={(e) => updateActiveConfig({ pathOmit: Number(e.target.value) })}
                  className="w-full h-8 accent-m3-primary cursor-pointer rounded-lg"
                />
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="p-3.5 rounded-2xl bg-m3-error-container text-m3-on-error-container text-xs font-semibold flex items-start gap-2"
              >
                <AlertCircle size={16} className="shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Primary & Export Actions */}
            <div className="pt-1 space-y-2.5">
              <button
                type="button"
                onClick={vectorize}
                disabled={isProcessing}
                className="tool-button-primary w-full min-h-[48px] py-3 px-6 flex items-center justify-center gap-2 text-sm"
              >
                {isProcessing ? <Loader2 size={18} className="animate-spin" /> : <Zap size={18} />}
                <span>{isProcessing ? t('ui.vector_tracing') : t('ui.vector_action')}</span>
              </button>

              {hasResult && (
                <>
                  <button
                    type="button"
                    onClick={downloadSvg}
                    className="w-full min-h-[48px] py-3 px-6 bg-m3-tertiary-container hover:brightness-95 text-m3-on-tertiary-container rounded-full font-bold flex items-center justify-center gap-2 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-tertiary text-sm"
                  >
                    <Download size={18} />
                    <span>{t('ui.download')} SVG</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopySvg}
                    className="tool-button-tonal w-full min-h-[44px] py-2.5 px-6 flex items-center justify-center gap-2 text-xs font-bold"
                  >
                    {copied ? <Check size={16} /> : <Copy size={16} />}
                    <span>{copied ? t('ui.copied') : t('ui.copy_svg')}</span>
                  </button>
                </>
              )}
            </div>
          </div>

          <PrivacyShieldCard t={t} descKey="ui.vector_privacy_desc" decorIcon={Zap} />
        </div>
      </div>
    </div>
  );
}

export default withErrorBoundary(Vectorizer);
