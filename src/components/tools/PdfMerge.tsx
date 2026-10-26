import { withErrorBoundary } from '../ui/withErrorBoundary';
import { PrivacyShieldCard } from '../ui/PrivacyShieldCard';
import toast from 'react-hot-toast';
import { useState, useRef } from 'react';
import { Dropzone } from '../ui/Dropzone';
import { 
  Download, 
  Plus, 
  FileText, 
  X, 
  ArrowUp, 
  ArrowDown, 
  ArrowUpDown, 
  ArrowDownAZ, 
  ArrowUpZA, 
  GripVertical,
  FileCheck2
} from 'lucide-react';
import { useTranslations } from '../../lib/i18n';
import { useDownload } from '../../lib/hooks/useDownload';
import { loadPdfjs, renderPageToDataUrl } from '../../lib/pdfUtils';

interface Props {
  lang?: string;
}

export interface MergeItem {
  id: string;
  file: File;
  name: string;
  size: number;
  pageCount: number;
  thumbnail: string;
  pageRange: string;
}

/**
 * Pure utility to parse custom page range syntax like "1-3, 5, 8-10" or "all".
 * Returns sorted 0-indexed page numbers.
 */
export function parsePageRange(rangeStr: string, maxPages: number): number[] {
  const trimmed = rangeStr.trim().toLowerCase();
  if (!trimmed || trimmed === 'all') {
    return Array.from({ length: maxPages }, (_, i) => i);
  }

  const result = new Set<number>();
  const tokens = trimmed.split(/[,;\s]+/).filter(Boolean);

  for (const token of tokens) {
    if (token.includes('-')) {
      const [startStr, endStr] = token.split('-');
      const start = parseInt(startStr, 10);
      const end = parseInt(endStr, 10);
      if (!isNaN(start) && !isNaN(end) && start <= end) {
        for (let p = Math.max(1, start); p <= Math.min(maxPages, end); p++) {
          result.add(p - 1);
        }
      }
    } else {
      const pageNum = parseInt(token, 10);
      if (!isNaN(pageNum) && pageNum >= 1 && pageNum <= maxPages) {
        result.add(pageNum - 1);
      }
    }
  }

  return Array.from(result).sort((a, b) => a - b);
}

function PdfMerge({ lang = 'en' }: Props) {
  const t = useTranslations(lang);
  const { download } = useDownload();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [items, setItems] = useState<MergeItem[]>([]);
  const [outputFilename, setOutputFilename] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusText, setStatusText] = useState<string>('');

  // Drag-and-drop reorder state
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  // Load thumbnail and page count for a PDF file
  const loadPdfMeta = async (file: File): Promise<{ pageCount: number; thumbnail: string }> => {
    try {
      const pdfjsLib = await loadPdfjs();
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer.slice(0) }).promise;
      const pageCount = pdf.numPages;
      const firstPage = await pdf.getPage(1);
      const thumbnail = await renderPageToDataUrl(firstPage, 0.45, { type: 'image/webp', quality: 0.5 });
      return { pageCount, thumbnail };
    } catch (err) {
      console.error('Error loading PDF metadata:', err);
      return { pageCount: 1, thumbnail: '' };
    }
  };

  const handleFiles = async (newFiles: File[]) => {
    if (!newFiles || newFiles.length === 0) return;
    setIsProcessing(true);
    setStatusText(t('ui.generating_previews') || 'Reading files...');

    const newItems: MergeItem[] = [];
    for (const file of newFiles) {
      const { pageCount, thumbnail } = await loadPdfMeta(file);
      newItems.push({
        id: `merge-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        file,
        name: file.name,
        size: file.size,
        pageCount,
        thumbnail,
        pageRange: 'all',
      });
    }

    setItems((prev) => {
      const updated = [...prev, ...newItems];
      if (!outputFilename && updated.length > 0) {
        setOutputFilename(`${updated[0].name.replace(/\.pdf$/i, '')}-merged.pdf`);
      }
      return updated;
    });

    setIsProcessing(false);
    setStatusText('');
  };

  const removeItem = (index: number) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const moveUp = (index: number) => {
    if (index === 0) return;
    setItems((prev) => {
      const next = [...prev];
      const temp = next[index - 1];
      next[index - 1] = next[index];
      next[index] = temp;
      return next;
    });
  };

  const moveDown = (index: number) => {
    setItems((prev) => {
      if (index >= prev.length - 1) return prev;
      const next = [...prev];
      const temp = next[index + 1];
      next[index + 1] = next[index];
      next[index] = temp;
      return next;
    });
  };

  // Sorting Presets (Fitur D)
  const sortAlphaAsc = () => {
    setItems((prev) => [...prev].sort((a, b) => a.name.localeCompare(b.name)));
  };

  const sortAlphaDesc = () => {
    setItems((prev) => [...prev].sort((a, b) => b.name.localeCompare(a.name)));
  };

  const reverseOrder = () => {
    setItems((prev) => [...prev].reverse());
  };

  const updatePageRange = (id: string, range: string) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, pageRange: range } : item))
    );
  };

  // Drag and drop reordering handlers (Fitur A)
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
      setItems((prev) => {
        const next = [...prev];
        const [moved] = next.splice(draggedIndex, 1);
        next.splice(targetIndex, 0, moved);
        return next;
      });
    }
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  // Telemetry computation (Fitur E)
  const totalIncludedPages = items.reduce((sum, item) => {
    const included = parsePageRange(item.pageRange, item.pageCount);
    return sum + included.length;
  }, 0);

  const totalInputBytes = items.reduce((sum, item) => sum + item.size, 0);

  // Execution: Merge PDFs with pdf-lib
  const mergePdfs = async () => {
    if (items.length < 2) return;
    setIsProcessing(true);
    setStatusText(t('ui.merging_pdfs') || 'Merging PDFs...');

    try {
      const { PDFDocument } = await import('pdf-lib');
      const mergedPdf = await PDFDocument.create();

      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        setStatusText(`Merging ${i + 1}/${items.length}: ${item.name}`);
        const arrayBuffer = await item.file.arrayBuffer();
        const pdf = await PDFDocument.load(arrayBuffer);
        const targetIndices = parsePageRange(item.pageRange, pdf.getPageCount());

        if (targetIndices.length > 0) {
          const copiedPages = await mergedPdf.copyPages(pdf, targetIndices);
          copiedPages.forEach((page) => mergedPdf.addPage(page));
        }
      }

      if (mergedPdf.getPageCount() === 0) {
        toast.error('No pages selected in the specified ranges');
        setIsProcessing(false);
        return;
      }

      const pdfBytes = await mergedPdf.save();
      const blob = new Blob([pdfBytes.buffer] as BlobPart[], { type: 'application/pdf' });
      
      const cleanName = outputFilename.trim()
        ? (outputFilename.trim().toLowerCase().endsWith('.pdf') ? outputFilename.trim() : `${outputFilename.trim()}.pdf`)
        : (items[0]?.name ? `${items[0].name.replace(/\.pdf$/i, '')}-merged.pdf` : 'merged_document.pdf');

      download(blob, cleanName);
      toast.success(t('tool.merge.title'));
    } catch (error) {
      console.error('Merge failed:', error);
      toast.error(t('ui.error_merge_failed') || 'Merge failed');
    } finally {
      setIsProcessing(false);
      setStatusText('');
    }
  };

  return (
    <div className="space-y-8">
      {/* Hidden file input for adding more PDFs */}
      <input
        type="file"
        ref={fileInputRef}
        accept="application/pdf"
        multiple
        className="hidden"
        onChange={(e) => {
          const newFiles = Array.from(e.target.files || []);
          handleFiles(newFiles);
          if (e.target) e.target.value = '';
        }}
      />

      {items.length === 0 ? (
        <Dropzone onFilesSelected={handleFiles} accept="application/pdf" multiple={true} lang={lang} />
      ) : (
        <div className="space-y-6">
          {/* Main List Container */}
          <div className="bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-6 transition-colors">
            {/* Header Toolbar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 pb-4 border-b border-zinc-200/80 dark:border-zinc-800">
              <div className="flex items-center gap-2">
                <FileText size={18} className="text-zinc-700 dark:text-zinc-300" />
                <h3 className="font-bold text-zinc-900 dark:text-zinc-50 text-base">
                  {t('tool.merge.title')}
                </h3>
                <span className="font-mono tabular-nums text-xs font-semibold px-2 py-0.5 rounded-md bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                  {items.length} {t('ui.files') || 'files'}
                </span>
              </div>

              {/* Sorting Presets (Fitur D) */}
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={sortAlphaAsc}
                  className="px-2.5 py-1 text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 rounded-md transition-colors flex items-center gap-1 cursor-pointer border border-zinc-200/60 dark:border-zinc-700/60"
                  title={t('ui.sort_az')}
                >
                  <ArrowDownAZ size={13} />
                  <span>A–Z</span>
                </button>
                <button
                  type="button"
                  onClick={sortAlphaDesc}
                  className="px-2.5 py-1 text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 rounded-md transition-colors flex items-center gap-1 cursor-pointer border border-zinc-200/60 dark:border-zinc-700/60"
                  title={t('ui.sort_za')}
                >
                  <ArrowUpZA size={13} />
                  <span>Z–A</span>
                </button>
                <button
                  type="button"
                  onClick={reverseOrder}
                  className="px-2.5 py-1 text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 rounded-md transition-colors flex items-center gap-1 cursor-pointer border border-zinc-200/60 dark:border-zinc-700/60"
                  title={t('ui.reverse_order')}
                >
                  <ArrowUpDown size={13} />
                  <span className="hidden sm:inline">{t('ui.reverse_order')}</span>
                </button>
              </div>
            </div>

            {/* Reorderable File Rows (Fitur A, B, F) */}
            <div className="space-y-3">
              {items.map((item, index) => {
                const targetIndices = parsePageRange(item.pageRange, item.pageCount);
                const isOutOfRange = targetIndices.length === 0;

                return (
                  <div
                    key={item.id}
                    draggable
                    onDragStart={(e) => handleDragStart(index, e)}
                    onDragOver={(e) => handleDragOver(index, e)}
                    onDragLeave={() => handleDragLeave(index)}
                    onDrop={(e) => handleDrop(index, e)}
                    onDragEnd={handleDragEnd}
                    className={`flex flex-col sm:flex-row sm:items-center gap-3.5 bg-white dark:bg-zinc-900 p-3 sm:p-4 rounded-xl border transition-all duration-150 select-none ${
                      draggedIndex === index
                        ? 'opacity-40 scale-95 border-dashed border-zinc-400 dark:border-zinc-600'
                        : dragOverIndex === index
                        ? 'ring-2 ring-zinc-900 dark:ring-zinc-100 border-transparent shadow-lg scale-[1.01]'
                        : 'border-zinc-200/80 dark:border-zinc-800 shadow-2xs hover:border-zinc-300 dark:hover:border-zinc-700'
                    }`}
                  >
                    {/* Left: Drag Handle & Thumbnail Cover (Fitur B) */}
                    <div className="flex items-center gap-2.5 shrink-0">
                      <div 
                        className="text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 cursor-grab active:cursor-grabbing p-1"
                        title="Drag to reorder"
                      >
                        <GripVertical size={16} />
                      </div>

                      {/* Mini Cover Thumbnail */}
                      <div className="w-10 h-13 sm:w-12 sm:h-16 rounded-md overflow-hidden bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-700 flex items-center justify-center shrink-0 shadow-2xs">
                        {item.thumbnail ? (
                          <img
                            src={item.thumbnail}
                            alt={`Cover ${item.name}`}
                            className="w-full h-full object-contain pointer-events-none"
                            loading="lazy"
                          />
                        ) : (
                          <FileText size={20} className="text-zinc-400" />
                        )}
                      </div>
                    </div>

                    {/* Middle: File Meta Info */}
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                          #{index + 1}
                        </span>
                        <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-50 truncate" title={item.name}>
                          {item.name}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-zinc-500 dark:text-zinc-400">
                        <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                          {item.pageCount} {t('ui.pages')}
                        </span>
                        <span>•</span>
                        <span>{(item.size / 1024).toFixed(1)} KB</span>
                      </div>
                    </div>

                    {/* Fitur F: Page Range Filter Input */}
                    <div className="flex items-center gap-2 shrink-0 bg-zinc-50 dark:bg-zinc-800/60 px-3 py-1.5 rounded-lg border border-zinc-200/70 dark:border-zinc-700/60">
                      <label htmlFor={`range-${item.id}`} className="text-xs font-medium text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
                        {t('ui.page_range_label')}
                      </label>
                      <input
                        id={`range-${item.id}`}
                        type="text"
                        value={item.pageRange}
                        onChange={(e) => updatePageRange(item.id, e.target.value)}
                        placeholder="all or 1-3, 5"
                        className={`w-28 sm:w-32 px-2 py-1 text-xs font-mono bg-white dark:bg-zinc-900 border rounded focus:outline-none focus:ring-1 ${
                          isOutOfRange
                            ? 'border-rose-400 text-rose-600 focus:ring-rose-400'
                            : 'border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 focus:ring-zinc-900 dark:focus:ring-zinc-100'
                        }`}
                        title={t('ui.page_range_hint')}
                      />
                      <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                        ({targetIndices.length} pgs)
                      </span>
                    </div>

                    {/* Right: Manual Move & Remove Controls (Fitur A) */}
                    <div className="flex items-center gap-1 shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => moveUp(index)}
                        disabled={index === 0}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-20 disabled:cursor-not-allowed transition-colors cursor-pointer"
                        title={t('ui.move_up')}
                        aria-label={`${t('ui.move_up')} ${item.name}`}
                      >
                        <ArrowUp size={15} />
                      </button>

                      <button
                        type="button"
                        onClick={() => moveDown(index)}
                        disabled={index === items.length - 1}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-20 disabled:cursor-not-allowed transition-colors cursor-pointer"
                        title={t('ui.move_down')}
                        aria-label={`${t('ui.move_down')} ${item.name}`}
                      >
                        <ArrowDown size={15} />
                      </button>

                      <button
                        type="button"
                        onClick={() => removeItem(index)}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer ml-1"
                        aria-label={t('ui.remove_file')}
                        title={t('ui.remove_file')}
                      >
                        <X size={15} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Add More PDFs Button */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isProcessing}
              className="w-full mt-4 py-3 border border-dashed border-zinc-300 dark:border-zinc-700 rounded-lg text-zinc-600 dark:text-zinc-300 font-semibold flex items-center justify-center gap-2 hover:border-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors text-sm cursor-pointer disabled:opacity-50"
            >
              <Plus size={16} />
              <span>{t('ui.add_more_pdfs')}</span>
            </button>
          </div>

          {/* Fitur E: Telemetry Summary & Custom Output Filename Card */}
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-zinc-100 dark:border-zinc-800">
              {/* Telemetry Metrics */}
              <div className="flex items-center gap-6 text-xs">
                <div>
                  <span className="text-zinc-500 dark:text-zinc-400 block uppercase font-mono tracking-wider text-[10px]">
                    {t('ui.files') || 'Files'}
                  </span>
                  <span className="font-bold font-mono text-sm sm:text-base text-zinc-900 dark:text-zinc-100">
                    {items.length}
                  </span>
                </div>
                <div className="border-l border-zinc-200 dark:border-zinc-800 pl-6">
                  <span className="text-zinc-500 dark:text-zinc-400 block uppercase font-mono tracking-wider text-[10px]">
                    {t('ui.total_pages_to_merge')}
                  </span>
                  <span className="font-bold font-mono text-sm sm:text-base text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                    <FileCheck2 size={15} />
                    {totalIncludedPages} {t('ui.pages')}
                  </span>
                </div>
                <div className="border-l border-zinc-200 dark:border-zinc-800 pl-6 hidden md:block">
                  <span className="text-zinc-500 dark:text-zinc-400 block uppercase font-mono tracking-wider text-[10px]">
                    Size
                  </span>
                  <span className="font-bold font-mono text-sm sm:text-base text-zinc-900 dark:text-zinc-100">
                    {(totalInputBytes / (1024 * 1024)).toFixed(2)} MB
                  </span>
                </div>
              </div>

              {/* Custom Filename Field */}
              <div className="flex items-center gap-2 max-w-sm w-full">
                <label htmlFor="output-filename" className="text-xs font-semibold text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                  {t('ui.output_filename')}:
                </label>
                <div className="relative flex-1">
                  <input
                    id="output-filename"
                    type="text"
                    value={outputFilename}
                    onChange={(e) => setOutputFilename(e.target.value)}
                    placeholder="merged-document.pdf"
                    className="w-full px-3 py-1.5 text-xs font-mono bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-1 focus:ring-zinc-900 dark:focus:ring-zinc-100"
                  />
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {isProcessing && statusText && (
                  <span className="animate-pulse flex items-center gap-2 text-zinc-700 dark:text-zinc-300 font-semibold">
                    <div className="w-3.5 h-3.5 border-2 border-zinc-300 border-t-zinc-900 dark:border-zinc-600 dark:border-t-zinc-100 rounded-full animate-spin" />
                    {statusText}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setItems([]);
                    setOutputFilename('');
                  }}
                  disabled={isProcessing}
                  className="px-4 py-2.5 bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 rounded-lg font-semibold hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors text-xs cursor-pointer disabled:opacity-50"
                >
                  {t('ui.clear')}
                </button>

                <button
                  type="button"
                  onClick={mergePdfs}
                  disabled={items.length < 2 || totalIncludedPages === 0 || isProcessing}
                  className="px-6 py-2.5 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-lg font-bold flex items-center gap-2 hover:bg-zinc-800 dark:hover:bg-white transition-all shadow-xs disabled:opacity-50 cursor-pointer text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
                >
                  {isProcessing ? (
                    <div className="w-4 h-4 border-2 border-zinc-300 border-t-zinc-900 dark:border-zinc-600 dark:border-t-zinc-100 rounded-full animate-spin" />
                  ) : (
                    <Download size={15} />
                  )}
                  <span>{t('tool.merge.title')}</span>
                </button>
              </div>
            </div>
          </div>

          <PrivacyShieldCard t={t} descKey="ui.merge_privacy_desc" decorIcon={FileText} />
        </div>
      )}
    </div>
  );
}

export default withErrorBoundary(PdfMerge);
