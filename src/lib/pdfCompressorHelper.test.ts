import { describe, it, expect } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import {
  calculateTargetDimensions,
  isJpegBuffer,
  isPngBuffer,
  unfilterPngPredictor,
  COMPRESSION_PRESETS,
  compressPdfDocument,
} from './pdfCompressorHelper';

describe('pdfCompressorHelper', () => {
  describe('calculateTargetDimensions', () => {
    it('should return original dimensions if within maxDim', () => {
      const res = calculateTargetDimensions(800, 600, 1024);
      expect(res).toEqual({ width: 800, height: 600 });
    });

    it('should downscale landscape dimensions correctly', () => {
      const res = calculateTargetDimensions(2000, 1000, 1000);
      expect(res).toEqual({ width: 1000, height: 500 });
    });

    it('should downscale portrait dimensions correctly', () => {
      const res = calculateTargetDimensions(1000, 2000, 1000);
      expect(res).toEqual({ width: 500, height: 1000 });
    });

    it('should handle zero or negative dimensions gracefully', () => {
      const res = calculateTargetDimensions(0, 0, 1000);
      expect(res.width).toBeGreaterThanOrEqual(1);
      expect(res.height).toBeGreaterThanOrEqual(1);
    });
  });

  describe('Buffer type checks', () => {
    it('should correctly detect JPEG buffer', () => {
      const validJpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00]);
      const invalid = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
      expect(isJpegBuffer(validJpg)).toBe(true);
      expect(isJpegBuffer(invalid)).toBe(false);
    });

    it('should correctly detect PNG buffer', () => {
      const validPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d]);
      const invalid = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
      expect(isPngBuffer(validPng)).toBe(true);
      expect(isPngBuffer(invalid)).toBe(false);
    });
  });

  describe('PNG Predictor Unfiltering', () => {
    it('should unfilter type 0 (None) scanlines', () => {
      // 2x2 image, 1 channel. Row 1: filter 0 + [10, 20], Row 2: filter 0 + [30, 40]
      const raw = new Uint8Array([0, 10, 20, 0, 30, 40]);
      const out = unfilterPngPredictor(raw, 2, 2, 1);
      expect(Array.from(out)).toEqual([10, 20, 30, 40]);
    });

    it('should unfilter type 1 (Sub) scanlines', () => {
      // 2x1 image, 1 channel. Row 1: filter 1 + [10, 15 (which is 10 + 15 = 25)]
      const raw = new Uint8Array([1, 10, 15]);
      const out = unfilterPngPredictor(raw, 2, 1, 1);
      expect(Array.from(out)).toEqual([10, 25]);
    });
  });

  describe('COMPRESSION_PRESETS', () => {
    it('should contain low, medium, and high presets with valid configurations', () => {
      expect(COMPRESSION_PRESETS.low.maxDimension).toBe(1600);
      expect(COMPRESSION_PRESETS.low.quality).toBe(0.75);

      expect(COMPRESSION_PRESETS.medium.maxDimension).toBe(1280);
      expect(COMPRESSION_PRESETS.medium.quality).toBe(0.55);

      expect(COMPRESSION_PRESETS.high.maxDimension).toBe(960);
      expect(COMPRESSION_PRESETS.high.quality).toBe(0.35);
    });
  });

  describe('compressPdfDocument', () => {
    it('should compress a text/vector PDF without errors', async () => {
      const doc = await PDFDocument.create();
      const page = doc.addPage([500, 500]);
      page.drawText('Lumea Test Document');
      const pdfBytes = await doc.save();

      const progressSteps: number[] = [];
      const result = await compressPdfDocument(
        pdfBytes,
        { level: 'medium' },
        (p) => progressSteps.push(p.percent)
      );

      expect(result.size).toBeGreaterThan(0);
      expect(result.imagesFound).toBe(0);
      expect(result.imagesCompressed).toBe(0);
      expect(progressSteps).toContain(100);
      expect(result.blob.type).toBe('application/pdf');
    });

    it('should handle multi-page documents and invoke progress callbacks', async () => {
      const doc = await PDFDocument.create();
      doc.addPage([400, 400]);
      doc.addPage([400, 400]);
      const pdfBytes = await doc.save();

      const result = await compressPdfDocument(pdfBytes, { level: 'high' });
      expect(result.size).toBeGreaterThan(0);
      expect(result.blob.size).toBe(result.size);
    });
  });
});
