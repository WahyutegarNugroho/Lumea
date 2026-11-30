import { withErrorBoundary } from '../ui/withErrorBoundary';
import { PrivacyShieldCard } from '../ui/PrivacyShieldCard';
import { useDownload } from '../../lib/hooks/useDownload';
import { useState, useRef, useEffect, useCallback } from 'react';
import { Dropzone } from '../ui/Dropzone';
import toast from 'react-hot-toast';
import {
  Maximize,
  Loader2,
  Lock,
  Unlock,
  ArrowLeftRight,
  RotateCcw,
  AlertCircle,
  ImageIcon,
} from 'lucide-react';
import { useTranslations } from '../../lib/i18n';
import {
  MAX_RESIZE_DIMENSION,
  SCALE_PRESETS,
  computeProportionalHeight,
  computeProportionalWidth,
  computeScaledDimensions,
  formatResizeBytes,
  parseDimensionValue,
  resolveOutputFormat,
  type ResizeOutputFormat,
} from '../../lib/imageResizerUtils';

interface Props {
  lang?: string;
}

const FALLBACKS: Record<'en' | 'id' | 'es', Record<string, string>> = {
  en: {
    'ui.image_preview': 'Image Preview',
    'ui.resize_dimensions': 'Resize Settings',
    'ui.width_px': 'Width (px)',
    'ui.height_px': 'Height (px)',
    'ui.aspect_ratio_locked': 'Ratio Locked',
    'ui.aspect_ratio_unlocked': 'Ratio Free',
    'ui.swap_dimensions': 'Swap Width & Height',
    'ui.scale_presets': 'Scale Presets',
    'ui.output_format': 'Output Format',
    'ui.output_quality': 'Quality',
    'ui.keep_original': 'Original',
    'ui.resize_download': 'Resize & Download',
    'ui.resizing_image': 'Resizing...',
    'ui.choose_different': 'Choose Another',
    'ui.original': 'Original',
    'ui.new_dimensions': 'Output Size',
    'ui.preview': 'Preview',
    'ui.resize_privacy_desc':
      'Your images never leave your device. Resizing and format export run 100% locally in your browser.',
    'ui.error_invalid_dimensions': 'Width and height must be between 1 and 12,000 px.',
    'ui.error_resize_failed': 'Failed to resize and export image.',
  },
  id: {
    'ui.image_preview': 'Pratinjau Gambar',
    'ui.resize_dimensions': 'Pengaturan Ukuran',
    'ui.width_px': 'Lebar (px)',
    'ui.height_px': 'Tinggi (px)',
    'ui.aspect_ratio_locked': 'Rasio Terkunci',
    'ui.aspect_ratio_unlocked': 'Rasio Bebas',
    'ui.swap_dimensions': 'Tukar Lebar & Tinggi',
    'ui.scale_presets': 'Skala Cepat',
    'ui.output_format': 'Format Keluaran',
    'ui.output_quality': 'Kualitas',
    'ui.keep_original': 'Asli',
    'ui.resize_download': 'Ubah Ukuran & Unduh',
    'ui.resizing_image': 'Memproses...',
    'ui.choose_different': 'Pilih Gambar Lain',
    'ui.original': 'Asli',
    'ui.new_dimensions': 'Ukuran Hasil',
    'ui.preview': 'Pratinjau',
    'ui.resize_privacy_desc':
      'Gambar Anda tetap di perangkat. Pengubahan ukuran dan ekspor berjalan 100% lokal di browser tanpa unggahan server.',
    'ui.error_invalid_dimensions': 'Lebar dan tinggi harus antara 1 hingga 12.000 px.',
    'ui.error_resize_failed': 'Gagal mengubah ukuran dan mengekspor gambar.',
  },
  es: {
    'ui.image_preview': 'Vista Previa',
    'ui.resize_dimensions': 'Ajustes de Tamaño',
    'ui.width_px': 'Ancho (px)',
    'ui.height_px': 'Alto (px)',
    'ui.aspect_ratio_locked': 'Proporción Bloqueada',
    'ui.aspect_ratio_unlocked': 'Proporción Libre',
    'ui.swap_dimensions': 'Intercambiar Ancho y Alto',
    'ui.scale_presets': 'Escala Rápida',
    'ui.output_format': 'Formato de Salida',
    'ui.output_quality': 'Calidad',
    'ui.keep_original': 'Original',
    'ui.resize_download': 'Redimensionar y Descargar',
    'ui.resizing_image': 'Redimensionando...',
    'ui.choose_different': 'Elegir Otra',
    'ui.original': 'Original',
    'ui.new_dimensions': 'Tamaño Final',
    'ui.preview': 'Vista Previa',
    'ui.resize_privacy_desc':
      'Sus imágenes nunca salen de su dispositivo. El redimensionado y exportación funcionan 100% localmente en su navegador.',
    'ui.error_invalid_dimensions': 'El ancho y el alto deben estar entre 1 y 12 000 px.',
    'ui.error_resize_failed': 'Error al redimensionar y exportar la imagen.',
  },
};

function ImageResizer({ lang = 'en' }: Props) {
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
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [originalSize, setOriginalSize] = useState({ width: 0, height: 0 });
  const [widthInput, setWidthInput] = useState('');
  const [heightInput, setHeightInput] = useState('');
  const [aspectRatio, setAspectRatio] = useState(1);
  const [isLocked, setIsLocked] = useState(true);
  const [outputFormat, setOutputFormat] = useState<ResizeOutputFormat>('original');
  const [quality, setQuality] = useState(92);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeUrlRef = useRef<string | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const setManagedPreviewUrl = useCallback((nextUrl: string | null) => {
    if (activeUrlRef.current) {
      URL.revokeObjectURL(activeUrlRef.current);
    }
    activeUrlRef.current = nextUrl;
    setPreviewUrl(nextUrl);
  }, []);

  useEffect(() => {
    return () => {
      if (activeUrlRef.current) {
        URL.revokeObjectURL(activeUrlRef.current);
        activeUrlRef.current = null;
      }
      imgRef.current = null;
    };
  }, []);

  const handleFiles = (files: File[]) => {
    const selectedFile = files[0];
    if (!selectedFile) return;

    const nextUrl = URL.createObjectURL(selectedFile);
    const img = new Image();

    img.onload = () => {
      const w = Math.max(1, img.naturalWidth || img.width);
      const h = Math.max(1, img.naturalHeight || img.height);
      imgRef.current = img;
      setManagedPreviewUrl(nextUrl);
      setFile(selectedFile);
      setOriginalSize({ width: w, height: h });
      setWidthInput(String(w));
      setHeightInput(String(h));
      setAspectRatio(w / h);
      setOutputFormat('original');
      setErrorMsg(null);
    };

    img.onerror = () => {
      URL.revokeObjectURL(nextUrl);
      const msg = t('ui.error_resize_failed');
      setErrorMsg(msg);
      toast.error(msg);
    };

    img.src = nextUrl;
  };

  const clearState = () => {
    imgRef.current = null;
    setManagedPreviewUrl(null);
    setFile(null);
    setOriginalSize({ width: 0, height: 0 });
    setWidthInput('');
    setHeightInput('');
    setErrorMsg(null);
    setIsProcessing(false);
  };

  const handleWidthChange = (raw: string) => {
    setWidthInput(raw);
    setErrorMsg(null);
    const parsed = parseDimensionValue(raw);
    if (parsed !== null && isLocked) {
      setHeightInput(String(computeProportionalHeight(parsed, aspectRatio)));
    }
  };

  const handleHeightChange = (raw: string) => {
    setHeightInput(raw);
    setErrorMsg(null);
    const parsed = parseDimensionValue(raw);
    if (parsed !== null && isLocked) {
      setWidthInput(String(computeProportionalWidth(parsed, aspectRatio)));
    }
  };

  const applyScalePreset = (percent: number) => {
    if (!originalSize.width || !originalSize.height) return;
    const scaled = computeScaledDimensions(originalSize.width, originalSize.height, percent);
    setWidthInput(String(scaled.width));
    setHeightInput(String(scaled.height));
    setErrorMsg(null);
  };

  const swapDimensions = () => {
    const nextW = heightInput;
    const nextH = widthInput;
    setWidthInput(nextW);
    setHeightInput(nextH);
    const w = parseDimensionValue(nextW);
    const h = parseDimensionValue(nextH);
    if (w && h) {
      setAspectRatio(w / h);
    }
    setErrorMsg(null);
  };

  const parsedWidth = parseDimensionValue(widthInput);
  const parsedHeight = parseDimensionValue(heightInput);
  const dimensionsValid = parsedWidth !== null && parsedHeight !== null;

  const resolvedFormat = resolveOutputFormat(file?.type || 'image/png', outputFormat);

  const resizeAndDownload = async () => {
    if (!file || !imgRef.current || isProcessing) return;

    if (parsedWidth === null || parsedHeight === null) {
      const msg = t('ui.error_invalid_dimensions');
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    setIsProcessing(true);
    setErrorMsg(null);

    try {
      await new Promise((resolve) => requestAnimationFrame(resolve));

      const canvas = document.createElement('canvas');
      canvas.width = parsedWidth;
      canvas.height = parsedHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable');

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(imgRef.current, 0, 0, parsedWidth, parsedHeight);

      const exportQuality = resolvedFormat.supportsQuality ? quality / 100 : undefined;
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (result) => {
            if (result) resolve(result);
            else reject(new Error('Failed to encode resized image'));
          },
          resolvedFormat.mime,
          exportQuality
        );
      });

      const baseName = file.name.replace(/\.[^/.]+$/, '') || 'image';
      download(blob, `resized-${baseName}.${resolvedFormat.ext}`);
    } catch (error) {
      console.error('Resize failed:', error);
      const msg = t('ui.error_resize_failed');
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsProcessing(false);
    }
  };

  if (!file || !previewUrl) {
    return (
      <div className="space-y-6">
        <Dropzone
          onFilesSelected={handleFiles}
          accept="image/jpeg,image/png,image/webp"
          lang={lang}
        />
        <PrivacyShieldCard t={t} descKey="ui.resize_privacy_desc" decorIcon={Maximize} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Workbench Bar */}
      <div className="bg-m3-surface-container rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-m3-primary-container flex items-center justify-center shrink-0 text-m3-on-primary-container">
            <ImageIcon size={20} />
          </div>
          <div className="min-w-0">
            <h3 className="font-bold text-m3-on-surface text-sm sm:text-base truncate">
              {file.name}
            </h3>
            <p className="text-xs text-m3-on-surface-variant tabular-nums">
              {formatResizeBytes(file.size)} · {t('ui.original')} {originalSize.width} ×{' '}
              {originalSize.height} px
              {dimensionsValid
                ? ` → ${parsedWidth} × ${parsedHeight} px`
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
          <span>{t('ui.choose_different')}</span>
        </button>
      </div>

      {/* Main Workbench Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 lg:items-start">
        {/* Preview Stage */}
        <div className="lg:col-span-7 bg-m3-surface-container rounded-2xl p-4 sm:p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-bold text-m3-on-surface text-sm">{t('ui.image_preview')}</h3>
            <span className="text-xs font-mono tabular-nums font-semibold px-2.5 py-1 rounded-full bg-m3-surface-low text-m3-on-surface-variant">
              {resolvedFormat.ext.toUpperCase()}
            </span>
          </div>

          <div className="flex-1 bg-m3-surface-low rounded-xl p-4 min-h-[260px] sm:min-h-[340px] lg:min-h-[400px] flex items-center justify-center overflow-hidden">
            <img
              src={previewUrl}
              alt={t('ui.preview')}
              decoding="async"
              className="max-h-[400px] max-w-full w-auto h-auto object-contain rounded-lg"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-m3-on-surface-variant tabular-nums pt-1 border-t border-m3-outline-variant/40">
            <span>
              {t('ui.original')}: {originalSize.width} × {originalSize.height} px
            </span>
            <span className="font-semibold text-m3-on-surface">
              {t('ui.new_dimensions')}:{' '}
              {dimensionsValid ? `${parsedWidth} × ${parsedHeight} px` : '—'}
            </span>
          </div>
        </div>

        {/* Settings Sidebar */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-m3-surface-container rounded-2xl p-5 sm:p-6 space-y-5">
            <h3 className="font-bold text-m3-on-surface text-sm">{t('ui.resize_dimensions')}</h3>

            {/* Width & Height Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label
                  htmlFor="resize-width"
                  className="block text-xs font-semibold text-m3-on-surface-variant"
                >
                  {t('ui.width_px')}
                </label>
                <input
                  id="resize-width"
                  type="number"
                  min={1}
                  max={MAX_RESIZE_DIMENSION}
                  inputMode="numeric"
                  aria-invalid={parsedWidth === null}
                  value={widthInput}
                  disabled={isProcessing}
                  onChange={(e) => handleWidthChange(e.target.value)}
                  className="tool-input font-mono tabular-nums font-bold"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="resize-height"
                  className="block text-xs font-semibold text-m3-on-surface-variant"
                >
                  {t('ui.height_px')}
                </label>
                <input
                  id="resize-height"
                  type="number"
                  min={1}
                  max={MAX_RESIZE_DIMENSION}
                  inputMode="numeric"
                  aria-invalid={parsedHeight === null}
                  value={heightInput}
                  disabled={isProcessing}
                  onChange={(e) => handleHeightChange(e.target.value)}
                  className="tool-input font-mono tabular-nums font-bold"
                />
              </div>
            </div>

            {/* Ratio Lock & Swap Controls (>= 44px touch targets) */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setIsLocked((prev) => !prev)}
                disabled={isProcessing}
                aria-pressed={isLocked}
                className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
                  isLocked
                    ? 'bg-m3-tertiary-container text-m3-on-tertiary-container'
                    : 'bg-m3-surface-high text-m3-on-surface-variant hover:text-m3-on-surface'
                }`}
              >
                {isLocked ? <Lock size={15} /> : <Unlock size={15} />}
                <span>
                  {isLocked ? t('ui.aspect_ratio_locked') : t('ui.aspect_ratio_unlocked')}
                </span>
              </button>

              <button
                type="button"
                onClick={swapDimensions}
                disabled={isProcessing}
                className="min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold bg-m3-surface-high text-m3-on-surface-variant hover:text-m3-on-surface flex items-center justify-center gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
              >
                <ArrowLeftRight size={15} />
                <span>{t('ui.swap_dimensions')}</span>
              </button>
            </div>

            {/* Quick Scale Presets */}
            <div className="space-y-2 pt-3 border-t border-m3-outline-variant/40">
              <span className="block text-xs font-semibold text-m3-on-surface-variant">
                {t('ui.scale_presets')}
              </span>
              <div className="grid grid-cols-3 gap-2">
                {SCALE_PRESETS.map((percent) => {
                  const target = computeScaledDimensions(
                    originalSize.width,
                    originalSize.height,
                    percent
                  );
                  const isActive =
                    parsedWidth === target.width && parsedHeight === target.height;
                  return (
                    <button
                      key={percent}
                      type="button"
                      onClick={() => applyScalePreset(percent)}
                      disabled={isProcessing}
                      aria-pressed={isActive}
                      className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold tabular-nums transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
                        isActive
                          ? 'bg-m3-secondary-container text-m3-on-secondary-container'
                          : 'bg-m3-surface-high text-m3-on-surface-variant hover:text-m3-on-surface'
                      }`}
                    >
                      {percent}%
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Output Format & Quality */}
            <div className="space-y-3 pt-3 border-t border-m3-outline-variant/40">
              <span className="block text-xs font-semibold text-m3-on-surface-variant">
                {t('ui.output_format')}
              </span>
              <div className="grid grid-cols-4 gap-2">
                {(
                  [
                    { id: 'original', label: t('ui.keep_original') },
                    { id: 'image/png', label: 'PNG' },
                    { id: 'image/jpeg', label: 'JPEG' },
                    { id: 'image/webp', label: 'WebP' },
                  ] as const
                ).map((fmt) => {
                  const isActive = outputFormat === fmt.id;
                  return (
                    <button
                      key={fmt.id}
                      type="button"
                      onClick={() => setOutputFormat(fmt.id)}
                      disabled={isProcessing}
                      aria-pressed={isActive}
                      className={`min-h-[44px] px-2 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
                        isActive
                          ? 'bg-m3-secondary-container text-m3-on-secondary-container'
                          : 'bg-m3-surface-high text-m3-on-surface-variant hover:text-m3-on-surface'
                      }`}
                    >
                      {fmt.label}
                    </button>
                  );
                })}
              </div>

              {resolvedFormat.supportsQuality && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex justify-between items-center gap-2">
                    <label
                      htmlFor="resize-quality"
                      className="text-xs font-semibold text-m3-on-surface-variant"
                    >
                      {t('ui.output_quality')}
                    </label>
                    <span className="text-xs font-mono tabular-nums font-bold px-2.5 py-0.5 rounded-full bg-m3-primary-container text-m3-on-primary-container">
                      {quality}%
                    </span>
                  </div>
                  <input
                    id="resize-quality"
                    type="range"
                    min={10}
                    max={100}
                    step={2}
                    value={quality}
                    disabled={isProcessing}
                    aria-valuetext={`${quality}%`}
                    onChange={(e) => setQuality(Number(e.target.value))}
                    className="w-full h-8 accent-m3-primary cursor-pointer rounded-lg"
                  />
                </div>
              )}
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-m3-error-container text-m3-on-error-container text-xs font-semibold flex items-start gap-2"
              >
                <AlertCircle size={16} className="shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Primary CTA (properly centered icon + text) */}
            <div className="pt-1">
              <button
                type="button"
                onClick={resizeAndDownload}
                disabled={isProcessing || !dimensionsValid}
                className="tool-button-primary w-full min-h-[48px] py-3 px-6 flex items-center justify-center gap-2 text-sm"
              >
                {isProcessing ? (
                  <Loader2 className="animate-spin shrink-0" size={18} />
                ) : (
                  <Maximize className="shrink-0" size={18} />
                )}
                <span>{isProcessing ? t('ui.resizing_image') : t('ui.resize_download')}</span>
              </button>
            </div>
          </div>

          <PrivacyShieldCard t={t} descKey="ui.resize_privacy_desc" decorIcon={Maximize} />
        </div>
      </div>
    </div>
  );
}

export default withErrorBoundary(ImageResizer);
