import { withErrorBoundary } from '../ui/withErrorBoundary';
import { PrivacyShieldCard } from '../ui/PrivacyShieldCard';
import { useState, useMemo, useCallback } from 'react';
import {
  GitCompareArrows,
  Columns2,
  Rows3,
  Copy,
  Check,
  Trash2,
  ArrowLeftRight,
  FileText,
  CheckCircle2,
  Pencil,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useTranslations } from '../../lib/i18n';
import { useCopyToClipboard } from '../../lib/hooks/useCopyToClipboard';
import {
  computeTextDiff,
  formatUnifiedDiffText,
  type DiffPart,
} from '../../lib/diffCheckerUtils';

interface Props {
  lang?: string;
}

type ViewMode = 'split' | 'unified';

const SAMPLE_ORIGINAL = `function calculateTotal(items, taxRate) {
  let subtotal = 0;
  for (let i = 0; i < items.length; i++) {
    subtotal += items[i].price;
  }
  const tax = subtotal * taxRate;
  return subtotal + tax;
}`;

const SAMPLE_MODIFIED = `function calculateTotal(items, taxRate = 0.1) {
  const subtotal = items.reduce((sum, item) => sum + item.price * item.qty, 0);
  const tax = Number((subtotal * taxRate).toFixed(2));
  return Number((subtotal + tax).toFixed(2));
}`;

const KEY_FALLBACKS: Record<string, string> = {
  'ui.original_text': 'Original Text',
  'ui.changed_text': 'Changed Text',
  'ui.paste_original': 'Paste original text here...',
  'ui.paste_modified': 'Paste modified text here...',
  'ui.compare_now': 'Compare Now',
  'ui.comp_result': 'Comparison Result',
  'ui.edit_input': 'Edit Input',
  'ui.clear': 'Clear',
  'ui.copied': 'Copied!',
  'ui.no_diff': 'No differences detected. Both versions are identical.',
  'ui.chars': 'Characters',
  'ui.diff_sample': 'Sample',
  'ui.diff_swap': 'Swap',
  'ui.diff_view_split': 'Side by Side',
  'ui.diff_view_unified': 'Unified',
  'ui.diff_ignore_ws': 'Ignore Whitespace',
  'ui.diff_ignore_case': 'Ignore Case',
  'ui.diff_stats_added': '+{count} added',
  'ui.diff_stats_removed': '-{count} removed',
  'ui.diff_stats_unchanged': '{count} unchanged',
  'ui.diff_copy': 'Copy Diff',
  'ui.diff_lines_count': '{count} lines',
  'ui.diff_privacy_desc':
    'Both texts stay on your device. Line and word comparisons run 100% locally in your browser.',
};

function renderDiffParts(value: string, parts: DiffPart[] | undefined, targetType: 'added' | 'removed') {
  if (!parts || parts.length === 0) {
    return value.length > 0 ? value : ' ';
  }

  return parts.map((part, idx) => {
    const highlight = part.type === targetType && part.value.trim().length > 0;
    return (
      <span
        key={idx}
        className={
          highlight
            ? targetType === 'added'
              ? 'bg-emerald-500/30 dark:bg-emerald-400/35 rounded-[3px]'
              : 'bg-rose-500/30 dark:bg-rose-400/35 rounded-[3px]'
            : undefined
        }
      >
        {part.value}
      </span>
    );
  });
}

function getLineCount(text: string): number {
  if (text.length === 0) return 0;
  return text.split(/\r?\n/).length;
}

function DiffChecker({ lang = 'en' }: Props) {
  const t = useTranslations(lang);
  const { copied, copy } = useCopyToClipboard();

  const label = useCallback(
    (key: string): string => {
      const value = t(key);
      return value === key && KEY_FALLBACKS[key] ? KEY_FALLBACKS[key] : value;
    },
    [t]
  );

  const [text1, setText1] = useState('');
  const [text2, setText2] = useState('');
  const [isCompared, setIsCompared] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [ignoreWhitespace, setIgnoreWhitespace] = useState(false);
  const [ignoreCase, setIgnoreCase] = useState(false);

  const hasAnyInput = text1.length > 0 || text2.length > 0;

  const diffResult = useMemo(() => {
    if (!isCompared) return null;
    return computeTextDiff(text1, text2, { ignoreWhitespace, ignoreCase });
  }, [isCompared, text1, text2, ignoreWhitespace, ignoreCase]);

  const handleCompare = () => {
    if (!hasAnyInput) return;
    setIsCompared(true);
  };

  const handleLoadSample = () => {
    setText1(SAMPLE_ORIGINAL);
    setText2(SAMPLE_MODIFIED);
    setIsCompared(false);
  };

  const handleSwap = () => {
    setText1(text2);
    setText2(text1);
  };

  const handleClear = () => {
    setText1('');
    setText2('');
    setIsCompared(false);
  };

  const handleCopyDiff = () => {
    if (!diffResult || diffResult.lines.length === 0) return;
    copy(formatUnifiedDiffText(diffResult.lines));
    toast.success(label('ui.copied'));
  };

  const lines1Count = useMemo(() => getLineCount(text1), [text1]);
  const lines2Count = useMemo(() => getLineCount(text2), [text2]);

  return (
    <div className="space-y-6">
      {/* Toolbar: View Mode, Diff Options & Quick Actions */}
      <div className="bg-m3-surface-container rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Diff view mode"
            className="inline-flex items-center rounded-full bg-m3-surface-lowest dark:bg-m3-surface-low border border-m3-outline-variant/45 p-1 gap-1"
          >
            <button
              type="button"
              id="diff-view-split"
              onClick={() => setViewMode('split')}
              aria-pressed={viewMode === 'split'}
              className={`min-h-[44px] inline-flex items-center gap-1.5 px-3.5 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
                viewMode === 'split'
                  ? 'bg-m3-secondary-container text-m3-on-secondary-container'
                  : 'text-m3-on-surface-variant hover:text-m3-on-surface'
              }`}
            >
              <Columns2 size={15} aria-hidden="true" />
              <span>{label('ui.diff_view_split')}</span>
            </button>
            <button
              type="button"
              id="diff-view-unified"
              onClick={() => setViewMode('unified')}
              aria-pressed={viewMode === 'unified'}
              className={`min-h-[44px] inline-flex items-center gap-1.5 px-3.5 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
                viewMode === 'unified'
                  ? 'bg-m3-secondary-container text-m3-on-secondary-container'
                  : 'text-m3-on-surface-variant hover:text-m3-on-surface'
              }`}
            >
              <Rows3 size={15} aria-hidden="true" />
              <span>{label('ui.diff_view_unified')}</span>
            </button>
          </div>

          <button
            type="button"
            id="diff-ignore-ws"
            role="switch"
            aria-checked={ignoreWhitespace}
            onClick={() => setIgnoreWhitespace((prev) => !prev)}
            className={`min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
              ignoreWhitespace
                ? 'bg-m3-secondary-container text-m3-on-secondary-container border border-m3-primary/35'
                : 'bg-m3-surface-lowest dark:bg-m3-surface-low text-m3-on-surface-variant border border-m3-outline-variant/45 hover:text-m3-on-surface'
            }`}
          >
            {ignoreWhitespace && <Check size={14} aria-hidden="true" />}
            <span>{label('ui.diff_ignore_ws')}</span>
          </button>

          <button
            type="button"
            id="diff-ignore-case"
            role="switch"
            aria-checked={ignoreCase}
            onClick={() => setIgnoreCase((prev) => !prev)}
            className={`min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
              ignoreCase
                ? 'bg-m3-secondary-container text-m3-on-secondary-container border border-m3-primary/35'
                : 'bg-m3-surface-lowest dark:bg-m3-surface-low text-m3-on-surface-variant border border-m3-outline-variant/45 hover:text-m3-on-surface'
            }`}
          >
            {ignoreCase && <Check size={14} aria-hidden="true" />}
            <span>{label('ui.diff_ignore_case')}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            id="diff-sample-btn"
            onClick={handleLoadSample}
            className="tool-button-secondary min-h-[44px] inline-flex items-center gap-1.5 text-xs sm:text-sm px-4"
          >
            <FileText size={14} aria-hidden="true" />
            <span>{label('ui.diff_sample')}</span>
          </button>
          <button
            type="button"
            id="diff-swap-btn"
            onClick={handleSwap}
            disabled={!hasAnyInput}
            className="tool-button-secondary min-h-[44px] inline-flex items-center gap-1.5 text-xs sm:text-sm px-4"
          >
            <ArrowLeftRight size={14} aria-hidden="true" />
            <span>{label('ui.diff_swap')}</span>
          </button>
          <button
            type="button"
            id="diff-toolbar-clear-btn"
            onClick={handleClear}
            disabled={!hasAnyInput && !isCompared}
            className="tool-button-secondary min-h-[44px] inline-flex items-center gap-1.5 text-xs sm:text-sm px-4"
          >
            <Trash2 size={14} aria-hidden="true" />
            <span>{label('ui.clear')}</span>
          </button>
        </div>
      </div>

      {!isCompared ? (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
            <section className="bg-m3-surface-container rounded-2xl p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="orig-text" className="text-xs font-bold text-m3-on-surface">
                  {label('ui.original_text')}
                </label>
                <span className="text-xs font-mono tabular-nums text-m3-on-surface-variant">
                  {label('ui.diff_lines_count').replace('{count}', String(lines1Count))} ·{' '}
                  {text1.length} {label('ui.chars')}
                </span>
              </div>
              <textarea
                id="orig-text"
                value={text1}
                onChange={(e) => setText1(e.target.value)}
                placeholder={label('ui.paste_original')}
                spellCheck={false}
                className="w-full min-h-[200px] sm:min-h-[280px] lg:min-h-[340px] rounded-xl p-4 bg-m3-surface-lowest dark:bg-m3-surface-low border border-m3-outline-variant/50 text-m3-on-surface placeholder:text-m3-on-surface-variant/75 font-mono text-xs sm:text-sm leading-relaxed resize-y focus:outline-none focus:border-m3-primary focus:ring-2 focus:ring-m3-primary/25 transition-all"
              />
            </section>

            <section className="bg-m3-surface-container rounded-2xl p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="mod-text" className="text-xs font-bold text-m3-on-surface">
                  {label('ui.changed_text')}
                </label>
                <span className="text-xs font-mono tabular-nums text-m3-on-surface-variant">
                  {label('ui.diff_lines_count').replace('{count}', String(lines2Count))} ·{' '}
                  {text2.length} {label('ui.chars')}
                </span>
              </div>
              <textarea
                id="mod-text"
                value={text2}
                onChange={(e) => setText2(e.target.value)}
                placeholder={label('ui.paste_modified')}
                spellCheck={false}
                className="w-full min-h-[200px] sm:min-h-[280px] lg:min-h-[340px] rounded-xl p-4 bg-m3-surface-lowest dark:bg-m3-surface-low border border-m3-outline-variant/50 text-m3-on-surface placeholder:text-m3-on-surface-variant/75 font-mono text-xs sm:text-sm leading-relaxed resize-y focus:outline-none focus:border-m3-primary focus:ring-2 focus:ring-m3-primary/25 transition-all"
              />
            </section>
          </div>

          <div className="flex justify-center">
            <button
              type="button"
              id="compare-btn"
              onClick={handleCompare}
              disabled={!hasAnyInput}
              className="tool-button-primary min-h-[44px] inline-flex items-center justify-center gap-2 px-8 text-sm"
            >
              <GitCompareArrows size={17} aria-hidden="true" />
              <span>{label('ui.compare_now')}</span>
            </button>
          </div>
        </>
      ) : (
        <section className="bg-m3-surface-container rounded-2xl overflow-hidden border border-m3-outline-variant/35">
          {/* Result Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5 border-b border-m3-outline-variant/35 bg-m3-surface-container">
            <div className="space-y-1.5">
              <h3 className="text-m3-on-surface font-bold font-outfit text-base flex items-center gap-2">
                <GitCompareArrows size={18} className="text-m3-primary" aria-hidden="true" />
                <span>{label('ui.comp_result')}</span>
              </h3>
              {diffResult && (
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums font-semibold">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-900 dark:text-emerald-200 border border-emerald-600/25">
                    {label('ui.diff_stats_added').replace('{count}', String(diffResult.stats.added))}
                  </span>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-900 dark:text-rose-200 border border-rose-600/25">
                    {label('ui.diff_stats_removed').replace(
                      '{count}',
                      String(diffResult.stats.removed)
                    )}
                  </span>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-m3-surface-lowest dark:bg-m3-surface-low text-m3-on-surface-variant border border-m3-outline-variant/40">
                    {label('ui.diff_stats_unchanged').replace(
                      '{count}',
                      String(diffResult.stats.unchanged)
                    )}
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                id="diff-copy-btn"
                onClick={handleCopyDiff}
                disabled={!diffResult || diffResult.lines.length === 0}
                className="tool-button-secondary min-h-[44px] inline-flex items-center gap-1.5 text-xs sm:text-sm px-4"
              >
                {copied ? (
                  <Check size={15} className="text-m3-tertiary" aria-hidden="true" />
                ) : (
                  <Copy size={15} aria-hidden="true" />
                )}
                <span>{copied ? label('ui.copied') : label('ui.diff_copy')}</span>
              </button>

              <button
                type="button"
                id="diff-edit-btn"
                onClick={() => setIsCompared(false)}
                className="tool-button-tonal min-h-[44px] inline-flex items-center gap-1.5 text-xs sm:text-sm px-4"
              >
                <Pencil size={15} aria-hidden="true" />
                <span>{label('ui.edit_input')}</span>
              </button>

              <button
                type="button"
                id="diff-clear-result-btn"
                onClick={handleClear}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 rounded-full bg-m3-error text-m3-on-error hover:brightness-105 font-semibold text-xs sm:text-sm cursor-pointer transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-error"
              >
                <Trash2 size={15} aria-hidden="true" />
                <span>{label('ui.clear')}</span>
              </button>
            </div>
          </div>

          {/* Identical Notice */}
          {diffResult && !diffResult.hasChanges && (
            <div
              role="status"
              className="m-4 mb-0 flex items-center gap-2.5 rounded-xl bg-emerald-500/12 dark:bg-emerald-500/15 border border-emerald-600/25 px-4 py-3 text-sm font-medium text-emerald-950 dark:text-emerald-200"
            >
              <CheckCircle2 size={18} className="shrink-0" aria-hidden="true" />
              <span>{label('ui.no_diff')}</span>
            </div>
          )}

          {/* Diff Viewer */}
          <div className="p-3 sm:p-4">
            <div className="rounded-xl bg-m3-surface-lowest dark:bg-m3-surface-low border border-m3-outline-variant/40 font-mono text-xs sm:text-[13px] leading-relaxed max-h-[65vh] overflow-auto">
              {diffResult && viewMode === 'unified' ? (
                <div className="min-w-full divide-y divide-m3-outline-variant/15">
                  {diffResult.lines.map((line, idx) => {
                    const rowClass =
                      line.type === 'added'
                        ? 'bg-emerald-500/12 dark:bg-emerald-500/15 text-emerald-950 dark:text-emerald-200'
                        : line.type === 'removed'
                          ? 'bg-rose-500/12 dark:bg-rose-500/15 text-rose-950 dark:text-rose-200'
                          : 'text-m3-on-surface';
                    const symbol = line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' ';
                    return (
                      <div key={idx} className={`flex items-stretch ${rowClass}`}>
                        <span className="w-10 sm:w-12 shrink-0 px-2 py-1 text-right select-none tabular-nums text-m3-on-surface-variant border-r border-m3-outline-variant/25">
                          {line.oldLineNumber ?? ''}
                        </span>
                        <span className="w-10 sm:w-12 shrink-0 px-2 py-1 text-right select-none tabular-nums text-m3-on-surface-variant border-r border-m3-outline-variant/25">
                          {line.newLineNumber ?? ''}
                        </span>
                        <span className="w-7 shrink-0 py-1 text-center select-none font-bold">
                          {symbol}
                        </span>
                        <div className="flex-1 py-1 pr-3 whitespace-pre-wrap break-words">
                          {line.type === 'added'
                            ? renderDiffParts(line.value, line.parts, 'added')
                            : line.type === 'removed'
                              ? renderDiffParts(line.value, line.parts, 'removed')
                              : line.value.length > 0
                                ? line.value
                                : ' '}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                diffResult && (
                  <div className="min-w-[640px] divide-y divide-m3-outline-variant/15">
                    {diffResult.splitRows.map((row, idx) => {
                      const leftClass =
                        row.left.type === 'removed'
                          ? 'bg-rose-500/12 dark:bg-rose-500/15 text-rose-950 dark:text-rose-200'
                          : row.left.type === 'empty'
                            ? 'bg-m3-surface-container/60 text-m3-on-surface-variant'
                            : 'text-m3-on-surface';
                      const rightClass =
                        row.right.type === 'added'
                          ? 'bg-emerald-500/12 dark:bg-emerald-500/15 text-emerald-950 dark:text-emerald-200'
                          : row.right.type === 'empty'
                            ? 'bg-m3-surface-container/60 text-m3-on-surface-variant'
                            : 'text-m3-on-surface';

                      return (
                        <div key={idx} className="grid grid-cols-2 divide-x divide-m3-outline-variant/30">
                          <div className={`flex items-stretch ${leftClass}`}>
                            <span className="w-10 shrink-0 px-2 py-1 text-right select-none tabular-nums text-m3-on-surface-variant border-r border-m3-outline-variant/25">
                              {row.left.lineNumber ?? ''}
                            </span>
                            <span className="w-6 shrink-0 py-1 text-center select-none font-bold">
                              {row.left.type === 'removed' ? '-' : ' '}
                            </span>
                            <div className="flex-1 py-1 pr-3 whitespace-pre-wrap break-words">
                              {row.left.type === 'removed'
                                ? renderDiffParts(row.left.value, row.left.parts, 'removed')
                                : row.left.value.length > 0
                                  ? row.left.value
                                  : ' '}
                            </div>
                          </div>

                          <div className={`flex items-stretch ${rightClass}`}>
                            <span className="w-10 shrink-0 px-2 py-1 text-right select-none tabular-nums text-m3-on-surface-variant border-r border-m3-outline-variant/25">
                              {row.right.lineNumber ?? ''}
                            </span>
                            <span className="w-6 shrink-0 py-1 text-center select-none font-bold">
                              {row.right.type === 'added' ? '+' : ' '}
                            </span>
                            <div className="flex-1 py-1 pr-3 whitespace-pre-wrap break-words">
                              {row.right.type === 'added'
                                ? renderDiffParts(row.right.value, row.right.parts, 'added')
                                : row.right.value.length > 0
                                  ? row.right.value
                                  : ' '}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )
              )}
            </div>
          </div>
        </section>
      )}

      <PrivacyShieldCard
        t={label}
        descKey="ui.diff_privacy_desc"
        decorIcon={GitCompareArrows}
      />
    </div>
  );
}

export default withErrorBoundary(DiffChecker);
