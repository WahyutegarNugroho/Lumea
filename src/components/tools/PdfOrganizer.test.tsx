import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import PdfOrganizer from './PdfOrganizer';

describe('PdfOrganizer Component', () => {
  it('renders initial dropzone state without crashing', () => {
    const html = renderToString(<PdfOrganizer lang="en" />);
    expect(html).toContain('Click or drag files to upload');
    expect(html).toContain('application/pdf');
    expect(html).toContain('Safe &amp; Secure Engine');
  });

  it('renders correctly with Indonesian locale', () => {
    const html = renderToString(<PdfOrganizer lang="id" />);
    expect(html).toContain('application/pdf');
  });

  it('renders correctly with Spanish locale', () => {
    const html = renderToString(<PdfOrganizer lang="es" />);
    expect(html).toContain('application/pdf');
  });
});
