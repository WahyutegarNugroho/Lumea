export const SVG_SCALE_PRESETS = [1, 2, 4, 8] as const;

export type SvgPngBackground = 'transparent' | '#ffffff' | '#000000';

const DEFAULT_SVG_SIZE = 512;

function parseCssLengthPx(raw: string | null): number | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed.endsWith('%')) return null;
  const match = trimmed.match(/^([\d.]+)(?:px)?$/);
  if (!match) return null;
  const val = Number(match[1]);
  return Number.isFinite(val) && val > 0 ? Math.round(val) : null;
}

/**
 * Extracts natural pixel dimensions of an SVG document by inspecting both explicit
 * `width`/`height` attributes and `viewBox`, preventing viewBox-only SVGs from
 * collapsing to square 512x512 distortion.
 */
export function parseSvgNaturalSize(svgContent: string): { width: number; height: number } {
  const svgTagMatch = svgContent.match(/<svg\b([^>]*)>/i);
  if (!svgTagMatch) {
    return { width: DEFAULT_SVG_SIZE, height: DEFAULT_SVG_SIZE };
  }

  const attrs = svgTagMatch[1];
  const widthAttrMatch = attrs.match(/\bwidth\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
  const heightAttrMatch = attrs.match(/\bheight\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
  const viewBoxMatch = attrs.match(/\bviewBox\s*=\s*(?:"([^"]*)"|'([^']*)')/i);

  const explicitW = parseCssLengthPx(widthAttrMatch?.[1] || widthAttrMatch?.[2] || null);
  const explicitH = parseCssLengthPx(heightAttrMatch?.[1] || heightAttrMatch?.[2] || null);

  let vbW: number | null = null;
  let vbH: number | null = null;
  const rawVb = viewBoxMatch?.[1] || viewBoxMatch?.[2] || '';
  if (rawVb) {
    const parts = rawVb
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (parts.length === 4 && Number.isFinite(parts[2]) && Number.isFinite(parts[3])) {
      if (parts[2] > 0 && parts[3] > 0) {
        vbW = Math.round(parts[2]);
        vbH = Math.round(parts[3]);
      }
    }
  }

  if (explicitW && explicitH) {
    return { width: explicitW, height: explicitH };
  }
  if (explicitW && vbW && vbH) {
    return { width: explicitW, height: Math.max(1, Math.round((explicitW * vbH) / vbW)) };
  }
  if (explicitH && vbW && vbH) {
    return { width: Math.max(1, Math.round((explicitH * vbW) / vbH)), height: explicitH };
  }
  if (vbW && vbH) {
    return { width: vbW, height: vbH };
  }

  return {
    width: explicitW || DEFAULT_SVG_SIZE,
    height: explicitH || DEFAULT_SVG_SIZE,
  };
}

/**
 * Ensures the root `<svg>` element carries explicit `xmlns`, `width`, `height`, and
 * `viewBox` attributes so both `<img>` Blob previews and Canvas rasterization scale cleanly.
 */
export function ensureSvgExplicitSize(
  svgContent: string,
  targetWidth: number,
  targetHeight: number
): string {
  const safeW = Math.max(1, Math.round(targetWidth));
  const safeH = Math.max(1, Math.round(targetHeight));

  const natural = parseSvgNaturalSize(svgContent);

  return svgContent.replace(/<svg\b([^>]*)>/i, (_full, rawAttrs: string) => {
    let attrs = rawAttrs
      .replace(/\s+\bwidth\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/\s+\bheight\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

    if (!/\bxmlns\s*=/i.test(attrs)) {
      attrs += ' xmlns="http://www.w3.org/2000/svg"';
    }
    if (!/\bviewBox\s*=/i.test(attrs)) {
      attrs += ` viewBox="0 0 ${natural.width} ${natural.height}"`;
    }
    return `<svg${attrs} width="${safeW}" height="${safeH}">`;
  });
}
