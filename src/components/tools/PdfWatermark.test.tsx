import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import PdfWatermark, {
  calculateWatermarkPlacement,
  calculateImagePlacement,
  calculateTiledWatermarkPlacements,
  calculateSvgPreviewPlacement,
  parseTargetPages,
  getFontCapHeightRatio,
  getNormalizedPageStreamsCount,
  moveAddedStreamsBehindContent,
  POSITION_PRESETS
} from './PdfWatermark';
import { PDFDocument, PDFArray, PDFStream, PDFName, StandardFonts, rgb } from 'pdf-lib';

describe('PdfWatermark Layout Math & Precision', () => {
  it('guarantees identical center between PDF and SVG at 50% / 50%', () => {
    const pageWidth = 595.5;
    const pageHeight = 842.25;
    const cropBox = { x: 0, y: 7.83, width: pageWidth, height: pageHeight };
    const posX = 50;
    const posY = 50;
    const rotation = 60;
    const fontSize = 60;
    const textWidth = 555.48;

    const pdf = calculateWatermarkPlacement(cropBox, posX, posY, rotation, fontSize, textWidth, 0);
    const svg = calculateSvgPreviewPlacement({ width: pageWidth, height: pageHeight }, posX, posY, rotation);

    // PDF relative coordinates inside visible page
    const pdfRelX = pdf.cx - (cropBox.x || 0);
    const pdfDistanceTop = (cropBox.y + pageHeight) - pdf.cy;

    expect(pdfRelX).toBeCloseTo(svg.previewCx, 5);
    expect(pdfDistanceTop).toBeCloseTo(svg.previewCy, 5);
    expect(pdf.effectiveRotation).toBe(rotation);
    expect(svg.svgRotation).toBe(-rotation);
  });

  it('guarantees identical center across multiple positions and rotation angles', () => {
    const testCases = [
      { posX: 0, posY: 0, rot: 0 },
      { posX: 100, posY: 100, rot: 45 },
      { posX: 25, posY: 75, rot: 90 },
      { posX: 70, posY: 30, rot: 135 },
      { posX: 50, posY: 50, rot: 270 },
    ];

    const cropBox = { x: 10, y: 20, width: 600, height: 800 };

    for (const tc of testCases) {
      const pdf = calculateWatermarkPlacement(cropBox, tc.posX, tc.posY, tc.rot, 50, 300, 0);
      const svg = calculateSvgPreviewPlacement({ width: 600, height: 800 }, tc.posX, tc.posY, tc.rot);

      const pdfRelX = pdf.cx - cropBox.x;
      const pdfDistanceTop = (cropBox.y + 800) - pdf.cy;

      expect(pdfRelX).toBeCloseTo(svg.previewCx, 5);
      expect(pdfDistanceTop).toBeCloseTo(svg.previewCy, 5);
      expect(pdf.effectiveRotation).toBe(tc.rot);
      expect(svg.svgRotation).toBe(-tc.rot);
    }
  });

  it('correctly shifts baseline draw coordinates so rotation pivots around text center', () => {
    const cropBox = { x: 0, y: 0, width: 600, height: 800 };
    const textWidth = 400;
    const fontSize = 50;
    const rotation = 45;

    const placement = calculateWatermarkPlacement(cropBox, 50, 50, rotation, fontSize, textWidth, 0);
    const rad = (rotation * Math.PI) / 180;
    const vCenter = ((718 / 1000) * fontSize) / 2;

    // Check resulting center of text rectangle in PDF coordinates
    const resultingCx = placement.drawX + (textWidth / 2) * Math.cos(rad) - vCenter * Math.sin(rad);
    const resultingCy = placement.drawY + (textWidth / 2) * Math.sin(rad) + vCenter * Math.cos(rad);

    expect(resultingCx).toBeCloseTo(placement.cx, 5);
    expect(resultingCy).toBeCloseTo(placement.cy, 5);
  });

  it('handles rotated PDF pages (90, 180, 270 degrees) appropriately', () => {
    const cropBox = { x: 0, y: 0, width: 600, height: 800 };

    const p0 = calculateWatermarkPlacement(cropBox, 50, 50, 30, 40, 200, 0);
    expect(p0.effectiveRotation).toBe(30);

    const p90 = calculateWatermarkPlacement(cropBox, 50, 50, 30, 40, 200, 90);
    expect(p90.effectiveRotation).toBe(120);

    const p180 = calculateWatermarkPlacement(cropBox, 50, 50, 30, 40, 200, 180);
    expect(p180.effectiveRotation).toBe(210);

    const p270 = calculateWatermarkPlacement(cropBox, 50, 50, 30, 40, 200, 270);
    expect(p270.effectiveRotation).toBe(300);
  });
});

describe('PdfWatermark Image Placement Math', () => {
  it('centers rotated image precisely at target coordinates (cx, cy)', () => {
    const cropBox = { x: 0, y: 0, width: 600, height: 800 };
    const targetWidth = 120;
    const targetHeight = 80;
    const angles = [0, 30, 45, 90, 180, 270];

    for (const rot of angles) {
      const placement = calculateImagePlacement(cropBox, 50, 50, rot, targetWidth, targetHeight, 0);
      const rad = (rot * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);

      // In pdf-lib: image is drawn at (drawX, drawY) and rotated around (drawX, drawY)
      // The center of the image from its origin is (w/2, h/2).
      // Rotated vector: cx = drawX + (w/2)*cos - (h/2)*sin
      // cy = drawY + (w/2)*sin + (h/2)*cos
      const calculatedCx = placement.drawX + (targetWidth / 2) * cos - (targetHeight / 2) * sin;
      const calculatedCy = placement.drawY + (targetWidth / 2) * sin + (targetHeight / 2) * cos;

      expect(calculatedCx).toBeCloseTo(placement.cx, 5);
      expect(calculatedCy).toBeCloseTo(placement.cy, 5);
      expect(placement.cx).toBeCloseTo(300, 5);
      expect(placement.cy).toBeCloseTo(400, 5);
    }
  });

  it('respects cropBox offsets and page rotation for image placement', () => {
    const cropBox = { x: 50, y: 100, width: 400, height: 600 };
    const placement = calculateImagePlacement(cropBox, 25, 75, 15, 100, 50, 90);

    // posX 25% -> cx = 50 + 400 * 0.25 = 150
    // posY 75% -> from top 75% -> cy = 100 + 600 * 0.25 = 250
    expect(placement.cx).toBeCloseTo(150, 5);
    expect(placement.cy).toBeCloseTo(250, 5);
    expect(placement.effectiveRotation).toBe(105); // 15 + 90
  });
});

describe('PdfWatermark Tiled Mode & Spacing', () => {
  it('generates multiple grid placements covering the page with staggered rows', () => {
    const width = 600;
    const height = 800;
    const itemWidth = 150;
    const itemHeight = 40;
    const spacing = 60;
    const placements = calculateTiledWatermarkPlacements(
      width,
      height,
      itemWidth,
      itemHeight,
      spacing
    );

    expect(placements.length).toBeGreaterThan(6);
    // Placements should have non-zero coordinates
    for (const p of placements) {
      expect(typeof p.cx).toBe('number');
      expect(typeof p.cy).toBe('number');
    }
  });
});

describe('PdfWatermark Font AFM Ratios & Presets', () => {
  it('returns standard font capHeight ratios', () => {
    expect(getFontCapHeightRatio('Helvetica')).toBe(0.718);
    expect(getFontCapHeightRatio('TimesRoman')).toBe(0.676);
    expect(getFontCapHeightRatio('Courier')).toBe(0.562);
  });

  it('contains 9 grid position presets correctly mapped', () => {
    expect(POSITION_PRESETS).toHaveLength(9);
    const centerPreset = POSITION_PRESETS.find(p => p.id === 'mc');
    expect(centerPreset).toBeDefined();
    expect(centerPreset?.posX).toBe(50);
    expect(centerPreset?.posY).toBe(50);

    const topLeftPreset = POSITION_PRESETS.find(p => p.id === 'tl');
    expect(topLeftPreset).toBeDefined();
    expect(topLeftPreset?.posX).toBe(15);
    expect(topLeftPreset?.posY).toBe(85);

    const bottomRightPreset = POSITION_PRESETS.find(p => p.id === 'br');
    expect(bottomRightPreset).toBeDefined();
    expect(bottomRightPreset?.posX).toBe(85);
    expect(bottomRightPreset?.posY).toBe(15);
  });
});

describe('PdfWatermark Target Pages Parser', () => {
  it('parses "all" mode as all 1-indexed pages', () => {
    const pages = parseTargetPages('all', '', 5);
    expect(Array.from(pages)).toEqual([1, 2, 3, 4, 5]);
  });

  it('parses "first" mode as page 1 only', () => {
    const pages = parseTargetPages('first', '', 5);
    expect(Array.from(pages)).toEqual([1]);
  });

  it('parses "except_first" mode correctly', () => {
    const pages = parseTargetPages('except_first', '', 5);
    expect(Array.from(pages)).toEqual([2, 3, 4, 5]);

    const singlePage = parseTargetPages('except_first', '', 1);
    expect(Array.from(singlePage)).toEqual([]);
  });

  it('parses "custom" page ranges and commas accurately', () => {
    const pages = parseTargetPages('custom', '1, 3, 5-7', 10);
    expect(Array.from(pages).sort((a, b) => a - b)).toEqual([1, 3, 5, 6, 7]);

    // Handles inverted ranges like 5-3
    const inverted = parseTargetPages('custom', '5-3', 10);
    expect(Array.from(inverted).sort((a, b) => a - b)).toEqual([3, 4, 5]);

    // Ignores out-of-range numbers
    const outOfBounds = parseTargetPages('custom', '0, 1, 99', 5);
    expect(Array.from(outOfBounds)).toEqual([1]);

    // Fallback when custom string is empty
    const emptyCustom = parseTargetPages('custom', '', 3);
    expect(Array.from(emptyCustom)).toEqual([1, 2, 3]);
  });
});

describe('PdfWatermark Component SSR', () => {
  it('renders initial dropzone state without crashing (EN)', () => {
    const html = renderToString(<PdfWatermark lang="en" />);
    expect(html).toContain('application/pdf');
    expect(html).toContain('Safe &amp; Secure Engine');
  });

  it('renders initial dropzone state without crashing (ID)', () => {
    const html = renderToString(<PdfWatermark lang="id" />);
    expect(html).toContain('application/pdf');
  });

  it('renders initial dropzone state without crashing (ES)', () => {
    const html = renderToString(<PdfWatermark lang="es" />);
    expect(html).toContain('application/pdf');
  });
});

describe('PdfWatermark Stream Normalization & Layer Order', () => {
  it('handles pages whose /Contents is a single PDFStream without throwing .size() TypeError', async () => {
    // Build a raw PDF whose /Contents points directly to a single PDFStream object (not PDFArray)
    const doc = await PDFDocument.create();
    const page = doc.addPage([595, 842]);
    page.drawText('Existing single stream body', { x: 50, y: 700, size: 14 });
    // Collapse PDFArray back into a single PDFStream to simulate real-world single-stream PDFs
    const contentsArray = page.node.Contents() as PDFArray;
    const singleRef = contentsArray.get(0);
    const singleStream = doc.context.lookup(singleRef);
    expect(singleStream).toBeInstanceOf(PDFStream);
    page.node.set(PDFName.of('Contents'), singleRef);

    const savedBytes = await doc.save();
    const loadedDoc = await PDFDocument.load(savedBytes);
    const loadedPage = loadedDoc.getPages()[0];

    expect(loadedPage.node.Contents()).toBeInstanceOf(PDFStream);

    // Pre-normalization helper should safely return count without crashing
    const initialCount = getNormalizedPageStreamsCount(loadedPage, PDFArray);
    expect(initialCount).toBeGreaterThanOrEqual(1);
    expect(loadedPage.node.Contents()).toBeInstanceOf(PDFArray);

    const font = await loadedDoc.embedFont(StandardFonts.Helvetica);
    loadedPage.drawText('CONFIDENTIAL', {
      x: 150,
      y: 400,
      size: 40,
      font,
      color: rgb(0, 0, 0),
    });

    const afterDrawCount = (loadedPage.node.Contents() as PDFArray).size();
    expect(afterDrawCount).toBe(initialCount + 1);

    const addedStreamRef = (loadedPage.node.Contents() as PDFArray).get(afterDrawCount - 1);
    moveAddedStreamsBehindContent(loadedPage, initialCount, PDFArray);

    const reordered = loadedPage.node.Contents() as PDFArray;
    expect(reordered.size()).toBe(afterDrawCount);
    expect(reordered.get(0)).toBe(addedStreamRef);
  });

  it('handles empty pages without /Contents gracefully', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([595, 842]);

    expect(page.node.Contents()).toBeUndefined();
    const initialCount = getNormalizedPageStreamsCount(page, PDFArray);
    expect(initialCount).toBe(0);

    page.drawText('STAMP', { x: 100, y: 100, size: 24 });
    moveAddedStreamsBehindContent(page, initialCount, PDFArray);

    const contents = page.node.Contents() as PDFArray;
    expect(contents).toBeInstanceOf(PDFArray);
    expect(contents.size()).toBe(1);
  });
});

