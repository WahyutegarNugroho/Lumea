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

const MAX_DOCX_COMPRESSED_BYTES = 50 * 1024 * 1024;
const MAX_DOCX_UNCOMPRESSED_BYTES = 150 * 1024 * 1024;
const MAX_DOCX_ENTRIES = 2000;

const DANGEROUS_DOCX_SELECTOR =
  'script, iframe, frame, frameset, object, embed, applet, base, meta, link';
const DOCX_URI_ATTRIBUTES = ['href', 'src', 'xlink:href', 'action', 'formaction'] as const;

/**
 * Escapes HTML special characters for safe interpolation in text or title nodes.
 */
export function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isUnsafeDocxUri(rawUri: string, tagName: string): boolean {
  let normalized = '';
  for (let i = 0; i < rawUri.length; i++) {
    const code = rawUri.charCodeAt(i);
    if (code > 32 && code !== 127) {
      normalized += rawUri[i].toLowerCase();
    }
  }
  if (
    normalized.startsWith('javascript:') ||
    normalized.startsWith('vbscript:')
  ) {
    return true;
  }
  if (normalized.startsWith('data:')) {
    const isImageTag = tagName === 'img' || tagName === 'image';
    return !(isImageTag && normalized.startsWith('data:image/') && !normalized.startsWith('data:image/svg+xml'));
  }
  return false;
}

/**
 * Strips active scripts, event handlers, dangerous URIs, and external CSS imports
 * from DOM nodes rendered by docx-preview before attaching or printing.
 */
function sanitizeDocxDomElement(root: HTMLElement): void {
  root.querySelectorAll(DANGEROUS_DOCX_SELECTOR).forEach((el) => el.remove());

  root.querySelectorAll('style').forEach((styleEl) => {
    const cssText = styleEl.textContent || '';
    const cleanedCss = cssText
      .replace(/<\/style/gi, '<\\/style')
      .replace(/@import\b[^;]*(;|$)/gi, '')
      .replace(/expression\s*\(/gi, 'invalid(')
      .replace(/url\(\s*(['"]?)\s*(?:https?:|javascript:|vbscript:)/gi, 'url($1about:invalid');
    if (cleanedCss !== cssText) {
      styleEl.textContent = cleanedCss;
    }
  });

  const allElements = root.querySelectorAll('*');
  for (const el of Array.from(allElements)) {
    const tag = el.tagName.toLowerCase();
    for (const attr of Array.from(el.attributes)) {
      const attrName = attr.name.toLowerCase();
      if (attrName.startsWith('on') || attrName === 'srcdoc') {
        el.removeAttribute(attr.name);
        continue;
      }
      if ((DOCX_URI_ATTRIBUTES as readonly string[]).includes(attrName)) {
        if (isUnsafeDocxUri(attr.value, tag)) {
          el.removeAttribute(attr.name);
        }
      }
    }
  }
}

/**
 * Sanitizes serialized docx-preview HTML strings while retaining inline layout styles
 * and SVG/foreignObject nodes required for vector diagram fidelity.
 */
export function sanitizeDocxRenderedHtml(dirtyHtml: string): string {
  if (typeof DOMPurify?.sanitize !== 'function') {
    return escapeHtmlText(dirtyHtml);
  }
  const cleanHtml = DOMPurify.sanitize(dirtyHtml, {
    FORCE_BODY: true,
    ADD_TAGS: ['style', 'foreignObject'],
    HTML_INTEGRATION_POINTS: { foreignobject: true },
    FORBID_TAGS: ['script', 'iframe', 'frame', 'frameset', 'object', 'embed', 'applet', 'base', 'meta', 'link', 'form', 'input', 'button', 'textarea', 'select'],
    FORBID_ATTR: ['srcdoc'],
  });
  if (typeof document === 'undefined') {
    return cleanHtml;
  }
  const wrapper = document.createElement('div');
  wrapper.innerHTML = cleanHtml;
  sanitizeDocxDomElement(wrapper);
  return wrapper.innerHTML;
}

/**
 * Unzips a DOCX buffer with strict entry count and compressed/uncompressed byte caps
 * to prevent client-side ZIP-bomb memory exhaustion.
 */
async function safeUnzipDocx(u8: Uint8Array): Promise<Record<string, Uint8Array>> {
  if (u8.byteLength > MAX_DOCX_COMPRESSED_BYTES) {
    throw new Error('INVALID_DOCX_FILE');
  }
  const { unzipSync } = await import('fflate');
  let entryCount = 0;
  let declaredTotal = 0;
  const unzipped = unzipSync(u8, {
    filter(file) {
      entryCount += 1;
      declaredTotal += file.originalSize || 0;
      if (entryCount > MAX_DOCX_ENTRIES || declaredTotal > MAX_DOCX_UNCOMPRESSED_BYTES) {
        throw new Error('INVALID_DOCX_FILE');
      }
      return true;
    }
  });

  let actualTotal = 0;
  for (const entryBytes of Object.values(unzipped)) {
    actualTotal += entryBytes.byteLength;
    if (actualTotal > MAX_DOCX_UNCOMPRESSED_BYTES) {
      throw new Error('INVALID_DOCX_FILE');
    }
  }
  return unzipped;
}

/**
 * Fallback parser using fflate and native DOMParser to parse word/document.xml directly.
 * Handles headings, paragraphs, bold/italic/underline/strike runs, tables, and embedded images.
 */
async function parseDocxViaOoxmlFallback(arrayBuffer: ArrayBuffer): Promise<{ html: string; messages: string[] }> {
  const { strFromU8 } = await import('fflate');
  const u8 = new Uint8Array(arrayBuffer);
  const unzipped = await safeUnzipDocx(u8);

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

  if (arrayBuffer.byteLength < 4 || arrayBuffer.byteLength > MAX_DOCX_COMPRESSED_BYTES) {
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

  return arrayBuffer as ArrayBuffer;
}

export interface RenderDocxResult {
  pageCount: number;
  wordCount: number;
  characterCount: number;
  tableCount: number;
  imageCount: number;
  hasComplexShapes?: boolean;
}

function convertVmlPathToSvgD(vmlPath: string): string {
  const cleaned = vmlPath.replace(/\b(ns|nf)\b/gi, '');
  const tokens = cleaned.match(/([a-zA-Z])|(-?\d+(?:\.\d+)?)/g);
  if (!tokens) return '';
  const out: string[] = [];
  for (const t of tokens) {
    if (/^[a-zA-Z]$/.test(t)) {
      const cmd = t.toLowerCase();
      if (cmd === 'm') out.push('M');
      else if (cmd === 't') out.push('m');
      else if (cmd === 'l') out.push('L');
      else if (cmd === 'r') out.push('l');
      else if (cmd === 'c') out.push('C');
      else if (cmd === 'v') out.push('c');
      else if (cmd === 'x') out.push('Z');
    } else {
      out.push(t);
    }
  }
  return out.join(' ');
}

/**
 * Normalizes OpenXML structures in .docx for high-fidelity rendering:
 * 1. Unpacks Office 2010 DrawingML group pictures (<wpg:wgp><pic:pic>...) wrapped inside <mc:AlternateContent>
 *    into standard DrawingML <w:drawing> anchors so docx-preview natively renders all signatures, stamps, and logos.
 * 2. Preserves VML vector diagrams (<v:group>, <v:shape path="...">, <v:rect>, <v:textbox>), column breaks,
 *    continuous section breaks, table indentations, and paragraph font sizes.
 * 3. Normalizes VML/textbox footer page numbers into standard footer paragraphs, preventing
 *    docx-preview from generating runaway margin-top SVGs that displace footers and corrupt page counts.
 */
export async function normalizeDocxForFidelity(
  data: ArrayBuffer | Uint8Array
): Promise<ArrayBuffer> {
  const { zipSync, strFromU8, strToU8 } = await import('fflate');
  const u8 = data instanceof Uint8Array ? data : new Uint8Array(data);
  const unzipped = await safeUnzipDocx(u8);

  let modified = false;

  // 1. Process word/document.xml
  if (unzipped['word/document.xml']) {
    let docXml = strFromU8(unzipped['word/document.xml']);
    let docXmlModified = false;

    // 1a. Unpack simple picture-only wpg:wgp groups (signatures/stamps) while leaving vector/textbox diagrams intact
    if (docXml.includes('wpg:wgp') && docXml.includes('<pic:pic')) {
      docXml = docXml.replace(/<mc:AlternateContent[\s\S]*?<\/mc:AlternateContent>/g, (altContent) => {
        if (
          !altContent.includes('wpg:wgp') ||
          !altContent.includes('<pic:pic') ||
          altContent.includes('<wps:wsp') ||
          altContent.includes('<w:txbxContent') ||
          altContent.includes('<v:textbox') ||
          /\bpath="/i.test(altContent)
        ) {
          return altContent;
        }

        const parentAnchorH = altContent.match(/<wp:positionH[^>]*>([\s\S]*?)<\/wp:positionH>/)?.[1] || '';
        const parentAnchorV = altContent.match(/<wp:positionV[^>]*>([\s\S]*?)<\/wp:positionV>/)?.[1] || '';

        const parentOffsetX = parseInt(parentAnchorH.match(/<wp:posOffset>(\d+)<\/wp:posOffset>/)?.[1] || '0', 10);
        const parentOffsetY = parseInt(parentAnchorV.match(/<wp:posOffset>(\d+)<\/wp:posOffset>/)?.[1] || '0', 10);

        const picRegex = /<pic:pic[\s\S]*?<\/pic:pic>/g;
        let picMatch: RegExpExecArray | null;
        let convertedDrawings = '';

        while ((picMatch = picRegex.exec(altContent)) !== null) {
          const picXml = picMatch[0];
          const offX = parseInt(picXml.match(/<a:off[^>]*x="(-?\d+)"/)?.[1] || '0', 10);
          const offY = parseInt(picXml.match(/<a:off[^>]*y="(-?\d+)"/)?.[1] || '0', 10);
          const extCx = picXml.match(/<a:ext[^>]*cx="(\d+)"/)?.[1] || '7273925';
          const extCy = picXml.match(/<a:ext[^>]*cy="(\d+)"/)?.[1] || '10637520';

          const finalX = parentOffsetX + offX;
          const finalY = parentOffsetY + offY;

          let updatedPicXml = picXml;
          if (!updatedPicXml.includes('<a:xfrm>')) {
            updatedPicXml = updatedPicXml.replace(
              '<pic:spPr>',
              `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${extCx}" cy="${extCy}"/></a:xfrm>`
            );
          } else {
            updatedPicXml = updatedPicXml.replace(
              /<a:xfrm>[\s\S]*?<\/a:xfrm>/,
              `<a:xfrm><a:off x="0" y="0"/><a:ext cx="${extCx}" cy="${extCy}"/></a:xfrm>`
            );
          }

          convertedDrawings += `
            <w:drawing>
              <wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="251658240" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1">
                <wp:simplePos x="0" y="0"/>
                <wp:positionH relativeFrom="page">
                  <wp:posOffset>${finalX}</wp:posOffset>
                </wp:positionH>
                <wp:positionV relativeFrom="page">
                  <wp:posOffset>${finalY}</wp:posOffset>
                </wp:positionV>
                <wp:extent cx="${extCx}" cy="${extCy}"/>
                <wp:wrapNone/>
                <a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
                  <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
                    ${updatedPicXml}
                  </a:graphicData>
                </a:graphic>
              </wp:anchor>
            </w:drawing>
          `;
        }

        return convertedDrawings || altContent;
      });
      docXmlModified = true;
    }

    // 1b. Normalize VML fallback shapes (<v:roundrect>, <v:group>, <v:shape path="...">, <v:rect>, and <v:imagedata> + <v:textbox>)
    if (
      docXml.includes('<v:roundrect') ||
      docXml.includes('<v:group') ||
      docXml.includes('<v:shape') ||
      docXml.includes('<v:rect') ||
      docXml.includes('<v:oval')
    ) {
      const parseVmlLengthPt = (raw: string | undefined): number => {
        if (!raw) return 0;
        const v = raw.trim();
        const num = parseFloat(v);
        if (Number.isNaN(num)) return 0;
        if (v.endsWith('in')) return num * 72;
        if (v.endsWith('cm')) return num * 28.3464567;
        if (v.endsWith('mm')) return num * 2.83464567;
        if (v.endsWith('px')) return num * (72 / 96);
        return num;
      };

      const getStyleMap = (styleStr: string): Record<string, string> => {
        const map: Record<string, string> = {};
        styleStr.split(';').forEach((part) => {
          const idx = part.indexOf(':');
          if (idx > 0) {
            map[part.slice(0, idx).trim().toLowerCase()] = part.slice(idx + 1).trim();
          }
        });
        return map;
      };

      if (docXml.includes('<v:roundrect')) {
        docXml = docXml
          .replace(/<v:roundrect\b/g, '<v:rect')
          .replace(/<\/v:roundrect>/g, '</v:rect>');
        docXmlModified = true;
      }

      // Unwrap <v:group> (from innermost to outermost) into flat top-level VML shapes in pt coordinates
      let groupSafety = 0;
      const groupRegex = /<v:group\b([^>]*)>((?:(?!<v:group\b)[\s\S])*)<\/v:group>/g;
      while (docXml.includes('<v:group') && groupSafety < 10) {
        groupSafety++;
        const nextXml = docXml.replace(groupRegex, (_, groupAttrs: string, groupInner: string) => {
          const styleM = groupAttrs.match(/\bstyle="([^"]*)"/i);
          const gStyle = getStyleMap(styleM ? styleM[1] : '');
          const gX = parseVmlLengthPt(gStyle['margin-left'] ?? gStyle.left);
          const gY = parseVmlLengthPt(gStyle['margin-top'] ?? gStyle.top);
          const gW = parseVmlLengthPt(gStyle.width);
          const gH = parseVmlLengthPt(gStyle.height);

          const posHRel = gStyle['mso-position-horizontal-relative']
            ? `mso-position-horizontal-relative:${gStyle['mso-position-horizontal-relative']};`
            : '';
          const posVRel = gStyle['mso-position-vertical-relative']
            ? `mso-position-vertical-relative:${gStyle['mso-position-vertical-relative']};`
            : '';

          const originM = groupAttrs.match(/\bcoordorigin="([^"]*)"/i);
          const sizeM = groupAttrs.match(/\bcoordsize="([^"]*)"/i);
          const [ox, oy] = originM
            ? originM[1].split(',').map((s) => parseFloat(s.trim()) || 0)
            : [0, 0];
          const [cw, ch] = sizeM
            ? sizeM[1].split(',').map((s) => parseFloat(s.trim()) || 1000)
            : [gW || 1000, gH || 1000];

          if (gW <= 0 || gH <= 0 || cw <= 0 || ch <= 0) {
            return groupInner;
          }

          return groupInner.replace(
            /<v:(rect|oval|shape|line)\b([^>]*?)(\/>|>([\s\S]*?)<\/v:\1>)/g,
            (fullChild, tag: string, cAttrs: string, tail: string) => {
              const cStyleM = cAttrs.match(/\bstyle="([^"]*)"/i);
              const cStyle = getStyleMap(cStyleM ? cStyleM[1] : '');

              if (tag === 'line') {
                const fromM = cAttrs.match(/\bfrom="([^"]*)"/i);
                const toM = cAttrs.match(/\bto="([^"]*)"/i);
                if (fromM && toM) {
                  const [x1, y1] = fromM[1].split(',').map((s) => parseFloat(s.trim()) || 0);
                  const [x2, y2] = toM[1].split(',').map((s) => parseFloat(s.trim()) || 0);
                  const x1Pt = gX + ((x1 - ox) / cw) * gW;
                  const y1Pt = gY + ((y1 - oy) / ch) * gH;
                  const x2Pt = gX + ((x2 - ox) / cw) * gW;
                  const y2Pt = gY + ((y2 - oy) / ch) * gH;
                  const minL = Math.min(x1Pt, x2Pt);
                  const minT = Math.min(y1Pt, y2Pt);
                  const wPt = Math.max(1, Math.abs(x2Pt - x1Pt));
                  const hPt = Math.max(1, Math.abs(y2Pt - y1Pt));
                  const newStyle = `position:absolute;left:0pt;top:0pt;margin-left:${minL.toFixed(2)}pt;margin-top:${minT.toFixed(2)}pt;width:${wPt.toFixed(2)}pt;height:${hPt.toFixed(2)}pt;${posHRel}${posVRel}`;
                  let updatedAttrs = cAttrs
                    .replace(/\bfrom="[^"]*"/i, `from="${(x1Pt - minL).toFixed(2)}pt,${(y1Pt - minT).toFixed(2)}pt"`)
                    .replace(/\bto="[^"]*"/i, `to="${(x2Pt - minL).toFixed(2)}pt,${(y2Pt - minT).toFixed(2)}pt"`);
                  if (cStyleM) {
                    updatedAttrs = updatedAttrs.replace(/\bstyle="[^"]*"/i, `style="${newStyle}"`);
                  } else {
                    updatedAttrs += ` style="${newStyle}"`;
                  }
                  return `<v:line${updatedAttrs}${tail}`;
                }
                return fullChild;
              }

              const cL = parseFloat(cStyle.left ?? cStyle['margin-left'] ?? '0') || 0;
              const cT = parseFloat(cStyle.top ?? cStyle['margin-top'] ?? '0') || 0;
              const cW = parseFloat(cStyle.width ?? '0') || 0;
              const cH = parseFloat(cStyle.height ?? '0') || 0;
              if (cW <= 0 && cH <= 0) return fullChild;

              const realL = gX + ((cL - ox) / cw) * gW;
              const realT = gY + ((cT - oy) / ch) * gH;
              const realW = Math.max(1, (cW / cw) * gW);
              const realH = Math.max(1, (cH / ch) * gH);
              const newStyle = `position:absolute;left:0pt;top:0pt;margin-left:${realL.toFixed(2)}pt;margin-top:${realT.toFixed(2)}pt;width:${realW.toFixed(2)}pt;height:${realH.toFixed(2)}pt;${posHRel}${posVRel}`;
              const updatedAttrs = cStyleM
                ? cAttrs.replace(/\bstyle="[^"]*"/i, `style="${newStyle}"`)
                : `${cAttrs} style="${newStyle}"`;
              return `<v:${tag}${updatedAttrs}${tail}`;
            }
          );
        });
        if (nextXml === docXml) break;
        docXml = nextXml;
        docXmlModified = true;
      }

      // Split any <v:shape> or <v:rect> containing both <v:imagedata> and <v:textbox> into two sibling shapes
      // so docx-preview renders both the image via loadDocumentImage and the <foreignObject> textbox.
      if (docXml.includes('<v:imagedata') && docXml.includes('<v:textbox')) {
        docXml = docXml.replace(
          /<v:(shape|rect)\b([^>]*)>([\s\S]*?)<\/v:\1>/g,
          (fullShape, tag, attrs, inner: string) => {
            if (inner.includes('<v:imagedata') && inner.includes('<v:textbox')) {
              const txbxMatch = inner.match(/<v:textbox\b[\s\S]*?<\/v:textbox>/);
              if (txbxMatch) {
                const withoutTxbx = inner.replace(/<v:textbox\b[\s\S]*?<\/v:textbox>/, '');
                return `<v:${tag}${attrs}>${withoutTxbx}</v:${tag}><v:shape${attrs} stroked="f" filled="f">${txbxMatch[0]}</v:shape>`;
              }
            }
            return fullShape;
          }
        );
        docXmlModified = true;
      }

      // Normalize <v:rect> and <v:oval> fill/stroke so filled="false" doesn't default to black and strokecolor is preserved
      docXml = docXml.replace(
        /<v:(rect|oval)\b([^>]*?)(\/>|>([\s\S]*?)<\/v:\1>)/g,
        (_fullShape, tag: string, attrs: string, tail: string) => {
          let newAttrs = attrs;
          if (/\bfilled="(?:f|false)"/i.test(newAttrs) && !/\bfillcolor=/i.test(newAttrs)) {
            newAttrs += ' fillcolor="none"';
          }
          const strokeColorM = newAttrs.match(/\bstrokecolor="([^"]*)"/i);
          const isNotStroked = /\bstroked="(?:f|false)"/i.test(newAttrs);
          if (isNotStroked) {
            newAttrs = newAttrs.replace(/\bstrokecolor="[^"]*"/i, '');
          } else if (strokeColorM && !tail.includes('<v:stroke')) {
            const strokeColor = strokeColorM[1];
            const strokeWeightM = newAttrs.match(/\bstrokeweight="([^"]*)"/i);
            const weightAttr = strokeWeightM ? ` weight="${strokeWeightM[1]}"` : '';
            const strokeEl = `<v:stroke color="${strokeColor}"${weightAttr}/>`;
            if (tail === '/>') {
              return `<v:${tag}${newAttrs}>${strokeEl}</v:${tag}>`;
            }
            return `<v:${tag}${newAttrs}>${strokeEl}${tail.slice(1)}`;
          }
          return `<v:${tag}${newAttrs}${tail}`;
        }
      );

      // Encode <v:shape path="..."> custom geometry into CSS custom properties on style="..." so fixRenderedDocxDom can inject <path>
      docXml = docXml.replace(
        /<v:shape\b([^>]*?)(\/>|>([\s\S]*?)<\/v:shape>)/g,
        (fullShape, attrs: string, tail: string) => {
          const pathM = attrs.match(/\bpath="([^"]*)"/i);
          if (!pathM) return fullShape;
          const d = convertVmlPathToSvgD(pathM[1]);
          if (!d) return fullShape;

          const originM = attrs.match(/\bcoordorigin="([^"]*)"/i);
          const sizeM = attrs.match(/\bcoordsize="([^"]*)"/i);
          const [ox, oy] = originM
            ? originM[1].split(',').map((s) => parseFloat(s.trim()) || 0)
            : [0, 0];
          const [cw, ch] = sizeM
            ? sizeM[1].split(',').map((s) => parseFloat(s.trim()) || 1000)
            : [1000, 1000];
          const vb = `${ox} ${oy} ${Math.max(1, cw)} ${Math.max(1, ch)}`;

          const isFilledFalse = /\bfilled="(?:f|false)"/i.test(attrs);
          const fillColorM = attrs.match(/\bfillcolor="([^"]*)"/i);
          const fill = isFilledFalse ? 'none' : fillColorM ? fillColorM[1] : 'none';

          const isStrokedFalse = /\bstroked="(?:f|false)"/i.test(attrs);
          const strokeColorM = attrs.match(/\bstrokecolor="([^"]*)"/i);
          const stroke = isStrokedFalse ? 'none' : strokeColorM ? strokeColorM[1] : '#000000';

          const strokeWeightM = attrs.match(/\bstrokeweight="([^"]*)"/i);
          const swPt = strokeWeightM ? parseVmlLengthPt(strokeWeightM[1]) || 0.75 : 0.75;

          const dashM = tail.match(/<v:stroke\b[^>]*\bdashstyle="([^"]*)"/i);
          const dash = dashM ? dashM[1] : '';

          const extraCss = `--vml-d:${d};--vml-vb:${vb};--vml-fill:${fill};--vml-stroke:${stroke};--vml-sw:${swPt}pt;${dash ? `--vml-dash:${dash};` : ''}`;
          let newAttrs = attrs;
          if (/\bstyle="([^"]*)"/i.test(newAttrs)) {
            newAttrs = newAttrs.replace(/\bstyle="([^"]*)"/i, (_, s) => {
              const sep = s.trim().endsWith(';') || !s.trim() ? '' : ';';
              return `style="${s}${sep}${extraCss}"`;
            });
          } else {
            newAttrs += ` style="${extraCss}"`;
          }
          return `<v:shape${newAttrs}${tail}`;
        }
      );
      docXmlModified = true;
    }

    // 1c. Normalize <w:tblInd w:w="..."/> to include w:left="..." so docx-preview applies table indentation
    if (docXml.includes('<w:tblInd')) {
      docXml = docXml.replace(
        /<w:tblInd\b([^>]*?\bw:w="(-?\d+)"[^>]*)>/g,
        (full, attrs: string, wVal: string) => {
          if (/\bw:left="/.test(attrs)) return full;
          return `<w:tblInd w:left="${wVal}"${attrs}>`;
        }
      );
      docXmlModified = true;
    }

    // 1d. Hoist <w:sz .../> inside <w:pPr><w:rPr> to direct child of <w:pPr> so docx-preview sets font-size & min-height on <p>
    if (docXml.includes('<w:pPr>')) {
      docXml = docXml.replace(/<w:pPr>([\s\S]*?)<\/w:pPr>/g, (fullPPr, inner: string) => {
        const rPrMatch = inner.match(/<w:rPr>([\s\S]*?)<\/w:rPr>/);
        if (!rPrMatch) return fullPPr;
        const szMatch = rPrMatch[1].match(/<w:sz\b[^>]*\/>/);
        if (!szMatch) return fullPPr;
        const withoutRPr = inner.replace(/<w:rPr>[\s\S]*?<\/w:rPr>/, '');
        if (withoutRPr.includes('<w:sz')) return fullPPr;
        return `<w:pPr>${inner}${szMatch[0]}</w:pPr>`;
      });
      docXmlModified = true;
    }

    // 1e. Reorder <wp:wrapTopAndBottom/> drawings with large positive posOffset (>600000 EMU) to end of leaf <w:p>
    //     so figures anchored below paragraph text (like Gambar 21) render below the text instead of above it.
    if (docXml.includes('<wp:wrapTopAndBottom')) {
      docXml = docXml.replace(/<w:p\b[^>]*>(?:(?!<w:p\b)[\s\S])*?<\/w:p>/g, (pXml) => {
        if (!pXml.includes('<wp:wrapTopAndBottom') || !pXml.includes('<w:t')) return pXml;
        const runRegex = /<w:r\b[^>]*>[\s\S]*?<\/w:r>/g;
        const runsToMove: string[] = [];
        const updatedP = pXml.replace(runRegex, (rXml) => {
          if (rXml.includes('<wp:wrapTopAndBottom') && !rXml.includes('<w:t')) {
            const posVM = rXml.match(
              /<wp:positionV\b[^>]*relativeFrom="paragraph"[^>]*>\s*<wp:posOffset>(\d+)<\/wp:posOffset>/
            );
            if (posVM && parseInt(posVM[1], 10) > 600000) {
              runsToMove.push(rXml);
              return '';
            }
          }
          return rXml;
        });
        if (runsToMove.length === 0) return pXml;
        return updatedP.replace(/<\/w:p>$/, `${runsToMove.join('')}</w:p>`);
      });
      docXmlModified = true;
    }

    // 1f. Convert <w:br w:type="column"/> into paragraph-level bookmark markers so fixRenderedDocxDom can split columns
    if (docXml.includes('w:type="column"')) {
      let colBreakIdx = 0;
      docXml = docXml.replace(/<w:br\b[^>]*w:type="column"[^>]*\/>/g, () => {
        colBreakIdx++;
        const bmId = 88800 + colBreakIdx;
        return `</w:r><w:bookmarkStart w:id="${bmId}" w:name="lumea_col_break_${colBreakIdx}"/><w:bookmarkEnd w:id="${bmId}"/><w:r>`;
      });
      docXmlModified = true;
    }

    // 1g. Propagate <w:footerReference> / <w:headerReference> across <w:sectPr> blocks and mark continuous sections
    if (docXml.includes('<w:sectPr')) {
      let lastFooterRefs = '';
      let lastHeaderRefs = '';
      docXml = docXml.replace(/<w:sectPr\b[^>]*>[\s\S]*?<\/w:sectPr>/g, (sectXml) => {
        const ftrMatches = sectXml.match(/<w:footerReference\b[^>]*\/>/g);
        const hdrMatches = sectXml.match(/<w:headerReference\b[^>]*\/>/g);
        if (ftrMatches && ftrMatches.length > 0) {
          lastFooterRefs = ftrMatches.join('');
        }
        if (hdrMatches && hdrMatches.length > 0) {
          lastHeaderRefs = hdrMatches.join('');
        }
        let injected = '';
        if (!ftrMatches && lastFooterRefs) injected += lastFooterRefs;
        if (!hdrMatches && lastHeaderRefs) injected += lastHeaderRefs;
        if (!injected) return sectXml;
        return sectXml.replace(/(<w:sectPr\b[^>]*>)/, `$1${injected}`);
      });

      let sectIdx = 0;
      docXml = docXml.replace(
        /<w:pPr>([\s\S]*?<w:sectPr\b[^>]*>[\s\S]*?<\/w:sectPr>[\s\S]*?)<\/w:pPr>/g,
        (fullPPr, inner: string) => {
          const currentIdx = sectIdx++;
          if (currentIdx > 0 && /<w:type\b[^>]*w:val="continuous"/i.test(inner)) {
            const bmId = 99900 + currentIdx;
            return `${fullPPr}<w:bookmarkStart w:id="${bmId}" w:name="lumea_cont_sect_${currentIdx}"/><w:bookmarkEnd w:id="${bmId}"/>`;
          }
          return fullPPr;
        }
      );
      docXmlModified = true;
    }

    if (docXmlModified) {
      unzipped['word/document.xml'] = strToU8(docXml);
      modified = true;
    }
  }

  // 2. Process all footers: normalize VML/textbox footers to clean paragraphs without runaway margin-top SVGs
  let minPipePageNum: number | null = null;
  for (const k of Object.keys(unzipped)) {
    if (k.startsWith('word/footer') && k.endsWith('.xml')) {
      const ftrXml = strFromU8(unzipped[k]);
      const txbxMatch = ftrXml.match(/<w:txbxContent>([\s\S]*?)<\/w:txbxContent>/);
      if (txbxMatch) {
        const allTexts = Array.from(txbxMatch[1].matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)).map(
          (m) => m[1]
        );
        const fullFooterText = allTexts.join('').replace(/\s+/g, ' ').trim();
        const pipeNumM = fullFooterText.match(/^(\d+)\s*\|/);
        if (pipeNumM) {
          const num = parseInt(pipeNumM[1], 10);
          if (!Number.isNaN(num) && (minPipePageNum === null || num < minPipePageNum)) {
            minPipePageNum = num;
          }
        }
      }
    }
  }

  for (const k of Object.keys(unzipped)) {
    if (k.startsWith('word/footer') && k.endsWith('.xml')) {
      let ftrXml = strFromU8(unzipped[k]);
      const txbxMatch = ftrXml.match(/<w:txbxContent>([\s\S]*?)<\/w:txbxContent>/);
      if (txbxMatch) {
        const allTexts = Array.from(txbxMatch[1].matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)).map(
          (m) => m[1]
        );
        let fullFooterText = allTexts.join('').replace(/\s+/g, ' ').trim();
        if (fullFooterText) {
          if (minPipePageNum !== null && /^\d+\s*\|/.test(fullFooterText)) {
            fullFooterText = fullFooterText.replace(/^\d+(\s*\|)/, `${minPipePageNum}$1`);
          }
          const isLeftAligned =
            /<w:jc\b[^>]*w:val="left"/i.test(txbxMatch[1]) || fullFooterText.includes('|');
          const jcVal = isLeftAligned ? 'left' : 'center';
          const szVal = isLeftAligned ? '18' : '20';
          const hasRule = ftrXml.includes('<v:group') || fullFooterText.includes('|');
          const pBdrXml = hasRule
            ? '<w:pBdr><w:top w:val="single" w:sz="6" w:space="4" w:color="808080"/></w:pBdr>'
            : '';
          const escapedText = fullFooterText
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
          ftrXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p>
    <w:pPr>
      ${pBdrXml}
      <w:jc w:val="${jcVal}"/>
      <w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>
    </w:pPr>
    <w:r>
      <w:rPr>
        <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/>
        <w:sz w:val="${szVal}"/>
      </w:rPr>
      <w:t>${escapedText}</w:t>
    </w:r>
  </w:p>
</w:ftr>`;
          unzipped[k] = strToU8(ftrXml);
          modified = true;
        }
      }
    }
  }

  // 3. Process word/numbering.xml to fix multilevel numbering missing parent levels (e.g. 1.1 instead of 0.1)
  if (unzipped['word/document.xml'] && unzipped['word/numbering.xml']) {
    const docXml = strFromU8(unzipped['word/document.xml']);
    let numXml = strFromU8(unzipped['word/numbering.xml']);

    // Collect all numIds and their used ilvl set from document.xml
    const numIdToUsedLevels = new Map<string, Set<number>>();
    const numPrRegex = /<w:numPr>([\s\S]*?)<\/w:numPr>/g;
    let match: RegExpExecArray | null;
    while ((match = numPrRegex.exec(docXml)) !== null) {
      const content = match[1];
      const numIdM = content.match(/<w:numId\b[^>]*w:val="([^"]*)"/);
      const ilvlM = content.match(/<w:ilvl\b[^>]*w:val="([^"]*)"/);
      if (numIdM) {
        const numId = numIdM[1];
        const ilvl = ilvlM ? parseInt(ilvlM[1], 10) : 0;
        if (!numIdToUsedLevels.has(numId)) {
          numIdToUsedLevels.set(numId, new Set());
        }
        numIdToUsedLevels.get(numId)!.add(ilvl);
      }
    }

    // Map numId to abstractNumId
    const numIdToAbstractId = new Map<string, string>();
    const numRegex = /<w:num\b[^>]*w:numId="([^"]*)"[\s\S]*?<w:abstractNumId\b[^>]*w:val="([^"]*)"/g;
    while ((match = numRegex.exec(numXml)) !== null) {
      numIdToAbstractId.set(match[1], match[2]);
    }

    let numModified = false;

    for (const [numId, usedLevels] of numIdToUsedLevels.entries()) {
      const absId = numIdToAbstractId.get(numId);
      if (!absId || usedLevels.size === 0) continue;

      const minLevel = Math.min(...Array.from(usedLevels));
      if (minLevel > 0) {
        // Parent levels L < minLevel are never instantiated in document.xml.
        // In Microsoft Word, an un-instantiated parent level evaluates to its declared start value (e.g. 1).
        // However, docx-preview initializes counters to (start - 1), expecting an ilvl=0 paragraph to increment it.
        // Without an ilvl=0 paragraph, the counter stays at (start - 1), producing "0.1" instead of "1.1".
        // Incrementing start from S to S + 1 causes docx-preview to initialize the counter to S!
        for (let L = 0; L < minLevel; L++) {
          const absNumRegex = new RegExp(`(<w:abstractNum\\b[^>]*w:abstractNumId="${absId}"[\\s\\S]*?)(<\\/w:abstractNum>)`, 'g');
          numXml = numXml.replace(absNumRegex, (_fullAbs: string, absBody: string, absEnd: string) => {
            const lvlRegex = new RegExp(`(<w:lvl\\b[^>]*w:ilvl="${L}"[\\s\\S]*?)(<\\/w:lvl>)`, 'g');
            return absBody.replace(lvlRegex, (_fullLvl: string, lvlContent: string, lvlClose: string) => {
              numModified = true;
              if (lvlContent.includes('<w:start ')) {
                return lvlContent.replace(/(<w:start\b[^>]*w:val=")(\d+)(")/, (_: string, p1: string, val: string, p3: string) => {
                  const newVal = parseInt(val, 10) + 1;
                  return `${p1}${newVal}${p3}`;
                }) + lvlClose;
              } else {
                return lvlContent.replace(/(<w:lvl\b[^>]*>)/, '$1<w:start w:val="2"/>') + lvlClose;
              }
            }) + absEnd;
          });

          // Also adjust any startOverride in w:num
          const numOverrideRegex = new RegExp(`(<w:num\\b[^>]*w:numId="${numId}"[\\s\\S]*?<w:lvlOverride\\b[^>]*w:ilvl="${L}"[\\s\\S]*?<w:startOverride\\b[^>]*w:val=")(\\d+)(")`, 'g');
          numXml = numXml.replace(numOverrideRegex, (_: string, p1: string, val: string, p3: string) => {
            numModified = true;
            const newVal = parseInt(val, 10) + 1;
            return `${p1}${newVal}${p3}`;
          });
        }
      }
    }

    if (numModified) {
      unzipped['word/numbering.xml'] = strToU8(numXml);
      modified = true;
    }
  }

  if (!modified) {
    return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
  }

  const zippedU8 = zipSync(unzipped);
  return zippedU8.buffer.slice(zippedU8.byteOffset, zippedU8.byteOffset + zippedU8.byteLength) as ArrayBuffer;
}

/**
 * Shared fidelity CSS enhancing font metric fallbacks, paragraph justify spacing, and table bounds.
 */
export const DOCX_FIDELITY_STYLES_CSS = `
  @font-face {
    font-family: 'Times New Roman';
    src: local('Times New Roman'), local('Tinos'), local('Liberation Serif'), local('Nimbus Roman');
    font-display: swap;
  }

  @font-face {
    font-family: 'Calibri';
    src: local('Calibri'), local('Carlito');
    font-display: swap;
  }

  @font-face {
    font-family: 'Cambria';
    src: local('Cambria'), local('Caladea');
    font-display: swap;
  }

  @font-face {
    font-family: 'Arial';
    src: local('Arial'), local('Arimo');
    font-display: swap;
  }

  .docx-wrapper, .word-docx-high-fidelity-wrapper, section.docx {
    text-rendering: geometricPrecision !important;
    -webkit-font-smoothing: antialiased !important;
  }

  section.docx p {
    text-justify: inter-word;
    word-break: normal;
    overflow-wrap: break-word;
    font-feature-settings: "kern" 1, "liga" 1;
  }

  section.docx table {
    max-width: 100% !important;
    border-collapse: collapse !important;
    box-sizing: border-box !important;
  }

  section.docx td, section.docx th {
    box-sizing: border-box !important;
    word-break: break-word;
    overflow-wrap: break-word;
  }

  section.docx article[style*="column-count"] p {
    margin-inline-end: 0pt !important;
    margin-right: 0pt !important;
    max-width: 100% !important;
    box-sizing: border-box !important;
  }

  .lumea-grid-cols {
    min-width: 0 !important;
    width: 100% !important;
  }

  .lumea-docx-col {
    min-width: 0 !important;
    max-width: 100% !important;
    box-sizing: border-box !important;
  }

  .lumea-docx-col p {
    width: 100% !important;
    max-width: 100% !important;
    white-space: normal !important;
    word-break: normal !important;
  }

  .lumea-docx-col p span {
    white-space: normal !important;
  }

  .lumea-docx-col img {
    max-width: 100% !important;
    height: auto !important;
    box-sizing: border-box !important;
  }

  section.docx svg,
  section.docx foreignObject {
    overflow: visible !important;
  }
`;

function parseCssLengthToPx(val: string | null | undefined): number {
  if (!val) return 0;
  const trimmed = val.trim();
  const num = parseFloat(trimmed);
  if (Number.isNaN(num)) return 0;
  if (trimmed.endsWith('pt')) return num * (96 / 72);
  if (trimmed.endsWith('in')) return num * 96;
  if (trimmed.endsWith('cm')) return num * 37.79527559;
  if (trimmed.endsWith('mm')) return num * 3.779527559;
  return num;
}

/**
 * Post-processes rendered docx DOM elements to guarantee exact positioning of full-page scanned
 * documents, approval sheets, stamps, and signatures without unwanted paragraph offsets or double-text.
 * Also applies metric font fallbacks, justify typography polishing, and table boundary locking.
 */
export function fixRenderedDocxDom(container: HTMLElement): void {
  // Inject fidelity styling rules if not present
  if (typeof document !== 'undefined') {
    if (!container.querySelector('#lumea-docx-fidelity-styles')) {
      const styleEl = document.createElement('style');
      styleEl.id = 'lumea-docx-fidelity-styles';
      styleEl.textContent = DOCX_FIDELITY_STYLES_CSS;
      container.prepend(styleEl);
    }
  }

  // 0a. Convert any <div> inside <p> (outside <foreignObject>) into <span> so that
  //     innerHTML serialization in printDocxVector() never auto-closes <p> and ejects drawings/VML shapes.
  const paraDivs = Array.from(container.querySelectorAll<HTMLElement>('p div')).filter(
    (d) => !d.closest('foreignObject')
  );
  for (const d of paraDivs) {
    const span = document.createElement('span');
    if (d.id) span.id = d.id;
    if (d.className) span.className = d.className;
    const styleAttr = d.getAttribute('style');
    if (styleAttr) span.setAttribute('style', styleAttr);
    if (!span.style.display) {
      span.style.display = 'inline-block';
    }
    while (d.firstChild) {
      span.appendChild(d.firstChild);
    }
    d.replaceWith(span);
  }

  // 0b. Merge orphan image-only sections (where docx-preview split anchored <w:drawing> before <w:br w:type="page"/>
  //     onto a mostly-blank page while its "Gambar N" caption sits on the next section).
  const initialSections = Array.from(container.querySelectorAll<HTMLElement>('section.docx'));
  if (initialSections.length > 1) {
    for (let i = 0; i < initialSections.length - 1; i++) {
      const sec = initialSections[i];
      const nextSec = initialSections[i + 1];
      if (!sec.parentElement || !nextSec.parentElement) continue;

      const secArticles = Array.from(sec.querySelectorAll<HTMLElement>('article'));
      const articleText = secArticles.map((a) => a.textContent || '').join('').trim();
      if (articleText.length > 0) continue;
      if (sec.querySelector('article table, article svg')) continue;

      const orphanImgs = Array.from(sec.querySelectorAll<HTMLImageElement>('article img'));
      if (orphanImgs.length === 0 || orphanImgs.length > 3) continue;

      const hasFullPage = orphanImgs.some((img) => {
        const w = parseFloat(img.style.width) || 0;
        const h = parseFloat(img.style.height) || 0;
        return w >= 450 && h >= 650;
      });
      if (hasFullPage) continue;

      const nextArticle = nextSec.querySelector<HTMLElement>('article');
      if (!nextArticle) continue;

      const hasPrecedingMedia = (captionP: HTMLElement): boolean => {
        if (captionP.querySelector('img, svg')) return true;
        let prev = captionP.previousElementSibling as HTMLElement | null;
        let steps = 0;
        while (prev && steps < 2) {
          if (prev.querySelector('img, svg')) return true;
          if ((prev.textContent || '').trim().length > 0) break;
          prev = prev.previousElementSibling as HTMLElement | null;
          steps++;
        }
        return false;
      };

      for (const orphanImg of orphanImgs) {
        const nextParas = Array.from(nextArticle.querySelectorAll<HTMLParagraphElement>('p'));
        const targetCaption = nextParas.find(
          (p) => /^(Gambar|Figure|Fig\.?)\s*\d+/i.test((p.textContent || '').trim()) && !hasPrecedingMedia(p)
        );

        const wrapperP = document.createElement('p');
        wrapperP.style.setProperty('text-align', 'center', 'important');
        wrapperP.style.setProperty('margin', '4px 0', 'important');
        wrapperP.style.setProperty('text-indent', '0', 'important');

        orphanImg.style.setProperty('position', 'static', 'important');
        orphanImg.style.setProperty('left', '0', 'important');
        orphanImg.style.setProperty('top', '0', 'important');
        orphanImg.style.setProperty('max-width', '100%', 'important');
        orphanImg.style.setProperty('max-height', '155px', 'important');
        orphanImg.style.setProperty('width', 'auto', 'important');
        orphanImg.style.setProperty('height', 'auto', 'important');
        orphanImg.style.setProperty('object-fit', 'contain', 'important');
        orphanImg.style.setProperty('display', 'block', 'important');
        orphanImg.style.setProperty('margin', '0 auto', 'important');

        wrapperP.appendChild(orphanImg);

        if (targetCaption && targetCaption.parentElement) {
          // If the target caption (or an empty spacer paragraph directly above it) has a column-break marker,
          // transfer the column-break marker onto wrapperP so the image and its caption stay together in Column 2.
          const captionColBr = targetCaption.querySelector('[id^="lumea_col_break_"]');
          if (captionColBr) {
            wrapperP.prepend(captionColBr);
          }

          // Remove empty spacer paragraphs directly above the caption that Word used for the floating anchor
          let prev = targetCaption.previousElementSibling as HTMLElement | null;
          while (
            prev &&
            prev.tagName === 'P' &&
            (prev.textContent || '').trim().length === 0 &&
            !prev.querySelector('img, svg, table')
          ) {
            const prevColBr = prev.querySelector('[id^="lumea_col_break_"]');
            if (prevColBr) {
              wrapperP.prepend(prevColBr);
            }
            const toRemove = prev;
            prev = prev.previousElementSibling as HTMLElement | null;
            toRemove.remove();
          }
          targetCaption.parentElement.insertBefore(wrapperP, targetCaption);
        } else {
          nextArticle.prepend(wrapperP);
        }
      }

      // Clear any continuous-section merge marker on nextSec since it just merged with sec
      nextSec.querySelectorAll('[id^="lumea_cont_sect_"]').forEach((el) => el.remove());
      sec.remove();
    }
  }

  // 0c. Merge continuous sections (<w:type w:val="continuous"/>, marked with lumea_cont_sect_*)
  //     into the preceding section so mid-page column switches (e.g. Page 5 1-col Gambar 4 -> 2-col Gambar 3)
  //     render on the same physical page instead of splitting onto an extra page.
  const postOrphanSections = Array.from(container.querySelectorAll<HTMLElement>('section.docx'));
  if (postOrphanSections.length > 1) {
    for (let i = 1; i < postOrphanSections.length; i++) {
      const sec = postOrphanSections[i];
      if (!sec.parentElement || !sec.querySelector('[id^="lumea_cont_sect_"]')) continue;
      const prevSec = sec.previousElementSibling as HTMLElement | null;
      if (!prevSec || !prevSec.classList.contains('docx')) continue;

      const prevArticles = Array.from(prevSec.querySelectorAll<HTMLElement>('article'));
      for (const prevArt of prevArticles) {
        prevArt.style.setProperty('margin-bottom', '4pt', 'important');
        // Trim trailing empty paragraphs at the end of prevArt
        while (
          prevArt.lastElementChild &&
          prevArt.lastElementChild.tagName === 'P' &&
          (prevArt.lastElementChild.textContent || '').trim().length === 0 &&
          !prevArt.lastElementChild.querySelector('img, svg, table')
        ) {
          prevArt.lastElementChild.remove();
        }
      }

      const prevFooter = prevSec.querySelector('footer');
      const secArticles = Array.from(sec.querySelectorAll<HTMLElement>('article'));
      for (const art of secArticles) {
        if (prevFooter) {
          prevSec.insertBefore(art, prevFooter);
        } else {
          prevSec.appendChild(art);
        }
      }

      sec.querySelectorAll('[id^="lumea_cont_sect_"]').forEach((el) => el.remove());
      sec.remove();
    }
  }

  const sections = Array.from(container.querySelectorAll<HTMLElement>('section.docx'));

  for (const sec of sections) {
    sec.style.setProperty('position', 'relative', 'important');
    sec.style.setProperty('overflow', 'hidden', 'important');
    sec.style.setProperty('box-sizing', 'border-box', 'important');

    // 1. Table & Cell boundary normalization
    const tables = Array.from(sec.querySelectorAll<HTMLTableElement>('table'));
    for (const tbl of tables) {
      tbl.style.setProperty('max-width', '100%', 'important');
      tbl.style.setProperty('border-collapse', 'collapse', 'important');
      tbl.style.setProperty('box-sizing', 'border-box', 'important');
    }

    const cells = Array.from(sec.querySelectorAll<HTMLTableCellElement>('td, th'));
    for (const cell of cells) {
      cell.style.setProperty('box-sizing', 'border-box', 'important');
      cell.style.setProperty('word-break', 'break-word');
      cell.style.setProperty('overflow-wrap', 'break-word');
    }

    // 2. Justify polishing for smooth academic & formal typography
    const paras = Array.from(sec.querySelectorAll<HTMLParagraphElement>('p'));
    for (const p of paras) {
      p.style.setProperty('text-justify', 'inter-word');
      p.style.setProperty('word-break', 'normal');
      p.style.setProperty('overflow-wrap', 'break-word');
    }

    // 2b. Multi-column layout (2-column journal/paper) stabilization & explicit column breaks
    const articles = Array.from(sec.querySelectorAll<HTMLElement>('article'));
    for (const art of articles) {
      const colCount = parseInt(art.style.columnCount || '1', 10);
      const isMultiCol = colCount > 1 || art.classList.contains('lumea-grid-cols');
      if (isMultiCol) {
        // Unconditionally clamp right indents in multi-column articles (including class-based negative right margins
        // from word/styles.xml) so paragraphs never stretch across the column gap into the right column.
        const colParas = Array.from(art.querySelectorAll<HTMLParagraphElement>('p'));
        for (const p of colParas) {
          p.style.setProperty('margin-inline-end', '0px', 'important');
          p.style.setProperty('margin-right', '0px', 'important');
          const ms = parseCssLengthToPx(p.style.marginInlineStart || p.style.marginLeft);
          if (ms < 0) {
            p.style.setProperty('margin-inline-start', '0px', 'important');
            p.style.setProperty('margin-left', '0px', 'important');
          }
          p.style.setProperty('max-width', '100%', 'important');
          p.style.setProperty('box-sizing', 'border-box', 'important');
        }

        // Fit tables proportionally inside column width so right columns never get clipped
        const colTables = Array.from(art.querySelectorAll<HTMLTableElement>('table'));
        for (const tbl of colTables) {
          tbl.style.setProperty('width', '100%', 'important');
          tbl.style.setProperty('max-width', '100%', 'important');
          tbl.style.setProperty('table-layout', 'fixed', 'important');
          tbl.style.setProperty('float', 'none', 'important');
          tbl.style.setProperty('margin-left', '0', 'important');
          tbl.style.setProperty('margin-right', '0', 'important');

          const cols = Array.from(tbl.querySelectorAll<HTMLTableColElement>('colgroup > col'));
          if (cols.length > 0) {
            const colWidths = cols.map((c) => Math.max(12, parseCssLengthToPx(c.style.width) || 40));
            const totalW = colWidths.reduce((acc, w) => acc + w, 0);
            if (totalW > 0) {
              cols.forEach((c, idx) => {
                const pct = ((colWidths[idx] / totalW) * 100).toFixed(2);
                c.style.setProperty('width', `${pct}%`, 'important');
              });
            }
          }
        }

        // Convert 2-column articles with explicit Word column breaks (<w:br w:type="column"/>)
        // into an exact 2-column CSS Grid so Chromium never fragments diagrams across columns or mis-balances columns.
        if (colCount === 2 && !art.classList.contains('lumea-grid-cols')) {
          const directChildren = Array.from(art.children) as HTMLElement[];
          const breakIdx = directChildren.findIndex((ch) =>
            Boolean(ch.querySelector('[id^="lumea_col_break_"]'))
          );
          if (breakIdx !== -1) {
            const colGap = art.style.columnGap || '18pt';
            const col1 = document.createElement('div');
            col1.className = 'lumea-docx-col';
            col1.style.setProperty('min-width', '0', 'important');
            col1.style.setProperty('max-width', '100%', 'important');
            col1.style.setProperty('box-sizing', 'border-box', 'important');

            const col2 = document.createElement('div');
            col2.className = 'lumea-docx-col';
            col2.style.setProperty('min-width', '0', 'important');
            col2.style.setProperty('max-width', '100%', 'important');
            col2.style.setProperty('box-sizing', 'border-box', 'important');

            for (let c = 0; c < breakIdx; c++) {
              col1.appendChild(directChildren[c]);
            }
            for (let c = breakIdx; c < directChildren.length; c++) {
              col2.appendChild(directChildren[c]);
            }

            const isEmptySpacerP = (el: Element | null): boolean =>
              Boolean(
                el &&
                  el.tagName === 'P' &&
                  (el.textContent || '').trim().length === 0 &&
                  !el.querySelector('img, svg, table')
              );

            while (isEmptySpacerP(col1.lastElementChild)) {
              col1.lastElementChild!.remove();
            }
            while (isEmptySpacerP(col2.firstElementChild)) {
              col2.firstElementChild!.remove();
            }
            while (isEmptySpacerP(col2.lastElementChild)) {
              col2.lastElementChild!.remove();
            }

            for (const col of [col1, col2]) {
              for (const p of Array.from(col.querySelectorAll<HTMLParagraphElement>('p'))) {
                p.style.setProperty('white-space', 'normal', 'important');
                p.style.setProperty('word-break', 'normal', 'important');
                p.style.setProperty('max-width', '100%', 'important');
                p.style.setProperty('box-sizing', 'border-box', 'important');
                for (const span of Array.from(p.querySelectorAll<HTMLSpanElement>('span'))) {
                  span.style.setProperty('white-space', 'normal', 'important');
                }
              }
              for (const img of Array.from(col.querySelectorAll<HTMLImageElement>('img'))) {
                img.style.setProperty('max-width', '100%', 'important');
                img.style.setProperty('height', 'auto', 'important');
                img.style.setProperty('box-sizing', 'border-box', 'important');
              }
            }

            art.appendChild(col1);
            art.appendChild(col2);
            art.classList.add('lumea-grid-cols');
            art.style.setProperty('column-count', 'unset', 'important');
            art.style.setProperty('display', 'grid', 'important');
            art.style.setProperty('grid-template-columns', 'minmax(0, 1fr) minmax(0, 1fr)', 'important');
            art.style.setProperty('column-gap', colGap, 'important');
            art.style.setProperty('align-items', 'start', 'important');
            art.style.setProperty('width', '100%', 'important');
          }
        }
      }
    }

    // 3. Full-page scan and drawing alignments
    const secRect = sec.getBoundingClientRect();
    const styleAttr = sec.getAttribute('style') || '';
    const widthMatch = styleAttr.match(/width:\s*([0-9.]+)pt/i);
    const heightMatch = styleAttr.match(/min-height:\s*([0-9.]+)pt/i);

    const widthPt = widthMatch ? parseFloat(widthMatch[1]) : 595.3;
    const heightPt = heightMatch ? parseFloat(heightMatch[1]) : 841.9;
    const secWPx = secRect.width > 0 ? secRect.width : Math.round((widthPt * 96) / 72);
    const secHPx = secRect.height > 0 ? secRect.height : Math.round((heightPt * 96) / 72);

    const imgs = Array.from(sec.querySelectorAll<HTMLImageElement>('img'));
    let fullPageImg: HTMLImageElement | null = null;

    for (const img of imgs) {
      const styleW = parseFloat(img.style.width) || 0;
      const styleH = parseFloat(img.style.height) || 0;
      const isPtW = img.style.width?.includes('pt');
      const isPtH = img.style.height?.includes('pt');
      const pxW = isPtW ? styleW * (96 / 72) : styleW || img.naturalWidth || 0;
      const pxH = isPtH ? styleH * (96 / 72) : styleH || img.naturalHeight || 0;

      // Identify full-page scanned documents (e.g., Lembar Pernyataan, Persetujuan, Pengesahan)
      if ((styleW >= 450 && styleH >= 650) || (pxW >= secWPx * 0.7 && pxH >= secHPx * 0.7)) {
        fullPageImg = img;
        break;
      }
    }

    if (fullPageImg) {
      // Pin full-page scanned image exactly to the section bounds
      fullPageImg.style.setProperty('position', 'absolute', 'important');
      fullPageImg.style.setProperty('left', '0', 'important');
      fullPageImg.style.setProperty('top', '0', 'important');
      fullPageImg.style.setProperty('width', '100%', 'important');
      fullPageImg.style.setProperty('height', '100%', 'important');
      fullPageImg.style.setProperty('object-fit', 'fill', 'important');
      fullPageImg.style.setProperty('z-index', '10', 'important');
      fullPageImg.style.setProperty('margin', '0', 'important');

      // Neutralize parent relative positioning wrapper
      let parent = fullPageImg.parentElement;
      while (parent && parent !== sec && parent.tagName !== 'ARTICLE') {
        if (parent.tagName === 'DIV' || parent.tagName === 'SPAN') {
          parent.style.setProperty('position', 'static', 'important');
          parent.style.setProperty('width', '0', 'important');
          parent.style.setProperty('height', '0', 'important');
          parent.style.setProperty('margin', '0', 'important');
          parent.style.setProperty('padding', '0', 'important');
        }
        parent = parent.parentElement;
      }

      // Hide duplicate/redundant header icons in the same section since the full scan has everything
      for (const img of imgs) {
        if (img !== fullPageImg) {
          img.style.setProperty('display', 'none', 'important');
        }
      }

      // Ensure underlying draft text does not stick out or peek through
      const draftEls = sec.querySelectorAll<HTMLElement>('article, p');
      draftEls.forEach((art) => {
        art.style.setProperty('position', 'relative', 'important');
        art.style.setProperty('z-index', '1', 'important');
      });
    } else {
      // 4. Non-full-page images & wrapNone 0x0 containers
      // Distinguish between single standalone anchored screenshots (like Gambar 17) vs multi-shape diagrams/table cells
      const hostToZeroDivImgs = new Map<HTMLElement, Array<{ div: HTMLElement; img: HTMLImageElement }>>();

      for (const img of imgs) {
        const inTableCell = Boolean(img.closest('td, th'));
        const inMultiCol = Boolean(img.closest('article[style*="column-count"]'));
        const parentDiv = img.parentElement as HTMLElement | null;
        const isZeroWrapper =
          Boolean(parentDiv && (parentDiv.tagName === 'DIV' || parentDiv.tagName === 'SPAN')) &&
          parentDiv!.style.width === '0px' &&
          parentDiv!.style.height === '0px';

        if (isZeroWrapper && parentDiv) {
          const host = (img.closest('p, td, th') as HTMLElement | null) || parentDiv.parentElement;
          const hostImgs = host ? Array.from(host.querySelectorAll('img')) : [img];
          const hostSvgs = host ? Array.from(host.querySelectorAll('svg')) : [];
          const wPx = parseCssLengthToPx(img.style.width) || img.naturalWidth || 0;
          const hPx = parseCssLengthToPx(img.style.height) || img.naturalHeight || 0;

          // Single large standalone screenshot (e.g. Gambar 17): flow inline so it sits above its caption
          if (!inTableCell && hostImgs.length === 1 && hostSvgs.length === 0 && wPx >= 110 && hPx >= 110) {
            parentDiv.style.setProperty('width', 'auto', 'important');
            parentDiv.style.setProperty('max-width', '100%', 'important');
            parentDiv.style.setProperty('height', 'auto', 'important');
            parentDiv.style.setProperty('position', 'static', 'important');
            parentDiv.style.setProperty('left', 'auto', 'important');
            parentDiv.style.setProperty('top', 'auto', 'important');
            parentDiv.style.setProperty('display', 'block', 'important');
            parentDiv.style.setProperty('margin', '4px auto', 'important');
            parentDiv.style.setProperty('text-align', 'center', 'important');

            img.style.setProperty('position', 'static', 'important');
            img.style.setProperty('left', '0', 'important');
            img.style.setProperty('top', '0', 'important');
            img.style.setProperty('max-width', '100%', 'important');
            img.style.setProperty('max-height', '175px', 'important');
            img.style.setProperty('width', 'auto', 'important');
            img.style.setProperty('height', 'auto', 'important');
            img.style.setProperty('object-fit', 'contain', 'important');
            img.style.setProperty('display', 'block', 'important');
            img.style.setProperty('margin', '0 auto', 'important');
          } else {
            // Diagram shape or table cell shape (Gambar 1–6): preserve exact 2D (left, top) coordinates
            // and place background shape behind text spans (respecting Word behindDoc="1")
            parentDiv.style.setProperty('z-index', '0', 'important');
            if (host) {
              const textSpans = Array.from(host.querySelectorAll<HTMLElement>('span'));
              for (const sp of textSpans) {
                if (!sp.querySelector('div, img, svg') && (sp.textContent || '').trim().length > 0) {
                  sp.style.setProperty('position', 'relative', 'important');
                  sp.style.setProperty('z-index', '2', 'important');
                }
              }
              if (!inTableCell && host.tagName === 'P') {
                if (!hostToZeroDivImgs.has(host)) {
                  hostToZeroDivImgs.set(host, []);
                }
                hostToZeroDivImgs.get(host)!.push({ div: parentDiv, img });
              }
            }
          }
        } else if (inMultiCol || inTableCell) {
          // Normal inline images inside columns or table cells
          if (parentDiv && parentDiv.tagName === 'DIV') {
            parentDiv.style.setProperty('max-width', '100%', 'important');
          }
          img.style.setProperty('max-width', '100%', 'important');
          img.style.setProperty('height', 'auto', 'important');
        }
      }

      // 5. VML / SVG shapes & 2D diagram bounding-box reservation:
      // Convert any <p> inside <foreignObject> to <div> so innerHTML serialization in print/export
      // never auto-closes outer <p> elements, AND hoist <foreignObject> out of leaf <image>/<rect>/<ellipse>
      // into its parent <svg> so browsers always render the textbox text on top of the shape.
      const allForeignObjs = Array.from(sec.querySelectorAll('foreignObject'));
      for (const fo of allForeignObjs) {
        fo.setAttribute('x', '0');
        fo.setAttribute('y', '0');
        fo.setAttribute('width', '100%');
        fo.setAttribute('height', '100%');
        fo.style?.setProperty('overflow', 'visible', 'important');
        const innerParas = Array.from(fo.querySelectorAll('p'));
        for (const innerP of innerParas) {
          const replacementDiv = document.createElement('div');
          if (innerP.className) replacementDiv.className = innerP.className;
          const pStyle = innerP.getAttribute('style');
          if (pStyle) replacementDiv.setAttribute('style', pStyle);
          replacementDiv.style.setProperty('margin', '0');
          while (innerP.firstChild) {
            replacementDiv.appendChild(innerP.firstChild);
          }
          innerP.replaceWith(replacementDiv);
        }
        const svgParent = fo.closest('svg');
        if (
          svgParent &&
          fo.parentElement &&
          (fo.parentElement as Element) !== svgParent &&
          fo.parentElement.tagName.toLowerCase() !== 'g'
        ) {
          svgParent.appendChild(fo);
        }
      }

      // Ensure VML <line> and <rect>/<ellipse> elements inside SVG have visible strokes and inject custom <path> for --vml-d
      const allSvgLines = Array.from(sec.querySelectorAll<SVGLineElement>('svg line'));
      for (const ln of allSvgLines) {
        const strokeAttr = ln.getAttribute('stroke');
        if (!strokeAttr || strokeAttr === 'null' || strokeAttr === 'none') {
          ln.setAttribute('stroke', '#333333');
        }
        if (!ln.getAttribute('stroke-width')) {
          ln.setAttribute('stroke-width', '1px');
        }
      }

      const allSvgRectsEllipses = Array.from(sec.querySelectorAll<SVGElement>('svg rect, svg ellipse'));
      for (const shapeEl of allSvgRectsEllipses) {
        const strokeAttr = shapeEl.getAttribute('stroke');
        if (strokeAttr && strokeAttr !== 'null' && strokeAttr !== 'none' && !shapeEl.getAttribute('stroke-width')) {
          shapeEl.setAttribute('stroke-width', '1px');
        }
      }

      // Group top-level <svg> elements by their enclosing <p> or <td>
      const topSvgs = Array.from(sec.querySelectorAll<SVGSVGElement>('svg')).filter(
        (svg) => !svg.parentElement?.closest('svg')
      );
      const hostToSvgs = new Map<HTMLElement, SVGSVGElement[]>();
      for (const svg of topSvgs) {
        const rawStyle = svg.getAttribute('style') || '';
        const dMatch = rawStyle.match(/--vml-d\s*:\s*([^;]+)/);
        if (dMatch) {
          const vbMatch = rawStyle.match(/--vml-vb\s*:\s*([^;]+)/);
          const fillMatch = rawStyle.match(/--vml-fill\s*:\s*([^;]+)/);
          const strokeMatch = rawStyle.match(/--vml-stroke\s*:\s*([^;]+)/);
          const swMatch = rawStyle.match(/--vml-sw\s*:\s*([^;]+)/);
          const dashMatch = rawStyle.match(/--vml-dash\s*:\s*([^;]+)/);

          if (vbMatch) {
            svg.setAttribute('viewBox', vbMatch[1].trim());
            svg.setAttribute('preserveAspectRatio', 'none');
          }
          const gTarget = svg.querySelector('g') || svg;
          if (!gTarget.querySelector('path.lumea-vml-path')) {
            const pathEl = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            pathEl.setAttribute('class', 'lumea-vml-path');
            pathEl.setAttribute('d', dMatch[1].trim());
            pathEl.setAttribute('fill', fillMatch ? fillMatch[1].trim() : 'none');
            pathEl.setAttribute('stroke', strokeMatch ? strokeMatch[1].trim() : '#000000');
            pathEl.setAttribute('stroke-width', swMatch ? swMatch[1].trim() : '0.75pt');
            pathEl.setAttribute('vector-effect', 'non-scaling-stroke');
            if (dashMatch) {
              pathEl.setAttribute('stroke-dasharray', '4 2');
            }
            gTarget.prepend(pathEl);
          }
        }

        const host =
          (svg.closest('p, td, th') as HTMLElement | null) ||
          (svg.parentElement as HTMLElement | null);
        if (!host) continue;
        if (!hostToSvgs.has(host)) {
          hostToSvgs.set(host, []);
        }
        hostToSvgs.get(host)!.push(svg);
      }

      const secPadLeftPx = parseCssLengthToPx(sec.style.paddingLeft);
      const secPadTopPx = parseCssLengthToPx(sec.style.paddingTop);

      const allDiagramHosts = new Set<HTMLElement>([
        ...Array.from(hostToSvgs.keys()),
        ...Array.from(hostToZeroDivImgs.keys()),
      ]);

      for (const host of allDiagramHosts) {
        const svgs = hostToSvgs.get(host) || [];
        const zeroDivs = hostToZeroDivImgs.get(host) || [];
        const tdCell = host.closest('td, th') as HTMLElement | null;
        const inTableCell = Boolean(tdCell);

        if (inTableCell && tdCell) {
          tdCell.style.setProperty('position', 'relative', 'important');
          if (host.tagName === 'P') {
            host.style.setProperty('position', 'static', 'important');
          }
        }

        const hostMarginLeftPx =
          !inTableCell && host.tagName === 'P'
            ? parseCssLengthToPx(host.style.marginInlineStart || host.style.marginLeft)
            : 0;
        const hostMarginTopPx =
          !inTableCell && host.tagName === 'P' ? parseCssLengthToPx(host.style.marginTop) : 0;

        let minX = Infinity;
        let minY = Infinity;
        let maxY = 0;
        let hasPositionedItem = false;
        let hasPageRelH = false;
        let allPageRelV = svgs.length > 0;

        const svgMetrics: Array<{
          svg: SVGSVGElement;
          xPx: number;
          yPx: number;
          wPx: number;
          hPx: number;
        }> = [];

        for (const svg of svgs) {
          // Ensure intermediate <span> wrappers do not create an offset containing block
          let pSpan = svg.parentElement as HTMLElement | null;
          while (pSpan && pSpan !== host && pSpan !== tdCell && pSpan.tagName === 'SPAN') {
            pSpan.style.setProperty('position', 'static', 'important');
            pSpan = pSpan.parentElement;
          }

          const s = svg.style;
          const rawStyle = svg.getAttribute('style') || '';
          const getStyleVal = (prop: string, cssVal: string): string => {
            if (cssVal) return cssVal;
            const m = rawStyle.match(new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`, 'i'));
            return m ? m[1].trim() : '';
          };

          const posVal = getStyleVal('position', s.position).toLowerCase();
          const isAbs = posVal === 'absolute';
          const isPageRelH = /mso-position-horizontal-relative\s*:\s*page/i.test(rawStyle);
          const isPageRelV = /mso-position-vertical-relative\s*:\s*page/i.test(rawStyle);
          if (isPageRelH) hasPageRelH = true;
          if (!isPageRelV) allPageRelV = false;

          let xPx =
            parseCssLengthToPx(getStyleVal('margin-left', s.marginLeft)) +
            parseCssLengthToPx(getStyleVal('left', s.left));
          let yPx =
            parseCssLengthToPx(getStyleVal('margin-top', s.marginTop)) +
            parseCssLengthToPx(getStyleVal('top', s.top));

          if (!inTableCell && isPageRelH && svg.getAttribute('data-lumea-page-h') !== '1') {
            xPx -= secPadLeftPx + hostMarginLeftPx;
            s.setProperty('margin-left', `${Math.round(xPx)}px`, 'important');
            s.setProperty('left', '0px', 'important');
            svg.setAttribute('data-lumea-page-h', '1');
          }
          if (!inTableCell && isPageRelV && svg.getAttribute('data-lumea-page-v') !== '1') {
            yPx -= secPadTopPx + hostMarginTopPx;
            s.setProperty('margin-top', `${Math.round(yPx)}px`, 'important');
            s.setProperty('top', '0px', 'important');
            svg.setAttribute('data-lumea-page-v', '1');
          }

          const wPx =
            parseCssLengthToPx(getStyleVal('width', s.width)) ||
            parseFloat(svg.getAttribute('width') || '0') ||
            100;
          const hPx =
            parseCssLengthToPx(getStyleVal('height', s.height)) ||
            parseFloat(svg.getAttribute('height') || '0') ||
            32;

          if (wPx > 0 && hPx > 0) {
            const ceilW = Math.ceil(wPx);
            const ceilH = Math.ceil(hPx);
            svg.setAttribute('width', `${ceilW}`);
            svg.setAttribute('height', `${ceilH}`);
            s.setProperty('width', `${ceilW}px`, 'important');
            s.setProperty('height', `${ceilH}px`, 'important');
            s.setProperty('overflow', 'visible', 'important');

            // Prevent docx-preview's asynchronous requestAnimationFrame getBBox() callback from clobbering SVG width/height
            if (svg.firstElementChild) {
              (
                svg.firstElementChild as unknown as {
                  getBBox?: () => { x: number; y: number; width: number; height: number };
                }
              ).getBBox = () => ({ x: 0, y: 0, width: ceilW, height: ceilH });
            }
          }

          if (isAbs) {
            hasPositionedItem = true;
            minX = Math.min(minX, xPx);
            minY = Math.min(minY, yPx);
            maxY = Math.max(maxY, yPx + hPx);
            svgMetrics.push({ svg, xPx, yPx, wPx, hPx });
          }
        }

        const zeroDivMetrics: Array<{
          div: HTMLElement;
          divTopPx: number;
          yStartPx: number;
          hPx: number;
        }> = [];

        for (const { div, img } of zeroDivs) {
          const divTopPx = parseCssLengthToPx(div.style.top);
          const imgTopPx = parseCssLengthToPx(img.style.top);
          const hPx = parseCssLengthToPx(img.style.height) || img.naturalHeight || 28;
          const yStartPx = divTopPx + imgTopPx;
          hasPositionedItem = true;
          allPageRelV = false;
          minY = Math.min(minY, yStartPx);
          maxY = Math.max(maxY, yStartPx + hPx);
          zeroDivMetrics.push({ div, divTopPx, yStartPx, hPx });
        }

        // Only reserve vertical min-height on body paragraphs (never inside table cells or page-relative floating overlays)
        if (!inTableCell && hasPositionedItem && (svgMetrics.length > 0 || zeroDivMetrics.length > 0)) {
          host.style.setProperty('position', 'relative', 'important');

          const shiftX = !hasPageRelH && minX < 0 && minX !== Infinity ? -minX : 0;
          const shiftY = !allPageRelV && minY < 0 && minY >= -50 && minY !== Infinity ? -minY : 0;

          if (shiftX > 0 || shiftY > 0) {
            for (const item of svgMetrics) {
              if (shiftX > 0) {
                item.svg.style.setProperty('margin-left', `${Math.round(item.xPx + shiftX)}px`, 'important');
                item.svg.style.setProperty('left', '0px', 'important');
              }
              if (shiftY > 0) {
                item.svg.style.setProperty('margin-top', `${Math.round(item.yPx + shiftY)}px`, 'important');
                item.svg.style.setProperty('top', '0px', 'important');
              }
            }
            if (shiftY > 0) {
              for (const item of zeroDivMetrics) {
                item.div.style.setProperty('top', `${Math.round(item.divTopPx + shiftY)}px`, 'important');
              }
            }
          }

          if (!allPageRelV && minY >= -100 && maxY > 16) {
            const requiredHeightPx = Math.ceil(maxY + shiftY + 8);
            host.style.setProperty('min-height', `${requiredHeightPx}px`, 'important');
            if (host.tagName === 'P') {
              host.style.setProperty('margin-bottom', '6px', 'important');
            }
          }
        }
      }

      // 6. In multi-section documents (where each section.docx is 1 page), ensure content fits inside
      //    the page height without bottom clipping or spilling onto extra blank pages.
      if (sections.length > 1) {
        const targetHPx = Math.round((heightPt * 96) / 72);
        const currentScrollH = sec.scrollHeight;
        if (currentScrollH > targetHPx + 6) {
          const padTopPx = parseCssLengthToPx(sec.style.paddingTop);
          const padBottomPx = parseCssLengthToPx(sec.style.paddingBottom);
          if (padTopPx > 24 && padBottomPx > 24) {
            sec.style.setProperty('padding-top', `${Math.max(20, Math.round(padTopPx * 0.65))}px`, 'important');
            sec.style.setProperty('padding-bottom', `${Math.max(20, Math.round(padBottomPx * 0.65))}px`, 'important');
          }
          const afterPadScrollH = sec.scrollHeight;
          if (afterPadScrollH > targetHPx + 6) {
            const zoomFactor = Math.max(0.75, (targetHPx - 8) / afterPadScrollH);
            for (const art of articles) {
              art.style.setProperty('zoom', zoomFactor.toFixed(3), 'important');
            }
          }
        }
      }
    }
  }

  // 7. Pin footers to the bottom of each section.docx and update sequential page numbers (e.g. 439..448)
  let basePageNum: number | null = null;
  let baseSecIdx = 0;
  sections.forEach((sec, idx) => {
    const ftr = sec.querySelector<HTMLElement>('footer');
    if (!ftr) return;
    ftr.style.setProperty('position', 'absolute', 'important');
    ftr.style.setProperty('bottom', '14pt', 'important');
    ftr.style.setProperty('left', sec.style.paddingLeft || '78pt', 'important');
    ftr.style.setProperty('right', sec.style.paddingRight || '50pt', 'important');
    ftr.style.setProperty('margin', '0', 'important');
    ftr.style.setProperty('min-height', '0', 'important');
    ftr.style.setProperty('z-index', '5', 'important');

    const rawText = (ftr.textContent || '').trim();
    const pipeMatch = rawText.match(/^(\d+)(\s*\|[\s\S]*)$/);
    if (pipeMatch) {
      if (basePageNum === null) {
        basePageNum = parseInt(pipeMatch[1], 10);
        baseSecIdx = idx;
      } else {
        const expectedPageNum = basePageNum + (idx - baseSecIdx);
        const spanEl = ftr.querySelector('span');
        if (spanEl) {
          spanEl.textContent = `${expectedPageNum}${pipeMatch[2]}`;
        }
      }
    }
  });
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
  const normalizedBuffer = await normalizeDocxForFidelity(arrayBuffer);

  const { renderAsync } = await import('docx-preview');

  if (typeof SVGElement !== 'undefined' && !('getBBox' in SVGElement.prototype)) {
    (
      SVGElement.prototype as unknown as {
        getBBox: () => { x: number; y: number; width: number; height: number };
      }
    ).getBBox = () => ({ x: 0, y: 0, width: 0, height: 0 });
  }

  container.innerHTML = '';
  await renderAsync(normalizedBuffer, container, undefined, {
    inWrapper: true,
    ignoreWidth: false,
    ignoreHeight: false,
    ignoreFonts: false,
    breakPages: true,
    renderHeaders: true,
    renderFooters: true,
    renderFootnotes: true,
    renderEndnotes: true,
    useBase64URL: true
  });

  // Sanitize rendered docx-preview output before running DOM layout adjustments
  sanitizeDocxDomElement(container);

  // Apply DOM alignment and full-page scan corrections
  fixRenderedDocxDom(container);

  const pageElements = container.querySelectorAll('section.docx');
  const rawPageCount = pageElements.length;

  const plainText = container.textContent || '';
  const cleanWords = plainText.trim().split(/\s+/).filter(Boolean);
  const wordCount = cleanWords.length;
  const characterCount = plainText.replace(/\s+/g, ' ').trim().length;
  const tableCount = container.querySelectorAll('table').length;
  const svgCount = container.querySelectorAll('svg').length;
  const imageCount = container.querySelectorAll('img, svg').length;
  const hasMultiColumn = Array.from(container.querySelectorAll<HTMLElement>('article')).some(
    (art) => parseInt(art.style.columnCount || '1', 10) > 1 || art.classList.contains('lumea-grid-cols')
  );
  const hasComplexShapes = svgCount > 0 || (hasMultiColumn && (tableCount > 0 || imageCount > 0));

  // Realistic page count estimation: if docx-preview created multiple sections use that,
  // otherwise estimate ~280 words per page + media spacing
  const estimatedFromContent = Math.ceil(wordCount / 280) + Math.ceil(tableCount * 0.4 + imageCount * 0.5);
  const pageCount = rawPageCount > 1 
    ? rawPageCount 
    : Math.max(1, estimatedFromContent);

  return {
    pageCount,
    wordCount,
    characterCount,
    tableCount,
    imageCount,
    hasComplexShapes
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

  // Sanitize via DOMPurify to prevent XSS (fail-closed if unavailable)
  const sanitized = typeof DOMPurify?.sanitize === 'function'
    ? DOMPurify.sanitize(rawHtml)
    : escapeHtmlText(rawHtml);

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
  _options: ConversionOptions = DEFAULT_CONVERSION_OPTIONS,
  onProgress?: (progress: number) => void
): Promise<Blob> {
  // Retained to keep a unified 3-arg exporter signature alongside renderDocxToPdfBlob
  void _options;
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
    offscreenContainer.innerHTML = sanitizeDocxRenderedHtml(containerEl.innerHTML);
    document.body.appendChild(offscreenContainer);
    fixRenderedDocxDom(offscreenContainer);
  }

  const hostEl = offscreenContainer || containerEl;

  // Ensure all images in hostEl are loaded before taking captures
  if (typeof document !== 'undefined') {
    const images = Array.from(hostEl.querySelectorAll<HTMLImageElement>('img'));
    await Promise.all(
      images.map((img) => {
        if (img.complete) return Promise.resolve();
        return Promise.race([
          new Promise<void>((resolve) => {
            img.onload = () => resolve();
            img.onerror = () => resolve();
          }),
          new Promise<void>((resolve) => setTimeout(resolve, 350))
        ]);
      })
    );
  }

  const pageSections = Array.from(hostEl.querySelectorAll<HTMLElement>('section.docx'));
  const elementsToRender = pageSections.length > 0 ? pageSections : [hostEl];

  if (onProgress) onProgress(10);

  const scale = 1.35; // 1.35x gives crisp print clarity without memory spikes on multi-page docs
  const origGetComputedStyle = typeof window !== 'undefined' ? window.getComputedStyle : null;

  if (origGetComputedStyle && typeof window !== 'undefined') {
    window.getComputedStyle = function(el: Element, pseudo?: string | null) {
      const res = origGetComputedStyle.call(window, el, pseudo);
      return createComputedStyleProxy(res);
    };
  }

  try {
    let pdf: jsPDF | null = null;
    const isSingleSectionDoc = elementsToRender.length === 1;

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
      
      // If document has multiple sections, each section represents a designated page in Word.
      // Web text rendering can cause a 1-page section to render at 1.1x-1.3x height without being a 2-page section.
      let pagesInSection = 1;
      if (isSingleSectionDoc) {
        pagesInSection = Math.max(1, Math.ceil((sectionActualHPx - 20) / singlePageHPx));
      } else {
        pagesInSection = Math.max(1, Math.floor((sectionActualHPx + (singlePageHPx * 0.4)) / singlePageHPx));
      }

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
  const safeHeightPt = Number((heightPt - 0.5).toFixed(2));

  const iframe = document.createElement('iframe');
  // Disallow script execution inside the print iframe while allowing same-origin DOM write and print modal
  iframe.setAttribute('sandbox', 'allow-modals allow-same-origin');
  iframe.style.position = 'fixed';
  iframe.style.left = '-99999px';
  iframe.style.top = '0';
  iframe.style.width = `${widthPt}pt`;
  iframe.style.height = `${heightPt}pt`;
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) return;

  // Collect safe inline <style> blocks and same-origin stylesheets from parent head
  const headStyles = Array.from(document.querySelectorAll('head style, head link[rel="stylesheet"]'))
    .map((el) => {
      if (el.tagName.toLowerCase() === 'style') {
        const safeCss = (el.textContent || '').replace(/<\/style/gi, '<\\/style');
        return `<style>${safeCss}</style>`;
      }
      const href = el.getAttribute('href');
      if (!href) return '';
      try {
        const resolved = new URL(href, window.location.href);
        if (resolved.origin !== window.location.origin) return '';
        return `<link rel="stylesheet" href="${escapeHtmlText(resolved.pathname + resolved.search)}" />`;
      } catch {
        return '';
      }
    })
    .filter(Boolean)
    .join('\n');

  const safeDocumentTitle = escapeHtmlText(documentTitle);
  const sanitizedContainerHtml = sanitizeDocxRenderedHtml(containerEl.innerHTML);

  doc.open();
  doc.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>${safeDocumentTitle}</title>
        ${headStyles}
        <style>
          ${DOCX_FIDELITY_STYLES_CSS}
          @page {
            size: ${widthPt}pt ${heightPt}pt;
            margin: 0;
          }
          *, *::before, *::after {
            box-sizing: border-box;
          }
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            font-family: Calibri, "Carlito", "Times New Roman", "Tinos", "Segoe UI", Arial, "Helvetica Neue", sans-serif;
            text-rendering: geometricPrecision !important;
            -webkit-font-smoothing: antialiased !important;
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
            margin: 0 !important;
            width: ${widthPt}pt !important;
            min-height: ${safeHeightPt}pt !important;
            position: relative !important;
            page-break-after: always !important;
            break-after: page !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            background: #ffffff !important;
          }
          section.docx:last-of-type {
            page-break-after: auto !important;
            break-after: auto !important;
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
            max-width: 100% !important;
            box-sizing: border-box !important;
          }
          .lumea-grid-cols {
            min-width: 0 !important;
            width: 100% !important;
          }
          .lumea-docx-col {
            min-width: 0 !important;
            max-width: 100% !important;
            box-sizing: border-box !important;
          }
          .lumea-docx-col p {
            width: 100% !important;
            max-width: 100% !important;
            white-space: normal !important;
            word-break: normal !important;
          }
          .lumea-docx-col p span {
            white-space: normal !important;
          }
          .lumea-docx-col img {
            max-width: 100% !important;
            height: auto !important;
            box-sizing: border-box !important;
          }
        </style>
      </head>
      <body>
        <div class="docx-wrapper">
          ${sanitizedContainerHtml}
        </div>
      </body>
    </html>
  `);
  doc.close();

  const fitSectionsForPrint = () => {
    try {
      fixRenderedDocxDom(doc.body);
      const singlePageHPx = Math.round((heightPt * 96) / 72);
      const printedSections = Array.from(doc.body.querySelectorAll<HTMLElement>('section.docx'));
      for (const sec of printedSections) {
        // Temporarily unclamp height to measure true content scrollHeight
        sec.style.setProperty('height', 'auto', 'important');
        sec.style.setProperty('max-height', 'none', 'important');
        const actualH = sec.scrollHeight || sec.offsetHeight || singlePageHPx;
        if (printedSections.length > 1 || actualH <= singlePageHPx * 1.15) {
          if (actualH > singlePageHPx + 4) {
            const zoomFactor = Math.max(0.75, (singlePageHPx - 6) / actualH);
            const secArticles = Array.from(sec.querySelectorAll<HTMLElement>('article'));
            for (const art of secArticles) {
              if (!art.classList.contains('lumea-grid-cols')) {
                art.style.setProperty('zoom', zoomFactor.toFixed(3), 'important');
              }
            }
          }
          sec.style.setProperty('height', `${safeHeightPt}pt`, 'important');
          sec.style.setProperty('max-height', `${safeHeightPt}pt`, 'important');
          sec.style.setProperty('overflow', 'hidden', 'important');
          sec.style.setProperty('page-break-inside', 'avoid', 'important');
          sec.style.setProperty('break-inside', 'avoid', 'important');
        } else {
          sec.style.setProperty('max-height', 'none', 'important');
          sec.style.setProperty('height', 'auto', 'important');
          sec.style.setProperty('overflow', 'visible', 'important');
          sec.style.setProperty('page-break-inside', 'auto', 'important');
          sec.style.setProperty('break-inside', 'auto', 'important');
        }
      }
    } catch {
      // ignore
    }
  };

  fitSectionsForPrint();

  setTimeout(() => {
    try {
      fitSectionsForPrint();
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        iframe.remove();
      }, 60000);
    }
  }, 450);
}
