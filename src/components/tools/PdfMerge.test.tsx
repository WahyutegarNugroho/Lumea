import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import PdfMerge, { parsePageRange } from './PdfMerge';

describe('PdfMerge Utility - parsePageRange', () => {
  it('returns all pages when range is empty or "all"', () => {
    expect(parsePageRange('', 5)).toEqual([0, 1, 2, 3, 4]);
    expect(parsePageRange('all', 3)).toEqual([0, 1, 2]);
    expect(parsePageRange('ALL', 4)).toEqual([0, 1, 2, 3]);
  });

  it('correctly parses single pages (converted to 0-indexed)', () => {
    expect(parsePageRange('1', 5)).toEqual([0]);
    expect(parsePageRange('3', 5)).toEqual([2]);
  });

  it('correctly parses page ranges', () => {
    expect(parsePageRange('1-3', 5)).toEqual([0, 1, 2]);
    expect(parsePageRange('2-4', 5)).toEqual([1, 2, 3]);
  });

  it('correctly parses comma-separated mixed tokens', () => {
    expect(parsePageRange('1-2, 4, 6', 10)).toEqual([0, 1, 3, 5]);
    expect(parsePageRange('1; 3; 5', 5)).toEqual([0, 2, 4]);
  });

  it('clamps to valid page bounds and ignores invalid entries', () => {
    expect(parsePageRange('0-10', 4)).toEqual([0, 1, 2, 3]);
    expect(parsePageRange('99', 5)).toEqual([]);
    expect(parsePageRange('abc-def, 2', 5)).toEqual([1]);
    expect(parsePageRange('5-2', 5)).toEqual([]);
  });
});

describe('PdfMerge Component', () => {
  it('renders initial dropzone state without crashing', () => {
    const html = renderToString(<PdfMerge lang="en" />);
    expect(html).toContain('Click or drag files to upload');
    expect(html).toContain('application/pdf');
    expect(html).toContain('Safe &amp; Secure Engine');
  });

  it('renders correctly with Indonesian locale', () => {
    const html = renderToString(<PdfMerge lang="id" />);
    expect(html).toContain('application/pdf');
  });

  it('renders correctly with Spanish locale', () => {
    const html = renderToString(<PdfMerge lang="es" />);
    expect(html).toContain('application/pdf');
  });
});
