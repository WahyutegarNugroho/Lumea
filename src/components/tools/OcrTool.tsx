import { withErrorBoundary } from '../ui/withErrorBoundary';
import { PrivacyShieldCard } from '../ui/PrivacyShieldCard';
import toast from 'react-hot-toast';
import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { Dropzone } from '../ui/Dropzone';
import {
  Copy,
  ScanText,
  Languages,
  Check,
  RefreshCw,
  Download,
  AlertCircle,
  Contrast,
  Loader2,
  FileImage,
} from 'lucide-react';
import { useTranslations } from '../../lib/i18n';
import { useCopyToClipboard } from '../../lib/hooks/useCopyToClipboard';
import { useDownload } from '../../lib/hooks/useDownload';
import { formatResizeBytes } from '../../lib/imageResizerUtils';
import {
  OCR_LANGUAGES,
  binarizeImageData,
  buildOcrTxtFilename,
  cleanOcrText,
  getOcrTextStats,
  type OcrLanguageCode,
} from '../../lib/ocrUtils';

interface Props {
  lang?: string;
}

const KEY_FALLBACKS: Record<string, string> = {
  'ui.ocr_privacy_desc':
    'Your images stay on your device. Text recognition runs 100% locally in your browser without server uploads.',
  'ui.ocr_threshold_toggle': 'High-Contrast Mode',
  'ui.ocr_threshold_hint':
    'Best for scanned pages or faint print, turn off for dark-mode or colored screenshots.',
  'ui.ocr_download_txt': 'Download TXT',
  'ui.ocr_no_text_found':
    'No readable text detected in this image. Try toggling High-Contrast Mode or picking another language.',
  'ui.ocr_invalid_image':
    'Unable to decode this image. Please choose a valid JPG, PNG, or WebP file.',
  'ui.ocr_change_image': 'Change Image',
};

function OcrTool({ lang = 'en' }: Props) {
  const t = useTranslations(lang);
  const { copied, copy } = useCopyToClipboard();
  const { download } = useDownload();

  const label = useCallback(
    (key: string, defaultText?: string): string => {
      const value = t(key);
      if (value !== key) return value;
      return KEY_FALLBACKS[key] || defaultText || key;
    },
    [t]
  );

  const [file, setFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [ocrLang, setOcrLang] = useState<OcrLanguageCode>('eng');
  const [highContrast, setHighContrast] = useState(false);

  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState('');
  const [hasExtracted, setHasExtracted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    return () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
    };
  }, [imagePreview]);

  const handleFiles = (files: File[]) => {
    const selectedFile = files[0];
    if (!selectedFile) return;

    if (!selectedFile.type.startsWith('image/')) {
      const msg = label('ui.ocr_invalid_image');
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setFile(selectedFile);
    setImagePreview(URL.createObjectURL(selectedFile));
    setResult('');
    setHasExtracted(false);
    setProgress(0);
    setErrorMsg(null);
  };

  const clearFile = () => {
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setFile(null);
    setImagePreview(null);
    setResult('');
    setHasExtracted(false);
    setProgress(0);
    setErrorMsg(null);
  };

  const prepareSourceImage = (imgEl: HTMLImageElement, srcUrl: string): string => {
    if (!highContrast) return srcUrl;
    const canvas = canvasRef.current;
    if (!canvas) return srcUrl;

    const ctx = canvas.getContext('2d');
    if (!ctx) return srcUrl;

    canvas.width = imgEl.naturalWidth || imgEl.width;
    canvas.height = imgEl.naturalHeight || imgEl.height;
    ctx.drawImage(imgEl, 0, 0);

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    binarizeImageData(imageData.data, 128);
    ctx.putImageData(imageData, 0, 0);
    return canvas.toDataURL('image/png');
  };

  const processOCR = async () => {
    if (!file || !imagePreview || isProcessing) return;

    setIsProcessing(true);
    setProgress(0);
    setErrorMsg(null);

    try {
      interface TesseractWorker {
        recognize: (src: string) => Promise<{ data: { text: string } }>;
        terminate: () => Promise<void>;
      }
      interface ProgressLog {
        status: string;
        progress: number;
      }

      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('invalid_image'));
        el.src = imagePreview;
      });

      const processedSrc = prepareSourceImage(img, imagePreview);
      const { createWorker } = await import('tesseract.js');

      const worker = (await createWorker(ocrLang, 1, {
        logger: (m: ProgressLog) => {
          if (m.status === 'recognizing text') {
            setProgress(Math.round(m.progress * 100));
          }
        },
      })) as unknown as TesseractWorker;

      try {
        const {
          data: { text },
        } = await worker.recognize(processedSrc);
        setResult(cleanOcrText(text));
        setHasExtracted(true);
      } finally {
        await worker.terminate();
      }
    } catch (error) {
      const isDecodeError = error instanceof Error && error.message === 'invalid_image';
      const msg = isDecodeError
        ? label('ui.ocr_invalid_image')
        : label('ui.error_ocr_failed', 'OCR processing failed');
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const textStats = useMemo(() => getOcrTextStats(result), [result]);

  const handleCopyText = () => {
    if (!result) return;
    copy(result);
  };

  const handleDownloadTxt = () => {
    if (!result || !file) return;
    const blob = new Blob([result], { type: 'text/plain;charset=utf-8' });
    download(blob, buildOcrTxtFilename(file.name));
  };

  if (!file) {
    return (
      <div className="space-y-6">
        <Dropzone
          onFilesSelected={handleFiles}
          accept="image/*"
          badges={['JPG', 'PNG', 'WebP']}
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
        <PrivacyShieldCard
          t={t}
          descKey="ui.ocr_privacy_desc"
          decorIcon={ScanText}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <canvas ref={canvasRef} className="hidden" />

      {/* Top Workbench Bar */}
      <div className="bg-m3-surface-container rounded-2xl p-4 sm:px-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-m3-primary-container text-m3-on-primary-container flex items-center justify-center shrink-0">
            <FileImage size={18} />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-m3-on-surface truncate">{file.name}</p>
            <p className="text-xs font-mono tabular-nums text-m3-on-surface-variant">
              {formatResizeBytes(file.size)}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={clearFile}
          disabled={isProcessing}
          className="min-h-[44px] px-4 rounded-xl bg-m3-surface-lowest dark:bg-m3-surface-high hover:bg-m3-surface-high dark:hover:bg-m3-surface-highest border border-m3-outline-variant/45 text-xs font-semibold text-m3-on-surface transition-colors flex items-center gap-2 disabled:opacity-50"
        >
          <RefreshCw size={14} />
          <span>{label('ui.ocr_change_image')}</span>
        </button>
      </div>

      {/* Main Two-Column Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Image Preview & OCR Settings */}
        <div className="lg:col-span-5 bg-m3-surface-container rounded-2xl p-5 sm:p-6 space-y-5 flex flex-col justify-between">
          <div className="space-y-5">
            <div className="rounded-xl bg-m3-surface-lowest dark:bg-m3-surface-low border border-m3-outline-variant/35 p-4 flex items-center justify-center min-h-[240px]">
              {imagePreview && (
                <img
                  src={imagePreview}
                  alt="Uploaded document"
                  className="max-w-full max-h-[340px] object-contain rounded-lg shadow-xs"
                />
              )}
            </div>

            <div className="space-y-4 pt-2 border-t border-m3-outline-variant/30">
              <div className="space-y-2">
                <label
                  htmlFor="ocr-lang"
                  className="flex items-center gap-1.5 text-xs font-semibold text-m3-on-surface-variant"
                >
                  <Languages size={14} />
                  <span>{label('ui.ocr_lang')}</span>
                </label>
                <select
                  id="ocr-lang"
                  value={ocrLang}
                  onChange={(e) => setOcrLang(e.target.value as OcrLanguageCode)}
                  disabled={isProcessing}
                  className="w-full min-h-[48px] rounded-xl px-4 py-2.5 bg-m3-surface-lowest dark:bg-m3-surface-high text-m3-on-surface border border-m3-outline-variant/45 font-semibold text-sm cursor-pointer focus:outline-none focus:border-m3-primary focus:ring-2 focus:ring-m3-primary/25 transition-all disabled:opacity-60"
                >
                  {OCR_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <button
                  type="button"
                  aria-pressed={highContrast}
                  disabled={isProcessing}
                  onClick={() => setHighContrast((prev) => !prev)}
                  className={`min-h-[44px] w-full px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors flex items-center justify-center gap-2 border ${highContrast
                    ? 'bg-m3-primary-container text-m3-on-primary-container border-m3-primary/35'
                    : 'bg-m3-surface-lowest dark:bg-m3-surface-high text-m3-on-surface border-m3-outline-variant/45 hover:bg-m3-surface-high dark:hover:bg-m3-surface-highest'
                    }`}
                >
                  <Contrast size={15} />
                  <span>{label('ui.ocr_threshold_toggle')}</span>
                </button>
                <p className="text-[11px] leading-relaxed text-m3-on-surface-variant">
                  {label('ui.ocr_threshold_hint')}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3 pt-1">
            {isProcessing && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-mono tabular-nums font-semibold text-m3-on-surface-variant">
                  <span>{label('ui.processing_ocr')}</span>
                  <span>{progress}%</span>
                </div>
                <div
                  role="progressbar"
                  aria-valuenow={progress}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="w-full h-2 bg-m3-surface-highest rounded-full overflow-hidden"
                >
                  <div
                    className="h-full bg-m3-primary rounded-full transition-all duration-200"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={processOCR}
              disabled={isProcessing}
              className="min-h-[48px] w-full px-6 py-2.5 rounded-full font-semibold text-sm flex items-center justify-center gap-2 bg-m3-primary text-m3-on-primary hover:opacity-92 active:scale-[0.98] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary focus-visible:ring-offset-2 focus-visible:ring-offset-m3-surface disabled:bg-m3-surface-highest disabled:text-m3-on-surface-variant/75 disabled:cursor-not-allowed disabled:active:scale-100"
            >
              {isProcessing ? (
                <Loader2 size={18} className="animate-spin" />
              ) : (
                <ScanText size={18} />
              )}
              <span>{isProcessing ? label('ui.processing_ocr') : label('ui.extract_text')}</span>
            </button>
          </div>
        </div>

        {/* Right: Extracted Text Area & Actions */}
        <div className="lg:col-span-7 bg-m3-surface-container rounded-2xl p-5 sm:p-6 space-y-4 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-m3-on-surface-variant">
              {label('ui.ai_result')}
            </span>
            {result && (
              <span className="text-xs font-mono tabular-nums font-semibold text-m3-on-surface bg-m3-surface-lowest dark:bg-m3-surface-high border border-m3-outline-variant/40 px-2.5 py-1 rounded-lg">
                {textStats.words} {label('ui.words')} · {textStats.characters} {label('ui.chars')}
              </span>
            )}
          </div>

          <div className="flex-1 flex flex-col min-h-[320px] gap-3">
            {errorMsg && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-m3-error-container text-m3-on-error-container text-xs font-semibold flex items-start gap-2"
              >
                <AlertCircle size={16} className="shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {hasExtracted && !result && !isProcessing && !errorMsg && (
              <div
                role="status"
                className="p-3.5 rounded-xl bg-m3-surface-lowest dark:bg-m3-surface-high border border-m3-outline-variant/45 text-xs font-medium text-m3-on-surface-variant flex items-start gap-2"
              >
                <AlertCircle size={16} className="shrink-0 mt-0.5 text-m3-primary" />
                <span>{label('ui.ocr_no_text_found')}</span>
              </div>
            )}

            {result ? (
              <textarea
                aria-label={label('ui.ai_result')}
                value={result}
                onChange={(e) => setResult(e.target.value)}
                placeholder={label('ui.ocr_placeholder')}
                className="w-full flex-1 min-h-[320px] rounded-xl p-4 bg-m3-surface-lowest dark:bg-m3-surface-low border border-m3-outline-variant/45 text-m3-on-surface font-mono text-sm leading-relaxed resize-y focus:outline-none focus:border-m3-primary focus:ring-2 focus:ring-m3-primary/25"
              />
            ) : (
              <div className="flex-1 min-h-[320px] rounded-xl bg-m3-surface-lowest dark:bg-m3-surface-low border border-m3-outline-variant/35 flex flex-col items-center justify-center p-6 text-center space-y-2.5">
                <ScanText size={40} className="text-m3-on-surface-variant/55" />
                <p className="text-xs leading-relaxed text-m3-on-surface-variant max-w-[260px]">
                  {label('ui.ocr_ready_desc')}
                </p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={handleCopyText}
              disabled={!result || isProcessing}
              className="min-h-[44px] w-full px-4 py-2 rounded-full font-semibold text-xs whitespace-nowrap flex items-center justify-center gap-2 bg-m3-secondary-container text-m3-on-secondary-container hover:brightness-96 dark:hover:brightness-110 active:scale-[0.98] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary disabled:bg-m3-surface-highest disabled:text-m3-on-surface-variant/75 disabled:cursor-not-allowed disabled:hover:brightness-100 disabled:active:scale-100"
            >
              {copied ? <Check size={16} /> : <Copy size={16} />}
              <span>{copied ? label('ui.copied') : label('ui.copy')}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadTxt}
              disabled={!result || isProcessing}
              className="min-h-[44px] w-full px-4 py-2 rounded-full font-semibold text-xs whitespace-nowrap flex items-center justify-center gap-2 bg-m3-surface-lowest dark:bg-m3-surface-low text-m3-on-surface border border-m3-outline-variant/60 hover:bg-m3-surface-high active:scale-[0.98] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary disabled:bg-m3-surface-highest disabled:text-m3-on-surface-variant/75 disabled:border-m3-outline-variant/30 disabled:cursor-not-allowed disabled:active:scale-100"
            >
              <Download size={16} />
              <span>{label('ui.ocr_download_txt')}</span>
            </button>
          </div>
        </div>
      </div>

      <PrivacyShieldCard
        t={t}
        descKey="ui.ocr_privacy_desc"
        decorIcon={ScanText}
      />
    </div>
  );
}

export default withErrorBoundary(OcrTool);
