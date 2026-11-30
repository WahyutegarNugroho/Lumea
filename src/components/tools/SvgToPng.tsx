import { withErrorBoundary } from '../ui/withErrorBoundary';
import { PrivacyShieldCard } from '../ui/PrivacyShieldCard';
import { useState, useEffect, useRef, useCallback } from 'react';
import { Dropzone } from '../ui/Dropzone';
import {
  Download,
  Maximize2,
  Loader2,
  RotateCcw,
  Lock,
  Unlock,
  AlertCircle,
  FileCode2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useTranslations } from '../../lib/i18n';
import { useDownload } from '../../lib/hooks/useDownload';
import DOMPurify from 'dompurify';
import {
  MAX_RESIZE_DIMENSION,
  computeProportionalHeight,
  computeProportionalWidth,
  formatResizeBytes,
  parseDimensionValue,
} from '../../lib/imageResizerUtils';
import {
  SVG_SCALE_PRESETS,
  ensureSvgExplicitSize,
  parseSvgNaturalSize,
  type SvgPngBackground,
} from '../../lib/svgToPngUtils';

interface Props {
  lang?: string;
}

const FALLBACKS: Record<'en' | 'id' | 'es', Record<string, string>> = {
  en: {
    'ui.preview': 'SVG Preview',
    'ui.output_size': 'Output Dimensions',
    'ui.res_adjust_desc': 'Adjust resolution for PNG export',
    'ui.width_px': 'Width (px)',
    'ui.height_px': 'Height (px)',
    'ui.scale_presets': 'Scale Presets',
    'ui.aspect_ratio_locked': 'Ratio Locked',
    'ui.aspect_ratio_unlocked': 'Ratio Free',
    'ui.png_background': 'Background',
    'ui.bg_backdrop_checker': 'Transparent',
    'ui.bg_backdrop_light': 'Light',
    'ui.bg_backdrop_dark': 'Dark',
    'ui.convert_svg': 'Convert SVG to PNG',
    'ui.converting_svg': 'Rendering PNG...',
    'ui.choose_different': 'Choose Another',
    'ui.original': 'Original',
    'ui.new_dimensions': 'Output Size',
    'ui.svg_privacy_desc':
      'We render your SVG directly onto a high-resolution canvas in your browser without external uploads.',
    'ui.error_svg_parse': 'Unable to read this file as a valid SVG document.',
    'ui.error_svg_export': 'Failed to convert SVG to PNG.',
    'ui.error_invalid_dimensions': 'Width and height must be between 1 and 12,000 px.',
  },
  id: {
    'ui.preview': 'Pratinjau SVG',
    'ui.output_size': 'Ukuran Output',
    'ui.res_adjust_desc': 'Sesuaikan resolusi untuk ekspor PNG',
    'ui.width_px': 'Lebar (px)',
    'ui.height_px': 'Tinggi (px)',
    'ui.scale_presets': 'Skala Cepat',
    'ui.aspect_ratio_locked': 'Rasio Terkunci',
    'ui.aspect_ratio_unlocked': 'Rasio Bebas',
    'ui.png_background': 'Latar Belakang',
    'ui.bg_backdrop_checker': 'Transparan',
    'ui.bg_backdrop_light': 'Terang',
    'ui.bg_backdrop_dark': 'Gelap',
    'ui.convert_svg': 'Konversi SVG ke PNG',
    'ui.converting_svg': 'Merender PNG...',
    'ui.choose_different': 'Pilih File Lain',
    'ui.original': 'Asli',
    'ui.new_dimensions': 'Ukuran Hasil',
    'ui.svg_privacy_desc':
      'Kami merender SVG Anda secara langsung ke kanvas resolusi tinggi di browser tanpa mengirim data ke server.',
    'ui.error_svg_parse': 'Tidak dapat membaca file ini sebagai dokumen SVG yang valid.',
    'ui.error_svg_export': 'Gagal mengonversi SVG ke PNG.',
    'ui.error_invalid_dimensions': 'Lebar dan tinggi harus antara 1 hingga 12.000 px.',
  },
  es: {
    'ui.preview': 'Vista Previa SVG',
    'ui.output_size': 'Tamaño de Salida',
    'ui.res_adjust_desc': 'Ajuste la resolución para exportar PNG',
    'ui.width_px': 'Ancho (px)',
    'ui.height_px': 'Alto (px)',
    'ui.scale_presets': 'Escala Rápida',
    'ui.aspect_ratio_locked': 'Proporción Bloqueada',
    'ui.aspect_ratio_unlocked': 'Proporción Libre',
    'ui.png_background': 'Fondo',
    'ui.bg_backdrop_checker': 'Transparente',
    'ui.bg_backdrop_light': 'Claro',
    'ui.bg_backdrop_dark': 'Oscuro',
    'ui.convert_svg': 'Convertir SVG a PNG',
    'ui.converting_svg': 'Renderizando PNG...',
    'ui.choose_different': 'Elegir Otro',
    'ui.original': 'Original',
    'ui.new_dimensions': 'Tamaño Final',
    'ui.svg_privacy_desc':
      'Renderizamos su SVG directamente en un lienzo de alta resolución en su navegador sin subir archivos.',
    'ui.error_svg_parse': 'No se pudo leer este archivo como un documento SVG válido.',
    'ui.error_svg_export': 'Error al convertir SVG a PNG.',
    'ui.error_invalid_dimensions': 'El ancho y el alto deben estar entre 1 y 12 000 px.',
  },
};

function SvgToPng({ lang = 'en' }: Props) {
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
  const [svgContent, setSvgContent] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [originalSize, setOriginalSize] = useState({ width: 0, height: 0 });
  const [widthInput, setWidthInput] = useState('');
  const [heightInput, setHeightInput] = useState('');
  const [isLocked, setIsLocked] = useState(true);
  const [activeScale, setActiveScale] = useState<number | null>(1);
  const [background, setBackground] = useState<SvgPngBackground>('transparent');
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const readerRef = useRef<FileReader | null>(null);
  const activePreviewUrlRef = useRef<string | null>(null);

  const setManagedPreviewUrl = useCallback((nextUrl: string | null) => {
    if (activePreviewUrlRef.current) {
      URL.revokeObjectURL(activePreviewUrlRef.current);
    }
    activePreviewUrlRef.current = nextUrl;
    setPreviewUrl(nextUrl);
  }, []);

  useEffect(() => {
    return () => {
      readerRef.current?.abort();
      readerRef.current = null;
      if (activePreviewUrlRef.current) {
        URL.revokeObjectURL(activePreviewUrlRef.current);
        activePreviewUrlRef.current = null;
      }
    };
  }, []);

  const handleFiles = (files: File[]) => {
    const selected = files[0];
    if (!selected) return;

    readerRef.current?.abort();
    setErrorMsg(null);

    const reader = new FileReader();
    readerRef.current = reader;

    reader.onload = (e) => {
      try {
        const raw = typeof e.target?.result === 'string' ? e.target.result : '';
        const sanitized = DOMPurify.sanitize(raw, { USE_PROFILES: { svg: true } });
        if (!sanitized || !/<svg[\s>]/i.test(sanitized)) {
          throw new Error('Invalid SVG markup');
        }

        const dims = parseSvgNaturalSize(sanitized);
        const preparedSvg = ensureSvgExplicitSize(sanitized, dims.width, dims.height);
        const svgBlobUrl = URL.createObjectURL(
          new Blob([preparedSvg], { type: 'image/svg+xml;charset=utf-8' })
        );

        setFile(selected);
        setSvgContent(sanitized);
        setManagedPreviewUrl(svgBlobUrl);
        setOriginalSize(dims);
        setWidthInput(String(dims.width));
        setHeightInput(String(dims.height));
        setActiveScale(1);
        setIsLocked(true);
      } catch (err) {
        console.error('SVG parse failed:', err);
        const msg = t('ui.error_svg_parse');
        setErrorMsg(msg);
        toast.error(msg);
      }
    };

    reader.onerror = () => {
      const msg = t('ui.error_svg_parse');
      setErrorMsg(msg);
      toast.error(msg);
    };

    reader.readAsText(selected);
  };

  const clearFile = () => {
    readerRef.current?.abort();
    readerRef.current = null;
    setManagedPreviewUrl(null);
    setFile(null);
    setSvgContent(null);
    setOriginalSize({ width: 0, height: 0 });
    setWidthInput('');
    setHeightInput('');
    setActiveScale(1);
    setErrorMsg(null);
    setIsProcessing(false);
  };

  const aspectRatio =
    originalSize.width > 0 && originalSize.height > 0
      ? originalSize.width / originalSize.height
      : 1;

  const handleWidthChange = (raw: string) => {
    setWidthInput(raw);
    setActiveScale(null);
    setErrorMsg(null);
    const parsed = parseDimensionValue(raw);
    if (parsed !== null && isLocked) {
      setHeightInput(String(computeProportionalHeight(parsed, aspectRatio)));
    }
  };

  const handleHeightChange = (raw: string) => {
    setHeightInput(raw);
    setActiveScale(null);
    setErrorMsg(null);
    const parsed = parseDimensionValue(raw);
    if (parsed !== null && isLocked) {
      setWidthInput(String(computeProportionalWidth(parsed, aspectRatio)));
    }
  };

  const applyScalePreset = (factor: number) => {
    if (!originalSize.width || !originalSize.height) return;
    const nextW = Math.min(MAX_RESIZE_DIMENSION, Math.max(1, Math.round(originalSize.width * factor)));
    const nextH = Math.min(
      MAX_RESIZE_DIMENSION,
      Math.max(1, Math.round(originalSize.height * factor))
    );
    setWidthInput(String(nextW));
    setHeightInput(String(nextH));
    setActiveScale(factor);
    setErrorMsg(null);
  };

  const parsedWidth = parseDimensionValue(widthInput);
  const parsedHeight = parseDimensionValue(heightInput);
  const dimensionsValid = parsedWidth !== null && parsedHeight !== null;

  const convertToPng = async () => {
    if (!svgContent || !file || isProcessing) return;

    if (parsedWidth === null || parsedHeight === null) {
      const msg = t('ui.error_invalid_dimensions');
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    setIsProcessing(true);
    setErrorMsg(null);

    const sizedSvg = ensureSvgExplicitSize(svgContent, parsedWidth, parsedHeight);
    const renderUrl = URL.createObjectURL(
      new Blob([sizedSvg], { type: 'image/svg+xml;charset=utf-8' })
    );

    try {
      await new Promise((resolve) => requestAnimationFrame(resolve));

      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Failed to decode SVG for rasterization'));
        el.src = renderUrl;
      });

      const canvas = document.createElement('canvas');
      canvas.width = parsedWidth;
      canvas.height = parsedHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable');

      if (background !== 'transparent') {
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, parsedWidth, parsedHeight);
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, parsedWidth, parsedHeight);

      const pngBlob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (result) => (result ? resolve(result) : reject(new Error('Failed to encode PNG'))),
          'image/png'
        );
      });

      const baseName = file.name.replace(/\.svg$/i, '') || 'vector';
      download(pngBlob, `${baseName}.png`);
    } catch (err) {
      console.error('SVG conversion failed:', err);
      const msg = t('ui.error_svg_export');
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      URL.revokeObjectURL(renderUrl);
      setIsProcessing(false);
    }
  };

  if (!file || !previewUrl) {
    return (
      <div className="space-y-6">
        <Dropzone
          onFilesSelected={handleFiles}
          accept=".svg,image/svg+xml"
          badges={['SVG']}
          lang={lang}
        />
        {errorMsg && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-m3-error-container text-m3-on-error-container text-xs font-semibold flex items-start gap-2"
          >
            <AlertCircle size={16} className="shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}
        <PrivacyShieldCard t={t} descKey="ui.svg_privacy_desc" decorIcon={Maximize2} />
      </div>
    );
  }

  const stageBackdropClass =
    background === '#ffffff'
      ? 'bg-white'
      : background === '#000000'
        ? 'bg-slate-950'
        : 'bg-[repeating-conic-gradient(#d4d4d8_0%_25%,#f4f4f5_0%_50%)] dark:bg-[repeating-conic-gradient(#27272a_0%_25%,#18181b_0%_50%)] [background-size:20px_20px]';

  return (
    <div className="space-y-6">
      {/* Top Workbench Bar */}
      <div className="bg-m3-surface-container rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-m3-primary-container flex items-center justify-center shrink-0 text-m3-on-primary-container">
            <FileCode2 size={20} />
          </div>
          <div className="min-w-0">
            <h3 className="font-bold text-m3-on-surface text-sm sm:text-base truncate">
              {file.name}
            </h3>
            <p className="text-xs text-m3-on-surface-variant tabular-nums">
              {formatResizeBytes(file.size)} · {t('ui.original')} {originalSize.width} ×{' '}
              {originalSize.height} px
              {dimensionsValid ? ` → PNG ${parsedWidth} × ${parsedHeight} px` : ''}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={clearFile}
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
        <div className="lg:col-span-7 bg-m3-surface-container rounded-2xl p-4 sm:p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-bold text-m3-on-surface text-sm">{t('ui.preview')}</h3>
            <span className="text-xs font-mono tabular-nums font-semibold px-2.5 py-1 rounded-full bg-m3-surface-low text-m3-on-surface-variant">
              SVG → PNG
            </span>
          </div>

          <div
            className={`rounded-xl p-4 min-h-[260px] sm:min-h-[340px] lg:min-h-[400px] flex items-center justify-center overflow-hidden transition-colors ${stageBackdropClass}`}
          >
            <img
              src={previewUrl}
              decoding="async"
              alt={t('ui.preview')}
              className="w-full max-h-[380px] object-contain block select-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-m3-on-surface-variant tabular-nums pt-1 border-t border-m3-outline-variant/40">
            <span>
              viewBox: {originalSize.width} × {originalSize.height} px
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
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-m3-primary-container text-m3-on-primary-container rounded-xl flex items-center justify-center shrink-0">
                <Maximize2 size={18} />
              </div>
              <div>
                <h4 className="font-bold text-m3-on-surface text-sm">{t('ui.output_size')}</h4>
                <p className="text-xs text-m3-on-surface-variant">{t('ui.res_adjust_desc')}</p>
              </div>
            </div>

            {/* Dimension Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label
                  htmlFor="svg-width"
                  className="block text-xs font-semibold text-m3-on-surface-variant"
                >
                  {t('ui.width_px')}
                </label>
                <input
                  id="svg-width"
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
                  htmlFor="svg-height"
                  className="block text-xs font-semibold text-m3-on-surface-variant"
                >
                  {t('ui.height_px')}
                </label>
                <input
                  id="svg-height"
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

            {/* Aspect Ratio Toggle (>= 44px touch target) */}
            <button
              type="button"
              onClick={() => setIsLocked((prev) => !prev)}
              disabled={isProcessing}
              aria-pressed={isLocked}
              className={`min-h-[44px] w-full px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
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

            {/* Scale Presets (>= 44px touch targets) */}
            <div className="space-y-2 pt-3 border-t border-m3-outline-variant/40">
              <span className="block text-xs font-semibold text-m3-on-surface-variant">
                {t('ui.scale_presets')}
              </span>
              <div className="grid grid-cols-4 gap-2">
                {SVG_SCALE_PRESETS.map((s) => {
                  const targetW = Math.min(MAX_RESIZE_DIMENSION, Math.round(originalSize.width * s));
                  const targetH = Math.min(
                    MAX_RESIZE_DIMENSION,
                    Math.round(originalSize.height * s)
                  );
                  const isActive =
                    activeScale === s || (parsedWidth === targetW && parsedHeight === targetH);
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => applyScalePreset(s)}
                      disabled={isProcessing}
                      aria-pressed={isActive}
                      className={`min-h-[44px] px-2 py-2 rounded-xl text-xs font-bold tabular-nums transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
                        isActive
                          ? 'bg-m3-secondary-container text-m3-on-secondary-container'
                          : 'bg-m3-surface-high text-m3-on-surface-variant hover:text-m3-on-surface'
                      }`}
                    >
                      {s}x
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Background Selector (synced with Preview Stage + PNG Export) */}
            <div className="space-y-2 pt-3 border-t border-m3-outline-variant/40">
              <span className="block text-xs font-semibold text-m3-on-surface-variant">
                {t('ui.png_background')}
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { value: 'transparent', key: 'ui.bg_backdrop_checker' },
                    { value: '#ffffff', key: 'ui.bg_backdrop_light' },
                    { value: '#000000', key: 'ui.bg_backdrop_dark' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={isProcessing}
                    aria-pressed={background === opt.value}
                    onClick={() => setBackground(opt.value)}
                    className={`min-h-[44px] px-2 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
                      background === opt.value
                        ? 'bg-m3-secondary-container text-m3-on-secondary-container'
                        : 'bg-m3-surface-high text-m3-on-surface-variant hover:text-m3-on-surface'
                    }`}
                  >
                    {t(opt.key)}
                  </button>
                ))}
              </div>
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

            {/* Primary CTA (properly centered) */}
            <div className="pt-1">
              <button
                type="button"
                onClick={convertToPng}
                disabled={isProcessing || !dimensionsValid}
                className="tool-button-primary w-full min-h-[48px] py-3 px-6 flex items-center justify-center gap-2 text-sm"
              >
                {isProcessing ? (
                  <Loader2 size={18} className="animate-spin shrink-0" />
                ) : (
                  <Download size={18} className="shrink-0" />
                )}
                <span>{isProcessing ? t('ui.converting_svg') : t('ui.convert_svg')}</span>
              </button>
            </div>
          </div>

          <PrivacyShieldCard t={t} descKey="ui.svg_privacy_desc" decorIcon={Maximize2} />
        </div>
      </div>
    </div>
  );
}

export default withErrorBoundary(SvgToPng);
