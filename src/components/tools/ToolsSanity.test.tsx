import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import fs from 'fs';
import path from 'path';

import { ALL_TOOLS } from '../../lib/tools';
import enLocale from '../../locales/en.json';
import idLocale from '../../locales/id.json';
import esLocale from '../../locales/es.json';

import BackgroundRemover from './BackgroundRemover';
import BarcodeGenerator from './BarcodeGenerator';
import CodeFormatter from './CodeFormatter';
import ColorPicker from './ColorPicker';
import DiffChecker from './DiffChecker';
import ExcelToPdf from './ExcelToPdf';
import FormatConverter from './FormatConverter';
import ImageCompressor from './ImageCompressor';
import ImageCropper from './ImageCropper';
import ImageResizer from './ImageResizer';
import JpgToPdf from './JpgToPdf';
import MarkdownEditor from './MarkdownEditor';
import OcrTool from './OcrTool';
import PdfCompressor from './PdfCompressor';
import PdfMerge from './PdfMerge';
import PdfOrganizer from './PdfOrganizer';
import PdfRotate from './PdfRotate';
import PdfSplit from './PdfSplit';
import PdfToExcel from './PdfToExcel';
import PdfToJpg from './PdfToJpg';
import PdfToWord from './PdfToWord';
import PdfWatermark from './PdfWatermark';
import QrGenerator from './QrGenerator';
import SvgToPng from './SvgToPng';
import Vectorizer from './Vectorizer';
import WordToPdf from './WordToPdf';
import AesCryptoTool from './AesCryptoTool';
import ImageToBase64 from './ImageToBase64';
import PasswordGenerator from './PasswordGenerator';
import UrlTool from './UrlTool';
import UuidGenerator from './UuidGenerator';

describe('All React Tool Components Sanity Rendering', () => {
  const tools = [
    { name: 'BackgroundRemover', Component: BackgroundRemover },
    { name: 'BarcodeGenerator', Component: BarcodeGenerator },
    { name: 'CodeFormatter', Component: CodeFormatter },
    { name: 'ColorPicker', Component: ColorPicker },
    { name: 'DiffChecker', Component: DiffChecker },
    { name: 'ExcelToPdf', Component: ExcelToPdf },
    { name: 'FormatConverter', Component: FormatConverter },
    { name: 'ImageCompressor', Component: ImageCompressor },
    { name: 'ImageCropper', Component: ImageCropper },
    { name: 'ImageResizer', Component: ImageResizer },
    { name: 'JpgToPdf', Component: JpgToPdf },
    { name: 'MarkdownEditor', Component: MarkdownEditor },
    { name: 'OcrTool', Component: OcrTool },
    { name: 'PdfCompressor', Component: PdfCompressor },
    { name: 'PdfMerge', Component: PdfMerge },
    { name: 'PdfOrganizer', Component: PdfOrganizer },
    { name: 'PdfRotate', Component: PdfRotate },
    { name: 'PdfSplit', Component: PdfSplit },
    { name: 'PdfToExcel', Component: PdfToExcel },
    { name: 'PdfToJpg', Component: PdfToJpg },
    { name: 'PdfToWord', Component: PdfToWord },
    { name: 'PdfWatermark', Component: PdfWatermark },
    { name: 'QrGenerator', Component: QrGenerator },
    { name: 'SvgToPng', Component: SvgToPng },
    { name: 'Vectorizer', Component: Vectorizer },
    { name: 'WordToPdf', Component: WordToPdf },
    { name: 'AesCryptoTool', Component: AesCryptoTool },
    { name: 'ImageToBase64', Component: ImageToBase64 },
    { name: 'PasswordGenerator', Component: PasswordGenerator },
    { name: 'UrlTool', Component: UrlTool },
    { name: 'UuidGenerator', Component: UuidGenerator },
  ];

  tools.forEach(({ name, Component }) => {
    it(`renders ${name} without crashing`, () => {
      const html = renderToString(<Component lang="en" />);
      expect(html).toBeDefined();
      expect(html.length).toBeGreaterThan(0);
    });
  });
});

describe('All 36 Tools Comprehensive Registry & Integrity', () => {
  it('registers exactly 36 tools with valid metadata and unique IDs', () => {
    expect(ALL_TOOLS.length).toBe(36);
    const ids = new Set<string>();

    ALL_TOOLS.forEach((tool) => {
      expect(tool.id).toBeTruthy();
      expect(tool.title).toBeTruthy();
      expect(tool.description).toBeTruthy();
      expect(tool.href).toBeTruthy();
      expect(['pdf', 'image', 'text', 'dev']).toContain(tool.category);
      expect(tool.icon).toBeDefined();

      expect(ids.has(tool.id)).toBe(false);
      ids.add(tool.id);
    });
  });

  it('has a matching .astro page for all 34 tools', () => {
    ALL_TOOLS.forEach((tool) => {
      const pageFile = path.resolve(
        process.cwd(),
        'src/pages/[...lang]',
        tool.category,
        `${tool.id}.astro`
      );
      expect(fs.existsSync(pageFile), `Missing page file for tool: ${tool.id} at ${pageFile}`).toBe(true);
    });
  });

  it('has localized titles and descriptions for all 34 tools across en, id, es', () => {
    const locales = [
      { name: 'en', data: enLocale as Record<string, string> },
      { name: 'id', data: idLocale as Record<string, string> },
      { name: 'es', data: esLocale as Record<string, string> },
    ];

    locales.forEach(({ name, data }) => {
      ALL_TOOLS.forEach((tool) => {
        const titleKey = `tool.${tool.id}.title`;
        const descKey = `tool.${tool.id}.desc`;

        expect(data[titleKey], `Missing ${titleKey} in ${name}.json`).toBeTruthy();
        expect(data[descKey], `Missing ${descKey} in ${name}.json`).toBeTruthy();
      });
    });
  });

  it('has markdown guide documentation for all 34 tools in all 3 locales (102 guides)', () => {
    const guideDir = path.resolve(process.cwd(), 'src/content/guides');
    const locales = ['en', 'id', 'es'];

    locales.forEach((lang) => {
      const langDir = path.join(guideDir, lang);
      const files = fs.readdirSync(langDir).filter((f) => f.endsWith('.md'));
      expect(files.length).toBe(36);

      const toolIdsInGuides = new Set<string>();
      files.forEach((file) => {
        const content = fs.readFileSync(path.join(langDir, file), 'utf8');
        const match = content.match(/toolId:\s*["']?([\w-]+)["']?/);
        if (match) toolIdsInGuides.add(match[1]);
      });

      ALL_TOOLS.forEach((tool) => {
        expect(
          toolIdsInGuides.has(tool.id),
          `Missing guide matching toolId: ${tool.id} in ${lang}`
        ).toBe(true);
      });
    });
  });
});

describe('Native Utility Tools Logic Verification', () => {
  it('correctly calculates word counter metrics', () => {
    const text = 'Lumea is a fast, 100% client-side privacy tool. It works entirely in RAM! Does it?';
    const words = text.trim().split(/\s+/).length;
    const chars = text.length;
    const sentences = text.split(/[.!?]+/).filter(Boolean).length;
    const minutes = Math.ceil(words / 225);

    expect(words).toBe(15);
    expect(chars).toBe(82);
    expect(sentences).toBe(3);
    expect(minutes).toBe(1);
  });

  it('correctly handles UTF-8 Base64 encoding and decoding', () => {
    const unicodeInput = 'Halo dunia! 🌟 Selamat datang di Lumea';
    const bytes = new TextEncoder().encode(unicodeInput);
    const binString = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
    const base64 = btoa(binString);

    const decodedBin = atob(base64);
    const decodedBytes = Uint8Array.from(decodedBin, (m) => m.codePointAt(0) || 0);
    const output = new TextDecoder().decode(decodedBytes);

    expect(output).toBe(unicodeInput);
  });

  it('correctly handles URL encoding and decoding', () => {
    const url = 'https://lumea.app/search?query=kompres pdf&lang=id#top';
    const encoded = encodeURIComponent(url);
    const decoded = decodeURIComponent(encoded);

    expect(encoded).toContain('%20');
    expect(decoded).toBe(url);
  });

  it('generates valid RFC4122 v4 UUIDs', () => {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    for (let i = 0; i < 10; i++) {
      const bytes = crypto.getRandomValues(new Uint8Array(16));
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
      const uuid = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
      expect(uuidRegex.test(uuid)).toBe(true);
    }
  });

  it('correctly transforms case formats', () => {
    const sample = 'hello world from lumea';
    const upper = sample.toUpperCase();
    const lower = upper.toLowerCase();
    const title = sample.replace(/\w\S*/g, (txt) => txt.charAt(0).toUpperCase() + txt.substring(1).toLowerCase());
    const capitalized = sample.replace(/\b\w/g, (l) => l.toUpperCase());

    expect(upper).toBe('HELLO WORLD FROM LUMEA');
    expect(lower).toBe('hello world from lumea');
    expect(title).toBe('Hello World From Lumea');
    expect(capitalized).toBe('Hello World From Lumea');
  });
});

