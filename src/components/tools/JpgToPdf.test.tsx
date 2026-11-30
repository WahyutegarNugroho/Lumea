import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import JpgToPdf from './JpgToPdf';

describe('JpgToPdf Component', () => {
  it('renders initial dropzone state without crashing in English', () => {
    const html = renderToString(<JpgToPdf lang="en" />);
    expect(html).toBeDefined();
    expect(html).toContain('image/jpeg,image/png,image/webp,image/avif');
  });

  it('renders correctly with Indonesian locale', () => {
    const html = renderToString(<JpgToPdf lang="id" />);
    expect(html).toBeDefined();
    expect(html).toContain('image/jpeg,image/png,image/webp,image/avif');
  });

  it('renders correctly with Spanish locale', () => {
    const html = renderToString(<JpgToPdf lang="es" />);
    expect(html).toBeDefined();
    expect(html).toContain('image/jpeg,image/png,image/webp,image/avif');
  });
});
