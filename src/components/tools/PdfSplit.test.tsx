import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import PdfSplit, { 
  normalizeRanges, 
  getRangePartForPage, 
  calculateSplitPlan 
} from './PdfSplit';

describe('PdfSplit Pure Utilities', () => {
  describe('normalizeRanges', () => {
    it('clamps range bounds between 1 and maxPages', () => {
      const input = [
        { from: -2, to: 5 },
        { from: 6, to: 100 }
      ];
      const result = normalizeRanges(input, 10);
      expect(result).toEqual([
        { from: 1, to: 5 },
        { from: 6, to: 10 }
      ]);
    });

    it('filters out invalid ranges where from > to', () => {
      const input = [
        { from: 8, to: 3 },
        { from: 1, to: 4 }
      ];
      const result = normalizeRanges(input, 10);
      expect(result).toEqual([
        { from: 1, to: 4 }
      ]);
    });

    it('returns empty array when maxPages is zero or negative', () => {
      expect(normalizeRanges([{ from: 1, to: 5 }], 0)).toEqual([]);
    });
  });

  describe('getRangePartForPage', () => {
    const ranges = [
      { from: 1, to: 3 },
      { from: 4, to: 6 }
    ];

    it('returns 1-based part index for page in range', () => {
      expect(getRangePartForPage(2, ranges)).toBe(1);
      expect(getRangePartForPage(5, ranges)).toBe(2);
    });

    it('returns null for page not in any range', () => {
      expect(getRangePartForPage(7, ranges)).toBeNull();
      expect(getRangePartForPage(0, ranges)).toBeNull();
    });
  });

  describe('calculateSplitPlan', () => {
    it('plans correctly for "all" mode', () => {
      const plan = calculateSplitPlan('all', [], [], 8, 'single');
      expect(plan.fileCount).toBe(8);
      expect(plan.pagesIncluded).toBe(8);
      expect(plan.isZip).toBe(true);
    });

    it('plans correctly for single-page "all" mode', () => {
      const plan = calculateSplitPlan('all', [], [], 1, 'single');
      expect(plan.fileCount).toBe(1);
      expect(plan.isZip).toBe(false);
    });

    it('plans correctly for "extract" mode with single combined PDF', () => {
      const plan = calculateSplitPlan('extract', [], [1, 3, 5], 10, 'single');
      expect(plan.fileCount).toBe(1);
      expect(plan.pagesIncluded).toBe(3);
      expect(plan.isZip).toBe(false);
    });

    it('plans correctly for "extract" mode with multiple individual PDFs', () => {
      const plan = calculateSplitPlan('extract', [], [1, 3, 5], 10, 'multiple');
      expect(plan.fileCount).toBe(3);
      expect(plan.pagesIncluded).toBe(3);
      expect(plan.isZip).toBe(true);
    });

    it('plans correctly for "ranges" mode', () => {
      const ranges = [{ from: 1, to: 3 }, { from: 5, to: 7 }];
      const plan = calculateSplitPlan('ranges', ranges, [], 10, 'single');
      expect(plan.fileCount).toBe(2);
      expect(plan.pagesIncluded).toBe(6);
      expect(plan.isZip).toBe(true);
    });
  });
});

describe('PdfSplit Component SSR', () => {
  it('renders initial dropzone state without crashing (EN)', () => {
    const html = renderToString(<PdfSplit lang="en" />);
    expect(html).toContain('Click or drag files to upload');
    expect(html).toContain('application/pdf');
    expect(html).toContain('Safe &amp; Secure Engine');
  });

  it('renders initial dropzone state without crashing (ID)', () => {
    const html = renderToString(<PdfSplit lang="id" />);
    expect(html).toContain('application/pdf');
  });

  it('renders initial dropzone state without crashing (ES)', () => {
    const html = renderToString(<PdfSplit lang="es" />);
    expect(html).toContain('application/pdf');
  });
});
