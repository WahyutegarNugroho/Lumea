import { withErrorBoundary } from '../ui/withErrorBoundary';
import { PrivacyShieldCard } from '../ui/PrivacyShieldCard';
import toast from 'react-hot-toast';
import { useState, useRef, useEffect, useCallback } from 'react';
import { Dropzone } from '../ui/Dropzone';
import { 
  Scissors, 
  CheckCircle2, 
  Plus, 
  X, 
  Layers, 
  Grid, 
  Files, 
  Eye, 
  Download, 
  Archive, 
  FileText, 
  ChevronLeft, 
  ChevronRight,
  Check
} from 'lucide-react';
import { useTranslations } from '../../lib/i18n';
import { useDownload } from '../../lib/hooks/useDownload';
import { loadPdfjs, renderPageToDataUrl } from '../../lib/pdfUtils';
import { zipSync } from 'fflate';

interface Props {
  lang?: string;
}

export interface SplitRange {
  from: number;
  to: number;
}

export interface PagePreview {
  index: number;
  dataUrl: string;
}

export type SplitMode = 'ranges' | 'extract' | 'all';
export type ExtractFormat = 'single' | 'multiple';

const FALLBACKS: Record<string, Record<string, string>> = {
  en: {
    'ui.split_mode_ranges': 'By Ranges',
    'ui.split_mode_extract': 'Extract Pages',
    'ui.split_mode_all': 'Every Page',
    'ui.extract_single_pdf': '1 Combined PDF',
    'ui.extract_separate_pdf': 'Separate PDFs (ZIP)',
    'ui.range_part_prefix': 'Part',
    'ui.load_more_pages': 'Load More Pages',
    'ui.show_all_pages': 'Show All Pages',
    'ui.files_to_generate': 'Files to generate:',
    'ui.output_format': 'Output format:',
    'ui.zip_archive': 'ZIP Archive',
    'ui.single_pdf': 'Single PDF',
    'ui.split_progress': 'Processing...',
    'ui.creating_zip': 'Creating ZIP archive...',
    'ui.error_no_ranges': 'Please define at least one valid page range.',
    'ui.source_document': 'Source Document',
    'ui.output_filename': 'Output file name',
    'ui.select_all': 'Select All',
    'ui.deselect_all': 'Deselect',
    'ui.select_odd': 'Odd Pages',
    'ui.select_even': 'Even Pages',
    'ui.invert_selection': 'Invert',
    'ui.quick_look': 'Quick View',
    'ui.split_pdf': 'Split PDF',
    'ui.change_pdf': 'Change PDF',
    'ui.split_range': 'Split by Range',
    'ui.to': 'to',
    'ui.add_range': 'Add range',
    'ui.remove_range': 'Remove range',
    'ui.pages_selected': 'pages selected',
    'ui.select_pages': 'Select pages',
    'ui.page': 'Page',
    'ui.generating_previews': 'Loading pages...'
  },
  id: {
    'ui.split_mode_ranges': 'Per Rentang',
    'ui.split_mode_extract': 'Ekstrak',
    'ui.split_mode_all': 'Tiap Halaman',
    'ui.extract_single_pdf': '1 PDF Gabungan',
    'ui.extract_separate_pdf': 'File PDF Terpisah (ZIP)',
    'ui.range_part_prefix': 'Bagian',
    'ui.load_more_pages': 'Muat Halaman Berikutnya',
    'ui.show_all_pages': 'Tampilkan Semua Halaman',
    'ui.files_to_generate': 'File yang dihasilkan:',
    'ui.output_format': 'Format keluaran:',
    'ui.zip_archive': 'Arsip ZIP',
    'ui.single_pdf': 'PDF Tunggal',
    'ui.split_progress': 'Memproses berkas...',
    'ui.creating_zip': 'Mengemas arsip ZIP...',
    'ui.error_no_ranges': 'Tentukan minimal satu rentang halaman yang valid.',
    'ui.source_document': 'Dokumen Sumber',
    'ui.output_filename': 'Nama file hasil',
    'ui.select_all': 'Pilih Semua',
    'ui.deselect_all': 'Batal Pilih',
    'ui.select_odd': 'Halaman Ganjil',
    'ui.select_even': 'Halaman Genap',
    'ui.invert_selection': 'Balikkan Pilihan',
    'ui.quick_look': 'Perbesar',
    'ui.split_pdf': 'Pisahkan PDF',
    'ui.change_pdf': 'Ganti PDF',
    'ui.split_range': 'Pisahkan per Rentang',
    'ui.to': 'sampai',
    'ui.add_range': 'Tambah rentang',
    'ui.remove_range': 'Hapus rentang',
    'ui.pages_selected': 'halaman terpilih',
    'ui.select_pages': 'Pilih halaman',
    'ui.page': 'Halaman',
    'ui.generating_previews': 'Memuat pratinjau...'
  },
  es: {
    'ui.split_mode_ranges': 'Por Rangos',
    'ui.split_mode_extract': 'Extraer',
    'ui.split_mode_all': 'Cada Página',
    'ui.extract_single_pdf': '1 PDF Combinado',
    'ui.extract_separate_pdf': 'PDFs Separados (ZIP)',
    'ui.range_part_prefix': 'Parte',
    'ui.load_more_pages': 'Cargar más páginas',
    'ui.show_all_pages': 'Mostrar todas las páginas',
    'ui.files_to_generate': 'Archivos a generar:',
    'ui.output_format': 'Formato de salida:',
    'ui.zip_archive': 'Archivo ZIP',
    'ui.single_pdf': 'PDF Individual',
    'ui.split_progress': 'Procesando archivo...',
    'ui.creating_zip': 'Creando archivo ZIP...',
    'ui.error_no_ranges': 'Defina al menos un rango de páginas válido.',
    'ui.source_document': 'Documento de Origen',
    'ui.output_filename': 'Nombre del archivo',
    'ui.select_all': 'Seleccionar todo',
    'ui.deselect_all': 'Deseleccionar',
    'ui.select_odd': 'Páginas impares',
    'ui.select_even': 'Páginas pares',
    'ui.invert_selection': 'Invertir selección',
    'ui.quick_look': 'Vista previa',
    'ui.split_pdf': 'Dividir PDF',
    'ui.change_pdf': 'Cambiar PDF',
    'ui.split_range': 'Dividir por rango',
    'ui.to': 'a',
    'ui.add_range': 'Añadir rango',
    'ui.remove_range': 'Eliminar rango',
    'ui.pages_selected': 'páginas seleccionadas',
    'ui.select_pages': 'Seleccionar páginas',
    'ui.page': 'Página',
    'ui.generating_previews': 'Cargando páginas...'
  }
};

/**
 * Normalizes ranges so that numbers are clamped between 1 and maxPages,
 * and only valid (from <= to) ranges are retained.
 */
export function normalizeRanges(ranges: SplitRange[], maxPages: number): SplitRange[] {
  if (maxPages <= 0) return [];
  return ranges
    .map(r => ({
      from: Math.max(1, Math.min(maxPages, Math.floor(r.from || 1))),
      to: Math.max(1, Math.min(maxPages, Math.floor(r.to || 1)))
    }))
    .filter(r => r.from <= r.to);
}

/**
 * Returns 1-based part index (1, 2, ...) if pageNum falls within any range, or null.
 */
export function getRangePartForPage(pageNum: number, validRanges: SplitRange[]): number | null {
  for (let i = 0; i < validRanges.length; i++) {
    const r = validRanges[i];
    if (pageNum >= r.from && pageNum <= r.to) {
      return i + 1;
    }
  }
  return null;
}

/**
 * Pure helper to compute output summary plan (files count, included pages, zip format).
 */
export function calculateSplitPlan(
  mode: SplitMode,
  ranges: SplitRange[],
  selectedPages: number[],
  totalPages: number,
  extractFormat: ExtractFormat
): { fileCount: number; pagesIncluded: number; isZip: boolean } {
  if (totalPages <= 0) {
    return { fileCount: 0, pagesIncluded: 0, isZip: false };
  }

  if (mode === 'all') {
    return {
      fileCount: totalPages,
      pagesIncluded: totalPages,
      isZip: totalPages > 1
    };
  }

  if (mode === 'extract') {
    const count = selectedPages.length;
    const isZip = extractFormat === 'multiple' && count > 1;
    return {
      fileCount: extractFormat === 'multiple' ? count : (count > 0 ? 1 : 0),
      pagesIncluded: count,
      isZip
    };
  }

  // mode === 'ranges'
  const valid = normalizeRanges(ranges, totalPages);
  let totalCount = 0;
  valid.forEach(r => {
    totalCount += (r.to - r.from + 1);
  });

  return {
    fileCount: valid.length,
    pagesIncluded: totalCount,
    isZip: valid.length > 1
  };
}

const CHUNK_SIZE = 16;

function PdfSplit({ lang = 'en' }: Props) {
  const rawT = useTranslations(lang);
  const safeLang = (['en', 'id', 'es'].includes(lang) ? lang : 'en') as 'en' | 'id' | 'es';

  // Resilient translation wrapper with built-in fallbacks to prevent raw keys from leaking
  const t = useCallback((key: string): string => {
    const val = rawT(key);
    if (!val || val === key || val.startsWith('ui.') || val.startsWith('tool.')) {
      return FALLBACKS[safeLang]?.[key] || FALLBACKS.en[key] || key;
    }
    return val;
  }, [rawT, safeLang]);

  const { download } = useDownload();
  
  const [file, setFile] = useState<File | null>(null);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [previews, setPreviews] = useState<PagePreview[]>([]);
  const [renderedCount, setRenderedCount] = useState<number>(0);
  const [selectedPages, setSelectedPages] = useState<number[]>([]);
  const [ranges, setRanges] = useState<SplitRange[]>([{ from: 1, to: 1 }]);
  const [mode, setMode] = useState<SplitMode>('ranges');
  const [extractFormat, setExtractFormat] = useState<ExtractFormat>('single');
  const [outputName, setOutputName] = useState<string>('');
  
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressPercent, setProgressPercent] = useState<number>(0);
  const [progressStage, setProgressStage] = useState<string>('');
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);

  // Quick Look state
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
    setOutputName(baseName);
    await initPdf(selectedFile);
  };

  const initPdf = async (targetFile: File) => {
    setIsPreviewLoading(true);
    setPreviews([]);
    setRenderedCount(0);
    setSelectedPages([]);

    try {
      // 1. Immediately read ArrayBuffer
      const arrayBuffer = await targetFile.arrayBuffer();
      storedBufferRef.current = arrayBuffer;

      // 2. Load page count with pdf-lib synchronously/offline first (immune to worker issues)
      const { PDFDocument } = await import('pdf-lib');
      const pdfDoc = await PDFDocument.load(arrayBuffer.slice(0));
      const total = pdfDoc.getPageCount();

      setTotalPages(total);
      setRanges([{ from: 1, to: total }]);

      // Populate initial placeholder previews so user immediately sees cards
      const initialPlaceholders: PagePreview[] = [];
      const initialChunk = Math.min(total, CHUNK_SIZE);
      for (let p = 1; p <= initialChunk; p++) {
        initialPlaceholders.push({ index: p, dataUrl: '' });
      }
      setPreviews(initialPlaceholders);

      // 3. Render high-res canvas previews with pdfjs
      try {
        const pdfjsLib = await loadPdfjs();
        const pdf = await pdfjsLib.getDocument({ 
          data: new Uint8Array(arrayBuffer.slice(0)) 
        }).promise;
        pdfJsDocRef.current = pdf;
        await renderChunk(1, initialChunk, pdf);
      } catch (renderErr) {
        console.warn('PDF.js thumbnail render warning, placeholders active:', renderErr);
        setRenderedCount(initialChunk);
      }
    } catch (error) {
      console.error('Init PDF error:', error);
      toast.error(t('ui.error_split_failed'));
    } finally {
      setIsPreviewLoading(false);
    }
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const renderChunk = async (fromPage: number, toPage: number, pdfInstance?: any) => {
    const pdf = pdfInstance || pdfJsDocRef.current;
    if (!pdf) return;

    const newPreviews: PagePreview[] = [];
    for (let i = fromPage; i <= toPage; i++) {
      try {
        const page = await pdf.getPage(i);
        const dataUrl = await renderPageToDataUrl(page, 0.35, { type: 'image/webp', quality: 0.6 });
        newPreviews.push({ index: i, dataUrl });
      } catch (err) {
        console.error(`Error rendering page ${i}:`, err);
        newPreviews.push({ index: i, dataUrl: '' });
      }
    }

    setPreviews(prev => {
      const map = new Map<number, string>();
      prev.forEach(p => map.set(p.index, p.dataUrl));
      newPreviews.forEach(p => map.set(p.index, p.dataUrl));
      
      const merged: PagePreview[] = [];
      map.forEach((dataUrl, index) => merged.push({ index, dataUrl }));
      return merged.sort((a, b) => a.index - b.index);
    });
    setRenderedCount(toPage);
  };

  const loadMorePages = async () => {
    if (!pdfJsDocRef.current || renderedCount >= totalPages) return;
    setIsPreviewLoading(true);
    const nextLimit = Math.min(totalPages, renderedCount + CHUNK_SIZE);
    await renderChunk(renderedCount + 1, nextLimit);
    setIsPreviewLoading(false);
  };

  const loadAllPages = async () => {
    if (!pdfJsDocRef.current || renderedCount >= totalPages) return;
    setIsPreviewLoading(true);
    await renderChunk(renderedCount + 1, totalPages);
    setIsPreviewLoading(false);
  };

  const togglePageSelection = (index: number) => {
    setSelectedPages(prev => 
      prev.includes(index) ? prev.filter(p => p !== index) : [...prev, index].sort((a, b) => a - b)
    );
  };

  // Batch actions
  const selectAll = () => {
    setSelectedPages(Array.from({ length: totalPages }, (_, i) => i + 1));
  };

  const deselectAll = () => {
    setSelectedPages([]);
  };

  const selectOdd = () => {
    const odd: number[] = [];
    for (let i = 1; i <= totalPages; i += 2) odd.push(i);
    setSelectedPages(odd);
  };

  const selectEven = () => {
    const even: number[] = [];
    for (let i = 2; i <= totalPages; i += 2) even.push(i);
    setSelectedPages(even);
  };

  const invertSelection = () => {
    const currentSet = new Set(selectedPages);
    const inverted: number[] = [];
    for (let i = 1; i <= totalPages; i++) {
      if (!currentSet.has(i)) inverted.push(i);
    }
    setSelectedPages(inverted);
  };

  // Ranges actions
  const addRange = () => {
    const lastRange = ranges[ranges.length - 1];
    const newFrom = lastRange ? Math.min(totalPages, lastRange.to + 1) : 1;
    const newTo = Math.min(totalPages, newFrom + 1);
    setRanges([...ranges, { from: newFrom, to: newTo }]);
  };

  const removeRange = (idx: number) => {
    if (ranges.length <= 1) return;
    setRanges(ranges.filter((_, i) => i !== idx));
  };

  const updateRange = (idx: number, field: 'from' | 'to', value: number) => {
    const updated = [...ranges];
    updated[idx] = { ...updated[idx], [field]: value };
    setRanges(updated);
  };

  // Quick look modal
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
    if (target >= 1 && target <= totalPages) {
      openQuickLook(target);
    }
  }, [quickLookIndex, totalPages, openQuickLook]);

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

  // Execute Split
  const splitPdf = async () => {
    if (!file) return;

    const validRanges = normalizeRanges(ranges, totalPages);
    if (mode === 'ranges' && validRanges.length === 0) {
      toast.error(t('ui.error_no_ranges'));
      return;
    }

    if (mode === 'extract' && selectedPages.length === 0) {
      toast.error(t('ui.error_select_page'));
      return;
    }

    setIsProcessing(true);
    setProgressPercent(5);
    setProgressStage(t('ui.split_progress'));

    try {
      const { PDFDocument } = await import('pdf-lib');
      const arrayBuffer = storedBufferRef.current ? storedBufferRef.current.slice(0) : await file.arrayBuffer();
      const sourcePdf = await PDFDocument.load(arrayBuffer);

      const safeBase = (outputName.trim() || 'split').replace(/[^a-zA-Z0-9_\-]/g, '_');

      // MODE 1: RANGES
      if (mode === 'ranges') {
        const zipFiles: Record<string, Uint8Array> = {};

        for (let rIdx = 0; rIdx < validRanges.length; rIdx++) {
          const r = validRanges[rIdx];
          const newDoc = await PDFDocument.create();
          const pageIndexes: number[] = [];
          for (let p = r.from; p <= r.to; p++) {
            pageIndexes.push(p - 1);
          }

          const copied = await newDoc.copyPages(sourcePdf, pageIndexes);
          copied.forEach(page => newDoc.addPage(page));
          const pdfBytes = await newDoc.save();

          const partName = `${safeBase}-part-${rIdx + 1}.pdf`;
          zipFiles[partName] = new Uint8Array(pdfBytes);

          const percent = Math.round(((rIdx + 1) / validRanges.length) * 80);
          setProgressPercent(5 + percent);
        }

        if (validRanges.length === 1) {
          const singleKey = Object.keys(zipFiles)[0];
          const blob = new Blob([zipFiles[singleKey].buffer as ArrayBuffer], { type: 'application/pdf' });
          download(blob, singleKey);
        } else {
          setProgressStage(t('ui.creating_zip'));
          const zipped = zipSync(zipFiles);
          const zipBlob = new Blob([zipped.buffer as ArrayBuffer], { type: 'application/zip' });
          download(zipBlob, `${safeBase}-parts.zip`);
        }
      } 
      // MODE 2: EXTRACT PAGES
      else if (mode === 'extract') {
        if (extractFormat === 'single') {
          const newDoc = await PDFDocument.create();
          const pageIndexes = selectedPages.map(p => p - 1);
          const copied = await newDoc.copyPages(sourcePdf, pageIndexes);
          copied.forEach(page => newDoc.addPage(page));
          const pdfBytes = await newDoc.save();

          setProgressPercent(90);
          const blob = new Blob([pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
          download(blob, `${safeBase}-extracted.pdf`);
        } else {
          // Multiple PDFs -> ZIP
          const zipFiles: Record<string, Uint8Array> = {};
          for (let i = 0; i < selectedPages.length; i++) {
            const pageNum = selectedPages[i];
            const newDoc = await PDFDocument.create();
            const [copied] = await newDoc.copyPages(sourcePdf, [pageNum - 1]);
            newDoc.addPage(copied);
            const pdfBytes = await newDoc.save();

            zipFiles[`${safeBase}-page-${pageNum}.pdf`] = new Uint8Array(pdfBytes);
            const percent = Math.round(((i + 1) / selectedPages.length) * 80);
            setProgressPercent(5 + percent);
          }

          setProgressStage(t('ui.creating_zip'));
          const zipped = zipSync(zipFiles);
          const zipBlob = new Blob([zipped.buffer as ArrayBuffer], { type: 'application/zip' });
          download(zipBlob, `${safeBase}-pages.zip`);
        }
      } 
      // MODE 3: ALL PAGES
      else if (mode === 'all') {
        const zipFiles: Record<string, Uint8Array> = {};
        for (let i = 0; i < totalPages; i++) {
          const newDoc = await PDFDocument.create();
          const [copied] = await newDoc.copyPages(sourcePdf, [i]);
          newDoc.addPage(copied);
          const pdfBytes = await newDoc.save();

          zipFiles[`${safeBase}-page-${i + 1}.pdf`] = new Uint8Array(pdfBytes);
          const percent = Math.round(((i + 1) / totalPages) * 80);
          setProgressPercent(5 + percent);
        }

        setProgressStage(t('ui.creating_zip'));
        const zipped = zipSync(zipFiles);
        const zipBlob = new Blob([zipped.buffer as ArrayBuffer], { type: 'application/zip' });
        download(zipBlob, `${safeBase}-all-pages.zip`);
      }

      setProgressPercent(100);
      toast.success(t('ui.split_pdf'));
    } catch (error) {
      console.error('Split error:', error);
      toast.error(`${t('ui.error_split_failed')}: ${error instanceof Error ? error.message : ''}`);
    } finally {
      setIsProcessing(false);
      setProgressPercent(0);
      setProgressStage('');
    }
  };

  const validRanges = normalizeRanges(ranges, totalPages);
  const plan = calculateSplitPlan(mode, ranges, selectedPages, totalPages, extractFormat);

  if (!file) {
    return <Dropzone onFilesSelected={handleFiles} accept="application/pdf" lang={lang} />;
  }

  return (
    <div className="flex flex-col lg:flex-row gap-8 min-h-[600px]">
      {/* Left Area: Visual Previews & Batch Toolbar */}
      <div className="flex-1 flex flex-col bg-zinc-100 dark:bg-zinc-900 rounded-xl p-4 sm:p-6 border border-zinc-200 dark:border-zinc-800">
        
        {/* Top Header / Batch Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-zinc-200/80 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
              {totalPages} {t('ui.page')}
            </span>
            {mode === 'extract' && (
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900">
                {selectedPages.length} {t('ui.pages_selected')}
              </span>
            )}
          </div>

          {mode === 'extract' && (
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
                onClick={selectOdd}
                className="px-2.5 py-1 text-xs font-semibold rounded bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors cursor-pointer"
              >
                {t('ui.select_odd')}
              </button>
              <button
                type="button"
                onClick={selectEven}
                className="px-2.5 py-1 text-xs font-semibold rounded bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors cursor-pointer"
              >
                {t('ui.select_even')}
              </button>
              <button
                type="button"
                onClick={invertSelection}
                className="px-2.5 py-1 text-xs font-semibold rounded bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors cursor-pointer"
              >
                {t('ui.invert_selection')}
              </button>
            </div>
          )}
        </div>

        {/* Previews Grid */}
        <div className="flex-1 overflow-y-auto max-h-[720px] pr-1 relative">
          {isPreviewLoading && previews.length === 0 && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-100/60 dark:bg-zinc-900/60 backdrop-blur-xs z-20">
              <div className="w-10 h-10 border-4 border-zinc-300 dark:border-zinc-700 border-t-zinc-900 dark:border-t-zinc-100 rounded-full animate-spin mb-4" />
              <p className="text-sm font-bold text-zinc-600 dark:text-zinc-300 animate-pulse">{t('ui.generating_previews')}</p>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-4 gap-4">
            {previews.map((preview) => {
              const isSelected = selectedPages.includes(preview.index);
              const partNum = mode === 'ranges' ? getRangePartForPage(preview.index, validRanges) : null;
              const isInRange = partNum !== null;

              return (
                <div
                  key={preview.index}
                  className={`relative aspect-[1/1.4] bg-white dark:bg-zinc-950 rounded-xl border-2 transition-all group overflow-hidden ${
                    mode === 'extract'
                      ? isSelected
                        ? 'border-zinc-900 dark:border-zinc-100 ring-2 ring-zinc-900/10 dark:ring-zinc-100/20 shadow-sm'
                        : 'border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                      : mode === 'ranges'
                      ? isInRange
                        ? 'border-zinc-900 dark:border-zinc-100 ring-2 ring-zinc-900/10 dark:ring-zinc-100/20'
                        : 'border-zinc-200 dark:border-zinc-800 opacity-60'
                      : 'border-zinc-200 dark:border-zinc-800'
                  }`}
                >
                  {/* Click target for selection or visual display */}
                  {mode === 'extract' ? (
                    <button
                      type="button"
                      onClick={() => togglePageSelection(preview.index)}
                      aria-pressed={isSelected}
                      aria-label={`${t('ui.page')} ${preview.index}`}
                      className="w-full h-full p-2 flex flex-col items-center justify-center cursor-pointer focus-visible:outline-none"
                    >
                      {preview.dataUrl ? (
                        <img src={preview.dataUrl} className="w-full h-full object-contain rounded" alt="" />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center bg-zinc-50 dark:bg-zinc-900/50 rounded border border-dashed border-zinc-200 dark:border-zinc-800 p-2 text-center">
                          <FileText size={28} className="text-zinc-400 mb-1" />
                          <span className="text-xs font-mono font-bold text-zinc-600 dark:text-zinc-300">
                            {preview.index}
                          </span>
                        </div>
                      )}
                    </button>
                  ) : (
                    <div className="w-full h-full p-2 flex flex-col items-center justify-center">
                      {preview.dataUrl ? (
                        <img src={preview.dataUrl} className="w-full h-full object-contain rounded" alt="" />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center bg-zinc-50 dark:bg-zinc-900/50 rounded border border-dashed border-zinc-200 dark:border-zinc-800 p-2 text-center">
                          <FileText size={28} className="text-zinc-400 mb-1" />
                          <span className="text-xs font-mono font-bold text-zinc-600 dark:text-zinc-300">
                            {preview.index}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Page number badge */}
                  <div className="absolute bottom-2 left-2 px-2 py-0.5 bg-zinc-900/90 text-white text-[11px] font-mono font-bold rounded">
                    {preview.index}
                  </div>

                  {/* Mode Extract: Selection Checkbox */}
                  {mode === 'extract' && (
                    <button
                      type="button"
                      onClick={() => togglePageSelection(preview.index)}
                      className={`absolute top-2 right-2 w-7 h-7 rounded-md border flex items-center justify-center transition-all cursor-pointer ${
                        isSelected 
                          ? 'bg-zinc-900 dark:bg-zinc-100 border-zinc-900 dark:border-zinc-100 text-white dark:text-zinc-900' 
                          : 'bg-white/90 dark:bg-zinc-900/90 border-zinc-300 dark:border-zinc-700 text-transparent hover:text-zinc-400'
                      }`}
                      aria-label={`${t('ui.page')} ${preview.index}`}
                    >
                      <Check size={14} className={isSelected ? 'opacity-100 stroke-[3]' : 'opacity-0'} />
                    </button>
                  )}

                  {/* Mode Ranges: Part Badge */}
                  {mode === 'ranges' && isInRange && (
                    <div className="absolute top-2 right-2 px-2 py-0.5 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-[10px] font-bold rounded shadow-xs">
                      {t('ui.range_part_prefix')} {partNum}
                    </div>
                  )}

                  {/* Quick Look hover button */}
                  {preview.dataUrl && (
                    <button
                      type="button"
                      onClick={() => openQuickLook(preview.index)}
                      className="absolute top-2 left-2 p-1.5 rounded-md bg-white/90 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 opacity-0 group-hover:opacity-100 transition-opacity hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer shadow-xs"
                      title={t('ui.quick_look')}
                      aria-label={`${t('ui.quick_look')} ${preview.index}`}
                    >
                      <Eye size={14} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Load More Pagination Bar */}
          {renderedCount < totalPages && (
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-6 pb-2">
              <button
                type="button"
                onClick={loadMorePages}
                disabled={isPreviewLoading}
                className="px-4 py-2 text-xs font-bold rounded-lg bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-700 transition-colors cursor-pointer shadow-xs disabled:opacity-50"
              >
                {t('ui.load_more_pages')} ({renderedCount} / {totalPages})
              </button>
              <button
                type="button"
                onClick={loadAllPages}
                disabled={isPreviewLoading}
                className="px-4 py-2 text-xs font-bold rounded-lg bg-zinc-200 dark:bg-zinc-700 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-300 dark:hover:bg-zinc-600 transition-colors cursor-pointer disabled:opacity-50"
              >
                {t('ui.show_all_pages')} ({totalPages})
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Right Area: Split Settings & Telemetry Sidebar */}
      <div className="w-full lg:w-88 space-y-6">
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 shadow-xs space-y-6">
          
          {/* Split Mode Tabs */}
          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-2 block">
              {t('tool.split.title') || 'Split Mode'}
            </label>
            <div className="grid grid-cols-3 p-1 bg-zinc-100 dark:bg-zinc-950 rounded-lg border border-zinc-200/80 dark:border-zinc-800 gap-0.5" role="tablist">
              <button 
                type="button"
                role="tab"
                aria-selected={mode === 'ranges'}
                onClick={() => setMode('ranges')}
                className={`min-w-0 flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-md text-[11px] font-bold transition-all cursor-pointer overflow-hidden ${
                  mode === 'ranges' 
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-2xs' 
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
                title={t('ui.split_mode_ranges')}
              >
                <Layers size={14} className="shrink-0" />
                <span className="truncate max-w-full text-center px-0.5">{t('ui.split_mode_ranges')}</span>
              </button>

              <button 
                type="button"
                role="tab"
                aria-selected={mode === 'extract'}
                onClick={() => setMode('extract')}
                className={`min-w-0 flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-md text-[11px] font-bold transition-all cursor-pointer overflow-hidden ${
                  mode === 'extract' 
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-2xs' 
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
                title={t('ui.split_mode_extract')}
              >
                <Grid size={14} className="shrink-0" />
                <span className="truncate max-w-full text-center px-0.5">{t('ui.split_mode_extract')}</span>
              </button>

              <button 
                type="button"
                role="tab"
                aria-selected={mode === 'all'}
                onClick={() => setMode('all')}
                className={`min-w-0 flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-md text-[11px] font-bold transition-all cursor-pointer overflow-hidden ${
                  mode === 'all' 
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-2xs' 
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
                title={t('ui.split_mode_all')}
              >
                <Files size={14} className="shrink-0" />
                <span className="truncate max-w-full text-center px-0.5">{t('ui.split_mode_all')}</span>
              </button>
            </div>
          </div>

          {/* Mode 1: Ranges Settings */}
          {mode === 'ranges' && (
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
                  {t('ui.split_range')} ({validRanges.length})
                </span>
                <button 
                  type="button"
                  onClick={addRange} 
                  className="px-2.5 py-1 text-xs bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-900 dark:text-zinc-50 rounded-md font-semibold transition-colors flex items-center gap-1 cursor-pointer" 
                  aria-label={t('ui.add_range')}
                >
                  <Plus size={14} />
                  <span>{t('ui.add_range')}</span>
                </button>
              </div>

              <div className="space-y-2.5 max-h-[220px] overflow-y-auto pr-1">
                {ranges.map((r, i) => (
                  <div key={i} className="flex items-center gap-2 bg-zinc-50 dark:bg-zinc-950 p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800">
                    <span className="text-xs font-bold font-mono text-zinc-400 w-5">#{i + 1}</span>
                    <input 
                      type="number" 
                      min={1}
                      max={totalPages}
                      value={r.from} 
                      onChange={(e) => updateRange(i, 'from', parseInt(e.target.value) || 1)}
                      className="w-16 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-md p-1.5 text-center text-sm font-mono font-bold text-zinc-900 dark:text-zinc-100"
                      aria-label={`${t('ui.split_from')} #${i + 1}`}
                    />
                    <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{t('ui.to')}</span>
                    <input 
                      type="number" 
                      min={1}
                      max={totalPages}
                      value={r.to} 
                      onChange={(e) => updateRange(i, 'to', parseInt(e.target.value) || 1)}
                      className="w-16 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-md p-1.5 text-center text-sm font-mono font-bold text-zinc-900 dark:text-zinc-100"
                      aria-label={`${t('ui.split_to')} #${i + 1}`}
                    />
                    {ranges.length > 1 && (
                      <button 
                        type="button"
                        onClick={() => removeRange(i)} 
                        className="p-1.5 text-zinc-400 hover:text-rose-500 transition-colors flex items-center justify-center cursor-pointer ml-auto" 
                        aria-label={`${t('ui.remove_range')} #${i + 1}`}
                      >
                        <X size={15} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Mode 2: Extract Settings */}
          {mode === 'extract' && (
            <div className="space-y-4">
              <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 block">
                {t('ui.output_format')}
              </label>
              <div className="space-y-2">
                <label className="flex items-center gap-3 p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors">
                  <input
                    type="radio"
                    name="extractFormat"
                    checked={extractFormat === 'single'}
                    onChange={() => setExtractFormat('single')}
                    className="accent-zinc-900 dark:accent-zinc-100"
                  />
                  <div className="text-xs">
                    <p className="font-bold text-zinc-900 dark:text-zinc-100">{t('ui.extract_single_pdf')}</p>
                    <p className="text-zinc-500 dark:text-zinc-400 text-[11px]">{t('ui.single_pdf')}</p>
                  </div>
                </label>

                <label className="flex items-center gap-3 p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors">
                  <input
                    type="radio"
                    name="extractFormat"
                    checked={extractFormat === 'multiple'}
                    onChange={() => setExtractFormat('multiple')}
                    className="accent-zinc-900 dark:accent-zinc-100"
                  />
                  <div className="text-xs">
                    <p className="font-bold text-zinc-900 dark:text-zinc-100">{t('ui.extract_separate_pdf')}</p>
                    <p className="text-zinc-500 dark:text-zinc-400 text-[11px]">{t('ui.zip_archive')}</p>
                  </div>
                </label>
              </div>
            </div>
          )}

          {/* Mode 3: All Pages Info */}
          {mode === 'all' && (
            <div className="p-3 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg text-center space-y-1">
              <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                {totalPages} {t('ui.files_to_generate')}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                {t('ui.extract_separate_pdf')}
              </p>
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
              placeholder="split-document"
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
              <span>{t('ui.files_to_generate')}</span>
              <span className="font-mono font-bold text-zinc-900 dark:text-zinc-100">
                {plan.fileCount}
              </span>
            </div>
            <div className="flex justify-between text-zinc-500 dark:text-zinc-400">
              <span>{t('ui.output_format')}</span>
              <span className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1">
                {plan.isZip ? <Archive size={13} /> : <FileText size={13} />}
                {plan.isZip ? t('ui.zip_archive') : t('ui.single_pdf')}
              </span>
            </div>
          </div>

          {/* Action Button & Progress */}
          <div className="space-y-3 pt-2">
            {isProcessing && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-bold text-zinc-700 dark:text-zinc-300">
                  <span>{progressStage || t('ui.split_progress')}</span>
                  <span>{progressPercent}%</span>
                </div>
                <div className="w-full h-2 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-zinc-900 dark:bg-zinc-100 transition-all duration-300 ease-out"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>
            )}

            <button 
              type="button"
              onClick={splitPdf}
              disabled={isProcessing || (mode === 'extract' && selectedPages.length === 0)}
              className="w-full py-3 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-lg font-bold flex items-center justify-center gap-2 hover:bg-zinc-800 dark:hover:bg-white transition-all shadow-xs disabled:opacity-50 cursor-pointer"
            >
              {isProcessing ? (
                <div className="w-5 h-5 border-2 border-zinc-300 border-t-zinc-900 dark:border-zinc-600 dark:border-t-zinc-100 rounded-full animate-spin" />
              ) : plan.isZip ? (
                <Download size={18} />
              ) : (
                <Scissors size={18} />
              )}
              <span>
                {isProcessing ? t('ui.splitting_pdfs') : `${t('ui.split_pdf')} (${plan.fileCount})`}
              </span>
            </button>

            <button 
              type="button"
              onClick={() => {
                setFile(null);
                setPreviews([]);
                pdfJsDocRef.current = null;
                storedBufferRef.current = null;
              }} 
              disabled={isProcessing}
              className="w-full py-2 bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-800 rounded-lg font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-900 transition-all text-xs cursor-pointer"
            >
              {t('ui.change_pdf')}
            </button>
          </div>
        </div>

        <PrivacyShieldCard t={t} descKey="ui.split_privacy_desc" decorIcon={Scissors} />
      </div>

      {/* Quick Look High-Res Modal */}
      {quickLookIndex !== null && (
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
                  {t('ui.page')} {quickLookIndex} / {totalPages}
                </span>
                {mode === 'extract' && (
                  <button
                    type="button"
                    onClick={() => togglePageSelection(quickLookIndex)}
                    className={`px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                      selectedPages.includes(quickLookIndex)
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                        : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    <CheckCircle2 size={13} />
                    <span>{selectedPages.includes(quickLookIndex) ? t('ui.select_pages') : t('ui.select_all')}</span>
                  </button>
                )}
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

            {/* Modal Image Body */}
            <div className="flex-1 overflow-auto p-6 flex items-center justify-center bg-zinc-100/50 dark:bg-zinc-950/50 min-h-[350px]">
              {isQuickLookLoading ? (
                <div className="flex flex-col items-center gap-2">
                  <div className="w-8 h-8 border-3 border-zinc-300 dark:border-zinc-700 border-t-zinc-900 dark:border-t-zinc-100 rounded-full animate-spin" />
                  <span className="text-xs text-zinc-500">{t('ui.generating_previews')}</span>
                </div>
              ) : quickLookDataUrl ? (
                <img 
                  src={quickLookDataUrl} 
                  alt={`${t('ui.page')} ${quickLookIndex}`} 
                  className="max-h-[68vh] object-contain rounded shadow-md border border-zinc-200 dark:border-zinc-800"
                />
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
                disabled={quickLookIndex >= totalPages}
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

export default withErrorBoundary(PdfSplit);
