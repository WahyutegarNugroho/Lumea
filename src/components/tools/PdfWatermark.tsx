import { withErrorBoundary } from '../ui/withErrorBoundary';
import { PrivacyShieldCard } from '../ui/PrivacyShieldCard';
import toast from 'react-hot-toast';
import { useState, useEffect, useRef } from 'react';
import { Dropzone } from '../ui/Dropzone';
import { 
  Stamp, Type, Shield, Move, RotateCw, Maximize, 
  Grid3X3, Layers, ChevronLeft, ChevronRight, 
  Upload, X, ImageIcon
} from 'lucide-react';
import { useTranslations } from '../../lib/i18n';
import { useDownload } from '../../lib/hooks/useDownload';
import { loadPdfDocument, renderPageToDataUrl } from '../../lib/pdfUtils';

export type WatermarkType = 'text' | 'image';
export type WatermarkLayoutMode = 'single' | 'tiled';
export type LayerOrder = 'over' | 'behind';
export type PageTargetMode = 'all' | 'first' | 'except_first' | 'custom';
export type FontFamily = 'Helvetica' | 'TimesRoman' | 'Courier';

export interface GridPreset {
  id: string;
  nameKey: string;
  posX: number;
  posY: number;
}

export const POSITION_PRESETS: GridPreset[] = [
  { id: 'tl', nameKey: 'Top Left', posX: 15, posY: 85 },
  { id: 'tc', nameKey: 'Top Center', posX: 50, posY: 85 },
  { id: 'tr', nameKey: 'Top Right', posX: 85, posY: 85 },
  { id: 'ml', nameKey: 'Middle Left', posX: 15, posY: 50 },
  { id: 'mc', nameKey: 'Center', posX: 50, posY: 50 },
  { id: 'mr', nameKey: 'Middle Right', posX: 85, posY: 50 },
  { id: 'bl', nameKey: 'Bottom Left', posX: 15, posY: 15 },
  { id: 'bc', nameKey: 'Bottom Center', posX: 50, posY: 15 },
  { id: 'br', nameKey: 'Bottom Right', posX: 85, posY: 15 },
];

export const QUICK_TEXT_PRESETS = [
  'CONFIDENTIAL', 'DRAFT', 'RAHASIA', 'COPY', 'ORIGINAL', 'SAMPLE'
];

export function getFontCapHeightRatio(family: FontFamily): number {
  switch (family) {
    case 'TimesRoman':
      return 0.676;
    case 'Courier':
      return 0.562;
    case 'Helvetica':
    default:
      return 0.718;
  }
}

export function parseTargetPages(
  mode: PageTargetMode,
  customRange: string,
  totalPages: number
): Set<number> {
  const result = new Set<number>();
  if (totalPages < 1) return result;

  if (mode === 'all') {
    for (let i = 1; i <= totalPages; i++) result.add(i);
    return result;
  }
  if (mode === 'first') {
    result.add(1);
    return result;
  }
  if (mode === 'except_first') {
    for (let i = 2; i <= totalPages; i++) result.add(i);
    return result;
  }
  if (mode === 'custom') {
    const parts = customRange.split(',').map((p) => p.trim());
    for (const part of parts) {
      if (!part) continue;
      if (part.includes('-')) {
        const [startStr, endStr] = part.split('-').map((s) => s.trim());
        const start = parseInt(startStr, 10);
        const end = parseInt(endStr, 10);
        if (!isNaN(start) && !isNaN(end)) {
          const min = Math.max(1, Math.min(start, end));
          const max = Math.min(totalPages, Math.max(start, end));
          for (let i = min; i <= max; i++) result.add(i);
        }
      } else {
        const page = parseInt(part, 10);
        if (!isNaN(page) && page >= 1 && page <= totalPages) {
          result.add(page);
        }
      }
    }
    if (result.size === 0) {
      for (let i = 1; i <= totalPages; i++) result.add(i);
    }
  }
  return result;
}

export interface WatermarkPlacement {
  cx: number;
  cy: number;
  effectiveRotation: number;
  drawX: number;
  drawY: number;
}

export function calculateWatermarkPlacement(
  cropBox: { x?: number; y?: number; width: number; height: number },
  posX: number,
  posY: number,
  rotation: number,
  fontSize: number,
  textWidth: number,
  pageAngle: number = 0,
  fontFamily: FontFamily = 'Helvetica'
): WatermarkPlacement {
  const normAngle = ((pageAngle % 360) + 360) % 360;
  const cbWidth = cropBox.width;
  const cbHeight = cropBox.height;

  let cx = 0;
  let cy = 0;
  let effectiveRotation = rotation;

  if (normAngle === 90) {
    cx = (cropBox.x || 0) + ((100 - posY) / 100) * cbWidth;
    cy = (cropBox.y || 0) + (posX / 100) * cbHeight;
    effectiveRotation = (rotation + 90) % 360;
  } else if (normAngle === 180) {
    cx = (cropBox.x || 0) + ((100 - posX) / 100) * cbWidth;
    cy = (cropBox.y || 0) + ((100 - posY) / 100) * cbHeight;
    effectiveRotation = (rotation + 180) % 360;
  } else if (normAngle === 270) {
    cx = (cropBox.x || 0) + (posY / 100) * cbWidth;
    cy = (cropBox.y || 0) + ((100 - posX) / 100) * cbHeight;
    effectiveRotation = (rotation + 270) % 360;
  } else {
    cx = (cropBox.x || 0) + (posX / 100) * cbWidth;
    cy = (cropBox.y || 0) + (posY / 100) * cbHeight;
    effectiveRotation = rotation;
  }

  const capHeight = getFontCapHeightRatio(fontFamily) * fontSize;
  const vCenter = capHeight / 2;

  const rad = (effectiveRotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const drawX = cx - (textWidth / 2) * cos + vCenter * sin;
  const drawY = cy - (textWidth / 2) * sin - vCenter * cos;

  return { cx, cy, effectiveRotation, drawX, drawY };
}

export function calculateImagePlacement(
  cropBox: { x?: number; y?: number; width: number; height: number },
  posX: number,
  posY: number,
  rotation: number,
  targetWidth: number,
  targetHeight: number,
  pageAngle: number = 0
): WatermarkPlacement {
  const normAngle = ((pageAngle % 360) + 360) % 360;
  const cbWidth = cropBox.width;
  const cbHeight = cropBox.height;

  let cx = 0;
  let cy = 0;
  let effectiveRotation = rotation;

  if (normAngle === 90) {
    cx = (cropBox.x || 0) + ((100 - posY) / 100) * cbWidth;
    cy = (cropBox.y || 0) + (posX / 100) * cbHeight;
    effectiveRotation = (rotation + 90) % 360;
  } else if (normAngle === 180) {
    cx = (cropBox.x || 0) + ((100 - posX) / 100) * cbWidth;
    cy = (cropBox.y || 0) + ((100 - posY) / 100) * cbHeight;
    effectiveRotation = (rotation + 180) % 360;
  } else if (normAngle === 270) {
    cx = (cropBox.x || 0) + (posY / 100) * cbWidth;
    cy = (cropBox.y || 0) + ((100 - posX) / 100) * cbHeight;
    effectiveRotation = (rotation + 270) % 360;
  } else {
    cx = (cropBox.x || 0) + (posX / 100) * cbWidth;
    cy = (cropBox.y || 0) + (posY / 100) * cbHeight;
    effectiveRotation = rotation;
  }

  const rad = (effectiveRotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const drawX = cx - (targetWidth / 2) * cos + (targetHeight / 2) * sin;
  const drawY = cy - (targetWidth / 2) * sin - (targetHeight / 2) * cos;

  return { cx, cy, effectiveRotation, drawX, drawY };
}

export function calculateTiledWatermarkPlacements(
  width: number,
  height: number,
  itemWidth: number,
  itemHeight: number,
  spacing: number
): { cx: number; cy: number }[] {
  const stepX = Math.max(80, itemWidth + spacing);
  const stepY = Math.max(60, itemHeight * 2.2 + spacing);
  const centers: { cx: number; cy: number }[] = [];

  const startX = -stepX * 0.5;
  const endX = width + stepX * 0.5;
  const startY = -stepY * 0.5;
  const endY = height + stepY * 0.5;

  let row = 0;
  for (let y = startY; y <= endY; y += stepY) {
    const offset = row % 2 === 0 ? 0 : stepX / 2;
    for (let x = startX - offset; x <= endX + offset; x += stepX) {
      centers.push({ cx: Math.round(x), cy: Math.round(y) });
    }
    row++;
  }
  return centers;
}

export function calculateSvgPreviewPlacement(
  pageSize: { width: number; height: number },
  posX: number,
  posY: number,
  rotation: number
) {
  const previewCx = (posX / 100) * pageSize.width;
  const previewCy = ((100 - posY) / 100) * pageSize.height;
  const svgRotation = -rotation;

  return { previewCx, previewCy, svgRotation };
}

export interface ImageWatermarkData {
  name: string;
  dataUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  aspectRatio: number;
  bytes: Uint8Array;
  isPng: boolean;
}

interface Props {
  lang?: string;
}

function PdfWatermark({ lang = 'en' }: Props) {
  const t = useTranslations(lang);
  const { download } = useDownload();
  const [file, setFile] = useState<File | null>(null);

  // Watermark Types & Modes
  const [watermarkType, setWatermarkType] = useState<WatermarkType>('text');
  const [layoutMode, setLayoutMode] = useState<WatermarkLayoutMode>('single');
  const [layerOrder, setLayerOrder] = useState<LayerOrder>('over');
  const [tileSpacing, setTileSpacing] = useState(80);

  // Text Config
  const [watermarkText, setWatermarkText] = useState(t('ui.confidential'));
  const [fontFamily, setFontFamily] = useState<FontFamily>('Helvetica');
  const [isBold, setIsBold] = useState(true);
  const [fontSize, setFontSize] = useState(60);
  const [color, setColor] = useState('#000000');
  const [opacity, setOpacity] = useState(0.3);
  const [rotation, setRotation] = useState(45);
  const [posX, setPosX] = useState(50);
  const [posY, setPosY] = useState(50);

  // Image Config
  const [imageWatermark, setImageWatermark] = useState<ImageWatermarkData | null>(null);
  const [imageScale, setImageScale] = useState(30); // 10% - 100% of page width
  const imageInputRef = useRef<HTMLInputElement>(null);

  // Target Pages
  const [pageTargetMode, setPageTargetMode] = useState<PageTargetMode>('all');
  const [customPageRange, setCustomPageRange] = useState('');

  // Preview & Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [pageSize, setPageSize] = useState({ width: 0, height: 0 });
  const [isPageLoading, setIsPageLoading] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  const previewImgRef = useRef<HTMLImageElement>(null);
  const pdfDocRef = useRef<import('pdfjs-dist').PDFDocumentProxy | null>(null);
  const pageCacheRef = useRef<Map<number, { dataUrl: string; width: number; height: number }>>(new Map());

  const hexToRgb = (hex: string) => {
    try {
      const cleanHex = hex.replace('#', '');
      const r = parseInt(cleanHex.slice(0, 2), 16) / 255;
      const g = parseInt(cleanHex.slice(2, 4), 16) / 255;
      const b = parseInt(cleanHex.slice(4, 6), 16) / 255;
      return { 
        r: isNaN(r) ? 0 : r, 
        g: isNaN(g) ? 0 : g, 
        b: isNaN(b) ? 0 : b 
      };
    } catch (e) {
      console.error('Hex parse error:', e);
      return { r: 0, g: 0, b: 0 };
    }
  };

  const COLORS = [
    '#000000', '#71717a', '#ef4444', '#f97316', '#f59e0b', 
    '#10b981', '#3b82f6', '#6366f1', '#8b5cf6', '#d946ef'
  ];

  const handleFiles = async (files: File[]) => {
    const selectedFile = files[0];
    setFile(selectedFile);
    pageCacheRef.current.clear();
    setCurrentPage(1);
    await initPreview(selectedFile);
  };

  const initPreview = async (pdfFile: File) => {
    try {
      setIsPageLoading(true);
      const pdf = await loadPdfDocument(pdfFile);
      pdfDocRef.current = pdf;
      setTotalPages(pdf.numPages);
      await loadPagePreview(1, pdf);
    } catch (err) {
      console.error('Preview Init Error:', err);
      toast(t('ui.error_pdf_load'));
    } finally {
      setIsPageLoading(false);
    }
  };

  const loadPagePreview = async (pageNum: number, pdfInstance?: import('pdfjs-dist').PDFDocumentProxy) => {
    const pdf = pdfInstance || pdfDocRef.current;
    if (!pdf) return;

    if (pageCacheRef.current.has(pageNum)) {
      const cached = pageCacheRef.current.get(pageNum)!;
      setPreviewUrl(cached.dataUrl);
      setPageSize({ width: cached.width, height: cached.height });
      setCurrentPage(pageNum);
      return;
    }

    try {
      setIsPageLoading(true);
      const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1.0 });
      const dataUrl = await renderPageToDataUrl(page, 1.0);

      pageCacheRef.current.set(pageNum, {
        dataUrl,
        width: viewport.width,
        height: viewport.height
      });

      setPreviewUrl(dataUrl);
      setPageSize({ width: viewport.width, height: viewport.height });
      setCurrentPage(pageNum);
    } catch (err) {
      console.error(`Page ${pageNum} Render Error:`, err);
      toast(t('ui.error_pdf_load'));
    } finally {
      setIsPageLoading(false);
    }
  };

  const handlePrevPage = () => {
    if (currentPage > 1) {
      loadPagePreview(currentPage - 1);
    }
  };

  const handleNextPage = () => {
    if (currentPage < totalPages) {
      loadPagePreview(currentPage + 1);
    }
  };

  const [fontMetrics, setFontMetrics] = useState<{ width: number; vOffset: number } | null>(null);

  // Sync metrics between preview and PDF
  useEffect(() => {
    let isMounted = true;
    const loadMetrics = async () => {
      try {
        const { PDFDocument, StandardFonts } = await import('pdf-lib');
        const doc = await PDFDocument.create();

        let fontKey: (typeof StandardFonts)[keyof typeof StandardFonts];
        if (fontFamily === 'TimesRoman') {
          fontKey = isBold ? StandardFonts.TimesRomanBold : StandardFonts.TimesRoman;
        } else if (fontFamily === 'Courier') {
          fontKey = isBold ? StandardFonts.CourierBold : StandardFonts.Courier;
        } else {
          fontKey = isBold ? StandardFonts.HelveticaBold : StandardFonts.Helvetica;
        }

        const font = await doc.embedFont(fontKey);
        if (isMounted) {
          const width = font.widthOfTextAtSize(watermarkText || ' ', fontSize);
          const capHeight = getFontCapHeightRatio(fontFamily) * fontSize;
          setFontMetrics({ width, vOffset: capHeight / 2 });
        }
      } catch (e) {
        console.error("Metrics calc error:", e);
        if (isMounted) toast('Failed to calculate font metrics');
      }
    };
    loadMetrics();
    return () => { isMounted = false; };
  }, [watermarkText, fontSize, fontFamily, isBold]);

  // Handle Logo Upload
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const imgFile = e.target.files?.[0];
    if (!imgFile) return;

    try {
      const isPng = imgFile.type === 'image/png';
      const arrayBuffer = await imgFile.arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);

      // Create dataUrl for rendering preview
      const reader = new FileReader();
      reader.onload = (event) => {
        const dataUrl = event.target?.result as string;
        const img = new Image();
        img.onload = () => {
          setImageWatermark({
            name: imgFile.name,
            dataUrl,
            naturalWidth: img.naturalWidth,
            naturalHeight: img.naturalHeight,
            aspectRatio: img.naturalWidth / img.naturalHeight,
            bytes,
            isPng
          });
          toast.success(imgFile.name);
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(imgFile);
    } catch (err) {
      console.error('Image upload error:', err);
      toast.error('Failed to load image');
    }
  };

  const applyWatermark = async () => {
    if (!file) return;
    if (watermarkType === 'text' && (!watermarkText || !fontMetrics)) return;
    if (watermarkType === 'image' && !imageWatermark) return;

    setIsProcessing(true);

    try {
      const { PDFDocument, rgb, StandardFonts, degrees } = await import('pdf-lib');
      const arrayBuffer = await file.arrayBuffer();
      const pdfDoc = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true });

      let helveticaFont;
      if (watermarkType === 'text') {
        let fontKey: (typeof StandardFonts)[keyof typeof StandardFonts];
        if (fontFamily === 'TimesRoman') {
          fontKey = isBold ? StandardFonts.TimesRomanBold : StandardFonts.TimesRoman;
        } else if (fontFamily === 'Courier') {
          fontKey = isBold ? StandardFonts.CourierBold : StandardFonts.Courier;
        } else {
          fontKey = isBold ? StandardFonts.HelveticaBold : StandardFonts.Helvetica;
        }
        helveticaFont = await pdfDoc.embedFont(fontKey);
      }

      let embeddedImage: import('pdf-lib').PDFImage | undefined;
      if (watermarkType === 'image' && imageWatermark) {
        if (imageWatermark.isPng) {
          embeddedImage = await pdfDoc.embedPng(imageWatermark.bytes);
        } else {
          embeddedImage = await pdfDoc.embedJpg(imageWatermark.bytes);
        }
      }

      const pages = pdfDoc.getPages();
      const { r, g, b } = hexToRgb(color);
      const targetPagesSet = parseTargetPages(pageTargetMode, customPageRange, pages.length);

      pages.forEach((page, index) => {
        const pageNum = index + 1;
        if (!targetPagesSet.has(pageNum)) return;

        const cropBox = page.getCropBox();
        const pageAngle = (page.getRotation()?.angle || 0) % 360;
        const cbWidth = cropBox.width;
        const cbHeight = cropBox.height;

        const initialStreamsCount = page.node.Contents() ? page.node.Contents().size() : 0;

        if (watermarkType === 'text' && helveticaFont) {
          const textWidth = helveticaFont.widthOfTextAtSize(watermarkText, fontSize);
          const capHeight = getFontCapHeightRatio(fontFamily) * fontSize;

          if (layoutMode === 'tiled') {
            const centers = calculateTiledWatermarkPlacements(cbWidth, cbHeight, textWidth, capHeight, tileSpacing);
            for (const pt of centers) {
              const relX = (pt.cx / cbWidth) * 100;
              const relY = (pt.cy / cbHeight) * 100;

              const { effectiveRotation, drawX, drawY } = calculateWatermarkPlacement(
                cropBox,
                relX,
                relY,
                rotation,
                fontSize,
                textWidth,
                pageAngle,
                fontFamily
              );

              page.drawText(watermarkText, {
                x: drawX,
                y: drawY,
                size: fontSize,
                font: helveticaFont,
                color: rgb(r, g, b),
                opacity,
                rotate: degrees(effectiveRotation),
              });
            }
          } else {
            const { effectiveRotation, drawX, drawY } = calculateWatermarkPlacement(
              cropBox,
              posX,
              posY,
              rotation,
              fontSize,
              textWidth,
              pageAngle,
              fontFamily
            );

            page.drawText(watermarkText, {
              x: drawX,
              y: drawY,
              size: fontSize,
              font: helveticaFont,
              color: rgb(r, g, b),
              opacity,
              rotate: degrees(effectiveRotation),
            });
          }
        } else if (watermarkType === 'image' && embeddedImage && imageWatermark) {
          const targetWidth = (imageScale / 100) * cbWidth;
          const targetHeight = targetWidth / imageWatermark.aspectRatio;

          if (layoutMode === 'tiled') {
            const centers = calculateTiledWatermarkPlacements(cbWidth, cbHeight, targetWidth, targetHeight, tileSpacing);
            for (const pt of centers) {
              const relX = (pt.cx / cbWidth) * 100;
              const relY = (pt.cy / cbHeight) * 100;

              const { effectiveRotation, drawX, drawY } = calculateImagePlacement(
                cropBox,
                relX,
                relY,
                rotation,
                targetWidth,
                targetHeight,
                pageAngle
              );

              page.drawImage(embeddedImage, {
                x: drawX,
                y: drawY,
                width: targetWidth,
                height: targetHeight,
                opacity,
                rotate: degrees(effectiveRotation),
              });
            }
          } else {
            const { effectiveRotation, drawX, drawY } = calculateImagePlacement(
              cropBox,
              posX,
              posY,
              rotation,
              targetWidth,
              targetHeight,
              pageAngle
            );

            page.drawImage(embeddedImage, {
              x: drawX,
              y: drawY,
              width: targetWidth,
              height: targetHeight,
              opacity,
              rotate: degrees(effectiveRotation),
            });
          }
        }

        // Handle Behind Content layer order:
        // Prepend all newly created content streams to index 0 of page Contents
        if (layerOrder === 'behind') {
          const contents = page.node.Contents();
          if (contents) {
            const currentCount = contents.size();
            const addedCount = currentCount - initialStreamsCount;
            for (let i = 0; i < addedCount; i++) {
              const lastIdx = contents.size() - 1;
              const watermarkStream = contents.get(lastIdx);
              contents.remove(lastIdx);
              contents.insert(0, watermarkStream);
            }
          }
        }
      });

      const pdfBytes = await pdfDoc.save();
      const blob = new Blob([pdfBytes.buffer] as BlobPart[], { type: 'application/pdf' });
      download(blob, `watermarked-${file.name}`);

    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : t('ui.error_unknown');
      console.error('Watermark Error:', err);
      toast(`${t('ui.error')}: ${msg}`);
    } finally {
      setIsProcessing(false);
    }
  };

  if (!file) {
    return <Dropzone onFilesSelected={handleFiles} accept="application/pdf" lang={lang} />;
  }

  // Calculate coordinates for preview:
  const { previewCx, previewCy, svgRotation } = calculateSvgPreviewPlacement(
    pageSize,
    posX,
    posY,
    rotation
  );

  const imgPreviewWidth = (imageScale / 100) * pageSize.width;
  const imgPreviewHeight = imageWatermark ? imgPreviewWidth / imageWatermark.aspectRatio : 0;

  const fontCssFamily = 
    fontFamily === 'TimesRoman' ? '"Times New Roman", Times, serif' :
    fontFamily === 'Courier' ? '"Courier New", Courier, monospace' :
    'Helvetica, Arial, sans-serif';

  const tiledCenters = layoutMode === 'tiled' 
    ? calculateTiledWatermarkPlacements(
        pageSize.width, 
        pageSize.height, 
        watermarkType === 'text' ? (fontMetrics?.width || 200) : imgPreviewWidth, 
        watermarkType === 'text' ? (fontSize * 0.7) : imgPreviewHeight, 
        tileSpacing
      ) 
    : [];

  const targetPagesCount = parseTargetPages(pageTargetMode, customPageRange, totalPages).size;

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
        {/* Preview Area */}
        <div className="bg-zinc-100 dark:bg-zinc-800 rounded-2xl p-6 flex flex-col items-center justify-between relative border border-zinc-200 dark:border-zinc-800 shadow-inner min-h-[540px]">
          {/* Top Pagination & Layer Badges */}
          <div className="w-full flex items-center justify-between pb-4 border-b border-zinc-200 dark:border-zinc-700/60 mb-4 z-10">
            {/* Page Navigator */}
            <div className="flex items-center gap-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg p-1 shadow-2xs">
              <button
                type="button"
                onClick={handlePrevPage}
                disabled={currentPage <= 1 || isPageLoading}
                className="p-1 rounded text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 disabled:pointer-events-none transition-colors"
                aria-label={t('ui.page_prev')}
              >
                <ChevronLeft size={16} />
              </button>
              <span className="text-xs font-mono font-bold px-2 text-zinc-800 dark:text-zinc-200">
                {t('ui.page_counter')} {currentPage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={handleNextPage}
                disabled={currentPage >= totalPages || isPageLoading}
                className="p-1 rounded text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 disabled:pointer-events-none transition-colors"
                aria-label={t('ui.page_next')}
              >
                <ChevronRight size={16} />
              </button>
            </div>

            {/* Layer & Mode Badges */}
            <div className="flex items-center gap-2">
              <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border uppercase tracking-wider ${
                layerOrder === 'over' 
                  ? 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800' 
                  : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'
              }`}>
                {layerOrder === 'over' ? t('ui.layer_over') : t('ui.layer_behind')}
              </span>
              {layoutMode === 'tiled' && (
                <span className="text-[10px] font-bold px-2.5 py-1 rounded-full border bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-800 uppercase tracking-wider">
                  {t('ui.watermark_layout_tiled')}
                </span>
              )}
            </div>
          </div>

          {/* Main Canvas View */}
          <div className="flex-1 flex items-center justify-center w-full relative">
            {previewUrl ? (
              <div 
                className="relative shadow-2xl rounded-lg overflow-hidden bg-white dark:bg-zinc-900 max-w-full" 
                style={{ width: 'fit-content' }}
              >
                <img 
                  ref={previewImgRef}
                  src={previewUrl} 
                  className={`max-h-[580px] w-auto block transition-opacity duration-200 ${isPageLoading ? 'opacity-40' : 'opacity-100'}`} 
                  alt="PDF Preview" 
                />
                
                {/* SVG Overlay */}
                <svg 
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  viewBox={`0 0 ${pageSize.width} ${pageSize.height}`}
                  preserveAspectRatio="xMidYMid meet"
                  style={layerOrder === 'behind' ? { mixBlendMode: 'multiply' } : undefined}
                >
                  {/* TEXT WATERMARK */}
                  {watermarkType === 'text' && fontMetrics && watermarkText && (
                    layoutMode === 'single' ? (
                      <g transform={`translate(${previewCx}, ${previewCy}) rotate(${svgRotation})`}>
                        <text
                          x="0"
                          y="0"
                          textAnchor="middle"
                          dominantBaseline="central"
                          textLength={fontMetrics.width}
                          lengthAdjust="spacing"
                          fill={color}
                          opacity={opacity}
                          fontSize={fontSize}
                          fontFamily={fontCssFamily}
                          fontWeight={isBold ? 'bold' : 'normal'}
                          style={{ userSelect: 'none' }}
                        >
                          {watermarkText}
                        </text>
                      </g>
                    ) : (
                      tiledCenters.map((pt, idx) => (
                        <g key={idx} transform={`translate(${pt.cx}, ${pt.cy}) rotate(${svgRotation})`}>
                          <text
                            x="0"
                            y="0"
                            textAnchor="middle"
                            dominantBaseline="central"
                            textLength={fontMetrics.width}
                            lengthAdjust="spacing"
                            fill={color}
                            opacity={opacity}
                            fontSize={fontSize}
                            fontFamily={fontCssFamily}
                            fontWeight={isBold ? 'bold' : 'normal'}
                            style={{ userSelect: 'none' }}
                          >
                            {watermarkText}
                          </text>
                        </g>
                      ))
                    )
                  )}

                  {/* IMAGE WATERMARK */}
                  {watermarkType === 'image' && imageWatermark && (
                    layoutMode === 'single' ? (
                      <g transform={`translate(${previewCx}, ${previewCy}) rotate(${svgRotation})`}>
                        <image
                          href={imageWatermark.dataUrl}
                          x={-imgPreviewWidth / 2}
                          y={-imgPreviewHeight / 2}
                          width={imgPreviewWidth}
                          height={imgPreviewHeight}
                          opacity={opacity}
                          preserveAspectRatio="none"
                        />
                      </g>
                    ) : (
                      tiledCenters.map((pt, idx) => (
                        <g key={idx} transform={`translate(${pt.cx}, ${pt.cy}) rotate(${svgRotation})`}>
                          <image
                            href={imageWatermark.dataUrl}
                            x={-imgPreviewWidth / 2}
                            y={-imgPreviewHeight / 2}
                            width={imgPreviewWidth}
                            height={imgPreviewHeight}
                            opacity={opacity}
                            preserveAspectRatio="none"
                          />
                        </g>
                      ))
                    )
                  )}
                </svg>

                {isPageLoading && (
                  <div className="absolute inset-0 flex items-center justify-center bg-white/60 dark:bg-zinc-900/60 backdrop-blur-2xs">
                    <div className="w-8 h-8 border-3 border-zinc-300 dark:border-zinc-700 border-t-zinc-900 dark:border-t-zinc-100 rounded-full animate-spin"></div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center gap-4 text-zinc-500 dark:text-zinc-400 py-16">
                <div className="w-10 h-10 border-3 border-zinc-200 dark:border-zinc-800 border-t-zinc-400 rounded-full animate-spin"></div>
                <span className="font-bold text-xs uppercase tracking-widest">{t('ui.loading_preview')}</span>
              </div>
            )}
          </div>
        </div>

        {/* Controls Area */}
        <div className="space-y-6">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 md:p-8 shadow-sm space-y-7">
            {/* 1. Main Watermark Type Tabs (Text vs Image) */}
            <div className="flex p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl">
              <button
                type="button"
                onClick={() => setWatermarkType('text')}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-all ${
                  watermarkType === 'text'
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-2xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                <Type size={14} />
                {t('ui.watermark_mode_text')}
              </button>
              <button
                type="button"
                onClick={() => setWatermarkType('image')}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-all ${
                  watermarkType === 'image'
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-2xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                <ImageIcon size={14} />
                {t('ui.watermark_mode_image')}
              </button>
            </div>

            {/* 2. TEXT CONFIGURATION */}
            {watermarkType === 'text' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                      <Type size={14} /> {t('ui.watermark_config')}
                    </label>
                  </div>

                  <input 
                    type="text" 
                    value={watermarkText}
                    onChange={(e) => setWatermarkText(e.target.value)}
                    placeholder={t('ui.confidential')}
                    className="w-full px-4 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-base font-bold rounded-lg text-zinc-900 dark:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
                  />

                  {/* Quick Text Chips */}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {QUICK_TEXT_PRESETS.map((txt) => (
                      <button
                        key={txt}
                        type="button"
                        onClick={() => setWatermarkText(txt)}
                        className={`text-[11px] font-semibold px-2.5 py-1 rounded-md border transition-colors ${
                          watermarkText === txt
                            ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-zinc-900 dark:border-zinc-100'
                            : 'bg-zinc-50 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-750'
                        }`}
                      >
                        {txt}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Font Family & Bold Toggle */}
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setFontFamily('Helvetica')}
                    className={`py-2 px-3 border rounded-lg text-xs font-medium transition-all ${
                      fontFamily === 'Helvetica'
                        ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-50 dark:bg-zinc-800 font-bold'
                        : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                    }`}
                  >
                    Sans-serif
                  </button>
                  <button
                    type="button"
                    onClick={() => setFontFamily('TimesRoman')}
                    className={`py-2 px-3 border rounded-lg text-xs font-serif transition-all ${
                      fontFamily === 'TimesRoman'
                        ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-50 dark:bg-zinc-800 font-bold'
                        : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                    }`}
                  >
                    Serif
                  </button>
                  <button
                    type="button"
                    onClick={() => setFontFamily('Courier')}
                    className={`py-2 px-3 border rounded-lg text-xs font-mono transition-all ${
                      fontFamily === 'Courier'
                        ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-50 dark:bg-zinc-800 font-bold'
                        : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                    }`}
                  >
                    Mono
                  </button>
                </div>

                {/* Color Palette + Bold Button */}
                <div className="flex items-center justify-between pt-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setColor(c)}
                        aria-pressed={color === c}
                        className={`w-7 h-7 rounded-full border-2 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 ${
                          color === c 
                            ? 'border-zinc-900 dark:border-zinc-100 scale-110 shadow-xs' 
                            : 'border-zinc-200 dark:border-zinc-700 hover:scale-105'
                        }`}
                        style={{ backgroundColor: c }}
                        aria-label={`Color ${c}`}
                      />
                    ))}
                    <div className="relative w-7 h-7 rounded-full border-2 border-zinc-200 dark:border-zinc-700 overflow-hidden">
                      <input 
                        type="color" 
                        value={color} 
                        onChange={(e) => setColor(e.target.value)}
                        aria-label="Custom color picker"
                        className="absolute inset-0 w-full h-full scale-150 cursor-pointer"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsBold(!isBold)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition-all ${
                      isBold
                        ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 border-zinc-900 dark:border-zinc-100 shadow-2xs'
                        : 'bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50'
                    }`}
                  >
                    B
                  </button>
                </div>
              </div>
            )}

            {/* 2B. IMAGE CONFIGURATION */}
            {watermarkType === 'image' && (
              <div className="space-y-4">
                <input 
                  ref={imageInputRef}
                  type="file" 
                  accept="image/png,image/jpeg,image/webp" 
                  onChange={handleImageUpload} 
                  className="hidden" 
                />

                {imageWatermark ? (
                  <div className="flex items-center justify-between p-3.5 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl">
                    <div className="flex items-center gap-3 overflow-hidden">
                      <img 
                        src={imageWatermark.dataUrl} 
                        alt="Logo Thumbnail" 
                        className="w-12 h-12 object-contain bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-700 p-1 shrink-0" 
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100 truncate">{imageWatermark.name}</p>
                        <p className="text-[10px] text-zinc-500 font-mono">{imageWatermark.naturalWidth} × {imageWatermark.naturalHeight}px</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => imageInputRef.current?.click()}
                        className="px-2.5 py-1.5 bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 rounded-md text-xs font-semibold text-zinc-800 dark:text-zinc-200 transition-colors"
                      >
                        {t('ui.change_logo')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setImageWatermark(null)}
                        className="p-1.5 text-zinc-400 hover:text-red-500 rounded-md transition-colors"
                        aria-label="Remove image"
                      >
                        <X size={16} />
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    className="w-full py-8 px-4 border-2 border-dashed border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600 rounded-xl flex flex-col items-center justify-center gap-2 text-zinc-600 dark:text-zinc-400 transition-colors cursor-pointer"
                  >
                    <Upload size={24} className="text-zinc-400 dark:text-zinc-500" />
                    <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200">{t('ui.upload_logo')}</span>
                    <span className="text-[10px] text-zinc-500">PNG, JPG, WebP</span>
                  </button>
                )}

                {/* Scale Slider */}
                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <label htmlFor="image-scale" className="text-xs font-bold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5 uppercase tracking-wider">
                      <Maximize size={14} /> {t('ui.image_scale')}
                    </label>
                    <span className="text-xs font-mono tabular-nums font-bold text-zinc-900 dark:text-zinc-100 bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 rounded">{imageScale}%</span>
                  </div>
                  <input 
                    id="image-scale" 
                    type="range" 
                    min="10" 
                    max="100" 
                    value={imageScale} 
                    onChange={(e) => setImageScale(parseInt(e.target.value))} 
                    className="w-full accent-zinc-900 dark:accent-zinc-100 cursor-pointer" 
                  />
                </div>
              </div>
            )}

            {/* 3. LAYOUT MODE: SINGLE VS TILED (MOSAIC) */}
            <div className="space-y-4 pt-2 border-t border-zinc-200 dark:border-zinc-800">
              <div className="flex justify-between items-center">
                <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                  <Grid3X3 size={14} /> {t('ui.watermark_layout_single')} / {t('ui.watermark_layout_tiled')}
                </label>
                <div className="flex p-0.5 bg-zinc-100 dark:bg-zinc-800 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setLayoutMode('single')}
                    className={`px-3 py-1 rounded-md text-[11px] font-bold transition-all ${
                      layoutMode === 'single'
                        ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-2xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900'
                    }`}
                  >
                    {t('ui.watermark_layout_single')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLayoutMode('tiled')}
                    className={`px-3 py-1 rounded-md text-[11px] font-bold transition-all ${
                      layoutMode === 'tiled'
                        ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-2xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900'
                    }`}
                  >
                    {t('ui.watermark_layout_tiled')}
                  </button>
                </div>
              </div>

              {/* SINGLE MODE CONTROLS */}
              {layoutMode === 'single' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                  {/* 9-Grid Position Presets */}
                  <div className="space-y-2">
                    <span className="text-[11px] font-bold text-zinc-500 uppercase tracking-wider block">
                      {t('ui.position_grid')}
                    </span>
                    <div className="grid grid-cols-3 gap-1.5 w-36 aspect-square p-1.5 bg-zinc-100 dark:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-700 rounded-xl">
                      {POSITION_PRESETS.map((preset) => {
                        const isMatch = posX === preset.posX && posY === preset.posY;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              setPosX(preset.posX);
                              setPosY(preset.posY);
                            }}
                            title={preset.nameKey}
                            aria-label={preset.nameKey}
                            className={`rounded-md transition-all flex items-center justify-center ${
                              isMatch
                                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 shadow-2xs'
                                : 'bg-white dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-750 text-zinc-400'
                            }`}
                          >
                            <span className={`w-2 h-2 rounded-full ${isMatch ? 'bg-current' : 'bg-zinc-300 dark:bg-zinc-600'}`}></span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Manual X and Y Sliders */}
                  <div className="space-y-3">
                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label htmlFor="pos-x" className="text-xs font-bold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5 uppercase tracking-wider">
                          <Move size={14} /> {t('ui.horizontal')}
                        </label>
                        <span className="text-xs font-mono tabular-nums font-bold text-zinc-900 dark:text-zinc-100 bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 rounded">{posX}%</span>
                      </div>
                      <input id="pos-x" type="range" min="0" max="100" value={posX} onChange={(e) => setPosX(parseInt(e.target.value))} className="w-full accent-zinc-900 dark:accent-zinc-100 cursor-pointer" />
                    </div>
                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label htmlFor="pos-y" className="text-xs font-bold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5 uppercase tracking-wider">
                          <Move size={14} /> {t('ui.vertical')}
                        </label>
                        <span className="text-xs font-mono tabular-nums font-bold text-zinc-900 dark:text-zinc-100 bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 rounded">{posY}%</span>
                      </div>
                      <input id="pos-y" type="range" min="0" max="100" value={posY} onChange={(e) => setPosY(parseInt(e.target.value))} className="w-full accent-zinc-900 dark:accent-zinc-100 cursor-pointer" />
                    </div>
                  </div>
                </div>
              ) : (
                /* TILED SPACING CONTROL */
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label htmlFor="tile-spacing" className="text-xs font-bold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5 uppercase tracking-wider">
                      <Grid3X3 size={14} /> {t('ui.tile_spacing')}
                    </label>
                    <span className="text-xs font-mono tabular-nums font-bold text-zinc-900 dark:text-zinc-100 bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 rounded">{tileSpacing}px</span>
                  </div>
                  <input id="tile-spacing" type="range" min="30" max="200" step="5" value={tileSpacing} onChange={(e) => setTileSpacing(parseInt(e.target.value))} className="w-full accent-zinc-900 dark:accent-zinc-100 cursor-pointer" />
                </div>
              )}
            </div>

            {/* 4. ROTATION & FONT SIZE / SCALE */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-zinc-200 dark:border-zinc-800">
              <div className="space-y-2">
                <div className="flex justify-between items-center mb-1">
                  <label htmlFor="rotation-slider" className="text-xs font-bold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5 uppercase tracking-wider">
                    <RotateCw size={14} /> {t('ui.rotation')}
                  </label>
                  <span className="text-xs font-mono tabular-nums font-bold text-zinc-900 dark:text-zinc-100 bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 rounded">{rotation}°</span>
                </div>
                <input id="rotation-slider" type="range" min="0" max="360" value={rotation} onChange={(e) => setRotation(parseInt(e.target.value))} className="w-full accent-zinc-900 dark:accent-zinc-100 cursor-pointer" />
                <div className="flex gap-1.5">
                  {[0, 45, 90, 315].map((deg) => (
                    <button
                      key={deg}
                      type="button"
                      onClick={() => setRotation(deg)}
                      className="px-2 py-0.5 text-[10px] font-mono font-semibold bg-zinc-100 dark:bg-zinc-800 rounded hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-600 dark:text-zinc-300"
                    >
                      {deg === 315 ? '-45°' : `${deg}°`}
                    </button>
                  ))}
                </div>
              </div>

              {watermarkType === 'text' && (
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label htmlFor="font-size-slider" className="text-xs font-bold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5 uppercase tracking-wider">
                      <Maximize size={14} /> {t('ui.font_size')}
                    </label>
                    <span className="text-xs font-mono tabular-nums font-bold text-zinc-900 dark:text-zinc-100 bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 rounded">{fontSize}px</span>
                  </div>
                  <input id="font-size-slider" type="range" min="12" max="150" value={fontSize} onChange={(e) => setFontSize(parseInt(e.target.value))} className="w-full accent-zinc-900 dark:accent-zinc-100 cursor-pointer" />
                </div>
              )}
            </div>

            {/* 5. OPACITY & LAYER ORDER */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-zinc-200 dark:border-zinc-800">
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label htmlFor="opacity-slider" className="text-xs font-bold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5 uppercase tracking-wider">
                    <Shield size={14} /> {t('ui.opacity')}
                  </label>
                  <span className="text-xs font-mono tabular-nums font-bold text-zinc-900 dark:text-zinc-100 bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 rounded">{Math.round(opacity * 100)}%</span>
                </div>
                <input id="opacity-slider" type="range" min="0.05" max="1" step="0.05" value={opacity} onChange={(e) => setOpacity(parseFloat(e.target.value))} className="w-full accent-zinc-900 dark:accent-zinc-100 cursor-pointer" />
              </div>

              {/* Layer Order (Over vs Behind) */}
              <div>
                <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5 uppercase tracking-wider mb-2">
                  <Layers size={14} /> {t('ui.layer_order')}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setLayerOrder('over')}
                    className={`py-2 px-3 rounded-lg border text-xs font-bold transition-all ${
                      layerOrder === 'over'
                        ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-50 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100'
                        : 'border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:bg-zinc-50'
                    }`}
                  >
                    {t('ui.layer_over')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLayerOrder('behind')}
                    className={`py-2 px-3 rounded-lg border text-xs font-bold transition-all ${
                      layerOrder === 'behind'
                        ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-50 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100'
                        : 'border-zinc-200 dark:border-zinc-700 text-zinc-500 hover:bg-zinc-50'
                    }`}
                  >
                    {t('ui.layer_behind')}
                  </button>
                </div>
              </div>
            </div>

            {/* 6. TARGET PAGES CONFIG */}
            <div className="space-y-3 pt-2 border-t border-zinc-200 dark:border-zinc-800">
              <div className="flex justify-between items-center">
                <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider">
                  {t('ui.target_pages')}
                </label>
                <span className="text-[11px] font-semibold text-zinc-500 font-mono">
                  {targetPagesCount} / {totalPages} {t('ui.target_count_summary')}
                </span>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                {[
                  { id: 'all', labelKey: 'ui.target_all' },
                  { id: 'first', labelKey: 'ui.target_first' },
                  { id: 'except_first', labelKey: 'ui.target_except_first' },
                  { id: 'custom', labelKey: 'ui.target_custom' }
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setPageTargetMode(item.id as PageTargetMode)}
                    className={`py-2 px-2.5 rounded-lg border text-xs font-semibold text-center transition-all ${
                      pageTargetMode === item.id
                        ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-50 dark:bg-zinc-800 font-bold text-zinc-900 dark:text-zinc-100'
                        : 'border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50'
                    }`}
                  >
                    {t(item.labelKey)}
                  </button>
                ))}
              </div>

              {pageTargetMode === 'custom' && (
                <div className="pt-1">
                  <input
                    type="text"
                    value={customPageRange}
                    onChange={(e) => setCustomPageRange(e.target.value)}
                    placeholder={t('ui.target_custom_hint')}
                    className="w-full px-3.5 py-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-xs font-mono font-medium rounded-lg text-zinc-900 dark:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900"
                  />
                </div>
              )}
            </div>

            {/* ACTION BUTTONS */}
            <div className="pt-4 space-y-2.5 border-t border-zinc-200 dark:border-zinc-800">
              <button 
                type="button"
                onClick={applyWatermark}
                disabled={isProcessing || (watermarkType === 'text' && !watermarkText) || (watermarkType === 'image' && !imageWatermark)}
                className="w-full py-3.5 px-6 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-lg font-bold flex items-center justify-center gap-2 hover:bg-zinc-800 dark:hover:bg-white transition-all shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 disabled:opacity-50"
              >
                {isProcessing ? <div className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin"></div> : <Stamp size={18} />}
                {t('ui.apply_download')}
              </button>
              <button 
                type="button"
                onClick={() => {
                  setFile(null);
                  pageCacheRef.current.clear();
                  pdfDocRef.current = null;
                }} 
                className="w-full py-3 px-6 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-700 rounded-lg font-bold hover:bg-zinc-50 dark:hover:bg-zinc-700 transition-colors text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
              >
                {t('ui.change_pdf')}
              </button>
            </div>
          </div>

          <PrivacyShieldCard t={t} descKey="ui.watermark_privacy_desc" decorIcon={Stamp} />
        </div>
      </div>
    </div>
  );
}

export default withErrorBoundary(PdfWatermark);
