import { withErrorBoundary } from '../ui/withErrorBoundary';
import { PrivacyShieldCard } from '../ui/PrivacyShieldCard';
import toast from 'react-hot-toast';
import { useState, useRef, useEffect, useCallback } from 'react';
import { Dropzone } from '../ui/Dropzone';
import {
  Download,
  Eraser,
  ImageIcon,
  Loader2,
  RotateCcw,
  Plus,
  Archive,
  AlertCircle,
  SlidersHorizontal,
  Sparkles,
  Droplets,
  Palette,
  Layers,
  X,
  ArrowLeftRight,
} from 'lucide-react';
import { useTranslations } from '../../lib/i18n';
import { useDownload } from '../../lib/hooks/useDownload';
import { zipSync } from 'fflate';
import { buildAdjustedRgba, type AlphaAdjustmentOptions } from '../../lib/bgMaskRefinement';
import { composeCutoutBlob, type BackdropMode } from '../../lib/bgCompositor';
import type { WorkerOutMessage } from '../../lib/bgRemovalWorker';

interface Props {
  lang?: string;
}

type CompareViewMode = 'split' | 'result' | 'original';

interface BgQueueItem {
  id: string;
  file: File;
  previewUrl: string;
  width: number;
  height: number;
  cleanRgba: Uint8ClampedArray | null;
  baseMask: Uint8Array | null;
  cutoutPreviewUrl: string | null;
  status: 'pending' | 'processing' | 'completed' | 'error';
  errorMsg?: string;
}

const SOLID_COLOR_PRESETS = ['#ffffff', '#0f172a', '#2563eb', '#dc2626', '#10b981', '#f59e0b'];

const FALLBACKS: Record<'en' | 'id' | 'es', Record<string, string>> = {
  en: {
    'ui.bg_backdrop_label': 'Background Style',
    'ui.bg_backdrop_checker': 'Transparent',
    'ui.bg_backdrop_color': 'Color',
    'ui.bg_backdrop_blur': 'Blur',
    'ui.bg_backdrop_image': 'Image',
    'ui.bg_settings_title': 'Cutout & Backdrop',
    'ui.bg_downloading_model': 'Downloading AI model (~42 MB, cached locally)...',
    'ui.bg_blur_amount': 'Blur Intensity',
    'ui.bg_custom_color': 'Custom Color',
    'ui.bg_upload_backdrop': 'Choose Background Photo',
    'ui.bg_change_backdrop': 'Change Photo',
    'ui.bg_compare_view': 'Compare',
    'ui.bg_compare_slider': 'Before and after comparison slider',
    'ui.bg_process_all': 'Remove Background',
    'ui.bg_reprocess': 'Re-run AI',
    'ui.bg_edge_refine_title': 'Instant Edge Refinement',
    'ui.bg_edge_smooth': 'Feather',
    'ui.bg_shrink_grow': 'Edge Offset',
    'ui.bg_refinement': 'Crispness',
    'ui.bg_queue_count': 'Images',
    'ui.add_more_images': 'Add Images',
    'ui.download_all_zip': 'Download All (ZIP)',
    'ui.download_started': 'Download started',
    'ui.error_bg_remover_failed': 'Failed to remove background. Please try another image.',
    'ui.processing_ai': 'AI Segmenting...',
    'ui.original': 'Original',
    'ui.result': 'Result',
  },
  id: {
    'ui.bg_backdrop_label': 'Gaya Latar Belakang',
    'ui.bg_backdrop_checker': 'Transparan',
    'ui.bg_backdrop_color': 'Warna',
    'ui.bg_backdrop_blur': 'Blur',
    'ui.bg_backdrop_image': 'Gambar',
    'ui.bg_settings_title': 'Potongan & Latar',
    'ui.bg_downloading_model': 'Mengunduh model AI (~42 MB, tersimpan di cache lokal)...',
    'ui.bg_blur_amount': 'Intensitas Blur',
    'ui.bg_custom_color': 'Warna Kustom',
    'ui.bg_upload_backdrop': 'Pilih Foto Latar',
    'ui.bg_change_backdrop': 'Ganti Foto',
    'ui.bg_compare_view': 'Bandingkan',
    'ui.bg_compare_slider': 'Slider perbandingan sebelum dan sesudah',
    'ui.bg_process_all': 'Hapus Latar Belakang',
    'ui.bg_reprocess': 'Proses AI Ulang',
    'ui.bg_edge_refine_title': 'Penghalusan Tepi Instan',
    'ui.bg_edge_smooth': 'Haluskan',
    'ui.bg_shrink_grow': 'Geser Tepi',
    'ui.bg_refinement': 'Ketajaman',
    'ui.bg_queue_count': 'Gambar',
    'ui.add_more_images': 'Tambah Gambar',
    'ui.download_all_zip': 'Unduh Semua (ZIP)',
    'ui.download_started': 'Unduhan dimulai',
    'ui.error_bg_remover_failed': 'Gagal menghapus latar belakang. Silakan coba gambar lain.',
    'ui.processing_ai': 'AI Memproses...',
    'ui.original': 'Asli',
    'ui.result': 'Hasil',
  },
  es: {
    'ui.bg_backdrop_label': 'Estilo de Fondo',
    'ui.bg_backdrop_checker': 'Transparente',
    'ui.bg_backdrop_color': 'Color',
    'ui.bg_backdrop_blur': 'Desenfoque',
    'ui.bg_backdrop_image': 'Imagen',
    'ui.bg_settings_title': 'Recorte y Fondo',
    'ui.bg_downloading_model': 'Descargando modelo AI (~42 MB, en caché local)...',
    'ui.bg_blur_amount': 'Intensidad de Desenfoque',
    'ui.bg_custom_color': 'Color Personalizado',
    'ui.bg_upload_backdrop': 'Elegir Imagen de Fondo',
    'ui.bg_change_backdrop': 'Cambiar Imagen',
    'ui.bg_compare_view': 'Comparar',
    'ui.bg_compare_slider': 'Control deslizante de comparación',
    'ui.bg_process_all': 'Eliminar Fondo',
    'ui.bg_reprocess': 'Reprocesar IA',
    'ui.bg_edge_refine_title': 'Refinamiento Instantáneo',
    'ui.bg_edge_smooth': 'Suavizado',
    'ui.bg_shrink_grow': 'Ajuste de Borde',
    'ui.bg_refinement': 'Nitidez',
    'ui.bg_queue_count': 'Imágenes',
    'ui.add_more_images': 'Añadir Imágenes',
    'ui.download_all_zip': 'Descargar Todo (ZIP)',
    'ui.download_started': 'Descarga iniciada',
    'ui.error_bg_remover_failed': 'Error al eliminar el fondo. Intente con otra imagen.',
    'ui.processing_ai': 'Procesando IA...',
    'ui.original': 'Original',
    'ui.result': 'Resultado',
  },
};

function renderBufferToCanvas(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  const imageData = new ImageData(new Uint8ClampedArray(rgba), width, height);
  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = src;
  });
}

function BackgroundRemover({ lang = 'en' }: Props) {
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

  const [items, setItems] = useState<BgQueueItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [isProcessingBatch, setIsProcessingBatch] = useState(false);
  const [isZipping, setIsZipping] = useState(false);

  const [modelProgress, setModelProgress] = useState<number | null>(null);
  const [isModelReady, setIsModelReady] = useState(false);

  // Studio view & backdrop state
  const [viewMode, setViewMode] = useState<CompareViewMode>('split');
  const [splitPercent, setSplitPercent] = useState<number>(50);
  const [backdropMode, setBackdropMode] = useState<BackdropMode>('transparent');
  const [solidColor, setSolidColor] = useState<string>('#ffffff');
  const [blurAmount, setBlurAmount] = useState<number>(14);
  const [customBgUrl, setCustomBgUrl] = useState<string | null>(null);

  // Real-time edge refinement controls (applied synchronously over cached worker mask)
  const [smoothness, setSmoothness] = useState<number>(0);
  const [expansion, setExpansion] = useState<number>(0);
  const [refinement, setRefinement] = useState<number>(1.0);

  const workerRef = useRef<Worker | null>(null);
  const pendingResolversRef = useRef<
    Map<
      string,
      {
        resolve: (data: Extract<WorkerOutMessage, { type: 'processing_done' }>) => void;
        reject: (err: Error) => void;
      }
    >
  >(new Map());
  const activeUrlsRef = useRef<Set<string>>(new Set());
  const addInputRef = useRef<HTMLInputElement | null>(null);
  const customBgInputRef = useRef<HTMLInputElement | null>(null);

  const trackUrl = useCallback((url: string): string => {
    if (url) activeUrlsRef.current.add(url);
    return url;
  }, []);

  const revokeUrl = useCallback((url: string | null | undefined) => {
    if (!url) return;
    URL.revokeObjectURL(url);
    activeUrlsRef.current.delete(url);
  }, []);

  // Terminate worker and revoke object URLs cleanly on unmount
  useEffect(() => {
    const urls = activeUrlsRef.current;
    const resolvers = pendingResolversRef.current;
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
      resolvers.forEach(({ reject }) => reject(new Error('Component unmounted')));
      resolvers.clear();
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  const ensureWorker = useCallback((): Worker => {
    if (workerRef.current) return workerRef.current;

    const worker = new Worker(new URL('../../lib/bgRemovalWorker.ts', import.meta.url), {
      type: 'module',
    });

    worker.addEventListener('message', (event: MessageEvent<WorkerOutMessage>) => {
      const msg = event.data;
      if (msg.type === 'progress') {
        setModelProgress(msg.progress);
      } else if (msg.type === 'ready') {
        setIsModelReady(true);
        setModelProgress(null);
      } else if (msg.type === 'processing_done') {
        setIsModelReady(true);
        setModelProgress(null);
        const resolver = pendingResolversRef.current.get(msg.id);
        if (resolver) {
          pendingResolversRef.current.delete(msg.id);
          resolver.resolve(msg);
        }
      } else if (msg.type === 'error') {
        if (msg.id) {
          const resolver = pendingResolversRef.current.get(msg.id);
          if (resolver) {
            pendingResolversRef.current.delete(msg.id);
            resolver.reject(new Error(msg.error));
          }
        } else {
          setModelProgress(null);
          toast.error(msg.error || t('ui.error_bg_remover_failed'));
        }
      }
    });

    worker.addEventListener('error', (err) => {
      console.error('Worker runtime error:', err);
      const message = t('ui.error_bg_remover_failed');
      pendingResolversRef.current.forEach(({ reject }) => reject(new Error(message)));
      pendingResolversRef.current.clear();
    });

    workerRef.current = worker;
    return worker;
  }, [t]);

  const buildPreviewUrl = useCallback(
    async (
      rgba: Uint8ClampedArray,
      baseMask: Uint8Array,
      width: number,
      height: number,
      adjustments: AlphaAdjustmentOptions
    ): Promise<string> => {
      const adjusted = buildAdjustedRgba(rgba, baseMask, width, height, adjustments);
      const canvas = renderBufferToCanvas(adjusted, width, height);
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Preview encode failed'))), 'image/png');
      });
      return trackUrl(URL.createObjectURL(blob));
    },
    [trackUrl]
  );

  const runQueue = useCallback(
    async (targetItems: BgQueueItem[]) => {
      const queue = targetItems.filter((item) => item.status === 'pending' || item.status === 'error');
      if (queue.length === 0) return;

      setIsProcessingBatch(true);
      const worker = ensureWorker();
      if (!isModelReady && modelProgress === null) {
        setModelProgress(0);
      }

      let successCount = 0;

      for (const target of queue) {
        setItems((prev) =>
          prev.map((it) =>
            it.id === target.id ? { ...it, status: 'processing', errorMsg: undefined } : it
          )
        );

        try {
          const doneMsg = await new Promise<Extract<WorkerOutMessage, { type: 'processing_done' }>>(
            (resolve, reject) => {
              pendingResolversRef.current.set(target.id, { resolve, reject });
              worker.postMessage({ type: 'process', id: target.id, file: target.file });
            }
          );

          const cleanRgba = new Uint8ClampedArray(doneMsg.cleanRgbaBuffer);
          const baseMask = new Uint8Array(doneMsg.baseMaskBuffer);
          const cutoutPreviewUrl = await buildPreviewUrl(
            cleanRgba,
            baseMask,
            doneMsg.width,
            doneMsg.height,
            { smoothness, expansion, refinement }
          );

          setItems((prev) =>
            prev.map((it) => {
              if (it.id !== target.id) return it;
              revokeUrl(it.cutoutPreviewUrl);
              return {
                ...it,
                width: doneMsg.width,
                height: doneMsg.height,
                cleanRgba,
                baseMask,
                cutoutPreviewUrl,
                status: 'completed',
              };
            })
          );
          successCount++;
        } catch (err) {
          console.error('RMBG error for', target.file.name, err);
          const message = t('ui.error_bg_remover_failed');
          setItems((prev) =>
            prev.map((it) =>
              it.id === target.id ? { ...it, status: 'error', errorMsg: message } : it
            )
          );
        }
      }

      setIsProcessingBatch(false);
      if (successCount > 0) {
        setViewMode((prev) => (prev === 'original' ? 'split' : prev));
      } else {
        toast.error(t('ui.error_bg_remover_failed'));
      }
    },
    [ensureWorker, isModelReady, modelProgress, buildPreviewUrl, smoothness, expansion, refinement, revokeUrl, t]
  );

  const handleFiles = (newFiles: File[]) => {
    if (!newFiles.length) return;
    const created: BgQueueItem[] = newFiles.map((f, idx) => ({
      id: `${f.name}-${f.size}-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      file: f,
      previewUrl: trackUrl(URL.createObjectURL(f)),
      width: 0,
      height: 0,
      cleanRgba: null,
      baseMask: null,
      cutoutPreviewUrl: null,
      status: 'pending',
    }));

    setItems((prev) => [...prev, ...created]);
    if (!activeId && created[0]) {
      setActiveId(created[0].id);
    }

    // Auto-start RMBG inference seamlessly when user drops/picks images
    void runQueue(created);
  };

  // Update active item's instant edge preview whenever sliders change without re-running AI
  const activeItem = items.find((it) => it.id === activeId) || items[0] || null;
  const activeCompleted = activeItem?.status === 'completed' && activeItem.cleanRgba && activeItem.baseMask;

  useEffect(() => {
    if (!activeItem || !activeCompleted) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const nextUrl = await buildPreviewUrl(
          activeItem.cleanRgba!,
          activeItem.baseMask!,
          activeItem.width,
          activeItem.height,
          { smoothness, expansion, refinement }
        );
        if (cancelled) {
          revokeUrl(nextUrl);
          return;
        }
        setItems((prev) =>
          prev.map((it) => {
            if (it.id !== activeItem.id) return it;
            if (it.cutoutPreviewUrl && it.cutoutPreviewUrl !== nextUrl) {
              revokeUrl(it.cutoutPreviewUrl);
            }
            return { ...it, cutoutPreviewUrl: nextUrl };
          })
        );
      } catch (err) {
        console.error('Edge adjustment preview error:', err);
      }
    }, 35);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // Intentionally scoped to active item identity + slider values to re-render cutout preview cleanly
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeItem?.id, smoothness, expansion, refinement]);

  const removeItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((it) => it.id === id);
      if (target) {
        revokeUrl(target.previewUrl);
        revokeUrl(target.cutoutPreviewUrl);
      }
      const next = prev.filter((it) => it.id !== id);
      if (activeId === id) {
        setActiveId(next[0]?.id || null);
      }
      return next;
    });
  };

  const clearAll = () => {
    items.forEach((it) => {
      revokeUrl(it.previewUrl);
      revokeUrl(it.cutoutPreviewUrl);
    });
    revokeUrl(customBgUrl);
    setCustomBgUrl(null);
    setItems([]);
    setActiveId(null);
    setViewMode('split');
    setSplitPercent(50);
  };

  const handleCustomBgChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    revokeUrl(customBgUrl);
    const nextUrl = trackUrl(URL.createObjectURL(file));
    setCustomBgUrl(nextUrl);
    setBackdropMode('image');
    e.target.value = '';
  };

  const renderCompositeBlobForItem = async (item: BgQueueItem): Promise<Blob> => {
    if (!item.cleanRgba || !item.baseMask) {
      throw new Error('Item not processed yet');
    }
    const adjusted = buildAdjustedRgba(item.cleanRgba, item.baseMask, item.width, item.height, {
      smoothness,
      expansion,
      refinement,
    });
    const fgCanvas = renderBufferToCanvas(adjusted, item.width, item.height);

    const originalImage =
      backdropMode === 'blur' ? await loadHtmlImage(item.previewUrl) : null;
    const customBgImage =
      backdropMode === 'image' && customBgUrl ? await loadHtmlImage(customBgUrl) : null;

    return composeCutoutBlob(fgCanvas, {
      mode: backdropMode,
      solidColor,
      blurRadius: blurAmount,
      originalImage,
      customBgImage,
    });
  };

  const downloadSingle = async (item: BgQueueItem) => {
    try {
      const blob = await renderCompositeBlobForItem(item);
      const baseName = item.file.name.replace(/\.[^/.]+$/, '');
      download(blob, `no-bg-${baseName}.png`);
      toast.success(t('ui.download_started'));
    } catch (err) {
      console.error('Export error:', err);
      toast.error(t('ui.error_bg_remover_failed'));
    }
  };

  const downloadAllZip = async () => {
    const completed = items.filter((it) => it.status === 'completed' && it.cleanRgba && it.baseMask);
    if (completed.length === 0 || isZipping) return;

    setIsZipping(true);
    try {
      const entries: Record<string, Uint8Array> = {};
      const usedNames = new Set<string>();

      for (const item of completed) {
        const blob = await renderCompositeBlobForItem(item);
        const base = item.file.name.replace(/\.[^/.]+$/, '');
        let name = `no-bg-${base}.png`;
        let counter = 1;
        while (usedNames.has(name)) {
          name = `no-bg-${base}-${counter}.png`;
          counter++;
        }
        usedNames.add(name);
        entries[name] = new Uint8Array(await blob.arrayBuffer());
      }

      const zipped = zipSync(entries);
      const zipBlob = new Blob([zipped.buffer as ArrayBuffer], { type: 'application/zip' });
      download(zipBlob, 'lumea-cutouts.zip');
      toast.success(t('ui.download_started'));
    } catch (err) {
      console.error('ZIP export error:', err);
      toast.error(t('ui.error_bg_remover_failed'));
    } finally {
      setIsZipping(false);
    }
  };

  if (items.length === 0) {
    return (
      <div className="space-y-6">
        <Dropzone
          onFilesSelected={handleFiles}
          accept="image/jpeg,image/png,image/webp"
          multiple={true}
          lang={lang}
        />
        <PrivacyShieldCard t={t} descKey="ui.bg_remover_desc" decorIcon={Eraser} />
      </div>
    );
  }

  const completedItems = items.filter((it) => it.status === 'completed');
  const hasPendingOrError = items.some((it) => it.status === 'pending' || it.status === 'error');
  const showCutoutLayer = Boolean(activeItem?.cutoutPreviewUrl && viewMode !== 'original');

  const checkerBackgroundClass =
    'bg-[repeating-conic-gradient(#d4d4d8_0%_25%,#f4f4f5_0%_50%)] dark:bg-[repeating-conic-gradient(#27272a_0%_25%,#18181b_0%_50%)] [background-size:20px_20px]';

  return (
    <div className="space-y-6">
      {/* Hidden inputs */}
      <input
        ref={addInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        onChange={(e) => {
          const picked = Array.from(e.target.files || []);
          if (picked.length > 0) handleFiles(picked);
          e.target.value = '';
        }}
        className="sr-only"
        aria-label={t('ui.add_more_images')}
      />
      <input
        ref={customBgInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleCustomBgChange}
        className="sr-only"
        aria-label={t('ui.bg_upload_backdrop')}
      />

      {/* Top Workbench Bar */}
      <div className="bg-m3-surface-container rounded-[28px] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-m3-primary-container flex items-center justify-center shrink-0 text-m3-on-primary-container">
            <Sparkles size={20} />
          </div>
          <div className="min-w-0">
            <h3 className="font-bold text-m3-on-surface text-sm sm:text-base truncate tabular-nums">
              {activeItem?.file.name}
            </h3>
            <p className="text-xs text-m3-on-surface-variant tabular-nums">
              RMBG-1.4 AI · {items.length} {t('ui.bg_queue_count')} · {completedItems.length}/{items.length}{' '}
              {t('ui.result')}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => addInputRef.current?.click()}
            disabled={isProcessingBatch}
            className="tool-button-tonal min-h-[44px] px-4 py-2 text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <Plus size={15} />
            <span>{t('ui.add_more_images')}</span>
          </button>

          {completedItems.length > 1 && (
            <button
              type="button"
              onClick={downloadAllZip}
              disabled={isZipping || isProcessingBatch}
              className="tool-button-primary min-h-[44px] px-4 py-2 text-xs font-bold flex items-center justify-center gap-1.5"
            >
              {isZipping ? <Loader2 size={15} className="animate-spin" /> : <Archive size={15} />}
              <span>{t('ui.download_all_zip')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={clearAll}
            disabled={isProcessingBatch}
            className="tool-button-secondary min-h-[44px] px-4 py-2 text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <RotateCcw size={14} />
            <span>{t('ui.clear')}</span>
          </button>
        </div>
      </div>

      {/* Model First-Time Download Progress Bar */}
      {modelProgress !== null && (
        <div
          role="status"
          aria-live="polite"
          className="bg-m3-surface-container rounded-[24px] p-4 sm:p-5 space-y-2.5 border border-m3-primary/25"
        >
          <div className="flex items-center justify-between gap-2 text-xs font-bold text-m3-on-surface tabular-nums">
            <span className="flex items-center gap-2">
              <Loader2 size={15} className="animate-spin text-m3-primary shrink-0" />
              <span>{t('ui.bg_downloading_model')}</span>
            </span>
            <span className="text-m3-primary">{modelProgress}%</span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={modelProgress}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={t('ui.bg_downloading_model')}
            className="w-full h-2.5 bg-m3-surface-high rounded-full overflow-hidden"
          >
            <div
              className="h-full bg-m3-primary transition-all duration-200 ease-out rounded-full"
              style={{ width: `${modelProgress}%` }}
            />
          </div>
        </div>
      )}

      {/* Batch Queue Strip (shown when 2+ images loaded) */}
      {items.length > 1 && (
        <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
          {items.map((it) => {
            const isActive = it.id === activeItem?.id;
            return (
              <div
                key={it.id}
                className={`relative shrink-0 rounded-2xl p-1 border-2 transition-all flex items-center gap-2 bg-m3-surface-container ${
                  isActive ? 'border-m3-primary ring-2 ring-m3-primary/25' : 'border-transparent'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveId(it.id)}
                  className="flex items-center gap-2 pr-2 rounded-xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                >
                  <img
                    src={it.cutoutPreviewUrl || it.previewUrl}
                    alt={it.file.name}
                    className="w-11 h-11 rounded-xl object-cover bg-m3-surface-high"
                  />
                  <div className="text-left max-w-[110px]">
                    <p className="text-[11px] font-bold text-m3-on-surface truncate">{it.file.name}</p>
                    <p className="text-[10px] text-m3-on-surface-variant">
                      {it.status === 'processing'
                        ? t('ui.processing_ai')
                        : it.status === 'completed'
                        ? t('ui.result')
                        : it.status === 'error'
                        ? 'Error'
                        : 'Pending'}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => removeItem(it.id)}
                  disabled={it.status === 'processing'}
                  aria-label={`${t('ui.remove_file')} ${it.file.name}`}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-m3-on-surface-variant hover:text-m3-error hover:bg-m3-error-container/40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-error"
                >
                  <X size={14} />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Main Studio Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 lg:items-start">
        {/* Left: Interactive Before/After Preview Stage */}
        <div className="lg:col-span-7 bg-m3-surface-container rounded-[28px] p-4 sm:p-6 flex flex-col gap-4 min-h-[420px] lg:min-h-[540px]">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-m3-outline-variant/40">
            <div className="flex items-center gap-1 bg-m3-surface-low p-1 rounded-full">
              {(['original', 'split', 'result'] as CompareViewMode[]).map((modeOption) => {
                const disabled = modeOption !== 'original' && !activeItem?.cutoutPreviewUrl;
                const active = (activeItem?.cutoutPreviewUrl ? viewMode : 'original') === modeOption;
                const label =
                  modeOption === 'original'
                    ? t('ui.original')
                    : modeOption === 'split'
                    ? t('ui.bg_compare_view')
                    : t('ui.result');
                return (
                  <button
                    key={modeOption}
                    type="button"
                    disabled={disabled}
                    aria-pressed={active}
                    onClick={() => setViewMode(modeOption)}
                    className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
                      active
                        ? 'bg-m3-secondary-container text-m3-on-secondary-container'
                        : 'text-m3-on-surface-variant hover:text-m3-on-surface'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {activeItem?.status === 'completed' && (
              <span className="text-[11px] font-mono tabular-nums text-m3-on-surface-variant">
                {activeItem.width} × {activeItem.height}px
              </span>
            )}
          </div>

          {/* Interactive Stage */}
          <div className="flex-1 flex items-center justify-center relative rounded-2xl overflow-hidden bg-m3-surface-low p-4 min-h-[340px] lg:min-h-[440px]">
            {activeItem && (
              <div className="relative inline-flex items-center justify-center max-w-full rounded-2xl overflow-hidden shadow-sm select-none">
                {/* Base Original Image (determines exact aspect container dimensions) */}
                <img
                  src={activeItem.previewUrl}
                  alt={t('ui.original')}
                  className={`max-h-[450px] w-auto max-w-full object-contain block ${
                    showCutoutLayer && viewMode === 'result' ? 'opacity-0' : 'opacity-100'
                  }`}
                />

                {/* Backdrop + Cutout Overlay (clipped at splitPercent in Split Compare mode) */}
                {showCutoutLayer && activeItem.cutoutPreviewUrl && (
                  <div
                    className="absolute inset-0 overflow-hidden"
                    style={
                      viewMode === 'split'
                        ? { clipPath: `inset(0 0 0 ${splitPercent}%)` }
                        : undefined
                    }
                  >
                    {/* Live Preview Backdrop */}
                    {backdropMode === 'transparent' && (
                      <div className={`absolute inset-0 ${checkerBackgroundClass}`} />
                    )}
                    {backdropMode === 'color' && (
                      <div
                        className="absolute inset-0"
                        style={{ backgroundColor: solidColor }}
                      />
                    )}
                    {backdropMode === 'blur' && (
                      <img
                        src={activeItem.previewUrl}
                        alt=""
                        aria-hidden="true"
                        className="absolute inset-0 w-full h-full object-contain scale-105"
                        style={{ filter: `blur(${blurAmount}px)` }}
                      />
                    )}
                    {backdropMode === 'image' && customBgUrl && (
                      <img
                        src={customBgUrl}
                        alt=""
                        aria-hidden="true"
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                    )}

                    {/* Foreground Cutout */}
                    <img
                      src={activeItem.cutoutPreviewUrl}
                      alt={t('ui.result')}
                      className="relative z-10 w-full h-full object-contain block"
                    />
                  </div>
                )}

                {/* Interactive Split Divider & Range Input */}
                {showCutoutLayer && viewMode === 'split' && (
                  <>
                    <div
                      aria-hidden="true"
                      className="absolute inset-y-0 z-20 w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.6)] pointer-events-none"
                      style={{ left: `${splitPercent}%` }}
                    >
                      <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-white text-slate-900 shadow-lg flex items-center justify-center">
                        <ArrowLeftRight size={14} />
                      </div>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={splitPercent}
                      aria-label={t('ui.bg_compare_slider')}
                      aria-valuetext={`${splitPercent}%`}
                      onChange={(e) => setSplitPercent(Number(e.target.value))}
                      className="absolute inset-0 z-30 w-full h-full opacity-0 cursor-ew-resize"
                    />
                  </>
                )}
              </div>
            )}

            {activeItem?.status === 'processing' && (
              <div
                role="status"
                aria-live="polite"
                className="absolute inset-0 bg-m3-surface-container/80 backdrop-blur-xs flex flex-col items-center justify-center gap-3 p-6 text-center z-30"
              >
                <Loader2 size={28} className="animate-spin text-m3-primary" />
                <p className="text-sm font-bold text-m3-on-surface">{t('ui.processing_ai')}</p>
              </div>
            )}
          </div>
        </div>

        {/* Right: Studio Controls & Export Sidebar */}
        <div className="lg:col-span-5 space-y-5 lg:sticky lg:top-6">
          <div className="bg-m3-surface-container rounded-[28px] p-5 sm:p-6 space-y-6">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-m3-primary-container text-m3-on-primary-container flex items-center justify-center shrink-0">
                <SlidersHorizontal size={17} />
              </span>
              <h3 className="text-base font-bold text-m3-on-surface">
                {t('ui.bg_settings_title')}
              </h3>
            </div>

            {/* Backdrop Customization Dock */}
            <div className="space-y-3">
              <span
                id="bg-backdrop-style-label"
                className="text-xs font-bold text-m3-on-surface-variant block uppercase tracking-wider"
              >
                {t('ui.bg_backdrop_label')}
              </span>
              <div
                className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-m3-surface-low p-1 rounded-2xl"
                role="group"
                aria-labelledby="bg-backdrop-style-label"
              >
                {(
                  [
                    { id: 'transparent', icon: Layers, key: 'ui.bg_backdrop_checker' },
                    { id: 'color', icon: Palette, key: 'ui.bg_backdrop_color' },
                    { id: 'blur', icon: Droplets, key: 'ui.bg_backdrop_blur' },
                    { id: 'image', icon: ImageIcon, key: 'ui.bg_backdrop_image' },
                  ] as const
                ).map(({ id: tabId, icon: Icon, key }) => {
                  const isActive = backdropMode === tabId;
                  return (
                    <button
                      key={tabId}
                      type="button"
                      onClick={() => setBackdropMode(tabId)}
                      aria-pressed={isActive}
                      className={`min-h-[44px] py-1.5 px-1 rounded-xl text-[11px] font-bold flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
                        isActive
                          ? 'bg-m3-secondary-container text-m3-on-secondary-container'
                          : 'text-m3-on-surface-variant hover:text-m3-on-surface'
                      }`}
                    >
                      <Icon size={15} />
                      <span className="leading-tight text-center">{t(key)}</span>
                    </button>
                  );
                })}
              </div>

              {/* Backdrop Mode Specific Controls */}
              {backdropMode === 'color' && (
                <div className="p-3.5 rounded-2xl bg-m3-surface-low flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {SOLID_COLOR_PRESETS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setSolidColor(hex)}
                        aria-label={hex}
                        aria-pressed={solidColor.toLowerCase() === hex}
                        style={{ backgroundColor: hex }}
                        className={`w-8 h-8 rounded-full border-2 cursor-pointer transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
                          solidColor.toLowerCase() === hex
                            ? 'border-m3-primary scale-110 ring-2 ring-m3-primary/40'
                            : 'border-m3-outline-variant/60'
                        }`}
                      />
                    ))}
                  </div>
                  <label className="min-h-[44px] sm:min-h-[36px] flex items-center gap-2 text-xs font-semibold text-m3-on-surface-variant cursor-pointer">
                    <span>{t('ui.bg_custom_color')}</span>
                    <input
                      type="color"
                      value={solidColor}
                      onChange={(e) => setSolidColor(e.target.value)}
                      className="w-8 h-8 rounded-lg cursor-pointer bg-transparent border-0"
                    />
                  </label>
                </div>
              )}

              {backdropMode === 'blur' && (
                <div className="p-3.5 rounded-2xl bg-m3-surface-low space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="bg-blur-range"
                      className="text-xs font-bold text-m3-on-surface-variant uppercase tracking-wider"
                    >
                      {t('ui.bg_blur_amount')}
                    </label>
                    <span className="text-xs font-mono tabular-nums font-bold px-2.5 py-0.5 rounded-full bg-m3-primary-container text-m3-on-primary-container">
                      {blurAmount}px
                    </span>
                  </div>
                  <input
                    id="bg-blur-range"
                    type="range"
                    min={2}
                    max={32}
                    step={2}
                    value={blurAmount}
                    aria-valuetext={`${blurAmount}px`}
                    onChange={(e) => setBlurAmount(Number(e.target.value))}
                    className="w-full h-8 accent-m3-primary cursor-pointer rounded-lg"
                  />
                </div>
              )}

              {backdropMode === 'image' && (
                <div className="p-3.5 rounded-2xl bg-m3-surface-low flex items-center justify-between gap-3">
                  {customBgUrl ? (
                    <img
                      src={customBgUrl}
                      alt={t('ui.bg_backdrop_image')}
                      className="w-12 h-12 rounded-xl object-cover shrink-0 border border-m3-outline-variant/40"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-m3-surface-high flex items-center justify-center shrink-0 text-m3-on-surface-variant">
                      <ImageIcon size={18} />
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => customBgInputRef.current?.click()}
                    className="tool-button-tonal flex-1 min-h-[40px] py-2 px-4 text-xs font-semibold flex items-center justify-center gap-2"
                  >
                    <ImageIcon size={15} />
                    <span>
                      {customBgUrl ? t('ui.bg_change_backdrop') : t('ui.bg_upload_backdrop')}
                    </span>
                  </button>
                </div>
              )}
            </div>

            {/* Instant Edge Refinement Sliders */}
            <div className="space-y-4 pt-4 border-t border-m3-outline-variant/40">
              <span className="text-xs font-bold text-m3-on-surface-variant block uppercase tracking-wider">
                {t('ui.bg_edge_refine_title')}
              </span>

              <div className="space-y-2">
                <div className="flex justify-between items-center gap-2">
                  <label
                    htmlFor="edge-smooth"
                    className="text-xs font-bold text-m3-on-surface-variant uppercase tracking-wider"
                  >
                    {t('ui.bg_edge_smooth')}
                  </label>
                  <span className="text-xs font-mono tabular-nums font-bold bg-m3-primary-container text-m3-on-primary-container px-2.5 py-0.5 rounded-full">
                    {smoothness}px
                  </span>
                </div>
                <input
                  id="edge-smooth"
                  type="range"
                  min={0}
                  max={3}
                  step={0.5}
                  value={smoothness}
                  disabled={!activeCompleted}
                  aria-valuetext={`${smoothness}px`}
                  onChange={(e) => setSmoothness(parseFloat(e.target.value))}
                  className="w-full h-8 accent-m3-primary cursor-pointer rounded-lg disabled:opacity-40"
                />
              </div>

              <div className="space-y-2">
                <div className="flex justify-between items-center gap-2">
                  <label
                    htmlFor="shrink-grow"
                    className="text-xs font-bold text-m3-on-surface-variant uppercase tracking-wider"
                  >
                    {t('ui.bg_shrink_grow')}
                  </label>
                  <span className="text-xs font-mono tabular-nums font-bold bg-m3-primary-container text-m3-on-primary-container px-2.5 py-0.5 rounded-full">
                    {expansion > 0 ? '+' : ''}
                    {Math.round(expansion * 100)}%
                  </span>
                </div>
                <input
                  id="shrink-grow"
                  type="range"
                  min={-0.4}
                  max={0.4}
                  step={0.05}
                  value={expansion}
                  disabled={!activeCompleted}
                  aria-valuetext={`${expansion > 0 ? '+' : ''}${Math.round(expansion * 100)}%`}
                  onChange={(e) => setExpansion(parseFloat(e.target.value))}
                  className="w-full h-8 accent-m3-primary cursor-pointer rounded-lg disabled:opacity-40"
                />
              </div>

              <div className="space-y-2">
                <div className="flex justify-between items-center gap-2">
                  <label
                    htmlFor="refinement"
                    className="text-xs font-bold text-m3-on-surface-variant uppercase tracking-wider"
                  >
                    {t('ui.bg_refinement')}
                  </label>
                  <span className="text-xs font-mono tabular-nums font-bold bg-m3-primary-container text-m3-on-primary-container px-2.5 py-0.5 rounded-full">
                    {refinement.toFixed(1)}x
                  </span>
                </div>
                <input
                  id="refinement"
                  type="range"
                  min={0.5}
                  max={2.0}
                  step={0.1}
                  value={refinement}
                  disabled={!activeCompleted}
                  aria-valuetext={`${refinement.toFixed(1)}x`}
                  onChange={(e) => setRefinement(parseFloat(e.target.value))}
                  className="w-full h-8 accent-m3-primary cursor-pointer rounded-lg disabled:opacity-40"
                />
              </div>
            </div>

            {activeItem?.errorMsg && (
              <div
                role="alert"
                className="p-3.5 rounded-2xl bg-m3-error-container text-m3-on-error-container text-xs font-semibold flex items-start gap-2"
              >
                <AlertCircle size={16} className="shrink-0 mt-0.5" />
                <span>{activeItem.errorMsg}</span>
              </div>
            )}

            {/* Primary & Secondary Actions */}
            <div className="pt-1 space-y-2.5">
              {activeItem?.status === 'completed' && (
                <button
                  type="button"
                  onClick={() => downloadSingle(activeItem)}
                  className="w-full min-h-[48px] py-3 px-6 bg-m3-tertiary-container text-m3-on-tertiary-container hover:brightness-95 rounded-full font-bold flex items-center justify-center gap-2 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-tertiary text-sm"
                >
                  <Download size={18} />
                  <span>{t('ui.download')} PNG</span>
                </button>
              )}

              {(hasPendingOrError || activeItem?.status === 'error') && (
                <button
                  type="button"
                  onClick={() => void runQueue(items)}
                  disabled={isProcessingBatch}
                  className="tool-button-primary w-full min-h-[48px] py-3 px-6 flex items-center justify-center gap-2 text-sm"
                >
                  {isProcessingBatch ? (
                    <Loader2 size={18} className="animate-spin" />
                  ) : (
                    <Eraser size={18} />
                  )}
                  <span>
                    {isProcessingBatch ? t('ui.processing_ai') : t('ui.bg_process_all')}
                  </span>
                </button>
              )}
            </div>
          </div>

          <PrivacyShieldCard t={t} descKey="ui.bg_remover_desc" decorIcon={Eraser} />
        </div>
      </div>
    </div>
  );
}

export default withErrorBoundary(BackgroundRemover);
