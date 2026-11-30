import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import PdfToJpg from './PdfToJpg';
import { dataUrlToUint8Array } from '../../lib/pdfUtils';

describe('PdfToJpg - dataUrlToUint8Array helper', () => {
  it('converts base64 DataURL with prefix into correct Uint8Array', () => {
    // "Hello World" in base64 is "SGVsbG8gV29ybGQ="
    const dataUrl = 'data:image/jpeg;base64,SGVsbG8gV29ybGQ=';
    const bytes = dataUrlToUint8Array(dataUrl);

    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(bytes.length).toBe(11);
    const decoded = new TextDecoder().decode(bytes);
    expect(decoded).toBe('Hello World');
  });

  it('converts raw base64 string without prefix into correct Uint8Array', () => {
    const rawBase64 = 'SGVsbG8gV29ybGQ=';
    const bytes = dataUrlToUint8Array(rawBase64);

    expect(bytes).toBeInstanceOf(Uint8Array);
    const decoded = new TextDecoder().decode(bytes);
    expect(decoded).toBe('Hello World');
  });

  it('handles empty input cleanly', () => {
    const bytes = dataUrlToUint8Array('data:image/jpeg;base64,');
    expect(bytes.length).toBe(0);
  });
});

describe('PdfToJpg Component', () => {
  it('renders initial dropzone state without crashing in English', () => {
    const html = renderToString(<PdfToJpg lang="en" />);
    expect(html).toBeDefined();
    expect(html).toContain('application/pdf');
    expect(html).toContain('PDF');
  });

  it('renders correctly with Indonesian locale', () => {
    const html = renderToString(<PdfToJpg lang="id" />);
    expect(html).toBeDefined();
    expect(html).toContain('application/pdf');
  });

  it('renders correctly with Spanish locale', () => {
    const html = renderToString(<PdfToJpg lang="es" />);
    expect(html).toBeDefined();
    expect(html).toContain('application/pdf');
  });
});
