export interface DiffPart {
  type: 'same' | 'added' | 'removed';
  value: string;
}

export interface DiffLine {
  type: 'same' | 'added' | 'removed';
  value: string;
  oldLineNumber: number | null;
  newLineNumber: number | null;
  parts?: DiffPart[];
}

export interface SplitCell {
  lineNumber: number | null;
  type: 'same' | 'added' | 'removed' | 'empty';
  value: string;
  parts?: DiffPart[];
}

export interface SplitDiffRow {
  left: SplitCell;
  right: SplitCell;
}

export interface DiffStats {
  added: number;
  removed: number;
  unchanged: number;
}

export interface DiffOptions {
  ignoreWhitespace?: boolean;
  ignoreCase?: boolean;
}

export interface DiffResult {
  lines: DiffLine[];
  splitRows: SplitDiffRow[];
  stats: DiffStats;
  hasChanges: boolean;
}

const MAX_DP_CELLS = 1_500_000;

function normalizeLine(line: string, options: DiffOptions): string {
  let out = line;
  if (options.ignoreWhitespace) {
    out = out.trim().replace(/\s+/g, ' ');
  }
  if (options.ignoreCase) {
    out = out.toLowerCase();
  }
  return out;
}

function lcsDiff<T>(
  oldArr: T[],
  newArr: T[],
  equals: (a: T, b: T) => boolean
): Array<{ type: 'same' | 'added' | 'removed'; oldIndex?: number; newIndex?: number }> {
  const n = oldArr.length;
  const m = newArr.length;

  let prefix = 0;
  while (prefix < n && prefix < m && equals(oldArr[prefix], newArr[prefix])) {
    prefix++;
  }

  let suffix = 0;
  while (
    suffix < n - prefix &&
    suffix < m - prefix &&
    equals(oldArr[n - 1 - suffix], newArr[m - 1 - suffix])
  ) {
    suffix++;
  }

  const out: Array<{ type: 'same' | 'added' | 'removed'; oldIndex?: number; newIndex?: number }> = [];
  for (let p = 0; p < prefix; p++) {
    out.push({ type: 'same', oldIndex: p, newIndex: p });
  }

  const midN = n - prefix - suffix;
  const midM = m - prefix - suffix;

  if (midN > 0 || midM > 0) {
    if (midN * midM <= MAX_DP_CELLS) {
      const matrix = new Int32Array((midN + 1) * (midM + 1));
      const idx = (i: number, j: number) => i * (midM + 1) + j;

      for (let i = 1; i <= midN; i++) {
        for (let j = 1; j <= midM; j++) {
          if (equals(oldArr[prefix + i - 1], newArr[prefix + j - 1])) {
            matrix[idx(i, j)] = matrix[idx(i - 1, j - 1)] + 1;
          } else {
            const up = matrix[idx(i - 1, j)];
            const left = matrix[idx(i, j - 1)];
            matrix[idx(i, j)] = up >= left ? up : left;
          }
        }
      }

      const midOps: typeof out = [];
      let i = midN;
      let j = midM;
      while (i > 0 || j > 0) {
        if (i > 0 && j > 0 && equals(oldArr[prefix + i - 1], newArr[prefix + j - 1])) {
          midOps.push({ type: 'same', oldIndex: prefix + i - 1, newIndex: prefix + j - 1 });
          i--;
          j--;
        } else if (j > 0 && (i === 0 || matrix[idx(i, j - 1)] >= matrix[idx(i - 1, j)])) {
          midOps.push({ type: 'added', newIndex: prefix + j - 1 });
          j--;
        } else if (i > 0) {
          midOps.push({ type: 'removed', oldIndex: prefix + i - 1 });
          i--;
        }
      }
      midOps.reverse();
      out.push(...midOps);
    } else {
      // Safe fallback for extreme line counts to prevent excessive memory allocation
      for (let i = 0; i < midN; i++) {
        out.push({ type: 'removed', oldIndex: prefix + i });
      }
      for (let j = 0; j < midM; j++) {
        out.push({ type: 'added', newIndex: prefix + j });
      }
    }
  }

  for (let s = 0; s < suffix; s++) {
    out.push({
      type: 'same',
      oldIndex: n - suffix + s,
      newIndex: m - suffix + s,
    });
  }

  return out;
}

function computeWordParts(
  oldLine: string,
  newLine: string,
  options: DiffOptions
): { oldParts: DiffPart[]; newParts: DiffPart[] } {
  const tokens1 = oldLine.split(/(\s+)/).filter((tok) => tok.length > 0);
  const tokens2 = newLine.split(/(\s+)/).filter((tok) => tok.length > 0);

  const eq = (a: string, b: string) =>
    options.ignoreCase ? a.toLowerCase() === b.toLowerCase() : a === b;

  const ops = lcsDiff(tokens1, tokens2, eq);
  const oldParts: DiffPart[] = [];
  const newParts: DiffPart[] = [];

  for (const op of ops) {
    if (op.type === 'same' && op.oldIndex !== undefined && op.newIndex !== undefined) {
      oldParts.push({ type: 'same', value: tokens1[op.oldIndex] });
      newParts.push({ type: 'same', value: tokens2[op.newIndex] });
    } else if (op.type === 'removed' && op.oldIndex !== undefined) {
      oldParts.push({ type: 'removed', value: tokens1[op.oldIndex] });
    } else if (op.type === 'added' && op.newIndex !== undefined) {
      newParts.push({ type: 'added', value: tokens2[op.newIndex] });
    }
  }

  return { oldParts, newParts };
}

/**
 * Computes structured unified and side-by-side diffs for two texts.
 */
export function computeTextDiff(
  originalText: string,
  modifiedText: string,
  options: DiffOptions = {}
): DiffResult {
  if (originalText.length === 0 && modifiedText.length === 0) {
    return {
      lines: [],
      splitRows: [],
      stats: { added: 0, removed: 0, unchanged: 0 },
      hasChanges: false,
    };
  }

  const oldRaw = originalText.split(/\r?\n/);
  const newRaw = modifiedText.split(/\r?\n/);
  const oldNorm = oldRaw.map((line) => normalizeLine(line, options));
  const newNorm = newRaw.map((line) => normalizeLine(line, options));

  const ops = lcsDiff(oldNorm, newNorm, (a, b) => a === b);

  const rawLines: DiffLine[] = ops.map((op) => {
    if (op.type === 'same') {
      const oldIdx = op.oldIndex ?? 0;
      const newIdx = op.newIndex ?? 0;
      return {
        type: 'same',
        value: newRaw[newIdx] ?? oldRaw[oldIdx],
        oldLineNumber: oldIdx + 1,
        newLineNumber: newIdx + 1,
      };
    }
    if (op.type === 'removed') {
      const oldIdx = op.oldIndex ?? 0;
      return {
        type: 'removed',
        value: oldRaw[oldIdx],
        oldLineNumber: oldIdx + 1,
        newLineNumber: null,
      };
    }
    const newIdx = op.newIndex ?? 0;
    return {
      type: 'added',
      value: newRaw[newIdx],
      oldLineNumber: null,
      newLineNumber: newIdx + 1,
    };
  });

  // Group adjacent removed/added blocks to pair inline word diffs and build split rows
  const lines: DiffLine[] = [];
  const splitRows: SplitDiffRow[] = [];
  let added = 0;
  let removed = 0;
  let unchanged = 0;

  let cursor = 0;
  while (cursor < rawLines.length) {
    const current = rawLines[cursor];
    if (current.type === 'same') {
      unchanged++;
      lines.push(current);
      splitRows.push({
        left: { lineNumber: current.oldLineNumber, type: 'same', value: current.value },
        right: { lineNumber: current.newLineNumber, type: 'same', value: current.value },
      });
      cursor++;
      continue;
    }

    const removedBlock: DiffLine[] = [];
    const addedBlock: DiffLine[] = [];

    while (cursor < rawLines.length && rawLines[cursor].type !== 'same') {
      if (rawLines[cursor].type === 'removed') {
        removedBlock.push(rawLines[cursor]);
      } else {
        addedBlock.push(rawLines[cursor]);
      }
      cursor++;
    }

    const pairCount = Math.min(removedBlock.length, addedBlock.length);
    for (let k = 0; k < pairCount; k++) {
      const { oldParts, newParts } = computeWordParts(
        removedBlock[k].value,
        addedBlock[k].value,
        options
      );
      removedBlock[k] = { ...removedBlock[k], parts: oldParts };
      addedBlock[k] = { ...addedBlock[k], parts: newParts };
    }

    removed += removedBlock.length;
    added += addedBlock.length;
    lines.push(...removedBlock, ...addedBlock);

    const rowCount = Math.max(removedBlock.length, addedBlock.length);
    for (let k = 0; k < rowCount; k++) {
      const leftItem = removedBlock[k];
      const rightItem = addedBlock[k];
      splitRows.push({
        left: leftItem
          ? {
              lineNumber: leftItem.oldLineNumber,
              type: 'removed',
              value: leftItem.value,
              parts: leftItem.parts,
            }
          : { lineNumber: null, type: 'empty', value: '' },
        right: rightItem
          ? {
              lineNumber: rightItem.newLineNumber,
              type: 'added',
              value: rightItem.value,
              parts: rightItem.parts,
            }
          : { lineNumber: null, type: 'empty', value: '' },
      });
    }
  }

  return {
    lines,
    splitRows,
    stats: { added, removed, unchanged },
    hasChanges: added > 0 || removed > 0,
  };
}

/**
 * Formats computed diff lines into a clean unified text representation for copying.
 */
export function formatUnifiedDiffText(lines: DiffLine[]): string {
  return lines
    .map((line) => {
      const prefix = line.type === 'added' ? '+ ' : line.type === 'removed' ? '- ' : '  ';
      return `${prefix}${line.value}`;
    })
    .join('\n');
}
