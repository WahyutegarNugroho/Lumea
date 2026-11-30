import { withErrorBoundary } from '../ui/withErrorBoundary';
import { PrivacyShieldCard } from '../ui/PrivacyShieldCard';
import { useState, useEffect, useMemo, useCallback } from 'react';
import QRCode from 'qrcode';
import {
  QrCode,
  Download,
  Copy,
  Check,
  ArrowLeftRight,
  RotateCcw,
  Trash2,
  AlertTriangle,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useTranslations } from '../../lib/i18n';
import { useDownload } from '../../lib/hooks/useDownload';
import { useCopyToClipboard } from '../../lib/hooks/useCopyToClipboard';
import {
  DEFAULT_QR_BG,
  DEFAULT_QR_FG,
  DEFAULT_QR_TEXT,
  QR_ERROR_CORRECTION_OPTIONS,
  QR_SIZE_PRESETS,
  evaluateQrContrast,
  isQrContentValid,
  normalizeHexColor,
  type QrErrorCorrectionLevel,
} from '../../lib/qrGeneratorUtils';

interface Props {
  lang?: string;
}

const KEY_FALLBACKS: Record<string, string> = {
  'ui.qr_content_label': 'QR Content (URL or Text)',
  'ui.qr_fg_color': 'QR Color',
  'ui.qr_swap_colors': 'Swap Colors',
  'ui.qr_reset_colors': 'Reset',
  'ui.qr_error_correction': 'Error Correction',
  'ui.qr_empty_state': 'Enter a URL, text, or note to generate your QR code.',
  'ui.qr_error_generation': 'Unable to generate QR code. Shorten the text or verify color values.',
  'ui.qr_low_contrast_warning':
    'Low contrast ({ratio}:1). Increase contrast between QR and background colors for reliable scanning.',
  'ui.qr_download_svg': 'Download SVG',
  'ui.qr_copy_svg': 'Copy SVG',
  'ui.qr_chars_count': 'chars',
  'ui.qr_hex_invalid': 'Enter a valid HEX color (#RRGGBB).',
  'ui.qr_copied': 'Copied!',
};

function QrGenerator({ lang = 'en' }: Props) {
  const t = useTranslations(lang);
  const { download } = useDownload();
  const { copied, copy } = useCopyToClipboard();

  const label = useCallback(
    (key: string): string => {
      const value = t(key);
      return value === key && KEY_FALLBACKS[key] ? KEY_FALLBACKS[key] : value;
    },
    [t]
  );

  const [text, setText] = useState(DEFAULT_QR_TEXT);
  const [fgColor, setFgColor] = useState(DEFAULT_QR_FG);
  const [bgColor, setBgColor] = useState(DEFAULT_QR_BG);
  const [fgHexInput, setFgHexInput] = useState(DEFAULT_QR_FG.toUpperCase());
  const [bgHexInput, setBgHexInput] = useState(DEFAULT_QR_BG.toUpperCase());
  const [fgHexInvalid, setFgHexInvalid] = useState(false);
  const [bgHexInvalid, setBgHexInvalid] = useState(false);

  const [size, setSize] = useState<(typeof QR_SIZE_PRESETS)[number]>(1000);
  const [ecc, setEcc] = useState<QrErrorCorrectionLevel>('M');

  const [generated, setGenerated] = useState<{
    key: string;
    qrUrl: string;
    svgMarkup: string;
    hasError: boolean;
  } | null>(null);

  const hasValidContent = isQrContentValid(text);
  const requestKey = `${text}\u0000${fgColor}\u0000${bgColor}\u0000${size}\u0000${ecc}`;
  const contrastStatus = useMemo(
    () => evaluateQrContrast(fgColor, bgColor),
    [fgColor, bgColor]
  );

  useEffect(() => {
    if (!hasValidContent) {
      return;
    }

    let cancelled = false;

    Promise.all([
      QRCode.toDataURL(text, {
        width: size,
        margin: 2,
        errorCorrectionLevel: ecc,
        color: { dark: fgColor, light: bgColor },
      }),
      QRCode.toString(text, {
        type: 'svg',
        margin: 2,
        errorCorrectionLevel: ecc,
        color: { dark: fgColor, light: bgColor },
      }),
    ])
      .then(([dataUrl, svg]) => {
        if (cancelled) return;
        setGenerated({ key: requestKey, qrUrl: dataUrl, svgMarkup: svg, hasError: false });
      })
      .catch(() => {
        if (cancelled) return;
        setGenerated({
          key: requestKey,
          qrUrl: '',
          svgMarkup: '',
          hasError: true,
        });
      });

    return () => {
      cancelled = true;
    };
  }, [text, fgColor, bgColor, size, ecc, hasValidContent, requestKey]);

  const currentResult = hasValidContent ? generated : null;
  const isGenerating = hasValidContent && generated?.key !== requestKey;
  const qrUrl = currentResult?.qrUrl ?? '';
  const svgMarkup = currentResult?.svgMarkup ?? '';
  const errorMsg = currentResult?.hasError ? label('ui.qr_error_generation') : null;

  const handlePickerFgChange = (nextHex: string) => {
    const normalized = normalizeHexColor(nextHex);
    if (!normalized) return;
    setFgColor(normalized);
    setFgHexInput(normalized.toUpperCase());
    setFgHexInvalid(false);
  };

  const handlePickerBgChange = (nextHex: string) => {
    const normalized = normalizeHexColor(nextHex);
    if (!normalized) return;
    setBgColor(normalized);
    setBgHexInput(normalized.toUpperCase());
    setBgHexInvalid(false);
  };

  const handleTextFgChange = (raw: string) => {
    setFgHexInput(raw.toUpperCase());
    const normalized = normalizeHexColor(raw);
    if (normalized) {
      setFgColor(normalized);
      setFgHexInvalid(false);
    } else {
      setFgHexInvalid(raw.trim().length > 0);
    }
  };

  const handleTextBgChange = (raw: string) => {
    setBgHexInput(raw.toUpperCase());
    const normalized = normalizeHexColor(raw);
    if (normalized) {
      setBgColor(normalized);
      setBgHexInvalid(false);
    } else {
      setBgHexInvalid(raw.trim().length > 0);
    }
  };

  const handleSwapColors = () => {
    setFgColor(bgColor);
    setBgColor(fgColor);
    setFgHexInput(bgColor.toUpperCase());
    setBgHexInput(fgColor.toUpperCase());
    setFgHexInvalid(false);
    setBgHexInvalid(false);
  };

  const handleResetColors = () => {
    setFgColor(DEFAULT_QR_FG);
    setBgColor(DEFAULT_QR_BG);
    setFgHexInput(DEFAULT_QR_FG.toUpperCase());
    setBgHexInput(DEFAULT_QR_BG.toUpperCase());
    setFgHexInvalid(false);
    setBgHexInvalid(false);
  };

  const handleDownloadPng = () => {
    if (!qrUrl) return;
    download(qrUrl, `qr-${size}px-${Date.now()}.png`);
  };

  const handleDownloadSvg = () => {
    if (!svgMarkup) return;
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    download(blob, `qr-${Date.now()}.svg`);
  };

  const handleCopySvg = async () => {
    if (!svgMarkup) return;
    await copy(svgMarkup);
    toast.success(label('ui.qr_copied'));
  };

  const canExport = hasValidContent && Boolean(qrUrl) && !errorMsg && !isGenerating;
  const colorsAreDefault = fgColor === DEFAULT_QR_FG && bgColor === DEFAULT_QR_BG;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Input & Customization Controls */}
        <div className="lg:col-span-7 bg-m3-surface-container rounded-2xl p-5 sm:p-6 space-y-5 flex flex-col justify-between">
          <div className="space-y-5">
            {/* Content Textarea */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="qr-content"
                  className="text-xs font-semibold text-m3-on-surface-variant"
                >
                  {label('ui.qr_content_label')}
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono tabular-nums text-m3-on-surface-variant">
                    {text.length} {label('ui.qr_chars_count')}
                  </span>
                  {text.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setText('')}
                      className="min-h-[44px] px-3 rounded-xl text-xs font-semibold text-m3-on-surface-variant hover:text-m3-on-surface hover:bg-m3-surface-lowest dark:hover:bg-m3-surface-high transition-colors flex items-center gap-1.5"
                    >
                      <Trash2 size={14} />
                      <span>{label('ui.clear')}</span>
                    </button>
                  )}
                </div>
              </div>

              <textarea
                id="qr-content"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={label('ui.enter_url_text')}
                rows={4}
                className="w-full min-h-[116px] rounded-xl px-4 py-3 bg-m3-surface-lowest dark:bg-m3-surface-high text-m3-on-surface border border-m3-outline-variant/45 placeholder:text-m3-on-surface-variant/70 focus:outline-none focus:border-m3-primary focus:ring-2 focus:ring-m3-primary/25 font-mono text-sm leading-relaxed resize-y transition-all duration-200"
              />
            </div>

            {/* Color Customization */}
            <div className="pt-3 border-t border-m3-outline-variant/30 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-m3-on-surface-variant">
                  {label('guide.qr-generator.f2_t')}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSwapColors}
                    className="min-h-[44px] px-3.5 rounded-xl bg-m3-surface-lowest dark:bg-m3-surface-high hover:bg-m3-surface-high dark:hover:bg-m3-surface-highest border border-m3-outline-variant/45 text-xs font-semibold text-m3-on-surface transition-colors flex items-center gap-1.5"
                  >
                    <ArrowLeftRight size={14} />
                    <span>{label('ui.qr_swap_colors')}</span>
                  </button>
                  {!colorsAreDefault && (
                    <button
                      type="button"
                      onClick={handleResetColors}
                      className="min-h-[44px] px-3.5 rounded-xl bg-m3-surface-lowest dark:bg-m3-surface-high hover:bg-m3-surface-high dark:hover:bg-m3-surface-highest border border-m3-outline-variant/45 text-xs font-semibold text-m3-on-surface-variant hover:text-m3-on-surface transition-colors flex items-center gap-1.5"
                    >
                      <RotateCcw size={14} />
                      <span>{label('ui.qr_reset_colors')}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Foreground Color */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="qr-color"
                    className="block text-xs font-semibold text-m3-on-surface-variant"
                  >
                    {label('ui.qr_fg_color')}
                  </label>
                  <div className="flex items-center gap-2.5 p-2 bg-m3-surface-lowest dark:bg-m3-surface-low rounded-xl border border-m3-outline-variant/45 focus-within:border-m3-primary focus-within:ring-2 focus-within:ring-m3-primary/20 transition-all">
                    <input
                      id="qr-color"
                      type="color"
                      value={fgColor}
                      onChange={(e) => handlePickerFgChange(e.target.value)}
                      aria-label={label('ui.qr_fg_color')}
                      className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-lg border border-m3-outline-variant/60 bg-transparent cursor-pointer shrink-0 p-0.5"
                    />
                    <input
                      id="qr-color-hex"
                      type="text"
                      value={fgHexInput}
                      maxLength={7}
                      onChange={(e) => handleTextFgChange(e.target.value)}
                      onBlur={() => {
                        setFgHexInput(fgColor.toUpperCase());
                        setFgHexInvalid(false);
                      }}
                      aria-label={`${label('ui.qr_fg_color')} HEX`}
                      aria-invalid={fgHexInvalid}
                      className="w-full min-h-[44px] bg-transparent font-mono tabular-nums text-sm font-bold text-m3-on-surface focus:outline-none px-1.5"
                    />
                  </div>
                </div>

                {/* Background Color */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="qr-bg-color"
                    className="block text-xs font-semibold text-m3-on-surface-variant"
                  >
                    {label('ui.qr_bg_color')}
                  </label>
                  <div className="flex items-center gap-2.5 p-2 bg-m3-surface-lowest dark:bg-m3-surface-low rounded-xl border border-m3-outline-variant/45 focus-within:border-m3-primary focus-within:ring-2 focus-within:ring-m3-primary/20 transition-all">
                    <input
                      id="qr-bg-color"
                      type="color"
                      value={bgColor}
                      onChange={(e) => handlePickerBgChange(e.target.value)}
                      aria-label={label('ui.qr_bg_color')}
                      className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-lg border border-m3-outline-variant/60 bg-transparent cursor-pointer shrink-0 p-0.5"
                    />
                    <input
                      id="qr-bg-color-hex"
                      type="text"
                      value={bgHexInput}
                      maxLength={7}
                      onChange={(e) => handleTextBgChange(e.target.value)}
                      onBlur={() => {
                        setBgHexInput(bgColor.toUpperCase());
                        setBgHexInvalid(false);
                      }}
                      aria-label={`${label('ui.qr_bg_color')} HEX`}
                      aria-invalid={bgHexInvalid}
                      className="w-full min-h-[44px] bg-transparent font-mono tabular-nums text-sm font-bold text-m3-on-surface focus:outline-none px-1.5"
                    />
                  </div>
                </div>
              </div>

              {(fgHexInvalid || bgHexInvalid) && (
                <p role="alert" className="text-xs font-semibold text-m3-error">
                  {label('ui.qr_hex_invalid')}
                </p>
              )}
            </div>

            {/* Output Resolution & Error Correction */}
            <div className="pt-3 border-t border-m3-outline-variant/30 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <span className="block text-xs font-semibold text-m3-on-surface-variant">
                  {label('ui.output_size')} (PNG)
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {QR_SIZE_PRESETS.map((preset) => {
                    const active = size === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSize(preset)}
                        className={`min-h-[44px] px-2 rounded-xl text-xs font-bold font-mono tabular-nums transition-colors flex items-center justify-center whitespace-nowrap ${
                          active
                            ? 'bg-m3-primary text-m3-on-primary shadow-sm'
                            : 'bg-m3-surface-lowest dark:bg-m3-surface-high text-m3-on-surface border border-m3-outline-variant/45 hover:bg-m3-surface-high dark:hover:bg-m3-surface-highest'
                        }`}
                      >
                        {preset}px
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-semibold text-m3-on-surface-variant">
                  {label('ui.qr_error_correction')}
                </span>
                <div className="grid grid-cols-4 gap-2">
                  {QR_ERROR_CORRECTION_OPTIONS.map((option) => {
                    const active = ecc === option.level;
                    return (
                      <button
                        key={option.level}
                        type="button"
                        aria-pressed={active}
                        title={`${option.level} (${option.redundancy})`}
                        onClick={() => setEcc(option.level)}
                        className={`min-h-[44px] px-2 rounded-xl text-xs font-bold font-mono tabular-nums transition-colors flex items-center justify-center ${
                          active
                            ? 'bg-m3-primary text-m3-on-primary shadow-sm'
                            : 'bg-m3-surface-lowest dark:bg-m3-surface-high text-m3-on-surface border border-m3-outline-variant/45 hover:bg-m3-surface-high dark:hover:bg-m3-surface-highest'
                        }`}
                      >
                        {option.level}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Live Preview Stage & Export Actions */}
        <div className="lg:col-span-5 bg-m3-surface-container rounded-2xl p-5 sm:p-6 space-y-4 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-m3-on-surface-variant">
                {label('ui.preview')}
              </span>
              <span className="text-xs font-mono tabular-nums font-semibold text-m3-on-surface bg-m3-surface-lowest dark:bg-m3-surface-high border border-m3-outline-variant/40 px-2.5 py-1 rounded-lg">
                {size} × {size} px · ECC {ecc}
              </span>
            </div>

            <div className="rounded-xl bg-m3-surface-lowest dark:bg-m3-surface-low border border-m3-outline-variant/35 p-5 flex items-center justify-center min-h-[268px]">
              {!hasValidContent ? (
                <div className="text-center space-y-2.5 max-w-[240px]">
                  <QrCode size={48} className="mx-auto text-m3-on-surface-variant/55" />
                  <p className="text-xs leading-relaxed text-m3-on-surface-variant">
                    {label('ui.qr_empty_state')}
                  </p>
                </div>
              ) : errorMsg ? (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-m3-error-container text-m3-on-error-container text-xs font-semibold flex items-start gap-2 text-left"
                >
                  <AlertCircle size={16} className="shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              ) : isGenerating && !qrUrl ? (
                <div className="flex flex-col items-center gap-2 text-m3-on-surface-variant">
                  <Loader2 size={32} className="animate-spin text-m3-primary" />
                  <span className="text-xs font-medium">{label('ui.loading_preview')}</span>
                </div>
              ) : qrUrl ? (
                <img
                  src={qrUrl}
                  alt="QR Code"
                  className="w-full max-w-[240px] aspect-square object-contain rounded-xl shadow-sm"
                />
              ) : null}
            </div>

            {hasValidContent && !contrastStatus.isScannable && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-m3-error-container text-m3-on-error-container text-xs font-semibold flex items-start gap-2"
              >
                <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                <span>
                  {label('ui.qr_low_contrast_warning').replace(
                    '{ratio}',
                    contrastStatus.ratio.toFixed(1)
                  )}
                </span>
              </div>
            )}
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
                <span>{label('ui.qr_download_svg')}</span>
              </button>
              <button
                type="button"
                onClick={handleCopySvg}
                disabled={!canExport}
                className="min-h-[44px] w-full px-4 py-2 rounded-full font-semibold text-xs whitespace-nowrap flex items-center justify-center gap-2 bg-m3-surface-lowest dark:bg-m3-surface-low text-m3-on-surface border border-m3-outline-variant/60 hover:bg-m3-surface-high active:scale-[0.98] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary disabled:bg-m3-surface-highest disabled:text-m3-on-surface-variant/75 disabled:border-m3-outline-variant/30 disabled:cursor-not-allowed disabled:active:scale-100"
              >
                {copied ? <Check size={16} /> : <Copy size={16} />}
                <span>{copied ? label('ui.qr_copied') : label('ui.qr_copy_svg')}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <PrivacyShieldCard t={t} descKey="ui.qr_pro_tip_desc" decorIcon={QrCode} />
    </div>
  );
}

export default withErrorBoundary(QrGenerator);
