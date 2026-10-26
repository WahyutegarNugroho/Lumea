import { withErrorBoundary } from '../ui/withErrorBoundary';
import { PrivacyShieldCard } from '../ui/PrivacyShieldCard';
import toast from 'react-hot-toast';
import { useState, useRef, useEffect, useCallback } from 'react';
import { Dropzone } from '../ui/Dropzone';
import { 
  RotateCw, 
  RotateCcw, 
  Download, 
  FileText, 
  Check, 
  Eye, 
  X, 
  ChevronLeft, 
  ChevronRight, 
  RotateCcw as ResetIcon,
  SlidersHorizontal
} from 'lucide-react';
import { useTranslations } from '../../lib/i18n';
import { useDownload } from '../../lib/hooks/useDownload';
import { loadPdfjs, renderPageToDataUrl } from '../../lib/pdfUtils';

interface Props {
  lang?: string;
}

export interface PageRotateItem {
  pageNumber: number;
  originalRotation: number;
  addedRotation: number;
  width: number;
  height: number;
  isLandscape: boolean;
  dataUrl: string;
}

const FALLBACKS: Record<string, Record<string, string>> = {
  en: {
    'ui.rotate_all_right': 'Rotate All Right',
    'ui.rotate_all_left': 'Rotate All Left',
    'ui.rotate_selected': 'Rotate Selected',
    'ui.reset_rotation': 'Reset Rotation',
    'ui.select_landscape': 'Landscape Only',
    'ui.select_portrait': 'Portrait Only',
    'ui.select_all': 'Select All',
    'ui.deselect_all': 'Deselect',
    'ui.pages_modified': 'pages modified',
    'ui.original_orientation': 'Original',
    'ui.landscape': 'Landscape',
    'ui.portrait': 'Portrait',
    'ui.saving_pdf': 'Saving PDF...',
    'ui.save_download': 'Save & Download PDF',
    'ui.output_filename': 'Output file name',
    'ui.source_document': 'Source Document',
    'ui.select_another_file': 'Change PDF',
    'ui.quick_look': 'Quick View',
    'ui.close': 'Close',
    'ui.page': 'Page',
    'ui.generating_previews': 'Loading pages...',
    'ui.error_rotate_failed': 'Failed to rotate PDF. Please try again.'
  },
  id: {
    'ui.rotate_all_right': 'Putar Semua Kanan',
    'ui.rotate_all_left': 'Putar Semua Kiri',
    'ui.rotate_selected': 'Putar Terpilih',
    'ui.reset_rotation': 'Reset Rotasi',
    'ui.select_landscape': 'Khusus Landscape',
    'ui.select_portrait': 'Khusus Portrait',
    'ui.select_all': 'Pilih Semua',
    'ui.deselect_all': 'Batal Pilih',
    'ui.pages_modified': 'halaman diubah',
    'ui.original_orientation': 'Asli',
    'ui.landscape': 'Landscape',
    'ui.portrait': 'Portrait',
    'ui.saving_pdf': 'Menyimpan PDF...',
    'ui.save_download': 'Simpan & Unduh PDF',
    'ui.output_filename': 'Nama file hasil',
    'ui.source_document': 'Dokumen Sumber',
    'ui.select_another_file': 'Ganti PDF',
    'ui.quick_look': 'Perbesar',
    'ui.close': 'Tutup',
    'ui.page': 'Halaman',
    'ui.generating_previews': 'Memuat pratinjau...',
    'ui.error_rotate_failed': 'Gagal memutar PDF. Silakan coba lagi.'
  },
  es: {
    'ui.rotate_all_right': 'Rotar Todo Derecha',
    'ui.rotate_all_left': 'Rotar Todo Izquierda',
    'ui.rotate_selected': 'Rotar Seleccionadas',
    'ui.reset_rotation': 'Restablecer Rotación',
    'ui.select_landscape': 'Solo Horizontal',
    'ui.select_portrait': 'Solo Vertical',
    'ui.select_all': 'Seleccionar todo',
    'ui.deselect_all': 'Deseleccionar',
    'ui.pages_modified': 'páginas modificadas',
    'ui.original_orientation': 'Original',
    'ui.landscape': 'Horizontal',
    'ui.portrait': 'Vertical',
    'ui.saving_pdf': 'Guardando PDF...',
    'ui.save_download': 'Guardar y Descargar PDF',
    'ui.output_filename': 'Nombre del archivo',
    'ui.source_document': 'Documento de Origen',
    'ui.select_another_file': 'Cambiar PDF',
    'ui.quick_look': 'Vista previa',
    'ui.close': 'Cerrar',
    'ui.page': 'Página',
    'ui.generating_previews': 'Cargando páginas...',
    'ui.error_rotate_failed': 'Error al rotar PDF. Por favor, inténtelo de nuevo.'
  }
};

/**
 * Calculates effective rotation in degrees (always 0, 90, 180, or 270).
 */
export function calculateEffectiveRotation(originalRotation: number, addedRotation: number): number {
  return ((originalRotation + addedRotation) % 360 + 360) % 360;
}

/**
 * Checks whether the page visually renders in landscape orientation given its dimensions and total rotation.
 */
export function isPageLandscape(width: number, height: number, rotation: number): boolean {
  const normRot = ((rotation % 360) + 360) % 360;
  const isRotated90or270 = normRot === 90 || normRot === 270;
  const effectiveWidth = isRotated90or270 ? height : width;
  const effectiveHeight = isRotated90or270 ? width : height;
  return effectiveWidth > effectiveHeight;
}

/**
 * Returns how many pages have been modified by the user.
 */
export function countModifiedPages(pages: PageRotateItem[]): number {
  return pages.filter(p => (p.addedRotation % 360) !== 0).length;
}

const CHUNK_SIZE = 16;

function PdfRotate({ lang = 'en' }: Props) {
  const rawT = useTranslations(lang);
  const safeLang = (['en', 'id', 'es'].includes(lang) ? lang : 'en') as 'en' | 'id' | 'es';

  // Resilient translation wrapper with fallback protection
  const t = useCallback((key: string): string => {
    const val = rawT(key);
    if (!val || val === key || val.startsWith('ui.') || val.startsWith('tool.')) {
      return FALLBACKS[safeLang]?.[key] || FALLBACKS.en[key] || key;
    }
    return val;
  }, [rawT, safeLang]);

  const { download } = useDownload();
  
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState<PageRotateItem[]>([]);
  const [selectedPages, setSelectedPages] = useState<number[]>([]);
  const [outputName, setOutputName] = useState<string>('');
  const [renderedCount, setRenderedCount] = useState<number>(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);

  // Quick look state
  const [quickLookIndex, setQuickLookIndex] = useState<number | null>(null);
  const [quickLookDataUrl, setQuickLookDataUrl] = useState<string | null>(null);
  const [isQuickLookLoading, setIsQuickLookLoading] = useState(false);

  // Store raw ArrayBuffer and PDF.js doc instance
  const storedBufferRef = useRef<ArrayBuffer | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pdfJsDocRef = useRef<any>(null);

  const handleFiles = async (files: File[]) => {
    const selectedFile = files[0];
    if (!selectedFile) return;

    setFile(selectedFile);
    const baseName = selectedFile.name.replace(/\.[^/.]+$/, '');
    setOutputName(`rotated-${baseName}`);
    await initPdf(selectedFile);
  };

  const initPdf = async (targetFile: File) => {
    setIsPreviewLoading(true);
    setPages([]);
    setSelectedPages([]);
    setRenderedCount(0);

    try {
      const arrayBuffer = await targetFile.arrayBuffer();
      storedBufferRef.current = arrayBuffer;

      // 1. Read PDF metadata & page structure instantly via pdf-lib
      const { PDFDocument } = await import('pdf-lib');
      const pdfDoc = await PDFDocument.load(arrayBuffer.slice(0));
      const docPages = pdfDoc.getPages();

      const initialItems: PageRotateItem[] = docPages.map((page, idx) => {
        const origRot = page.getRotation().angle;
        const { width, height } = page.getSize();
        const isLandscape = isPageLandscape(width, height, origRot);
        return {
          pageNumber: idx + 1,
          originalRotation: origRot,
          addedRotation: 0,
          width,
          height,
          isLandscape,
          dataUrl: ''
        };
      });

      setPages(initialItems);

      // 2. Render canvas previews with PDF.js
      try {
        const pdfjsLib = await loadPdfjs();
        const pdf = await pdfjsLib.getDocument({ 
          data: new Uint8Array(arrayBuffer.slice(0)) 
        }).promise;
        pdfJsDocRef.current = pdf;

        const initialChunk = Math.min(initialItems.length, CHUNK_SIZE);
        await renderChunk(1, initialChunk, pdf);
      } catch (renderErr) {
        console.warn('PDF.js render error, fallback placeholders active:', renderErr);
        setRenderedCount(initialItems.length);
      }
    } catch (error) {
      console.error('Init PDF error in PdfRotate:', error);
      toast.error(t('ui.error_rotate_failed'));
    } finally {
      setIsPreviewLoading(false);
    }
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const renderChunk = async (fromPage: number, toPage: number, pdfInstance?: any) => {
    const pdf = pdfInstance || pdfJsDocRef.current;
    if (!pdf) return;

    for (let i = fromPage; i <= toPage; i++) {
      try {
        const page = await pdf.getPage(i);
        const dataUrl = await renderPageToDataUrl(page, 0.35, { type: 'image/webp', quality: 0.6 });
        
        setPages(prev => prev.map(p => p.pageNumber === i ? { ...p, dataUrl } : p));
      } catch (err) {
        console.error(`Error rendering page ${i}:`, err);
      }
    }

    setRenderedCount(toPage);
  };

  const loadMorePages = async () => {
    if (!pdfJsDocRef.current || renderedCount >= pages.length) return;
    setIsPreviewLoading(true);
    const nextLimit = Math.min(pages.length, renderedCount + CHUNK_SIZE);
    await renderChunk(renderedCount + 1, nextLimit);
    setIsPreviewLoading(false);
  };

  // Individual Page Rotation
  const rotateSinglePage = (pageNumber: number, direction: 'cw' | 'ccw') => {
    setPages(prev => prev.map(p => {
      if (p.pageNumber !== pageNumber) return p;
      const delta = direction === 'cw' ? 90 : -90;
      const addedRotation = ((p.addedRotation + delta) % 360 + 360) % 360;
      const effRot = calculateEffectiveRotation(p.originalRotation, addedRotation);
      const isLandscape = isPageLandscape(p.width, p.height, effRot);
      return { ...p, addedRotation, isLandscape };
    }));
  };

  // Batch Toolbar Rotations
  const rotateAllPages = (direction: 'cw' | 'ccw') => {
    const delta = direction === 'cw' ? 90 : -90;
    setPages(prev => prev.map(p => {
      const addedRotation = ((p.addedRotation + delta) % 360 + 360) % 360;
      const effRot = calculateEffectiveRotation(p.originalRotation, addedRotation);
      const isLandscape = isPageLandscape(p.width, p.height, effRot);
      return { ...p, addedRotation, isLandscape };
    }));
  };

  const rotateSelectedPages = (direction: 'cw' | 'ccw') => {
    if (selectedPages.length === 0) return;
    const delta = direction === 'cw' ? 90 : -90;
    const targetSet = new Set(selectedPages);
    setPages(prev => prev.map(p => {
      if (!targetSet.has(p.pageNumber)) return p;
      const addedRotation = ((p.addedRotation + delta) % 360 + 360) % 360;
      const effRot = calculateEffectiveRotation(p.originalRotation, addedRotation);
      const isLandscape = isPageLandscape(p.width, p.height, effRot);
      return { ...p, addedRotation, isLandscape };
    }));
  };

  const resetAllRotations = () => {
    setPages(prev => prev.map(p => ({
      ...p,
      addedRotation: 0,
      isLandscape: isPageLandscape(p.width, p.height, p.originalRotation)
    })));
  };

  // Batch Selection
  const togglePageSelection = (pageNumber: number) => {
    setSelectedPages(prev => 
      prev.includes(pageNumber) ? prev.filter(n => n !== pageNumber) : [...prev, pageNumber].sort((a, b) => a - b)
    );
  };

  const selectAll = () => {
    setSelectedPages(pages.map(p => p.pageNumber));
  };

  const deselectAll = () => {
    setSelectedPages([]);
  };

  const selectLandscapeOnly = () => {
    const landscapePages = pages.filter(p => p.isLandscape).map(p => p.pageNumber);
    setSelectedPages(landscapePages);
  };

  const selectPortraitOnly = () => {
    const portraitPages = pages.filter(p => !p.isLandscape).map(p => p.pageNumber);
    setSelectedPages(portraitPages);
  };

  // Quick Look
  const openQuickLook = useCallback(async (index: number) => {
    setQuickLookIndex(index);
    setIsQuickLookLoading(true);
    try {
      if (pdfJsDocRef.current) {
        const page = await pdfJsDocRef.current.getPage(index);
        const dataUrl = await renderPageToDataUrl(page, 1.4, { type: 'image/webp', quality: 0.85 });
        setQuickLookDataUrl(dataUrl);
      }
    } catch (err) {
      console.error('Quick look error:', err);
    } finally {
      setIsQuickLookLoading(false);
    }
  }, []);

  const closeQuickLook = () => {
    setQuickLookIndex(null);
    setQuickLookDataUrl(null);
  };

  const navigateQuickLook = useCallback((direction: 'prev' | 'next') => {
    if (quickLookIndex === null) return;
    const target = direction === 'prev' ? quickLookIndex - 1 : quickLookIndex + 1;
    if (target >= 1 && target <= pages.length) {
      openQuickLook(target);
    }
  }, [quickLookIndex, pages.length, openQuickLook]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (quickLookIndex === null) return;
      if (e.key === 'Escape') closeQuickLook();
      if (e.key === 'ArrowLeft') navigateQuickLook('prev');
      if (e.key === 'ArrowRight') navigateQuickLook('next');
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [quickLookIndex, navigateQuickLook]);

  // Save rotated PDF permanently
  const saveRotatedPdf = async () => {
    if (!file) return;
    setIsProcessing(true);

    try {
      const { PDFDocument, degrees } = await import('pdf-lib');
      const arrayBuffer = storedBufferRef.current 
        ? storedBufferRef.current.slice(0) 
        : await file.arrayBuffer();
      
      const pdf = await PDFDocument.load(arrayBuffer);
      const docPages = pdf.getPages();

      docPages.forEach((page, idx) => {
        const item = pages[idx];
        if (item) {
          const finalAngle = calculateEffectiveRotation(item.originalRotation, item.addedRotation);
          page.setRotation(degrees(finalAngle));
        }
      });

      const pdfBytes = await pdf.save();
      const blob = new Blob([pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
      
      const safeName = (outputName.trim() || 'rotated-document')
        .replace(/[^a-zA-Z0-9_\-]/g, '_')
        .replace(/\.pdf$/i, '');
      
      download(blob, `${safeName}.pdf`);
      toast.success(t('ui.save_download'));
    } catch (error) {
      console.error('Save PDF error:', error);
      toast.error(t('ui.error_rotate_failed'));
    } finally {
      setIsProcessing(false);
    }
  };

  const modifiedCount = countModifiedPages(pages);
  const currentQuickLookItem = quickLookIndex !== null ? pages[quickLookIndex - 1] : null;

  if (!file) {
    return <Dropzone onFilesSelected={handleFiles} accept="application/pdf" lang={lang} />;
  }

  return (
    <div className="flex flex-col lg:flex-row gap-8 min-h-[600px]">
      {/* Left Area: Visual Thumbnails & Multi-action Toolbar */}
      <div className="flex-1 flex flex-col bg-zinc-100 dark:bg-zinc-900 rounded-xl p-4 sm:p-6 border border-zinc-200 dark:border-zinc-800">
        
        {/* Top Control Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-zinc-200/80 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
              {pages.length} {t('ui.page')}
            </span>
            {modifiedCount > 0 && (
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-2xs">
                {modifiedCount} {t('ui.pages_modified')}
              </span>
            )}
            {selectedPages.length > 0 && (
              <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                {selectedPages.length} terpilih
              </span>
            )}
          </div>

          {/* Quick Selection Filters */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={selectAll}
              className="px-2.5 py-1 text-xs font-semibold rounded bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors cursor-pointer"
            >
              {t('ui.select_all')}
            </button>
            <button
              type="button"
              onClick={deselectAll}
              className="px-2.5 py-1 text-xs font-semibold rounded bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors cursor-pointer"
            >
              {t('ui.deselect_all')}
            </button>
            <button
              type="button"
              onClick={selectLandscapeOnly}
              className="px-2.5 py-1 text-xs font-semibold rounded bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors cursor-pointer"
            >
              {t('ui.select_landscape')}
            </button>
            <button
              type="button"
              onClick={selectPortraitOnly}
              className="px-2.5 py-1 text-xs font-semibold rounded bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors cursor-pointer"
            >
              {t('ui.select_portrait')}
            </button>
            {modifiedCount > 0 && (
              <button
                type="button"
                onClick={resetAllRotations}
                className="px-2.5 py-1 text-xs font-semibold rounded bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-900 hover:bg-rose-100 dark:hover:bg-rose-900/60 transition-colors cursor-pointer flex items-center gap-1"
              >
                <ResetIcon size={12} />
                <span>{t('ui.reset_rotation')}</span>
              </button>
            )}
          </div>
        </div>

        {/* Thumbnails Grid */}
        <div className="flex-1 overflow-y-auto max-h-[720px] pr-1 relative">
          {isPreviewLoading && pages.length === 0 && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-100/60 dark:bg-zinc-900/60 backdrop-blur-xs z-20">
              <div className="w-10 h-10 border-4 border-zinc-300 dark:border-zinc-700 border-t-zinc-900 dark:border-t-zinc-100 rounded-full animate-spin mb-4" />
              <p className="text-sm font-bold text-zinc-600 dark:text-zinc-300 animate-pulse">{t('ui.generating_previews')}</p>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-4 gap-4">
            {pages.map((item) => {
              const isSelected = selectedPages.includes(item.pageNumber);
              const isModified = (item.addedRotation % 360) !== 0;

              return (
                <div
                  key={item.pageNumber}
                  className={`relative aspect-[1/1.4] bg-white dark:bg-zinc-950 rounded-xl border-2 transition-all group overflow-hidden ${
                    isSelected
                      ? 'border-zinc-900 dark:border-zinc-100 ring-2 ring-zinc-900/10 dark:ring-zinc-100/20 shadow-xs'
                      : isModified
                      ? 'border-zinc-700 dark:border-zinc-300'
                      : 'border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                  }`}
                >
                  {/* Thumbnail Image with live CSS rotation */}
                  <div className="w-full h-full p-2 flex flex-col items-center justify-center overflow-hidden">
                    {item.dataUrl ? (
                      <div 
                        className="w-full h-full flex items-center justify-center transition-transform duration-300"
                        style={{ transform: `rotate(${item.addedRotation}deg)` }}
                      >
                        <img 
                          src={item.dataUrl} 
                          className="max-w-full max-h-full object-contain rounded shadow-2xs" 
                          alt="" 
                        />
                      </div>
                    ) : (
                      <div 
                        className="w-full h-full flex flex-col items-center justify-center bg-zinc-50 dark:bg-zinc-900/50 rounded border border-dashed border-zinc-200 dark:border-zinc-800 p-2 text-center transition-transform duration-300"
                        style={{ transform: `rotate(${item.addedRotation}deg)` }}
                      >
                        <FileText size={28} className="text-zinc-400 mb-1" />
                        <span className="text-xs font-mono font-bold text-zinc-600 dark:text-zinc-300">
                          {item.pageNumber}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Top-Right: Selection Checkbox */}
                  <button
                    type="button"
                    onClick={() => togglePageSelection(item.pageNumber)}
                    className={`absolute top-2 right-2 w-7 h-7 rounded-md border flex items-center justify-center transition-all cursor-pointer z-10 ${
                      isSelected 
                        ? 'bg-zinc-900 dark:bg-zinc-100 border-zinc-900 dark:border-zinc-100 text-white dark:text-zinc-900' 
                        : 'bg-white/90 dark:bg-zinc-900/90 border-zinc-300 dark:border-zinc-700 text-transparent hover:text-zinc-400'
                    }`}
                    aria-label={`${t('ui.page')} ${item.pageNumber}`}
                  >
                    <Check size={14} className={isSelected ? 'opacity-100 stroke-[3]' : 'opacity-0'} />
                  </button>

                  {/* Top-Left: Angle Badge (shown when rotated) */}
                  {isModified && (
                    <div className="absolute top-2 left-2 z-10">
                      <span className="px-1.5 py-0.5 rounded bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 text-[10px] font-mono font-bold shadow-2xs">
                        +{item.addedRotation}°
                      </span>
                    </div>
                  )}

                  {/* Bottom: Quick Actions Bar (Rotate ↺, Page #, Rotate ↻) */}
                  <div className="absolute bottom-0 inset-x-0 p-1.5 bg-gradient-to-t from-black/70 via-black/40 to-transparent flex items-center justify-between z-10">
                    <button
                      type="button"
                      onClick={() => rotateSinglePage(item.pageNumber, 'ccw')}
                      className="p-1 rounded bg-white/90 dark:bg-zinc-900/90 hover:bg-white text-zinc-800 dark:text-zinc-200 transition-colors cursor-pointer shadow-xs"
                      title={t('ui.rotate_left')}
                      aria-label={`${t('ui.rotate_left')} ${item.pageNumber}`}
                    >
                      <RotateCcw size={13} />
                    </button>

                    <span className="text-[11px] font-mono font-bold text-white px-1.5">
                      #{item.pageNumber}
                    </span>

                    <button
                      type="button"
                      onClick={() => rotateSinglePage(item.pageNumber, 'cw')}
                      className="p-1 rounded bg-white/90 dark:bg-zinc-900/90 hover:bg-white text-zinc-800 dark:text-zinc-200 transition-colors cursor-pointer shadow-xs"
                      title={t('ui.rotate_right')}
                      aria-label={`${t('ui.rotate_right')} ${item.pageNumber}`}
                    >
                      <RotateCw size={13} />
                    </button>
                  </div>

                  {/* Quick Look hover button */}
                  {item.dataUrl && (
                    <button
                      type="button"
                      onClick={() => openQuickLook(item.pageNumber)}
                      className="absolute inset-0 m-auto w-9 h-9 rounded-full bg-white/95 dark:bg-zinc-900/95 border border-zinc-300 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer shadow-md z-10"
                      title={t('ui.quick_look')}
                      aria-label={`${t('ui.quick_look')} ${item.pageNumber}`}
                    >
                      <Eye size={16} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Load More Pagination */}
          {renderedCount < pages.length && (
            <div className="flex items-center justify-center pt-6 pb-2">
              <button
                type="button"
                onClick={loadMorePages}
                disabled={isPreviewLoading}
                className="px-4 py-2 text-xs font-bold rounded-lg bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-700 transition-colors cursor-pointer shadow-xs disabled:opacity-50"
              >
                {t('ui.load_more_pages')} ({renderedCount} / {pages.length})
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Right Area: Rotate Controls & Sidebar */}
      <div className="w-full lg:w-88 space-y-6">
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 shadow-xs space-y-6">
          
          {/* Global Rotate Buttons */}
          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-2.5 flex items-center gap-1.5">
              <SlidersHorizontal size={14} />
              <span>Rotasi Cepat Dokumen</span>
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => rotateAllPages('ccw')}
                className="py-2.5 px-3 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg font-bold flex flex-col items-center justify-center gap-1 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer text-xs"
              >
                <RotateCcw size={16} />
                <span>{t('ui.rotate_all_left')}</span>
              </button>

              <button
                type="button"
                onClick={() => rotateAllPages('cw')}
                className="py-2.5 px-3 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg font-bold flex flex-col items-center justify-center gap-1 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer text-xs"
              >
                <RotateCw size={16} />
                <span>{t('ui.rotate_all_right')}</span>
              </button>
            </div>
          </div>

          {/* Selected Pages Actions */}
          {selectedPages.length > 0 && (
            <div className="p-3 bg-zinc-50 dark:bg-zinc-950 rounded-lg border border-zinc-200 dark:border-zinc-800 space-y-2">
              <div className="flex justify-between items-center text-xs font-bold text-zinc-700 dark:text-zinc-300">
                <span>Aksi Halaman Terpilih</span>
                <span className="font-mono text-zinc-900 dark:text-zinc-100">({selectedPages.length})</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => rotateSelectedPages('ccw')}
                  className="py-2 px-2 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-md font-semibold text-[11px] flex items-center justify-center gap-1 hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
                >
                  <RotateCcw size={13} />
                  <span>Kiri 90°</span>
                </button>
                <button
                  type="button"
                  onClick={() => rotateSelectedPages('cw')}
                  className="py-2 px-2 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-md font-semibold text-[11px] flex items-center justify-center gap-1 hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
                >
                  <RotateCw size={13} />
                  <span>Kanan 90°</span>
                </button>
              </div>
            </div>
          )}

          {/* Output Filename Field */}
          <div>
            <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-1.5 block">
              {t('ui.output_filename')}
            </label>
            <input
              type="text"
              value={outputName}
              onChange={(e) => setOutputName(e.target.value)}
              placeholder="rotated-document"
              className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-xs font-mono text-zinc-900 dark:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
            />
          </div>

          {/* Telemetry Summary Card */}
          <div className="p-4 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl space-y-2 text-xs">
            <div className="flex justify-between text-zinc-500 dark:text-zinc-400">
              <span>{t('ui.source_document')}</span>
              <span className="font-mono font-medium text-zinc-700 dark:text-zinc-300 truncate max-w-[130px]">
                {file.name}
              </span>
            </div>
            <div className="flex justify-between text-zinc-500 dark:text-zinc-400">
              <span>Total Halaman</span>
              <span className="font-mono font-bold text-zinc-900 dark:text-zinc-100">
                {pages.length}
              </span>
            </div>
            <div className="flex justify-between text-zinc-500 dark:text-zinc-400">
              <span>Halaman Diubah</span>
              <span className={`font-mono font-bold ${modifiedCount > 0 ? 'text-zinc-900 dark:text-zinc-100' : 'text-zinc-400'}`}>
                {modifiedCount}
              </span>
            </div>
          </div>

          {/* Save Action Buttons */}
          <div className="space-y-3 pt-2">
            <button 
              type="button"
              onClick={saveRotatedPdf}
              disabled={isProcessing}
              className="w-full py-3 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-lg font-bold flex items-center justify-center gap-2 hover:bg-zinc-800 dark:hover:bg-white transition-all shadow-xs disabled:opacity-50 cursor-pointer"
            >
              {isProcessing ? (
                <div className="w-5 h-5 border-2 border-zinc-300 border-t-zinc-900 dark:border-zinc-600 dark:border-t-zinc-100 rounded-full animate-spin" />
              ) : (
                <Download size={18} />
              )}
              <span>
                {isProcessing ? t('ui.saving_pdf') : t('ui.save_download')}
              </span>
            </button>

            <button 
              type="button"
              onClick={() => {
                setFile(null);
                setPages([]);
                pdfJsDocRef.current = null;
                storedBufferRef.current = null;
              }} 
              disabled={isProcessing}
              className="w-full py-2 bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-800 rounded-lg font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-all text-xs cursor-pointer"
            >
              {t('ui.select_another_file')}
            </button>
          </div>
        </div>

        <PrivacyShieldCard t={t} descKey="ui.split_privacy_desc" decorIcon={RotateCw} />
      </div>

      {/* Quick Look High-Res Modal */}
      {quickLookIndex !== null && currentQuickLookItem && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative bg-white dark:bg-zinc-900 rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200 dark:border-zinc-800">
              <div className="flex items-center gap-3">
                <span className="font-bold text-sm text-zinc-900 dark:text-zinc-100">
                  {t('ui.page')} {quickLookIndex} / {pages.length}
                </span>
                {currentQuickLookItem.addedRotation !== 0 && (
                  <span className="px-2 py-0.5 rounded bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 text-xs font-mono font-bold">
                    +{currentQuickLookItem.addedRotation}°
                  </span>
                )}
                <div className="flex items-center gap-1 ml-2">
                  <button
                    type="button"
                    onClick={() => rotateSinglePage(quickLookIndex, 'ccw')}
                    className="p-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 text-zinc-700 dark:text-zinc-300 cursor-pointer"
                    title={t('ui.rotate_left')}
                  >
                    <RotateCcw size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => rotateSinglePage(quickLookIndex, 'cw')}
                    className="p-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 text-zinc-700 dark:text-zinc-300 cursor-pointer"
                    title={t('ui.rotate_right')}
                  >
                    <RotateCw size={14} />
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={closeQuickLook}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors cursor-pointer"
                aria-label={t('ui.close')}
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Image Body with live rotation */}
            <div className="flex-1 overflow-auto p-6 flex items-center justify-center bg-zinc-100/50 dark:bg-zinc-950/50 min-h-[350px]">
              {isQuickLookLoading ? (
                <div className="flex flex-col items-center gap-2">
                  <div className="w-8 h-8 border-3 border-zinc-300 dark:border-zinc-700 border-t-zinc-900 dark:border-t-zinc-100 rounded-full animate-spin" />
                  <span className="text-xs text-zinc-500">{t('ui.generating_previews')}</span>
                </div>
              ) : quickLookDataUrl ? (
                <div 
                  className="transition-transform duration-300 flex items-center justify-center"
                  style={{ transform: `rotate(${currentQuickLookItem.addedRotation}deg)` }}
                >
                  <img 
                    src={quickLookDataUrl} 
                    alt={`${t('ui.page')} ${quickLookIndex}`} 
                    className="max-h-[65vh] object-contain rounded shadow-md border border-zinc-200 dark:border-zinc-800"
                  />
                </div>
              ) : null}
            </div>

            {/* Modal Footer Controls */}
            <div className="flex items-center justify-between px-6 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950">
              <button
                type="button"
                onClick={() => navigateQuickLook('prev')}
                disabled={quickLookIndex <= 1}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 disabled:opacity-30 cursor-pointer flex items-center gap-1"
              >
                <ChevronLeft size={14} />
                <span>Prev</span>
              </button>
              <span className="text-[11px] text-zinc-400 font-mono">
                {t('ui.close')} [Esc]
              </span>
              <button
                type="button"
                onClick={() => navigateQuickLook('next')}
                disabled={quickLookIndex >= pages.length}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 disabled:opacity-30 cursor-pointer flex items-center gap-1"
              >
                <span>Next</span>
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default withErrorBoundary(PdfRotate);
