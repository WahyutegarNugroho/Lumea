import { withErrorBoundary } from '../ui/withErrorBoundary';
import toast from 'react-hot-toast';
import { useState, useCallback, useRef, useEffect } from 'react';
import { Dropzone } from '../ui/Dropzone';
import {
  FileImage,
  FileText,
  Layers,
  ShieldCheck,
  Loader2,
  Download,
  RotateCcw,
  Archive,
  Check,
  Eye,
  X,
} from 'lucide-react';
import { useTranslations } from '../../lib/i18n';
import { useDownload } from '../../lib/hooks/useDownload';
import { loadPdfjs, renderPageToDataUrl, dataUrlToUint8Array } from '../../lib/pdfUtils';
import { zipSync } from 'fflate';

interface Props {
  lang?: string;
}

export interface ConvertedPage {
  pageNumber: number;
  dataUrl: string;
  byteLength: number;
}

type DpiQuality = 'standard' | 'high';

function PdfToJpg({ lang = 'en' }: Props) {
  const t = useTranslations(lang);
  const { download } = useDownload();
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [dpiQuality, setDpiQuality] = useState<DpiQuality>('high');
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0, stage: '' });
  const [results, setResults] = useState<ConvertedPage[]>([]);
  const [zipBlob, setZipBlob] = useState<Blob | null>(null);
  const [previewModalPage, setPreviewModalPage] = useState<ConvertedPage | null>(null);

  const fileBufferRef = useRef<ArrayBuffer | null>(null);

  // Keyboard accessibility: Close preview modal on Escape key
  useEffect(() => {
    if (!previewModalPage) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPreviewModalPage(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [previewModalPage]);

  // Keyboard accessibility: Navigate DPI options via Arrow keys
  const handleDpiKeyDown = (e: React.KeyboardEvent, quality: DpiQuality) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const nextQuality: DpiQuality = quality === 'high' ? 'standard' : 'high';
      setDpiQuality(nextQuality);
      document.getElementById(`dpi-${nextQuality}`)?.focus();
    }
  };

  const handleFiles = useCallback(async (files: File[]) => {
    const selectedFile = files[0];
    if (!selectedFile) return;

    setFile(selectedFile);
    setResults([]);
    setZipBlob(null);
    setPageCount(null);
    setProgress({ current: 0, total: 0, stage: '' });

    try {
      const buffer = await selectedFile.arrayBuffer();
      fileBufferRef.current = buffer;

      // Inspect page count immediately
      const pdfjsLib = await loadPdfjs();
      const pdf = await pdfjsLib.getDocument({
        data: new Uint8Array(buffer.slice(0)),
      }).promise;
      setPageCount(pdf.numPages);
    } catch (err) {
      console.warn('Fast page count pre-inspection fallback:', err);
    }
  }, []);

  const resetAll = () => {
    setFile(null);
    setResults([]);
    setZipBlob(null);
    setPageCount(null);
    setProgress({ current: 0, total: 0, stage: '' });
    setPreviewModalPage(null);
    fileBufferRef.current = null;
  };

  const convertToJpg = async () => {
    if (!file) return;
    setIsProcessing(true);
    setProgress({ current: 0, total: pageCount || 1, stage: t('ui.split_progress') });

    try {
      const pdfjsLib = await loadPdfjs();
      let buffer = fileBufferRef.current;
      if (!buffer) {
        buffer = await file.arrayBuffer();
        fileBufferRef.current = buffer;
      }

      const pdf = await pdfjsLib.getDocument({
        data: new Uint8Array(buffer.slice(0)),
      }).promise;

      const total = pdf.numPages;
      setPageCount(total);
      setProgress({ current: 0, total, stage: t('ui.processing_pages') });

      const scale = dpiQuality === 'high' ? 2.0 : 1.5;
      const converted: ConvertedPage[] = [];
      const zipFiles: Record<string, Uint8Array> = {};
      const safeBase = file.name.replace(/\.[^/.]+$/, '');

      for (let i = 1; i <= total; i++) {
        setProgress({
          current: i,
          total,
          stage: `${t('ui.processing_pages')} (${i}/${total})`,
        });

        const page = await pdf.getPage(i);
        const dataUrl = await renderPageToDataUrl(page, scale, {
          type: 'image/jpeg',
          quality: dpiQuality === 'high' ? 0.9 : 0.82,
        });

        const bytes = dataUrlToUint8Array(dataUrl);
        converted.push({
          pageNumber: i,
          dataUrl,
          byteLength: bytes.byteLength,
        });

        zipFiles[`${safeBase}-page-${i}.jpg`] = bytes;
      }

      setResults(converted);

      // Multi-page: Bundle into ZIP archive
      if (total > 1) {
        setProgress({ current: total, total, stage: t('ui.creating_zip') });
        const zipped = zipSync(zipFiles);
        const zip = new Blob([zipped.buffer as ArrayBuffer], { type: 'application/zip' });
        setZipBlob(zip);

        // Download ZIP file
        download(zip, `${safeBase}-images.zip`);
      } else if (total === 1 && converted.length === 1) {
        // Single page: Directly download single JPG
        download(converted[0].dataUrl, `${safeBase}.jpg`);
      }

      toast.success(t('ui.conversion_success'));
    } catch (error) {
      console.error('PDF to JPG Conversion failed:', error);
      toast.error(t('ui.error_conversion_failed'));
    } finally {
      setIsProcessing(false);
    }
  };

  const downloadSinglePage = (page: ConvertedPage) => {
    const safeBase = file?.name.replace(/\.[^/.]+$/, '') || 'document';
    download(page.dataUrl, `${safeBase}-page-${page.pageNumber}.jpg`);
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  // State 1: Dropzone
  if (!file) {
    return <Dropzone onFilesSelected={handleFiles} accept="application/pdf" lang={lang} />;
  }

  // State 2: Conversion Success Results View
  if (results.length > 0) {
    const isMultiPage = results.length > 1;
    const safeBase = file.name.replace(/\.[^/.]+$/, '');

    return (
      <div className="space-y-8">
        {/* Top Summary Banner */}
        <div className="bg-m3-surface-low dark:bg-m3-surface-high border border-m3-outline-variant/30 rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row items-center justify-between gap-6 shadow-xs">
          <div className="flex items-center gap-4 text-center md:text-left">
            <div className="w-14 h-14 sm:w-16 sm:h-16 bg-m3-primary-container text-m3-on-primary-container rounded-2xl flex items-center justify-center shrink-0 shadow-2xs">
              <FileImage size={32} />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap justify-center md:justify-start">
                <span className="px-3 py-0.5 rounded-full bg-m3-tertiary-container text-m3-on-tertiary-container text-[11px] font-bold uppercase tracking-wider">
                  {t('ui.success')}
                </span>
                <span className="text-xs font-semibold text-m3-on-surface-variant">
                  {results.length} {t('ui.pages_converted')}
                </span>
              </div>
              <h3 className="text-lg sm:text-xl font-bold font-outfit text-m3-on-surface truncate max-w-sm sm:max-w-md">
                {file.name}
              </h3>
            </div>
          </div>

          {/* Action CTAs */}
          <div className="flex flex-col sm:flex-row items-center gap-3 w-full md:w-auto">
            {isMultiPage && zipBlob ? (
              <button
                type="button"
                onClick={() => download(zipBlob, `${safeBase}-images.zip`)}
                className="tool-button-primary min-h-[46px] w-full sm:w-auto px-6 py-2.5 flex items-center justify-center gap-2 text-sm font-bold shadow-xs hover:shadow-sm"
              >
                <Archive size={18} />
                <span>{t('ui.download_all_zip')}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => downloadSinglePage(results[0])}
                className="tool-button-primary min-h-[46px] w-full sm:w-auto px-6 py-2.5 flex items-center justify-center gap-2 text-sm font-bold shadow-xs hover:shadow-sm"
              >
                <Download size={18} />
                <span>{t('ui.download_jpg')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={resetAll}
              className="tool-button-secondary min-h-[46px] w-full sm:w-auto px-5 py-2.5 flex items-center justify-center gap-2 text-xs sm:text-sm font-semibold"
            >
              <RotateCcw size={16} />
              <span>{t('ui.convert_another_pdf')}</span>
            </button>
          </div>
        </div>

        {/* Responsive Gallery Grid */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-base font-bold font-outfit text-m3-on-surface flex items-center gap-2">
              <Layers size={18} className="text-m3-primary" />
              <span>{t('ui.preview_image')}</span>
            </h4>
            <span className="text-xs font-mono text-m3-on-surface-variant tabular-nums">
              {results.length} {t('ui.pages_count')}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
            {results.map((page) => (
              <div
                key={page.pageNumber}
                className="group bg-m3-surface-low dark:bg-m3-surface-high border border-m3-outline-variant/30 rounded-2xl p-3 flex flex-col justify-between transition-all hover:border-m3-primary/40 hover:shadow-sm"
              >
                {/* Thumbnail Container */}
                <div
                  onClick={() => setPreviewModalPage(page)}
                  className="relative aspect-[3/4] w-full bg-m3-surface-container rounded-xl overflow-hidden cursor-pointer flex items-center justify-center border border-m3-outline-variant/15"
                  title={`${t('ui.preview_image')} - ${t('ui.page')} ${page.pageNumber}`}
                >
                  <img
                    src={page.dataUrl}
                    alt={`${t('ui.page')} ${page.pageNumber}`}
                    className="w-full h-full object-contain p-1.5 transition-transform duration-200 group-hover:scale-[1.02]"
                    loading="lazy"
                  />
                  <div className="absolute inset-x-0 bottom-2 lg:inset-0 lg:bottom-0 lg:bg-m3-scrim/30 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                    <span className="px-3 py-1 rounded-full bg-m3-surface text-m3-on-surface text-xs font-semibold shadow-xs flex items-center gap-1.5">
                      <Eye size={13} />
                      {t('ui.preview_image')}
                    </span>
                  </div>
                </div>

                {/* Footer Controls */}
                <div className="pt-3 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-bold text-m3-on-surface font-outfit">
                      {t('ui.page')} {page.pageNumber}
                    </p>
                    <p className="text-[11px] font-mono tabular-nums text-m3-on-surface-variant">
                      {formatFileSize(page.byteLength)}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => downloadSinglePage(page)}
                    aria-label={`${t('ui.download_page')} ${page.pageNumber}`}
                    className="tool-button-tonal min-w-[44px] min-h-[44px] p-2.5 rounded-xl flex items-center justify-center text-m3-on-secondary-container hover:bg-m3-primary hover:text-m3-on-primary transition-colors cursor-pointer"
                    title={t('ui.download_page')}
                  >
                    <Download size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Modal Fullscreen Preview */}
        {previewModalPage && (
          <div
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
            onClick={() => setPreviewModalPage(null)}
          >
            <div
              className="bg-m3-surface rounded-3xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-m3-outline-variant/40 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-4 border-b border-m3-outline-variant/30 flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-m3-on-surface font-outfit text-base">
                    {t('ui.page')} {previewModalPage.pageNumber}
                  </h4>
                  <p className="text-xs text-m3-on-surface-variant font-mono">
                    {formatFileSize(previewModalPage.byteLength)} · JPG
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadSinglePage(previewModalPage)}
                    className="tool-button-primary px-3.5 py-1.5 text-xs font-bold flex items-center gap-1.5"
                  >
                    <Download size={14} />
                    <span>{t('ui.download')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewModalPage(null)}
                    aria-label={t('ui.close')}
                    className="p-2 rounded-full hover:bg-m3-surface-container text-m3-on-surface-variant hover:text-m3-on-surface transition-colors cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-auto p-4 sm:p-6 flex items-center justify-center bg-m3-surface-container/30 min-h-[300px]">
                <img
                  src={previewModalPage.dataUrl}
                  alt={`${t('ui.page')} ${previewModalPage.pageNumber}`}
                  className="max-w-full max-h-[70vh] object-contain rounded-lg shadow-sm"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // State 3: Ready to Convert / Processing Area
  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-[1fr,360px] gap-6">
        {/* Workspace Display Area */}
        <div className="bg-m3-surface-low dark:bg-m3-surface-high border border-m3-outline-variant/30 rounded-3xl p-6 sm:p-8 flex flex-col items-center justify-center relative overflow-hidden min-h-[280px] sm:min-h-[360px]">
          <div className="flex flex-col items-center gap-4 max-w-sm w-full text-center">
            <div className="w-16 h-16 sm:w-20 sm:h-20 bg-m3-primary-container text-m3-on-primary-container rounded-3xl flex items-center justify-center shadow-xs">
              <FileText size={36} className="sm:w-10 sm:h-10" />
            </div>

            <div className="space-y-1 w-full">
              <h4
                title={file.name}
                className="font-bold text-m3-on-surface truncate max-w-[280px] sm:max-w-xs mx-auto text-base sm:text-lg cursor-default font-outfit"
              >
                {file.name}
              </h4>
              <div className="flex items-center justify-center gap-2 text-xs font-mono text-m3-on-surface-variant font-medium">
                <span>{(file.size / 1024 / 1024).toFixed(2)} MB</span>
                {pageCount !== null && (
                  <>
                    <span>·</span>
                    <span className="font-semibold text-m3-primary">
                      {pageCount} {t('ui.pages_count')}
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="w-full pt-4 border-t border-m3-outline-variant/30">
              <div className="p-3 bg-m3-surface-container/40 rounded-2xl border border-m3-outline-variant/20 text-xs text-m3-on-surface-variant flex items-center justify-center gap-2">
                <FileImage size={16} className="text-m3-primary shrink-0" />
                <span>
                  {pageCount && pageCount > 1
                    ? `${pageCount} ${t('ui.pages_count')} -> ${t('ui.zip_archive')} & JPG`
                    : `1 ${t('ui.page')} -> 1 JPG`}
                </span>
              </div>
            </div>
          </div>

          {/* Processing Overlay */}
          {isProcessing && (
            <div className="absolute inset-0 bg-m3-surface/95 flex flex-col items-center justify-center gap-4 z-10 p-6">
              <Loader2 size={38} className="text-m3-primary animate-spin" />
              <div className="text-center space-y-2 max-w-xs w-full">
                <p className="font-bold text-m3-on-surface text-base font-outfit">
                  {progress.stage || t('ui.processing')}
                </p>
                <div className="w-full h-2 bg-m3-surface-container-highest rounded-full overflow-hidden">
                  <div
                    className="h-full bg-m3-primary rounded-full transition-all duration-300 ease-out"
                    style={{
                      width: `${
                        progress.total > 0
                          ? Math.round((progress.current / progress.total) * 100)
                          : 10
                      }%`,
                    }}
                  />
                </div>
                <p className="text-xs font-mono tabular-nums text-m3-primary font-bold">
                  {progress.current} / {progress.total}{' '}
                  {progress.total > 0
                    ? `(${Math.round((progress.current / progress.total) * 100)}%)`
                    : ''}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Controls Area */}
        <div className="space-y-4">
          <div className="bg-m3-surface-container border border-m3-outline-variant/30 rounded-3xl p-6 space-y-5">
            <div className="space-y-1.5">
              <h3 className="text-base sm:text-lg font-bold text-m3-on-surface font-outfit flex items-center gap-2">
                <Layers className="text-m3-primary" size={19} />
                <span>{t('tool.pdf-to-jpg.title')}</span>
              </h3>
              <p className="text-m3-on-surface-variant text-xs leading-relaxed font-normal">
                {t('tool.pdf-to-jpg.desc')}
              </p>
            </div>

            {/* DPI / Image Quality Selector */}
            <div className="space-y-2">
              <label
                id="image-quality-label"
                className="text-xs font-bold uppercase tracking-wider text-m3-on-surface-variant block"
              >
                {t('ui.image_quality')}
              </label>

              <div
                role="radiogroup"
                aria-labelledby="image-quality-label"
                className="grid grid-cols-1 gap-2"
              >
                <button
                  type="button"
                  id="dpi-high"
                  role="radio"
                  aria-checked={dpiQuality === 'high'}
                  tabIndex={dpiQuality === 'high' ? 0 : -1}
                  onKeyDown={(e) => handleDpiKeyDown(e, 'high')}
                  onClick={() => setDpiQuality('high')}
                  className={`min-h-[48px] py-2.5 px-4 rounded-2xl text-sm font-semibold transition-all duration-150 flex items-center justify-between cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary border ${
                    dpiQuality === 'high'
                      ? 'bg-m3-secondary-container text-m3-on-secondary-container border-m3-secondary/40 shadow-xs'
                      : 'bg-m3-surface-low text-m3-on-surface hover:bg-m3-surface-high border-transparent'
                  }`}
                >
                  <div className="flex flex-col text-left">
                    <span className="font-bold text-xs sm:text-sm">{t('ui.dpi_high')}</span>
                    <span className="text-[11px] opacity-80">{t('guide.pdf-to-jpg.f2_d')}</span>
                  </div>
                  {dpiQuality === 'high' && <Check size={16} className="text-m3-primary shrink-0" />}
                </button>

                <button
                  type="button"
                  id="dpi-standard"
                  role="radio"
                  aria-checked={dpiQuality === 'standard'}
                  tabIndex={dpiQuality === 'standard' ? 0 : -1}
                  onKeyDown={(e) => handleDpiKeyDown(e, 'standard')}
                  onClick={() => setDpiQuality('standard')}
                  className={`min-h-[48px] py-2.5 px-4 rounded-2xl text-sm font-semibold transition-all duration-150 flex items-center justify-between cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary border ${
                    dpiQuality === 'standard'
                      ? 'bg-m3-secondary-container text-m3-on-secondary-container border-m3-secondary/40 shadow-xs'
                      : 'bg-m3-surface-low text-m3-on-surface hover:bg-m3-surface-high border-transparent'
                  }`}
                >
                  <div className="flex flex-col text-left">
                    <span className="font-bold text-xs sm:text-sm">{t('ui.dpi_standard')}</span>
                    <span className="text-[11px] opacity-80">{t('ui.low_hint')}</span>
                  </div>
                  {dpiQuality === 'standard' && <Check size={16} className="text-m3-primary shrink-0" />}
                </button>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="pt-3 border-t border-m3-outline-variant/30 space-y-2.5">
              <button
                type="button"
                onClick={convertToJpg}
                disabled={isProcessing}
                className="w-full min-h-[46px] tool-button-primary py-3 flex items-center justify-center gap-2 text-sm font-bold shadow-xs hover:shadow-sm"
              >
                {isProcessing ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <FileImage size={18} />
                )}
                <span>{t('ui.convert_to_jpg')}</span>
              </button>

              <button
                type="button"
                onClick={resetAll}
                disabled={isProcessing}
                className="w-full min-h-[42px] tool-button-secondary py-2 flex items-center justify-center gap-2 text-xs font-semibold"
              >
                <RotateCcw size={14} />
                <span>{t('ui.change_pdf')}</span>
              </button>
            </div>
          </div>

          {/* Privacy Badge */}
          <div className="flex items-center gap-2 px-3 text-m3-on-surface-variant">
            <ShieldCheck size={16} className="text-m3-tertiary shrink-0" />
            <span className="text-xs font-semibold">{t('ui.client_side')}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default withErrorBoundary(PdfToJpg);
