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
          <div className="bg-m3-surface-container rounded-[28px] p-4 sm:p-6 transition-colors">
            {/* Header Toolbar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 pb-4 border-b border-m3-outline-variant/40">
              <div className="flex items-center gap-2.5">
                <FileText size={18} className="text-m3-primary" />
                <h3 className="font-bold text-m3-on-surface text-base font-outfit">
                  {t('tool.merge.title')}
                </h3>
                <span className="tabular-nums text-xs font-semibold px-3 py-0.5 rounded-full bg-m3-primary-container text-m3-on-primary-container">
                  {items.length} {t('ui.files') || 'files'}
                </span>
              </div>

              {/* Sorting Presets (Fitur D) */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={sortAlphaAsc}
                  className="px-3.5 py-1.5 text-xs font-semibold text-m3-on-surface-variant hover:text-m3-on-surface bg-m3-surface-low hover:bg-m3-surface-high rounded-full transition-colors flex items-center gap-1.5 cursor-pointer"
                  title={t('ui.sort_az')}
                >
                  <ArrowDownAZ size={13} />
                  <span>A-Z</span>
                </button>
                <button
                  type="button"
                  onClick={sortAlphaDesc}
                  className="px-3.5 py-1.5 text-xs font-semibold text-m3-on-surface-variant hover:text-m3-on-surface bg-m3-surface-low hover:bg-m3-surface-high rounded-full transition-colors flex items-center gap-1.5 cursor-pointer"
                  title={t('ui.sort_za')}
                >
                  <ArrowUpZA size={13} />
                  <span>Z-A</span>
                </button>
                <button
                  type="button"
                  onClick={reverseOrder}
                  className="px-3.5 py-1.5 text-xs font-semibold text-m3-on-surface-variant hover:text-m3-on-surface bg-m3-surface-low hover:bg-m3-surface-high rounded-full transition-colors flex items-center gap-1.5 cursor-pointer"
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
                    className={`flex flex-col sm:flex-row sm:items-center gap-3.5 bg-m3-surface-lowest dark:bg-m3-surface-high p-3.5 sm:p-4 rounded-[20px] border transition-all duration-150 select-none ${
                      draggedIndex === index
                        ? 'opacity-40 scale-95 border-dashed border-m3-primary'
                        : dragOverIndex === index
                        ? 'ring-2 ring-m3-primary border-transparent shadow-md scale-[1.01]'
                        : 'border-transparent hover:border-m3-outline-variant/60'
                    }`}
                  >
                    {/* Left: Drag Handle & Thumbnail Cover (Fitur B) */}
                    <div className="flex items-center gap-2.5 shrink-0">
                      <div 
                        className="text-m3-on-surface-variant hover:text-m3-on-surface cursor-grab active:cursor-grabbing p-1"
                        title="Drag to reorder"
                      >
                        <GripVertical size={16} />
                      </div>

                      {/* Mini Cover Thumbnail */}
                      <div className="w-10 h-13 sm:w-12 sm:h-16 rounded-xl overflow-hidden bg-m3-surface-container flex items-center justify-center shrink-0">
                        {item.thumbnail ? (
                          <img
                            src={item.thumbnail}
                            alt={`Cover ${item.name}`}
                            className="w-full h-full object-contain pointer-events-none"
                            loading="lazy"
                          />
                        ) : (
                          <FileText size={20} className="text-m3-on-surface-variant" />
                        )}
                      </div>
                    </div>

                    {/* Middle: File Meta Info */}
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-m3-secondary-container text-m3-on-secondary-container tabular-nums">
                          #{index + 1}
                        </span>
                        <div className="text-sm font-semibold text-m3-on-surface truncate" title={item.name}>
                          {item.name}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-m3-on-surface-variant tabular-nums">
                        <span className="font-semibold text-m3-on-surface">
                          {item.pageCount} {t('ui.pages')}
                        </span>
                        <span>·</span>
                        <span>{(item.size / 1024).toFixed(1)} KB</span>
                      </div>
                    </div>

                    {/* Fitur F: Page Range Filter Input */}
                    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto bg-m3-surface-container px-3.5 py-2 rounded-2xl sm:rounded-full">
                      <label htmlFor={`range-${item.id}`} className="text-xs font-medium text-m3-on-surface-variant">
                        {t('ui.page_range_label')}
                      </label>
                      <input
                        id={`range-${item.id}`}
                        type="text"
                        value={item.pageRange}
                        onChange={(e) => updatePageRange(item.id, e.target.value)}
                        placeholder="all or 1-3, 5"
                        className={`flex-1 sm:flex-none w-24 sm:w-32 min-w-[96px] min-h-[36px] px-3 py-1.5 text-xs font-mono bg-m3-surface-lowest dark:bg-m3-surface-low border rounded-full focus:outline-none focus:ring-2 ${
                          isOutOfRange
                            ? 'border-m3-error text-m3-error focus:ring-m3-error'
                            : 'border-m3-outline-variant/50 text-m3-on-surface focus:ring-m3-primary'
                        }`}
                        title={t('ui.page_range_hint')}
                      />
                      <span className="text-[11px] tabular-nums text-m3-on-surface-variant">
                        ({targetIndices.length} pgs)
                      </span>
                    </div>

                    {/* Right: Manual Move & Remove Controls (Fitur A) */}
                    <div className="flex items-center gap-1 shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => moveUp(index)}
                        disabled={index === 0}
                        className="w-11 h-11 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-m3-on-surface-variant hover:text-m3-on-surface hover:bg-m3-surface-container disabled:opacity-25 disabled:cursor-not-allowed transition-colors cursor-pointer"
                        title={t('ui.move_up')}
                        aria-label={`${t('ui.move_up')} ${item.name}`}
                      >
                        <ArrowUp size={15} />
                      </button>

                      <button
                        type="button"
                        onClick={() => moveDown(index)}
                        disabled={index === items.length - 1}
                        className="w-11 h-11 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-m3-on-surface-variant hover:text-m3-on-surface hover:bg-m3-surface-container disabled:opacity-25 disabled:cursor-not-allowed transition-colors cursor-pointer"
                        title={t('ui.move_down')}
                        aria-label={`${t('ui.move_down')} ${item.name}`}
                      >
                        <ArrowDown size={15} />
                      </button>

                      <button
                        type="button"
                        onClick={() => removeItem(index)}
                        className="w-11 h-11 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-m3-on-surface-variant hover:text-m3-on-error-container hover:bg-m3-error-container transition-colors cursor-pointer ml-1"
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
              className="w-full mt-4 py-3 border border-dashed border-m3-outline-variant hover:border-m3-primary rounded-full text-m3-on-surface font-semibold flex items-center justify-center gap-2 hover:bg-m3-primary-container/35 transition-colors text-sm cursor-pointer disabled:opacity-50"
            >
              <Plus size={16} className="text-m3-primary" />
              <span>{t('ui.add_more_pdfs')}</span>
            </button>
          </div>

          {/* Fitur E: Telemetry Summary & Custom Output Filename Card */}
          <div className="bg-m3-surface-container rounded-[28px] p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-m3-outline-variant/40">
              {/* Telemetry Metrics */}
              <div className="flex items-center gap-6 text-xs">
                <div>
                  <span className="text-m3-on-surface-variant block uppercase tracking-wider text-[10px] font-semibold">
                    {t('ui.files') || 'Files'}
                  </span>
                  <span className="font-bold tabular-nums text-sm sm:text-base text-m3-on-surface">
                    {items.length}
                  </span>
                </div>
                <div className="border-l border-m3-outline-variant/40 pl-6">
                  <span className="text-m3-on-surface-variant block uppercase tracking-wider text-[10px] font-semibold">
                    {t('ui.total_pages_to_merge')}
                  </span>
                  <span className="font-bold tabular-nums text-sm sm:text-base text-m3-tertiary flex items-center gap-1.5">
                    <FileCheck2 size={15} />
                    {totalIncludedPages} {t('ui.pages')}
                  </span>
                </div>
                <div className="border-l border-m3-outline-variant/40 pl-6 hidden md:block">
                  <span className="text-m3-on-surface-variant block uppercase tracking-wider text-[10px] font-semibold">
                    Size
                  </span>
                  <span className="font-bold tabular-nums text-sm sm:text-base text-m3-on-surface">
                    {(totalInputBytes / (1024 * 1024)).toFixed(2)} MB
                  </span>
                </div>
              </div>

              {/* Custom Filename Field */}
              <div className="flex items-center gap-2 max-w-sm w-full">
                <label htmlFor="output-filename" className="text-xs font-semibold text-m3-on-surface-variant whitespace-nowrap">
                  {t('ui.output_filename')}:
                </label>
                <div className="relative flex-1">
                  <input
                    id="output-filename"
                    type="text"
                    value={outputFilename}
                    onChange={(e) => setOutputFilename(e.target.value)}
                    placeholder="merged-document.pdf"
                    className="w-full px-4 py-2 text-xs font-medium bg-m3-surface-high rounded-full text-m3-on-surface focus:outline-none focus:ring-2 focus:ring-m3-primary"
                  />
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="text-xs font-medium text-m3-on-surface-variant">
                {isProcessing && statusText && (
                  <span className="animate-pulse flex items-center gap-2 text-m3-on-surface font-semibold">
                    <div className="w-3.5 h-3.5 border-2 border-m3-primary/30 border-t-m3-primary rounded-full animate-spin" />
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
                  className="tool-button-secondary text-xs"
                >
                  {t('ui.clear')}
                </button>

                <button
                  type="button"
                  onClick={mergePdfs}
                  disabled={items.length < 2 || totalIncludedPages === 0 || isProcessing}
                  className="tool-button-primary flex items-center gap-2 text-xs"
                >
                  {isProcessing ? (
                    <div className="w-4 h-4 border-2 border-m3-on-primary/30 border-t-m3-on-primary rounded-full animate-spin" />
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
