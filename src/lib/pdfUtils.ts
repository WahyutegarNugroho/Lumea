type PdfJsLib = typeof import('pdfjs-dist');

let pdfjsInstance: Promise<PdfJsLib> | null = null;

export async function loadPdfjs(): Promise<PdfJsLib> {
  if (!pdfjsInstance) {
    pdfjsInstance = (import('pdfjs-dist') as unknown as Promise<PdfJsLib>).then((lib) => {
      if (typeof window !== 'undefined') {
        lib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
      } else {
        lib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${lib.version}/build/pdf.worker.min.mjs`;
      }
      return lib;
    });
  }
  return pdfjsInstance;
}

export async function loadPdfDocument(file: File) {
  const pdfjsLib = await loadPdfjs();
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) }).promise;
  return pdf;
}

export async function renderPageToDataUrl(
  page: import('pdfjs-dist').PDFPageProxy,
  scale: number,
  format?: { type?: string; quality?: number }
): Promise<string> {
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  canvas.height = viewport.height;
  canvas.width = viewport.width;
  if (!context) throw new Error('Failed to get canvas context');
  await page.render({ canvasContext: context, viewport, canvas: null }).promise;
  return canvas.toDataURL(format?.type || 'image/jpeg', format?.quality || 0.65);
}

/**
 * Converts a base64 DataURL (image/jpeg, image/png, etc.) directly into a Uint8Array.
 * Optimized for fast client-side ZIP archive packaging.
 */
export function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}
