import { describe, expect, it } from 'vitest';
import { applyMarkdownSnippet, getDefaultMarkdownSample } from './markdownUtils';

describe('markdownUtils', () => {
  it('returns localized Markdown starter samples for en, id, and es', () => {
    expect(getDefaultMarkdownSample('id')).toContain('Selamat Datang di Lumea Markdown');
    expect(getDefaultMarkdownSample('es')).toContain('Bienvenido a Lumea Markdown');
    expect(getDefaultMarkdownSample('en')).toContain('Welcome to Lumea Markdown Studio');
  });

  it('wraps selected text or inserts placeholder snippets cleanly', () => {
    expect(applyMarkdownSnippet('hello world', 6, 11, 'bold').nextText).toBe('hello **world**');
    expect(applyMarkdownSnippet('hello ', 6, 6, 'italic').nextText).toBe('hello *italic*');
    expect(applyMarkdownSnippet('visit ', 6, 6, 'link').nextText).toBe(
      'visit [link text](https://example.com)'
    );
    expect(applyMarkdownSnippet('Title', 0, 5, 'heading').nextText).toBe('## Title');
    expect(applyMarkdownSnippet('first line', 10, 10, 'list').nextText).toBe(
      'first line\n* List item'
    );
  });
});
