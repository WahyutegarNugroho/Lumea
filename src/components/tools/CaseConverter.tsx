import { withErrorBoundary } from '../ui/withErrorBoundary';
import { PrivacyShieldCard } from '../ui/PrivacyShieldCard';
import { useState, useMemo, useCallback } from 'react';
import { Copy, Check, Trash2, Download, Undo2, CaseSensitive } from 'lucide-react';
import { useTranslations } from '../../lib/i18n';
import { useCopyToClipboard } from '../../lib/hooks/useCopyToClipboard';
import { useDownload } from '../../lib/hooks/useDownload';
import { analyzeText } from '../../lib/wordCounterUtils';
import { transformTextCase, type CaseMode } from '../../lib/caseConverterUtils';

interface Props {
  lang?: string;
}

const KEY_FALLBACKS: Record<string, string> = {
  'ui.case.toggle': 'tOGGLE cASE',
  'ui.case_undo': 'Undo',
  'ui.case_transform_label': 'Transform Case',
  'ui.case_download_txt': 'Download TXT',
  'ui.case_privacy_desc':
    'Your text stays on your device. Case transformations run 100% locally in your browser without server uploads.',
};

const CASE_MODES: readonly { id: CaseMode; labelKey: string }[] = [
  { id: 'upper', labelKey: 'ui.case.upper' },
  { id: 'lower', labelKey: 'ui.case.lower' },
  { id: 'title', labelKey: 'ui.case.title' },
  { id: 'sentence', labelKey: 'ui.case.sentence' },
  { id: 'capital', labelKey: 'ui.case.capitalize' },
  { id: 'toggle', labelKey: 'ui.case.toggle' },
];

function CaseConverter({ lang = 'en' }: Props) {
  const t = useTranslations(lang);
  const { copied, copy } = useCopyToClipboard();
  const { download } = useDownload();

  const label = useCallback(
    (key: string): string => {
      const value = t(key);
      return value === key && KEY_FALLBACKS[key] ? KEY_FALLBACKS[key] : value;
    },
    [t]
  );

  const [text, setText] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [activeMode, setActiveMode] = useState<CaseMode | null>(null);

  const stats = useMemo(() => analyzeText(text), [text]);
  const hasText = text.length > 0;

  const handleTextChange = (next: string) => {
    setText(next);
    setActiveMode(null);
  };

  const applyCase = (mode: CaseMode) => {
    if (!hasText) return;
    const next = transformTextCase(text, mode);
    if (next !== text) {
      setHistory((prev) => [...prev.slice(-19), text]);
      setText(next);
    }
    setActiveMode(mode);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const previous = history[history.length - 1];
    setHistory((prev) => prev.slice(0, -1));
    setText(previous);
    setActiveMode(null);
  };

  const handleClear = () => {
    if (!hasText) return;
    setHistory((prev) => [...prev.slice(-19), text]);
    setText('');
    setActiveMode(null);
  };

  const handleCopy = () => {
    if (!hasText) return;
    copy(text);
  };

  const handleDownloadTxt = () => {
    if (!hasText) return;
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    download(blob, `case-converted-${Date.now()}.txt`);
  };

  return (
    <div className="space-y-6">
      <div className="bg-m3-surface-container rounded-2xl p-5 sm:p-6 space-y-5">
        {/* Editor Area */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="text-input"
              className="text-xs font-semibold text-m3-on-surface-variant"
            >
              {label('ui.your_text')}
            </label>
            <span className="text-xs font-mono tabular-nums font-semibold text-m3-on-surface-variant">
              {stats.words.toLocaleString()} {label('ui.words')} ·{' '}
              {stats.characters.toLocaleString()} {label('ui.chars')}
            </span>
          </div>

          <textarea
            id="text-input"
            value={text}
            onChange={(e) => handleTextChange(e.target.value)}
            placeholder={label('ui.placeholder_text')}
            className="w-full min-h-[240px] sm:min-h-[280px] rounded-xl p-4 bg-m3-surface-lowest dark:bg-m3-surface-low border border-m3-outline-variant/45 text-m3-on-surface placeholder:text-m3-on-surface-variant/70 text-sm leading-relaxed resize-y focus:outline-none focus:border-m3-primary focus:ring-2 focus:ring-m3-primary/25 transition-all"
          />
        </div>

        {/* Transform Case Options (2x3 mobile, 3x2 desktop: zero orphan buttons) */}
        <div className="pt-3 border-t border-m3-outline-variant/30 space-y-2.5">
          <span className="block text-xs font-semibold text-m3-on-surface-variant">
            {label('ui.case_transform_label')}
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {CASE_MODES.map((mode) => {
              const isSelected = activeMode === mode.id && hasText;
              return (
                <button
                  key={mode.id}
                  type="button"
                  data-case={mode.id}
                  aria-pressed={isSelected}
                  disabled={!hasText}
                  onClick={() => applyCase(mode.id)}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors flex items-center justify-center text-center leading-snug focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary disabled:bg-m3-surface-highest disabled:text-m3-on-surface-variant/75 disabled:border-m3-outline-variant/30 disabled:cursor-not-allowed ${
                    isSelected
                      ? 'bg-m3-primary text-m3-on-primary shadow-sm border border-transparent'
                      : 'bg-m3-surface-lowest dark:bg-m3-surface-high text-m3-on-surface border border-m3-outline-variant/45 hover:bg-m3-surface-high dark:hover:bg-m3-surface-highest'
                  }`}
                >
                  {label(mode.labelKey)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-m3-outline-variant/30">
          <button
            type="button"
            id="copy-btn"
            onClick={handleCopy}
            disabled={!hasText}
            className="min-h-[44px] px-5 py-2.5 rounded-full font-semibold text-sm whitespace-nowrap flex items-center justify-center gap-2 bg-m3-primary text-m3-on-primary hover:opacity-92 active:scale-[0.98] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary focus-visible:ring-offset-2 focus-visible:ring-offset-m3-surface disabled:bg-m3-surface-highest disabled:text-m3-on-surface-variant/75 disabled:cursor-not-allowed disabled:active:scale-100"
          >
            {copied ? <Check size={17} /> : <Copy size={17} />}
            <span>{copied ? label('ui.copied') : label('ui.copy')}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadTxt}
            disabled={!hasText}
            className="min-h-[44px] px-4 py-2 rounded-full font-semibold text-xs whitespace-nowrap flex items-center justify-center gap-2 bg-m3-secondary-container text-m3-on-secondary-container hover:brightness-96 dark:hover:brightness-110 active:scale-[0.98] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary disabled:bg-m3-surface-highest disabled:text-m3-on-surface-variant/75 disabled:cursor-not-allowed disabled:hover:brightness-100 disabled:active:scale-100"
          >
            <Download size={16} />
            <span>{label('ui.case_download_txt')}</span>
          </button>

          <button
            type="button"
            id="undo-btn"
            onClick={handleUndo}
            disabled={history.length === 0}
            className="min-h-[44px] px-4 py-2 rounded-full font-semibold text-xs whitespace-nowrap flex items-center justify-center gap-2 bg-m3-surface-lowest dark:bg-m3-surface-low text-m3-on-surface border border-m3-outline-variant/60 hover:bg-m3-surface-high active:scale-[0.98] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary disabled:bg-m3-surface-highest disabled:text-m3-on-surface-variant/75 disabled:border-m3-outline-variant/30 disabled:cursor-not-allowed disabled:active:scale-100"
          >
            <Undo2 size={16} />
            <span>{label('ui.case_undo')}</span>
          </button>

          <button
            type="button"
            id="clear-btn"
            onClick={handleClear}
            disabled={!hasText}
            className="min-h-[44px] px-4 py-2 rounded-full font-semibold text-xs whitespace-nowrap flex items-center justify-center gap-2 bg-m3-surface-lowest dark:bg-m3-surface-low text-m3-on-surface border border-m3-outline-variant/60 hover:bg-m3-surface-high active:scale-[0.98] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary disabled:bg-m3-surface-highest disabled:text-m3-on-surface-variant/75 disabled:border-m3-outline-variant/30 disabled:cursor-not-allowed disabled:active:scale-100 sm:ml-auto"
          >
            <Trash2 size={16} />
            <span>{label('ui.clear')}</span>
          </button>
        </div>
      </div>

      <PrivacyShieldCard t={t} descKey="ui.case_privacy_desc" decorIcon={CaseSensitive} />
    </div>
  );
}

export default withErrorBoundary(CaseConverter);
