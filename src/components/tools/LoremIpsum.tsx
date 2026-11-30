import { withErrorBoundary } from '../ui/withErrorBoundary';
import { PrivacyShieldCard } from '../ui/PrivacyShieldCard';
import { useState, useMemo, useCallback } from 'react';
import { Copy, Check, RefreshCw, Download, AlertCircle, AlignLeft, Code } from 'lucide-react';
import { useTranslations } from '../../lib/i18n';
import { useCopyToClipboard } from '../../lib/hooks/useCopyToClipboard';
import { useDownload } from '../../lib/hooks/useDownload';
import { analyzeText } from '../../lib/wordCounterUtils';
import {
  LOREM_LIMITS,
  generateLoremIpsum,
  parseLoremAmount,
  type LoremUnit,
} from '../../lib/loremIpsumUtils';

interface Props {
  lang?: string;
}

const KEY_FALLBACKS: Record<string, string> = {
  'ui.lorem_start_classic': 'Start with "Lorem ipsum..."',
  'ui.lorem_html_tags': 'Wrap in <p> HTML Tags',
  'ui.lorem_error_amount': 'Amount must be between {min} and {max}.',
  'ui.lorem_download_txt': 'Download TXT',
  'ui.lorem_privacy_desc':
    'Placeholder text is generated locally in your browser memory without server requests.',
};

function LoremIpsum({ lang = 'en' }: Props) {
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

  const [unit, setUnit] = useState<LoremUnit>('paragraphs');
  const [amountInput, setAmountInput] = useState('3');
  const [startWithClassic, setStartWithClassic] = useState(true);
  const [wrapHtml, setWrapHtml] = useState(false);
  const [seed, setSeed] = useState(0);

  const limits = LOREM_LIMITS[unit];
  const parsedAmount = parseLoremAmount(amountInput, unit);

  const generatedText = useMemo(() => {
    if (parsedAmount === null) return '';
    return generateLoremIpsum({
      amount: parsedAmount,
      unit,
      startWithClassic,
      wrapHtml,
      seed,
    });
  }, [parsedAmount, unit, startWithClassic, wrapHtml, seed]);

  const stats = useMemo(() => analyzeText(generatedText), [generatedText]);

  const handleUnitChange = (nextUnit: LoremUnit) => {
    setUnit(nextUnit);
    const nextLimits = LOREM_LIMITS[nextUnit];
    const currentNum = Number(amountInput.trim());
    if (Number.isInteger(currentNum) && currentNum > nextLimits.max) {
      setAmountInput(String(nextLimits.max));
    }
  };

  const handleRegenerate = () => {
    setSeed((prev) => prev + 1);
  };

  const handleCopy = () => {
    if (!generatedText) return;
    copy(generatedText);
  };

  const handleDownload = () => {
    if (!generatedText) return;
    const ext = wrapHtml ? 'html' : 'txt';
    const mime = wrapHtml ? 'text/html;charset=utf-8' : 'text/plain;charset=utf-8';
    const blob = new Blob([generatedText], { type: mime });
    download(blob, `lorem-ipsum-${unit}-${Date.now()}.${ext}`);
  };

  const errorMessage =
    parsedAmount === null
      ? label('ui.lorem_error_amount')
          .replace('{min}', String(limits.min))
          .replace('{max}', String(limits.max))
      : null;

  return (
    <div className="space-y-6">
      <div className="bg-m3-surface-container rounded-2xl p-5 sm:p-6 space-y-5">
        {/* Top Controls Row (aligned 48px height across all 3 columns) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-3 space-y-1.5">
            <label
              htmlFor="amount"
              className="block text-xs font-semibold text-m3-on-surface-variant"
            >
              {label('ui.amount')} ({limits.min}–{limits.max})
            </label>
            <input
              id="amount"
              type="number"
              min={limits.min}
              max={limits.max}
              inputMode="numeric"
              value={amountInput}
              aria-invalid={parsedAmount === null}
              onChange={(e) => setAmountInput(e.target.value)}
              className={`w-full min-h-[48px] rounded-xl px-4 py-2.5 bg-m3-surface-lowest dark:bg-m3-surface-high text-m3-on-surface border font-mono font-bold tabular-nums text-sm focus:outline-none focus:ring-2 transition-all ${
                parsedAmount === null
                  ? 'border-m3-error focus:border-m3-error focus:ring-m3-error/25'
                  : 'border-m3-outline-variant/45 focus:border-m3-primary focus:ring-m3-primary/25'
              }`}
            />
          </div>

          <div className="lg:col-span-4 space-y-1.5">
            <label
              htmlFor="type"
              className="block text-xs font-semibold text-m3-on-surface-variant"
            >
              {label('ui.type')}
            </label>
            <select
              id="type"
              value={unit}
              onChange={(e) => handleUnitChange(e.target.value as LoremUnit)}
              className="w-full min-h-[48px] rounded-xl px-4 py-2.5 bg-m3-surface-lowest dark:bg-m3-surface-high text-m3-on-surface border border-m3-outline-variant/45 font-semibold text-sm cursor-pointer focus:outline-none focus:border-m3-primary focus:ring-2 focus:ring-m3-primary/25 transition-all"
            >
              <option value="paragraphs">{label('ui.paragraphs')}</option>
              <option value="sentences">{label('ui.sentences')}</option>
              <option value="words">{label('ui.words')}</option>
            </select>
          </div>

          <div className="sm:col-span-2 lg:col-span-5">
            <button
              id="generate-btn"
              type="button"
              disabled={parsedAmount === null}
              onClick={handleRegenerate}
              className="min-h-[48px] w-full px-5 py-2.5 rounded-full font-semibold text-sm flex items-center justify-center gap-2 bg-m3-primary text-m3-on-primary hover:opacity-92 active:scale-[0.98] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary focus-visible:ring-offset-2 focus-visible:ring-offset-m3-surface disabled:bg-m3-surface-highest disabled:text-m3-on-surface-variant/75 disabled:cursor-not-allowed disabled:active:scale-100"
            >
              <RefreshCw size={17} />
              <span>{seed > 0 ? label('ui.generate_new') : label('ui.generate')}</span>
            </button>
          </div>
        </div>

        {/* Option Toggles */}
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            aria-pressed={startWithClassic}
            onClick={() => setStartWithClassic((prev) => !prev)}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold transition-colors flex items-center gap-2 border ${
              startWithClassic
                ? 'bg-m3-primary-container text-m3-on-primary-container border-m3-primary/35'
                : 'bg-m3-surface-lowest dark:bg-m3-surface-high text-m3-on-surface border-m3-outline-variant/45 hover:bg-m3-surface-high dark:hover:bg-m3-surface-highest'
            }`}
          >
            <AlignLeft size={15} />
            <span>{label('ui.lorem_start_classic')}</span>
          </button>

          <button
            type="button"
            aria-pressed={wrapHtml}
            onClick={() => setWrapHtml((prev) => !prev)}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold transition-colors flex items-center gap-2 border ${
              wrapHtml
                ? 'bg-m3-primary-container text-m3-on-primary-container border-m3-primary/35'
                : 'bg-m3-surface-lowest dark:bg-m3-surface-high text-m3-on-surface border-m3-outline-variant/45 hover:bg-m3-surface-high dark:hover:bg-m3-surface-highest'
            }`}
          >
            <Code size={15} />
            <span>{label('ui.lorem_html_tags')}</span>
          </button>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-m3-error-container text-m3-on-error-container text-xs font-semibold flex items-start gap-2"
          >
            <AlertCircle size={16} className="shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Result Textarea */}
        <div className="space-y-2 pt-2 border-t border-m3-outline-variant/30">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="result-text"
              className="text-xs font-semibold text-m3-on-surface-variant"
            >
              {label('ui.result')}
            </label>
            <span className="text-xs font-mono tabular-nums font-semibold text-m3-on-surface-variant">
              {stats.words.toLocaleString()} {label('ui.words')} ·{' '}
              {stats.characters.toLocaleString()} {label('ui.chars')}
            </span>
          </div>

          <textarea
            id="result-text"
            readOnly
            value={generatedText}
            className={`w-full min-h-[260px] sm:min-h-[300px] rounded-xl p-4 bg-m3-surface-lowest dark:bg-m3-surface-low border border-m3-outline-variant/45 text-m3-on-surface text-sm leading-relaxed resize-y focus:outline-none focus:border-m3-primary focus:ring-2 focus:ring-m3-primary/25 ${
              wrapHtml ? 'font-mono' : 'font-sans'
            }`}
          />
        </div>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-m3-outline-variant/30">
          <button
            type="button"
            id="copy-btn"
            onClick={handleCopy}
            disabled={!generatedText}
            className="min-h-[44px] px-5 py-2.5 rounded-full font-semibold text-sm whitespace-nowrap flex items-center justify-center gap-2 bg-m3-primary text-m3-on-primary hover:opacity-92 active:scale-[0.98] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary focus-visible:ring-offset-2 focus-visible:ring-offset-m3-surface disabled:bg-m3-surface-highest disabled:text-m3-on-surface-variant/75 disabled:cursor-not-allowed disabled:active:scale-100"
          >
            {copied ? <Check size={17} /> : <Copy size={17} />}
            <span>{copied ? label('ui.copied') : label('ui.copy')}</span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            disabled={!generatedText}
            className="min-h-[44px] px-4 py-2 rounded-full font-semibold text-xs whitespace-nowrap flex items-center justify-center gap-2 bg-m3-secondary-container text-m3-on-secondary-container hover:brightness-96 dark:hover:brightness-110 active:scale-[0.98] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary disabled:bg-m3-surface-highest disabled:text-m3-on-surface-variant/75 disabled:cursor-not-allowed disabled:hover:brightness-100 disabled:active:scale-100"
          >
            <Download size={16} />
            <span>{label('ui.lorem_download_txt')}</span>
          </button>
        </div>
      </div>

      <PrivacyShieldCard t={t} descKey="ui.lorem_privacy_desc" decorIcon={AlignLeft} />
    </div>
  );
}

export default withErrorBoundary(LoremIpsum);
