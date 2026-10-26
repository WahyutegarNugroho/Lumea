import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import WordToPdf from './WordToPdf';
import {
  parseDocxToHtml,
  calculateDocumentStats,
  getPageDimensionsInMm,
  getMarginInMm
} from '../../lib/docxToPdf';
import { Document, Paragraph, TextRun, Table, TableRow, TableCell, Packer } from 'docx';

describe('Word to PDF - Parser & Document Engine', () => {
  it('parses real docx ArrayBuffer into clean HTML with tables and bold styles', async () => {
    const doc = new Document({
      sections: [{
        children: [
          new Paragraph({
            children: [
              new TextRun({ text: 'Lumea Document Title', bold: true }),
              new TextRun({ text: ' and normal subtitle.' })
            ]
          }),
          new Table({
            rows: [
              new TableRow({
                children: [
                  new TableCell({ children: [new Paragraph('Col A')] }),
                  new TableCell({ children: [new Paragraph('Col B')] })
                ]
              })
            ]
          })
        ]
      }]
    });

    const buffer = await Packer.toBuffer(doc);
    const arrayBuffer = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);

    const { html, messages } = await parseDocxToHtml(arrayBuffer);

    expect(html).toContain('Lumea Document Title');
    expect(html).toContain('<strong>');
    expect(html).toContain('<table>');
    expect(html).toContain('Col A');
    expect(Array.isArray(messages)).toBe(true);
  });

  it('calculates document stats accurately from HTML', () => {
    const sampleHtml = `
      <h1>Judul Laporan</h1>
      <p>Ini adalah paragraf pertama yang berisi delapan kata.</p>
      <p>Paragraf kedua berisi enam kata tambahan.</p>
      <table><tr><td>Sel 1</td><td>Sel 2</td></tr></table>
      <img src="data:image/png;base64,abc" alt="test" />
    `;

    const stats = calculateDocumentStats(sampleHtml);

    expect(stats.tableCount).toBe(1);
    expect(stats.imageCount).toBe(1);
    expect(stats.paragraphCount).toBe(2);
    expect(stats.wordCount).toBeGreaterThan(10);
    expect(stats.characterCount).toBeGreaterThan(50);
    expect(stats.estimatedPages).toBeGreaterThanOrEqual(1);
  });

  it('handles empty or malformed HTML in calculateDocumentStats gracefully', () => {
    const emptyStats = calculateDocumentStats('');
    expect(emptyStats.wordCount).toBe(0);
    expect(emptyStats.characterCount).toBe(0);
    expect(emptyStats.estimatedPages).toBe(1);

    const nullStats = calculateDocumentStats(null as unknown as string);
    expect(nullStats.wordCount).toBe(0);
    expect(nullStats.characterCount).toBe(0);
  });

  it('rejects legacy binary .doc (OLE2 format) with LEGACY_DOC_FORMAT error', async () => {
    // 0xD0, 0xCF, 0x11, 0xE0 is the OLE2 Compound Document header for Word 97-2003 .doc
    const legacyDocBytes = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    await expect(parseDocxToHtml(legacyDocBytes.buffer)).rejects.toThrow('LEGACY_DOC_FORMAT');
  });

  it('rejects corrupted or non-zip files with INVALID_DOCX_FILE error', async () => {
    const corruptedBytes = new Uint8Array([0x00, 0x01, 0x02, 0x03, 0x04]);
    await expect(parseDocxToHtml(corruptedBytes.buffer)).rejects.toThrow('INVALID_DOCX_FILE');
  });

  it('successfully extracts document content via dual-engine fallback on valid docx', async () => {
    const testDoc = new Document({
      sections: [{
        children: [
          new Paragraph({
            children: [
              new TextRun({ text: 'Dual Engine Test Paragraph', italics: true })
            ]
          })
        ]
      }]
    });
    const buffer = await Packer.toBuffer(testDoc);
    const arrayBuffer = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);

    const { html } = await parseDocxToHtml(arrayBuffer);
    expect(html).toContain('Dual Engine Test Paragraph');
  });
});

describe('Word to PDF - Page Dimensions & Margins', () => {
  it('returns correct physical dimensions for A4 portrait & landscape', () => {
    const a4Portrait = getPageDimensionsInMm('a4', 'portrait');
    expect(a4Portrait.width).toBeCloseTo(210, 1);
    expect(a4Portrait.height).toBeCloseTo(297, 1);

    const a4Landscape = getPageDimensionsInMm('a4', 'landscape');
    expect(a4Landscape.width).toBeCloseTo(297, 1);
    expect(a4Landscape.height).toBeCloseTo(210, 1);
  });

  it('returns correct physical dimensions for Letter and Legal formats', () => {
    const letterPortrait = getPageDimensionsInMm('letter', 'portrait');
    expect(letterPortrait.width).toBeCloseTo(215.9, 1);
    expect(letterPortrait.height).toBeCloseTo(279.4, 1);

    const legalPortrait = getPageDimensionsInMm('legal', 'portrait');
    expect(legalPortrait.width).toBeCloseTo(215.9, 1);
    expect(legalPortrait.height).toBeCloseTo(355.6, 1);
  });

  it('returns accurate margin distances in millimeters', () => {
    expect(getMarginInMm('normal')).toBeCloseTo(20.0, 1);
    expect(getMarginInMm('narrow')).toBeCloseTo(12.7, 1);
    expect(getMarginInMm('wide')).toBeCloseTo(31.8, 1);
  });
});

describe('WordToPdf Component SSR', () => {
  it('renders initial dropzone state without crashing (EN)', () => {
    const html = renderToString(<WordToPdf lang="en" />);
    expect(html).toContain('DOCX');
    expect(html).toContain('Safe &amp; Secure Engine');
    expect(html).toContain('Your Word document is processed entirely in your browser');
    expect(html).toContain('ilovepdf.com/word_to_pdf');
    expect(html).toContain('Have an older .doc file');
  });

  it('renders initial dropzone state without crashing (ID)', () => {
    const html = renderToString(<WordToPdf lang="id" />);
    expect(html).toContain('DOCX');
    expect(html).toContain('Pemrosesan Lokal');
    expect(html).toContain('Dokumen Word Anda diproses seutuhnya di peramban');
    expect(html).toContain('ilovepdf.com/word_to_pdf');
    expect(html).toContain('Punya berkas .doc lama');
  });

  it('renders initial dropzone state without crashing (ES)', () => {
    const html = renderToString(<WordToPdf lang="es" />);
    expect(html).toContain('DOCX');
    expect(html).toContain('Motor Seguro');
    expect(html).toContain('Su documento de Word se procesa');
    expect(html).toContain('ilovepdf.com/word_to_pdf');
  });
});
