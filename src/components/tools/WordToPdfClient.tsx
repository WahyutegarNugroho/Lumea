import { withErrorBoundary } from '../ui/withErrorBoundary';
import { PrivacyShieldCard } from '../ui/PrivacyShieldCard';
import toast from 'react-hot-toast';
import { useState, useRef, useEffect } from 'react';
import { Dropzone } from '../ui/Dropzone';
import { 
  FileText, Download, RotateCcw, ZoomIn, ZoomOut, Maximize2,
  Settings2, AlignLeft, FileSpreadsheet, Image as ImageIcon,
  Hash, Shield, ExternalLink, AlertCircle, Printer, Sparkles, Eye, Cpu
} from 'lucide-react';
import { useTranslations } from '../../lib/i18n';
import { useDownload } from '../../lib/hooks/useDownload';
import { convertDocxWithLibreOfficeWasm } from '../../lib/libreOfficeWasm';
import { loadPdfjs, renderPageToDataUrl } from '../../lib/pdfUtils';
import {
  parseDocxToHtml,
  calculateDocumentStats,
  renderDocxToContainer,
  renderDocxPagesToPdfBlob,
  renderDocxToPdfBlob,
  printDocxVector,
  type PageFormat,
  type PageOrientation,
  type PageMargin,
  type FontFamily,
  type FontSizeScale,
  type DocumentStats,
  type ConversionOptions,
  DEFAULT_CONVERSION_OPTIONS
} from '../../lib/docxToPdf';

interface Props {
  lang?: string;
}

function WordToPdf({ lang = 'en' }: Props) {
  const t = useTranslations(lang);
  const { download } = useDownload();

  interface UploadErrorInfo {
    title: string;
    description: string;
    fileName: string;
    isLegacyDoc?: boolean;
    details?: string;
  }

  // Document state
  const [file, setFile] = useState<File | null>(null);
  const [fileBuffer, setFileBuffer] = useState<ArrayBuffer | null>(null);
  const [htmlContent, setHtmlContent] = useState<string>('');
  const [stats, setStats] = useState<DocumentStats | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [renderingDocx, setRenderingDocx] = useState<boolean>(false);
  const [converting, setConverting] = useState<boolean>(false);
  const [convertProgress, setConvertProgress] = useState<number>(0);
  const [libreOfficeLoading, setLibreOfficeLoading] = useState<boolean>(false);
  const [libreOfficePercent, setLibreOfficePercent] = useState<number>(0);
  const [libreOfficeStage, setLibreOfficeStage] = useState<string>('');
  const [libreOfficePdfBytes, setLibreOfficePdfBytes] = useState<Uint8Array | null>(null);
  const [libreOfficePageImages, setLibreOfficePageImages] = useState<string[]>([]);
  const [, setHasComplexShapes] = useState<boolean>(false);
  const [isLegacyDoc, setIsLegacyDoc] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<UploadErrorInfo | null>(null);
  const [viewMode, setViewMode] = useState<'high-fidelity' | 'simplified'>('high-fidelity');
  const [mobileTab, setMobileTab] = useState<'preview' | 'settings'>('preview');

  // Conversion options
  const [options, setOptions] = useState<ConversionOptions>(DEFAULT_CONVERSION_OPTIONS);
  const [zoom, setZoom] = useState<number>(100);
  const [isFitToWidth, setIsFitToWidth] = useState<boolean>(true);
  const [containerWidth, setContainerWidth] = useState<number>(0);

  // Preview container refs
  const paperRef = useRef<HTMLDivElement | null>(null);
  const previewWrapperRef = useRef<HTMLDivElement | null>(null);

  // Dynamic responsive auto-fit calculation to grid
  const naturalDocWidth = options.orientation === 'landscape' ? 1123 : 794;
  const availablePreviewWidth = Math.max(280, containerWidth - 48);
  const autoFitPercent = Math.min(100, Math.max(30, Math.floor((availablePreviewWidth / naturalDocWidth) * 100)));
  const effectiveZoom = isFitToWidth ? autoFitPercent : zoom;

  // Helper to render LibreOffice PDF bytes into crisp preview page images
  const renderPdfBytesToPreviewPages = async (pdfBytes: Uint8Array): Promise<string[]> => {
    const pdfjsLib = await loadPdfjs();
    const copyBytes = new Uint8Array(pdfBytes.byteLength);
    copyBytes.set(pdfBytes);
    const pdfDoc = await pdfjsLib.getDocument({ data: copyBytes }).promise;
    const urls: string[] = [];
    for (let i = 1; i <= pdfDoc.numPages; i++) {
      const page = await pdfDoc.getPage(i);
      const dataUrl = await renderPageToDataUrl(page, 2, { type: 'image/jpeg', quality: 0.92 });
      urls.push(dataUrl);
    }
    return urls;
  };

  // Observe preview container width to automatically adapt fit scale
  useEffect(() => {
    const el = previewWrapperRef.current;
    if (!el) return;
    const updateWidth = () => {
      if (el) setContainerWidth(el.clientWidth);
    };
    updateWidth();
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerWidth(entry.contentRect.width);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [file]);

  // Render high-fidelity docx pages when in high-fidelity mode
  useEffect(() => {
    let active = true;
    if (fileBuffer && paperRef.current && viewMode === 'high-fidelity' && !isLegacyDoc) {
      setRenderingDocx(true);
      renderDocxToContainer(fileBuffer, paperRef.current)
        .then(async (docStats) => {
          if (!active) return;
          setHasComplexShapes(Boolean(docStats.hasComplexShapes));
          setStats({
            wordCount: docStats.wordCount,
            characterCount: docStats.characterCount,
            paragraphCount: Math.max(1, docStats.tableCount + docStats.imageCount),
            tableCount: docStats.tableCount,
            imageCount: docStats.imageCount,
            estimatedPages: docStats.pageCount
          });
        })
        .catch((err) => {
          console.warn('High fidelity renderer error, falling back to simplified text mode:', err);
          if (active) {
            setViewMode('simplified');
          }
        })
        .finally(() => {
          if (active) setRenderingDocx(false);
        });
    }
    return () => {
      active = false;
    };
  }, [fileBuffer, viewMode, isLegacyDoc, file?.name]);

  const handleFileSelect = async (files: File[]) => {
    if (!files || files.length === 0) return;
    const selected = files[0];
    setUploadError(null);

    const lowerName = selected.name.toLowerCase();
    const ext = lowerName.split('.').pop() || '';

    // Legacy Word 97-2003 .doc check - Now supported via LibreOffice WASM!
    if (ext === 'doc' || selected.type === 'application/msword') {
      setLoading(true);
      try {
        const buffer = await selected.arrayBuffer();
        setFile(selected);
        setFileBuffer(buffer);
        setIsLegacyDoc(true);
        setViewMode('high-fidelity');
        setStats({
          wordCount: 0,
          characterCount: 0,
          paragraphCount: 0,
          tableCount: 0,
          imageCount: 0,
          estimatedPages: 1
        });
        toast.success(
          lang === 'id' 
            ? 'Berkas .doc lama terdeteksi. Siap dikonversi dengan Mesin LibreOffice!' 
            : 'Older .doc file detected. Ready to convert with LibreOffice Engine!'
        );
      } catch (err) {
        console.error('Failed to read .doc buffer:', err);
      } finally {
        setLoading(false);
      }
      return;
    }

    // Validate docx extension or MIME
    const isDocx = ext === 'docx' || 
      selected.type.includes('wordprocessingml') || 
      selected.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

    if (!isDocx) {
      const errInfo: UploadErrorInfo = {
        title: lang === 'id' ? 'Bukan Dokumen Word (.docx)' : (lang === 'es' ? 'No es un documento .docx' : 'Not a .docx Document'),
        description: t('word_to_pdf.error_invalid_docx'),
        fileName: selected.name
      };
      setUploadError(errInfo);
      toast.error(t('word_to_pdf.error_invalid_docx'));
      return;
    }

    setLoading(true);
    try {
      const buffer = await selected.arrayBuffer();
      // Primary parsing for fallback text
      const { html } = await parseDocxToHtml(buffer);
      const docStats = calculateDocumentStats(html);

      setFile(selected);
      setFileBuffer(buffer);
      setHtmlContent(html);
      setStats(docStats);
      setLibreOfficePdfBytes(null);
      setLibreOfficePageImages([]);
      setHasComplexShapes(false);
      setViewMode('high-fidelity');
      setOptions(DEFAULT_CONVERSION_OPTIONS);
      setZoom(100);
      setIsFitToWidth(true);
      setUploadError(null);
      toast.success(selected.name);
    } catch (err: unknown) {
      console.error('Failed to parse docx:', err);
      const errMsg = (err as { message?: string })?.message;
      if (errMsg === 'LEGACY_DOC_FORMAT') {
        const errInfo: UploadErrorInfo = {
          title: lang === 'id' ? 'Berkas Berformat .doc Lama Terdeteksi' : (lang === 'es' ? 'Archivo .doc Antiguo Detectado' : 'Older .doc File Detected'),
          description: t('word_to_pdf.error_legacy_doc'),
          fileName: selected.name,
          isLegacyDoc: true
        };
        setUploadError(errInfo);
        toast.error(t('word_to_pdf.error_legacy_doc'));
      } else if (errMsg === 'INVALID_DOCX_FILE') {
        const errInfo: UploadErrorInfo = {
          title: lang === 'id' ? 'Format .docx Tidak Valid / Berkas Rusak' : (lang === 'es' ? 'Formato .docx no válido / Archivo dañado' : 'Invalid .docx / Corrupted File'),
          description: t('word_to_pdf.error_invalid_docx'),
          fileName: selected.name
        };
        setUploadError(errInfo);
        toast.error(t('word_to_pdf.error_invalid_docx'));
      } else {
        const errInfo: UploadErrorInfo = {
          title: lang === 'id' ? 'Gagal Membaca Dokumen Word' : (lang === 'es' ? 'Error al leer el documento Word' : 'Failed to Read Word Document'),
          description: t('word_to_pdf.error_reading'),
          fileName: selected.name,
          details: errMsg
        };
        setUploadError(errInfo);
        toast.error(errMsg ? `${t('word_to_pdf.error_reading')} (${errMsg})` : t('word_to_pdf.error_reading'));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setFile(null);
    setFileBuffer(null);
    setHtmlContent('');
    setStats(null);
    setOptions(DEFAULT_CONVERSION_OPTIONS);
    setConverting(false);
    setConvertProgress(0);
    setLibreOfficeLoading(false);
    setLibreOfficePercent(0);
    setLibreOfficeStage('');
    setLibreOfficePdfBytes(null);
    setLibreOfficePageImages([]);
    setHasComplexShapes(false);
    setIsLegacyDoc(false);
    setViewMode('high-fidelity');
    setZoom(100);
    setIsFitToWidth(true);
    if (paperRef.current) paperRef.current.innerHTML = '';
  };

  const handleConvertLibreOffice = async () => {
    if (!file || libreOfficeLoading) return;

    const originalName = file.name.replace(/\.[^/.]+$/, '');
    const downloadName = `${originalName}.pdf`;

    // If already converted with LibreOffice WASM for this file, download directly
    if (libreOfficePdfBytes) {
      const pdfBlob = new Blob([new Uint8Array(libreOfficePdfBytes)], { type: 'application/pdf' });
      download(pdfBlob, downloadName);
      toast.success(
        lang === 'id'
          ? 'Vector PDF LibreOffice siap digunakan!'
          : 'LibreOffice Vector PDF is ready!'
      );
      return;
    }

    setLibreOfficeLoading(true);
    setLibreOfficePercent(0);
    setLibreOfficeStage(lang === 'id' ? 'Menyiapkan modul LibreOffice WASM...' : 'Preparing LibreOffice WASM...');

    try {
      const buffer = fileBuffer || (await file.arrayBuffer());

      const pdfBytes = await convertDocxWithLibreOfficeWasm(
        buffer,
        file.name,
        (progress) => {
          setLibreOfficePercent(progress.percent);
          if (progress.stage === 'downloading') {
            setLibreOfficeStage(
              lang === 'id'
                ? `Mengunduh modul Office (${progress.percent}%) - hanya 1x...`
                : `Downloading Office engine (${progress.percent}%) - once only...`
            );
          } else if (progress.stage === 'initializing') {
            setLibreOfficeStage(
              lang === 'id'
                ? `Memuat mesin LibreOffice WASM (${progress.percent}%)...`
                : `Initializing LibreOffice WASM (${progress.percent}%)...`
            );
          } else if (progress.stage === 'converting') {
            setLibreOfficeStage(
              lang === 'id'
                ? `Mengonversi dokumen Word ke PDF (${progress.percent}%)...`
                : `Converting Word document to PDF (${progress.percent}%)...`
            );
          } else if (progress.stage === 'done') {
            setLibreOfficeStage(
              lang === 'id' ? 'Selesai! Memperbarui pratinjau & mengunduh PDF...' : 'Done! Updating preview & downloading PDF...'
            );
          }
        }
      );

      setLibreOfficePdfBytes(pdfBytes);

      try {
        const pageUrls = await renderPdfBytesToPreviewPages(pdfBytes);
        setLibreOfficePageImages(pageUrls);
        setStats((prev) => (prev ? { ...prev, estimatedPages: pageUrls.length } : prev));
      } catch (previewErr) {
        console.warn('Could not render PDF preview pages:', previewErr);
      }

      const pdfBlob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
      download(pdfBlob, downloadName);
      toast.success(
        lang === 'id'
          ? 'Konversi LibreOffice berhasil! Pratinjau & Vector PDF siap.'
          : 'LibreOffice conversion successful! Preview & Vector PDF ready.'
      );
    } catch (err) {
      console.error('LibreOffice conversion error:', err);
      const msg = (err as { message?: string })?.message;
      toast.error(
        lang === 'id'
          ? `Gagal konversi LibreOffice: ${msg || 'Kesalahan mesin WASM'}`
          : `LibreOffice conversion failed: ${msg || 'WASM engine error'}`
      );
    } finally {
      setLibreOfficeLoading(false);
      setLibreOfficePercent(0);
      setLibreOfficeStage('');
    }
  };

  const handleConvertAndDownload = async () => {
    if (!file || converting) return;

    const originalName = file.name.replace(/\.[^/.]+$/, '');
    const downloadName = `${originalName}.pdf`;

    if (viewMode === 'high-fidelity' && isLegacyDoc && libreOfficePdfBytes) {
      const pdfBlob = new Blob([new Uint8Array(libreOfficePdfBytes)], { type: 'application/pdf' });
      download(pdfBlob, downloadName);
      toast.success(t('word_to_pdf.success'));
      return;
    }

    if (!paperRef.current) return;

    setConverting(true);
    setConvertProgress(10);

    try {
      let pdfBlob: Blob;
      if (viewMode === 'high-fidelity') {
        pdfBlob = await renderDocxPagesToPdfBlob(paperRef.current, options, (pct) => {
          setConvertProgress(pct);
        });
      } else {
        pdfBlob = await renderDocxToPdfBlob(paperRef.current, options, (pct) => {
          setConvertProgress(pct);
        });
      }

      download(pdfBlob, downloadName);
      toast.success(t('word_to_pdf.success'));
    } catch (err) {
      console.error('PDF conversion failed:', err);
      const msg = (err as { message?: string })?.message;
      toast.error(msg ? `${t('word_to_pdf.error_converting')} (${msg})` : t('word_to_pdf.error_converting'));
    } finally {
      setConverting(false);
      setConvertProgress(0);
    }
  };

  const handlePrintVector = () => {
    if (!file) return;
    const originalName = file.name.replace(/\.[^/.]+$/, '');
    if (viewMode === 'high-fidelity' && isLegacyDoc && libreOfficePdfBytes) {
      const pdfBlob = new Blob([new Uint8Array(libreOfficePdfBytes)], { type: 'application/pdf' });
      download(pdfBlob, `${originalName}.pdf`);
      toast.success(t('word_to_pdf.success'));
      return;
    }
    if (!paperRef.current) return;
    printDocxVector(paperRef.current, originalName);
  };

  // Font family CSS mapping
  const getFontFamilyClass = (family: FontFamily) => {
    switch (family) {
      case 'serif':
        return 'font-serif';
      case 'mono':
        return 'font-mono';
      case 'sans':
      default:
        return 'font-sans';
    }
  };

  // Font size scale class
  const getFontSizeClass = (scale: FontSizeScale) => {
    switch (scale) {
      case 'compact':
        return 'text-[12px] leading-relaxed';
      case 'large':
        return 'text-[16px] leading-relaxed';
      case 'normal':
      default:
        return 'text-[14px] leading-relaxed';
    }
  };

  // Margin padding in preview
  const getMarginPadding = (margin: PageMargin) => {
    switch (margin) {
      case 'narrow':
        return 'p-6';
      case 'wide':
        return 'p-12';
      case 'normal':
      default:
        return 'p-8';
    }
  };

  // Aspect ratio styling for paper preview
  const getPaperDimensionsStyle = (format: PageFormat, orientation: PageOrientation) => {
    let ratio = 'aspect-[210/297]'; // default A4 portrait
    let maxWidth = 'max-w-[720px]';

    if (format === 'letter') {
      ratio = orientation === 'landscape' ? 'aspect-[279/216]' : 'aspect-[216/279]';
      maxWidth = orientation === 'landscape' ? 'max-w-[850px]' : 'max-w-[700px]';
    } else if (format === 'legal') {
      ratio = orientation === 'landscape' ? 'aspect-[356/216]' : 'aspect-[216/356]';
      maxWidth = orientation === 'landscape' ? 'max-w-[920px]' : 'max-w-[680px]';
    } else {
      // A4
      ratio = orientation === 'landscape' ? 'aspect-[297/210]' : 'aspect-[210/297]';
      maxWidth = orientation === 'landscape' ? 'max-w-[860px]' : 'max-w-[700px]';
    }

    return { ratio, maxWidth };
  };

  const { ratio: paperRatioClass, maxWidth: paperMaxWidthClass } = getPaperDimensionsStyle(
    options.format, 
    options.orientation
  );

  return (
    <div className="space-y-8">
      {!file ? (
        <div className="space-y-6">
          <Dropzone
            onFilesSelected={handleFileSelect}
            accept=".docx,.doc,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword"
            multiple={false}
            lang={lang}
          />
          {loading && (
            <div className="flex items-center justify-center gap-2 text-sm text-m3-on-surface-variant py-2">
              <div className="w-4 h-4 border-2 border-m3-primary/40 border-t-m3-primary rounded-full animate-spin" />
              <span>{t('ui.processing')}</span>
            </div>
          )}

          {uploadError && (
            <div className="bg-m3-error-container text-m3-on-error-container rounded-[28px] p-5 space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-2xl bg-m3-error/15 text-m3-error flex items-center justify-center shrink-0">
                  <AlertCircle size={20} />
                </div>
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="font-bold text-sm">
                      {uploadError.title}
                    </h4>
                    <span className="px-2.5 py-0.5 rounded-full bg-m3-error/15 font-mono text-[11px] truncate max-w-[240px]">
                      {uploadError.fileName}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed opacity-90">
                    {uploadError.description}
                  </p>
                  {uploadError.details && (
                    <p className="text-[11px] font-mono bg-m3-surface/50 p-2.5 rounded-2xl">
                      Detail teknis: {uploadError.details}
                    </p>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-m3-error/20 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="opacity-90">
                  {lang === 'id' 
                    ? 'Butuh konversi segera tanpa mengubah berkas?'
                    : (lang === 'es' ? '¿Necesita convertir de inmediato?' : 'Need to convert immediately?')}
                </span>
                <a
                  href="https://www.ilovepdf.com/word_to_pdf"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-1.5 rounded-full bg-m3-error text-m3-on-error font-bold flex items-center gap-1.5 transition-all hover:brightness-95 cursor-pointer shrink-0"
                >
                  <span>{t('word_to_pdf.open_external_fallback')}</span>
                  <ExternalLink size={13} />
                </a>
              </div>
            </div>
          )}
          <PrivacyShieldCard t={t} descKey="ui.word_to_pdf_privacy_desc" decorIcon={FileText} />
          <div className="bg-m3-surface-container rounded-[24px] p-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-m3-on-surface-variant">
            <div className="flex items-center gap-2">
              <ExternalLink size={15} className="text-m3-primary shrink-0" />
              <span>{t('word_to_pdf.legacy_doc_hint')}</span>
            </div>
            <a
              href="https://www.ilovepdf.com/word_to_pdf"
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-m3-primary hover:underline flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <span>{t('word_to_pdf.open_external_fallback')}</span>
              <ExternalLink size={12} />
            </a>
          </div>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Top Workbench Action Bar */}
          <div className="bg-m3-surface-container rounded-[28px] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-m3-primary-container flex items-center justify-center shrink-0 text-m3-on-primary-container">
                <FileText size={20} />
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-m3-on-surface text-sm sm:text-base truncate">
                  {file.name}
                </h3>
                <p className="text-xs text-m3-on-surface-variant">
                  {(file.size / 1024).toFixed(1)} KB • {stats?.wordCount || 0} {t('word_to_pdf.stats_words')} • ~{stats?.estimatedPages || 1} {t('word_to_pdf.stats_est_pages')}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap justify-end">
              <button
                type="button"
                onClick={handleReset}
                disabled={converting || renderingDocx || libreOfficeLoading}
                className="tool-button-secondary min-h-[44px] px-4 py-2 text-xs font-semibold"
              >
                <RotateCcw size={14} />
                <span>{t('word_to_pdf.reset')}</span>
              </button>

              <button
                type="button"
                onClick={handleConvertLibreOffice}
                disabled={converting || renderingDocx || libreOfficeLoading}
                className="min-h-[44px] px-4 py-2 text-xs font-bold rounded-full bg-m3-tertiary-container text-m3-on-tertiary-container hover:brightness-95 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                title={t('word_to_pdf.engine_libreoffice_desc')}
              >
                <Cpu size={15} />
                <span>
                  {libreOfficeLoading
                    ? `${lang === 'id' ? 'Memproses' : 'Processing'} ${libreOfficePercent}%`
                    : t('word_to_pdf.engine_libreoffice')}
                </span>
                <span className="bg-m3-on-tertiary-container/12 text-m3-on-tertiary-container text-[10px] px-2 py-0.5 rounded-full font-bold">
                  {t('word_to_pdf.engine_libreoffice_badge')}
                </span>
              </button>

              {!isLegacyDoc && (
                <>
                  <button
                    type="button"
                    onClick={handlePrintVector}
                    disabled={converting || renderingDocx || libreOfficeLoading}
                    className="tool-button-tonal min-h-[44px] px-4 py-2 text-xs font-semibold"
                    title={t('word_to_pdf.print_vector_desc')}
                  >
                    <Printer size={15} />
                    <span>{t('word_to_pdf.print_vector')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleConvertAndDownload}
                    disabled={converting || renderingDocx || libreOfficeLoading}
                    className="tool-button-primary min-h-[44px] px-4 py-2 text-xs font-bold"
                  >
                    <Download size={14} />
                    <span>
                      {converting 
                        ? `${t('word_to_pdf.converting')} ${convertProgress}%`
                        : t('word_to_pdf.download_instant')}
                    </span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* LibreOffice WASM Converting progress banner with live progress bar */}
          {libreOfficeLoading && (
            <div className="p-4 rounded-[24px] bg-m3-tertiary-container text-m3-on-tertiary-container text-xs space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin shrink-0" />
                  <p className="font-bold text-sm truncate">
                    {t('word_to_pdf.processing_libreoffice')}
                  </p>
                </div>
                <span className="font-mono font-bold text-xs shrink-0">
                  {libreOfficePercent}%
                </span>
              </div>
              <p className="opacity-85 text-xs truncate">
                {libreOfficeStage || t('word_to_pdf.preparing_doc')}
              </p>
              <div className="w-full bg-m3-surface/60 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-m3-tertiary h-full transition-all duration-300 ease-out rounded-full"
                  style={{ width: `${Math.max(4, Math.min(100, libreOfficePercent))}%` }}
                />
              </div>
            </div>
          )}

          {/* Recommendation Banner for Multi-Page / Complex Documents */}
          {viewMode === 'high-fidelity' && !isLegacyDoc && (
            (stats && (stats.wordCount > 10000 || stats.estimatedPages > 35)) ? (
              <div className="p-4 rounded-[24px] bg-m3-primary-container text-m3-on-primary-container text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Printer size={16} className="shrink-0" />
                  <span className="leading-relaxed">
                    {t('word_to_pdf.large_doc_notice')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handlePrintVector}
                  disabled={converting || libreOfficeLoading}
                  className="shrink-0 font-bold px-4 py-1.5 rounded-full bg-m3-primary text-m3-on-primary hover:brightness-105 cursor-pointer transition-all text-center text-[11px] flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Printer size={13} />
                  <span>{t('word_to_pdf.print_vector')}</span>
                </button>
              </div>
            ) : (
              <div className="p-4 rounded-[24px] bg-m3-primary-container text-m3-on-primary-container text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Sparkles size={16} className="shrink-0" />
                  <span className="leading-relaxed">
                    {t('word_to_pdf.fidelity_notice')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handlePrintVector}
                  disabled={converting}
                  className="shrink-0 font-bold px-4 py-1.5 rounded-full bg-m3-primary text-m3-on-primary hover:brightness-105 cursor-pointer transition-all text-center text-[11px] flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Printer size={13} />
                  <span>{t('word_to_pdf.print_vector')}</span>
                </button>
              </div>
            )
          )}

          {/* Converting progress bar */}
          {converting && (
            <div className="w-full bg-m3-surface-high rounded-full h-2.5 overflow-hidden">
              <div 
                className="bg-m3-primary h-full rounded-full transition-all duration-300 ease-out"
                style={{ width: `${convertProgress}%` }}
              />
            </div>
          )}

          {/* Mobile Segmented Tab Switcher (< 1024px) */}
          <div className="flex lg:hidden bg-m3-surface-container p-1 rounded-2xl gap-1" role="tablist" aria-label="Tampilan">
            <button
              type="button"
              role="tab"
              aria-selected={mobileTab === 'preview'}
              onClick={() => setMobileTab('preview')}
              className={`flex-1 min-h-[44px] py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 ${
                mobileTab === 'preview'
                  ? 'bg-m3-primary text-m3-on-primary shadow-xs'
                  : 'text-m3-on-surface-variant hover:text-m3-on-surface'
              }`}
            >
              <Eye size={14} />
              <span>{t('word_to_pdf.tab_preview')}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mobileTab === 'settings'}
              onClick={() => setMobileTab('settings')}
              className={`flex-1 min-h-[44px] py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 ${
                mobileTab === 'settings'
                  ? 'bg-m3-primary text-m3-on-primary shadow-xs'
                  : 'text-m3-on-surface-variant hover:text-m3-on-surface'
              }`}
            >
              <Settings2 size={14} />
              <span>{t('word_to_pdf.tab_settings')}</span>
            </button>
          </div>

          {/* Workbench Grid Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            
            {/* Left Column: Settings Panel */}
            <div className={`lg:col-span-5 space-y-6 ${mobileTab === 'settings' ? 'block' : 'hidden lg:block'}`}>
              <div className="bg-m3-surface-container rounded-[28px] p-5 space-y-6">
                <div className="flex items-center justify-between border-b border-m3-outline-variant/40 pb-3">
                  <div className="flex items-center gap-2 text-m3-on-surface font-bold text-sm">
                    <Settings2 size={16} className="text-m3-primary" />
                    <h4>{t('word_to_pdf.page_settings')}</h4>
                  </div>
                </div>

                {/* View Mode Switcher */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-m3-on-surface-variant flex items-center gap-1.5" id="view-mode-label">
                    <Eye size={14} />
                    <span>{t('word_to_pdf.view_mode_label')}</span>
                  </label>
                  <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-labelledby="view-mode-label">
                    <button
                      type="button"
                      role="radio"
                      aria-checked={viewMode === 'high-fidelity'}
                      onClick={() => setViewMode('high-fidelity')}
                      className={`py-2 px-2.5 text-xs font-bold rounded-full transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                        viewMode === 'high-fidelity'
                          ? 'bg-m3-secondary-container text-m3-on-secondary-container'
                          : 'bg-m3-surface-high text-m3-on-surface-variant hover:text-m3-on-surface'
                      }`}
                    >
                      <Sparkles size={13} />
                      <span className="truncate">{t('word_to_pdf.view_mode_fidelity')}</span>
                    </button>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={viewMode === 'simplified'}
                      onClick={() => setViewMode('simplified')}
                      className={`py-2 px-2.5 text-xs font-bold rounded-full transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                        viewMode === 'simplified'
                          ? 'bg-m3-secondary-container text-m3-on-secondary-container'
                          : 'bg-m3-surface-high text-m3-on-surface-variant hover:text-m3-on-surface'
                      }`}
                    >
                      <AlignLeft size={13} />
                      <span className="truncate">{t('word_to_pdf.view_mode_simplified')}</span>
                    </button>
                  </div>
                </div>

                {viewMode === 'high-fidelity' ? (
                  <div className="rounded-2xl bg-m3-primary-container/60 p-4 space-y-3 text-xs text-m3-on-primary-container">
                    <div className="flex items-center gap-2 font-bold">
                      <Sparkles size={15} />
                      <span>{t('word_to_pdf.view_mode_fidelity')}</span>
                    </div>
                    <p className="leading-relaxed opacity-90">
                      {lang === 'id' 
                        ? 'Mempertahankan ukuran halaman, margin, tabel, border, dan pemisahan halaman asli dari Microsoft Word.'
                        : (lang === 'es'
                          ? 'Mantiene el tamaño de página original, márgenes, tablas, bordes y saltos de página de Microsoft Word.'
                          : 'Preserves original Microsoft Word page dimensions, margins, tables, borders, and page breaks.')}
                    </p>
                    <div className="pt-2 border-t border-m3-on-primary-container/20 space-y-2 text-[11px]">
                      <div className="flex items-start gap-2">
                        <Cpu size={14} className="shrink-0 mt-0.5 text-m3-tertiary" />
                        <div>
                          <strong>{t('word_to_pdf.engine_libreoffice')} ({lang === 'id' ? '100% Akurat' : '100% Exact'}):</strong>{' '}
                          {lang === 'id'
                            ? 'Menghasilkan Vector PDF asli dengan diagram Word Shapes, UML, flowchart, dan tabel jurnal 2-kolom 100% identik Microsoft Word.'
                            : (lang === 'es'
                              ? 'Genera PDF vectorial nativo con diagramas Word Shapes, UML y tablas de 2 columnas 100% idénticos a Word.'
                              : 'Generates native Vector PDF with Word Shapes, UML diagrams, flowcharts, and 2-column tables 100% identical to Microsoft Word.')}
                        </div>
                      </div>
                      <div className="flex items-start gap-2">
                        <Printer size={14} className="shrink-0 mt-0.5 text-m3-primary" />
                        <div>
                          <strong>{t('word_to_pdf.print_vector')}:</strong>{' '}
                          {lang === 'id' 
                            ? 'Mencetak teks vektor tajam langsung melalui dialog cetak peramban (< 1 detik).'
                            : (lang === 'es'
                              ? 'Imprime texto vectorial nítido directamente desde el navegador (< 1s).'
                              : 'Prints crisp vector text directly via browser print dialog (< 1s).')}
                        </div>
                      </div>
                      <div className="flex items-start gap-2">
                        <Download size={14} className="shrink-0 mt-0.5 text-m3-primary" />
                        <div>
                          <strong>{t('word_to_pdf.download_instant')}:</strong>{' '}
                          {lang === 'id' 
                            ? 'Mengunduh berkas .pdf secara otomatis langsung ke folder unduhan perangkat Anda.'
                            : (lang === 'es'
                              ? 'Descarga automáticamente el archivo .pdf a su carpeta de descargas.'
                              : 'Automatically downloads the .pdf file directly to your downloads folder.')}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Paper Size */}
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-m3-on-surface-variant" id="paper-size-label">
                        {t('word_to_pdf.paper_size')}
                      </label>
                      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-labelledby="paper-size-label">
                        {(['a4', 'letter', 'legal'] as PageFormat[]).map((fmt) => (
                          <button
                            key={fmt}
                            type="button"
                            role="radio"
                            aria-checked={options.format === fmt}
                            onClick={() => setOptions(prev => ({ ...prev, format: fmt }))}
                            className={`py-2 px-3 text-xs font-bold rounded-full transition-all cursor-pointer uppercase ${
                              options.format === fmt
                                ? 'bg-m3-secondary-container text-m3-on-secondary-container'
                                : 'bg-m3-surface-high text-m3-on-surface-variant hover:text-m3-on-surface'
                            }`}
                          >
                            {fmt}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Orientation */}
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-m3-on-surface-variant" id="orientation-label">
                        {t('word_to_pdf.orientation')}
                      </label>
                      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-labelledby="orientation-label">
                        <button
                          type="button"
                          role="radio"
                          aria-checked={options.orientation === 'portrait'}
                          onClick={() => setOptions(prev => ({ ...prev, orientation: 'portrait' }))}
                          className={`py-2 px-3 text-xs font-bold rounded-full transition-all cursor-pointer ${
                            options.orientation === 'portrait'
                              ? 'bg-m3-secondary-container text-m3-on-secondary-container'
                              : 'bg-m3-surface-high text-m3-on-surface-variant hover:text-m3-on-surface'
                          }`}
                        >
                          {t('word_to_pdf.portrait')}
                        </button>
                        <button
                          type="button"
                          role="radio"
                          aria-checked={options.orientation === 'landscape'}
                          onClick={() => setOptions(prev => ({ ...prev, orientation: 'landscape' }))}
                          className={`py-2 px-3 text-xs font-bold rounded-full transition-all cursor-pointer ${
                            options.orientation === 'landscape'
                              ? 'bg-m3-secondary-container text-m3-on-secondary-container'
                              : 'bg-m3-surface-high text-m3-on-surface-variant hover:text-m3-on-surface'
                          }`}
                        >
                          {t('word_to_pdf.landscape')}
                        </button>
                      </div>
                    </div>

                    {/* Margins */}
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-m3-on-surface-variant" id="margins-label">
                        {t('word_to_pdf.margins')}
                      </label>
                      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-labelledby="margins-label">
                        {(['normal', 'narrow', 'wide'] as PageMargin[]).map((m) => (
                          <button
                            key={m}
                            type="button"
                            role="radio"
                            aria-checked={options.margin === m}
                            onClick={() => setOptions(prev => ({ ...prev, margin: m }))}
                            className={`py-2 px-2 text-[11px] font-bold rounded-full transition-all cursor-pointer text-center ${
                              options.margin === m
                                ? 'bg-m3-secondary-container text-m3-on-secondary-container'
                                : 'bg-m3-surface-high text-m3-on-surface-variant hover:text-m3-on-surface'
                            }`}
                          >
                            {m === 'normal' && t('word_to_pdf.margin_normal')}
                            {m === 'narrow' && t('word_to_pdf.margin_narrow')}
                            {m === 'wide' && t('word_to_pdf.margin_wide')}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Typography & Scale */}
                    <div className="pt-4 border-t border-m3-outline-variant/40 space-y-4">
                      <div className="space-y-2">
                        <label className="text-xs font-bold text-m3-on-surface-variant flex items-center gap-1.5" id="typography-label">
                          <AlignLeft size={14} />
                          <span>{t('word_to_pdf.typography')}</span>
                        </label>
                        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-labelledby="typography-label">
                          {(['sans', 'serif', 'mono'] as FontFamily[]).map((fam) => (
                            <button
                              key={fam}
                              type="button"
                              role="radio"
                              aria-checked={options.fontFamily === fam}
                              onClick={() => setOptions(prev => ({ ...prev, fontFamily: fam }))}
                              className={`py-2 px-2 text-[11px] font-bold rounded-full transition-all cursor-pointer text-center ${
                                options.fontFamily === fam
                                  ? 'bg-m3-secondary-container text-m3-on-secondary-container'
                                  : 'bg-m3-surface-high text-m3-on-surface-variant hover:text-m3-on-surface'
                              }`}
                            >
                              {fam === 'sans' && t('word_to_pdf.font_sans')}
                              {fam === 'serif' && t('word_to_pdf.font_serif')}
                              {fam === 'mono' && t('word_to_pdf.font_mono')}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <label className="text-xs font-bold text-m3-on-surface-variant" id="font-size-label">
                          {t('word_to_pdf.font_size')}
                        </label>
                        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-labelledby="font-size-label">
                          {(['compact', 'normal', 'large'] as FontSizeScale[]).map((sz) => (
                            <button
                              key={sz}
                              type="button"
                              role="radio"
                              aria-checked={options.fontSizeScale === sz}
                              onClick={() => setOptions(prev => ({ ...prev, fontSizeScale: sz }))}
                              className={`py-2 px-2 text-[11px] font-bold rounded-full transition-all cursor-pointer text-center ${
                                options.fontSizeScale === sz
                                  ? 'bg-m3-secondary-container text-m3-on-secondary-container'
                                  : 'bg-m3-surface-high text-m3-on-surface-variant hover:text-m3-on-surface'
                              }`}
                            >
                              {sz === 'compact' && t('word_to_pdf.size_compact')}
                              {sz === 'normal' && t('word_to_pdf.size_normal')}
                              {sz === 'large' && t('word_to_pdf.size_large')}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Footer Page Numbers Toggle */}
                    <div className="pt-4 border-t border-m3-outline-variant/40 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Hash size={16} className="text-m3-primary" />
                        <span className="text-xs font-bold text-m3-on-surface">
                          {t('word_to_pdf.page_numbers')}
                        </span>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={options.includePageNumbers}
                        aria-label={t('word_to_pdf.page_numbers')}
                        onClick={() => setOptions(prev => ({ ...prev, includePageNumbers: !prev.includePageNumbers }))}
                        className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
                          options.includePageNumbers ? 'bg-m3-primary' : 'bg-m3-surface-highest'
                        }`}
                      >
                        <span 
                          className={`block w-4 h-4 rounded-full bg-white shadow-2xs transform transition-transform absolute top-1 left-1 ${
                            options.includePageNumbers ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* Stats Card */}
              {stats && (
                <div className="bg-m3-surface-container rounded-[28px] p-4">
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="p-2.5 rounded-2xl bg-m3-primary-container text-m3-on-primary-container">
                      <p className="text-xs opacity-85 font-medium">{t('word_to_pdf.stats_words')}</p>
                      <p className="text-base font-extrabold">{stats.wordCount.toLocaleString()}</p>
                    </div>
                    <div className="p-2.5 rounded-2xl bg-m3-tertiary-container text-m3-on-tertiary-container">
                      <p className="text-xs opacity-85 font-medium">{t('word_to_pdf.stats_characters')}</p>
                      <p className="text-base font-extrabold">{stats.characterCount.toLocaleString()}</p>
                    </div>
                    <div className="p-2.5 rounded-2xl bg-m3-surface-high text-m3-on-surface">
                      <p className="text-xs text-m3-on-surface-variant font-medium">{t('word_to_pdf.stats_est_pages')}</p>
                      <p className="text-base font-extrabold">~{stats.estimatedPages}</p>
                    </div>
                  </div>

                  {(stats.tableCount > 0 || stats.imageCount > 0) && (
                    <div className="flex items-center justify-center gap-4 mt-3 pt-3 border-t border-m3-outline-variant/40 text-xs text-m3-on-surface-variant">
                      {stats.tableCount > 0 && (
                        <span className="flex items-center gap-1">
                          <FileSpreadsheet size={13} className="text-m3-primary" />
                          {stats.tableCount} {t('word_to_pdf.stats_tables')}
                        </span>
                      )}
                      {stats.imageCount > 0 && (
                        <span className="flex items-center gap-1">
                          <ImageIcon size={13} className="text-m3-tertiary" />
                          {stats.imageCount} {t('word_to_pdf.stats_images')}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Privacy Shield & Fallback Banner */}
              <div className="p-4 rounded-[24px] bg-m3-tertiary-container text-m3-on-tertiary-container text-xs flex items-start gap-2.5">
                <Shield size={16} className="shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold">100% Client-Side Engine</p>
                  <p className="leading-relaxed opacity-85">
                    {t('word_to_pdf.client_engine_desc')}
                  </p>
                </div>
              </div>
            </div>

            {/* Right Column: Live Paper Sheet Preview */}
            <div className={`lg:col-span-7 space-y-4 ${mobileTab === 'preview' ? 'block' : 'hidden lg:block'}`}>
              <div className="bg-m3-surface-container rounded-[24px] p-4 flex items-center justify-between">
                <span className="text-xs font-bold text-m3-on-surface flex items-center gap-2">
                  <FileText size={14} className="text-m3-primary" />
                  <span>{t('word_to_pdf.preview_title')}</span>
                  <span className="text-m3-on-surface-variant font-normal">({options.format.toUpperCase()} • {options.orientation})</span>
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setIsFitToWidth(prev => !prev);
                      if (!isFitToWidth) {
                        setZoom(autoFitPercent);
                      }
                    }}
                    className={`min-h-[36px] px-3 py-1 text-xs font-bold rounded-full transition-all cursor-pointer flex items-center gap-1.5 ${
                      isFitToWidth
                        ? 'bg-m3-primary text-m3-on-primary'
                        : 'bg-m3-surface-high text-m3-on-surface-variant hover:text-m3-on-surface'
                    }`}
                    title={t('word_to_pdf.fit_width_title')}
                  >
                    <Maximize2 size={12} />
                    <span>{t('word_to_pdf.fit_width')}</span>
                  </button>

                  <div className="h-4 w-px bg-m3-outline-variant/60 mx-0.5" />

                  <button
                    type="button"
                    onClick={() => {
                      setIsFitToWidth(false);
                      setZoom(prev => Math.max(35, prev - 10));
                    }}
                    disabled={effectiveZoom <= 35}
                    className="min-w-[36px] min-h-[36px] flex items-center justify-center p-2 rounded-full hover:bg-m3-secondary-container text-m3-on-surface-variant hover:text-m3-on-secondary-container disabled:opacity-30 cursor-pointer"
                    title="Zoom Out"
                    aria-label="Zoom Out"
                  >
                    <ZoomOut size={14} />
                  </button>
                  <span className="text-xs font-bold text-m3-on-surface min-w-10 text-center font-mono">
                    {effectiveZoom}%
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsFitToWidth(false);
                      setZoom(prev => Math.min(150, prev + 10));
                    }}
                    disabled={effectiveZoom >= 150}
                    className="min-w-[36px] min-h-[36px] flex items-center justify-center p-2 rounded-full hover:bg-m3-secondary-container text-m3-on-surface-variant hover:text-m3-on-secondary-container disabled:opacity-30 cursor-pointer"
                    title="Zoom In"
                    aria-label="Zoom In"
                  >
                    <ZoomIn size={14} />
                  </button>
                </div>
              </div>

              {/* Scrollable Container with Sheet Simulation */}
              <div 
                ref={previewWrapperRef}
                className="bg-m3-surface-low p-3 sm:p-6 rounded-[28px] overflow-auto min-h-[550px] flex flex-col items-center justify-start"
              >
                <div 
                  style={{ 
                    zoom: effectiveZoom / 100,
                    transition: 'zoom 0.2s ease-out'
                  }}
                  className="flex flex-col items-center w-full"
                >
                  {isLegacyDoc ? (
                    <div className="bg-m3-surface-container rounded-[28px] p-8 max-w-md text-center space-y-5 my-8">
                      <div className="w-16 h-16 rounded-2xl bg-m3-tertiary-container text-m3-on-tertiary-container mx-auto flex items-center justify-center">
                        <Cpu size={32} />
                      </div>
                      <div className="space-y-2">
                        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-m3-tertiary-container text-m3-on-tertiary-container text-xs font-bold">
                          <span>Word 97-2003 (.doc)</span>
                        </div>
                        <h3 className="font-extrabold text-base text-m3-on-surface">
                          {t('word_to_pdf.legacy_ready')}
                        </h3>
                        <p className="text-xs text-m3-on-surface-variant leading-relaxed">
                          {t('word_to_pdf.legacy_ready_desc')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleConvertLibreOffice}
                        disabled={libreOfficeLoading}
                        className="w-full py-3.5 px-5 rounded-full bg-m3-tertiary-container text-m3-on-tertiary-container hover:brightness-95 font-bold text-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        <Cpu size={16} />
                        <span>
                          {libreOfficeLoading
                            ? `${lang === 'id' ? 'Sedang Mengonversi' : 'Converting'} ${libreOfficePercent}%...`
                            : (lang === 'id' ? 'Konversi ke PDF dengan LibreOffice' : 'Convert to PDF with LibreOffice')}
                        </span>
                      </button>
                    </div>
                  ) : viewMode === 'high-fidelity' ? (
                    <div className="w-full relative flex flex-col items-center">
                      {renderingDocx && (
                        <div className="absolute inset-0 z-10 bg-m3-surface/80 flex flex-col items-center justify-center gap-3 min-h-[400px] rounded-2xl">
                          <div className="w-8 h-8 border-3 border-m3-primary/30 border-t-m3-primary rounded-full animate-spin" />
                          <span className="text-xs font-medium text-m3-on-surface-variant">
                            {t('ui.processing')}
                          </span>
                        </div>
                      )}
                      {libreOfficePageImages.length > 0 && (
                        <div className="w-full flex flex-col items-center gap-6">
                          <div className="w-full max-w-2xl flex items-center justify-between bg-m3-surface-container rounded-full px-4 py-2 text-xs text-m3-on-surface">
                            <span className="font-medium">
                              {lang === 'id' 
                                ? `Pratinjau Mesin LibreOffice (${libreOfficePageImages.length} halaman)`
                                : `LibreOffice Engine Preview (${libreOfficePageImages.length} pages)`}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setLibreOfficePageImages([]);
                                setLibreOfficePdfBytes(null);
                              }}
                              className="px-3 py-1 bg-m3-primary text-m3-on-primary hover:brightness-105 rounded-full font-bold text-[11px] cursor-pointer transition-all"
                            >
                              {lang === 'id' ? 'Tampilkan Pratinjau Asli Lumea' : 'Show Native Lumea Preview'}
                            </button>
                          </div>
                          {libreOfficePageImages.map((imgUrl, idx) => (
                            <div
                              key={idx}
                              className="bg-white shadow-md rounded-xs overflow-hidden shrink-0"
                              style={{ width: `${naturalDocWidth}px` }}
                            >
                              <img
                                src={imgUrl}
                                alt={`Page ${idx + 1}`}
                                className="w-full h-auto block"
                              />
                            </div>
                          ))}
                        </div>
                      )}
                      <div 
                        ref={paperRef}
                        className={libreOfficePageImages.length > 0 ? 'hidden' : 'word-docx-high-fidelity-wrapper w-full flex flex-col items-center'}
                      />
                    </div>
                  ) : (
                    <div 
                      ref={paperRef}
                      className={`bg-white text-zinc-900 border border-zinc-300 shadow-lg rounded-xs w-full min-h-[600px] ${paperMaxWidthClass} ${paperRatioClass} ${getMarginPadding(options.margin)} ${getFontFamilyClass(options.fontFamily)} ${getFontSizeClass(options.fontSizeScale)}`}
                    >
                      {/* Rendered sanitized docx content */}
                      <div 
                        className="word-docx-preview prose prose-zinc max-w-none text-zinc-900"
                        dangerouslySetInnerHTML={{ __html: htmlContent }}
                      />

                      {/* Preview Footer */}
                      {options.includePageNumbers && (
                        <div className="mt-12 pt-4 border-t border-zinc-200 text-center text-xs text-zinc-400 font-sans">
                          1 / {stats?.estimatedPages || 1}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Embedded Document Styling for High-Fidelity & Simplified Modes */}
              <style>{`
                .word-docx-high-fidelity-wrapper .docx-wrapper {
                  background: transparent !important;
                  padding: 0 !important;
                  display: flex !important;
                  flex-direction: column !important;
                  align-items: center !important;
                  width: 100% !important;
                }
                .word-docx-high-fidelity-wrapper {
                  font-family: Calibri, Aptos, "Segoe UI", Arial, "Helvetica Neue", sans-serif;
                }
                .word-docx-high-fidelity-wrapper section.docx {
                  box-shadow: 0 4px 20px -2px rgba(0, 0, 0, 0.12), 0 2px 6px -1px rgba(0, 0, 0, 0.08) !important;
                  margin-bottom: 24px !important;
                  border-radius: 2px !important;
                  background-color: #ffffff !important;
                  color: #111827 !important;
                  flex-shrink: 0 !important;
                  position: relative !important;
                  overflow: hidden !important;
                  box-sizing: border-box !important;
                }
                .word-docx-high-fidelity-wrapper img,
                .word-docx-high-fidelity-wrapper section.docx img {
                  max-width: none !important;
                  box-sizing: border-box !important;
                }
                .word-docx-high-fidelity-wrapper section.docx article[style*="column-count"] img,
                .word-docx-high-fidelity-wrapper section.docx .lumea-docx-col img,
                .word-docx-high-fidelity-wrapper section.docx td img,
                .word-docx-high-fidelity-wrapper section.docx th img {
                  max-width: 100% !important;
                  height: auto !important;
                }
                .word-docx-high-fidelity-wrapper section.docx .lumea-grid-cols {
                  min-width: 0 !important;
                  width: 100% !important;
                }
                .word-docx-high-fidelity-wrapper section.docx .lumea-docx-col {
                  min-width: 0 !important;
                  max-width: 100% !important;
                  box-sizing: border-box !important;
                }
                .word-docx-high-fidelity-wrapper section.docx .lumea-docx-col p {
                  width: 100% !important;
                  max-width: 100% !important;
                  white-space: normal !important;
                  word-break: normal !important;
                }
                .word-docx-high-fidelity-wrapper section.docx .lumea-docx-col p span {
                  white-space: normal !important;
                }
                .word-docx-preview h1 { font-size: 1.6em; font-weight: 800; margin-top: 0.8em; margin-bottom: 0.4em; color: #18181b; }
                .word-docx-preview h2 { font-size: 1.35em; font-weight: 700; margin-top: 0.7em; margin-bottom: 0.35em; color: #27272a; }
                .word-docx-preview h3 { font-size: 1.15em; font-weight: 700; margin-top: 0.6em; margin-bottom: 0.3em; color: #3f3f46; }
                .word-docx-preview p { margin-top: 0.4em; margin-bottom: 0.6em; line-height: 1.65; }
                .word-docx-preview table { width: 100%; border-collapse: collapse; margin-top: 0.8em; margin-bottom: 0.8em; }
                .word-docx-preview th, .word-docx-preview td { border: 1px solid #d4d4d8; padding: 6px 10px; font-size: 0.9em; vertical-align: top; }
                .word-docx-preview tr:nth-child(even) { background-color: #fafafa; }
                .word-docx-preview img { max-width: 100%; height: auto; margin: 0.8em auto; display: block; border-radius: 4px; }
                .word-docx-preview ul { list-style-type: disc; margin-left: 1.5em; margin-top: 0.4em; margin-bottom: 0.6em; }
                .word-docx-preview ol { list-style-type: decimal; margin-left: 1.5em; margin-top: 0.4em; margin-bottom: 0.6em; }
                .word-docx-preview li { margin-bottom: 0.25em; }
              `}</style>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default withErrorBoundary(WordToPdf);
