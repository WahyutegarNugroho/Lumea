import { withErrorBoundary } from '../ui/withErrorBoundary';
import toast from 'react-hot-toast';
import { useState, useEffect, useRef, useCallback } from 'react';
import { Dropzone } from '../ui/Dropzone';
import {
  FileImage,
  FileText,
  Download,
  RotateCcw,
  RotateCw,
  Plus,
  Trash2,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Loader2,
  Check,
  CheckCircle2,
  Layout,
} from 'lucide-react';
import { useTranslations } from '../../lib/i18n';
import { useDownload } from '../../lib/hooks/useDownload';

interface Props {
  lang?: string;
}

export type PageSizeOption = 'a4' | 'letter' | 'fit';
export type OrientationOption = 'auto' | 'portrait' | 'landscape';
export type MarginOption = 'none' | 'small' | 'big';

export interface ImageItem {
  id: string;
  file: File;
  previewUrl: string;
  rotation: number;
  width: number;
  height: number;
}

export interface ConversionResult {
  blob: Blob;
  size: number;
  pageCount: number;
  fileName: string;
}

// Standard page dimensions in points (72 pt per inch)
const PAGE_DIMENSIONS = {
  a4: { width: 595.28, height: 841.89 },
  letter: { width: 612.0, height: 792.0 },
};

const MARGIN_VALUES: Record<MarginOption, number> = {
  none: 0,
  small: 20, // ~7mm
  big: 40, // ~14mm
};

function JpgToPdf({ lang = 'en' }: Props) {
  const t = useTranslations(lang);
  const { download } = useDownload();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [images, setImages] = useState<ImageItem[]>([]);
  const [pageSize, setPageSize] = useState<PageSizeOption>('a4');
  const [orientation, setOrientation] = useState<OrientationOption>('auto');
  const [margin, setMargin] = useState<MarginOption>('small');

  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0, stage: '' });
  const [result, setResult] = useState<ConversionResult | null>(null);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

  // Clean up object URLs on unmount or when image items change
  useEffect(() => {
    return () => {
      images.forEach((img) => URL.revokeObjectURL(img.previewUrl));
    };
  }, [images]);

  // Load image natural dimensions helper
  const inspectDimensions = (file: File): Promise<{ width: number; height: number }> => {
    return new Promise((resolve) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve({
          width: img.naturalWidth || 800,
          height: img.naturalHeight || 600,
        });
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve({ width: 800, height: 600 });
      };
      img.src = url;
    });
  };

  const handleFiles = async (newFiles: File[]) => {
    if (!newFiles.length) return;
    setResult(null);

    const newItems: ImageItem[] = [];
    for (const f of newFiles) {
      const dims = await inspectDimensions(f);
      newItems.push({
        id: `${f.name}-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        file: f,
        previewUrl: URL.createObjectURL(f),
        rotation: 0,
        width: dims.width,
        height: dims.height,
      });
    }

    setImages((prev) => [...prev, ...newItems]);
  };

  const removeImage = (index: number) => {
    const item = images[index];
    if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl);
    setImages((prev) => prev.filter((_, i) => i !== index));
    setResult(null);
  };

  const rotateImage = (index: number) => {
    setImages((prev) =>
      prev.map((item, i) => {
        if (i !== index) return item;
        return {
          ...item,
          rotation: (item.rotation + 90) % 360,
        };
      })
    );
    setResult(null);
  };

  const moveImage = useCallback((fromIndex: number, toIndex: number) => {
    setImages((prev) => {
      if (fromIndex < 0 || fromIndex >= prev.length || toIndex < 0 || toIndex >= prev.length) {
        return prev;
      }
      const updated = [...prev];
      const [moved] = updated.splice(fromIndex, 1);
      updated.splice(toIndex, 0, moved);
      return updated;
    });
    setResult(null);
  }, []);

  const clearAll = () => {
    images.forEach((img) => URL.revokeObjectURL(img.previewUrl));
    setImages([]);
    setResult(null);
    setProgress({ current: 0, total: 0, stage: '' });
  };

  // Convert image to JPEG bytes (renders on canvas if rotated or not JPEG/PNG)
  const processImageBytes = async (
    item: ImageItem
  ): Promise<{ bytes: Uint8Array; format: 'jpg' | 'png'; width: number; height: number }> => {
    // If not rotated and already JPG or PNG, read arrayBuffer directly
    if (item.rotation === 0 && (item.file.type === 'image/jpeg' || item.file.type === 'image/jpg')) {
      const buf = await item.file.arrayBuffer();
      return { bytes: new Uint8Array(buf), format: 'jpg', width: item.width, height: item.height };
    }
    if (item.rotation === 0 && item.file.type === 'image/png') {
      const buf = await item.file.arrayBuffer();
      return { bytes: new Uint8Array(buf), format: 'png', width: item.width, height: item.height };
    }

    // Render rotated or webp image to canvas
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = async () => {
        const isRotatedQuarter = item.rotation === 90 || item.rotation === 270;
        const targetW = isRotatedQuarter ? img.naturalHeight : img.naturalWidth;
        const targetH = isRotatedQuarter ? img.naturalWidth : img.naturalHeight;

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas 2D context unavailable'));
          return;
        }

        ctx.translate(targetW / 2, targetH / 2);
        ctx.rotate((item.rotation * Math.PI) / 180);
        ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);

        canvas.toBlob(
          async (blob) => {
            if (!blob) {
              reject(new Error('Blob conversion failed'));
              return;
            }
            const buf = await blob.arrayBuffer();
            resolve({
              bytes: new Uint8Array(buf),
              format: 'jpg',
              width: targetW,
              height: targetH,
            });
          },
          'image/jpeg',
          0.92
        );
      };
      img.onerror = reject;
      img.src = item.previewUrl;
    });
  };

  const convertToPdf = async () => {
    if (images.length === 0) return;
    setIsProcessing(true);
    setProgress({ current: 0, total: images.length, stage: t('ui.generating_pdf') });

    try {
      const { PDFDocument } = await import('pdf-lib');
      const pdfDoc = await PDFDocument.create();
      const marginPt = MARGIN_VALUES[margin];

      for (let i = 0; i < images.length; i++) {
        const item = images[i];
        setProgress({
          current: i + 1,
          total: images.length,
          stage: `${t('ui.processing_image_n')} ${i + 1} / ${images.length}`,
        });

        const { bytes, format, width: imgW, height: imgH } = await processImageBytes(item);
        const embeddedImage =
          format === 'png' ? await pdfDoc.embedPng(bytes) : await pdfDoc.embedJpg(bytes);

        const isLandscape = imgW > imgH;
        let pageW = imgW;
        let pageH = imgH;

        if (pageSize === 'fit') {
          pageW = imgW + marginPt * 2;
          pageH = imgH + marginPt * 2;
        } else {
          const dims = PAGE_DIMENSIONS[pageSize];
          let useLandscape = false;
          if (orientation === 'landscape') useLandscape = true;
          else if (orientation === 'portrait') useLandscape = false;
          else useLandscape = isLandscape; // auto

          pageW = useLandscape ? dims.height : dims.width;
          pageH = useLandscape ? dims.width : dims.height;
        }

        // Calculate fitted image dimensions inside margins
        const availableW = Math.max(10, pageW - marginPt * 2);
        const availableH = Math.max(10, pageH - marginPt * 2);
        const scale = Math.min(availableW / imgW, availableH / imgH);
        const drawW = imgW * scale;
        const drawH = imgH * scale;

        // Centered position
        const drawX = (pageW - drawW) / 2;
        const drawY = (pageH - drawH) / 2;

        const page = pdfDoc.addPage([pageW, pageH]);
        page.drawImage(embeddedImage, {
          x: drawX,
          y: drawY,
          width: drawW,
          height: drawH,
        });
      }

      setProgress({ current: images.length, total: images.length, stage: t('ui.saving_pdf') });
      const pdfBytes = await pdfDoc.save();
      const blob = new Blob([pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' });

      const firstBase = images[0]?.file.name.replace(/\.[^/.]+$/, '') || 'document';
      const fileName = images.length === 1 ? `${firstBase}.pdf` : `${firstBase}-merged.pdf`;

      const res: ConversionResult = {
        blob,
        size: blob.size,
        pageCount: images.length,
        fileName,
      };

      setResult(res);
      download(blob, fileName);
      toast.success(t('ui.pdf_generated'));
    } catch (error) {
      console.error('JPG to PDF conversion failed:', error);
      toast.error(t('ui.error_jpg_to_pdf_failed'));
    } finally {
      setIsProcessing(false);
    }
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  // State 1: Dropzone Empty State
  if (images.length === 0) {
    return (
      <Dropzone
        onFilesSelected={handleFiles}
        accept="image/jpeg,image/png,image/webp,image/avif"
        multiple={true}
        lang={lang}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Hidden File Input for "Add More Images" */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,image/avif"
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          if (files.length) handleFiles(files);
          e.target.value = '';
        }}
      />

      {/* Main 2-Column Responsive Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr,360px] gap-6">
        {/* Left Column: Image Gallery & Reorder Workbench */}
        <div className="space-y-4">
          <div className="bg-m3-surface-container/60 dark:bg-m3-surface-container/30 border border-m3-outline-variant/30 rounded-3xl p-5 sm:p-6 space-y-4">
            {/* Gallery Header */}
            <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-m3-outline-variant/20">
              <div className="flex items-center gap-2">
                <FileImage size={20} className="text-m3-primary" />
                <h3 className="font-bold text-m3-on-surface font-outfit text-base">
                  {t('ui.images_to_convert')}
                </h3>
                <span className="px-2.5 py-0.5 rounded-full bg-m3-primary-container text-m3-on-primary-container text-xs font-bold font-mono">
                  {images.length}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="tool-button-tonal min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus size={15} />
                  <span>{t('ui.add_more')}</span>
                </button>
                <button
                  type="button"
                  onClick={clearAll}
                  className="min-h-[38px] px-3 py-1.5 rounded-full text-xs font-semibold text-m3-error hover:bg-m3-error-container/20 transition-colors flex items-center gap-1.5 cursor-pointer"
                  title={t('ui.clear')}
                >
                  <Trash2 size={15} />
                  <span className="hidden sm:inline">{t('ui.clear')}</span>
                </button>
              </div>
            </div>

            {/* Thumbnail Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4">
              {images.map((item, index) => (
                <div
                  key={item.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = 'move';
                    setDraggedIndex(index);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (draggedIndex !== null && draggedIndex !== index) {
                      moveImage(draggedIndex, index);
                    }
                    setDraggedIndex(null);
                  }}
                  className={`group relative bg-m3-surface-low dark:bg-m3-surface-high border rounded-2xl overflow-hidden transition-all duration-200 flex flex-col justify-between ${
                    draggedIndex === index
                      ? 'border-m3-primary shadow-md opacity-60 scale-95'
                      : 'border-m3-outline-variant/30 hover:border-m3-primary/50 hover:shadow-xs'
                  }`}
                >
                  {/* Top Bar: Number Badge & Remove Button */}
                  <div className="absolute top-2 left-2 right-2 flex items-center justify-between z-10 pointer-events-none">
                    <span className="px-2 py-0.5 rounded-full bg-m3-surface/90 text-m3-on-surface text-[11px] font-bold font-mono shadow-xs backdrop-blur-xs">
                      #{index + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeImage(index)}
                      aria-label={`${t('ui.remove_file')} ${item.file.name}`}
                      title={t('ui.remove_file')}
                      className="pointer-events-auto min-w-[32px] min-h-[32px] p-1.5 rounded-full bg-m3-surface/90 text-m3-on-surface hover:bg-m3-error hover:text-m3-on-error transition-colors shadow-xs flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>

                  {/* Thumbnail Image with Transform Rotation */}
                  <div className="relative aspect-[3/4] w-full bg-m3-surface-container flex items-center justify-center overflow-hidden p-2">
                    <img
                      src={item.previewUrl}
                      alt={`${item.file.name} - ${index + 1}`}
                      style={{
                        transform: `rotate(${item.rotation}deg)`,
                      }}
                      className="w-full h-full object-contain transition-transform duration-200 ease-out pointer-events-none"
                    />
                  </div>

                  {/* Bottom Controls: File Details & Move / Rotate Buttons */}
                  <div className="p-2.5 bg-m3-surface border-t border-m3-outline-variant/20 space-y-1.5">
                    <p className="text-[11px] font-medium text-m3-on-surface truncate" title={item.file.name}>
                      {item.file.name}
                    </p>

                    <div className="flex items-center justify-between pt-0.5">
                      {/* Move Left / Right buttons */}
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveImage(index, index - 1)}
                          disabled={index === 0}
                          aria-label={`${t('ui.move_left')} #${index + 1}`}
                          title={t('ui.move_left')}
                          className="min-w-[28px] min-h-[28px] p-1 rounded-lg text-m3-on-surface-variant hover:bg-m3-surface-container hover:text-m3-on-surface disabled:opacity-25 disabled:cursor-not-allowed transition-colors flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                        >
                          <ChevronLeft size={16} />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveImage(index, index + 1)}
                          disabled={index === images.length - 1}
                          aria-label={`${t('ui.move_right')} #${index + 1}`}
                          title={t('ui.move_right')}
                          className="min-w-[28px] min-h-[28px] p-1 rounded-lg text-m3-on-surface-variant hover:bg-m3-surface-container hover:text-m3-on-surface disabled:opacity-25 disabled:cursor-not-allowed transition-colors flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                        >
                          <ChevronRight size={16} />
                        </button>
                      </div>

                      {/* Rotate 90 deg button */}
                      <button
                        type="button"
                        onClick={() => rotateImage(index)}
                        aria-label={`${t('ui.rotate_90')} #${index + 1}`}
                        title={t('ui.rotate_90')}
                        className="min-w-[28px] min-h-[28px] p-1 rounded-lg text-m3-on-surface-variant hover:bg-m3-surface-container hover:text-m3-primary transition-colors flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                      >
                        <RotateCw size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Success Banner if converted */}
          {result && (
            <div className="bg-m3-surface-low dark:bg-m3-surface-high border border-m3-outline-variant/30 rounded-3xl p-6 flex flex-col sm:flex-row items-center justify-between gap-4 animate-fade-in">
              <div className="flex items-center gap-3.5 text-center sm:text-left">
                <div className="w-12 h-12 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 rounded-2xl flex items-center justify-center shrink-0">
                  <CheckCircle2 size={26} />
                </div>
                <div>
                  <h4 className="font-bold text-m3-on-surface font-outfit text-base">
                    {t('ui.pdf_generated')}
                  </h4>
                  <p className="text-xs text-m3-on-surface-variant font-mono tabular-nums">
                    {result.fileName} · {formatFileSize(result.size)} · {result.pageCount}{' '}
                    {t('ui.pages_count')}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => download(result.blob, result.fileName)}
                className="tool-button-primary min-h-[44px] px-6 py-2.5 flex items-center justify-center gap-2 text-sm font-bold shadow-xs cursor-pointer w-full sm:w-auto"
              >
                <Download size={16} />
                <span>{t('ui.download_pdf')}</span>
              </button>
            </div>
          )}
        </div>

        {/* Right Column: Settings Panel & Conversion CTA */}
        <div className="space-y-4">
          <div className="bg-m3-surface-container border border-m3-outline-variant/30 rounded-3xl p-6 space-y-5">
            {/* Header */}
            <div className="space-y-1.5">
              <h3 className="text-base sm:text-lg font-bold text-m3-on-surface font-outfit flex items-center gap-2">
                <Layout className="text-m3-primary" size={19} />
                <span>{t('tool.jpg-to-pdf.title')}</span>
              </h3>
              <p className="text-m3-on-surface-variant text-xs leading-relaxed font-normal">
                {t('tool.jpg-to-pdf.desc')}
              </p>
            </div>

            {/* Page Size Selector */}
            <div className="space-y-2">
              <label
                id="page-size-label"
                className="text-xs font-bold uppercase tracking-wider text-m3-on-surface-variant block"
              >
                {t('ui.page_size')}
              </label>

              <div
                role="radiogroup"
                aria-labelledby="page-size-label"
                className="grid grid-cols-1 gap-2"
              >
                {(
                  [
                    { id: 'a4', label: t('ui.page_size_a4') },
                    { id: 'letter', label: t('ui.page_size_letter') },
                    { id: 'fit', label: t('ui.page_size_fit') },
                  ] as const
                ).map((opt) => {
                  const isSelected = pageSize === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => setPageSize(opt.id)}
                      className={`min-h-[44px] py-2 px-3.5 rounded-2xl text-xs sm:text-sm font-semibold transition-all duration-150 flex items-center justify-between cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
                        isSelected
                          ? 'bg-m3-secondary-container text-m3-on-secondary-container border-m3-secondary/40 shadow-xs'
                          : 'bg-m3-surface-low text-m3-on-surface hover:bg-m3-surface-high border-transparent'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {isSelected && <Check size={16} className="text-m3-primary shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Page Orientation Selector (Visible when not Fit to Image) */}
            {pageSize !== 'fit' && (
              <div className="space-y-2">
                <label
                  id="orientation-label"
                  className="text-xs font-bold uppercase tracking-wider text-m3-on-surface-variant block"
                >
                  {t('ui.page_orientation')}
                </label>

                <div
                  role="radiogroup"
                  aria-labelledby="orientation-label"
                  className="grid grid-cols-3 gap-2"
                >
                  {(
                    [
                      { id: 'auto', label: t('ui.orientation_auto') },
                      { id: 'portrait', label: t('ui.portrait') },
                      { id: 'landscape', label: t('ui.landscape') },
                    ] as const
                  ).map((opt) => {
                    const isSelected = orientation === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => setOrientation(opt.id)}
                        className={`min-h-[40px] py-1.5 px-2 rounded-xl text-xs font-semibold transition-all duration-150 flex items-center justify-center text-center cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
                          isSelected
                            ? 'bg-m3-secondary-container text-m3-on-secondary-container border-m3-secondary/40 shadow-xs'
                            : 'bg-m3-surface-low text-m3-on-surface hover:bg-m3-surface-high border-transparent'
                        }`}
                      >
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Page Margin Selector */}
            <div className="space-y-2">
              <label
                id="margin-label"
                className="text-xs font-bold uppercase tracking-wider text-m3-on-surface-variant block"
              >
                {t('ui.page_margin')}
              </label>

              <div
                role="radiogroup"
                aria-labelledby="margin-label"
                className="grid grid-cols-3 gap-2"
              >
                {(
                  [
                    { id: 'none', label: t('ui.margin_none') },
                    { id: 'small', label: t('ui.margin_small') },
                    { id: 'big', label: t('ui.margin_big') },
                  ] as const
                ).map((opt) => {
                  const isSelected = margin === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => setMargin(opt.id)}
                      className={`min-h-[40px] py-1.5 px-2 rounded-xl text-xs font-semibold transition-all duration-150 flex items-center justify-center text-center cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
                        isSelected
                          ? 'bg-m3-secondary-container text-m3-on-secondary-container border-m3-secondary/40 shadow-xs'
                          : 'bg-m3-surface-low text-m3-on-surface hover:bg-m3-surface-high border-transparent'
                      }`}
                    >
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="pt-3 border-t border-m3-outline-variant/30 space-y-2.5">
              <button
                type="button"
                onClick={convertToPdf}
                disabled={isProcessing || images.length === 0}
                className="w-full min-h-[46px] tool-button-primary py-3 flex items-center justify-center gap-2 text-sm font-bold shadow-xs hover:shadow-sm"
              >
                {isProcessing ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <FileText size={18} />
                )}
                <span>
                  {isProcessing
                    ? progress.stage || t('ui.generating_pdf')
                    : `${t('ui.convert_to_pdf')} (${images.length})`}
                </span>
              </button>

              <button
                type="button"
                onClick={clearAll}
                disabled={isProcessing}
                className="w-full min-h-[42px] tool-button-secondary py-2 flex items-center justify-center gap-2 text-xs font-semibold"
              >
                <RotateCcw size={14} />
                <span>{t('ui.clear')}</span>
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

export default withErrorBoundary(JpgToPdf);
