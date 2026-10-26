import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import PdfRotate, { 
  calculateEffectiveRotation, 
  isPageLandscape, 
  countModifiedPages,
  type PageRotateItem 
} from './PdfRotate';

describe('PdfRotate Pure Utilities', () => {
  describe('calculateEffectiveRotation', () => {
    it('calculates clockwise rotation correctly', () => {
      expect(calculateEffectiveRotation(0, 90)).toBe(90);
      expect(calculateEffectiveRotation(90, 90)).toBe(180);
      expect(calculateEffectiveRotation(270, 90)).toBe(0);
    });

    it('handles negative / counter-clockwise rotations correctly', () => {
      expect(calculateEffectiveRotation(0, -90)).toBe(270);
      expect(calculateEffectiveRotation(90, -90)).toBe(0);
      expect(calculateEffectiveRotation(0, -180)).toBe(180);
    });
  });

  describe('isPageLandscape', () => {
    it('detects unrotated landscape and portrait dimensions', () => {
      expect(isPageLandscape(800, 600, 0)).toBe(true);
      expect(isPageLandscape(600, 800, 0)).toBe(false);
    });

    it('inverts dimension orientation when rotated by 90 or 270 degrees', () => {
      // Originally portrait, rotated 90deg becomes landscape
      expect(isPageLandscape(600, 800, 90)).toBe(true);
      expect(isPageLandscape(600, 800, 270)).toBe(true);
      // Originally landscape, rotated 90deg becomes portrait
      expect(isPageLandscape(800, 600, 90)).toBe(false);
    });
  });

  describe('countModifiedPages', () => {
    it('counts only pages where addedRotation is non-zero', () => {
      const pages: PageRotateItem[] = [
        { pageNumber: 1, originalRotation: 0, addedRotation: 90, width: 600, height: 800, isLandscape: false, dataUrl: '' },
        { pageNumber: 2, originalRotation: 0, addedRotation: 0, width: 600, height: 800, isLandscape: false, dataUrl: '' },
        { pageNumber: 3, originalRotation: 90, addedRotation: 180, width: 800, height: 600, isLandscape: true, dataUrl: '' },
        { pageNumber: 4, originalRotation: 0, addedRotation: 360, width: 600, height: 800, isLandscape: false, dataUrl: '' }
      ];

      expect(countModifiedPages(pages)).toBe(2);
    });
  });
});

describe('PdfRotate Component SSR', () => {
  it('renders initial dropzone state without crashing (EN)', () => {
    const html = renderToString(<PdfRotate lang="en" />);
    expect(html).toContain('Click or drag files to upload');
    expect(html).toContain('application/pdf');
    expect(html).toContain('Safe &amp; Secure Engine');
  });

  it('renders initial dropzone state without crashing (ID)', () => {
    const html = renderToString(<PdfRotate lang="id" />);
    expect(html).toContain('application/pdf');
  });

  it('renders initial dropzone state without crashing (ES)', () => {
    const html = renderToString(<PdfRotate lang="es" />);
    expect(html).toContain('application/pdf');
  });
});
