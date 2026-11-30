import { describe, expect, it } from 'vitest';
import { analyzeText } from './wordCounterUtils';

describe('wordCounterUtils', () => {
  it('returns zeroed metrics for empty and whitespace-only strings', () => {
    expect(analyzeText('')).toEqual({
      words: 0,
      characters: 0,
      charactersNoSpaces: 0,
      sentences: 0,
      paragraphs: 0,
      readingMinutes: 0,
    });

    expect(analyzeText('   \n\t  ')).toEqual({
      words: 0,
      characters: 7,
      charactersNoSpaces: 0,
      sentences: 0,
      paragraphs: 0,
      readingMinutes: 0,
    });
  });

  it('counts words, spaces, sentences, paragraphs, and reading time accurately', () => {
    const sample = 'Halo dunia! Ini kalimat kedua.\n\nParagraf kedua punya nilai 3.14...';
    expect(analyzeText(sample)).toEqual({
      words: 10,
      characters: sample.length,
      charactersNoSpaces: sample.replace(/\s/g, '').length,
      sentences: 3,
      paragraphs: 2,
      readingMinutes: 1,
    });
  });
});
