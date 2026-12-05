import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import WordToPdf from './WordToPdf';
import {
  parseDocxToHtml,
  calculateDocumentStats,
  getPageDimensionsInMm,
  getMarginInMm,
  fixRenderedDocxDom,
  normalizeDocxForFidelity,
  sanitizeDocxRenderedHtml,
  escapeHtmlText,
  printDocxVector,
  DOCX_FIDELITY_STYLES_CSS
} from '../../lib/docxToPdf';
import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate';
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
    const arrayBuffer = new Uint8Array(buffer).slice().buffer;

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
    const arrayBuffer = new Uint8Array(buffer).slice().buffer;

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
  it('renders initial state with iLovePDF external delegation without crashing (EN)', () => {
    const html = renderToString(<WordToPdf lang="en" />);
    expect(html).toContain('ilovepdf.com/word_to_pdf');
    expect(html).toContain('Open in iLovePDF');
    expect(html).toContain('.docx');
    expect(html).toContain('SSL');
  });

  it('renders initial state with iLovePDF external delegation without crashing (ID)', () => {
    const html = renderToString(<WordToPdf lang="id" />);
    expect(html).toContain('ilovepdf.com/word_to_pdf');
    expect(html).toContain('Buka di iLovePDF');
    expect(html).toContain('.docx');
    expect(html).toContain('SSL');
  });

  it('renders initial state with iLovePDF external delegation without crashing (ES)', () => {
    const html = renderToString(<WordToPdf lang="es" />);
    expect(html).toContain('ilovepdf.com/word_to_pdf');
    expect(html).toContain('.docx');
    expect(html).toContain('SSL');
  });

  it('correctly aligns full-page scanned documents and hides duplicate icons with fixRenderedDocxDom', () => {
    // Create a mock DOM container
    const container = document.createElement('div');
    container.innerHTML = `
      <section class="docx" style="width: 595.3pt; min-height: 841.9pt;">
        <article>
          <p style="margin-inline-start: 61.6pt;">
            <span>
              <div class="drawing-wrapper" style="position: relative; left: 12pt; top: 1.35pt; width: 0px; height: 0px;">
                <img id="small-logo" src="data:image/png;base64,123" style="width: 43.9pt; height: 43.34pt;" />
              </div>
              <div class="drawing-wrapper" style="position: relative; left: 12pt; top: 1.35pt; width: 0px; height: 0px;">
                <img id="full-scan" src="data:image/png;base64,456" style="width: 572.75pt; height: 837.6pt;" />
              </div>
            </span>
            <span>PROGRAM STUDI TEKNIK INFORMATIKA</span>
          </p>
        </article>
      </section>
      <section class="docx" style="width: 595.3pt; min-height: 841.9pt;">
        <article>
          <p>
            <img id="normal-logo" src="data:image/png;base64,789" style="width: 120pt; height: 120pt;" />
          </p>
        </article>
      </section>
    `;

    fixRenderedDocxDom(container);

    const fullScan = container.querySelector<HTMLImageElement>('#full-scan');
    const smallLogo = container.querySelector<HTMLImageElement>('#small-logo');
    const normalLogo = container.querySelector<HTMLImageElement>('#normal-logo');

    expect(fullScan).not.toBeNull();
    expect(fullScan?.style.position).toBe('absolute');
    expect(fullScan?.style.left).toBe('0px');
    expect(fullScan?.style.top).toBe('0px');
    expect(fullScan?.style.width).toBe('100%');
    expect(fullScan?.style.height).toBe('100%');
    expect(fullScan?.style.zIndex).toBe('10');

    // Duplicate small logo in same section is hidden
    expect(smallLogo?.style.display).toBe('none');

    // Normal logo in section 2 is untouched
    expect(normalLogo?.style.position).not.toBe('absolute');
    expect(normalLogo?.style.display).not.toBe('none');
  });
});

describe('Word to PDF - Fidelity Normalizer (Multilevel Numbering Bug Fix)', () => {
  it('increments parent start value when child level (ilvl=1) is used without parent (ilvl=0) to prevent 0.1 bug', async () => {
    // Simulate Word document where BAB I is plain text and headings start at ilvl="1" (numId="1")
    const mockFiles: Record<string, Uint8Array> = {
      '[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"></Types>'),
      'word/document.xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>BAB I PENDAHULUAN</w:t></w:r></w:p>
    <w:p>
      <w:pPr>
        <w:numPr><w:ilvl w:val="1"/><w:numId w:val="1"/></w:numPr>
      </w:pPr>
      <w:r><w:t>Latar Belakang</w:t></w:r>
    </w:p>
  </w:body>
</w:document>`),
      'word/numbering.xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:abstractNum w:abstractNumId="0">
    <w:lvl w:ilvl="0">
      <w:start w:val="1"/>
      <w:lvlText w:val="%1"/>
    </w:lvl>
    <w:lvl w:ilvl="1">
      <w:start w:val="1"/>
      <w:lvlText w:val="%1.%2"/>
    </w:lvl>
  </w:abstractNum>
  <w:num w:numId="1">
    <w:abstractNumId w:val="0"/>
  </w:num>
</w:numbering>`)
    };

    const zipBuffer = zipSync(mockFiles);
    const normalized = await normalizeDocxForFidelity(zipBuffer.buffer);
    const unzippedAfter = unzipSync(new Uint8Array(normalized));

    const numberingAfter = strFromU8(unzippedAfter['word/numbering.xml']);
    // Level 0 start must be incremented from 1 to 2 so docx-preview calculates (2 - 1) = 1 for the counter-reset
    expect(numberingAfter).toMatch(/<w:lvl\b[^>]*w:ilvl="0"[\s\S]*?<w:start\b[^>]*w:val="2"/);
    // Level 1 start must remain untouched
    expect(numberingAfter).toMatch(/<w:lvl\b[^>]*w:ilvl="1"[\s\S]*?<w:start\b[^>]*w:val="1"/);
  });

  it('keeps numbering untouched when parent level (ilvl=0) is present in the document', async () => {
    const mockFiles: Record<string, Uint8Array> = {
      '[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"></Types>'),
      'word/document.xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p>
      <w:pPr>
        <w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>
      </w:pPr>
      <w:r><w:t>BAB I PENDAHULUAN</w:t></w:r>
    </w:p>
    <w:p>
      <w:pPr>
        <w:numPr><w:ilvl w:val="1"/><w:numId w:val="1"/></w:numPr>
      </w:pPr>
      <w:r><w:t>Latar Belakang</w:t></w:r>
    </w:p>
  </w:body>
</w:document>`),
      'word/numbering.xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:abstractNum w:abstractNumId="0">
    <w:lvl w:ilvl="0">
      <w:start w:val="1"/>
      <w:lvlText w:val="%1"/>
    </w:lvl>
    <w:lvl w:ilvl="1">
      <w:start w:val="1"/>
      <w:lvlText w:val="%1.%2"/>
    </w:lvl>
  </w:abstractNum>
  <w:num w:numId="1">
    <w:abstractNumId w:val="0"/>
  </w:num>
</w:numbering>`)
    };

    const zipBuffer = zipSync(mockFiles);
    const normalized = await normalizeDocxForFidelity(zipBuffer.buffer);
    const unzippedAfter = unzipSync(new Uint8Array(normalized));

    const numberingAfter = strFromU8(unzippedAfter['word/numbering.xml']);
    expect(numberingAfter).toMatch(/<w:lvl\b[^>]*w:ilvl="0"[\s\S]*?<w:start\b[^>]*w:val="1"/);
  });
});

describe('Word to PDF - Fidelity Enhancements (Fonts, Tables, Justify)', () => {
  it('exports metric-compatible font declarations for Calibri, Times New Roman, Cambria, and Arial', () => {
    expect(DOCX_FIDELITY_STYLES_CSS).toContain('Times New Roman');
    expect(DOCX_FIDELITY_STYLES_CSS).toContain('Tinos');
    expect(DOCX_FIDELITY_STYLES_CSS).toContain('Liberation Serif');
    expect(DOCX_FIDELITY_STYLES_CSS).toContain('Calibri');
    expect(DOCX_FIDELITY_STYLES_CSS).toContain('Carlito');
    expect(DOCX_FIDELITY_STYLES_CSS).toContain('Cambria');
    expect(DOCX_FIDELITY_STYLES_CSS).toContain('Caladea');
    expect(DOCX_FIDELITY_STYLES_CSS).toContain('Arial');
    expect(DOCX_FIDELITY_STYLES_CSS).toContain('Arimo');
  });

  it('normalizes tables, cells, and paragraphs via fixRenderedDocxDom', () => {
    const container = document.createElement('div');
    container.innerHTML = `
      <section class="docx" style="width: 595.3pt; min-height: 841.9pt;">
        <article>
          <p id="justified-p" style="text-align: justify;">
            Paragraf teks yang rata kanan dan kiri dalam skripsi atau dokumen resmi.
          </p>
          <table id="test-table" style="width: 1200px;">
            <tr>
              <th id="test-th">Kolom 1</th>
              <td id="test-td">Data 1</td>
            </tr>
          </table>
        </article>
      </section>
    `;

    fixRenderedDocxDom(container);

    // Style tag injected
    const styleTag = container.querySelector('#lumea-docx-fidelity-styles');
    expect(styleTag).not.toBeNull();
    expect(styleTag?.textContent).toContain('DOCX_FIDELITY_STYLES_CSS'.replace(/DOCX_FIDELITY_STYLES_CSS/, 'Carlito'));

    // Table normalized to 100% max-width and collapse
    const table = container.querySelector<HTMLTableElement>('#test-table');
    expect(table?.style.maxWidth).toBe('100%');
    expect(table?.style.borderCollapse).toBe('collapse');
    expect(table?.style.boxSizing).toBe('border-box');

    // Cells have box-sizing and break-word
    const td = container.querySelector<HTMLTableCellElement>('#test-td');
    const th = container.querySelector<HTMLTableCellElement>('#test-th');
    expect(td?.style.boxSizing).toBe('border-box');
    expect(th?.style.boxSizing).toBe('border-box');

    // Paragraph has text-justify inter-word
    const p = container.querySelector<HTMLParagraphElement>('#justified-p');
    const textJustifyVal =
      p?.style.getPropertyValue('text-justify') ||
      (p?.style as (CSSStyleDeclaration & { textJustify?: string }) | undefined)?.textJustify;
    expect(textJustifyVal).toBe('inter-word');
    expect(p?.style.overflowWrap).toBe('break-word');
  });
});

describe('Word to PDF - LibreOffice WASM Integration', () => {
  it('checks WebAssembly & Worker capability check function', async () => {
    const { isLibreOfficeWasmSupported } = await import('../../lib/libreOfficeWasm');
    const supported = isLibreOfficeWasmSupported();
    expect(typeof supported).toBe('boolean');
  });

  it('renders Dropzone with support for both .docx and legacy .doc files', () => {
    const html = renderToString(React.createElement(WordToPdf, { lang: 'id' }));
    expect(html).toContain('.doc');
    expect(html).toContain('.docx');
  });

  it('normalizes VML roundrect, group, and combined imagedata+textbox shapes in normalizeDocxForFidelity', async () => {
    const mockFiles: Record<string, Uint8Array> = {
      '[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"></Types>'),
      'word/document.xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:v="urn:schemas-microsoft-com:vml">
  <w:body>
    <w:p>
      <w:r>
        <w:pict>
          <v:group id="grp1" style="margin-left:10pt;margin-top:20pt;width:200pt;height:100pt" coordorigin="0,0" coordsize="200,100">
            <v:roundrect id="rr1" style="left:10;top:15;width:80;height:30"/>
            <v:shape id="shp1" style="left:20;top:10;width:120;height:60">
              <v:imagedata r:id="rId5" o:title="actor"/>
              <v:textbox><w:txbxContent><w:p><w:r><w:t>Kepala Gudang</w:t></w:r></w:p></w:txbxContent></v:textbox>
            </v:shape>
          </v:group>
        </w:pict>
      </w:r>
    </w:p>
  </w:body>
</w:document>`)
    };

    const zipBuffer = zipSync(mockFiles);
    const normalized = await normalizeDocxForFidelity(zipBuffer.buffer);
    const unzippedAfter = unzipSync(new Uint8Array(normalized));
    const docAfter = strFromU8(unzippedAfter['word/document.xml']);

    expect(docAfter).not.toContain('<v:roundrect');
    expect(docAfter).not.toContain('<v:group');
    expect(docAfter).toContain('<v:rect id="rr1"');
    expect(docAfter).toContain('<v:imagedata r:id="rId5" o:title="actor"/>');
    expect(docAfter).toContain('stroked="f" filled="f"><v:textbox>');
    expect(docAfter).toContain('Kepala Gudang');
  });

  it('stabilizes 2-column journal paragraphs/tables and reserves height for VML SVG diagrams in fixRenderedDocxDom', () => {
    const container = document.createElement('div');
    container.innerHTML = `
      <section class="docx" style="width: 595.3pt; min-height: 841.9pt;">
        <article style="column-count: 2; column-gap: 28.8pt;">
          <p id="diagram-host">
            <svg style="position: absolute; margin-left: 10pt; margin-top: 15pt; width: 180pt; height: 120pt;">
              <foreignObject><p>Usecase Diagram</p></foreignObject>
            </svg>
          </p>
          <p id="neg-indent-p" style="margin-inline-end: -145pt; margin-right: -145pt;">
            Paragraf skenario kedua yang sebelumnya menabrak kolom kanan.
          </p>
          <table id="col-table" style="width: 320pt;">
            <colgroup>
              <col id="col-1" style="width: 80pt;" />
              <col id="col-2" style="width: 160pt;" />
              <col id="col-3" style="width: 80pt;" />
            </colgroup>
            <tr><td>1</td><td>Pengujian Login</td><td>Berhasil</td></tr>
          </table>
        </article>
      </section>
    `;

    fixRenderedDocxDom(container);

    const diagramHost = container.querySelector<HTMLParagraphElement>('#diagram-host');
    expect(diagramHost?.style.position).toBe('relative');
    expect(parseFloat(diagramHost?.style.minHeight || '0')).toBeGreaterThan(150);

    const negIndentP = container.querySelector<HTMLParagraphElement>('#neg-indent-p');
    expect(negIndentP?.style.marginInlineEnd).toBe('0px');
    expect(negIndentP?.style.marginRight).toBe('0px');

    const colTable = container.querySelector<HTMLTableElement>('#col-table');
    expect(colTable?.style.width).toBe('100%');
    expect(colTable?.style.tableLayout).toBe('fixed');

    const col1 = container.querySelector<HTMLTableColElement>('#col-1');
    const col2 = container.querySelector<HTMLTableColElement>('#col-2');
    expect(col1?.style.width).toBe('25%');
    expect(col2?.style.width).toBe('50%');
  });

  it('merges orphan image-only sections into their matching Gambar captions and preserves 2D diagram coordinates across innerHTML serialization', () => {
    const container = document.createElement('div');
    container.innerHTML = `
      <section id="orphan-sec" class="docx" style="width: 595.3pt; min-height: 841.9pt;">
        <article style="column-count: 2;">
          <p id="orphan-p"></p>
        </article>
      </section>
      <section id="target-sec" class="docx" style="width: 595.3pt; min-height: 841.9pt;">
        <article style="column-count: 2;">
          <p id="caption-14">Gambar 14 Halaman Buat Pengaduan</p>
          <p id="diagram-2d"><span>Start</span><span>Selesai</span></p>
          <p id="class-neg-p" class="docx_bodytext">pada skenario kedua dengan diaktifkannya rate limiting</p>
        </article>
      </section>
    `;

    // Simulate docx-preview runtime DOM construction (appendChild of 0x0 <div> inside <p>)
    const orphanP = container.querySelector('#orphan-p')!;
    const orphanWrap = document.createElement('div');
    orphanWrap.setAttribute('style', 'width: 0px; height: 0px; position: relative; left: 40pt; top: 50pt;');
    const orphanImg = document.createElement('img');
    orphanImg.id = 'orphan-img-14';
    orphanImg.src = 'data:image/png;base64,abc';
    orphanImg.setAttribute('style', 'width: 180pt; height: 140pt;');
    orphanWrap.appendChild(orphanImg);
    orphanP.appendChild(orphanWrap);

    const diagram2dP = container.querySelector('#diagram-2d')!;
    const box1 = document.createElement('div');
    box1.id = 'box-1';
    box1.setAttribute('style', 'width: 0px; height: 0px; position: relative; left: 25pt; top: 10pt;');
    const img1 = document.createElement('img');
    img1.src = 'data:image/png;base64,box1';
    img1.setAttribute('style', 'width: 65pt; height: 28pt;');
    box1.appendChild(img1);

    const box2 = document.createElement('div');
    box2.id = 'box-2';
    box2.setAttribute('style', 'width: 0px; height: 0px; position: relative; left: 25pt; top: 90pt;');
    const img2 = document.createElement('img');
    img2.src = 'data:image/png;base64,box2';
    img2.setAttribute('style', 'width: 65pt; height: 28pt;');
    box2.appendChild(img2);

    diagram2dP.appendChild(box1);
    diagram2dP.appendChild(box2);

    fixRenderedDocxDom(container);

    // Simulate printDocxVector innerHTML serialization to ensure <p> never auto-closes and ejects diagram shapes
    const serialized = document.createElement('div');
    serialized.innerHTML = container.innerHTML;

    // Orphan section removed and image moved directly before Gambar 14 caption
    expect(serialized.querySelector('#orphan-sec')).toBeNull();
    const caption14 = serialized.querySelector('#caption-14');
    const prevP = caption14?.previousElementSibling as HTMLElement | null;
    expect(prevP?.querySelector('#orphan-img-14')).not.toBeNull();

    // 2D diagram boxes remain inside #diagram-2d and preserve their exact 0x0 relative wrapper coordinates
    const diagram2d = serialized.querySelector<HTMLElement>('#diagram-2d');
    const sBox1 = diagram2d?.querySelector<HTMLElement>('#box-1');
    const sBox2 = diagram2d?.querySelector<HTMLElement>('#box-2');
    expect(sBox1).not.toBeNull();
    expect(sBox2).not.toBeNull();
    expect(sBox1?.style.position).toBe('relative');
    expect(sBox1?.style.left).toBe('25pt');
    expect(sBox2?.style.top).toBe('90pt');
    expect(parseFloat(diagram2d?.style.minHeight || '0')).toBeGreaterThan(140);

    // Class-based negative right margin paragraph in 2-column article is clamped unconditionally
    const classNegP = serialized.querySelector<HTMLElement>('#class-neg-p');
    expect(classNegP?.style.marginInlineEnd).toBe('0px');
    expect(classNegP?.style.marginRight).toBe('0px');
  });

  it('renders VML custom paths (path="m...l...xe"), column breaks, continuous sections, table indents, and sequential footers', async () => {
    const mockFiles: Record<string, Uint8Array> = {
      '[Content_Types].xml': strToU8(
        '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"></Types>'
      ),
      'word/document.xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    <w:p>
      <w:pPr>
        <w:rPr><w:sz w:val="6"/></w:rPr>
        <w:sectPr>
          <w:footerReference w:type="default" r:id="rId8"/>
          <w:pgSz w:w="11910" w:h="16850"/>
        </w:sectPr>
      </w:pPr>
      <w:r>
        <w:pict>
          <v:group id="g1" style="margin-left:10pt;margin-top:10pt;width:100pt;height:50pt;mso-position-horizontal-relative:page" coordorigin="0,0" coordsize="100,50">
            <v:shape id="arrow1" style="left:0;top:0;width:100;height:50" coordorigin="0,0" coordsize="100,50" path="m0,0l100,50xe" filled="false" strokecolor="#000000" strokeweight="1pt"/>
          </v:group>
        </w:pict>
      </w:r>
    </w:p>
    <w:tbl>
      <w:tblPr><w:tblInd w:w="5331" w:type="dxa"/></w:tblPr>
      <w:tr><w:tc><w:p><w:r><w:t>Admin</w:t></w:r></w:p></w:tc></w:tr>
    </w:tbl>
    <w:p>
      <w:pPr>
        <w:sectPr>
          <w:type w:val="continuous"/>
          <w:cols w:num="2"/>
        </w:sectPr>
      </w:pPr>
      <w:r><w:t>Kolom Kiri</w:t></w:r>
    </w:p>
    <w:p>
      <w:r><w:br w:type="column"/></w:r>
      <w:r><w:t>Kolom Kanan</w:t></w:r>
    </w:p>
  </w:body>
</w:document>`),
      'word/footer2.xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p><w:r><w:txbxContent><w:p><w:pPr><w:jc w:val="left"/></w:pPr><w:r><w:t>439</w:t></w:r><w:r><w:t> | Jurnal ESIT</w:t></w:r></w:p></w:txbxContent></w:r></w:p>
</w:ftr>`)
    };

    const zipBuffer = zipSync(mockFiles);
    const normalized = await normalizeDocxForFidelity(zipBuffer.buffer);
    const unzippedAfter = unzipSync(new Uint8Array(normalized));
    const docAfter = strFromU8(unzippedAfter['word/document.xml']);
    const ftrAfter = strFromU8(unzippedAfter['word/footer2.xml']);

    // VML path encoded into --vml-d custom property
    expect(docAfter).toContain('--vml-d:M 0 0 L 100 50 Z');
    // Table indent normalized to w:left="5331"
    expect(docAfter).toContain('<w:tblInd w:left="5331"');
    // Paragraph rPr sz hoisted to direct child of pPr
    expect(docAfter).toContain('<w:sz w:val="6"/></w:pPr>');
    // Column break converted to bookmark marker
    expect(docAfter).toContain('lumea_col_break_1');
    // Continuous section marked with lumea_cont_sect_1 and inherited footerReference
    expect(docAfter).toContain('lumea_cont_sect_1');
    expect(ftrAfter).toContain('439 | Jurnal ESIT');

    const domContainer = document.createElement('div');
    domContainer.innerHTML = `
      <section class="docx" style="width: 595.5pt; min-height: 842.5pt; padding-left: 78pt; padding-top: 72pt;">
        <article style="column-count: 1;">
          <p>Bagian Atas 1 Kolom</p>
        </article>
        <footer><p><span>439 | Jurnal ESIT</span></p></footer>
      </section>
      <section class="docx" style="width: 595.5pt; min-height: 842.5pt; padding-left: 78pt; padding-top: 72pt;">
        <article style="column-count: 2; column-gap: 28.8pt;">
          <p id="vml-host">
            <svg style="position: absolute; margin-left: 10pt; margin-top: 10pt; width: 100pt; height: 50pt; --vml-d: M 0 0 L 100 50 Z; --vml-vb: 0 0 100 50; --vml-fill: none; --vml-stroke: #000000; --vml-sw: 1pt;"></svg>
          </p>
          <p><a id="lumea_col_break_1"></a><span>Kolom Kanan</span><a id="lumea_cont_sect_1"></a></p>
        </article>
        <footer><p><span>439 | Jurnal ESIT</span></p></footer>
      </section>
      <section class="docx" style="width: 595.5pt; min-height: 842.5pt; padding-left: 78pt; padding-top: 72pt;">
        <article style="column-count: 1;">
          <p>Halaman Berikutnya</p>
        </article>
        <footer><p><span>439 | Jurnal ESIT</span></p></footer>
      </section>
    `;

    fixRenderedDocxDom(domContainer);

    const mergedSections = domContainer.querySelectorAll('section.docx');
    expect(mergedSections.length).toBe(2);
    expect(domContainer.querySelector('path.lumea-vml-path')?.getAttribute('d')).toBe('M 0 0 L 100 50 Z');
    expect(domContainer.querySelectorAll('.lumea-grid-cols').length).toBe(1);
    expect(domContainer.querySelectorAll('.lumea-docx-col').length).toBe(2);
    const footers = Array.from(domContainer.querySelectorAll('footer')).map((f) => f.textContent?.trim());
    expect(footers).toEqual(['439 | Jurnal ESIT', '440 | Jurnal ESIT']);
  });

  it('sanitizes docx HTML output and sandboxes printDocxVector iframe against active markup', () => {
    const dirtyHtml = `
      <style>.docx-wrapper { color: #111; } @import url('https://evil.example/a.css');</style>
      <section class="docx">
        <svg><foreignObject><div onclick="window.__xss=1">Safe text</div></foreignObject></svg>
        <img src="data:image/png;base64,iVBORw0KGgo=" onerror="window.__xss=2" />
        <a href="javascript:void(0)">Link</a>
        <script>window.__xss = 3;</script>
      </section>
    `;

    const cleaned = sanitizeDocxRenderedHtml(dirtyHtml);
    expect(cleaned).not.toContain('<script');
    expect(cleaned).not.toContain('onclick');
    expect(cleaned).not.toContain('onerror');
    expect(cleaned).not.toContain('javascript:');
    expect(cleaned).not.toContain('@import');
    expect(cleaned).toContain('<style>');
    expect(cleaned).toContain('<section class="docx">');
    expect(cleaned).toContain('data:image/png;base64,iVBORw0KGgo=');
    expect(cleaned).toContain('Safe text');

    const escaped = escapeHtmlText('Doc "</title><script>');
    expect(escaped).toBe('Doc &quot;&lt;/title&gt;&lt;script&gt;');

    const container = document.createElement('div');
    container.innerHTML = dirtyHtml;
    printDocxVector(container, 'My</title><script>test');

    const iframe = document.body.querySelector('iframe');
    expect(iframe).not.toBeNull();
    expect(iframe?.getAttribute('sandbox')).toBe('allow-modals allow-same-origin');
    const iframeDoc = iframe?.contentWindow?.document;
    expect(iframeDoc?.title).toBe('My</title><script>test');
    expect(iframeDoc?.body.querySelector('script')).toBeNull();
    expect(iframeDoc?.body.innerHTML).not.toContain('onerror');
    expect(iframeDoc?.body.innerHTML).not.toContain('javascript:');
    iframe?.remove();
  });

  it('rejects docx archives with excessive zip entries to guard against archive bombs', async () => {
    const manyEntries: Record<string, Uint8Array> = {};
    for (let i = 0; i < 2005; i++) {
      manyEntries[`word/e${i}.txt`] = strToU8('x');
    }
    const zipBuffer = zipSync(manyEntries);
    await expect(normalizeDocxForFidelity(zipBuffer.buffer)).rejects.toThrow('INVALID_DOCX_FILE');
  });
});



