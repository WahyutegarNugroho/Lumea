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
  Check,
  LayoutGrid,
  SlidersHorizontal,
  RotateCcw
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
    'ui.pages_count': 'Pages',
    'ui.page_prev': 'Previous',
    'ui.page_next': 'Next',
    'ui.split_from': 'From',
    'ui.split_to': 'To',
    'ui.split_tab_pages': 'Pages Grid',
    'ui.split_tab_controls': 'Split Settings',
    'ui.split_selected_page': 'Selected',
    'ui.split_select_page': 'Select Page',
    'ui.split_invalid_range': 'Start page must not exceed end page',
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
    'ui.pages_count': 'Halaman',
    'ui.page_prev': 'Sebelumnya',
    'ui.page_next': 'Berikutnya',
    'ui.split_from': 'Dari',
    'ui.split_to': 'Sampai',
    'ui.split_tab_pages': 'Grid Halaman',
    'ui.split_tab_controls': 'Pengaturan Pisah',
    'ui.split_selected_page': 'Terpilih',
    'ui.split_select_page': 'Pilih Halaman',
    'ui.split_invalid_range': 'Halaman awal tidak boleh melebihi halaman akhir',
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
    'ui.pages_count': 'Páginas',
    'ui.page_prev': 'Anterior',
    'ui.page_next': 'Siguiente',
    'ui.split_from': 'Desde',
    'ui.split_to': 'Hasta',
    'ui.split_tab_pages': 'Páginas',
    'ui.split_tab_controls': 'Ajustes',
    'ui.split_selected_page': 'Seleccionada',
    'ui.split_select_page': 'Seleccionar Página',
    'ui.split_invalid_range': 'La página inicial no puede superar a la final',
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
  const [mobileTab, setMobileTab] = useState<'pages' | 'controls'>('pages');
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

  // Focus & DOM refs
  const storedBufferRef = useRef<ArrayBuffer | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pdfJsDocRef = useRef<any>(null);
  const quickLookTriggerRef = useRef<HTMLElement | null>(null);
  const quickLookCloseBtnRef = useRef<HTMLButtonElement | null>(null);
  const quickLookDialogRef = useRef<HTMLDivElement | null>(null);
  const splitModeTabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleFiles = async (files: File[]) => {
    const selectedFile = files[0];
    if (!selectedFile) return;

    setFile(selectedFile);
    setMobileTab('pages');
    const baseName = selectedFile.name.replace(/\.[^/.]+$/, '');
    setOutputName(baseName);
    await initPdf(selectedFile);
  };

  const handleReset = () => {
    setFile(null);
    setPreviews([]);
    setTotalPages(0);
    setRenderedCount(0);
    setSelectedPages([]);
    setRanges([{ from: 1, to: 1 }]);
    setMobileTab('pages');
    pdfJsDocRef.current = null;
    storedBufferRef.current = null;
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
    if (quickLookIndex === null && document.activeElement instanceof HTMLElement) {
      quickLookTriggerRef.current = document.activeElement;
    }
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
  }, [quickLookIndex]);

  const closeQuickLook = useCallback(() => {
    setQuickLookIndex(null);
    setQuickLookDataUrl(null);
    requestAnimationFrame(() => {
      quickLookTriggerRef.current?.focus();
    });
  }, []);

  const navigateQuickLook = useCallback((direction: 'prev' | 'next') => {
    if (quickLookIndex === null) return;
    const target = direction === 'prev' ? quickLookIndex - 1 : quickLookIndex + 1;
    if (target >= 1 && target <= totalPages) {
      openQuickLook(target);
    }
  }, [quickLookIndex, totalPages, openQuickLook]);

  const isQuickLookOpen = quickLookIndex !== null;
  useEffect(() => {
    if (isQuickLookOpen) {
      requestAnimationFrame(() => {
        quickLookCloseBtnRef.current?.focus();
      });
    }
  }, [isQuickLookOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (quickLookIndex === null) return;
      if (e.key === 'Escape') closeQuickLook();
      if (e.key === 'ArrowLeft') navigateQuickLook('prev');
      if (e.key === 'ArrowRight') navigateQuickLook('next');
      if (e.key === 'Tab' && quickLookDialogRef.current) {
        const focusable = Array.from(
          quickLookDialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [quickLookIndex, navigateQuickLook, closeQuickLook]);

  const SPLIT_MODES: SplitMode[] = ['ranges', 'extract', 'all'];
  const handleModeTabKeyDown = (e: React.KeyboardEvent, currentIndex: number) => {
    let nextIndex = -1;
    if (e.key === 'ArrowRight') nextIndex = (currentIndex + 1) % SPLIT_MODES.length;
    else if (e.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + SPLIT_MODES.length) % SPLIT_MODES.length;
    else if (e.key === 'Home') nextIndex = 0;
    else if (e.key === 'End') nextIndex = SPLIT_MODES.length - 1;

    if (nextIndex !== -1) {
      e.preventDefault();
      setMode(SPLIT_MODES[nextIndex]);
      splitModeTabRefs.current[nextIndex]?.focus();
    }
  };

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
    return (
      <div className="space-y-6">
        <Dropzone onFilesSelected={handleFiles} accept="application/pdf" lang={lang} />
        <PrivacyShieldCard t={t} descKey="ui.split_privacy_desc" decorIcon={Scissors} />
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
              {(file.size / 1024).toFixed(1)} KB · {totalPages} {t('ui.pages_count')} · {plan.fileCount}{' '}
              {plan.isZip ? t('ui.zip_archive') : t('ui.single_pdf')}
            </p>
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:items-center gap-2.5 w-full sm:w-auto shrink-0">
          <button
            type="button"
            onClick={handleReset}
            disabled={isProcessing}
            className="tool-button-secondary min-h-[44px] w-full sm:w-auto px-4 py-2 text-xs font-semibold flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
          >
            <RotateCcw size={14} />
            <span>{t('ui.change_pdf')}</span>
          </button>

          <button
            type="button"
            onClick={splitPdf}
            disabled={isProcessing || (mode === 'extract' && selectedPages.length === 0)}
            className="tool-button-primary min-h-[44px] w-full sm:w-auto px-5 py-2 text-xs font-bold flex items-center justify-center gap-2 shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
          >
            {isProcessing ? (
              <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
            ) : plan.isZip ? (
              <Download size={15} />
            ) : (
              <Scissors size={15} />
            )}
            <span>
              {isProcessing ? t('ui.splitting_pdfs') : `${t('ui.split_pdf')} (${plan.fileCount})`}
            </span>
          </button>
        </div>
      </div>

      {/* Mobile Segmented Tab Switcher (< 1024px) */}
      <div
        className="flex lg:hidden bg-m3-surface-container p-1 rounded-2xl gap-1"
        role="tablist"
        aria-label={t('ui.split_tab_pages')}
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
          <span>{t('ui.split_tab_pages')}</span>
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
          <span>{t('ui.split_tab_controls')}</span>
        </button>
      </div>

      <div className="flex flex-col lg:flex-row lg:items-start gap-6 min-h-[540px]">
        {/* Left Area: Visual Previews & Batch Toolbar */}
        <div
          className={`flex-1 flex flex-col bg-m3-surface-container rounded-[28px] p-4 sm:p-6 ${
            mobileTab === 'pages' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {/* Top Header / Batch Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-m3-outline-variant/40">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-m3-on-surface-variant tabular-nums">
                {totalPages} {t('ui.pages_count')}
              </span>
              {mode === 'extract' && (
                <span className="text-xs font-semibold px-3 py-1 rounded-full bg-m3-secondary-container text-m3-on-secondary-container tabular-nums">
                  {selectedPages.length} {t('ui.pages_selected')}
                </span>
              )}
            </div>

            {mode === 'extract' && (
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
                  onClick={selectOdd}
                  className="min-h-[36px] px-3.5 py-1.5 text-xs font-semibold rounded-full bg-m3-surface-low text-m3-on-surface-variant hover:bg-m3-surface-high hover:text-m3-on-surface transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                >
                  {t('ui.select_odd')}
                </button>
                <button
                  type="button"
                  onClick={selectEven}
                  className="min-h-[36px] px-3.5 py-1.5 text-xs font-semibold rounded-full bg-m3-surface-low text-m3-on-surface-variant hover:bg-m3-surface-high hover:text-m3-on-surface transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                >
                  {t('ui.select_even')}
                </button>
                <button
                  type="button"
                  onClick={invertSelection}
                  className="min-h-[36px] px-3.5 py-1.5 text-xs font-semibold rounded-full bg-m3-surface-low text-m3-on-surface-variant hover:bg-m3-surface-high hover:text-m3-on-surface transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                >
                  {t('ui.invert_selection')}
                </button>
              </div>
            )}
          </div>

          {/* Previews Grid */}
          <div className="flex-1 overflow-y-auto max-h-[720px] pr-1 relative">
            {isPreviewLoading && previews.length === 0 && (
              <div
                role="status"
                aria-live="polite"
                className="absolute inset-0 flex flex-col items-center justify-center bg-m3-surface-container/90 z-20"
              >
                <div className="w-10 h-10 border-4 border-m3-primary/30 border-t-m3-primary rounded-full animate-spin mb-4" />
                <p className="text-sm font-bold text-m3-on-surface animate-pulse">{t('ui.generating_previews')}</p>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 gap-4 p-0.5">
              {previews.map((preview) => {
                const isSelected = selectedPages.includes(preview.index);
                const partNum = mode === 'ranges' ? getRangePartForPage(preview.index, validRanges) : null;
                const isInRange = partNum !== null;

                return (
                  <div
                    key={preview.index}
                    className={`relative aspect-[1/1.4] bg-m3-surface-lowest dark:bg-m3-surface-high rounded-2xl border-2 transition-all group overflow-hidden ${
                      mode === 'extract'
                        ? isSelected
                          ? 'border-m3-primary ring-2 ring-m3-primary/30 shadow-sm'
                          : 'border-m3-outline-variant/40 hover:border-m3-outline'
                        : mode === 'ranges'
                        ? isInRange
                          ? 'border-m3-tertiary ring-2 ring-m3-tertiary/30'
                          : 'border-transparent opacity-60'
                        : 'border-m3-outline-variant/25'
                    }`}
                  >
                    {/* Click target for selection or static preview container */}
                    {mode === 'extract' ? (
                      <button
                        type="button"
                        onClick={() => togglePageSelection(preview.index)}
                        aria-pressed={isSelected}
                        aria-label={`${t('ui.page')} ${preview.index}`}
                        className="w-full h-full p-2 flex flex-col items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-m3-primary rounded-[14px]"
                      >
                        {preview.dataUrl ? (
                          <img src={preview.dataUrl} className="w-full h-full object-contain rounded-xl" alt="" />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center bg-m3-surface-low rounded-xl border border-dashed border-m3-outline-variant p-2 text-center">
                            <FileText size={28} className="text-m3-on-surface-variant mb-1" />
                            <span className="text-xs font-bold text-m3-on-surface-variant tabular-nums">
                              {preview.index}
                            </span>
                          </div>
                        )}
                      </button>
                    ) : (
                      <div className="w-full h-full p-2 flex flex-col items-center justify-center">
                        {preview.dataUrl ? (
                          <img
                            src={preview.dataUrl}
                            className="w-full h-full object-contain rounded-xl"
                            alt={`${t('ui.page')} ${preview.index}`}
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center bg-m3-surface-low rounded-xl border border-dashed border-m3-outline-variant p-2 text-center">
                            <FileText size={28} className="text-m3-on-surface-variant mb-1" />
                            <span className="text-xs font-bold text-m3-on-surface-variant tabular-nums">
                              {preview.index}
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Top Overlay Controls Row */}
                    <div className="absolute top-1.5 inset-x-1.5 flex items-center justify-between gap-1 z-10 pointer-events-none">
                      <div className="pointer-events-auto">
                        {preview.dataUrl && (
                          <button
                            type="button"
                            onClick={() => openQuickLook(preview.index)}
                            className="min-w-[40px] min-h-[40px] sm:min-w-[36px] sm:min-h-[36px] rounded-full bg-m3-surface-lowest/95 text-m3-on-surface hover:bg-m3-secondary-container hover:text-m3-on-secondary-container transition-colors flex items-center justify-center cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                            title={t('ui.quick_look')}
                            aria-label={`${t('ui.quick_look')} ${preview.index}`}
                          >
                            <Eye size={15} />
                          </button>
                        )}
                      </div>

                      {mode === 'extract' && (
                        <span
                          aria-hidden="true"
                          className={`w-7 h-7 rounded-full border-2 flex items-center justify-center transition-all shadow-2xs ${
                            isSelected
                              ? 'bg-m3-primary border-m3-primary text-m3-on-primary'
                              : 'bg-m3-surface-lowest/95 border-m3-outline text-m3-on-surface-variant/65'
                          }`}
                        >
                          <Check size={14} className={isSelected ? 'stroke-[3]' : 'opacity-65'} />
                        </span>
                      )}

                      {mode === 'ranges' && isInRange && (
                        <span className="px-2.5 py-1 bg-m3-tertiary-container text-m3-on-tertiary-container text-[10px] font-bold rounded-full shadow-xs">
                          {t('ui.range_part_prefix')} {partNum}
                        </span>
                      )}
                    </div>

                    {/* Page number badge */}
                    <div className="absolute bottom-2 left-2 px-2.5 py-0.5 bg-m3-inverse-surface text-m3-inverse-on-surface text-[11px] font-bold tabular-nums rounded-full pointer-events-none">
                      #{preview.index}
                    </div>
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
                  className="tool-button-secondary min-h-[44px] px-4 py-2 text-xs flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                >
                  {t('ui.load_more_pages')} ({renderedCount} / {totalPages})
                </button>
                <button
                  type="button"
                  onClick={loadAllPages}
                  disabled={isPreviewLoading}
                  className="tool-button-tonal min-h-[44px] px-4 py-2 text-xs flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                >
                  {t('ui.show_all_pages')} ({totalPages})
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right Area: Split Settings & Telemetry Sidebar */}
        <div
          className={`w-full lg:w-[360px] shrink-0 space-y-5 lg:sticky lg:top-6 ${
            mobileTab === 'controls' ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="bg-m3-surface-container rounded-[28px] p-4 sm:p-6 space-y-6">
            
            {/* Split Mode Tabs */}
            <div>
              <span
                id="split-mode-label"
                className="text-xs font-bold uppercase tracking-wider text-m3-on-surface-variant mb-2 block"
              >
                {t('tool.split.title') || 'Split Mode'}
              </span>
              <div
                className="grid grid-cols-3 p-1 bg-m3-surface-low rounded-full gap-1"
                role="tablist"
                aria-labelledby="split-mode-label"
              >
                <button 
                  ref={(el) => { splitModeTabRefs.current[0] = el; }}
                  type="button"
                  role="tab"
                  aria-selected={mode === 'ranges'}
                  tabIndex={mode === 'ranges' ? 0 : -1}
                  onClick={() => setMode('ranges')}
                  onKeyDown={(e) => handleModeTabKeyDown(e, 0)}
                  className={`min-w-0 min-h-[44px] flex flex-col items-center justify-center gap-0.5 py-2 px-1.5 rounded-full text-[11px] font-bold leading-tight transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
                    mode === 'ranges' 
                      ? 'bg-m3-secondary-container text-m3-on-secondary-container' 
                      : 'text-m3-on-surface-variant hover:text-m3-on-surface'
                  }`}
                  title={t('ui.split_mode_ranges')}
                >
                  <Layers size={14} className="shrink-0" />
                  <span className="max-w-full text-center leading-tight break-words">{t('ui.split_mode_ranges')}</span>
                </button>

                <button 
                  ref={(el) => { splitModeTabRefs.current[1] = el; }}
                  type="button"
                  role="tab"
                  aria-selected={mode === 'extract'}
                  tabIndex={mode === 'extract' ? 0 : -1}
                  onClick={() => setMode('extract')}
                  onKeyDown={(e) => handleModeTabKeyDown(e, 1)}
                  className={`min-w-0 min-h-[44px] flex flex-col items-center justify-center gap-0.5 py-2 px-1.5 rounded-full text-[11px] font-bold leading-tight transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
                    mode === 'extract' 
                      ? 'bg-m3-secondary-container text-m3-on-secondary-container' 
                      : 'text-m3-on-surface-variant hover:text-m3-on-surface'
                  }`}
                  title={t('ui.split_mode_extract')}
                >
                  <Grid size={14} className="shrink-0" />
                  <span className="max-w-full text-center leading-tight break-words">{t('ui.split_mode_extract')}</span>
                </button>

                <button 
                  ref={(el) => { splitModeTabRefs.current[2] = el; }}
                  type="button"
                  role="tab"
                  aria-selected={mode === 'all'}
                  tabIndex={mode === 'all' ? 0 : -1}
                  onClick={() => setMode('all')}
                  onKeyDown={(e) => handleModeTabKeyDown(e, 2)}
                  className={`min-w-0 min-h-[44px] flex flex-col items-center justify-center gap-0.5 py-2 px-1.5 rounded-full text-[11px] font-bold leading-tight transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
                    mode === 'all' 
                      ? 'bg-m3-secondary-container text-m3-on-secondary-container' 
                      : 'text-m3-on-surface-variant hover:text-m3-on-surface'
                  }`}
                  title={t('ui.split_mode_all')}
                >
                  <Files size={14} className="shrink-0" />
                  <span className="max-w-full text-center leading-tight break-words">{t('ui.split_mode_all')}</span>
                </button>
              </div>
            </div>

            {/* Mode 1: Ranges Settings */}
            {mode === 'ranges' && (
              <div className="space-y-4">
                <div className="flex justify-between items-center gap-2">
                  <span className="text-xs font-bold text-m3-on-surface tabular-nums">
                    {t('ui.split_range')} ({validRanges.length})
                  </span>
                  <button 
                    type="button"
                    onClick={addRange} 
                    className="min-h-[36px] px-3.5 py-1.5 text-xs bg-m3-primary-container text-m3-on-primary-container hover:brightness-96 dark:hover:brightness-110 rounded-full font-semibold transition-all flex items-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary" 
                    aria-label={t('ui.add_range')}
                  >
                    <Plus size={14} />
                    <span>{t('ui.add_range')}</span>
                  </button>
                </div>

                <div className="space-y-2.5 max-h-[240px] overflow-y-auto pr-1">
                  {ranges.map((r, i) => {
                    const isInvalid = r.from > r.to || r.from < 1 || r.to > totalPages;
                    return (
                      <div key={i}>
                        <div
                          className={`flex items-center gap-2 bg-m3-surface-low p-2.5 rounded-2xl ${
                            isInvalid ? 'ring-1 ring-m3-error/70' : ''
                          }`}
                        >
                          <span className="text-xs font-bold tabular-nums text-m3-on-surface-variant w-6 shrink-0">#{i + 1}</span>
                          <input 
                            type="number" 
                            min={1}
                            max={totalPages}
                            value={r.from} 
                            onChange={(e) => updateRange(i, 'from', parseInt(e.target.value, 10) || 1)}
                            className="w-16 min-h-[40px] bg-m3-surface-high rounded-full px-2 py-1.5 text-center text-sm tabular-nums font-bold text-m3-on-surface focus:outline-none focus:ring-2 focus:ring-m3-primary"
                            aria-label={`${t('ui.split_from')} #${i + 1}`}
                          />
                          <span className="text-xs font-medium text-m3-on-surface-variant shrink-0">{t('ui.to')}</span>
                          <input 
                            type="number" 
                            min={1}
                            max={totalPages}
                            value={r.to} 
                            onChange={(e) => updateRange(i, 'to', parseInt(e.target.value, 10) || 1)}
                            className="w-16 min-h-[40px] bg-m3-surface-high rounded-full px-2 py-1.5 text-center text-sm tabular-nums font-bold text-m3-on-surface focus:outline-none focus:ring-2 focus:ring-m3-primary"
                            aria-label={`${t('ui.split_to')} #${i + 1}`}
                          />
                          {ranges.length > 1 && (
                            <button 
                              type="button"
                              onClick={() => removeRange(i)} 
                              className="min-w-[36px] min-h-[36px] rounded-full text-m3-on-surface-variant hover:text-m3-error hover:bg-m3-surface-high transition-colors flex items-center justify-center cursor-pointer ml-auto shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary" 
                              aria-label={`${t('ui.remove_range')} #${i + 1}`}
                            >
                              <X size={15} />
                            </button>
                          )}
                        </div>
                        {isInvalid && (
                          <p className="text-[11px] font-medium text-m3-error mt-1 px-2" role="alert">
                            {t('ui.split_invalid_range')}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Mode 2: Extract Settings */}
            {mode === 'extract' && (
              <div className="space-y-3">
                <span id="split-extract-format-label" className="text-xs font-bold text-m3-on-surface block">
                  {t('ui.output_format')}
                </span>
                <div className="space-y-2" role="radiogroup" aria-labelledby="split-extract-format-label">
                  <label className="min-h-[48px] flex items-center gap-3 p-3.5 rounded-2xl bg-m3-surface-low hover:bg-m3-surface-high cursor-pointer transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-m3-primary">
                    <input
                      type="radio"
                      name="extractFormat"
                      checked={extractFormat === 'single'}
                      onChange={() => setExtractFormat('single')}
                      className="w-4 h-4 accent-m3-primary shrink-0"
                    />
                    <div className="text-xs">
                      <p className="font-bold text-m3-on-surface">{t('ui.extract_single_pdf')}</p>
                      <p className="text-m3-on-surface-variant text-[11px]">{t('ui.single_pdf')}</p>
                    </div>
                  </label>

                  <label className="min-h-[48px] flex items-center gap-3 p-3.5 rounded-2xl bg-m3-surface-low hover:bg-m3-surface-high cursor-pointer transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-m3-primary">
                    <input
                      type="radio"
                      name="extractFormat"
                      checked={extractFormat === 'multiple'}
                      onChange={() => setExtractFormat('multiple')}
                      className="w-4 h-4 accent-m3-primary shrink-0"
                    />
                    <div className="text-xs">
                      <p className="font-bold text-m3-on-surface">{t('ui.extract_separate_pdf')}</p>
                      <p className="text-m3-on-surface-variant text-[11px]">{t('ui.zip_archive')}</p>
                    </div>
                  </label>
                </div>
              </div>
            )}

            {/* Mode 3: All Pages Info */}
            {mode === 'all' && (
              <div className="p-4 bg-m3-primary-container text-m3-on-primary-container rounded-2xl text-center space-y-1">
                <p className="text-xs font-bold tabular-nums">
                  {totalPages} {t('ui.files_to_generate')}
                </p>
                <p className="text-[11px] opacity-85">
                  {t('ui.extract_separate_pdf')}
                </p>
              </div>
            )}

            {/* Output Filename Field */}
            <div>
              <label htmlFor="split-output-filename" className="text-xs font-bold text-m3-on-surface mb-1.5 block">
                {t('ui.output_filename')}
              </label>
              <input
                id="split-output-filename"
                type="text"
                value={outputName}
                onChange={(e) => setOutputName(e.target.value)}
                placeholder="split-document"
                className="w-full min-h-[44px] px-4 py-2.5 bg-m3-surface-high rounded-full text-xs font-medium text-m3-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
              />
            </div>

            {/* Telemetry Summary Card */}
            <div className="p-4 bg-m3-surface-low rounded-2xl space-y-2 text-xs">
              <div className="flex justify-between gap-3 text-m3-on-surface-variant">
                <span>{t('ui.source_document')}</span>
                <span className="font-medium text-m3-on-surface truncate max-w-[140px]">
                  {file.name}
                </span>
              </div>
              <div className="flex justify-between text-m3-on-surface-variant">
                <span>{t('ui.files_to_generate')}</span>
                <span className="tabular-nums font-bold text-m3-on-surface">
                  {plan.fileCount}
                </span>
              </div>
              <div className="flex justify-between text-m3-on-surface-variant">
                <span>{t('ui.output_format')}</span>
                <span className="font-semibold text-m3-on-surface flex items-center gap-1">
                  {plan.isZip ? <Archive size={13} className="text-m3-primary" /> : <FileText size={13} className="text-m3-primary" />}
                  {plan.isZip ? t('ui.zip_archive') : t('ui.single_pdf')}
                </span>
              </div>
            </div>

            {/* Action Button & Progress */}
            <div className="space-y-3 pt-1">
              {isProcessing && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-bold text-m3-on-surface tabular-nums">
                    <span>{progressStage || t('ui.split_progress')}</span>
                    <span>{progressPercent}%</span>
                  </div>
                  <div
                    role="progressbar"
                    aria-valuenow={progressPercent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={progressStage || t('ui.split_progress')}
                    className="w-full h-2.5 bg-m3-surface-high rounded-full overflow-hidden"
                  >
                    <div 
                      className="h-full bg-m3-primary rounded-full transition-all duration-300 ease-out"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                </div>
              )}

              <button 
                type="button"
                onClick={splitPdf}
                disabled={isProcessing || (mode === 'extract' && selectedPages.length === 0)}
                className="w-full tool-button-primary min-h-[44px] py-3 flex items-center justify-center gap-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
              >
                {isProcessing ? (
                  <div className="w-5 h-5 border-2 border-m3-on-primary/30 border-t-m3-on-primary rounded-full animate-spin" />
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
                onClick={handleReset} 
                disabled={isProcessing}
                className="w-full tool-button-secondary min-h-[44px] py-2.5 flex items-center justify-center text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
              >
                {t('ui.change_pdf')}
              </button>
            </div>
          </div>

          <PrivacyShieldCard t={t} descKey="ui.split_privacy_desc" decorIcon={Scissors} />
        </div>
      </div>

      {/* Quick Look High-Res Modal */}
      {quickLookIndex !== null && (
        <div 
          onClick={(e) => {
            if (e.target === e.currentTarget) closeQuickLook();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`${t('ui.quick_look')} - ${t('ui.page')} ${quickLookIndex}`}
        >
          <div
            ref={quickLookDialogRef}
            className="relative bg-m3-surface-high rounded-[22px] sm:rounded-[28px] max-w-2xl w-full max-h-[96dvh] sm:max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-4 py-2.5 sm:px-6 sm:py-4 border-b border-m3-outline-variant/40 shrink-0">
              <div className="flex items-center gap-2 sm:gap-3">
                <span className="font-bold text-xs sm:text-sm text-m3-on-surface tabular-nums">
                  {t('ui.page')} {quickLookIndex} / {totalPages}
                </span>
                {mode === 'extract' && (
                  <button
                    type="button"
                    onClick={() => togglePageSelection(quickLookIndex)}
                    aria-pressed={selectedPages.includes(quickLookIndex)}
                    className={`min-h-[36px] px-3 sm:px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
                      selectedPages.includes(quickLookIndex)
                        ? 'bg-m3-primary text-m3-on-primary'
                        : 'bg-m3-surface-container text-m3-on-surface-variant hover:text-m3-on-surface'
                    }`}
                  >
                    <CheckCircle2 size={13} />
                    <span>
                      {selectedPages.includes(quickLookIndex)
                        ? t('ui.split_selected_page')
                        : t('ui.split_select_page')}
                    </span>
                  </button>
                )}
              </div>
              <button
                ref={quickLookCloseBtnRef}
                type="button"
                onClick={closeQuickLook}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-m3-on-surface-variant hover:bg-m3-surface-highest hover:text-m3-on-surface transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                aria-label={t('ui.close')}
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Image Body */}
            <div className="flex-1 min-h-0 overflow-auto p-3 sm:p-6 flex items-center justify-center bg-m3-surface">
              {isQuickLookLoading ? (
                <div role="status" aria-live="polite" className="flex flex-col items-center gap-2">
                  <div className="w-8 h-8 border-3 border-m3-primary/30 border-t-m3-primary rounded-full animate-spin" />
                  <span className="text-xs text-m3-on-surface-variant">{t('ui.generating_previews')}</span>
                </div>
              ) : quickLookDataUrl ? (
                <img 
                  src={quickLookDataUrl} 
                  alt={`${t('ui.page')} ${quickLookIndex}`} 
                  className="max-h-[56dvh] sm:max-h-[68vh] max-w-full object-contain rounded-xl sm:rounded-2xl shadow-md"
                />
              ) : null}
            </div>

            {/* Modal Footer Controls */}
            <div className="flex items-center justify-between px-4 py-2 sm:px-6 sm:py-3.5 border-t border-m3-outline-variant/40 bg-m3-surface-container shrink-0">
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
                disabled={quickLookIndex >= totalPages}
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

export default withErrorBoundary(PdfSplit);
