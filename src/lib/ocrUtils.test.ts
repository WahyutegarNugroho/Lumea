import { describe, expect, it } from 'vitest';
import {
  binarizeImageData,
  buildOcrTxtFilename,
  cleanOcrText,
  getOcrTextStats,
} from './ocrUtils';

describe('ocrUtils', () => {
  it('cleans control noise and collapses blank lines from OCR text', () => {
    const raw = '  Hello\x00 World! \n\n   \nCafé\tLine 2  ';
    expect(cleanOcrText(raw)).toBe('Hello World!\n\nCafé\tLine 2');
  });

  it('computes word and character counts accurately', () => {
    expect(getOcrTextStats('')).toEqual({ words: 0, characters: 0 });
    expect(getOcrTextStats('   ')).toEqual({ words: 0, characters: 3 });
    expect(getOcrTextStats('Satu dua\ntiga empat')).toEqual({ words: 4, characters: 19 });
  });

  it('binarizes RGBA pixel array based on luminance threshold', () => {
    const pixels = new Uint8ClampedArray([200, 200, 200, 255, 50, 50, 50, 255]);
    binarizeImageData(pixels, 128);
    expect(Array.from(pixels)).toEqual([255, 255, 255, 255, 0, 0, 0, 255]);
  });

  it('builds safe .txt filenames from source image names', () => {
    expect(buildOcrTxtFilename('Invoice #2026.png')).toBe('Invoice-2026-ocr.txt');
    expect(buildOcrTxtFilename('')).toBe('extracted-text-ocr.txt');
  });
});
