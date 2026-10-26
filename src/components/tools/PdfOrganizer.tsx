import { withErrorBoundary } from '../ui/withErrorBoundary';
import toast from 'react-hot-toast';
import { useState, useCallback, useEffect, useRef } from 'react';
import { Dropzone } from '../ui/Dropzone';
import { 
  Download, 
  Trash2, 
  FileText, 
  RotateCw, 
  ArrowLeft, 
  ArrowRight, 
  RefreshCw, 
  ArrowUpDown, 
  ShieldCheck, 
  Layers,
  Undo2,
  Redo2,
  Maximize2,
  FilePlus,
  Plus,
  CheckSquare,
  Square,
  Move,
  X,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  Grid3X3,
  Columns2
} from 'lucide-react';
import { useTranslations } from '../../lib/i18n';
import { useDownload } from '../../lib/hooks/useDownload';
import { loadPdfjs, renderPageToDataUrl } from '../../lib/pdfUtils';

interface Props {
  lang?: string;
}

export type PageType = 'pdf' | 'blank';

export interface PageItem {
  id: string;
  type: PageType;
  sourceFileId?: string;
  originalIndex: number;
  preview: string;
  rotation: number;
  width?: number;
  height?: number;
}

export interface SourceDocument {
  id: string;
  name: string;
  arrayBuffer: ArrayBuffer;
}

type GridDensity = 'compact' | 'standard' | 'large';

function createBlankPagePreview(width = 595.28, height = 841.89): string {
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = 240;
  canvas.height = Math.round(240 * (height / width));
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#e4e4e7';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);
    ctx.font = 'bold 12px sans-serif';
    ctx.fillStyle = '#71717a';
    ctx.textAlign = 'center';
    ctx.fillText('Blank Page', canvas.width / 2, canvas.height / 2);
  }
  return canvas.toDataURL('image/webp', 0.8);
}

interface PageCardProps {
  page: PageItem;
  index: number;
  total: number;
  isSelected: boolean;
  onToggleSelect: (id: string) => void;
  onMove: (from: number, to: number) => void;
  onRotate: (id: string) => void;
  onDelete: (id: string) => void;
  onQuickLook: (page: PageItem, index: number) => void;
  onOpenMoveTo: (page: PageItem, index: number) => void;
  onDragStart: (index: number, e: React.DragEvent) => void;
  onDragOver: (index: number, e: React.DragEvent) => void;
  onDragLeave: (index: number) => void;
  onDrop: (index: number, e: React.DragEvent) => void;
  onDragEnd: () => void;
  isDragged: boolean;
  isDragOver: boolean;
  density: GridDensity;
  t: ReturnType<typeof useTranslations>;
}

function PageCard({
  page,
  index,
  total,
  isSelected,
  onToggleSelect,
  onMove,
  onRotate,
  onDelete,
  onQuickLook,
  onOpenMoveTo,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
  isDragged,
  isDragOver,
  density,
  t,
}: PageCardProps) {
  const isBlank = page.type === 'blank';
  const pageLabel = isBlank 
    ? `${t('ui.blank_page_label')} (#${index + 1})`
    : `${t('ui.page_label')} ${index + 1}`;

  return (
    <div
      draggable
      onDragStart={(e) => onDragStart(index, e)}
      onDragOver={(e) => onDragOver(index, e)}
      onDragLeave={() => onDragLeave(index)}
      onDrop={(e) => onDrop(index, e)}
      onDragEnd={onDragEnd}
      className={`group relative flex flex-col bg-white dark:bg-zinc-900 border rounded-xl p-2.5 transition-all duration-150 select-none ${
        isSelected
          ? 'ring-2 ring-emerald-600 dark:ring-emerald-400 border-transparent shadow-md'
          : isDragged
          ? 'opacity-40 scale-95 border-dashed border-zinc-400 dark:border-zinc-600'
          : isDragOver
          ? 'ring-2 ring-zinc-900 dark:ring-zinc-100 border-transparent shadow-lg scale-[1.02]'
          : 'border-zinc-200 dark:border-zinc-800 shadow-2xs hover:border-zinc-400 dark:hover:border-zinc-600'
      }`}
    >
      {/* Top Overlay: Checkbox & Drag Pill */}
      <div className="relative aspect-[3/4] rounded-lg overflow-hidden bg-zinc-50 dark:bg-zinc-950 border border-zinc-100 dark:border-zinc-800 flex items-center justify-center">
        {/* Preview image */}
        <div
          className="w-full h-full flex items-center justify-center transition-transform duration-200"
          style={{ transform: `rotate(${page.rotation}deg)` }}
        >
          <img
            src={page.preview}
            alt={pageLabel}
            className="w-full h-full object-contain pointer-events-none"
            loading="lazy"
          />
        </div>

        {/* Selection Checkbox */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect(page.id);
          }}
          className={`absolute top-2 left-2 w-6 h-6 rounded-md flex items-center justify-center transition-all cursor-pointer shadow-xs ${
            isSelected
              ? 'bg-emerald-600 text-white dark:bg-emerald-500'
              : 'bg-white/90 dark:bg-zinc-900/90 text-zinc-600 dark:text-zinc-300 border border-zinc-300 dark:border-zinc-700 opacity-80 group-hover:opacity-100'
          }`}
          title={isSelected ? t('ui.deselect_all') : t('ui.select_all')}
          aria-label={`Select page ${index + 1}`}
        >
          {isSelected ? <CheckSquare size={14} /> : <Square size={14} />}
        </button>

        {/* Quick Look zoom button on hover */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onQuickLook(page, index);
          }}
          className="absolute top-2 right-2 w-6 h-6 rounded-md bg-black/60 hover:bg-black/80 backdrop-blur-xs text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer shadow-xs"
          title={t('ui.quick_look')}
          aria-label={`${t('ui.quick_look')} ${pageLabel}`}
        >
          <Maximize2 size={12} />
        </button>


        {/* Rotation indicator if rotated */}
        {page.rotation > 0 && (
          <div className="absolute bottom-2 right-2 px-1.5 py-0.5 bg-amber-500/90 text-white text-[10px] font-bold rounded shadow-xs">
            {page.rotation}°
          </div>
        )}
      </div>

      {/* Page Info Bar */}
      <div className="mt-2 flex items-center justify-between text-xs px-0.5">
        <div className="flex flex-col min-w-0">
          <span className="font-bold text-zinc-900 dark:text-zinc-100 truncate text-[11px] sm:text-xs">
            {pageLabel}
          </span>
          <span className="text-[10px] font-mono text-zinc-500 dark:text-zinc-400">
            {isBlank ? t('ui.blank_page_label') : `${t('ui.original_label')}: #${page.originalIndex + 1}`}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* Jump move button */}
          <button
            type="button"
            onClick={() => onOpenMoveTo(page, index)}
            className="w-7 h-7 flex items-center justify-center rounded-md text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            title={t('ui.move_to_position')}
            aria-label={`${t('ui.move_to_position')} ${index + 1}`}
          >
            <Move size={12} />
          </button>

          {/* Delete button */}
          <button
            type="button"
            onClick={() => onDelete(page.id)}
            className="w-7 h-7 flex items-center justify-center rounded-md text-rose-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
            aria-label={`${t('ui.remove_file')} ${pageLabel}`}
            title={t('ui.remove_file')}
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      {/* Manual Accessible Controls Toolbar (Shown in standard/large density) */}
      {density !== 'compact' && (
        <div className="mt-2 pt-2 border-t border-zinc-100 dark:border-zinc-800/80 grid grid-cols-3 gap-1">
          <button
            type="button"
            onClick={() => onMove(index, index - 1)}
            disabled={index === 0}
            className="min-h-[30px] flex items-center justify-center rounded-md bg-zinc-50 dark:bg-zinc-800/60 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
            aria-label={`Move ${pageLabel} left`}
            title="Move left"
          >
            <ArrowLeft size={13} />
          </button>

          <button
            type="button"
            onClick={() => onRotate(page.id)}
            className="min-h-[30px] flex items-center justify-center rounded-md bg-zinc-50 dark:bg-zinc-800/60 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            aria-label={`Rotate ${pageLabel} 90 degrees clockwise`}
            title="Rotate 90°"
          >
            <RotateCw size={13} />
          </button>

          <button
            type="button"
            onClick={() => onMove(index, index + 1)}
            disabled={index === total - 1}
            className="min-h-[30px] flex items-center justify-center rounded-md bg-zinc-50 dark:bg-zinc-800/60 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
            aria-label={`Move ${pageLabel} right`}
            title="Move right"
          >
            <ArrowRight size={13} />
          </button>
        </div>
      )}
    </div>
  );
}

function PdfOrganizer({ lang = 'en' }: Props) {
  const t = useTranslations(lang);
  const { download } = useDownload();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Multi-source document store
  const [sourceFiles, setSourceFiles] = useState<Map<string, SourceDocument>>(new Map());

  // History State (Undo / Redo Stack)
  const [history, setHistory] = useState<{
    past: PageItem[][];
    present: PageItem[];
    future: PageItem[][];
  }>({
    past: [],
    present: [],
    future: []
  });

  const pages = history.present;
  const canUndo = history.past.length > 0;
  const canRedo = history.future.length > 0;

  // Selection state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Grid Density
  const [density, setDensity] = useState<GridDensity>('standard');

  // Modal states
  const [quickLookIndex, setQuickLookIndex] = useState<number | null>(null);
  const [moveToData, setMoveToData] = useState<{ page: PageItem; index: number } | null>(null);
  const [targetPositionInput, setTargetPositionInput] = useState<string>('');

  // Processing state
  const [isProcessing, setIsProcessing] = useState(false);
  const [status, setStatus] = useState('');

  // Drag state
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  // Push new state into history stack (max 20 steps depth)
  const setPagesWithHistory = useCallback((updater: PageItem[] | ((prev: PageItem[]) => PageItem[])) => {
    setHistory((curr) => {
      const nextPresent = typeof updater === 'function' ? updater(curr.present) : updater;
      if (nextPresent === curr.present) return curr;
      return {
        past: [...curr.past.slice(-19), curr.present],
        present: nextPresent,
        future: []
      };
    });
  }, []);

  const undo = useCallback(() => {
    setHistory((curr) => {
      if (curr.past.length === 0) return curr;
      const previous = curr.past[curr.past.length - 1];
      const newPast = curr.past.slice(0, curr.past.length - 1);
      return {
        past: newPast,
        present: previous,
        future: [curr.present, ...curr.future]
      };
    });
  }, []);

  const redo = useCallback(() => {
    setHistory((curr) => {
      if (curr.future.length === 0) return curr;
      const next = curr.future[0];
      const newFuture = curr.future.slice(1);
      return {
        past: [...curr.past, curr.present],
        present: next,
        future: newFuture
      };
    });
  }, []);

  // Keyboard shortcut listener: Ctrl+Z (Undo) and Ctrl+Y / Ctrl+Shift+Z (Redo)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't intercept if user is typing in an input
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          redo();
        } else {
          undo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      } else if (e.key === 'Escape') {
        setQuickLookIndex(null);
        setMoveToData(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [undo, redo]);

  // Load pages from a PDF File
  const parsePdfFile = async (
    targetFile: File, 
    sourceId: string, 
    onProgress?: (current: number, total: number) => void
  ): Promise<PageItem[]> => {
    const pdfjsLib = await loadPdfjs();
    const arrayBuffer = await targetFile.arrayBuffer();
    
    // Store source document buffer
    setSourceFiles((prev) => new Map(prev).set(sourceId, {
      id: sourceId,
      name: targetFile.name,
      arrayBuffer
    }));

    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer.slice(0) }).promise;
    const totalPages = pdf.numPages;
    const loadedPages: PageItem[] = [];

    for (let i = 1; i <= totalPages; i++) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale: 1 });
      const preview = await renderPageToDataUrl(page, 0.75, { type: 'image/webp', quality: 0.6 });
      loadedPages.push({
        id: `p-${sourceId}-${i}-${Math.random().toString(36).substring(2, 8)}`,
        type: 'pdf',
        sourceFileId: sourceId,
        originalIndex: i - 1,
        preview,
        rotation: 0,
        width: viewport.width,
        height: viewport.height,
      });

      if (onProgress && (i % 3 === 0 || i === totalPages)) {
        onProgress(i, totalPages);
      }
    }

    return loadedPages;
  };

  // Initial file handler from Dropzone
  const handleInitialFiles = async (files: File[]) => {
    const initialFile = files[0];
    if (!initialFile) return;

    setIsProcessing(true);
    setStatus(t('ui.generating_previews'));

    try {
      const sourceId = `src-main-${Date.now()}`;
      const newPages = await parsePdfFile(initialFile, sourceId, (curr, total) => {
        setStatus(`${t('ui.generating_previews')} (${curr}/${total})`);
      });

      setHistory({
        past: [],
        present: newPages,
        future: []
      });
      setSelectedIds(new Set());
    } catch (error) {
      console.error(error);
      toast(t('ui.error_pdf_load'));
    } finally {
      setIsProcessing(false);
      setStatus('');
    }
  };

  // Add additional PDF file
  const handleAddMorePdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const targetFile = files[0];

    setIsProcessing(true);
    setStatus(`${t('ui.generating_previews')} (${targetFile.name})...`);

    try {
      const sourceId = `src-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
      const additionalPages = await parsePdfFile(targetFile, sourceId, (curr, total) => {
        setStatus(`${t('ui.generating_previews')} (${curr}/${total})`);
      });

      setPagesWithHistory((prev) => [...prev, ...additionalPages]);
      toast.success(`${additionalPages.length} pages added`);
    } catch (err) {
      console.error(err);
      toast.error(t('ui.error_pdf_load'));
    } finally {
      setIsProcessing(false);
      setStatus('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Add Blank Page
  const handleAddBlankPage = () => {
    const blankPage: PageItem = {
      id: `blank-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      type: 'blank',
      originalIndex: -1,
      preview: createBlankPagePreview(),
      rotation: 0,
      width: 595.28,
      height: 841.89,
    };

    setPagesWithHistory((prev) => [...prev, blankPage]);
    toast.success(t('ui.add_blank_page'));
  };

  // Page mutation helpers (Wrapped in History)
  const movePage = useCallback((fromIndex: number, toIndex: number) => {
    setPagesWithHistory((prev) => {
      if (toIndex < 0 || toIndex >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  }, [setPagesWithHistory]);

  const rotatePage = useCallback((id: string) => {
    setPagesWithHistory((prev) =>
      prev.map((p) => (p.id === id ? { ...p, rotation: (p.rotation + 90) % 360 } : p))
    );
  }, [setPagesWithHistory]);

  const deletePage = useCallback((id: string) => {
    setPagesWithHistory((prev) => prev.filter((p) => p.id !== id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }, [setPagesWithHistory]);

  // Bulk actions
  const rotateAllPages = () => {
    setPagesWithHistory((prev) => prev.map((p) => ({ ...p, rotation: (p.rotation + 90) % 360 })));
  };

  const reversePageOrder = () => {
    setPagesWithHistory((prev) => [...prev].reverse());
  };

  const resetOriginalOrder = () => {
    setPagesWithHistory((prev) => [...prev].sort((a, b) => a.originalIndex - b.originalIndex));
  };

  // Multi-Selection controls
  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const selectAll = () => {
    setSelectedIds(new Set(pages.map((p) => p.id)));
  };

  const deselectAll = () => {
    setSelectedIds(new Set());
  };

  const selectOddPages = () => {
    setSelectedIds(new Set(pages.filter((_, idx) => idx % 2 === 0).map((p) => p.id)));
  };

  const selectEvenPages = () => {
    setSelectedIds(new Set(pages.filter((_, idx) => idx % 2 === 1).map((p) => p.id)));
  };

  const invertSelection = () => {
    setSelectedIds((prev) => new Set(pages.filter((p) => !prev.has(p.id)).map((p) => p.id)));
  };

  const deleteSelected = () => {
    if (selectedIds.size === 0) return;
    setPagesWithHistory((prev) => prev.filter((p) => !selectedIds.has(p.id)));
    toast.success(`${selectedIds.size} ${t('ui.delete_selected')}`);
    setSelectedIds(new Set());
  };

  const rotateSelected = () => {
    if (selectedIds.size === 0) return;
    setPagesWithHistory((prev) =>
      prev.map((p) => (selectedIds.has(p.id) ? { ...p, rotation: (p.rotation + 90) % 360 } : p))
    );
  };

  // Move to position dialog handler
  const handleOpenMoveTo = (page: PageItem, index: number) => {
    setMoveToData({ page, index });
    setTargetPositionInput((index + 1).toString());
  };

  const handleExecuteMoveTo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveToData) return;
    const target = parseInt(targetPositionInput, 10);
    if (isNaN(target) || target < 1 || target > pages.length) {
      toast.error(`Enter a position between 1 and ${pages.length}`);
      return;
    }
    const targetIdx = target - 1;
    if (targetIdx !== moveToData.index) {
      movePage(moveToData.index, targetIdx);
    }
    setMoveToData(null);
  };

  // Quick Look handlers
  const handleQuickLook = (page: PageItem, index: number) => {
    setQuickLookIndex(index);
  };

  // Drag and drop handlers
  const handleDragStart = (index: number, e: React.DragEvent) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', index.toString());
  };

  const handleDragOver = (index: number, e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverIndex !== index) {
      setDragOverIndex(index);
    }
  };

  const handleDragLeave = (index: number) => {
    if (dragOverIndex === index) {
      setDragOverIndex(null);
    }
  };

  const handleDrop = (targetIndex: number, e: React.DragEvent) => {
    e.preventDefault();
    if (draggedIndex !== null && draggedIndex !== targetIndex) {
      movePage(draggedIndex, targetIndex);
    }
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  // Save compiled PDF (Multi-source and Blank Page capable)
  const savePdf = async () => {
    if (pages.length === 0) return;
    setIsProcessing(true);
    setStatus(t('ui.creating_pdf'));

    try {
      const { PDFDocument, degrees } = await import('pdf-lib');
      const outDoc = await PDFDocument.create();

      // Cache loaded source documents to prevent redundant loads
      const loadedDocs = new Map<string, InstanceType<typeof PDFDocument>>();

      for (const pageItem of pages) {
        if (pageItem.type === 'blank') {
          const w = pageItem.width || 595.28;
          const h = pageItem.height || 841.89;
          const blankPage = outDoc.addPage([w, h]);
          if (pageItem.rotation !== 0) {
            blankPage.setRotation(degrees(pageItem.rotation));
          }
        } else if (pageItem.sourceFileId) {
          let srcDoc = loadedDocs.get(pageItem.sourceFileId);
          if (!srcDoc) {
            const srcData = sourceFiles.get(pageItem.sourceFileId);
            if (!srcData) throw new Error('Source PDF buffer not found');
            srcDoc = await PDFDocument.load(srcData.arrayBuffer);
            loadedDocs.set(pageItem.sourceFileId, srcDoc);
          }

          const [copiedPage] = await outDoc.copyPages(srcDoc, [pageItem.originalIndex]);
          if (pageItem.rotation !== 0) {
            const currentRotation = copiedPage.getRotation().angle;
            copiedPage.setRotation(degrees((currentRotation + pageItem.rotation) % 360));
          }
          outDoc.addPage(copiedPage);
        }
      }

      const pdfBytes = await outDoc.save();
      const blob = new Blob([pdfBytes.buffer] as BlobPart[], { type: 'application/pdf' });
      const firstFileName = sourceFiles.values().next().value?.name || 'document';
      const safeName = firstFileName.toLowerCase().endsWith('.pdf') ? firstFileName : `${firstFileName}.pdf`;
      download(blob, `organized-${safeName}`);
    } catch (error) {
      console.error(error);
      toast(t('ui.error_pdf_save'));
    } finally {
      setIsProcessing(false);
      setStatus('');
    }
  };

  // Reset workspace
  const handleResetWorkspace = () => {
    setHistory({ past: [], present: [], future: [] });
    setSourceFiles(new Map());
    setSelectedIds(new Set());
    setQuickLookIndex(null);
    setMoveToData(null);
  };

  // Density classes map
  const gridDensityClasses = {
    compact: 'grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10 gap-2.5',
    standard: 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 sm:gap-5',
    large: 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6'
  };

  if (pages.length === 0 && !isProcessing) {
    return <Dropzone onFilesSelected={handleInitialFiles} accept="application/pdf" lang={lang} />;
  }

  const primaryFileName = sourceFiles.values().next().value?.name || 'document.pdf';
  const currentQuickLookPage = quickLookIndex !== null ? pages[quickLookIndex] : null;

  return (
    <div className="space-y-6">
      {/* Hidden file input for adding more PDFs */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleAddMorePdf}
        accept="application/pdf"
        className="hidden"
      />

      {/* Sticky Top Action Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white/95 dark:bg-zinc-900/95 p-4 sm:p-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-xs sticky top-4 z-30 backdrop-blur-md transition-colors">
        {/* Document Info */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 sm:w-11 sm:h-11 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-xl flex items-center justify-center shrink-0">
            <FileText size={20} />
          </div>
          <div className="min-w-0">
            <h3 className="font-bold text-zinc-900 dark:text-zinc-100 truncate max-w-[200px] sm:max-w-xs md:max-w-md text-sm sm:text-base">
              {primaryFileName}
              {sourceFiles.size > 1 && (
                <span className="ml-2 text-xs font-normal text-zinc-500 dark:text-zinc-400">
                  (+{sourceFiles.size - 1} more)
                </span>
              )}
            </h3>
            <p className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400 font-semibold uppercase tracking-wider">
              {pages.length} {t('ui.pages')}
            </p>
          </div>
        </div>

        {/* Toolbar & Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* History Controls (Undo / Redo) */}
          <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/90 p-1 rounded-lg border border-zinc-200/60 dark:border-zinc-700/60">
            <button
              type="button"
              onClick={undo}
              disabled={!canUndo || isProcessing}
              className="p-1.5 text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-white dark:hover:bg-zinc-700 rounded-md transition-colors disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
              title={`${t('ui.undo')} (Ctrl+Z)`}
              aria-label={t('ui.undo')}
            >
              <Undo2 size={15} />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={!canRedo || isProcessing}
              className="p-1.5 text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-white dark:hover:bg-zinc-700 rounded-md transition-colors disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
              title={`${t('ui.redo')} (Ctrl+Y)`}
              aria-label={t('ui.redo')}
            >
              <Redo2 size={15} />
            </button>
          </div>

          {/* Add Content Buttons (Insert PDF / Blank Page) */}
          <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-800/90 p-1 rounded-lg border border-zinc-200/60 dark:border-zinc-700/60">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isProcessing}
              className="px-2.5 py-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-white dark:hover:bg-zinc-700 rounded-md transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              title={t('ui.add_more_pdf')}
            >
              <FilePlus size={14} />
              <span className="hidden sm:inline">{t('ui.add_more_pdf')}</span>
            </button>
            <button
              type="button"
              onClick={handleAddBlankPage}
              disabled={isProcessing}
              className="px-2.5 py-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-white dark:hover:bg-zinc-700 rounded-md transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              title={t('ui.add_blank_page')}
            >
              <Plus size={14} />
              <span className="hidden sm:inline">{t('ui.add_blank_page')}</span>
            </button>
          </div>

          {/* Quick Transformations */}
          <div className="flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/90 p-1 rounded-lg border border-zinc-200/60 dark:border-zinc-700/60">
            <button
              type="button"
              onClick={rotateAllPages}
              className="p-1.5 text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-white dark:hover:bg-zinc-700 rounded-md transition-colors cursor-pointer"
              title="Rotate all pages 90°"
            >
              <RotateCw size={14} />
            </button>
            <button
              type="button"
              onClick={reversePageOrder}
              className="p-1.5 text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-white dark:hover:bg-zinc-700 rounded-md transition-colors cursor-pointer"
              title="Reverse page order"
            >
              <ArrowUpDown size={14} />
            </button>
            <button
              type="button"
              onClick={resetOriginalOrder}
              className="p-1.5 text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-white dark:hover:bg-zinc-700 rounded-md transition-colors cursor-pointer"
              title="Reset to original order"
            >
              <RefreshCw size={14} />
            </button>
          </div>

          {/* Grid Density Switcher */}
          <div className="hidden md:flex items-center gap-0.5 bg-zinc-100 dark:bg-zinc-800/90 p-1 rounded-lg border border-zinc-200/60 dark:border-zinc-700/60">
            <button
              type="button"
              onClick={() => setDensity('compact')}
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                density === 'compact'
                  ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-2xs font-bold'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
              title={t('ui.grid_compact')}
            >
              <Grid3X3 size={14} />
            </button>
            <button
              type="button"
              onClick={() => setDensity('standard')}
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                density === 'standard'
                  ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-2xs font-bold'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
              title={t('ui.grid_standard')}
            >
              <LayoutGrid size={14} />
            </button>
            <button
              type="button"
              onClick={() => setDensity('large')}
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                density === 'large'
                  ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-2xs font-bold'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
              title={t('ui.grid_large')}
            >
              <Columns2 size={14} />
            </button>
          </div>

          {/* Reset Workspace Button */}
          <button
            type="button"
            onClick={handleResetWorkspace}
            disabled={isProcessing}
            className="min-h-[38px] px-3.5 py-1.5 bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 rounded-lg font-bold text-xs hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors cursor-pointer disabled:opacity-50"
          >
            {t('ui.cancel')}
          </button>

          {/* Primary Save CTA */}
          <button
            type="button"
            onClick={savePdf}
            disabled={isProcessing || pages.length === 0}
            className="min-h-[38px] px-4 sm:px-5 py-1.5 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-lg font-bold text-xs flex items-center justify-center gap-2 hover:bg-zinc-800 dark:hover:bg-white transition-all shadow-xs disabled:opacity-50 cursor-pointer"
          >
            {isProcessing ? (
              <div className="w-4 h-4 border-2 border-zinc-300 border-t-zinc-900 dark:border-zinc-600 dark:border-t-zinc-100 rounded-full animate-spin" />
            ) : (
              <Download size={14} />
            )}
            <span>{t('ui.save_organized_pdf')}</span>
          </button>
        </div>
      </div>

      {/* Multi-Select & Batch Operations Floating Bar */}
      {selectedIds.size > 0 && (
        <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/80 p-3 sm:p-4 rounded-xl flex flex-wrap items-center justify-between gap-3 transition-all animate-fadeIn">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
            <span className="px-2.5 py-1 rounded-md bg-emerald-600 text-white font-mono font-bold">
              {selectedIds.size} {t('ui.pages_selected')}
            </span>

            {/* Selection Presets */}
            <div className="flex items-center gap-1 border-l border-emerald-300 dark:border-emerald-800 pl-2">
              <button
                type="button"
                onClick={selectAll}
                className="px-2 py-1 rounded hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors cursor-pointer"
              >
                {t('ui.select_all')}
              </button>
              <button
                type="button"
                onClick={selectOddPages}
                className="px-2 py-1 rounded hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors cursor-pointer"
              >
                {t('ui.select_odd')}
              </button>
              <button
                type="button"
                onClick={selectEvenPages}
                className="px-2 py-1 rounded hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors cursor-pointer"
              >
                {t('ui.select_even')}
              </button>
              <button
                type="button"
                onClick={invertSelection}
                className="px-2 py-1 rounded hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors cursor-pointer"
              >
                {t('ui.invert_selection')}
              </button>
              <button
                type="button"
                onClick={deselectAll}
                className="px-2 py-1 rounded hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-zinc-600 dark:text-zinc-400 transition-colors cursor-pointer"
              >
                {t('ui.deselect_all')}
              </button>
            </div>
          </div>

          {/* Batch Actions */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={rotateSelected}
              className="px-3 py-1.5 text-xs font-bold bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 border border-emerald-300 dark:border-emerald-800 rounded-lg hover:bg-emerald-100/50 dark:hover:bg-emerald-900/40 transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCw size={13} />
              <span>{t('ui.rotate_selected')}</span>
            </button>
            <button
              type="button"
              onClick={deleteSelected}
              className="px-3 py-1.5 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
            >
              <Trash2 size={13} />
              <span>{t('ui.delete_selected')}</span>
            </button>
          </div>
        </div>
      )}

      {/* Loading state indicator during preview generation */}
      {isProcessing && pages.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 space-y-4">
          <div className="w-12 h-12 border-3 border-zinc-200 dark:border-zinc-800 border-t-zinc-900 dark:border-t-zinc-100 rounded-full animate-spin" />
          <p className="text-zinc-600 dark:text-zinc-400 font-semibold text-sm animate-pulse">
            {status}
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Main Pages Grid */}
          <div className={gridDensityClasses[density]}>
            {pages.map((page, index) => (
              <PageCard
                key={page.id}
                page={page}
                index={index}
                total={pages.length}
                isSelected={selectedIds.has(page.id)}
                onToggleSelect={toggleSelect}
                onMove={movePage}
                onRotate={rotatePage}
                onDelete={deletePage}
                onQuickLook={handleQuickLook}
                onOpenMoveTo={handleOpenMoveTo}
                onDragStart={handleDragStart}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onDragEnd={handleDragEnd}
                isDragged={draggedIndex === index}
                isDragOver={dragOverIndex === index}
                density={density}
                t={t}
              />
            ))}
          </div>

          {/* Privacy & Feature Notes Footer */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-6 border-t border-zinc-200 dark:border-zinc-800">
            <div className="bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 flex gap-4 items-start">
              <div className="w-10 h-10 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-lg flex items-center justify-center shrink-0">
                <Layers size={20} />
              </div>
              <div className="space-y-1">
                <h4 className="font-bold text-zinc-900 dark:text-zinc-100 text-sm">
                  {t('ui.2d_reorder_title')}
                </h4>
                <p className="text-zinc-600 dark:text-zinc-400 text-xs leading-relaxed">
                  {t('ui.2d_reorder_desc')}
                </p>
              </div>
            </div>

            <div className="bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 flex gap-4 items-start">
              <div className="w-10 h-10 bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 rounded-lg flex items-center justify-center shrink-0 border border-zinc-200 dark:border-zinc-700">
                <ShieldCheck size={20} />
              </div>
              <div className="space-y-1">
                <h4 className="font-bold text-zinc-900 dark:text-zinc-100 text-sm">
                  {t('ui.absolute_privacy_title')}
                </h4>
                <p className="text-zinc-600 dark:text-zinc-400 text-xs leading-relaxed">
                  {t('ui.absolute_privacy_desc')}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Fitur C: Quick Look / High-Res Zoom Modal */}
      {quickLookIndex !== null && currentQuickLookPage && (
        <div 
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn"
          onClick={() => setQuickLookIndex(null)}
        >
          <div 
            className="relative bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <div>
                <h4 className="font-bold text-zinc-900 dark:text-zinc-100 text-sm">
                  {currentQuickLookPage.type === 'blank'
                    ? t('ui.blank_page_label')
                    : `${t('ui.page_label')} ${quickLookIndex + 1} / ${pages.length}`}
                </h4>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono">
                  {currentQuickLookPage.type === 'blank' 
                    ? 'ISO A4 (595 x 842 pt)'
                    : `${t('ui.original_label')}: #${currentQuickLookPage.originalIndex + 1}`}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => rotatePage(currentQuickLookPage.id)}
                  className="p-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors cursor-pointer"
                  title="Rotate 90°"
                >
                  <RotateCw size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deletePage(currentQuickLookPage.id);
                    if (pages.length <= 1) {
                      setQuickLookIndex(null);
                    } else if (quickLookIndex >= pages.length - 1) {
                      setQuickLookIndex(pages.length - 2);
                    }
                  }}
                  className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-500 hover:text-rose-600 transition-colors cursor-pointer"
                  title={t('ui.remove_file')}
                >
                  <Trash2 size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => setQuickLookIndex(null)}
                  className="p-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors cursor-pointer"
                  title={t('ui.close')}
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Modal Body / Large Preview */}
            <div className="flex-1 overflow-auto p-6 flex items-center justify-center bg-zinc-100 dark:bg-zinc-950/60 min-h-[380px]">
              <div 
                className="max-h-[60vh] max-w-full flex items-center justify-center transition-transform duration-200 drop-shadow-md"
                style={{ transform: `rotate(${currentQuickLookPage.rotation}deg)` }}
              >
                <img
                  src={currentQuickLookPage.preview}
                  alt={`Preview page ${quickLookIndex + 1}`}
                  className="max-h-[58vh] max-w-full object-contain rounded-lg"
                />
              </div>
            </div>

            {/* Modal Footer / Navigation Controls */}
            <div className="px-5 py-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-xs font-semibold">
              <button
                type="button"
                onClick={() => setQuickLookIndex((prev) => (prev !== null && prev > 0 ? prev - 1 : prev))}
                disabled={quickLookIndex === 0}
                className="px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors flex items-center gap-1 cursor-pointer"
              >
                <ChevronLeft size={16} />
                <span>Prev (←)</span>
              </button>

              <span className="font-mono text-zinc-500 dark:text-zinc-400">
                {quickLookIndex + 1} of {pages.length}
              </span>

              <button
                type="button"
                onClick={() => setQuickLookIndex((prev) => (prev !== null && prev < pages.length - 1 ? prev + 1 : prev))}
                disabled={quickLookIndex === pages.length - 1}
                className="px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors flex items-center gap-1 cursor-pointer"
              >
                <span>Next (→)</span>
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fitur E: Move to Position Popover Modal */}
      {moveToData && (
        <div 
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn"
          onClick={() => setMoveToData(null)}
        >
          <div 
            className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 max-w-sm w-full shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-zinc-900 dark:text-zinc-100 text-sm">
                {t('ui.move_page')}
              </h4>
              <button
                type="button"
                onClick={() => setMoveToData(null)}
                className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              {t('ui.jump_to')} <strong>#{moveToData.index + 1}</strong>:
            </p>

            <form onSubmit={handleExecuteMoveTo} className="space-y-4">
              <div>
                <input
                  type="number"
                  min="1"
                  max={pages.length}
                  value={targetPositionInput}
                  onChange={(e) => setTargetPositionInput(e.target.value)}
                  autoFocus
                  className="w-full px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-100 font-mono"
                  placeholder={`1 - ${pages.length}`}
                />
                <span className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 block">
                  Valid range: 1 s.d. {pages.length}
                </span>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setMoveToData(null)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer"
                >
                  {t('ui.cancel')}
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg text-xs font-bold bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-white cursor-pointer shadow-xs"
                >
                  {t('ui.move_to_position')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default withErrorBoundary(PdfOrganizer);
