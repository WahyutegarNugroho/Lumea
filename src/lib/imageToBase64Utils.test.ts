import { describe, it, expect } from 'vitest';
import {
  calculateBase64OverheadPercent,
  createSampleImageFile,
  extractRawBase64,
  formatImageBase64Snippet,
  isSupportedImageFile,
} from './imageToBase64Utils';

describe('imageToBase64Utils', () => {
  it('validates supported raster and SVG image files cleanly', () => {
    expect(isSupportedImageFile({ name: 'photo.png', type: 'image/png' })).toBe(true);
    expect(isSupportedImageFile({ name: 'icon.svg', type: 'image/svg+xml' })).toBe(true);
    expect(isSupportedImageFile({ name: 'logo.webp', type: '' })).toBe(true);
    expect(isSupportedImageFile({ name: 'favicon.ico', type: '' })).toBe(true);
    expect(isSupportedImageFile({ name: 'doc.pdf', type: 'application/pdf' })).toBe(false);
    expect(isSupportedImageFile({ name: 'script.js', type: 'text/javascript' })).toBe(false);
  });

  it('extracts raw Base64 and formats Data URI, HTML img, and CSS snippets', () => {
    const uri = 'data:image/png;base64,iVBORw0KGgo=';
    expect(extractRawBase64(uri)).toBe('iVBORw0KGgo=');
    expect(formatImageBase64Snippet('data-uri', uri)).toBe(uri);
    expect(formatImageBase64Snippet('raw', uri)).toBe('iVBORw0KGgo=');
    expect(
      formatImageBase64Snippet('html-img', uri, {
        fileName: 'hero"banner.png',
        width: 160,
        height: 160,
      })
    ).toBe('<img src="data:image/png;base64,iVBORw0KGgo=" alt="hero&quot;banner" width="160" height="160" />');
    expect(formatImageBase64Snippet('css-url', uri)).toBe(
      'background-image: url("data:image/png;base64,iVBORw0KGgo=");'
    );
  });

  it('computes Base64 size overhead and creates a valid SVG sample File', () => {
    expect(calculateBase64OverheadPercent(300, 400)).toBe(33);
    expect(calculateBase64OverheadPercent(0, 0)).toBe(0);

    const sample = createSampleImageFile();
    expect(sample.name).toBe('lumea-sample.svg');
    expect(sample.type).toBe('image/svg+xml');
    expect(sample.size).toBeGreaterThan(50);
  });
});
