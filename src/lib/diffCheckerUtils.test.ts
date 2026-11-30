import { describe, expect, it } from 'vitest';
import { computeTextDiff, formatUnifiedDiffText } from './diffCheckerUtils';

describe('diffCheckerUtils', () => {
  it('returns empty diff with hasChanges=false when both inputs are empty', () => {
    const res = computeTextDiff('', '');
    expect(res.hasChanges).toBe(false);
    expect(res.lines).toHaveLength(0);
    expect(res.splitRows).toHaveLength(0);
    expect(res.stats).toEqual({ added: 0, removed: 0, unchanged: 0 });
  });

  it('detects identical non-empty texts with hasChanges=false and accurate unchanged count', () => {
    const text = 'line one\nline two\nline three';
    const res = computeTextDiff(text, text);
    expect(res.hasChanges).toBe(false);
    expect(res.stats).toEqual({ added: 0, removed: 0, unchanged: 3 });
  });

  it('computes line numbers, word parts, and split rows for modified text', () => {
    const orig = 'function greet(name) {\n  return "hi " + name;\n}';
    const mod = 'function greet(user) {\n  // comment\n  return "hi " + user;\n}';
    const res = computeTextDiff(orig, mod);

    expect(res.hasChanges).toBe(true);
    expect(res.stats.added).toBeGreaterThan(0);
    expect(res.stats.removed).toBeGreaterThan(0);
    expect(res.splitRows.length).toBeGreaterThanOrEqual(3);

    const unified = formatUnifiedDiffText(res.lines);
    expect(unified).toContain('- function greet(name) {');
    expect(unified).toContain('+ function greet(user) {');
  });

  it('respects ignoreWhitespace and ignoreCase options', () => {
    const res = computeTextDiff('  Hello   World  ', 'hello world', {
      ignoreWhitespace: true,
      ignoreCase: true,
    });
    expect(res.hasChanges).toBe(false);
    expect(res.stats).toEqual({ added: 0, removed: 0, unchanged: 1 });
  });
});
