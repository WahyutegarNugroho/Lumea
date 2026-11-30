import { withErrorBoundary } from '../ui/withErrorBoundary';
import { PrivacyShieldCard } from '../ui/PrivacyShieldCard';
import { useState, useMemo, useCallback } from 'react';
import { Copy, Check, Trash2, Download, FileText } from 'lucide-react';
import { useTranslations } from '../../lib/i18n';
import { useCopyToClipboard } from '../../lib/hooks/useCopyToClipboard';
import { useDownload } from '../../lib/hooks/useDownload';
import { analyzeText } from '../../lib/wordCounterUtils';

interface Props {
  lang?: string;
}

const KEY_FALLBACKS: Record<string, string> = {
  'ui.wc_stats_title': 'Text Statistics',
  'ui.wc_chars_no_spaces': 'Characters (no spaces)',
  'ui.wc_download_txt': 'Download TXT',
  'ui.wc_privacy_desc':
    'Your text stays on your device. Word, character, and reading time analysis runs 100% locally in your browser.',
};

function WordCounter({ lang = 'en' }: Props) {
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
  const stats = useMemo(() => analyzeText(text), [text]);
  const hasText = text.length > 0;

  const handleCopy = () => {
    if (!hasText) return;
    copy(text);
  };

  const handleDownloadTxt = () => {
    if (!hasText) return;
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    download(blob, `word-counter-${Date.now()}.txt`);
  };

  const detailRows = [
    {
      id: 'char-no-space-count',
      title: label('ui.wc_chars_no_spaces'),
      value: stats.charactersNoSpaces.toLocaleString(),
    },
    {
      id: 'sentence-count',
      title: label('ui.sentences'),
      value: stats.sentences.toLocaleString(),
    },
    {
      id: 'paragraph-count',
      title: label('ui.paragraphs'),
      value: stats.paragraphs.toLocaleString(),
    },
    {
      id: 'reading-time',
      title: label('ui.reading_time'),
      value: `${stats.readingMinutes}${label('ui.minutes_abbr')}`,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Text Editor Workspace */}
        <div className="lg:col-span-7 bg-m3-surface-container rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex flex-col flex-1 gap-2">
            <label
              htmlFor="text-input"
              className="text-xs font-semibold text-m3-on-surface-variant"
            >
              {label('ui.your_text')}
            </label>
            <textarea
              id="text-input"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={label('ui.placeholder_text')}
              className="w-full flex-1 min-h-[300px] sm:min-h-[340px] rounded-xl p-4 bg-m3-surface-lowest dark:bg-m3-surface-low border border-m3-outline-variant/45 text-m3-on-surface placeholder:text-m3-on-surface-variant/70 text-sm leading-relaxed resize-y focus:outline-none focus:border-m3-primary focus:ring-2 focus:ring-m3-primary/25 transition-all"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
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
              <span>{label('ui.wc_download_txt')}</span>
            </button>

            <button
              type="button"
              id="clear-btn"
              onClick={() => setText('')}
              disabled={!hasText}
              className="min-h-[44px] px-4 py-2 rounded-full font-semibold text-xs whitespace-nowrap flex items-center justify-center gap-2 bg-m3-surface-lowest dark:bg-m3-surface-low text-m3-on-surface border border-m3-outline-variant/60 hover:bg-m3-surface-high active:scale-[0.98] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary disabled:bg-m3-surface-highest disabled:text-m3-on-surface-variant/75 disabled:border-m3-outline-variant/30 disabled:cursor-not-allowed disabled:active:scale-100 sm:ml-auto"
            >
              <Trash2 size={16} />
              <span>{label('ui.clear')}</span>
            </button>
          </div>
        </div>

        {/* Right: Structured Text Metrics */}
        <div className="lg:col-span-5 bg-m3-surface-container rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <h3 className="text-xs font-semibold text-m3-on-surface-variant">
              {label('ui.wc_stats_title')}
            </h3>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-m3-primary-container text-m3-on-primary-container rounded-xl p-4">
                <div className="text-xs font-semibold opacity-90">{label('ui.words')}</div>
                <div
                  id="word-count"
                  className="text-3xl font-bold font-outfit tabular-nums mt-1"
                >
                  {stats.words.toLocaleString()}
                </div>
              </div>

              <div className="bg-m3-surface-lowest dark:bg-m3-surface-low border border-m3-outline-variant/40 text-m3-on-surface rounded-xl p-4">
                <div className="text-xs font-semibold text-m3-on-surface-variant">
                  {label('ui.chars')}
                </div>
                <div
                  id="char-count"
                  className="text-3xl font-bold font-outfit tabular-nums mt-1"
                >
                  {stats.characters.toLocaleString()}
                </div>
              </div>
            </div>

            <div className="divide-y divide-m3-outline-variant/30 rounded-xl bg-m3-surface-lowest dark:bg-m3-surface-low border border-m3-outline-variant/40 px-4">
              {detailRows.map((row) => (
                <div
                  key={row.id}
                  className="py-3.5 flex items-center justify-between gap-4 text-sm"
                >
                  <span className="text-m3-on-surface-variant font-medium">{row.title}</span>
                  <span
                    id={row.id}
                    className="font-mono font-bold tabular-nums text-m3-on-surface text-right"
                  >
                    {row.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <PrivacyShieldCard t={t} descKey="ui.wc_privacy_desc" decorIcon={FileText} />
    </div>
  );
}

export default withErrorBoundary(WordCounter);
