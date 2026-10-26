import mammoth from 'mammoth';
import DOMPurify from 'dompurify';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';
import { toJpeg, toCanvas } from 'html-to-image';

export type PageFormat = 'a4' | 'letter' | 'legal';
export type PageOrientation = 'portrait' | 'landscape';
export type PageMargin = 'normal' | 'narrow' | 'wide';
export type FontFamily = 'sans' | 'serif' | 'mono';
export type FontSizeScale = 'compact' | 'normal' | 'large';

export interface DocumentStats {
  wordCount: number;
  characterCount: number;
  paragraphCount: number;
  tableCount: number;
  imageCount: number;
  estimatedPages: number;
}

export interface ConversionOptions {
  format: PageFormat;
  orientation: PageOrientation;
  margin: PageMargin;
  fontFamily: FontFamily;
  fontSizeScale: FontSizeScale;
  includePageNumbers: boolean;
}

export const DEFAULT_CONVERSION_OPTIONS: ConversionOptions = {
  format: 'a4',
  orientation: 'portrait',
  margin: 'normal',
  fontFamily: 'sans',
  fontSizeScale: 'normal',
  includePageNumbers: true
};

/**
 * Fallback parser using fflate and native DOMParser to parse word/document.xml directly.
 * Handles headings, paragraphs, bold/italic/underline/strike runs, tables, and embedded images.
 */
async function parseDocxViaOoxmlFallback(arrayBuffer: ArrayBuffer): Promise<{ html: string; messages: string[] }> {
  const { unzipSync, strFromU8 } = await import('fflate');
  const u8 = new Uint8Array(arrayBuffer);
  const unzipped = unzipSync(u8);

  let docXmlEntry = unzipped['word/document.xml'];
  if (!docXmlEntry) {
    const key = Object.keys(unzipped).find(k => k.endsWith('document.xml'));
    if (key) docXmlEntry = unzipped[key];
  }

  if (!docXmlEntry) {
    throw new Error('INVALID_DOCX_FILE');
  }

  const xmlText = strFromU8(docXmlEntry);

  // Parse image relationships if present
  const relsEntry = unzipped['word/_rels/document.xml.rels'];
  const imageMap: Record<string, string> = {};

  if (relsEntry) {
    try {
      const relsText = strFromU8(relsEntry);
      const relMatches = relsText.matchAll(/<Relationship[^>]*Id="([^"]+)"[^>]*Target="([^"]+)"/g);
      for (const m of relMatches) {
        const rId = m[1];
        let target = m[2];
        if (!target.startsWith('word/')) {
          target = 'word/' + target.replace(/^\.\.\//, '').replace(/^\//, '');
        }
        const imgBytes = unzipped[target] || unzipped[target.replace(/^word\//, '')];
        if (imgBytes) {
          const ext = target.split('.').pop()?.toLowerCase() || 'png';
          const mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : (ext === 'svg' ? 'image/svg+xml' : 'image/png');
          let binary = '';
          const len = imgBytes.byteLength;
          for (let i = 0; i < len; i++) {
            binary += String.fromCharCode(imgBytes[i]);
          }
          const b64 = typeof btoa === 'function' ? btoa(binary) : '';
          if (b64) {
            imageMap[rId] = `data:${mime};base64,${b64}`;
          }
        }
      }
    } catch {
      // Ignore image parsing errors in fallback
    }
  }

  // Parse XML using DOMParser (in browser)
  if (typeof DOMParser !== 'undefined') {
    const dom = new DOMParser().parseFromString(xmlText, 'text/xml');
    
    function parseNode(node: Node): string {
      const localName = (node as Element).localName || node.nodeName.split(':').pop();

      if (localName === 'p') {
        let pContent = '';
        let isHeading = false;
        let headingLevel = 1;

        const pPr = Array.from(node.childNodes).find(c => ((c as Element).localName || c.nodeName.split(':').pop()) === 'pPr');
        if (pPr) {
          const pStyle = Array.from(pPr.childNodes).find(c => ((c as Element).localName || c.nodeName.split(':').pop()) === 'pStyle');
          if (pStyle && (pStyle as Element).getAttribute) {
            const val = (pStyle as Element).getAttribute('w:val') || '';
            if (/heading1/i.test(val)) { isHeading = true; headingLevel = 1; }
            else if (/heading2/i.test(val)) { isHeading = true; headingLevel = 2; }
            else if (/heading3/i.test(val)) { isHeading = true; headingLevel = 3; }
          }
        }

        for (const child of Array.from(node.childNodes)) {
          pContent += parseNode(child);
        }

        if (pContent.trim()) {
          const tag = isHeading ? `h${headingLevel}` : 'p';
          return `<${tag}>${pContent}</${tag}>`;
        }
        return '';
      }

      if (localName === 'r') {
        let rText = '';
        let isBold = false;
        let isItalic = false;
        let isUnderline = false;
        let isStrike = false;

        const rPr = Array.from(node.childNodes).find(c => ((c as Element).localName || c.nodeName.split(':').pop()) === 'rPr');
        if (rPr) {
          for (const prop of Array.from(rPr.childNodes)) {
            const pName = (prop as Element).localName || prop.nodeName.split(':').pop();
            if (pName === 'b') isBold = true;
            if (pName === 'i') isItalic = true;
            if (pName === 'u') isUnderline = true;
            if (pName === 'strike') isStrike = true;
          }
        }

        for (const child of Array.from(node.childNodes)) {
          const cName = (child as Element).localName || child.nodeName.split(':').pop();
          if (cName === 't') {
            rText += child.textContent || '';
          } else if (cName === 'br') {
            rText += '<br/>';
          } else if (cName === 'drawing') {
            const blip = (child as Element).getElementsByTagNameNS ? 
              (child as Element).getElementsByTagNameNS('*', 'blip')[0] : 
              null;
            const embedId = blip ? (blip.getAttribute('r:embed') || blip.getAttribute('embed')) : null;
            if (embedId && imageMap[embedId]) {
              rText += `<img src="${imageMap[embedId]}" alt="Document Image" />`;
            }
          }
        }

        if (rText) {
          let formatted = rText.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
          formatted = formatted.replace(/&lt;img src="data:([^"]+)" alt="([^"]+)" \/&gt;/g, '<img src="data:$1" alt="$2" />');
          formatted = formatted.replace(/&lt;br\/&gt;/g, '<br/>');

          if (isBold) formatted = `<strong>${formatted}</strong>`;
          if (isItalic) formatted = `<em>${formatted}</em>`;
          if (isUnderline) formatted = `<u>${formatted}</u>`;
          if (isStrike) formatted = `<s>${formatted}</s>`;
          return formatted;
        }
        return '';
      }

      if (localName === 'tbl') {
        let tblHtml = '<table><tbody>';
        for (const child of Array.from(node.childNodes)) {
          const cName = (child as Element).localName || child.nodeName.split(':').pop();
          if (cName === 'tr') {
            tblHtml += '<tr>';
            for (const cell of Array.from(child.childNodes)) {
              const cellName = (cell as Element).localName || cell.nodeName.split(':').pop();
              if (cellName === 'tc') {
                let cellContent = '';
                for (const cp of Array.from(cell.childNodes)) {
                  cellContent += parseNode(cp);
                }
                tblHtml += `<td>${cellContent || '&nbsp;'}</td>`;
              }
            }
            tblHtml += '</tr>';
          }
        }
        tblHtml += '</tbody></table>';
        return tblHtml;
      }

      let html = '';
      if (node.childNodes && node.childNodes.length > 0) {
        for (const child of Array.from(node.childNodes)) {
          html += parseNode(child);
        }
      }
      return html;
    }

    const bodyNode = dom.getElementsByTagNameNS ? 
      (dom.getElementsByTagNameNS('*', 'body')[0] || dom.getElementsByTagName('body')[0]) : 
      dom.getElementsByTagName('w:body')[0];

    let extracted = '';
    if (bodyNode) {
      for (const c of Array.from(bodyNode.childNodes)) {
        extracted += parseNode(c);
      }
    }

    return { html: extracted, messages: ['Fallback OOXML engine used'] };
  }

  // Regex fallback if DOMParser is unavailable (e.g. basic Node environments)
  let extracted = '';
  const pRegex = /<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g;
  let pMatch: RegExpExecArray | null;
  while ((pMatch = pRegex.exec(xmlText)) !== null) {
    const pContent = pMatch[1];
    let pText = '';
    const tRegex = /<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g;
    let tMatch: RegExpExecArray | null;
    while ((tMatch = tRegex.exec(pContent)) !== null) {
      pText += tMatch[1];
    }
    if (pText.trim()) {
      extracted += `<p>${pText.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`;
    }
  }

  return { html: extracted, messages: ['Regex OOXML fallback used'] };
}

/**
 * Validates docx binary headers, detecting legacy binary .doc (Word 97-2003) and invalid files.
 */
export function validateDocxFile(data: ArrayBuffer | Uint8Array): ArrayBuffer {
  if (!data) {
    throw new Error('INVALID_DOCX_FILE');
  }

  const arrayBuffer = data instanceof Uint8Array
    ? data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)
    : data;

  if (arrayBuffer.byteLength < 4) {
    throw new Error('INVALID_DOCX_FILE');
  }

  const bytes = new Uint8Array(arrayBuffer);

  // Check for Microsoft Compound File Binary Format (Word 97-2003 .doc binary header D0 CF 11 E0)
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) {
    throw new Error('LEGACY_DOC_FORMAT');
  }

  // A genuine modern .docx file is a ZIP archive starting with PK (0x50, 0x4B)
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    throw new Error('INVALID_DOCX_FILE');
  }

  return arrayBuffer;
}

export interface RenderDocxResult {
  pageCount: number;
  wordCount: number;
  characterCount: number;
  tableCount: number;
  imageCount: number;
}

/**
 * High-Fidelity Client-Side Word Renderer using docx-preview.
 * Renders exact Microsoft Word layout, pagination, tables, images, borders, and margins into the container.
 */
export async function renderDocxToContainer(
  data: ArrayBuffer | Uint8Array,
  container: HTMLElement
): Promise<RenderDocxResult> {
  const arrayBuffer = validateDocxFile(data);

  const { renderAsync } = await import('docx-preview');

  container.innerHTML = '';
  await renderAsync(arrayBuffer, container, undefined, {
    inWrapper: true,
    ignoreWidth: false,
    ignoreHeight: false,
    ignoreFonts: false,
    breakPages: true,
    renderHeaders: true,
    renderFooters: true,
    renderFootnotes: true,
    renderEndnotes: true
  });

  const pageElements = container.querySelectorAll('section.docx');
  const pageCount = Math.max(1, pageElements.length);

  const plainText = container.textContent || '';
  const cleanWords = plainText.trim().split(/\s+/).filter(Boolean);
  const wordCount = cleanWords.length;
  const characterCount = plainText.replace(/\s+/g, ' ').trim().length;
  const tableCount = container.querySelectorAll('table').length;
  const imageCount = container.querySelectorAll('img, svg').length;

  return {
    pageCount,
    wordCount,
    characterCount,
    tableCount,
    imageCount
  };
}

/**
 * Parses a .docx ArrayBuffer into clean sanitized HTML using dual engines:
 * Primary: Mammoth (fast, standard styles)
 * Secondary Fallback: Native OOXML Extractor (handles complex drawings, unlinked templates, tables)
 */
export async function parseDocxToHtml(
  data: ArrayBuffer | Uint8Array
): Promise<{ html: string; messages: string[] }> {
  const arrayBuffer = validateDocxFile(data);

  let rawHtml = '';
  let messages: string[] = [];

  // Primary Engine: Mammoth
  try {
    const options: Record<string, unknown> = {
      arrayBuffer,
      buffer: typeof Buffer !== 'undefined' ? Buffer.from(arrayBuffer) : (arrayBuffer as unknown)
    };

    const mammothAny = mammoth as unknown as { default?: unknown; convertToHtml?: unknown };
    const mammothInstance = (mammothAny.default || mammothAny) as {
      convertToHtml: (opt: Record<string, unknown>) => Promise<{ value: string; messages: { message: string }[] }>
    };

    const convertFn = typeof mammothInstance.convertToHtml === 'function'
      ? mammothInstance.convertToHtml.bind(mammothInstance)
      : typeof mammothAny.convertToHtml === 'function'
        ? (mammothAny.convertToHtml as (opt: Record<string, unknown>) => Promise<{ value: string; messages: { message: string }[] }>).bind(mammothAny)
        : null;

    if (convertFn) {
      const result = await convertFn(options);
      rawHtml = result.value || '';
      messages = (result.messages || []).map(m => m.message);
    }
  } catch (mammothErr) {
    console.warn('Mammoth parser error, engaging native OOXML fallback:', mammothErr);
  }

  // Secondary Engine: Fallback Native OOXML Extractor if Mammoth failed or returned empty content
  if (!rawHtml || !rawHtml.trim()) {
    try {
      const fallbackResult = await parseDocxViaOoxmlFallback(arrayBuffer);
      rawHtml = fallbackResult.html;
      messages = [...messages, ...fallbackResult.messages];
    } catch (fallbackErr) {
      console.error('Both Mammoth and fallback OOXML parser failed:', fallbackErr);
      throw fallbackErr;
    }
  }

  if (!rawHtml || !rawHtml.trim()) {
    rawHtml = '<p><em>(Dokumen tidak memiliki teks yang dapat diekstrak)</em></p>';
  }

  // Sanitize via DOMPurify to prevent XSS
  const sanitized = typeof DOMPurify.sanitize === 'function' 
    ? DOMPurify.sanitize(rawHtml) 
    : rawHtml;

  return { html: sanitized, messages };
}

/**
 * Calculates readable statistics from document HTML.
 */
export function calculateDocumentStats(html: string): DocumentStats {
  if (!html || typeof html !== 'string') {
    return {
      wordCount: 0,
      characterCount: 0,
      paragraphCount: 0,
      tableCount: 0,
      imageCount: 0,
      estimatedPages: 1
    };
  }

  // Count tables and images
  const tableCount = (html.match(/<table/gi) || []).length;
  const imageCount = (html.match(/<img/gi) || []).length;
  const paragraphCount = Math.max(1, (html.match(/<p/gi) || []).length);

  // Strip HTML tags to count words and characters
  const plainText = html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  const characterCount = plainText.length;
  const words = plainText ? plainText.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;

  // Standard estimation: ~350-400 words per single-spaced A4 page + extra for tables & images
  const estimatedFromWords = Math.ceil(wordCount / 380);
  const estimatedFromMedia = Math.ceil((tableCount * 0.4) + (imageCount * 0.5));
  const estimatedPages = Math.max(1, estimatedFromWords + estimatedFromMedia);

  return {
    wordCount,
    characterCount,
    paragraphCount,
    tableCount,
    imageCount,
    estimatedPages
  };
}

/**
 * Returns physical dimensions in millimeters for given format and orientation.
 */
export function getPageDimensionsInMm(
  format: PageFormat,
  orientation: PageOrientation
): { width: number; height: number } {
  let w = 210;
  let h = 297;

  switch (format) {
    case 'letter':
      w = 215.9;
      h = 279.4;
      break;
    case 'legal':
      w = 215.9;
      h = 355.6;
      break;
    case 'a4':
    default:
      w = 210;
      h = 297;
      break;
  }

  if (orientation === 'landscape') {
    return { width: Math.max(w, h), height: Math.min(w, h) };
  }
  return { width: Math.min(w, h), height: Math.max(w, h) };
}

/**
 * Returns margin in millimeters.
 */
export function getMarginInMm(margin: PageMargin): number {
  switch (margin) {
    case 'narrow':
      return 12.7; // ~0.5 inch
    case 'wide':
      return 31.8; // ~1.25 inch
    case 'normal':
    default:
      return 20.0; // ~0.8 inch
  }
}

/**
 * Helper offscreen canvas context for accurate browser-native oklch -> rgb/rgba translation.
 */
let helperCtx: CanvasRenderingContext2D | null = null;
function getHelperContext(): CanvasRenderingContext2D | null {
  if (helperCtx) return helperCtx;
  if (typeof document !== 'undefined') {
    try {
      const helperCanvas = document.createElement('canvas');
      helperCanvas.width = 1;
      helperCanvas.height = 1;
      helperCtx = helperCanvas.getContext('2d');
    } catch {
      helperCtx = null;
    }
  }
  return helperCtx;
}

/**
 * Safely converts any oklch(...) color definitions into standard rgb/rgba format
 * using Chromium's native canvas rasterizer to prevent html2canvas parsing crashes
 * on modern Tailwind CSS v4 color definitions.
 */
export function sanitizeOklchColors(cssText: string): string {
  if (!cssText || typeof cssText !== 'string' || !cssText.includes('oklch')) return cssText;

  const ctx = getHelperContext();
  return cssText.replace(/oklch\([^)]*\)/gi, (match) => {
    if (!ctx) return 'rgb(0, 0, 0)';
    try {
      ctx.fillStyle = '#000000';
      ctx.fillStyle = match;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      return a === 255 
        ? `rgb(${r}, ${g}, ${b})` 
        : `rgba(${r}, ${g}, ${b}, ${(a / 255).toFixed(2)})`;
    } catch {
      return 'rgb(0, 0, 0)';
    }
  });
}

/**
 * Creates a Proxy over CSSStyleDeclaration that transparently translates any
 * oklch values to standard rgb/rgba strings when read by html2canvas.
 */
function createComputedStyleProxy(style: CSSStyleDeclaration): CSSStyleDeclaration {
  return new Proxy(style, {
    get(target, prop) {
      const val = (target as unknown as Record<string | symbol, unknown>)[prop];
      if (typeof val === 'function') {
        if (prop === 'getPropertyValue') {
          return (p: string) => sanitizeOklchColors(target.getPropertyValue(p));
        }
        return (val as (...args: unknown[]) => unknown).bind(target);
      }
      if (typeof val === 'string' && val.includes('oklch')) {
        return sanitizeOklchColors(val);
      }
      return val;
    }
  });
}

/**
 * Renders HTML container into a multi-page PDF Blob using html2canvas & jsPDF.
 */
export async function renderDocxToPdfBlob(
  containerEl: HTMLElement,
  options: ConversionOptions = DEFAULT_CONVERSION_OPTIONS,
  onProgress?: (progress: number) => void
): Promise<Blob> {
  const { format, orientation, margin, includePageNumbers } = options;
  const { width: pageW, height: pageH } = getPageDimensionsInMm(format, orientation);
  const marginMm = getMarginInMm(margin);

  // Usable print area in mm
  const footerReservedMm = includePageNumbers ? 10 : 0;
  const usableWidthMm = pageW - (marginMm * 2);
  const usableHeightMm = pageH - (marginMm * 2) - footerReservedMm;

  if (onProgress) onProgress(15);

  const scale = 2; // 2x device scale for crisp print quality
  const origGetComputedStyle = typeof window !== 'undefined' ? window.getComputedStyle : null;

  // Intercept window.getComputedStyle during html2canvas traversal so Tailwind v4 oklch colors don't crash html2canvas
  if (origGetComputedStyle && typeof window !== 'undefined') {
    window.getComputedStyle = function(el: Element, pseudo?: string | null) {
      const res = origGetComputedStyle.call(window, el, pseudo);
      return createComputedStyleProxy(res);
    };
  }

  let canvas: HTMLCanvasElement;
  try {
    canvas = await html2canvas(containerEl, {
      scale,
      useCORS: true,
      logging: false,
      backgroundColor: '#ffffff',
      onclone: (clonedDoc: Document, clonedEl: HTMLElement) => {
        // Also proxy the cloned document's defaultView (iframe window)
        if (clonedDoc.defaultView) {
          const origClonedGCS = clonedDoc.defaultView.getComputedStyle;
          clonedDoc.defaultView.getComputedStyle = function(el: Element, pseudo?: string | null) {
            const res = origClonedGCS.call(clonedDoc.defaultView, el, pseudo);
            return createComputedStyleProxy(res);
          };
        }

        // Ensure containerEl has explicit solid colors and no inherited oklch
        clonedEl.style.backgroundColor = '#ffffff';
        clonedEl.style.color = '#18181b';
        clonedEl.style.borderColor = '#d4d4d8';
      }
    });
  } finally {
    if (origGetComputedStyle && typeof window !== 'undefined') {
      window.getComputedStyle = origGetComputedStyle;
    }
  }

  if (onProgress) onProgress(50);

  const canvasWidth = canvas.width;
  const canvasHeight = canvas.height;

  // Single page usable height in canvas pixels
  const pxPerMm = canvasWidth / (scale * usableWidthMm);
  const pageHeightPx = Math.floor(usableHeightMm * pxPerMm * scale);

  const totalPages = Math.max(1, Math.ceil(canvasHeight / pageHeightPx));

  const pdf = new jsPDF({
    orientation,
    unit: 'mm',
    format: [pageW, pageH]
  });

  for (let i = 0; i < totalPages; i++) {
    const srcY = i * pageHeightPx;
    const sliceH = Math.min(pageHeightPx, canvasHeight - srcY);

    // Create a temporary canvas for the single page slice
    const pageCanvas = document.createElement('canvas');
    pageCanvas.width = canvasWidth;
    pageCanvas.height = pageHeightPx;
    const ctx = pageCanvas.getContext('2d');

    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
      ctx.drawImage(
        canvas,
        0, srcY, canvasWidth, sliceH,
        0, 0, canvasWidth, sliceH
      );
    }

    const imgData = pageCanvas.toDataURL('image/jpeg', 0.95);
    pdf.addImage(imgData, 'JPEG', marginMm, marginMm, usableWidthMm, usableHeightMm);

    // Render footer page number if enabled
    if (includePageNumbers) {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.setTextColor(128, 128, 128);
      const footerText = `${i + 1} / ${totalPages}`;
      const textWidth = pdf.getTextWidth(footerText);
      pdf.text(footerText, (pageW - textWidth) / 2, pageH - (marginMm / 2));
    }

    if (i < totalPages - 1) {
      pdf.addPage([pageW, pageH], orientation);
    }

    if (onProgress) {
      const pct = 50 + Math.floor(((i + 1) / totalPages) * 45);
      onProgress(Math.min(95, pct));
    }
  }

  if (onProgress) onProgress(100);

  return pdf.output('blob');
}

/**
/**
 * High-Fidelity Multi-Page PDF Exporter.
 * Converts each rendered docx page element (section.docx) into clean, complete PDF pages without squishing,
 * properly paginating multi-page sections (such as 2-column academic papers) across multiple physical pages.
 */
export async function renderDocxPagesToPdfBlob(
  containerEl: HTMLElement,
  options: ConversionOptions = DEFAULT_CONVERSION_OPTIONS,
  onProgress?: (progress: number) => void
): Promise<Blob> {
  // Create an unzoomed offscreen container so zoom & CSS previews never corrupt element measurements
  let offscreenContainer: HTMLDivElement | null = null;
  if (typeof document !== 'undefined') {
    offscreenContainer = document.createElement('div');
    offscreenContainer.style.position = 'fixed';
    offscreenContainer.style.left = '-99999px';
    offscreenContainer.style.top = '0';
    offscreenContainer.style.zoom = '1';
    offscreenContainer.style.transform = 'none';
    offscreenContainer.style.background = '#ffffff';
    offscreenContainer.className = 'word-docx-high-fidelity-wrapper';
    offscreenContainer.innerHTML = containerEl.innerHTML;
    document.body.appendChild(offscreenContainer);
  }

  const hostEl = offscreenContainer || containerEl;
  const pageSections = Array.from(hostEl.querySelectorAll<HTMLElement>('section.docx'));
  const elementsToRender = pageSections.length > 0 ? pageSections : [hostEl];

  if (onProgress) onProgress(10);

  const scale = 1.25; // 1.25x scale gives crisp print clarity while preventing canvas memory spikes on 10+ page docs
  const origGetComputedStyle = typeof window !== 'undefined' ? window.getComputedStyle : null;

  if (origGetComputedStyle && typeof window !== 'undefined') {
    window.getComputedStyle = function(el: Element, pseudo?: string | null) {
      const res = origGetComputedStyle.call(window, el, pseudo);
      return createComputedStyleProxy(res);
    };
  }

  try {
    let pdf: jsPDF | null = null;

    // Calculate physical dimensions and page counts for each section
    const sectionConfigs = elementsToRender.map((pageEl) => {
      const styleAttr = pageEl.getAttribute('style') || '';
      const widthMatch = styleAttr.match(/width:\s*([0-9.]+)pt/i);
      const heightMatch = styleAttr.match(/min-height:\s*([0-9.]+)pt/i);

      let widthPt = 595.3;
      let heightPt = 841.9;
      if (widthMatch) widthPt = parseFloat(widthMatch[1]);
      if (heightMatch) heightPt = parseFloat(heightMatch[1]);

      const widthMm = Math.round((widthPt * 25.4) / 72 * 10) / 10;
      const heightMm = Math.round((heightPt * 25.4) / 72 * 10) / 10;
      const orientation: PageOrientation = widthMm > heightMm ? 'landscape' : 'portrait';

      const singlePageWPx = Math.round((widthPt * 96) / 72);
      const singlePageHPx = Math.round((heightPt * 96) / 72);

      const sectionActualHPx = Math.max(singlePageHPx, pageEl.scrollHeight || pageEl.offsetHeight || singlePageHPx);
      // If the section is taller than 1 page by more than 15px, divide it across multiple pages
      const pagesInSection = Math.max(1, Math.ceil((sectionActualHPx - 15) / singlePageHPx));

      return {
        pageEl,
        widthPt,
        heightPt,
        widthMm,
        heightMm,
        orientation,
        singlePageWPx,
        singlePageHPx,
        sectionActualHPx,
        pagesInSection
      };
    });

    const totalPagesAcrossSections = sectionConfigs.reduce((acc, c) => acc + c.pagesInSection, 0);
    let currentPageIndex = 0;

    for (const config of sectionConfigs) {
      const {
        pageEl,
        widthMm,
        heightMm,
        orientation,
        singlePageWPx,
        singlePageHPx,
        sectionActualHPx,
        pagesInSection
      } = config;

      if (pagesInSection === 1) {
        if (!pdf) {
          pdf = new jsPDF({
            orientation,
            unit: 'mm',
            format: [widthMm, heightMm]
          });
        } else {
          pdf.addPage([widthMm, heightMm], orientation);
        }

        let imgData: string;
        try {
          imgData = await toJpeg(pageEl, {
            quality: 0.92,
            pixelRatio: scale,
            backgroundColor: '#ffffff',
            skipFonts: true,
            style: {
              zoom: '1',
              transform: 'none',
              margin: '0 auto',
              maxWidth: 'none',
              boxShadow: 'none',
              backgroundColor: '#ffffff'
            }
          });
        } catch (renderErr) {
          console.warn('html-to-image toJpeg failed, falling back to html2canvas:', renderErr);
          const canvas = await html2canvas(pageEl, {
            scale: 1,
            useCORS: true,
            logging: false,
            backgroundColor: '#ffffff',
            windowWidth: singlePageWPx
          });
          imgData = canvas.toDataURL('image/jpeg', 0.90);
        }

        pdf.addImage(imgData, 'JPEG', 0, 0, widthMm, heightMm);
        currentPageIndex++;
        if (onProgress) {
          onProgress(10 + Math.round((currentPageIndex / totalPagesAcrossSections) * 85));
        }
      } else {
        // Multi-page section (e.g. 13-page academic paper body)
        // Render section at its natural height onto a full canvas, then slice per page
        let fullCanvas: HTMLCanvasElement;
        try {
          fullCanvas = await toCanvas(pageEl, {
            pixelRatio: scale,
            backgroundColor: '#ffffff',
            skipFonts: true,
            style: {
              zoom: '1',
              transform: 'none',
              margin: '0 auto',
              maxWidth: 'none',
              boxShadow: 'none',
              backgroundColor: '#ffffff'
            }
          });
        } catch (canvasErr) {
          console.warn('html-to-image toCanvas failed, trying html2canvas:', canvasErr);
          fullCanvas = await html2canvas(pageEl, {
            scale,
            useCORS: true,
            logging: false,
            backgroundColor: '#ffffff',
            windowWidth: singlePageWPx
          });
        }

        const scaledPageWPx = Math.round(singlePageWPx * scale);
        const scaledPageHPx = Math.round(singlePageHPx * scale);

        for (let p = 0; p < pagesInSection; p++) {
          if (!pdf) {
            pdf = new jsPDF({
              orientation,
              unit: 'mm',
              format: [widthMm, heightMm]
            });
          } else {
            pdf.addPage([widthMm, heightMm], orientation);
          }

          const srcY = p * scaledPageHPx;
          const sliceH = Math.min(scaledPageHPx, fullCanvas.height - srcY);

          const sliceCanvas = document.createElement('canvas');
          sliceCanvas.width = scaledPageWPx;
          sliceCanvas.height = scaledPageHPx;
          const sliceCtx = sliceCanvas.getContext('2d');

          if (sliceCtx) {
            sliceCtx.fillStyle = '#ffffff';
            sliceCtx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
            sliceCtx.drawImage(
              fullCanvas,
              0, srcY, fullCanvas.width, sliceH,
              0, 0, scaledPageWPx, sliceH
            );
          }

          const sliceData = sliceCanvas.toDataURL('image/jpeg', 0.90);
          pdf.addImage(sliceData, 'JPEG', 0, 0, widthMm, heightMm);

          currentPageIndex++;
          if (onProgress) {
            onProgress(10 + Math.round((currentPageIndex / totalPagesAcrossSections) * 85));
          }
        }
      }
    }

    if (onProgress) onProgress(100);
    return pdf ? pdf.output('blob') : new Blob([], { type: 'application/pdf' });
  } finally {
    if (offscreenContainer) {
      try {
        offscreenContainer.remove();
      } catch {
        // ignore
      }
    }
    if (origGetComputedStyle && typeof window !== 'undefined') {
      window.getComputedStyle = origGetComputedStyle;
    }
  }
}

/**
 * Triggers native browser print dialog for 100% crisp vector PDF with selectable text.
 * Injects exact @page physical dimensions and document stylesheets.
 */
export function printDocxVector(containerEl: HTMLElement, documentTitle: string = 'Document'): void {
  if (typeof document === 'undefined') return;

  const firstSection = containerEl.querySelector<HTMLElement>('section.docx');
  const styleAttr = firstSection?.getAttribute('style') || '';
  const widthMatch = styleAttr.match(/width:\s*([0-9.]+)pt/i);
  const heightMatch = styleAttr.match(/min-height:\s*([0-9.]+)pt/i);

  const widthPt = widthMatch ? parseFloat(widthMatch[1]) : 595.3;
  const heightPt = heightMatch ? parseFloat(heightMatch[1]) : 841.9;
  const widthMm = Math.round((widthPt * 25.4) / 72 * 10) / 10;
  const heightMm = Math.round((heightPt * 25.4) / 72 * 10) / 10;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) return;

  // Collect all styles from parent head (docx-preview styles, fonts, etc.)
  const headStyles = Array.from(document.querySelectorAll('head style, head link[rel="stylesheet"]'))
    .map(el => el.outerHTML)
    .join('\n');

  doc.open();
  doc.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>${documentTitle}</title>
        ${headStyles}
        <style>
          @page {
            size: ${widthMm}mm ${heightMm}mm;
            margin: 0;
          }
          *, *::before, *::after {
            box-sizing: border-box;
          }
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            font-family: Calibri, Aptos, "Segoe UI", Arial, "Helvetica Neue", sans-serif;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .docx-wrapper {
            background: transparent !important;
            padding: 0 !important;
            display: block !important;
            width: 100% !important;
          }
          section.docx {
            box-shadow: none !important;
            margin: 0 auto !important;
            width: ${widthPt}pt !important;
            min-height: ${heightPt}pt !important;
            page-break-after: always !important;
            break-after: page !important;
            background: #ffffff !important;
          }
          table {
            break-inside: auto;
            page-break-inside: auto;
          }
          tr {
            break-inside: avoid;
            page-break-inside: avoid;
          }
          img {
            break-inside: avoid;
            page-break-inside: avoid;
            max-width: 100%;
          }
        </style>
      </head>
      <body>
        <div class="docx-wrapper">
          ${containerEl.innerHTML}
        </div>
      </body>
    </html>
  `);
  doc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        iframe.remove();
      }, 60000);
    }
  }, 450);
}
