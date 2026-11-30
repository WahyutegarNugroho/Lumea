import { withErrorBoundary } from '../ui/withErrorBoundary';
import { PrivacyShieldCard } from '../ui/PrivacyShieldCard';
import { useState, useMemo, useCallback } from 'react';
import {
  Copy,
  Check,
  Trash2,
  RotateCcw,
  FileText,
  Binary,
  AlertCircle,
  Link2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useTranslations } from '../../lib/i18n';
import { useCopyToClipboard } from '../../lib/hooks/useCopyToClipboard';
import { formatByteSize } from '../../lib/jsonFormatterUtils';
import {
  decodeBase64,
  encodeBase64,
  getBase64Sample,
  getTextByteLength,
} from '../../lib/base64Utils';

interface Props {
  lang?: string;
}

const KEY_FALLBACKS: Record<string, string> = {
  'ui.b64_url_safe': 'URL-Safe Base64',
  'ui.b64_invalid_str':
    'Invalid Base64 string. Check characters (A-Z, a-z, 0-9, +, /, -, _) and length.',
  'ui.b64_invalid_utf8': 'Decoded bytes are not valid UTF-8 text.',
  'ui.b64_copy_plain': 'Copy Text',
  'ui.b64_copy_encoded': 'Copy Base64',
  'ui.b64_chars': 'chars',
  'ui.b64_privacy_desc':
    'Your text stays on your device. All Base64 encoding and decoding run 100% locally in your browser.',
  'ui.json_sample': 'Sample',
  'ui.md_clear': 'Clear',
};

function Base64Tool({ lang = 'en' }: Props) {
  const t = useTranslations(lang);
  const plainClipboard = useCopyToClipboard();
  const b64Clipboard = useCopyToClipboard();

  const label = useCallback(
    (key: string): string => {
      const value = t(key);
      return value === key && KEY_FALLBACKS[key] ? KEY_FALLBACKS[key] : value;
    },
    [t]
  );

  const [plainText, setPlainText] = useState('');
  const [base64Text, setBase64Text] = useState('');
  const [urlSafe, setUrlSafe] = useState(false);
  const [decodeError, setDecodeError] = useState<string | null>(null);

  const hasAnyText = plainText.length > 0 || base64Text.length > 0;

  const plainBytes = useMemo(() => getTextByteLength(plainText), [plainText]);
  const b64Bytes = useMemo(() => getTextByteLength(base64Text), [base64Text]);

  const handlePlainChange = (nextPlain: string) => {
    setPlainText(nextPlain);
    setDecodeError(null);
    setBase64Text(encodeBase64(nextPlain, urlSafe));
  };

  const handleBase64Change = (nextB64: string) => {
    setBase64Text(nextB64);
    const result = decodeBase64(nextB64);
    if (result.ok) {
      setPlainText(result.text);
      setDecodeError(null);
    } else {
      setPlainText('');
      setDecodeError(
        result.reason === 'invalid_utf8'
          ? label('ui.b64_invalid_utf8')
          : label('ui.b64_invalid_str')
      );
    }
  };

  const handleToggleUrlSafe = () => {
    const nextUrlSafe = !urlSafe;
    setUrlSafe(nextUrlSafe);
    if (plainText.length > 0) {
      setBase64Text(encodeBase64(plainText, nextUrlSafe));
      setDecodeError(null);
    }
  };

  const handleLoadSample = () => {
    const sample = getBase64Sample(lang);
    setPlainText(sample);
    setBase64Text(encodeBase64(sample, urlSafe));
    setDecodeError(null);
  };

  const handleClear = () => {
    if (!hasAnyText && !decodeError) return;
    setPlainText('');
    setBase64Text('');
    setDecodeError(null);
  };

  const handleCopyPlain = () => {
    if (!plainText) return;
    plainClipboard.copy(plainText);
    toast.success(label('ui.copied'));
  };

  const handleCopyBase64 = () => {
    if (!base64Text) return;
    b64Clipboard.copy(base64Text);
    toast.success(label('ui.copied'));
  };

  return (
    <div className="space-y-6">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          id="url-safe-toggle"
          role="switch"
          aria-checked={urlSafe}
          onClick={handleToggleUrlSafe}
          className={`min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
            urlSafe
              ? 'bg-m3-secondary-container text-m3-on-secondary-container border border-m3-primary/35'
              : 'bg-m3-surface-high text-m3-on-surface-variant border border-transparent hover:text-m3-on-surface'
          }`}
        >
          {urlSafe ? (
            <Check size={15} aria-hidden="true" />
          ) : (
            <Link2 size={15} aria-hidden="true" />
          )}
          <span>{label('ui.b64_url_safe')}</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            id="b64-sample-btn"
            onClick={handleLoadSample}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold bg-m3-surface-container text-m3-on-surface border border-m3-outline-variant/60 hover:bg-m3-surface-high transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
          >
            <RotateCcw size={15} aria-hidden="true" />
            <span>{label('ui.json_sample')}</span>
          </button>

          <button
            type="button"
            id="clear-btn"
            onClick={handleClear}
            disabled={!hasAnyText && !decodeError}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold bg-m3-surface-container text-m3-on-surface-variant border border-m3-outline-variant/60 hover:text-m3-on-surface hover:bg-m3-surface-high transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
          >
            <Trash2 size={15} aria-hidden="true" />
            <span>{label('ui.md_clear')}</span>
          </button>
        </div>
      </div>

      {/* Explicit Decode Validation Error Banner */}
      {decodeError && (
        <div
          id="b64-error-msg"
          role="alert"
          className="p-3.5 bg-m3-error-container text-m3-on-error-container rounded-2xl text-xs sm:text-sm font-medium flex items-start gap-2.5"
        >
          <AlertCircle size={17} className="shrink-0 mt-0.5" aria-hidden="true" />
          <span>{decodeError}</span>
        </div>
      )}

      {/* Balanced Dual Converter Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Normal UTF-8 Text Panel */}
        <section className="bg-m3-surface-container rounded-2xl p-4 sm:p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 min-h-[44px]">
            <label
              htmlFor="plain-text"
              className="text-xs font-bold text-m3-on-surface flex items-center gap-2 cursor-pointer"
            >
              <FileText size={15} className="text-m3-primary" aria-hidden="true" />
              <span>{label('ui.normal_text')}</span>
            </label>

            <button
              type="button"
              id="copy-plain-btn"
              onClick={handleCopyPlain}
              disabled={!plainText}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-m3-secondary-container text-m3-on-secondary-container hover:brightness-96 dark:hover:brightness-110 transition-all disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
            >
              {plainClipboard.copied ? (
                <Check size={14} aria-hidden="true" />
              ) : (
                <Copy size={14} aria-hidden="true" />
              )}
              <span>
                {plainClipboard.copied ? label('ui.copied') : label('ui.b64_copy_plain')}
              </span>
            </button>
          </div>

          <textarea
            id="plain-text"
            value={plainText}
            onChange={(e) => handlePlainChange(e.target.value)}
            placeholder={label('ui.enter_normal_text')}
            spellCheck={false}
            className="w-full min-h-[220px] sm:min-h-[300px] rounded-xl p-4 bg-m3-surface-lowest dark:bg-m3-surface-low border border-m3-outline-variant/45 text-m3-on-surface placeholder:text-m3-on-surface-variant/75 font-mono text-sm leading-relaxed resize-y focus:outline-none focus:border-m3-primary focus:ring-2 focus:ring-m3-primary/25 transition-all"
          />

          <div className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums text-m3-on-surface-variant pt-0.5">
            <span>UTF-8</span>
            <span>
              {plainText.length.toLocaleString()} {label('ui.b64_chars')} ·{' '}
              {formatByteSize(plainBytes)}
            </span>
          </div>
        </section>

        {/* Base64 Output / Decode Input Panel */}
        <section className="bg-m3-surface-container rounded-2xl p-4 sm:p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 min-h-[44px]">
            <label
              htmlFor="base64-text"
              className="text-xs font-bold text-m3-on-surface flex items-center gap-2 cursor-pointer"
            >
              <Binary size={15} className="text-m3-primary" aria-hidden="true" />
              <span>{label('ui.base64_encoded')}</span>
            </label>

            <button
              type="button"
              id="copy-b64-btn"
              onClick={handleCopyBase64}
              disabled={!base64Text}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-m3-secondary-container text-m3-on-secondary-container hover:brightness-96 dark:hover:brightness-110 transition-all disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
            >
              {b64Clipboard.copied ? (
                <Check size={14} aria-hidden="true" />
              ) : (
                <Copy size={14} aria-hidden="true" />
              )}
              <span>
                {b64Clipboard.copied ? label('ui.copied') : label('ui.b64_copy_encoded')}
              </span>
            </button>
          </div>

          <textarea
            id="base64-text"
            value={base64Text}
            onChange={(e) => handleBase64Change(e.target.value)}
            placeholder={label('ui.enter_base64')}
            spellCheck={false}
            aria-invalid={Boolean(decodeError)}
            className={`w-full min-h-[220px] sm:min-h-[300px] rounded-xl p-4 bg-m3-surface-lowest dark:bg-m3-surface-low border text-m3-on-surface placeholder:text-m3-on-surface-variant/75 font-mono text-sm leading-relaxed resize-y focus:outline-none focus:ring-2 transition-all ${
              decodeError
                ? 'border-m3-error focus:border-m3-error focus:ring-m3-error/25'
                : 'border-m3-outline-variant/45 focus:border-m3-primary focus:ring-m3-primary/25'
            }`}
          />

          <div className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums text-m3-on-surface-variant pt-0.5">
            <span>{urlSafe ? 'Base64URL (RFC 4648)' : 'Base64 (RFC 4648)'}</span>
            <span>
              {base64Text.length.toLocaleString()} {label('ui.b64_chars')} ·{' '}
              {formatByteSize(b64Bytes)}
            </span>
          </div>
        </section>
      </div>

      {/* Standard Lumea Privacy Card */}
      <PrivacyShieldCard
        t={label}
        descKey="ui.b64_privacy_desc"
        decorIcon={Binary}
      />
    </div>
  );
}

export default withErrorBoundary(Base64Tool);
