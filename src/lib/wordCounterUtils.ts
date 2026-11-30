export const WORDS_PER_MINUTE = 225;

export interface WordCounterStats {
  words: number;
  characters: number;
  charactersNoSpaces: number;
  sentences: number;
  paragraphs: number;
  readingMinutes: number;
}

/**
 * Computes word, character, sentence, paragraph, and reading time metrics for plain text.
 */
export function analyzeText(raw: string): WordCounterStats {
  const trimmed = raw.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const characters = raw.length;
  const charactersNoSpaces = raw.replace(/\s/g, '').length;

  const sentences = trimmed
    ? trimmed
        .replace(/(?<=\d)\.(?=\d)/g, '')
        .split(/[.!?]+/)
        .filter((segment) => /[A-Za-z0-9\u00C0-\u024F]/.test(segment)).length
    : 0;

  const paragraphs = trimmed
    ? trimmed
        .split(/\r?\n\s*\r?\n|\r?\n/)
        .filter((line) => line.trim().length > 0).length
    : 0;

  const readingMinutes = words > 0 ? Math.max(1, Math.ceil(words / WORDS_PER_MINUTE)) : 0;

  return {
    words,
    characters,
    charactersNoSpaces,
    sentences,
    paragraphs,
    readingMinutes,
  };
}
