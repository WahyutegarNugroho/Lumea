import { withErrorBoundary } from '../ui/withErrorBoundary';
import { PrivacyShieldCard } from '../ui/PrivacyShieldCard';
import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
// @ts-expect-error -- bwip-js has no TS types
import bwipjs from 'bwip-js';
import {
  Download,
  Barcode,
  Copy,
  Check,
  Trash2,
  Hash,
  AlertCircle,
  CheckCircle2,
  Type,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useTranslations } from '../../lib/i18n';
import { useDownload } from '../../lib/hooks/useDownload';
import { useCopyToClipboard } from '../../lib/hooks/useCopyToClipboard';
import {
  BARCODE_SCALES,
  BARCODE_SYMBOLOGIES,
  getBarcodeErrorKey,
  sanitizeBarcodeFilename,
  validateBarcodeInput,
  type BarcodeScale,
  type BarcodeSymbologyId,
} from '../../lib/barcodeUtils';

interface Props {
  lang?: string;
}

const KEY_FALLBACKS: Record<string, string> = {
  'ui.barcode_code128_name': 'Code 128 (General)',
  'ui.barcode_code128_desc': 'Supports all printable ASCII characters',
  'ui.barcode_ean13_name': 'EAN-13 (Retail)',
  'ui.barcode_ean13_desc': 'Requires 12 or 13 numeric digits',
  'ui.barcode_ean8_name': 'EAN-8 (Compact Retail)',
  'ui.barcode_ean8_desc': 'Requires 7 or 8 numeric digits',
  'ui.barcode_upca_name': 'UPC-A (North America Retail)',
  'ui.barcode_upca_desc': 'Requires 11 or 12 numeric digits',
  'ui.barcode_code39_name': 'Code 39 (Industrial)',
  'ui.barcode_code39_desc': 'Uppercase A-Z, 0-9, space, and - . $ / + %',
  'ui.barcode_itf14_name': 'ITF-14 (Logistics)',
  'ui.barcode_itf14_desc': 'Requires 13 or 14 numeric digits',
  'ui.barcode_scale': 'Resolution Scale',
  'ui.barcode_show_text': 'Show Text Label',
  'ui.barcode_use_sample': 'Use Sample',
  'ui.barcode_download_svg': 'Download SVG',
  'ui.barcode_copy_svg': 'Copy SVG',
  'ui.barcode_copied': 'Copied!',
  'ui.barcode_empty_stage': 'Enter valid barcode content to update the preview.',
  'ui.barcode_err_ean13': 'EAN-13 requires 12 or 13 numeric digits.',
  'ui.barcode_err_ean8': 'EAN-8 requires 7 or 8 numeric digits.',
  'ui.barcode_err_upca': 'UPC-A requires 11 or 12 numeric digits.',
  'ui.barcode_err_itf14': 'ITF-14 requires 13 or 14 numeric digits.',
  'ui.barcode_err_code39': 'Code 39 only supports uppercase A-Z, 0-9, spaces, and - . $ / + %.',
};

function BarcodeGenerator({ lang = 'en' }: Props) {
  const t = useTranslations(lang);
  const { download } = useDownload();
  const { copied, copy } = useCopyToClipboard();

  const label = useCallback(
    (key: string, defaultText?: string): string => {
      const value = t(key);
      if (value !== key) return value;
      return KEY_FALLBACKS[key] || defaultText || key;
    },
    [t]
  );

  const [type, setType] = useState<BarcodeSymbologyId>('code128');
  const [content, setContent] = useState('1234567890');
  const [scale, setScale] = useState<BarcodeScale>(4);
  const [includeText, setIncludeText] = useState(true);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const selectedSpec = useMemo(
    () => BARCODE_SYMBOLOGIES.find((item) => item.id === type) ?? BARCODE_SYMBOLOGIES[0],
    [type]
  );

  const validation = useMemo(() => validateBarcodeInput(type, content), [type, content]);

  const encodedResult = useMemo<{
    svgMarkup: string;
    encoderFailed: boolean;
  }>(() => {
    if (!validation.valid) {
      return { svgMarkup: '', encoderFailed: false };
    }

    try {
      const svg = bwipjs.toSVG({
        bcid: type,
        text: content,
        scale,
        height: 12,
        includetext: includeText,
        textxalign: 'center',
        paddingwidth: 15,
        paddingheight: 15,
        backgroundcolor: 'ffffff',
      }) as string;
      return { svgMarkup: svg, encoderFailed: false };
    } catch {
      return { svgMarkup: '', encoderFailed: true };
    }
  }, [validation.valid, type, content, scale, includeText]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (!encodedResult.svgMarkup) return;

    try {
      bwipjs.toCanvas(canvas, {
        bcid: type,
        text: content,
        scale,
        height: 12,
        includetext: includeText,
        textxalign: 'center',
        paddingwidth: 15,
        paddingheight: 15,
        backgroundcolor: 'ffffff',
      });
    } catch (err) {
      console.error('Barcode canvas render error:', err);
    }
  }, [encodedResult.svgMarkup, type, content, scale, includeText]);

  const errorMessage = useMemo(() => {
    if (!validation.valid && validation.reason) {
      return label(getBarcodeErrorKey(validation.reason));
    }
    if (encodedResult.encoderFailed) {
      return label('ui.barcode_data_invalid', 'Invalid data for this barcode type');
    }
    return null;
  }, [validation, encodedResult.encoderFailed, label]);

  const canExport = Boolean(encodedResult.svgMarkup) && !errorMessage;

  const handleDownloadPng = () => {
    if (!canvasRef.current || !canExport) return;
    const url = canvasRef.current.toDataURL('image/png');
    download(url, `barcode-${type}-${sanitizeBarcodeFilename(content)}.png`);
  };

  const handleDownloadSvg = () => {
    if (!encodedResult.svgMarkup || !canExport) return;
    const blob = new Blob([encodedResult.svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    download(blob, `barcode-${type}-${sanitizeBarcodeFilename(content)}.svg`);
  };

  const handleCopySvg = async () => {
    if (!encodedResult.svgMarkup || !canExport) return;
    await copy(encodedResult.svgMarkup);
    toast.success(label('ui.barcode_copied'));
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Input & Settings */}
        <div className="lg:col-span-7 bg-m3-surface-container rounded-2xl p-5 sm:p-6 space-y-5 flex flex-col justify-between">
          <div className="space-y-5">
            {/* Barcode Format Selector */}
            <div className="space-y-2">
              <label
                htmlFor="barcode-type"
                className="block text-xs font-semibold text-m3-on-surface-variant"
              >
                {label('ui.barcode_type')}
              </label>
              <select
                id="barcode-type"
                value={type}
                onChange={(e) => setType(e.target.value as BarcodeSymbologyId)}
                className="w-full min-h-[48px] rounded-xl px-4 py-2.5 bg-m3-surface-lowest dark:bg-m3-surface-high text-m3-on-surface border border-m3-outline-variant/45 font-semibold text-sm cursor-pointer focus:outline-none focus:border-m3-primary focus:ring-2 focus:ring-m3-primary/25 transition-all"
              >
                {BARCODE_SYMBOLOGIES.map((spec) => (
                  <option key={spec.id} value={spec.id}>
                    {label(spec.nameKey, spec.nameFallback)}
                  </option>
                ))}
              </select>
              <p className="text-xs text-m3-on-surface-variant">
                {label(selectedSpec.descKey, selectedSpec.descFallback)}
              </p>
            </div>

            {/* Barcode Content Input */}
            <div className="space-y-2 pt-3 border-t border-m3-outline-variant/30">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="barcode-content"
                  className="text-xs font-semibold text-m3-on-surface-variant"
                >
                  {label('ui.barcode_content')}
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setContent(selectedSpec.sample)}
                    className="min-h-[44px] px-3 rounded-xl bg-m3-surface-lowest dark:bg-m3-surface-high hover:bg-m3-surface-high dark:hover:bg-m3-surface-highest border border-m3-outline-variant/45 text-xs font-semibold text-m3-on-surface transition-colors flex items-center gap-1.5"
                  >
                    <Hash size={14} />
                    <span>{label('ui.barcode_use_sample')}</span>
                  </button>
                  {content.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setContent('')}
                      className="min-h-[44px] px-3 rounded-xl text-xs font-semibold text-m3-on-surface-variant hover:text-m3-on-surface hover:bg-m3-surface-lowest dark:hover:bg-m3-surface-high transition-colors flex items-center gap-1.5"
                    >
                      <Trash2 size={14} />
                      <span>{label('ui.clear')}</span>
                    </button>
                  )}
                </div>
              </div>

              <input
                id="barcode-content"
                type="text"
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder={label('ui.barcode_placeholder')}
                aria-invalid={Boolean(errorMessage)}
                className={`w-full min-h-[48px] rounded-xl px-4 py-2.5 bg-m3-surface-lowest dark:bg-m3-surface-high text-m3-on-surface border font-mono font-bold text-sm placeholder:text-m3-on-surface-variant/70 focus:outline-none focus:ring-2 transition-all ${
                  errorMessage
                    ? 'border-m3-error focus:border-m3-error focus:ring-m3-error/25'
                    : 'border-m3-outline-variant/45 focus:border-m3-primary focus:ring-m3-primary/25'
                }`}
              />

              {errorMessage ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 text-m3-on-error-container bg-m3-error-container p-3 rounded-xl text-xs font-semibold"
                >
                  <AlertCircle size={16} className="shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-m3-on-tertiary-container bg-m3-tertiary-container p-3 rounded-xl text-xs font-semibold">
                  <CheckCircle2 size={16} className="shrink-0" />
                  <span>{label('ui.format_correct')}</span>
                </div>
              )}
            </div>

            {/* Print Options: Scale + Text Label Toggle */}
            <div className="pt-3 border-t border-m3-outline-variant/30 grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
              <div className="space-y-2">
                <span className="block text-xs font-semibold text-m3-on-surface-variant">
                  {label('ui.barcode_scale')}
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {BARCODE_SCALES.map((s) => {
                    const active = scale === s;
                    return (
                      <button
                        key={s}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setScale(s)}
                        className={`min-h-[44px] px-2 rounded-xl text-xs font-bold font-mono tabular-nums transition-colors flex items-center justify-center ${
                          active
                            ? 'bg-m3-primary text-m3-on-primary shadow-sm'
                            : 'bg-m3-surface-lowest dark:bg-m3-surface-high text-m3-on-surface border border-m3-outline-variant/45 hover:bg-m3-surface-high dark:hover:bg-m3-surface-highest'
                        }`}
                      >
                        {s}x
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <button
                  type="button"
                  aria-pressed={includeText}
                  onClick={() => setIncludeText((prev) => !prev)}
                  className={`min-h-[44px] w-full px-3.5 rounded-xl text-xs font-semibold transition-colors flex items-center justify-center gap-2 border ${
                    includeText
                      ? 'bg-m3-primary-container text-m3-on-primary-container border-m3-primary/30'
                      : 'bg-m3-surface-lowest dark:bg-m3-surface-high text-m3-on-surface-variant border-m3-outline-variant/45 hover:text-m3-on-surface'
                  }`}
                >
                  <Type size={15} />
                  <span>{label('ui.barcode_show_text')}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Preview Stage & Export Actions */}
        <div className="lg:col-span-5 bg-m3-surface-container rounded-2xl p-5 sm:p-6 space-y-4 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-m3-on-surface-variant">
                {label('ui.realtime_preview')}
              </span>
              <span className="text-xs font-mono tabular-nums font-semibold text-m3-on-surface bg-m3-surface-lowest dark:bg-m3-surface-high border border-m3-outline-variant/40 px-2.5 py-1 rounded-lg">
                {type.toUpperCase()} · {scale}x
              </span>
            </div>

            <div className="rounded-xl bg-m3-surface-lowest dark:bg-m3-surface-low border border-m3-outline-variant/35 p-5 flex items-center justify-center min-h-[248px]">
              <div
                className={`bg-white p-4 sm:p-5 rounded-xl border border-m3-outline-variant/25 shadow-xs flex items-center justify-center ${
                  canExport ? '' : 'hidden'
                }`}
              >
                <canvas ref={canvasRef} className="max-w-full h-auto" />
              </div>

              {!canExport && (
                <div className="text-center space-y-2.5 max-w-[240px]">
                  <Barcode size={44} className="mx-auto text-m3-on-surface-variant/55" />
                  <p className="text-xs leading-relaxed text-m3-on-surface-variant">
                    {errorMessage || label('ui.barcode_empty_stage')}
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="space-y-3 pt-1">
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={!canExport}
              className="min-h-[48px] w-full px-6 py-2.5 rounded-full font-semibold text-sm flex items-center justify-center gap-2 bg-m3-primary text-m3-on-primary hover:opacity-92 active:scale-[0.98] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary focus-visible:ring-offset-2 focus-visible:ring-offset-m3-surface disabled:bg-m3-surface-highest disabled:text-m3-on-surface-variant/75 disabled:cursor-not-allowed disabled:active:scale-100"
            >
              <Download size={18} />
              <span>{label('ui.download_png')}</span>
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleDownloadSvg}
                disabled={!canExport}
                className="min-h-[44px] w-full px-4 py-2 rounded-full font-semibold text-xs whitespace-nowrap flex items-center justify-center gap-2 bg-m3-secondary-container text-m3-on-secondary-container hover:brightness-96 dark:hover:brightness-110 active:scale-[0.98] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary disabled:bg-m3-surface-highest disabled:text-m3-on-surface-variant/75 disabled:cursor-not-allowed disabled:hover:brightness-100 disabled:active:scale-100"
              >
                <Download size={16} />
                <span>{label('ui.barcode_download_svg')}</span>
              </button>
              <button
                type="button"
                onClick={handleCopySvg}
                disabled={!canExport}
                className="min-h-[44px] w-full px-4 py-2 rounded-full font-semibold text-xs whitespace-nowrap flex items-center justify-center gap-2 bg-m3-surface-lowest dark:bg-m3-surface-low text-m3-on-surface border border-m3-outline-variant/60 hover:bg-m3-surface-high active:scale-[0.98] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary disabled:bg-m3-surface-highest disabled:text-m3-on-surface-variant/75 disabled:border-m3-outline-variant/30 disabled:cursor-not-allowed disabled:active:scale-100"
              >
                {copied ? <Check size={16} /> : <Copy size={16} />}
                <span>{copied ? label('ui.barcode_copied') : label('ui.barcode_copy_svg')}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <PrivacyShieldCard
        t={t}
        titleKey="ui.on_device_generation"
        descKey="ui.barcode_privacy_desc"
        decorIcon={Barcode}
      />
    </div>
  );
}

export default withErrorBoundary(BarcodeGenerator);
