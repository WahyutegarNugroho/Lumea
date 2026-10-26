import { withErrorBoundary } from '../ui/withErrorBoundary';
import { PrivacyShieldCard } from '../ui/PrivacyShieldCard';
import toast from 'react-hot-toast';
import { useState, useRef, useEffect } from 'react';
import { Dropzone } from '../ui/Dropzone';
import { 
  FileText, Download, RotateCcw, ZoomIn, ZoomOut, Maximize2,
  Settings2, AlignLeft, FileSpreadsheet, Image as ImageIcon,
  Hash, Shield, ExternalLink, AlertCircle, Printer, Sparkles, Eye
} from 'lucide-react';
import { useTranslations } from '../../lib/i18n';
import { useDownload } from '../../lib/hooks/useDownload';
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
  const [uploadError, setUploadError] = useState<UploadErrorInfo | null>(null);
  const [viewMode, setViewMode] = useState<'high-fidelity' | 'simplified'>('high-fidelity');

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
    if (fileBuffer && paperRef.current && viewMode === 'high-fidelity') {
      setRenderingDocx(true);
      renderDocxToContainer(fileBuffer, paperRef.current)
        .then((docStats) => {
          if (!active) return;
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
  }, [fileBuffer, viewMode]);

  const handleFileSelect = async (files: File[]) => {
    if (!files || files.length === 0) return;
    const selected = files[0];
    setUploadError(null);

    const lowerName = selected.name.toLowerCase();
    const ext = lowerName.split('.').pop() || '';

    // Legacy Word 97-2003 .doc check
    if (ext === 'doc' || selected.type === 'application/msword') {
      const errInfo: UploadErrorInfo = {
        title: lang === 'id' ? 'Berkas Berformat .doc Lama Terdeteksi' : (lang === 'es' ? 'Archivo .doc Antiguo Detectado' : 'Older .doc File Detected'),
        description: t('word_to_pdf.error_legacy_doc'),
        fileName: selected.name,
        isLegacyDoc: true
      };
      setUploadError(errInfo);
      toast.error(t('word_to_pdf.error_legacy_doc'));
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
    setViewMode('high-fidelity');
    setZoom(100);
    setIsFitToWidth(true);
    if (paperRef.current) paperRef.current.innerHTML = '';
  };

  const handleConvertAndDownload = async () => {
    if (!file || !paperRef.current || converting) return;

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

      const originalName = file.name.replace(/\.[^/.]+$/, '');
      const downloadName = `${originalName}.pdf`;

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
    if (!file || !paperRef.current) return;
    const originalName = file.name.replace(/\.[^/.]+$/, '');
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
            accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            multiple={false}
            lang={lang}
          />
          {loading && (
            <div className="flex items-center justify-center gap-2 text-sm text-zinc-500 py-2">
              <div className="w-4 h-4 border-2 border-zinc-400 border-t-zinc-900 rounded-full animate-spin" />
              <span>{t('ui.processing')}</span>
            </div>
          )}

          {uploadError && (
            <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-xl p-5 space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-red-100 dark:bg-red-900/60 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                  <AlertCircle size={20} />
                </div>
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="font-bold text-red-900 dark:text-red-200 text-sm">
                      {uploadError.title}
                    </h4>
                    <span className="px-2 py-0.5 rounded bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300 font-mono text-[11px] truncate max-w-[240px]">
                      {uploadError.fileName}
                    </span>
                  </div>
                  <p className="text-xs text-red-700 dark:text-red-300 leading-relaxed">
                    {uploadError.description}
                  </p>
                  {uploadError.details && (
                    <p className="text-[11px] font-mono text-red-600 dark:text-red-400/80 bg-red-100/60 dark:bg-red-950/60 p-2 rounded border border-red-200/60 dark:border-red-900/40">
                      Detail teknis: {uploadError.details}
                    </p>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-red-200/60 dark:border-red-900/40 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="text-red-600 dark:text-red-400">
                  {lang === 'id' 
                    ? 'Butuh konversi segera tanpa mengubah berkas?'
                    : (lang === 'es' ? '¿Necesita convertir de inmediato?' : 'Need to convert immediately?')}
                </span>
                <a
                  href="https://www.ilovepdf.com/word_to_pdf"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                >
                  <span>{t('word_to_pdf.open_external_fallback')}</span>
                  <ExternalLink size={13} />
                </a>
              </div>
            </div>
          )}
          <PrivacyShieldCard t={t} descKey="ui.word_to_pdf_privacy_desc" decorIcon={FileText} />
          <div className="bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200 dark:border-zinc-800/80 rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-zinc-600 dark:text-zinc-400">
            <div className="flex items-center gap-2">
              <ExternalLink size={15} className="text-zinc-400 shrink-0" />
              <span>{t('word_to_pdf.legacy_doc_hint')}</span>
            </div>
            <a
              href="https://www.ilovepdf.com/word_to_pdf"
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-zinc-900 dark:text-zinc-100 hover:underline flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <span>{t('word_to_pdf.open_external_fallback')}</span>
              <ExternalLink size={12} />
            </a>
          </div>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Top Workbench Action Bar */}
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800/60 flex items-center justify-center shrink-0 text-blue-600 dark:text-blue-400">
                <FileText size={20} />
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-zinc-900 dark:text-zinc-100 text-sm sm:text-base truncate">
                  {file.name}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {(file.size / 1024).toFixed(1)} KB • {stats?.wordCount || 0} {t('word_to_pdf.stats_words')} • ~{stats?.estimatedPages || 1} {t('word_to_pdf.stats_est_pages')}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleReset}
                disabled={converting || renderingDocx}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RotateCcw size={14} />
                <span>{t('word_to_pdf.reset')}</span>
              </button>

              <button
                type="button"
                onClick={handlePrintVector}
                disabled={converting || renderingDocx}
                className="px-4 py-2 text-xs font-bold rounded-lg border border-blue-600 bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                title={t('word_to_pdf.print_vector_desc')}
              >
                <Printer size={15} />
                <span>{lang === 'id' ? 'Simpan PDF Vektor (Presisi 100%)' : (lang === 'es' ? 'Guardar PDF Vectorial' : 'Save Vector PDF')}</span>
                <span className="bg-white/20 text-white text-[10px] px-1.5 py-0.5 rounded-full font-bold">
                  {lang === 'id' ? 'Disarankan' : (lang === 'es' ? 'Recomendado' : 'Recommended')}
                </span>
              </button>

              <button
                type="button"
                onClick={handleConvertAndDownload}
                disabled={converting || renderingDocx}
                className="px-4 py-2 text-xs font-bold rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-750 text-zinc-800 dark:text-zinc-200 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Download size={14} />
                <span>
                  {converting 
                    ? `${t('word_to_pdf.converting')} ${convertProgress}%`
                    : t('word_to_pdf.download_instant')}
                </span>
              </button>
            </div>
          </div>

          {/* Recommendation Banner for Multi-Page / Complex Documents */}
          {viewMode === 'high-fidelity' && (
            <div className="p-3.5 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/80 dark:bg-blue-950/30 text-blue-900 dark:text-blue-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Sparkles size={16} className="text-blue-600 dark:text-blue-400 shrink-0" />
                <span className="leading-relaxed">
                  {lang === 'id' 
                    ? 'Untuk format 2-kolom seperti jurnal, paper, atau skripsi: gunakan tombol biru "Simpan PDF Vektor" untuk hasil 100% persis Word (teks tajam, bisa dicopy-paste, tanpa teks bertumpuk).'
                    : (lang === 'es'
                      ? 'Para diseños de 2 columnas como revistas o tesis: use el botón azul "Guardar PDF Vectorial" para una precisión del 100% sin solapamientos.'
                      : 'For 2-column layouts like journals or papers: use the blue "Save Vector PDF" button for 100% exact Word precision without overlapping text.')}
                </span>
              </div>
              <button
                type="button"
                onClick={handlePrintVector}
                className="shrink-0 font-bold px-3 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white cursor-pointer transition-colors text-center text-[11px]"
              >
                {lang === 'id' ? 'Simpan PDF Vektor →' : (lang === 'es' ? 'Guardar Vectorial →' : 'Save Vector PDF →')}
              </button>
            </div>
          )}

          {/* Converting progress bar */}
          {converting && (
            <div className="w-full bg-zinc-100 dark:bg-zinc-800 rounded-full h-2 overflow-hidden">
              <div 
                className="bg-blue-600 dark:bg-blue-500 h-full transition-all duration-300 ease-out"
                style={{ width: `${convertProgress}%` }}
              />
            </div>
          )}

          {/* Workbench Grid Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            
            {/* Left Column: Settings Panel */}
            <div className="lg:col-span-5 space-y-6">
              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-6 shadow-xs">
                <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
                  <div className="flex items-center gap-2 text-zinc-900 dark:text-zinc-100 font-bold text-sm">
                    <Settings2 size={16} />
                    <h4>{t('word_to_pdf.page_settings')}</h4>
                  </div>
                </div>

                {/* View Mode Switcher */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                    <Eye size={14} />
                    <span>{t('word_to_pdf.view_mode_label')}</span>
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setViewMode('high-fidelity')}
                      className={`py-2 px-2.5 text-xs font-bold rounded-lg border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                        viewMode === 'high-fidelity'
                          ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100 shadow-2xs'
                          : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <Sparkles size={13} />
                      <span className="truncate">{t('word_to_pdf.view_mode_fidelity')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('simplified')}
                      className={`py-2 px-2.5 text-xs font-bold rounded-lg border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                        viewMode === 'simplified'
                          ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100 shadow-2xs'
                          : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <AlignLeft size={13} />
                      <span className="truncate">{t('word_to_pdf.view_mode_simplified')}</span>
                    </button>
                  </div>
                </div>

                {viewMode === 'high-fidelity' ? (
                  <div className="rounded-xl border border-blue-100 dark:border-blue-900/50 bg-blue-50/50 dark:bg-blue-950/20 p-4 space-y-3 text-xs text-blue-900 dark:text-blue-200">
                    <div className="flex items-center gap-2 font-bold text-blue-800 dark:text-blue-300">
                      <Sparkles size={15} />
                      <span>{t('word_to_pdf.view_mode_fidelity')}</span>
                    </div>
                    <p className="leading-relaxed text-blue-800/90 dark:text-blue-300/80">
                      {lang === 'id' 
                        ? 'Mempertahankan ukuran halaman, margin, tabel, border, dan pemisahan halaman asli dari Microsoft Word.'
                        : (lang === 'es'
                          ? 'Mantiene el tamaño de página original, márgenes, tablas, bordes y saltos de página de Microsoft Word.'
                          : 'Preserves original Microsoft Word page dimensions, margins, tables, borders, and page breaks.')}
                    </p>
                    <div className="pt-2 border-t border-blue-200/50 dark:border-blue-800/40 space-y-2 text-[11px] text-blue-700 dark:text-blue-300/90">
                      <div className="flex items-start gap-2">
                        <Printer size={14} className="shrink-0 mt-0.5 text-blue-600 dark:text-blue-400" />
                        <div>
                          <strong>{t('word_to_pdf.print_vector')} ({lang === 'id' ? 'Disarankan' : 'Recommended'}):</strong>{' '}
                          {lang === 'id' 
                            ? 'Menghasilkan 100% teks vektor tajam, pemotongan halaman per paragraf persis Word (termasuk format 2-kolom/jurnal), dan selesai instan (< 1 detik).'
                            : (lang === 'es'
                              ? 'Genera texto vectorial 100% nítido, saltos de página exactos de Word (incluido formato de 2 columnas) y exportación instantánea (< 1s).'
                              : 'Generates 100% crisp vector text, exact Word page pagination (including 2-column journal layouts), and instant export (< 1s).')}
                        </div>
                      </div>
                      <div className="flex items-start gap-2">
                        <Download size={14} className="shrink-0 mt-0.5 text-blue-600 dark:text-blue-400" />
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
                      <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
                        {t('word_to_pdf.paper_size')}
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {(['a4', 'letter', 'legal'] as PageFormat[]).map((fmt) => (
                          <button
                            key={fmt}
                            type="button"
                            onClick={() => setOptions(prev => ({ ...prev, format: fmt }))}
                            className={`py-2 px-3 text-xs font-bold rounded-lg border transition-all cursor-pointer uppercase ${
                              options.format === fmt
                                ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100 shadow-2xs'
                                : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                            }`}
                          >
                            {fmt}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Orientation */}
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
                        {t('word_to_pdf.orientation')}
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setOptions(prev => ({ ...prev, orientation: 'portrait' }))}
                          className={`py-2 px-3 text-xs font-bold rounded-lg border transition-all cursor-pointer ${
                            options.orientation === 'portrait'
                              ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100 shadow-2xs'
                              : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                          }`}
                        >
                          {t('word_to_pdf.portrait')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setOptions(prev => ({ ...prev, orientation: 'landscape' }))}
                          className={`py-2 px-3 text-xs font-bold rounded-lg border transition-all cursor-pointer ${
                            options.orientation === 'landscape'
                              ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100 shadow-2xs'
                              : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                          }`}
                        >
                          {t('word_to_pdf.landscape')}
                        </button>
                      </div>
                    </div>

                    {/* Margins */}
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
                        {t('word_to_pdf.margins')}
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {(['normal', 'narrow', 'wide'] as PageMargin[]).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setOptions(prev => ({ ...prev, margin: m }))}
                            className={`py-2 px-2 text-[11px] font-bold rounded-lg border transition-all cursor-pointer text-center ${
                              options.margin === m
                                ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100 shadow-2xs'
                                : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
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
                    <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-4">
                      <div className="space-y-2">
                        <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
                          <AlignLeft size={14} />
                          <span>{t('word_to_pdf.typography')}</span>
                        </label>
                        <div className="grid grid-cols-3 gap-2">
                          {(['sans', 'serif', 'mono'] as FontFamily[]).map((fam) => (
                            <button
                              key={fam}
                              type="button"
                              onClick={() => setOptions(prev => ({ ...prev, fontFamily: fam }))}
                              className={`py-2 px-2 text-[11px] font-bold rounded-lg border transition-all cursor-pointer text-center ${
                                options.fontFamily === fam
                                  ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100 shadow-2xs'
                                  : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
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
                        <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
                          {t('word_to_pdf.font_size')}
                        </label>
                        <div className="grid grid-cols-3 gap-2">
                          {(['compact', 'normal', 'large'] as FontSizeScale[]).map((sz) => (
                            <button
                              key={sz}
                              type="button"
                              onClick={() => setOptions(prev => ({ ...prev, fontSizeScale: sz }))}
                              className={`py-2 px-2 text-[11px] font-bold rounded-lg border transition-all cursor-pointer text-center ${
                                options.fontSizeScale === sz
                                  ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100 shadow-2xs'
                                  : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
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
                    <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Hash size={16} className="text-zinc-500" />
                        <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
                          {t('word_to_pdf.page_numbers')}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setOptions(prev => ({ ...prev, includePageNumbers: !prev.includePageNumbers }))}
                        className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 ${
                          options.includePageNumbers ? 'bg-zinc-900 dark:bg-zinc-100' : 'bg-zinc-300 dark:bg-zinc-700'
                        }`}
                      >
                        <span 
                          className={`block w-4 h-4 rounded-full bg-white dark:bg-zinc-900 shadow-2xs transform transition-transform absolute top-1 left-1 ${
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
                <div className="bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="p-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200/60 dark:border-zinc-800/60">
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">{t('word_to_pdf.stats_words')}</p>
                      <p className="text-base font-extrabold text-zinc-900 dark:text-zinc-100">{stats.wordCount.toLocaleString()}</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200/60 dark:border-zinc-800/60">
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">{t('word_to_pdf.stats_characters')}</p>
                      <p className="text-base font-extrabold text-zinc-900 dark:text-zinc-100">{stats.characterCount.toLocaleString()}</p>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200/60 dark:border-zinc-800/60">
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">{t('word_to_pdf.stats_est_pages')}</p>
                      <p className="text-base font-extrabold text-zinc-900 dark:text-zinc-100">~{stats.estimatedPages}</p>
                    </div>
                  </div>

                  {(stats.tableCount > 0 || stats.imageCount > 0) && (
                    <div className="flex items-center justify-center gap-4 mt-3 pt-3 border-t border-zinc-200/60 dark:border-zinc-800/60 text-xs text-zinc-500 dark:text-zinc-400">
                      {stats.tableCount > 0 && (
                        <span className="flex items-center gap-1">
                          <FileSpreadsheet size={13} />
                          {stats.tableCount} {t('word_to_pdf.stats_tables')}
                        </span>
                      )}
                      {stats.imageCount > 0 && (
                        <span className="flex items-center gap-1">
                          <ImageIcon size={13} />
                          {stats.imageCount} {t('word_to_pdf.stats_images')}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Privacy Shield & Fallback Banner */}
              <div className="p-4 rounded-xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 text-emerald-800 dark:text-emerald-300 text-xs flex items-start gap-2.5">
                <Shield size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold">100% Client-Side Engine</p>
                  <p className="leading-relaxed text-emerald-700/90 dark:text-emerald-400/80">
                    Dokumen Anda diproses seutuhnya di memori peramban tanpa pernah diunggah ke internet.
                  </p>
                </div>
              </div>
            </div>

            {/* Right Column: Live Paper Sheet Preview */}
            <div className="lg:col-span-7 space-y-4">
              <div className="bg-zinc-100 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 flex items-center justify-between">
                <span className="text-xs font-bold text-zinc-700 dark:text-zinc-300 flex items-center gap-2">
                  <FileText size={14} />
                  <span>{t('word_to_pdf.preview_title')}</span>
                  <span className="text-zinc-400 font-normal">({options.format.toUpperCase()} • {options.orientation})</span>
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
                    className={`px-2.5 py-1 text-xs font-bold rounded-md border transition-all cursor-pointer flex items-center gap-1.5 ${
                      isFitToWidth
                        ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100 shadow-2xs'
                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800'
                    }`}
                    title={lang === 'id' ? 'Paskan ke Grid (Fit)' : (lang === 'es' ? 'Ajustar al ancho' : 'Fit to Width')}
                  >
                    <Maximize2 size={12} />
                    <span>{lang === 'id' ? 'Paskan' : (lang === 'es' ? 'Ajustar' : 'Fit')}</span>
                  </button>

                  <div className="h-4 w-px bg-zinc-300 dark:bg-zinc-700 mx-0.5" />

                  <button
                    type="button"
                    onClick={() => {
                      setIsFitToWidth(false);
                      setZoom(prev => Math.max(35, prev - 10));
                    }}
                    disabled={effectiveZoom <= 35}
                    className="p-1.5 rounded-md hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-400 disabled:opacity-30 cursor-pointer"
                    title="Zoom Out"
                  >
                    <ZoomOut size={14} />
                  </button>
                  <span className="text-xs font-bold text-zinc-700 dark:text-zinc-300 min-w-10 text-center font-mono">
                    {effectiveZoom}%
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsFitToWidth(false);
                      setZoom(prev => Math.min(150, prev + 10));
                    }}
                    disabled={effectiveZoom >= 150}
                    className="p-1.5 rounded-md hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-400 disabled:opacity-30 cursor-pointer"
                    title="Zoom In"
                  >
                    <ZoomIn size={14} />
                  </button>
                </div>
              </div>

              {/* Scrollable Container with Sheet Simulation */}
              <div 
                ref={previewWrapperRef}
                className="bg-zinc-200/70 dark:bg-zinc-950 p-3 sm:p-6 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-auto min-h-[550px] flex flex-col items-center justify-start"
              >
                <div 
                  style={{ 
                    zoom: effectiveZoom / 100,
                    transition: 'zoom 0.2s ease-out'
                  }}
                  className="flex flex-col items-center w-full"
                >
                  {viewMode === 'high-fidelity' ? (
                    <div className="w-full relative flex flex-col items-center">
                      {renderingDocx && (
                        <div className="absolute inset-0 z-10 bg-white/70 dark:bg-zinc-900/70 backdrop-blur-xs flex flex-col items-center justify-center gap-3 min-h-[400px] rounded-lg">
                          <div className="w-8 h-8 border-3 border-zinc-300 dark:border-zinc-700 border-t-zinc-900 dark:border-t-zinc-100 rounded-full animate-spin" />
                          <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
                            {t('ui.processing')}
                          </span>
                        </div>
                      )}
                      <div 
                        ref={paperRef}
                        className="word-docx-high-fidelity-wrapper w-full flex flex-col items-center"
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
