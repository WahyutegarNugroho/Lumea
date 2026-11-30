import { withErrorBoundary } from '../ui/withErrorBoundary';
import { PrivacyShieldCard } from '../ui/PrivacyShieldCard';
import { useState, useMemo, useCallback } from 'react';
import {
  AlignLeft,
  Minimize2,
  ArrowDownAZ,
  Copy,
  Check,
  Download,
  Trash2,
  RotateCcw,
  Braces,
  CheckCircle2,
  AlertCircle,
  FileJson2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useTranslations } from '../../lib/i18n';
import { useCopyToClipboard } from '../../lib/hooks/useCopyToClipboard';
import { useDownload } from '../../lib/hooks/useDownload';
import {
  formatByteSize,
  formatJson,
  getJsonSample,
  inspectJson,
  minifyJson,
  sortJsonKeys,
  type IndentOption,
} from '../../lib/jsonFormatterUtils';

interface Props {
  lang?: string;
}

const KEY_FALLBACKS: Record<string, string> = {
  'ui.json_indent_label': 'Indentation',
  'ui.json_indent_tab': 'Tab',
  'ui.json_sort_keys': 'Sort Keys',
  'ui.json_sample': 'Sample',
  'ui.json_copy': 'Copy JSON',
  'ui.json_download': 'Download .json',
  'ui.json_valid': 'Valid JSON',
  'ui.json_status_empty': 'Paste JSON below or click Sample to begin.',
  'ui.json_lines': 'lines',
  'ui.json_items': 'items',
  'ui.json_keys': 'keys',
  'ui.json_line_col': 'Line {line}, Col {col}',
  'ui.json_privacy_desc':
    'Your JSON stays on your device. Formatting, key sorting, and syntax validation run 100% locally in your browser.',
};

function JsonFormatter({ lang = 'en' }: Props) {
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

  const [rawJson, setRawJson] = useState('');
  const [indent, setIndent] = useState<IndentOption>('2');

  const inspection = useMemo(() => inspectJson(rawJson), [rawJson]);
  const hasText = rawJson.trim().length > 0;
  const isValid = inspection.status === 'valid';

  const handleTransform = (action: 'format' | 'minify' | 'sort') => {
    if (!hasText) return;
    try {
      const next =
        action === 'minify'
          ? minifyJson(rawJson)
          : action === 'sort'
            ? sortJsonKeys(rawJson, indent)
            : formatJson(rawJson, indent);
      setRawJson(next);
    } catch (error) {
      toast.error(
        `${label('ui.invalid_json')}: ${error instanceof Error ? error.message : String(error)}`
      );
    }
  };

  const handleLoadSample = () => {
    setRawJson(getJsonSample(lang));
  };

  const handleClear = () => {
    if (!hasText) return;
    setRawJson('');
  };

  const handleCopy = () => {
    if (!hasText) return;
    copy(rawJson);
    toast.success(label('ui.copied'));
  };

  const handleDownload = () => {
    if (!hasText) return;
    const blob = new Blob([rawJson], { type: 'application/json;charset=utf-8' });
    download(blob, `formatted-${Date.now()}.json`);
  };

  const rootSummary = useMemo(() => {
    if (inspection.status !== 'valid') return null;
    if (inspection.rootType === 'object') {
      return `Object (${inspection.entryCount} ${label('ui.json_keys')})`;
    }
    if (inspection.rootType === 'array') {
      return `Array (${inspection.entryCount} ${label('ui.json_items')})`;
    }
    return 'Primitive';
  }, [inspection, label]);

  return (
    <div className="space-y-6">
      {/* Primary Action & Indentation Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5">
          <button
            type="button"
            id="format-btn"
            onClick={() => handleTransform('format')}
            disabled={!hasText}
            className="tool-button-primary min-h-[44px] inline-flex items-center justify-center gap-2 text-sm px-5"
          >
            <AlignLeft size={16} aria-hidden="true" />
            <span>{label('ui.beautify')}</span>
          </button>

          <button
            type="button"
            id="minify-btn"
            onClick={() => handleTransform('minify')}
            disabled={!hasText}
            className="tool-button-tonal min-h-[44px] inline-flex items-center justify-center gap-2 text-sm px-5"
          >
            <Minimize2 size={16} aria-hidden="true" />
            <span>{label('ui.minify')}</span>
          </button>

          <button
            type="button"
            id="sort-btn"
            onClick={() => handleTransform('sort')}
            disabled={!hasText}
            className="tool-button-secondary col-span-2 sm:col-span-1 min-h-[44px] inline-flex items-center justify-center gap-2 text-sm px-4"
          >
            <ArrowDownAZ size={16} aria-hidden="true" />
            <span>{label('ui.json_sort_keys')}</span>
          </button>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2.5">
          <label
            htmlFor="json-indent"
            className="text-xs font-semibold text-m3-on-surface-variant whitespace-nowrap"
          >
            {label('ui.json_indent_label')}
          </label>
          <select
            id="json-indent"
            value={indent}
            onChange={(e) => setIndent(e.target.value as IndentOption)}
            className="min-h-[44px] bg-m3-surface-high text-m3-on-surface border border-m3-outline-variant/50 rounded-full px-4 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
          >
            <option value="2">2 {label('ui.spaces')}</option>
            <option value="4">4 {label('ui.spaces')}</option>
            <option value="tab">{label('ui.json_indent_tab')}</option>
          </select>
        </div>
      </div>

      {/* Main Editor Workspace Card */}
      <div className="bg-m3-surface-container rounded-2xl p-4 sm:p-5 space-y-4">
        {/* Panel Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-m3-outline-variant/40 min-h-[52px]">
          <label
            htmlFor="json-input"
            className="text-xs font-bold text-m3-on-surface flex items-center gap-2 cursor-pointer"
          >
            <Braces size={15} className="text-m3-primary" aria-hidden="true" />
            <span>{label('ui.json_input_output')}</span>
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              id="sample-btn"
              onClick={handleLoadSample}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold bg-m3-surface-lowest dark:bg-m3-surface-low text-m3-on-surface border border-m3-outline-variant/60 hover:bg-m3-surface-high transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
            >
              <RotateCcw size={14} aria-hidden="true" />
              <span>{label('ui.json_sample')}</span>
            </button>

            <button
              type="button"
              id="clear-btn"
              onClick={handleClear}
              disabled={!hasText}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold bg-m3-surface-lowest dark:bg-m3-surface-low text-m3-on-surface-variant border border-m3-outline-variant/60 hover:text-m3-on-surface hover:bg-m3-surface-high transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
            >
              <Trash2 size={14} aria-hidden="true" />
              <span>{label('ui.md_clear')}</span>
            </button>
          </div>
        </div>

        {/* Status & Telemetry Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {inspection.status === 'empty' && (
            <div
              role="status"
              className="inline-flex items-center gap-2 text-xs font-medium text-m3-on-surface-variant"
            >
              <FileJson2 size={15} aria-hidden="true" />
              <span>{label('ui.json_status_empty')}</span>
            </div>
          )}

          {inspection.status === 'valid' && (
            <div
              role="status"
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-m3-tertiary-container text-m3-on-tertiary-container text-xs font-semibold"
            >
              <CheckCircle2 size={14} aria-hidden="true" />
              <span>{label('ui.json_valid')}</span>
              {rootSummary && (
                <span className="opacity-80 font-normal">· {rootSummary}</span>
              )}
            </div>
          )}

          {inspection.status === 'invalid' && (
            <div
              id="error-msg"
              role="alert"
              className="w-full p-3.5 bg-m3-error-container text-m3-on-error-container rounded-xl text-xs font-medium flex items-start gap-2.5"
            >
              <AlertCircle size={16} className="shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-0.5 min-w-0">
                <p className="font-bold">
                  {label('ui.invalid_json')}
                  {inspection.line !== undefined && inspection.column !== undefined
                    ? ` (${label('ui.json_line_col')
                        .replace('{line}', String(inspection.line))
                        .replace('{col}', String(inspection.column))})`
                    : ''}
                </p>
                <p className="break-words opacity-90">{inspection.message}</p>
              </div>
            </div>
          )}

          <div className="text-xs font-mono tabular-nums font-semibold text-m3-on-surface-variant ml-auto">
            {inspection.lineCount.toLocaleString()} {label('ui.json_lines')} ·{' '}
            {formatByteSize(inspection.byteSize)}
          </div>
        </div>

        {/* Code Textarea */}
        <textarea
          id="json-input"
          value={rawJson}
          onChange={(e) => setRawJson(e.target.value)}
          placeholder={label('ui.paste_json')}
          aria-label={label('ui.json_input_output')}
          spellCheck={false}
          className="w-full min-h-[260px] sm:min-h-[380px] rounded-xl p-4 bg-m3-surface-lowest dark:bg-m3-surface-low border border-m3-outline-variant/45 text-m3-on-surface placeholder:text-m3-on-surface-variant/75 font-mono text-sm leading-relaxed resize-y focus:outline-none focus:border-m3-primary focus:ring-2 focus:ring-m3-primary/25 transition-all"
        />

        {/* Export Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-m3-outline-variant/40">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              id="copy-btn"
              onClick={handleCopy}
              disabled={!hasText}
              className="tool-button-secondary min-h-[44px] inline-flex items-center gap-2 text-sm px-5"
            >
              {copied ? (
                <Check size={16} className="text-m3-tertiary" aria-hidden="true" />
              ) : (
                <Copy size={16} aria-hidden="true" />
              )}
              <span>{copied ? label('ui.copied') : label('ui.json_copy')}</span>
            </button>

            <button
              type="button"
              id="download-btn"
              onClick={handleDownload}
              disabled={!hasText || !isValid}
              className="tool-button-secondary min-h-[44px] inline-flex items-center gap-2 text-sm px-5"
            >
              <Download size={16} aria-hidden="true" />
              <span>{label('ui.json_download')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Privacy Card */}
      <PrivacyShieldCard
        t={label}
        descKey="ui.json_privacy_desc"
        decorIcon={Braces}
      />
    </div>
  );
}

export default withErrorBoundary(JsonFormatter);
