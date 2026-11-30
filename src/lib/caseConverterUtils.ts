export type CaseMode = 'upper' | 'lower' | 'title' | 'sentence' | 'capital' | 'toggle';

const TOKEN_START_RE = /(^|[\s\-"(\[{“‘])([\p{L}])/gu;
const SENTENCE_START_RE = /(^|[.!?]\s+|\r?\n\s*\r?\n\s*)(["'“‘(\[\s]*)([\p{L}])/gu;

/**
 * Transforms text casing using Unicode-aware boundaries that preserve internal apostrophes
 * (for example keeping "don't" as "Don't" instead of "Don'T").
 */
export function transformTextCase(input: string, mode: CaseMode): string {
  if (!input) return input;

  switch (mode) {
    case 'upper':
      return input.toUpperCase();
    case 'lower':
      return input.toLowerCase();
    case 'capital':
      return input.replace(TOKEN_START_RE, (_, sep: string, ch: string) => sep + ch.toUpperCase());
    case 'title':
      return input
        .toLowerCase()
        .replace(TOKEN_START_RE, (_, sep: string, ch: string) => sep + ch.toUpperCase());
    case 'sentence':
      return input
        .toLowerCase()
        .replace(
          SENTENCE_START_RE,
          (_, sep: string, prefix: string, ch: string) => sep + prefix + ch.toUpperCase()
        );
    case 'toggle':
      return Array.from(input, (ch) => {
        const lower = ch.toLowerCase();
        return ch === lower ? ch.toUpperCase() : lower;
      }).join('');
    default:
      return input;
  }
}
