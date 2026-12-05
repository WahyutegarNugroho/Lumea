import { withErrorBoundary } from '../ui/withErrorBoundary';
import { PrivacyShieldCard } from '../ui/PrivacyShieldCard';
import toast from 'react-hot-toast';
import { useState, useEffect, useRef } from 'react';
import { Dropzone } from '../ui/Dropzone';
import {
  Stamp, Type, Shield, Move, RotateCw, Maximize,
  Grid3X3, Layers, ChevronLeft, ChevronRight,
  Upload, X, ImageIcon, FileText, RotateCcw, Palette, Eye, SlidersHorizontal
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
  labelKey: string;
  posX: number;
  posY: number;
}

export const POSITION_PRESETS: GridPreset[] = [
  { id: 'tl', nameKey: 'Top Left', labelKey: 'ui.pos_tl', posX: 15, posY: 85 },
  { id: 'tc', nameKey: 'Top Center', labelKey: 'ui.pos_tc', posX: 50, posY: 85 },
  { id: 'tr', nameKey: 'Top Right', labelKey: 'ui.pos_tr', posX: 85, posY: 85 },
  { id: 'ml', nameKey: 'Middle Left', labelKey: 'ui.pos_ml', posX: 15, posY: 50 },
  { id: 'mc', nameKey: 'Center', labelKey: 'ui.pos_mc', posX: 50, posY: 50 },
  { id: 'mr', nameKey: 'Middle Right', labelKey: 'ui.pos_mr', posX: 85, posY: 50 },
  { id: 'bl', nameKey: 'Bottom Left', labelKey: 'ui.pos_bl', posX: 15, posY: 15 },
  { id: 'bc', nameKey: 'Bottom Center', labelKey: 'ui.pos_bc', posX: 50, posY: 15 },
  { id: 'br', nameKey: 'Bottom Right', labelKey: 'ui.pos_br', posX: 85, posY: 15 },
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

/**
 * Normalizes page content streams so single PDFStream entries become PDFArray
 * before reading the pre-watermark stream count.
 */
export function getNormalizedPageStreamsCount(
  page: import('pdf-lib').PDFPage,
  PDFArrayClass: typeof import('pdf-lib').PDFArray
): number {
  page.node.normalize();
  const contents = page.node.Contents();
  return contents instanceof PDFArrayClass ? contents.size() : 0;
}

/**
 * Moves newly appended watermark streams to index 0 so they render behind existing page content.
 */
export function moveAddedStreamsBehindContent(
  page: import('pdf-lib').PDFPage,
  initialStreamsCount: number,
  PDFArrayClass: typeof import('pdf-lib').PDFArray
): void {
  const contents = page.node.Contents();
  if (!(contents instanceof PDFArrayClass)) return;
  const currentCount = contents.size();
  const addedCount = currentCount - initialStreamsCount;
  for (let i = 0; i < addedCount; i++) {
    const lastIdx = contents.size() - 1;
    const watermarkStream = contents.get(lastIdx);
    contents.remove(lastIdx);
    contents.insert(0, watermarkStream);
  }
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
  const [mobileTab, setMobileTab] = useState<'preview' | 'settings'>('preview');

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
      toast.error(t('ui.error_pdf_load'));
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
      toast.error(t('ui.error_pdf_load'));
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
  const fontMetricsErrMsg = t('ui.error_font_metrics');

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
        if (isMounted) toast.error(fontMetricsErrMsg);
      }
    };
    loadMetrics();
    return () => { isMounted = false; };
  }, [watermarkText, fontSize, fontFamily, isBold, fontMetricsErrMsg]);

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
      toast.error(t('ui.error_image_load'));
    }
  };

  const applyWatermark = async () => {
    if (!file) return;
    if (watermarkType === 'text' && (!watermarkText || !fontMetrics)) return;
    if (watermarkType === 'image' && !imageWatermark) return;

    setIsProcessing(true);

    try {
      const { PDFDocument, PDFArray, rgb, StandardFonts, degrees } = await import('pdf-lib');
      const arrayBuffer = await file.arrayBuffer();
      const pdfDoc = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true });

      let helveticaFont: import('pdf-lib').PDFFont | undefined;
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

        const initialStreamsCount =
          layerOrder === 'behind' ? getNormalizedPageStreamsCount(page, PDFArray) : 0;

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
          moveAddedStreamsBehindContent(page, initialStreamsCount, PDFArray);
        }
      });

      const pdfBytes = await pdfDoc.save();
      const blob = new Blob([pdfBytes.buffer] as BlobPart[], { type: 'application/pdf' });
      download(blob, `watermarked-${file.name}`);
      toast.success(t('ui.watermark_success'));

    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : t('ui.error_unknown');
      console.error('Watermark Error:', err);
      toast.error(`${t('ui.error')}: ${msg}`);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReset = () => {
    setFile(null);
    setPreviewUrl(null);
    pageCacheRef.current.clear();
    pdfDocRef.current = null;
    setMobileTab('preview');
  };

  if (!file) {
    return (
      <div className="space-y-6">
        <Dropzone onFilesSelected={handleFiles} accept="application/pdf" lang={lang} />
        <PrivacyShieldCard t={t} descKey="ui.watermark_privacy_desc" decorIcon={Stamp} />
      </div>
    );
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
    <div className="space-y-6">
      {/* Top Workbench Header Bar */}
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
              {(file.size / 1024).toFixed(1)} KB · {totalPages} {t('ui.pages_count') || 'pages'}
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
            <span>{t('ui.change_pdf')}</span>
          </button>

          <button
            type="button"
            onClick={applyWatermark}
            disabled={isProcessing || (watermarkType === 'text' && !watermarkText) || (watermarkType === 'image' && !imageWatermark)}
            className="tool-button-primary min-h-[44px] w-full sm:w-auto px-5 py-2 text-xs font-bold flex items-center justify-center gap-2 shadow-xs"
          >
            {isProcessing ? (
              <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
            ) : (
              <Stamp size={15} />
            )}
            <span>{isProcessing ? t('ui.saving_pdf') : t('ui.apply_download')}</span>
          </button>
        </div>
      </div>

      {/* Mobile Segmented Tab Switcher (< 1024px) */}
      <div
        className="flex lg:hidden bg-m3-surface-container p-1 rounded-2xl gap-1"
        role="tablist"
        aria-label={t('ui.watermark_tab_preview')}
      >
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'preview'}
          onClick={() => setMobileTab('preview')}
          className={`flex-1 min-h-[44px] py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${mobileTab === 'preview'
            ? 'bg-m3-primary text-m3-on-primary shadow-xs'
            : 'text-m3-on-surface-variant hover:text-m3-on-surface'
            }`}
        >
          <Eye size={15} />
          <span>{t('ui.watermark_tab_preview')}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'settings'}
          onClick={() => setMobileTab('settings')}
          className={`flex-1 min-h-[44px] py-2 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${mobileTab === 'settings'
            ? 'bg-m3-primary text-m3-on-primary shadow-xs'
            : 'text-m3-on-surface-variant hover:text-m3-on-surface'
            }`}
        >
          <SlidersHorizontal size={15} />
          <span>{t('ui.watermark_tab_settings')}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 lg:items-start gap-6 lg:gap-8">
        {/* Preview Area */}
        <div
          className={`bg-m3-surface-container rounded-[28px] p-4 sm:p-6 flex flex-col items-center relative lg:sticky lg:top-6 ${mobileTab === 'preview' ? 'flex' : 'hidden lg:flex'
            }`}
        >
          {/* Top Pagination & Layer Badges */}
          <div className="w-full flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-m3-outline-variant/40 mb-4 z-10">
            {/* Page Navigator */}
            <div className="flex items-center gap-1 bg-m3-surface-high rounded-full p-1">
              <button
                type="button"
                onClick={handlePrevPage}
                disabled={currentPage <= 1 || isPageLoading}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-m3-on-surface-variant hover:bg-m3-secondary-container hover:text-m3-on-secondary-container disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                aria-label={t('ui.page_prev')}
              >
                <ChevronLeft size={18} />
              </button>
              <span className="text-xs font-mono tabular-nums font-bold px-2.5 text-m3-on-surface whitespace-nowrap">
                {t('ui.page_counter')} {currentPage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={handleNextPage}
                disabled={currentPage >= totalPages || isPageLoading}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-m3-on-surface-variant hover:bg-m3-secondary-container hover:text-m3-on-secondary-container disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                aria-label={t('ui.page_next')}
              >
                <ChevronRight size={18} />
              </button>
            </div>

            {/* Layer & Mode Badges */}
            <div className="flex flex-wrap items-center gap-2">
              <span className={`text-[11px] font-bold px-3 py-1.5 rounded-full uppercase tracking-wider whitespace-nowrap ${layerOrder === 'over'
                ? 'bg-m3-primary-container text-m3-on-primary-container'
                : 'bg-m3-tertiary-container text-m3-on-tertiary-container'
                }`}>
                {layerOrder === 'over' ? t('ui.layer_over') : t('ui.layer_behind')}
              </span>
              {layoutMode === 'tiled' && (
                <span className="text-[11px] font-bold px-3 py-1.5 rounded-full bg-m3-secondary-container text-m3-on-secondary-container uppercase tracking-wider whitespace-nowrap">
                  {t('ui.watermark_layout_tiled')}
                </span>
              )}
            </div>
          </div>

          {/* Main Canvas View */}
          <div className="w-full flex items-center justify-center relative py-2">
            {previewUrl ? (
              <div
                className="relative shadow-lg rounded-2xl overflow-hidden bg-m3-surface-lowest max-w-full"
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
                  <div
                    role="status"
                    aria-live="polite"
                    aria-label={t('ui.loading_preview')}
                    className="absolute inset-0 flex items-center justify-center bg-m3-surface/75"
                  >
                    <div className="w-8 h-8 border-3 border-m3-primary/30 border-t-m3-primary rounded-full animate-spin"></div>
                  </div>
                )}
              </div>
            ) : (
              <div
                role="status"
                aria-live="polite"
                className="flex flex-col items-center gap-4 text-m3-on-surface-variant py-16"
              >
                <div className="w-10 h-10 border-3 border-m3-primary/30 border-t-m3-primary rounded-full animate-spin"></div>
                <span className="font-bold text-xs uppercase tracking-wider">{t('ui.loading_preview')}</span>
              </div>
            )}
          </div>
        </div>

        {/* Controls Area */}
        <div className={`space-y-6 ${mobileTab === 'settings' ? 'block' : 'hidden lg:block'}`}>
          <div className="bg-m3-surface-container rounded-[28px] p-5 sm:p-6 md:p-8 space-y-7">
            {/* 1. Main Watermark Type Tabs (Text vs Image) */}
            <div
              className="flex p-1 bg-m3-surface-high rounded-full"
              role="tablist"
              aria-label={t('ui.watermark_config')}
            >
              <button
                type="button"
                role="tab"
                aria-selected={watermarkType === 'text'}
                onClick={() => setWatermarkType('text')}
                className={`flex-1 min-h-[40px] py-2 px-3 rounded-full text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${watermarkType === 'text'
                  ? 'bg-m3-secondary-container text-m3-on-secondary-container'
                  : 'text-m3-on-surface-variant hover:text-m3-on-surface'
                  }`}
              >
                <Type size={14} />
                {t('ui.watermark_mode_text')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={watermarkType === 'image'}
                onClick={() => setWatermarkType('image')}
                className={`flex-1 min-h-[40px] py-2 px-3 rounded-full text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${watermarkType === 'image'
                  ? 'bg-m3-secondary-container text-m3-on-secondary-container'
                  : 'text-m3-on-surface-variant hover:text-m3-on-surface'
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
                    <label
                      htmlFor="watermark-text-input"
                      className="text-xs font-bold text-m3-on-surface-variant uppercase tracking-wider flex items-center gap-1.5"
                    >
                      <Type size={14} className="text-m3-primary" /> {t('ui.watermark_config')}
                    </label>
                  </div>

                  <input
                    id="watermark-text-input"
                    type="text"
                    value={watermarkText}
                    onChange={(e) => setWatermarkText(e.target.value)}
                    placeholder={t('ui.confidential')}
                    className="tool-input rounded-full font-bold text-base"
                  />

                  {/* Quick Text Chips */}
                  <div className="flex flex-wrap gap-2 pt-1">
                    {QUICK_TEXT_PRESETS.map((txt) => (
                      <button
                        key={txt}
                        type="button"
                        aria-pressed={watermarkText === txt}
                        onClick={() => setWatermarkText(txt)}
                        className={`min-h-[36px] text-xs font-semibold px-3.5 py-1.5 rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${watermarkText === txt
                          ? 'bg-m3-primary text-m3-on-primary'
                          : 'bg-m3-surface-high text-m3-on-surface-variant hover:bg-m3-secondary-container hover:text-m3-on-secondary-container'
                          }`}
                      >
                        {txt}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Font Family */}
                <div
                  className="grid grid-cols-3 gap-2"
                  role="radiogroup"
                  aria-label={t('ui.font_family')}
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={fontFamily === 'Helvetica'}
                    onClick={() => setFontFamily('Helvetica')}
                    className={`min-h-[40px] py-2 px-3 rounded-full text-xs font-medium transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${fontFamily === 'Helvetica'
                      ? 'bg-m3-secondary-container text-m3-on-secondary-container font-bold'
                      : 'bg-m3-surface-high text-m3-on-surface-variant hover:text-m3-on-surface'
                      }`}
                  >
                    Sans-serif
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={fontFamily === 'TimesRoman'}
                    onClick={() => setFontFamily('TimesRoman')}
                    className={`min-h-[40px] py-2 px-3 rounded-full text-xs font-serif transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${fontFamily === 'TimesRoman'
                      ? 'bg-m3-secondary-container text-m3-on-secondary-container font-bold'
                      : 'bg-m3-surface-high text-m3-on-surface-variant hover:text-m3-on-surface'
                      }`}
                  >
                    Serif
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={fontFamily === 'Courier'}
                    onClick={() => setFontFamily('Courier')}
                    className={`min-h-[40px] py-2 px-3 rounded-full text-xs font-mono transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${fontFamily === 'Courier'
                      ? 'bg-m3-secondary-container text-m3-on-secondary-container font-bold'
                      : 'bg-m3-surface-high text-m3-on-surface-variant hover:text-m3-on-surface'
                      }`}
                  >
                    Mono
                  </button>
                </div>

                {/* Color Palette + Bold Button */}
                <div className="flex items-start justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setColor(c)}
                        aria-pressed={color === c}
                        className={`w-9 h-9 rounded-full border-2 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary focus-visible:ring-offset-2 focus-visible:ring-offset-m3-surface-container ${color === c
                          ? 'border-m3-primary scale-110 shadow-xs'
                          : 'border-m3-outline-variant hover:scale-105'
                          }`}
                        style={{ backgroundColor: c }}
                        aria-label={`Color ${c}`}
                      />
                    ))}
                    <div
                      title={t('ui.watermark_custom_color')}
                      className={`relative w-9 h-9 rounded-full border-2 flex items-center justify-center bg-m3-surface-high text-m3-on-surface transition-all overflow-hidden focus-within:ring-2 focus-within:ring-m3-primary ${!COLORS.includes(color)
                        ? 'border-m3-primary scale-110 shadow-xs'
                        : 'border-m3-outline-variant hover:border-m3-primary'
                        }`}
                    >
                      <Palette size={15} className="pointer-events-none relative z-10" />
                      {!COLORS.includes(color) && (
                        <span
                          className="absolute bottom-0 inset-x-0 h-1.5 pointer-events-none"
                          style={{ backgroundColor: color }}
                        />
                      )}
                      <input
                        type="color"
                        value={color}
                        onChange={(e) => setColor(e.target.value)}
                        aria-label={t('ui.watermark_custom_color')}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    aria-pressed={isBold}
                    aria-label={t('ui.font_bold')}
                    title={t('ui.font_bold')}
                    onClick={() => setIsBold(!isBold)}
                    className={`min-w-[44px] min-h-[40px] px-4 py-2 rounded-full text-xs font-bold transition-all cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${isBold
                      ? 'bg-m3-primary text-m3-on-primary'
                      : 'bg-m3-surface-high text-m3-on-surface-variant hover:bg-m3-secondary-container'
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
                  <div className="flex items-center justify-between gap-2 p-3.5 bg-m3-surface-low rounded-2xl">
                    <div className="flex items-center gap-3 overflow-hidden min-w-0">
                      <img
                        src={imageWatermark.dataUrl}
                        alt="Logo Thumbnail"
                        className="w-12 h-12 object-contain bg-m3-surface-high rounded-xl p-1 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-m3-on-surface truncate">{imageWatermark.name}</p>
                        <p className="text-[11px] text-m3-on-surface-variant font-mono tabular-nums">{imageWatermark.naturalWidth} × {imageWatermark.naturalHeight}px</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => imageInputRef.current?.click()}
                        className="min-h-[40px] px-3.5 py-1.5 bg-m3-primary-container hover:brightness-95 rounded-full text-xs font-semibold text-m3-on-primary-container transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                      >
                        {t('ui.change_logo')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setImageWatermark(null)}
                        className="min-w-[40px] min-h-[40px] flex items-center justify-center text-m3-on-surface-variant hover:text-m3-error hover:bg-m3-error-container/50 rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                        aria-label={t('ui.clear')}
                      >
                        <X size={16} />
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    className="w-full py-8 px-4 border-2 border-dashed border-m3-outline-variant hover:border-m3-primary hover:bg-m3-primary-container/30 rounded-[24px] flex flex-col items-center justify-center gap-2 text-m3-on-surface-variant transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                  >
                    <Upload size={24} className="text-m3-primary" />
                    <span className="text-xs font-bold text-m3-on-surface">{t('ui.upload_logo')}</span>
                    <span className="text-xs text-m3-on-surface-variant">PNG, JPG, WebP</span>
                  </button>
                )}

                {/* Scale Slider */}
                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <label htmlFor="image-scale" className="text-xs font-bold text-m3-on-surface-variant flex items-center gap-1.5 uppercase tracking-wider">
                      <Maximize size={14} className="text-m3-primary" /> {t('ui.image_scale')}
                    </label>
                    <span className="text-xs font-mono tabular-nums font-bold text-m3-on-primary-container bg-m3-primary-container px-2.5 py-0.5 rounded-full">{imageScale}%</span>
                  </div>
                  <input
                    id="image-scale"
                    type="range"
                    min="10"
                    max="100"
                    value={imageScale}
                    aria-valuetext={`${imageScale}%`}
                    onChange={(e) => setImageScale(parseInt(e.target.value))}
                    className="w-full accent-m3-primary cursor-pointer"
                  />
                </div>
              </div>
            )}

            {/* 3. LAYOUT MODE: SINGLE VS TILED (MOSAIC) */}
            <div className="space-y-4 pt-3 border-t border-m3-outline-variant/40">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <span
                  id="layout-mode-label"
                  className="text-xs font-bold text-m3-on-surface-variant uppercase tracking-wider flex items-center gap-1.5"
                >
                  <Grid3X3 size={14} className="text-m3-primary" /> {t('ui.watermark_layout')}
                </span>
                <div
                  className="flex p-1 bg-m3-surface-high rounded-full"
                  role="radiogroup"
                  aria-labelledby="layout-mode-label"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={layoutMode === 'single'}
                    onClick={() => setLayoutMode('single')}
                    className={`min-h-[36px] px-3.5 py-1 rounded-full text-xs font-bold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${layoutMode === 'single'
                      ? 'bg-m3-secondary-container text-m3-on-secondary-container'
                      : 'text-m3-on-surface-variant hover:text-m3-on-surface'
                      }`}
                  >
                    {t('ui.watermark_layout_single')}
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={layoutMode === 'tiled'}
                    onClick={() => setLayoutMode('tiled')}
                    className={`min-h-[36px] px-3.5 py-1 rounded-full text-xs font-bold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${layoutMode === 'tiled'
                      ? 'bg-m3-secondary-container text-m3-on-secondary-container'
                      : 'text-m3-on-surface-variant hover:text-m3-on-surface'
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
                    <span
                      id="pos-grid-label"
                      className="text-xs font-bold text-m3-on-surface-variant uppercase tracking-wider block"
                    >
                      {t('ui.position_grid')}
                    </span>
                    <div
                      className="grid grid-cols-3 gap-1.5 w-44 aspect-square p-2 bg-m3-surface-high rounded-2xl"
                      role="radiogroup"
                      aria-labelledby="pos-grid-label"
                    >
                      {POSITION_PRESETS.map((preset) => {
                        const isMatch = posX === preset.posX && posY === preset.posY;
                        const label = t(preset.labelKey) || preset.nameKey;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            role="radio"
                            aria-checked={isMatch}
                            onClick={() => {
                              setPosX(preset.posX);
                              setPosY(preset.posY);
                            }}
                            title={label}
                            aria-label={label}
                            className={`min-w-[44px] min-h-[44px] rounded-xl transition-all flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${isMatch
                              ? 'bg-m3-primary text-m3-on-primary'
                              : 'bg-m3-surface-container hover:bg-m3-secondary-container text-m3-on-surface-variant'
                              }`}
                          >
                            <span className={`w-2.5 h-2.5 rounded-full ${isMatch ? 'bg-current' : 'bg-m3-outline'}`}></span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Manual X and Y Sliders */}
                  <div className="space-y-4">
                    <div>
                      <div className="flex justify-between items-center mb-1.5">
                        <label htmlFor="pos-x" className="text-xs font-bold text-m3-on-surface-variant flex items-center gap-1.5 uppercase tracking-wider">
                          <Move size={14} /> {t('ui.horizontal')}
                        </label>
                        <span className="text-xs font-mono tabular-nums font-bold text-m3-on-primary-container bg-m3-primary-container px-2.5 py-0.5 rounded-full">{posX}%</span>
                      </div>
                      <input id="pos-x" type="range" min="0" max="100" value={posX} aria-valuetext={`${posX}%`} onChange={(e) => setPosX(parseInt(e.target.value))} className="w-full accent-m3-primary cursor-pointer" />
                    </div>
                    <div>
                      <div className="flex justify-between items-center mb-1.5">
                        <label htmlFor="pos-y" className="text-xs font-bold text-m3-on-surface-variant flex items-center gap-1.5 uppercase tracking-wider">
                          <Move size={14} /> {t('ui.vertical')}
                        </label>
                        <span className="text-xs font-mono tabular-nums font-bold text-m3-on-primary-container bg-m3-primary-container px-2.5 py-0.5 rounded-full">{posY}%</span>
                      </div>
                      <input id="pos-y" type="range" min="0" max="100" value={posY} aria-valuetext={`${posY}%`} onChange={(e) => setPosY(parseInt(e.target.value))} className="w-full accent-m3-primary cursor-pointer" />
                    </div>
                  </div>
                </div>
              ) : (
                /* TILED SPACING CONTROL */
                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <label htmlFor="tile-spacing" className="text-xs font-bold text-m3-on-surface-variant flex items-center gap-1.5 uppercase tracking-wider">
                      <Grid3X3 size={14} /> {t('ui.tile_spacing')}
                    </label>
                    <span className="text-xs font-mono tabular-nums font-bold text-m3-on-primary-container bg-m3-primary-container px-2.5 py-0.5 rounded-full">{tileSpacing}px</span>
                  </div>
                  <input id="tile-spacing" type="range" min="30" max="200" step="5" value={tileSpacing} aria-valuetext={`${tileSpacing}px`} onChange={(e) => setTileSpacing(parseInt(e.target.value))} className="w-full accent-m3-primary cursor-pointer" />
                </div>
              )}
            </div>

            {/* 4. ROTATION & FONT SIZE / SCALE */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-3 border-t border-m3-outline-variant/40">
              <div className="space-y-2.5">
                <div className="flex justify-between items-center mb-1">
                  <label htmlFor="rotation-slider" className="text-xs font-bold text-m3-on-surface-variant flex items-center gap-1.5 uppercase tracking-wider">
                    <RotateCw size={14} /> {t('ui.rotation')}
                  </label>
                  <span className="text-xs font-mono tabular-nums font-bold text-m3-on-primary-container bg-m3-primary-container px-2.5 py-0.5 rounded-full">{rotation}°</span>
                </div>
                <input id="rotation-slider" type="range" min="0" max="360" value={rotation} aria-valuetext={`${rotation}°`} onChange={(e) => setRotation(parseInt(e.target.value))} className="w-full accent-m3-primary cursor-pointer" />
                <div className="grid grid-cols-4 gap-1.5 pt-1">
                  {[0, 45, 90, 315].map((deg) => (
                    <button
                      key={deg}
                      type="button"
                      aria-pressed={rotation === deg}
                      onClick={() => setRotation(deg)}
                      className={`min-h-[44px] sm:min-h-[38px] px-2 py-1 text-xs font-mono font-semibold rounded-full cursor-pointer transition-colors text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${rotation === deg
                        ? 'bg-m3-secondary-container text-m3-on-secondary-container'
                        : 'bg-m3-surface-high hover:bg-m3-secondary-container text-m3-on-surface-variant hover:text-m3-on-secondary-container'
                        }`}
                    >
                      {deg === 315 ? '-45°' : `${deg}°`}
                    </button>
                  ))}
                </div>
              </div>

              {watermarkType === 'text' && (
                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <label htmlFor="font-size-slider" className="text-xs font-bold text-m3-on-surface-variant flex items-center gap-1.5 uppercase tracking-wider">
                      <Maximize size={14} /> {t('ui.font_size')}
                    </label>
                    <span className="text-xs font-mono tabular-nums font-bold text-m3-on-primary-container bg-m3-primary-container px-2.5 py-0.5 rounded-full">{fontSize}px</span>
                  </div>
                  <input id="font-size-slider" type="range" min="12" max="150" value={fontSize} aria-valuetext={`${fontSize}px`} onChange={(e) => setFontSize(parseInt(e.target.value))} className="w-full accent-m3-primary cursor-pointer" />
                </div>
              )}
            </div>

            {/* 5. OPACITY & LAYER ORDER */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-3 border-t border-m3-outline-variant/40">
              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <label htmlFor="opacity-slider" className="text-xs font-bold text-m3-on-surface-variant flex items-center gap-1.5 uppercase tracking-wider">
                    <Shield size={14} /> {t('ui.opacity')}
                  </label>
                  <span className="text-xs font-mono tabular-nums font-bold text-m3-on-primary-container bg-m3-primary-container px-2.5 py-0.5 rounded-full">{Math.round(opacity * 100)}%</span>
                </div>
                <input id="opacity-slider" type="range" min="0.05" max="1" step="0.05" value={opacity} aria-valuetext={`${Math.round(opacity * 100)}%`} onChange={(e) => setOpacity(parseFloat(e.target.value))} className="w-full accent-m3-primary cursor-pointer" />
              </div>

              {/* Layer Order (Over vs Behind) */}
              <div>
                <span
                  id="layer-order-label"
                  className="text-xs font-bold text-m3-on-surface-variant flex items-center gap-1.5 uppercase tracking-wider mb-2"
                >
                  <Layers size={14} /> {t('ui.layer_order')}
                </span>
                <div
                  className="grid grid-cols-2 gap-2"
                  role="radiogroup"
                  aria-labelledby="layer-order-label"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={layerOrder === 'over'}
                    onClick={() => setLayerOrder('over')}
                    className={`min-h-[40px] py-2 px-3 rounded-full text-xs font-bold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${layerOrder === 'over'
                      ? 'bg-m3-secondary-container text-m3-on-secondary-container'
                      : 'bg-m3-surface-high text-m3-on-surface-variant hover:text-m3-on-surface'
                      }`}
                  >
                    {t('ui.layer_over')}
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={layerOrder === 'behind'}
                    onClick={() => setLayerOrder('behind')}
                    className={`min-h-[40px] py-2 px-3 rounded-full text-xs font-bold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${layerOrder === 'behind'
                      ? 'bg-m3-secondary-container text-m3-on-secondary-container'
                      : 'bg-m3-surface-high text-m3-on-surface-variant hover:text-m3-on-surface'
                      }`}
                  >
                    {t('ui.layer_behind')}
                  </button>
                </div>
              </div>
            </div>

            {/* 6. TARGET PAGES CONFIG */}
            <div className="space-y-3 pt-3 border-t border-m3-outline-variant/40">
              <div className="flex justify-between items-center gap-2">
                <span
                  id="target-pages-label"
                  className="text-xs font-bold text-m3-on-surface-variant uppercase tracking-wider"
                >
                  {t('ui.target_pages')}
                </span>
                <span className="text-xs font-semibold text-m3-on-surface-variant font-mono tabular-nums">
                  {targetPagesCount} / {totalPages} {t('ui.target_count_summary')}
                </span>
              </div>

              <div
                className="grid grid-cols-2 md:grid-cols-4 gap-2"
                role="radiogroup"
                aria-labelledby="target-pages-label"
              >
                {[
                  { id: 'all', labelKey: 'ui.target_all' },
                  { id: 'first', labelKey: 'ui.target_first' },
                  { id: 'except_first', labelKey: 'ui.target_except_first' },
                  { id: 'custom', labelKey: 'ui.target_custom' }
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={pageTargetMode === item.id}
                    onClick={() => setPageTargetMode(item.id as PageTargetMode)}
                    className={`min-h-[40px] py-2 px-2.5 rounded-full text-xs font-semibold text-center transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${pageTargetMode === item.id
                      ? 'bg-m3-secondary-container font-bold text-m3-on-secondary-container'
                      : 'bg-m3-surface-high text-m3-on-surface-variant hover:text-m3-on-surface'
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
                    aria-label={t('ui.target_custom')}
                    className="tool-input rounded-full text-xs font-mono font-medium py-2.5"
                  />
                </div>
              )}
            </div>

            {/* ACTION BUTTONS */}
            <div className="pt-4 space-y-2.5 border-t border-m3-outline-variant/40">
              <button
                type="button"
                onClick={applyWatermark}
                disabled={isProcessing || (watermarkType === 'text' && !watermarkText) || (watermarkType === 'image' && !imageWatermark)}
                className="tool-button-primary w-full min-h-[48px] py-3.5 px-6 flex items-center justify-center gap-2 text-sm font-bold shadow-xs hover:shadow-sm"
              >
                {isProcessing ? <div className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin"></div> : <Stamp size={18} />}
                <span>{isProcessing ? t('ui.saving_pdf') : t('ui.apply_download')}</span>
              </button>
              <button
                type="button"
                onClick={handleReset}
                disabled={isProcessing}
                className="tool-button-secondary w-full min-h-[44px] py-3 px-6 flex items-center justify-center gap-2 text-sm"
              >
                <RotateCcw size={16} />
                <span>{t('ui.change_pdf')}</span>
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
