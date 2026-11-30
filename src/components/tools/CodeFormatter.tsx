import { withErrorBoundary } from '../ui/withErrorBoundary';
import { PrivacyShieldCard } from '../ui/PrivacyShieldCard';
import { useState, useMemo, useCallback } from 'react';
import {
  Copy,
  Check,
  RefreshCw,
  Code2,
  FileCode2,
  RotateCcw,
  Trash2,
  Download,
  AlertCircle,
  SlidersHorizontal,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useTranslations } from '../../lib/i18n';
import { useCopyToClipboard } from '../../lib/hooks/useCopyToClipboard';
import { useDownload } from '../../lib/hooks/useDownload';
import { formatByteSize } from '../../lib/jsonFormatterUtils';
import {
  formatCodeWithPrettier,
  getCodeFileExtension,
  getCodeMetrics,
  getCodeSample,
  resolvePrettierParser,
  type CodeLanguage,
} from '../../lib/codeFormatterUtils';

interface Props {
  lang?: string;
}

const LANGUAGES: readonly { id: CodeLanguage; nameKey: string }[] = [
  { id: 'babel', nameKey: 'ui.lang_js_json' },
  { id: 'html', nameKey: 'ui.lang_html' },
  { id: 'css', nameKey: 'ui.lang_css' },
];

const KEY_FALLBACKS: Record<string, string> = {
  'ui.code_input_label': 'Source Code Editor',
  'ui.code_empty_hint': 'Paste unformatted code or click Sample, then run Format Code.',
  'ui.code_download': 'Download File',
  'ui.code_formatting': 'Formatting...',
  'ui.code_tab_width': 'Tab Width',
  'ui.code_formatted_success': 'Formatted with Prettier',
  'ui.json_sample': 'Sample',
  'ui.md_clear': 'Clear',
  'ui.json_lines': 'lines',
};

function CodeFormatter({ lang = 'en' }: Props) {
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

  const [code, setCode] = useState('');
  const [selectedLang, setSelectedLang] = useState<CodeLanguage>('babel');
  const [tabWidth, setTabWidth] = useState<2 | 4>(2);
  const [isProcessing, setIsProcessing] = useState(false);
  const [formatError, setFormatError] = useState<string | null>(null);

  const hasCode = code.trim().length > 0;
  const metrics = useMemo(() => getCodeMetrics(code), [code]);
  const activeParser = useMemo(
    () => resolvePrettierParser(selectedLang, code),
    [selectedLang, code]
  );

  const handleCodeChange = (next: string) => {
    setCode(next);
    if (formatError) setFormatError(null);
  };

  const handleFormatCode = async () => {
    if (!hasCode) return;
    setIsProcessing(true);
    setFormatError(null);

    try {
      const formatted = await formatCodeWithPrettier(code, {
        lang: selectedLang,
        tabWidth,
      });
      setCode(formatted);
      toast.success(label('ui.code_formatted_success'));
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      setFormatError(msg);
      toast.error(label('ui.error_format_failed'));
    } finally {
      setIsProcessing(false);
    }
  };

  const handleLoadSample = () => {
    setCode(getCodeSample(selectedLang));
    setFormatError(null);
  };

  const handleClear = () => {
    if (!hasCode) return;
    setCode('');
    setFormatError(null);
  };

  const handleCopy = () => {
    if (!hasCode) return;
    copy(code);
    toast.success(label('ui.copied'));
  };

  const handleDownload = () => {
    if (!hasCode) return;
    const ext = getCodeFileExtension(selectedLang, code);
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    download(blob, `formatted-${Date.now()}.${ext}`);
  };

  return (
    <div className="space-y-6">
      {/* Top Language & Formatting Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div
          className="flex flex-wrap items-center gap-2"
          role="radiogroup"
          aria-label={label('ui.select_lang')}
        >
          {LANGUAGES.map((item) => {
            const isSelected = selectedLang === item.id;
            return (
              <button
                type="button"
                key={item.id}
                role="radio"
                aria-checked={isSelected}
                onClick={() => {
                  setSelectedLang(item.id);
                  if (formatError) setFormatError(null);
                }}
                className={`min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
                  isSelected
                    ? 'bg-m3-secondary-container text-m3-on-secondary-container border border-m3-primary/35'
                    : 'bg-m3-surface-high text-m3-on-surface-variant border border-transparent hover:text-m3-on-surface'
                }`}
              >
                {isSelected && <Check size={15} aria-hidden="true" />}
                <span>{label(item.nameKey)}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2.5">
          <div className="flex items-center gap-2">
            <label
              htmlFor="code-tab-width"
              className="text-xs font-semibold text-m3-on-surface-variant whitespace-nowrap"
            >
              {label('ui.code_tab_width')}
            </label>
            <select
              id="code-tab-width"
              value={tabWidth}
              onChange={(e) => setTabWidth(Number(e.target.value) === 4 ? 4 : 2)}
              className="min-h-[44px] bg-m3-surface-high text-m3-on-surface border border-m3-outline-variant/50 rounded-full px-4 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
            >
              <option value={2}>2 {label('ui.spaces')}</option>
              <option value={4}>4 {label('ui.spaces')}</option>
            </select>
          </div>

          <button
            type="button"
            id="format-code-btn"
            onClick={handleFormatCode}
            disabled={isProcessing || !hasCode}
            className="tool-button-primary min-h-[44px] inline-flex items-center justify-center gap-2 px-6 text-sm"
          >
            {isProcessing ? (
              <RefreshCw size={16} className="animate-spin" aria-hidden="true" />
            ) : (
              <Code2 size={16} aria-hidden="true" />
            )}
            <span>{isProcessing ? label('ui.code_formatting') : label('ui.beautify_code')}</span>
          </button>
        </div>
      </div>

      {/* Main Editor Card */}
      <div className="bg-m3-surface-container rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-m3-outline-variant/40 min-h-[52px]">
          <label
            htmlFor="code-input"
            className="text-xs font-bold text-m3-on-surface flex items-center gap-2 cursor-pointer"
          >
            <FileCode2 size={15} className="text-m3-primary" aria-hidden="true" />
            <span>{label('ui.code_input_label')}</span>
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              id="code-sample-btn"
              onClick={handleLoadSample}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold bg-m3-surface-lowest dark:bg-m3-surface-low text-m3-on-surface border border-m3-outline-variant/60 hover:bg-m3-surface-high transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
            >
              <RotateCcw size={14} aria-hidden="true" />
              <span>{label('ui.json_sample')}</span>
            </button>

            <button
              type="button"
              id="code-clear-btn"
              onClick={handleClear}
              disabled={!hasCode}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold bg-m3-surface-lowest dark:bg-m3-surface-low text-m3-on-surface-variant border border-m3-outline-variant/60 hover:text-m3-on-surface hover:bg-m3-surface-high transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
            >
              <Trash2 size={14} aria-hidden="true" />
              <span>{label('ui.md_clear')}</span>
            </button>
          </div>
        </div>

        {/* Status / Syntax Error Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {formatError ? (
            <div
              role="alert"
              className="w-full p-3.5 bg-m3-error-container text-m3-on-error-container rounded-xl text-xs font-medium flex items-start gap-2.5"
            >
              <AlertCircle size={16} className="shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1 min-w-0">
                <p className="font-bold">{label('ui.error_format_failed')}</p>
                <pre className="whitespace-pre-wrap break-words font-mono text-[11px] leading-snug opacity-90">
                  {formatError}
                </pre>
              </div>
            </div>
          ) : (
            <div
              role="status"
              className="inline-flex items-center gap-2 text-xs font-medium text-m3-on-surface-variant"
            >
              <SlidersHorizontal size={14} aria-hidden="true" />
              <span>
                {hasCode
                  ? `Prettier (${activeParser.toUpperCase()})`
                  : label('ui.code_empty_hint')}
              </span>
            </div>
          )}

          <div className="text-xs font-mono tabular-nums font-semibold text-m3-on-surface-variant ml-auto">
            {metrics.lineCount.toLocaleString()} {label('ui.json_lines')} ·{' '}
            {formatByteSize(metrics.byteSize)}
          </div>
        </div>

        <textarea
          id="code-input"
          value={code}
          onChange={(e) => handleCodeChange(e.target.value)}
          placeholder={label('ui.paste_messy_code')}
          aria-label={label('ui.code_input_label')}
          spellCheck={false}
          className="w-full min-h-[260px] sm:min-h-[380px] rounded-xl p-4 bg-m3-surface-lowest dark:bg-m3-surface-low border border-m3-outline-variant/45 text-m3-on-surface placeholder:text-m3-on-surface-variant/75 font-mono text-sm leading-relaxed resize-y focus:outline-none focus:border-m3-primary focus:ring-2 focus:ring-m3-primary/25 transition-all"
        />

        {/* Export Footer Actions */}
        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-m3-outline-variant/40">
          <button
            type="button"
            id="code-copy-btn"
            onClick={handleCopy}
            disabled={!hasCode}
            className="tool-button-secondary min-h-[44px] inline-flex items-center gap-2 text-sm px-5"
          >
            {copied ? (
              <Check size={16} className="text-m3-tertiary" aria-hidden="true" />
            ) : (
              <Copy size={16} aria-hidden="true" />
            )}
            <span>{copied ? label('ui.copied') : label('ui.copy')}</span>
          </button>

          <button
            type="button"
            id="code-download-btn"
            onClick={handleDownload}
            disabled={!hasCode}
            className="tool-button-secondary min-h-[44px] inline-flex items-center gap-2 text-sm px-5"
          >
            <Download size={16} aria-hidden="true" />
            <span>{label('ui.code_download')}</span>
          </button>
        </div>
      </div>

      {/* Standard Lumea Privacy Card */}
      <PrivacyShieldCard
        t={label}
        descKey="ui.code_privacy_desc"
        decorIcon={Code2}
      />
    </div>
  );
}

export default withErrorBoundary(CodeFormatter);
