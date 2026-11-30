import { withErrorBoundary } from '../ui/withErrorBoundary';
import { PrivacyShieldCard } from '../ui/PrivacyShieldCard';
import toast from 'react-hot-toast';
import { useState, useRef, useEffect, useCallback } from 'react';
import { Dropzone } from '../ui/Dropzone';
import {
  RefreshCw,
  Layers,
  Download,
  Archive,
  Plus,
  RotateCcw,
  X,
  Loader2,
  AlertCircle,
  ImageIcon,
} from 'lucide-react';
import { zipSync } from 'fflate';
import { useTranslations } from '../../lib/i18n';
import { useDownload } from '../../lib/hooks/useDownload';
import { formatResizeBytes } from '../../lib/imageResizerUtils';
import {
  TARGET_IMAGE_FORMATS,
  buildConvertedFilename,
  computeContainPlacement,
  computeSizeDeltaPercent,
  deduplicateZipFilename,
  encodePngEntriesToIco,
  getIcoSizesForOption,
  getTargetMimeType,
  isLossyTargetFormat,
  type IcoSizeOption,
  type JpgBackgroundColor,
  type TargetImageFormat,
} from '../../lib/imageConverterUtils';

interface Props {
  lang?: string;
}

interface ConvertQueueItem {
  id: string;
  file: File;
  previewUrl: string;
  width: number;
  height: number;
  status: 'pending' | 'processing' | 'done' | 'error';
  convertedBlob: Blob | null;
  convertedFormat: TargetImageFormat | null;
  convertedBytes: number | null;
}

const FALLBACKS: Record<'en' | 'id' | 'es', Record<string, string>> = {
  en: {
    'ui.output_format': 'Output Format',
    'ui.output_quality': 'Quality',
    'ui.convert_to_action': 'Convert to',
    'ui.converting_images': 'Converting...',
    'ui.jpg_background': 'Transparent Area Fill (JPG)',
    'ui.bg_white': 'White',
    'ui.bg_black': 'Black',
    'ui.download_zip': 'Download All (ZIP)',
    'ui.add_more_images': 'Add Images',
    'ui.clear': 'Clear',
    'ui.download': 'Download',
    'ui.preview': 'Image preview',
    'ui.original': 'Original',
    'ui.ico_size_label': 'Icon Resolution (ICO)',
    'ui.ico_multi_size': 'Multi (16–256)',
    'ui.remove_image': 'Remove image',
    'ui.error_conversion_failed': 'Conversion failed. Please try a different image file.',
    'ui.convert_privacy_desc':
      'Your images stay on your device. Batch format conversion runs 100% locally in your browser without uploads.',
  },
  id: {
    'ui.output_format': 'Format Keluaran',
    'ui.output_quality': 'Kualitas',
    'ui.convert_to_action': 'Konversi ke',
    'ui.converting_images': 'Mengonversi...',
    'ui.jpg_background': 'Latar Area Transparan (JPG)',
    'ui.bg_white': 'Putih',
    'ui.bg_black': 'Hitam',
    'ui.download_zip': 'Unduh Semua (ZIP)',
    'ui.add_more_images': 'Tambah Gambar',
    'ui.clear': 'Bersihkan',
    'ui.download': 'Unduh',
    'ui.preview': 'Pratinjau gambar',
    'ui.original': 'Asli',
    'ui.ico_size_label': 'Resolusi Ikon (ICO)',
    'ui.ico_multi_size': 'Multi (16–256)',
    'ui.remove_image': 'Hapus gambar',
    'ui.error_conversion_failed': 'Konversi gagal. Silakan coba dengan file gambar lain.',
    'ui.convert_privacy_desc':
      'Gambar Anda tetap di perangkat. Konversi format massal berjalan 100% lokal di browser tanpa unggahan server.',
  },
  es: {
    'ui.output_format': 'Formato de Salida',
    'ui.output_quality': 'Calidad',
    'ui.convert_to_action': 'Convertir a',
    'ui.converting_images': 'Convirtiendo...',
    'ui.jpg_background': 'Relleno de Transparencia (JPG)',
    'ui.bg_white': 'Blanco',
    'ui.bg_black': 'Negro',
    'ui.download_zip': 'Descargar Todo (ZIP)',
    'ui.add_more_images': 'Añadir Imágenes',
    'ui.clear': 'Limpiar',
    'ui.download': 'Descargar',
    'ui.preview': 'Vista previa de imagen',
    'ui.original': 'Original',
    'ui.ico_size_label': 'Resolución de Icono (ICO)',
    'ui.ico_multi_size': 'Multi (16–256)',
    'ui.remove_image': 'Eliminar imagen',
    'ui.error_conversion_failed': 'Error en la conversión. Pruebe con otra imagen.',
    'ui.convert_privacy_desc':
      'Sus imágenes permanecen en su dispositivo. La conversión por lotes se ejecuta 100% localmente sin subidas.',
  },
};

function createItemId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

async function decodeImageDimensions(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () =>
      resolve({
        width: Math.max(1, img.naturalWidth || img.width),
        height: Math.max(1, img.naturalHeight || img.height),
      });
    img.onerror = () => reject(new Error('Failed to decode image'));
    img.src = url;
  });
}

async function renderImageToFormatBlob(
  url: string,
  format: TargetImageFormat,
  quality: number,
  jpgBackground: JpgBackgroundColor,
  icoSizeOption: IcoSizeOption
): Promise<Blob> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to decode raster image'));
    el.src = url;
  });

  const width = Math.max(1, img.naturalWidth || img.width);
  const height = Math.max(1, img.naturalHeight || img.height);

  if (format === 'ico') {
    const targetSizes = getIcoSizesForOption(icoSizeOption);
    const pngEntries: { size: number; pngData: Uint8Array }[] = [];

    for (const boxSize of targetSizes) {
      const squareCanvas = document.createElement('canvas');
      squareCanvas.width = boxSize;
      squareCanvas.height = boxSize;
      const sCtx = squareCanvas.getContext('2d');
      if (!sCtx) throw new Error('Canvas 2D context unavailable');

      sCtx.imageSmoothingEnabled = true;
      sCtx.imageSmoothingQuality = 'high';
      const { dx, dy, dw, dh } = computeContainPlacement(width, height, boxSize);
      sCtx.drawImage(img, dx, dy, dw, dh);

      const pngBlob = await new Promise<Blob>((resolve, reject) => {
        squareCanvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error(`Failed to encode ${boxSize}px PNG for ICO`))),
          'image/png'
        );
      });
      pngEntries.push({
        size: boxSize,
        pngData: new Uint8Array(await pngBlob.arrayBuffer()),
      });
    }

    const icoBytes = encodePngEntriesToIco(pngEntries);
    const safeBuffer = new ArrayBuffer(icoBytes.byteLength);
    new Uint8Array(safeBuffer).set(icoBytes);
    return new Blob([safeBuffer], { type: 'image/x-icon' });
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  // Fill transparency when exporting to JPG to avoid opaque black artifacts
  if (format === 'jpg') {
    ctx.fillStyle = jpgBackground;
    ctx.fillRect(0, 0, width, height);
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);

  const mime = getTargetMimeType(format);
  const exportQuality = isLossyTargetFormat(format) ? quality / 100 : undefined;

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error(`Failed to encode image as ${format.toUpperCase()}`));
      },
      mime,
      exportQuality
    );
  });
}

function FormatConverter({ lang = 'en' }: Props) {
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
  const [items, setItems] = useState<ConvertQueueItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [format, setFormat] = useState<TargetImageFormat>('png');
  const [quality, setQuality] = useState(90);
  const [jpgBackground, setJpgBackground] = useState<JpgBackgroundColor>('#ffffff');
  const [icoSizeOption, setIcoSizeOption] = useState<IcoSizeOption>('multi');
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const urlsRef = useRef<Set<string>>(new Set());
  const addInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const trackedUrls = urlsRef.current;
    return () => {
      for (const url of trackedUrls) {
        URL.revokeObjectURL(url);
      }
      trackedUrls.clear();
    };
  }, []);

  const addFiles = async (incoming: File[]) => {
    if (incoming.length === 0) return;
    setErrorMsg(null);

    const created: ConvertQueueItem[] = [];
    for (const f of incoming) {
      const url = URL.createObjectURL(f);
      urlsRef.current.add(url);
      let dims = { width: 0, height: 0 };
      try {
        dims = await decodeImageDimensions(url);
      } catch {
        // Defer decode failure to conversion error state cleanly
      }
      created.push({
        id: createItemId(),
        file: f,
        previewUrl: url,
        width: dims.width,
        height: dims.height,
        status: 'pending',
        convertedBlob: null,
        convertedFormat: null,
        convertedBytes: null,
      });
    }

    setItems((prev) => [...prev, ...created]);
    setSelectedId((prev) => prev || created[0]?.id || null);
  };

  const removeItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
        urlsRef.current.delete(target.previewUrl);
      }
      const next = prev.filter((item) => item.id !== id);
      if (selectedId === id) {
        setSelectedId(next[0]?.id || null);
      }
      return next;
    });
  };

  const clearAll = () => {
    for (const item of items) {
      URL.revokeObjectURL(item.previewUrl);
      urlsRef.current.delete(item.previewUrl);
    }
    setItems([]);
    setSelectedId(null);
    setErrorMsg(null);
    setIsProcessing(false);
  };

  const invalidateConverted = () => {
    setItems((prev) =>
      prev.map((item) =>
        item.status === 'done' || item.status === 'error'
          ? {
            ...item,
            status: 'pending',
            convertedBlob: null,
            convertedFormat: null,
            convertedBytes: null,
          }
          : item
      )
    );
  };

  const handleFormatChange = (nextFmt: TargetImageFormat) => {
    setFormat(nextFmt);
    invalidateConverted();
  };

  const handleQualityChange = (nextQuality: number) => {
    setQuality(nextQuality);
    invalidateConverted();
  };

  const handleBgChange = (nextBg: JpgBackgroundColor) => {
    setJpgBackground(nextBg);
    invalidateConverted();
  };

  const handleIcoSizeChange = (nextSize: IcoSizeOption) => {
    setIcoSizeOption(nextSize);
    invalidateConverted();
  };

  const convertAll = async () => {
    if (items.length === 0 || isProcessing) return;
    setIsProcessing(true);
    setErrorMsg(null);

    let failedCount = 0;
    let firstConverted: { blob: Blob; filename: string } | null = null;

    for (const item of items) {
      setItems((prev) =>
        prev.map((entry) => (entry.id === item.id ? { ...entry, status: 'processing' } : entry))
      );

      await new Promise((resolve) => requestAnimationFrame(resolve));

      try {
        const blob = await renderImageToFormatBlob(
          item.previewUrl,
          format,
          quality,
          jpgBackground,
          icoSizeOption
        );
        const filename = buildConvertedFilename(item.file.name, format);
        if (!firstConverted && items.length === 1) {
          firstConverted = { blob, filename };
        }
        setItems((prev) =>
          prev.map((entry) =>
            entry.id === item.id
              ? {
                ...entry,
                status: 'done',
                convertedBlob: blob,
                convertedFormat: format,
                convertedBytes: blob.size,
              }
              : entry
          )
        );
      } catch (err) {
        console.error('Image conversion error:', err);
        failedCount += 1;
        setItems((prev) =>
          prev.map((entry) =>
            entry.id === item.id
              ? {
                ...entry,
                status: 'error',
                convertedBlob: null,
                convertedFormat: null,
                convertedBytes: null,
              }
              : entry
          )
        );
      }
    }

    if (failedCount > 0) {
      const msg = t('ui.error_conversion_failed');
      setErrorMsg(msg);
      toast.error(msg);
    } else if (firstConverted) {
      download(firstConverted.blob, firstConverted.filename);
    }

    setIsProcessing(false);
  };

  const downloadSingle = (item: ConvertQueueItem) => {
    if (!item.convertedBlob || !item.convertedFormat) return;
    download(item.convertedBlob, buildConvertedFilename(item.file.name, item.convertedFormat));
  };

  const downloadAllZip = async () => {
    const doneItems = items.filter(
      (item): item is ConvertQueueItem & { convertedBlob: Blob; convertedFormat: TargetImageFormat } =>
        item.status === 'done' && item.convertedBlob !== null && item.convertedFormat !== null
    );
    if (doneItems.length === 0) return;

    const usedNames = new Set<string>();
    const zipEntries: Record<string, Uint8Array> = {};

    for (const item of doneItems) {
      const filename = deduplicateZipFilename(
        buildConvertedFilename(item.file.name, item.convertedFormat),
        usedNames
      );
      zipEntries[filename] = new Uint8Array(await item.convertedBlob.arrayBuffer());
    }

    const zipped = zipSync(zipEntries, { level: 0 });
    const zipBuffer = new ArrayBuffer(zipped.byteLength);
    new Uint8Array(zipBuffer).set(zipped);
    download(new Blob([zipBuffer], { type: 'application/zip' }), `converted-images-${format}.zip`);
  };

  if (items.length === 0) {
    return (
      <div className="space-y-6">
        <Dropzone
          onFilesSelected={addFiles}
          accept="image/*,.ico"
          badges={['JPG', 'PNG', 'WebP', 'ICO']}
          multiple
          lang={lang}
        />
        <PrivacyShieldCard t={t} descKey="ui.convert_privacy_desc" decorIcon={Layers} />
      </div>
    );
  }

  const activeItem = items.find((item) => item.id === selectedId) || items[0];
  const doneCount = items.filter((item) => item.status === 'done').length;
  const totalOriginalBytes = items.reduce((acc, item) => acc + item.file.size, 0);
  const totalConvertedBytes = items.reduce((acc, item) => acc + (item.convertedBytes || 0), 0);

  const stageBackdropClass =
    format === 'jpg'
      ? jpgBackground === '#ffffff'
        ? 'bg-white'
        : 'bg-black'
      : 'bg-[repeating-conic-gradient(#d4d4d8_0%_25%,#f4f4f5_0%_50%)] dark:bg-[repeating-conic-gradient(#27272a_0%_25%,#18181b_0%_50%)] [background-size:20px_20px]';

  const targetSummaryBadge =
    format === 'ico'
      ? icoSizeOption === 'multi'
        ? 'ICO · Multi'
        : `ICO · ${icoSizeOption}×${icoSizeOption}`
      : isLossyTargetFormat(format)
        ? `${format.toUpperCase()} · ${quality}%`
        : format.toUpperCase();

  const targetDimensionLabel =
    format === 'ico'
      ? icoSizeOption === 'multi'
        ? '16 / 32 / 48 / 256 px'
        : `${icoSizeOption} × ${icoSizeOption} px`
      : activeItem.width > 0
        ? `${activeItem.width} × ${activeItem.height} px`
        : '—';

  const formatHeadingLabel = t('ui.output_format').replace(/:$/, '');

  return (
    <div className="space-y-6">
      <input
        ref={addInputRef}
        type="file"
        accept="image/*,.ico"
        multiple
        className="hidden"
        aria-label={t('ui.add_more_images')}
        onChange={(e) => {
          const picked = e.target.files ? Array.from(e.target.files) : [];
          if (picked.length > 0) void addFiles(picked);
          e.target.value = '';
        }}
      />

      {/* Top Workbench Bar */}
      <div className="bg-m3-surface-container rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-m3-primary-container flex items-center justify-center shrink-0 text-m3-on-primary-container">
            <ImageIcon size={20} />
          </div>
          <div className="min-w-0">
            <h3 className="font-bold text-m3-on-surface text-sm sm:text-base truncate">
              {items.length === 1 ? activeItem.file.name : `${items.length} ${t('ui.images') || 'Images'}`}
            </h3>
            <p className="text-xs text-m3-on-surface-variant tabular-nums">
              {formatResizeBytes(totalOriginalBytes)}
              {items.length === 1 && activeItem.width > 0
                ? ` · ${activeItem.width} × ${activeItem.height} px`
                : ''}
              {doneCount === items.length && totalConvertedBytes > 0
                ? ` → ${format.toUpperCase()} ${formatResizeBytes(totalConvertedBytes)}`
                : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => addInputRef.current?.click()}
            disabled={isProcessing}
            className="tool-button-tonal min-h-[44px] flex-1 sm:flex-initial px-4 py-2 text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <Plus size={15} />
            <span>{t('ui.add_more_images')}</span>
          </button>

          <button
            type="button"
            onClick={clearAll}
            disabled={isProcessing}
            className="tool-button-secondary min-h-[44px] flex-1 sm:flex-initial px-4 py-2 text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <RotateCcw size={14} />
            <span>{t('ui.clear')}</span>
          </button>
        </div>
      </div>

      {/* Main Workbench Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 lg:items-start">
        {/* Left Preview & Batch Queue */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-m3-surface-container rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <h3 className="text-sm font-bold text-m3-on-surface truncate">
                {items.length > 1 ? activeItem.file.name : t('ui.preview')}
              </h3>
              <span className="text-xs font-mono tabular-nums font-semibold px-2.5 py-1 rounded-full bg-m3-surface-low text-m3-on-surface-variant shrink-0">
                {activeItem.file.type.split('/')[1]?.toUpperCase() || 'IMG'} → {targetSummaryBadge}
              </span>
            </div>

            <div
              className={`rounded-xl p-4 flex items-center justify-center min-h-[240px] sm:min-h-[300px] overflow-hidden transition-colors ${stageBackdropClass}`}
            >
              <img
                src={activeItem.previewUrl}
                decoding="async"
                className={`max-h-[340px] max-w-full w-auto h-auto rounded-lg block ${format === 'ico'
                  ? 'aspect-square object-contain border border-dashed border-m3-outline-variant/60 p-1'
                  : 'object-contain'
                  }`}
                alt={t('ui.preview')}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-m3-on-surface-variant tabular-nums pt-1 border-t border-m3-outline-variant/40">
              <span>
                {t('ui.original')}: {formatResizeBytes(activeItem.file.size)}
                {activeItem.width > 0 ? ` (${activeItem.width} × ${activeItem.height} px)` : ''}
              </span>
              {activeItem.status === 'done' && activeItem.convertedBytes !== null ? (
                <span className="font-semibold text-m3-on-surface">
                  {activeItem.convertedFormat?.toUpperCase()}: {formatResizeBytes(activeItem.convertedBytes)}{' '}
                  ({computeSizeDeltaPercent(activeItem.file.size, activeItem.convertedBytes) > 0 ? '+' : ''}
                  {computeSizeDeltaPercent(activeItem.file.size, activeItem.convertedBytes)}%)
                </span>
              ) : (
                <span className="font-semibold text-m3-on-surface">{targetDimensionLabel}</span>
              )}
            </div>
          </div>

          {items.length > 1 && (
            <ul className="bg-m3-surface-container rounded-2xl divide-y divide-m3-outline-variant/40 overflow-hidden">
              {items.map((item) => {
                const isSelected = item.id === activeItem.id;
                return (
                  <li
                    key={item.id}
                    className={`flex items-center justify-between gap-3 p-3 transition-colors ${isSelected ? 'bg-m3-secondary-container/25' : ''
                      }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary rounded-lg px-1"
                    >
                      <img
                        src={item.previewUrl}
                        alt=""
                        className="w-10 h-10 rounded-lg object-cover shrink-0 bg-m3-surface-low"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-m3-on-surface truncate">
                          {item.file.name}
                        </div>
                        <div className="text-xs text-m3-on-surface-variant tabular-nums">
                          {formatResizeBytes(item.file.size)}
                          {item.status === 'done' && item.convertedBytes !== null
                            ? ` → ${formatResizeBytes(item.convertedBytes)}`
                            : item.status === 'error'
                              ? ` · Error`
                              : ''}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {item.status === 'done' && (
                        <button
                          type="button"
                          onClick={() => downloadSingle(item)}
                          aria-label={`${t('ui.download')} ${item.file.name}`}
                          className="min-w-[44px] min-h-[44px] rounded-xl bg-m3-tertiary-container text-m3-on-tertiary-container flex items-center justify-center hover:brightness-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-tertiary"
                        >
                          <Download size={16} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        disabled={isProcessing}
                        aria-label={`${t('ui.remove_image')} ${item.file.name}`}
                        className="min-w-[44px] min-h-[44px] rounded-xl bg-m3-surface-high text-m3-on-surface-variant hover:text-m3-error flex items-center justify-center cursor-pointer disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                      >
                        <X size={16} />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Right Controls Sidebar */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-m3-surface-container rounded-2xl p-5 sm:p-6 space-y-5">
            <h3
              id="converter-format-heading"
              className="font-bold text-m3-on-surface flex items-center gap-2 text-sm"
            >
              <Layers size={17} className="text-m3-primary" />
              <span>{formatHeadingLabel}</span>
            </h3>

            {/* Target Formats (>= 44px touch targets) */}
            <div
              className="grid grid-cols-2 sm:grid-cols-4 gap-2.5"
              role="group"
              aria-labelledby="converter-format-heading"
            >
              {TARGET_IMAGE_FORMATS.map((f) => (
                <button
                  type="button"
                  key={f}
                  aria-pressed={format === f}
                  disabled={isProcessing}
                  onClick={() => handleFormatChange(f)}
                  className={`min-h-[44px] px-3 py-2 rounded-xl font-bold text-xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${format === f
                    ? 'bg-m3-secondary-container text-m3-on-secondary-container'
                    : 'bg-m3-surface-high text-m3-on-surface-variant hover:text-m3-on-surface'
                    }`}
                >
                  {f.toUpperCase()}
                </button>
              ))}
            </div>

            {/* ICO Icon Size Options (Symmetric 2x2 grid under Multi) */}
            {format === 'ico' && (
              <div className="space-y-2 pt-3 border-t border-m3-outline-variant/40">
                <span className="block text-xs font-semibold text-m3-on-surface-variant">
                  {t('ui.ico_size_label')}
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isProcessing}
                    aria-pressed={icoSizeOption === 'multi'}
                    onClick={() => handleIcoSizeChange('multi')}
                    className={`col-span-2 min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold tabular-nums transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${icoSizeOption === 'multi'
                      ? 'bg-m3-secondary-container text-m3-on-secondary-container'
                      : 'bg-m3-surface-high text-m3-on-surface-variant hover:text-m3-on-surface'
                      }`}
                  >
                    {t('ui.ico_multi_size')}
                  </button>
                  {([32, 64, 128, 256] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      disabled={isProcessing}
                      aria-pressed={icoSizeOption === sz}
                      onClick={() => handleIcoSizeChange(sz)}
                      className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold tabular-nums transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${icoSizeOption === sz
                        ? 'bg-m3-secondary-container text-m3-on-secondary-container'
                        : 'bg-m3-surface-high text-m3-on-surface-variant hover:text-m3-on-surface'
                        }`}
                    >
                      {sz} × {sz} px
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Quality Control for JPG / WebP */}
            {isLossyTargetFormat(format) && (
              <div className="space-y-2 pt-3 border-t border-m3-outline-variant/40">
                <div className="flex justify-between items-center gap-2">
                  <label
                    htmlFor="convert-quality"
                    className="text-xs font-semibold text-m3-on-surface-variant"
                  >
                    {t('ui.output_quality')}
                  </label>
                  <span className="text-xs font-mono tabular-nums font-bold px-2.5 py-0.5 rounded-full bg-m3-primary-container text-m3-on-primary-container">
                    {quality}%
                  </span>
                </div>
                <input
                  id="convert-quality"
                  type="range"
                  min={10}
                  max={100}
                  step={2}
                  value={quality}
                  disabled={isProcessing}
                  aria-valuetext={`${quality}%`}
                  onChange={(e) => handleQualityChange(Number(e.target.value))}
                  className="w-full h-8 accent-m3-primary cursor-pointer rounded-lg"
                />
              </div>
            )}

            {/* Background Fill Option for JPG */}
            {format === 'jpg' && (
              <div className="space-y-2 pt-3 border-t border-m3-outline-variant/40">
                <span className="block text-xs font-semibold text-m3-on-surface-variant">
                  {t('ui.jpg_background')}
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  {(
                    [
                      { value: '#ffffff', label: t('ui.bg_white'), swatch: 'bg-white border-m3-outline-variant' },
                      { value: '#000000', label: t('ui.bg_black'), swatch: 'bg-black border-m3-outline-variant' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={isProcessing}
                      aria-pressed={jpgBackground === opt.value}
                      onClick={() => handleBgChange(opt.value)}
                      className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${jpgBackground === opt.value
                        ? 'bg-m3-secondary-container text-m3-on-secondary-container'
                        : 'bg-m3-surface-high text-m3-on-surface-variant hover:text-m3-on-surface'
                        }`}
                    >
                      <span className={`w-3.5 h-3.5 rounded-full border ${opt.swatch}`} />
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-m3-error-container text-m3-on-error-container text-xs font-semibold flex items-start gap-2"
              >
                <AlertCircle size={16} className="shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Action Buttons (properly aligned icons + labels) */}
            <div className="pt-2 space-y-2.5">
              <button
                type="button"
                onClick={convertAll}
                disabled={isProcessing}
                className="tool-button-primary w-full min-h-[48px] py-3 px-6 flex items-center justify-center gap-2 text-sm"
              >
                {isProcessing ? (
                  <Loader2 size={18} className="animate-spin shrink-0" />
                ) : (
                  <RefreshCw size={18} className="shrink-0" />
                )}
                <span>
                  {isProcessing
                    ? t('ui.converting_images')
                    : `${t('ui.convert_to_action')} ${format.toUpperCase()}`}
                </span>
              </button>

              {items.length === 1 && activeItem.status === 'done' && (
                <button
                  type="button"
                  onClick={() => downloadSingle(activeItem)}
                  className="w-full min-h-[48px] py-3 px-6 bg-m3-tertiary-container hover:brightness-95 text-m3-on-tertiary-container rounded-full font-bold flex items-center justify-center gap-2 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-tertiary text-sm"
                >
                  <Download size={18} className="shrink-0" />
                  <span>
                    {t('ui.download')} {activeItem.convertedFormat?.toUpperCase()}
                  </span>
                </button>
              )}

              {items.length > 1 && doneCount > 0 && (
                <button
                  type="button"
                  onClick={downloadAllZip}
                  className="w-full min-h-[48px] py-3 px-6 bg-m3-tertiary-container hover:brightness-95 text-m3-on-tertiary-container rounded-full font-bold flex items-center justify-center gap-2 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-tertiary text-sm"
                >
                  <Archive size={18} className="shrink-0" />
                  <span>
                    {t('ui.download_zip')} ({doneCount})
                  </span>
                </button>
              )}
            </div>
          </div>

          <PrivacyShieldCard t={t} descKey="ui.convert_privacy_desc" decorIcon={Layers} />
        </div>
      </div>
    </div>
  );
}

export default withErrorBoundary(FormatConverter);
