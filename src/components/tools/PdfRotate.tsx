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
  LayoutGrid,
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
    'ui.pages_selected': 'pages selected',
    'ui.pages_count': 'Pages',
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
    'ui.page_prev': 'Previous',
    'ui.page_next': 'Next',
    'ui.rotate_left': '90° Left',
    'ui.rotate_right': '90° Right',
    'ui.quick_document_rotation': 'Quick Document Rotation',
    'ui.selected_pages_actions': 'Selected Pages Actions',
    'ui.total_pages': 'Total Pages',
    'ui.modified_pages_label': 'Modified Pages',
    'ui.rotate_tab_pages': 'Pages Grid',
    'ui.rotate_tab_controls': 'Rotate & Save',
    'ui.rotate_privacy_desc': 'Your PDF pages never leave your device. Page orientation changes and previews run 100% locally in your browser.',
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
    'ui.pages_selected': 'halaman terpilih',
    'ui.pages_count': 'Halaman',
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
    'ui.page_prev': 'Sebelumnya',
    'ui.page_next': 'Berikutnya',
    'ui.rotate_left': '90° ke Kiri',
    'ui.rotate_right': '90° ke Kanan',
    'ui.quick_document_rotation': 'Rotasi Cepat Dokumen',
    'ui.selected_pages_actions': 'Aksi Halaman Terpilih',
    'ui.total_pages': 'Total Halaman',
    'ui.modified_pages_label': 'Halaman Diubah',
    'ui.rotate_tab_pages': 'Grid Halaman',
    'ui.rotate_tab_controls': 'Rotasi & Simpan',
    'ui.rotate_privacy_desc': 'Halaman PDF Anda tetap berada di perangkat Anda. Pemutaran orientasi dan pratinjau diproses 100% lokal di peramban.',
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
    'ui.pages_selected': 'páginas seleccionadas',
    'ui.pages_count': 'Páginas',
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
    'ui.page_prev': 'Anterior',
    'ui.page_next': 'Siguiente',
    'ui.rotate_left': '90° a la Izquierda',
    'ui.rotate_right': '90° a la Derecha',
    'ui.quick_document_rotation': 'Rotación Rápida del Documento',
    'ui.selected_pages_actions': 'Acciones en Páginas Seleccionadas',
    'ui.total_pages': 'Páginas Totales',
    'ui.modified_pages_label': 'Páginas Modificadas',
    'ui.rotate_tab_pages': 'Páginas',
    'ui.rotate_tab_controls': 'Rotar y Guardar',
    'ui.rotate_privacy_desc': 'Sus páginas PDF nunca salen de su dispositivo. La rotación y vista previa se ejecutan 100% en su navegador.',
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
  const [mobileTab, setMobileTab] = useState<'pages' | 'controls'>('pages');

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

  const handleReset = () => {
    setFile(null);
    setPages([]);
    setSelectedPages([]);
    setRenderedCount(0);
    setOutputName('');
    setMobileTab('pages');
    pdfJsDocRef.current = null;
    storedBufferRef.current = null;
  };

  if (!file) {
    return (
      <div className="space-y-6">
        <Dropzone onFilesSelected={handleFiles} accept="application/pdf" lang={lang} />
        <PrivacyShieldCard t={t} descKey="ui.rotate_privacy_desc" decorIcon={RotateCw} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Workbench Bar */}
      <div className="bg-m3-surface-container rounded-[28px] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-m3-primary-container flex items-center justify-center shrink-0 text-m3-on-primary-container">
            <FileText size={20} />
          </div>
          <div className="min-w-0">
            <h3 className="font-bold text-m3-on-surface text-sm sm:text-base truncate">
              {file.name}
            </h3>
            <p className="text-xs text-m3-on-surface-variant tabular-nums">
              {(file.size / 1024).toFixed(1)} KB · {pages.length} {t('ui.pages_count')}
              {modifiedCount > 0 ? ` · ${modifiedCount} ${t('ui.pages_modified')}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:items-center gap-2.5 w-full sm:w-auto shrink-0">
          <button
            type="button"
            onClick={handleReset}
            disabled={isProcessing}
            className="tool-button-secondary min-h-[44px] w-full sm:w-auto px-4 py-2 text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <RotateCcw size={14} />
            <span>{t('ui.select_another_file')}</span>
          </button>

          <button
            type="button"
            onClick={saveRotatedPdf}
            disabled={isProcessing}
            className="tool-button-primary min-h-[44px] w-full sm:w-auto px-5 py-2 text-xs font-bold flex items-center justify-center gap-2 shadow-xs"
          >
            {isProcessing ? (
              <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
            ) : (
              <Download size={15} />
            )}
            <span>{isProcessing ? t('ui.saving_pdf') : t('ui.save_download')}</span>
          </button>
        </div>
      </div>

      {/* Mobile Segmented Tab Switcher (< 1024px) */}
      <div
        className="flex lg:hidden bg-m3-surface-container p-1 rounded-2xl gap-1"
        role="tablist"
        aria-label={t('ui.rotate_tab_pages')}
      >
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'pages'}
          onClick={() => setMobileTab('pages')}
          className={`flex-1 min-h-[44px] py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
            mobileTab === 'pages'
              ? 'bg-m3-primary text-m3-on-primary shadow-xs'
              : 'text-m3-on-surface-variant hover:text-m3-on-surface'
          }`}
        >
          <LayoutGrid size={15} />
          <span>{t('ui.rotate_tab_pages')}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'controls'}
          onClick={() => setMobileTab('controls')}
          className={`flex-1 min-h-[44px] py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
            mobileTab === 'controls'
              ? 'bg-m3-primary text-m3-on-primary shadow-xs'
              : 'text-m3-on-surface-variant hover:text-m3-on-surface'
          }`}
        >
          <SlidersHorizontal size={15} />
          <span>{t('ui.rotate_tab_controls')}</span>
        </button>
      </div>

      <div className="flex flex-col lg:flex-row lg:items-start gap-6">
        {/* Left Area: Visual Thumbnails & Multi-action Toolbar */}
        <div
          className={`flex-1 flex flex-col bg-m3-surface-container rounded-[28px] p-4 sm:p-6 ${
            mobileTab === 'pages' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {/* Top Control Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-m3-outline-variant/40">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-m3-on-surface-variant tabular-nums">
                {pages.length} {t('ui.pages_count')}
              </span>
              {modifiedCount > 0 && (
                <span className="text-xs font-semibold px-3 py-1 rounded-full bg-m3-tertiary-container text-m3-on-tertiary-container tabular-nums">
                  {modifiedCount} {t('ui.pages_modified')}
                </span>
              )}
              {selectedPages.length > 0 && (
                <span className="text-xs font-semibold px-3 py-1 rounded-full bg-m3-secondary-container text-m3-on-secondary-container tabular-nums">
                  {selectedPages.length} {t('ui.pages_selected')}
                </span>
              )}
            </div>

            {/* Quick Selection Filters */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={selectAll}
                className="min-h-[36px] px-3.5 py-1.5 text-xs font-semibold rounded-full bg-m3-surface-low text-m3-on-surface-variant hover:bg-m3-surface-high hover:text-m3-on-surface transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
              >
                {t('ui.select_all')}
              </button>
              <button
                type="button"
                onClick={deselectAll}
                className="min-h-[36px] px-3.5 py-1.5 text-xs font-semibold rounded-full bg-m3-surface-low text-m3-on-surface-variant hover:bg-m3-surface-high hover:text-m3-on-surface transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
              >
                {t('ui.deselect_all')}
              </button>
              <button
                type="button"
                onClick={selectLandscapeOnly}
                className="min-h-[36px] px-3.5 py-1.5 text-xs font-semibold rounded-full bg-m3-surface-low text-m3-on-surface-variant hover:bg-m3-surface-high hover:text-m3-on-surface transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
              >
                {t('ui.select_landscape')}
              </button>
              <button
                type="button"
                onClick={selectPortraitOnly}
                className="min-h-[36px] px-3.5 py-1.5 text-xs font-semibold rounded-full bg-m3-surface-low text-m3-on-surface-variant hover:bg-m3-surface-high hover:text-m3-on-surface transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
              >
                {t('ui.select_portrait')}
              </button>
              {modifiedCount > 0 && (
                <button
                  type="button"
                  onClick={resetAllRotations}
                  className="min-h-[36px] px-3.5 py-1.5 text-xs font-semibold rounded-full bg-m3-error-container text-m3-on-error-container hover:brightness-96 transition-all cursor-pointer flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-error"
                >
                  <RotateCcw size={13} />
                  <span>{t('ui.reset_rotation')}</span>
                </button>
              )}
            </div>
          </div>

          {/* Thumbnails Grid */}
          <div className="flex-1 overflow-y-auto max-h-[720px] pr-1 relative min-h-[260px]">
            {isPreviewLoading && pages.length === 0 && (
              <div
                role="status"
                aria-live="polite"
                className="absolute inset-0 flex flex-col items-center justify-center bg-m3-surface-container/90 z-20"
              >
                <div className="w-10 h-10 border-4 border-m3-primary/30 border-t-m3-primary rounded-full animate-spin mb-4" />
                <p className="text-sm font-bold text-m3-on-surface animate-pulse">{t('ui.generating_previews')}</p>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {pages.map((item) => {
                const isSelected = selectedPages.includes(item.pageNumber);
                const isModified = (item.addedRotation % 360) !== 0;

                return (
                  <div
                    key={item.pageNumber}
                    className={`relative aspect-[1/1.4] bg-m3-surface-lowest dark:bg-m3-surface-high rounded-2xl border-2 transition-all group overflow-hidden ${
                      isSelected
                        ? 'border-m3-primary ring-2 ring-m3-primary/30 shadow-xs'
                        : isModified
                        ? 'border-m3-tertiary'
                        : 'border-transparent hover:border-m3-outline-variant'
                    }`}
                  >
                    {/* Thumbnail Image with live CSS rotation */}
                    <div className="w-full h-full p-2.5 pt-11 pb-11 flex flex-col items-center justify-center overflow-hidden">
                      {item.dataUrl ? (
                        <div 
                          className="w-full h-full flex items-center justify-center transition-transform duration-300"
                          style={{ transform: `rotate(${item.addedRotation}deg)` }}
                        >
                          <img 
                            src={item.dataUrl} 
                            className="max-w-full max-h-full object-contain rounded shadow-2xs" 
                            alt={`${t('ui.page')} ${item.pageNumber}`}
                          />
                        </div>
                      ) : (
                        <div 
                          className="w-full h-full flex flex-col items-center justify-center bg-m3-surface-low rounded-xl border border-dashed border-m3-outline-variant p-2 text-center transition-transform duration-300"
                          style={{ transform: `rotate(${item.addedRotation}deg)` }}
                        >
                          <FileText size={28} className="text-m3-on-surface-variant mb-1" />
                          <span className="text-xs tabular-nums font-bold text-m3-on-surface-variant">
                            {item.pageNumber}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Top Overlay Controls Row: Quick View + Angle Badge (Left) & Selection Checkbox (Right) */}
                    <div className="absolute top-1.5 inset-x-1.5 flex items-center justify-between gap-1 z-10 pointer-events-none">
                      <div className="flex items-center gap-1 pointer-events-auto">
                        {item.dataUrl && (
                          <button
                            type="button"
                            onClick={() => openQuickLook(item.pageNumber)}
                            className="min-w-[36px] min-h-[36px] rounded-full bg-m3-surface-lowest/90 hover:bg-m3-secondary-container text-m3-on-surface hover:text-m3-on-secondary-container transition-colors flex items-center justify-center cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                            title={t('ui.quick_look')}
                            aria-label={`${t('ui.quick_look')} ${item.pageNumber}`}
                          >
                            <Eye size={15} />
                          </button>
                        )}
                        {isModified && (
                          <span className="px-2 py-0.5 rounded-full bg-m3-tertiary-container text-m3-on-tertiary-container text-[10px] tabular-nums font-bold shadow-2xs whitespace-nowrap">
                            +{item.addedRotation}°
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => togglePageSelection(item.pageNumber)}
                        aria-pressed={isSelected}
                        className={`pointer-events-auto min-w-[36px] min-h-[36px] rounded-full border flex items-center justify-center transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
                          isSelected 
                            ? 'bg-m3-primary border-m3-primary text-m3-on-primary' 
                            : 'bg-m3-surface-lowest/90 border-m3-outline-variant text-transparent hover:text-m3-on-surface-variant'
                        }`}
                        aria-label={`${t('ui.page')} ${item.pageNumber}`}
                      >
                        <Check size={15} className={isSelected ? 'opacity-100 stroke-[3]' : 'opacity-0'} />
                      </button>
                    </div>

                    {/* Bottom: Quick Actions Bar (Rotate CCW, Page #, Rotate CW) */}
                    <div className="absolute bottom-0 inset-x-0 p-1.5 bg-gradient-to-t from-black/75 via-black/40 to-transparent flex items-center justify-between z-10">
                      <button
                        type="button"
                        onClick={() => rotateSinglePage(item.pageNumber, 'ccw')}
                        className="min-w-[36px] min-h-[36px] rounded-full bg-m3-surface-lowest/95 hover:bg-m3-secondary-container text-m3-on-surface hover:text-m3-on-secondary-container transition-colors flex items-center justify-center cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                        title={t('ui.rotate_left')}
                        aria-label={`${t('ui.rotate_left')} ${item.pageNumber}`}
                      >
                        <RotateCcw size={15} />
                      </button>

                      <span className="text-xs tabular-nums font-bold text-white px-1.5">
                        #{item.pageNumber}
                      </span>

                      <button
                        type="button"
                        onClick={() => rotateSinglePage(item.pageNumber, 'cw')}
                        className="min-w-[36px] min-h-[36px] rounded-full bg-m3-surface-lowest/95 hover:bg-m3-secondary-container text-m3-on-surface hover:text-m3-on-secondary-container transition-colors flex items-center justify-center cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                        title={t('ui.rotate_right')}
                        aria-label={`${t('ui.rotate_right')} ${item.pageNumber}`}
                      >
                        <RotateCw size={15} />
                      </button>
                    </div>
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
                  className="tool-button-secondary min-h-[44px] text-xs py-2 flex items-center justify-center"
                >
                  {t('ui.load_more_pages')} ({renderedCount} / {pages.length})
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right Area: Rotate Controls & Sidebar */}
        <div
          className={`w-full lg:w-[360px] shrink-0 space-y-5 lg:sticky lg:top-6 ${
            mobileTab === 'controls' ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="bg-m3-surface-container rounded-[28px] p-5 sm:p-6 space-y-6">
            
            {/* Global Rotate Buttons */}
            <div>
              <span
                id="quick-rotation-label"
                className="text-xs font-bold uppercase tracking-wider text-m3-on-surface-variant mb-2.5 flex items-center gap-1.5"
              >
                <SlidersHorizontal size={14} className="text-m3-primary" />
                <span>{t('ui.quick_document_rotation')}</span>
              </span>
              <div
                className="grid grid-cols-2 gap-2.5"
                role="group"
                aria-labelledby="quick-rotation-label"
              >
                <button
                  type="button"
                  onClick={() => rotateAllPages('ccw')}
                  className="min-h-[64px] py-3.5 px-3 bg-m3-surface-low hover:bg-m3-surface-high rounded-2xl font-bold flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer text-xs text-m3-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                >
                  <RotateCcw size={17} className="text-m3-primary" />
                  <span>{t('ui.rotate_all_left')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => rotateAllPages('cw')}
                  className="min-h-[64px] py-3.5 px-3 bg-m3-surface-low hover:bg-m3-surface-high rounded-2xl font-bold flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer text-xs text-m3-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                >
                  <RotateCw size={17} className="text-m3-primary" />
                  <span>{t('ui.rotate_all_right')}</span>
                </button>
              </div>
            </div>

            {/* Selected Pages Actions */}
            {selectedPages.length > 0 && (
              <div className="p-4 bg-m3-secondary-container text-m3-on-secondary-container rounded-2xl space-y-2.5">
                <div className="flex justify-between items-center text-xs font-bold">
                  <span>{t('ui.selected_pages_actions')}</span>
                  <span className="tabular-nums">({selectedPages.length})</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => rotateSelectedPages('ccw')}
                    className="min-h-[40px] py-2 px-3 bg-m3-surface-lowest/90 text-m3-on-surface rounded-full font-semibold text-xs flex items-center justify-center gap-1.5 hover:bg-m3-surface-lowest transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                  >
                    <RotateCcw size={13} />
                    <span>{t('ui.rotate_left')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => rotateSelectedPages('cw')}
                    className="min-h-[40px] py-2 px-3 bg-m3-surface-lowest/90 text-m3-on-surface rounded-full font-semibold text-xs flex items-center justify-center gap-1.5 hover:bg-m3-surface-lowest transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                  >
                    <RotateCw size={13} />
                    <span>{t('ui.rotate_right')}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Output Filename Field */}
            <div>
              <label htmlFor="output-filename-input" className="text-xs font-bold text-m3-on-surface mb-1.5 block">
                {t('ui.output_filename')}
              </label>
              <input
                id="output-filename-input"
                type="text"
                value={outputName}
                onChange={(e) => setOutputName(e.target.value)}
                placeholder="rotated-document"
                className="w-full min-h-[42px] px-4 py-2.5 bg-m3-surface-high rounded-full text-xs font-medium text-m3-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
              />
            </div>

            {/* Telemetry Summary Card */}
            <div className="p-4 bg-m3-surface-low rounded-2xl space-y-2 text-xs">
              <div className="flex justify-between gap-2 text-m3-on-surface-variant">
                <span>{t('ui.source_document')}</span>
                <span className="font-medium text-m3-on-surface truncate max-w-[150px]">
                  {file.name}
                </span>
              </div>
              <div className="flex justify-between text-m3-on-surface-variant">
                <span>{t('ui.total_pages')}</span>
                <span className="tabular-nums font-bold text-m3-on-surface">
                  {pages.length}
                </span>
              </div>
              <div className="flex justify-between text-m3-on-surface-variant">
                <span>{t('ui.modified_pages_label')}</span>
                <span className={`tabular-nums font-bold ${modifiedCount > 0 ? 'text-m3-tertiary' : 'text-m3-on-surface-variant'}`}>
                  {modifiedCount}
                </span>
              </div>
            </div>

            {/* Save Action Buttons */}
            <div className="space-y-3 pt-1">
              <button 
                type="button"
                onClick={saveRotatedPdf}
                disabled={isProcessing}
                className="w-full min-h-[46px] tool-button-primary py-3 flex items-center justify-center gap-2 text-sm font-bold shadow-xs"
              >
                {isProcessing ? (
                  <div className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Download size={18} />
                )}
                <span>
                  {isProcessing ? t('ui.saving_pdf') : t('ui.save_download')}
                </span>
              </button>

              <button 
                type="button"
                onClick={handleReset} 
                disabled={isProcessing}
                className="w-full min-h-[44px] tool-button-secondary text-xs flex items-center justify-center gap-1.5"
              >
                <RotateCcw size={14} />
                <span>{t('ui.select_another_file')}</span>
              </button>
            </div>
          </div>

          <PrivacyShieldCard t={t} descKey="ui.rotate_privacy_desc" decorIcon={RotateCw} />
        </div>
      </div>

      {/* Quick Look High-Res Modal */}
      {quickLookIndex !== null && currentQuickLookItem && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`${t('ui.quick_look')} - ${t('ui.page')} ${quickLookIndex}`}
        >
          <div className="relative bg-m3-surface-high rounded-[22px] sm:rounded-[28px] max-w-2xl w-full max-h-[96dvh] sm:max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-4 py-2.5 sm:px-6 sm:py-4 border-b border-m3-outline-variant/40 shrink-0">
              <div className="flex items-center gap-2 sm:gap-3">
                <span className="font-bold text-xs sm:text-sm text-m3-on-surface tabular-nums">
                  {t('ui.page')} {quickLookIndex} / {pages.length}
                </span>
                {currentQuickLookItem.addedRotation !== 0 && (
                  <span className="px-2 sm:px-2.5 py-0.5 rounded-full bg-m3-tertiary-container text-m3-on-tertiary-container text-[11px] sm:text-xs tabular-nums font-bold">
                    +{currentQuickLookItem.addedRotation}°
                  </span>
                )}
                <div className="flex items-center gap-1.5 ml-1 sm:ml-2">
                  <button
                    type="button"
                    onClick={() => rotateSinglePage(quickLookIndex, 'ccw')}
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full bg-m3-surface-container hover:bg-m3-surface-highest text-m3-on-surface cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                    title={t('ui.rotate_left')}
                    aria-label={`${t('ui.rotate_left')} ${quickLookIndex}`}
                  >
                    <RotateCcw size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => rotateSinglePage(quickLookIndex, 'cw')}
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full bg-m3-surface-container hover:bg-m3-surface-highest text-m3-on-surface cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                    title={t('ui.rotate_right')}
                    aria-label={`${t('ui.rotate_right')} ${quickLookIndex}`}
                  >
                    <RotateCw size={16} />
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={closeQuickLook}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-m3-on-surface-variant hover:bg-m3-surface-highest hover:text-m3-on-surface transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                aria-label={t('ui.close')}
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Image Body with live rotation */}
            <div className="flex-1 min-h-0 overflow-auto p-3 sm:p-6 flex items-center justify-center bg-m3-surface">
              {isQuickLookLoading ? (
                <div role="status" aria-live="polite" className="flex flex-col items-center gap-2">
                  <div className="w-8 h-8 border-3 border-m3-primary/30 border-t-m3-primary rounded-full animate-spin" />
                  <span className="text-xs text-m3-on-surface-variant">{t('ui.generating_previews')}</span>
                </div>
              ) : quickLookDataUrl ? (
                <div 
                  className="transition-transform duration-300 flex items-center justify-center max-h-[56dvh] sm:max-h-[65vh] max-w-full drop-shadow-md"
                  style={{ transform: `rotate(${currentQuickLookItem.addedRotation}deg)` }}
                >
                  <img 
                    src={quickLookDataUrl} 
                    alt={`${t('ui.page')} ${quickLookIndex}`} 
                    className="max-h-[56dvh] sm:max-h-[65vh] max-w-full object-contain rounded-xl sm:rounded-2xl"
                  />
                </div>
              ) : null}
            </div>

            {/* Modal Footer Controls */}
            <div className="flex items-center justify-between px-4 py-2.5 sm:px-6 sm:py-3.5 border-t border-m3-outline-variant/40 bg-m3-surface-container shrink-0">
              <button
                type="button"
                onClick={() => navigateQuickLook('prev')}
                disabled={quickLookIndex <= 1}
                className="min-h-[38px] px-3.5 sm:px-4 py-1.5 rounded-full text-xs font-semibold bg-m3-surface-high text-m3-on-surface hover:bg-m3-surface-highest disabled:opacity-30 cursor-pointer flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
              >
                <ChevronLeft size={14} />
                <span>{t('ui.page_prev')}</span>
              </button>
              <span className="text-[11px] text-m3-on-surface-variant font-mono">
                {t('ui.close')} [Esc]
              </span>
              <button
                type="button"
                onClick={() => navigateQuickLook('next')}
                disabled={quickLookIndex >= pages.length}
                className="min-h-[38px] px-3.5 sm:px-4 py-1.5 rounded-full text-xs font-semibold bg-m3-surface-high text-m3-on-surface hover:bg-m3-surface-highest disabled:opacity-30 cursor-pointer flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
              >
                <span>{t('ui.page_next')}</span>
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
