import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';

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
  ];

  tools.forEach(({ name, Component }) => {
    it(`renders ${name} without crashing`, () => {
      const html = renderToString(<Component lang="en" />);
      expect(html).toBeDefined();
      expect(html.length).toBeGreaterThan(0);
    });
  });
});
