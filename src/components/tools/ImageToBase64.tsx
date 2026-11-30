import { withErrorBoundary } from '../ui/withErrorBoundary';
import { Dropzone } from '../ui/Dropzone';
import { PrivacyShieldCard } from '../ui/PrivacyShieldCard';
import { useState, useMemo, useRef, useCallback } from 'react';
import {
  Copy,
  Check,
  Download,
  Trash2,
  Image as ImageIcon,
  FileCode2,
  RefreshCw,
  AlertCircle,
  ImagePlus,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useTranslations } from '../../lib/i18n';
import { useCopyToClipboard } from '../../lib/hooks/useCopyToClipboard';
import { useDownload } from '../../lib/hooks/useDownload';
import { formatByteSize } from '../../lib/jsonFormatterUtils';
import { getTextByteLength } from '../../lib/base64Utils';
import {
  calculateBase64OverheadPercent,
  createSampleImageFile,
  extractRawBase64,
  formatImageBase64Snippet,
  isSupportedImageFile,
  MAX_IMAGE_FILE_BYTES,
  readFileAsDataUri,
  type ImageBase64Format,
} from '../../lib/imageToBase64Utils';

interface Props {
  lang?: string;
}

const OUTPUT_FORMATS: readonly { id: ImageBase64Format; labelKey: string }[] = [
  { id: 'data-uri', labelKey: 'ui.imgb64_tab_uri' },
  { id: 'raw', labelKey: 'ui.imgb64_tab_raw' },
  { id: 'html-img', labelKey: 'ui.imgb64_tab_html' },
  { id: 'css-url', labelKey: 'ui.imgb64_tab_css' },
];

const KEY_FALLBACKS: Record<string, string> = {
  'ui.imgb64_sample_btn': 'Try Sample Image',
  'ui.imgb64_change': 'Change Image',
  'ui.imgb64_dimensions': 'Dimensions',
  'ui.imgb64_file_size': 'File Size',
  'ui.imgb64_output_size': 'Base64 Size',
  'ui.imgb64_mime': 'MIME Type',
  'ui.imgb64_tab_uri': 'Data URI',
  'ui.imgb64_tab_raw': 'Raw Base64',
  'ui.imgb64_tab_html': 'HTML <img>',
  'ui.imgb64_tab_css': 'CSS url()',
  'ui.imgb64_copy_output': 'Copy Output',
  'ui.imgb64_download_txt': 'Download TXT',
  'ui.imgb64_err_invalid':
    'Unsupported or invalid image file. Choose PNG, JPG, WebP, SVG, GIF, or ICO.',
  'ui.imgb64_err_too_large': 'Image exceeds 25 MB limit for comfortable browser encoding.',
  'ui.imgb64_privacy_desc':
    'Your images stay on your device. File reading and Base64 conversion happen 100% locally in browser memory.',
  'ui.md_clear': 'Clear',
  'ui.b64_chars': 'chars',
};

function ImageToBase64({ lang = 'en' }: Props) {
  const t = useTranslations(lang);
  const { copied, copy } = useCopyToClipboard();
  const { download } = useDownload();

  const label = useCallback(
    (key: string): string => {
      const value = t(key);
      return value === key && KEY_FALLBACKS[key] ? KEY_FALLBACKS[key] : value;
    },
    [t]
  );

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [fileMeta, setFileMeta] = useState<{
    name: string;
    size: number;
    mime: string;
  } | null>(null);
  const [dataUri, setDataUri] = useState('');
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);
  const [activeFormat, setActiveFormat] = useState<ImageBase64Format>('data-uri');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const processFile = useCallback(
    async (file: File) => {
      setErrorMsg(null);

      if (!isSupportedImageFile(file)) {
        setErrorMsg(label('ui.imgb64_err_invalid'));
        return;
      }

      if (file.size > MAX_IMAGE_FILE_BYTES) {
        setErrorMsg(label('ui.imgb64_err_too_large'));
        return;
      }

      setIsLoading(true);
      try {
        const uri = await readFileAsDataUri(file);
        const mimeMatch = uri.match(/^data:([^;]+);/);
        setDataUri(uri);
        setDimensions(null);
        setFileMeta({
          name: file.name,
          size: file.size,
          mime: file.type || mimeMatch?.[1] || 'image/png',
        });
      } catch {
        setErrorMsg(label('ui.imgb64_err_invalid'));
      } finally {
        setIsLoading(false);
      }
    },
    [label]
  );

  const handleFilesSelected = (files: File[]) => {
    if (files.length > 0) {
      void processFile(files[0]);
    }
  };

  const handleLoadSample = () => {
    void processFile(createSampleImageFile());
  };

  const handleClear = () => {
    setFileMeta(null);
    setDataUri('');
    setDimensions(null);
    setErrorMsg(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const formattedOutput = useMemo(() => {
    if (!dataUri) return '';
    return formatImageBase64Snippet(activeFormat, dataUri, {
      fileName: fileMeta?.name,
      width: dimensions?.width,
      height: dimensions?.height,
    });
  }, [activeFormat, dataUri, fileMeta?.name, dimensions?.width, dimensions?.height]);

  const rawBase64Bytes = useMemo(
    () => (dataUri ? getTextByteLength(extractRawBase64(dataUri)) : 0),
    [dataUri]
  );
  const overheadPct = useMemo(
    () => (fileMeta ? calculateBase64OverheadPercent(fileMeta.size, rawBase64Bytes) : 0),
    [fileMeta, rawBase64Bytes]
  );

  const handleCopy = () => {
    if (!formattedOutput) return;
    copy(formattedOutput);
    toast.success(label('ui.copied'));
  };

  const handleDownloadTxt = () => {
    if (!formattedOutput) return;
    const baseName = (fileMeta?.name || 'image').replace(/\.[^.]+$/, '');
    const blob = new Blob([formattedOutput], { type: 'text/plain;charset=utf-8' });
    download(blob, `${baseName}-${activeFormat}.txt`);
  };

  return (
    <div className="space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif,image/x-icon,.png,.jpg,.jpeg,.webp,.svg,.gif,.ico"
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) void processFile(picked);
        }}
      />

      {errorMsg && (
        <div
          id="imgb64-error-msg"
          role="alert"
          className="p-3.5 bg-m3-error-container text-m3-on-error-container rounded-2xl text-xs sm:text-sm font-medium flex items-start gap-2.5"
        >
          <AlertCircle size={17} className="shrink-0 mt-0.5" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {!dataUri && !isLoading && (
        <div className="space-y-4">
          <Dropzone
            onFilesSelected={handleFilesSelected}
            accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif,image/x-icon,.png,.jpg,.jpeg,.webp,.svg,.gif,.ico"
            badges={['PNG', 'JPG', 'WebP', 'SVG', 'GIF', 'ICO']}
            lang={lang}
          />

          <div className="flex justify-center">
            <button
              type="button"
              id="imgb64-sample-btn"
              onClick={handleLoadSample}
              className="tool-button-tonal min-h-[44px] inline-flex items-center gap-2 text-sm px-5"
            >
              <ImagePlus size={15} aria-hidden="true" />
              <span>{label('ui.imgb64_sample_btn')}</span>
            </button>
          </div>
        </div>
      )}

      {isLoading && (
        <div
          role="status"
          className="bg-m3-surface-container rounded-2xl p-8 flex flex-col items-center justify-center gap-3 min-h-[260px]"
        >
          <RefreshCw size={24} className="animate-spin text-m3-primary" aria-hidden="true" />
          <p className="text-sm font-semibold text-m3-on-surface-variant">
            {fileMeta?.name || 'Encoding...'}
          </p>
        </div>
      )}

      {dataUri && fileMeta && !isLoading && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Panel: Image Preview & Telemetry */}
          <section className="lg:col-span-5 bg-m3-surface-container rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-m3-outline-variant/40">
              <div className="flex items-center gap-2 min-w-0">
                <ImageIcon size={16} className="text-m3-primary shrink-0" aria-hidden="true" />
                <span
                  className="text-xs font-bold text-m3-on-surface truncate"
                  title={fileMeta.name}
                >
                  {fileMeta.name}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  id="imgb64-change-btn"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold bg-m3-surface-lowest dark:bg-m3-surface-low text-m3-on-surface border border-m3-outline-variant/60 hover:bg-m3-surface-high transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                >
                  <span>{label('ui.imgb64_change')}</span>
                </button>

                <button
                  type="button"
                  id="imgb64-clear-btn"
                  onClick={handleClear}
                  aria-label={label('ui.md_clear')}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full text-m3-on-surface-variant bg-m3-surface-lowest dark:bg-m3-surface-low border border-m3-outline-variant/60 hover:text-m3-on-surface hover:bg-m3-surface-high transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                >
                  <Trash2 size={15} aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="rounded-xl p-4 min-h-[200px] flex items-center justify-center bg-m3-surface-lowest dark:bg-m3-surface-low border border-m3-outline-variant/45 bg-[radial-gradient(#c4c6d0_1px,transparent_1px)] dark:bg-[radial-gradient(#44474e_1px,transparent_1px)] [background-size:16px_16px]">
              <img
                src={dataUri}
                alt={fileMeta.name}
                onLoad={(e) => {
                  const img = e.currentTarget;
                  if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                    setDimensions({ width: img.naturalWidth, height: img.naturalHeight });
                  }
                }}
                onError={() => {
                  setErrorMsg(label('ui.imgb64_err_invalid'));
                }}
                className="max-h-[220px] max-w-full object-contain rounded-lg"
              />
            </div>

            {/* Structured Dense Metadata List */}
            <dl className="divide-y divide-m3-outline-variant/40 text-xs sm:text-sm bg-m3-surface-lowest dark:bg-m3-surface-low rounded-xl px-4 border border-m3-outline-variant/35">
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-m3-on-surface-variant font-medium">
                  {label('ui.imgb64_dimensions')}
                </dt>
                <dd className="font-mono tabular-nums font-semibold text-m3-on-surface">
                  {dimensions ? `${dimensions.width} × ${dimensions.height} px` : '—'}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-m3-on-surface-variant font-medium">
                  {label('ui.imgb64_mime')}
                </dt>
                <dd className="font-mono font-semibold text-m3-on-surface truncate">
                  {fileMeta.mime}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-m3-on-surface-variant font-medium">
                  {label('ui.imgb64_file_size')}
                </dt>
                <dd className="font-mono tabular-nums font-semibold text-m3-on-surface">
                  {formatByteSize(fileMeta.size)}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-3">
                <dt className="text-m3-on-surface-variant font-medium">
                  {label('ui.imgb64_output_size')}
                </dt>
                <dd className="font-mono tabular-nums font-semibold text-m3-on-surface">
                  {formatByteSize(rawBase64Bytes)} (+{overheadPct}%)
                </dd>
              </div>
            </dl>
          </section>

          {/* Right Panel: Format Switcher & Encoded String Output */}
          <section className="lg:col-span-7 bg-m3-surface-container rounded-2xl p-4 sm:p-5 space-y-4">
            <div
              role="tablist"
              aria-label="Output format"
              className="flex flex-wrap items-center gap-2 pb-3 border-b border-m3-outline-variant/40"
            >
              {OUTPUT_FORMATS.map((fmt) => {
                const selected = activeFormat === fmt.id;
                return (
                  <button
                    type="button"
                    key={fmt.id}
                    id={`tab-${fmt.id}`}
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveFormat(fmt.id)}
                    className={`min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
                      selected
                        ? 'bg-m3-primary text-m3-on-primary shadow-xs'
                        : 'bg-m3-surface-high text-m3-on-surface-variant hover:text-m3-on-surface'
                    }`}
                  >
                    {selected && <Check size={14} aria-hidden="true" />}
                    <span>{label(fmt.labelKey)}</span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="imgb64-output"
                  className="text-xs font-bold text-m3-on-surface"
                >
                  {label(
                    OUTPUT_FORMATS.find((f) => f.id === activeFormat)?.labelKey ||
                      'ui.imgb64_tab_uri'
                  )}
                </label>
                <span className="text-xs font-mono tabular-nums text-m3-on-surface-variant">
                  {formattedOutput.length.toLocaleString()} {label('ui.b64_chars')}
                </span>
              </div>

              <textarea
                id="imgb64-output"
                value={formattedOutput}
                readOnly
                spellCheck={false}
                className="w-full min-h-[240px] sm:min-h-[300px] rounded-xl p-4 bg-m3-surface-lowest dark:bg-m3-surface-low border border-m3-outline-variant/45 text-m3-on-surface font-mono text-xs sm:text-sm leading-relaxed break-all resize-y focus:outline-none focus:border-m3-primary focus:ring-2 focus:ring-m3-primary/25 transition-all"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                id="imgb64-copy-btn"
                onClick={handleCopy}
                disabled={!formattedOutput}
                className="tool-button-primary min-h-[44px] inline-flex items-center gap-2 text-sm px-5"
              >
                {copied ? (
                  <Check size={16} aria-hidden="true" />
                ) : (
                  <Copy size={16} aria-hidden="true" />
                )}
                <span>{copied ? label('ui.copied') : label('ui.imgb64_copy_output')}</span>
              </button>

              <button
                type="button"
                id="imgb64-download-btn"
                onClick={handleDownloadTxt}
                disabled={!formattedOutput}
                className="tool-button-secondary min-h-[44px] inline-flex items-center gap-2 text-sm px-5"
              >
                <Download size={16} aria-hidden="true" />
                <span>{label('ui.imgb64_download_txt')}</span>
              </button>
            </div>
          </section>
        </div>
      )}

      <PrivacyShieldCard
        t={label}
        descKey="ui.imgb64_privacy_desc"
        decorIcon={FileCode2}
      />
    </div>
  );
}

export default withErrorBoundary(ImageToBase64);
