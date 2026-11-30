import { withErrorBoundary } from '../ui/withErrorBoundary';
import { PrivacyShieldCard } from '../ui/PrivacyShieldCard';
import { useState, useMemo, useCallback } from 'react';
import {
  Copy,
  Check,
  Trash2,
  RotateCcw,
  Link2,
  Code2,
  AlertCircle,
  Space,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useTranslations } from '../../lib/i18n';
import { useCopyToClipboard } from '../../lib/hooks/useCopyToClipboard';
import { formatByteSize } from '../../lib/jsonFormatterUtils';
import { getTextByteLength } from '../../lib/base64Utils';
import {
  decodeUrlText,
  encodeUrlText,
  getUrlSample,
  type UrlEncodeMode,
} from '../../lib/urlToolUtils';

interface Props {
  lang?: string;
}

const KEY_FALLBACKS: Record<string, string> = {
  'ui.decoded_url': 'Decoded URL / Normal Text',
  'ui.encoded_url': 'Encoded URL',
  'ui.enter_decoded': 'Enter normal text or URL here...',
  'ui.enter_encoded': 'Enter encoded URL here...',
  'ui.url_mode_component': 'Component (encodeURIComponent)',
  'ui.url_mode_full': 'Full URL (encodeURI)',
  'ui.url_plus_space': 'Treat + as space',
  'ui.url_invalid_encoding':
    'Malformed percent-encoding detected (for example invalid %XX sequence).',
  'ui.url_copy_decoded': 'Copy Decoded',
  'ui.url_copy_encoded': 'Copy Encoded',
  'ui.url_privacy_desc':
    'URLs and query parameters stay on your device. Encoding and decoding run 100% locally in your browser.',
  'ui.json_sample': 'Sample',
  'ui.md_clear': 'Clear',
  'ui.b64_chars': 'chars',
};

function UrlTool({ lang = 'en' }: Props) {
  const t = useTranslations(lang);
  const decodedClipboard = useCopyToClipboard();
  const encodedClipboard = useCopyToClipboard();

  const label = useCallback(
    (key: string): string => {
      const value = t(key);
      return value === key && KEY_FALLBACKS[key] ? KEY_FALLBACKS[key] : value;
    },
    [t]
  );

  const [decodedText, setDecodedText] = useState('');
  const [encodedText, setEncodedText] = useState('');
  const [mode, setMode] = useState<UrlEncodeMode>('component');
  const [plusAsSpace, setPlusAsSpace] = useState(true);
  const [decodeError, setDecodeError] = useState<string | null>(null);

  const hasAnyText = decodedText.length > 0 || encodedText.length > 0;
  const decodedBytes = useMemo(() => getTextByteLength(decodedText), [decodedText]);
  const encodedBytes = useMemo(() => getTextByteLength(encodedText), [encodedText]);

  const handleDecodedChange = (nextDecoded: string) => {
    setDecodedText(nextDecoded);
    const res = encodeUrlText(nextDecoded, mode);
    if (res.ok) {
      setEncodedText(res.encoded);
      setDecodeError(null);
    } else {
      setEncodedText('');
      setDecodeError(label('ui.url_invalid_encoding'));
    }
  };

  const handleEncodedChange = (nextEncoded: string) => {
    setEncodedText(nextEncoded);
    const res = decodeUrlText(nextEncoded, mode, plusAsSpace);
    if (res.ok) {
      setDecodedText(res.decoded);
      setDecodeError(null);
    } else {
      setDecodedText('');
      setDecodeError(label('ui.url_invalid_encoding'));
    }
  };

  const handleModeChange = (nextMode: UrlEncodeMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    if (decodedText.length > 0) {
      const res = encodeUrlText(decodedText, nextMode);
      if (res.ok) {
        setEncodedText(res.encoded);
        setDecodeError(null);
      }
    }
  };

  const handleTogglePlus = () => {
    const nextPlus = !plusAsSpace;
    setPlusAsSpace(nextPlus);
    if (encodedText.length > 0) {
      const res = decodeUrlText(encodedText, mode, nextPlus);
      if (res.ok) {
        setDecodedText(res.decoded);
        setDecodeError(null);
      }
    }
  };

  const handleLoadSample = () => {
    const sample = getUrlSample(lang);
    setDecodedText(sample);
    const res = encodeUrlText(sample, mode);
    if (res.ok) {
      setEncodedText(res.encoded);
    }
    setDecodeError(null);
  };

  const handleClear = () => {
    if (!hasAnyText && !decodeError) return;
    setDecodedText('');
    setEncodedText('');
    setDecodeError(null);
  };

  const handleCopyDecoded = () => {
    if (!decodedText) return;
    decodedClipboard.copy(decodedText);
    toast.success(label('ui.copied'));
  };

  const handleCopyEncoded = () => {
    if (!encodedText) return;
    encodedClipboard.copy(encodedText);
    toast.success(label('ui.copied'));
  };

  return (
    <div className="space-y-6">
      {/* Top Toolbar: Encoding Mode, + Space Toggle, Sample & Clear */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="radiogroup"
            aria-label="URL encoding mode"
            className="flex flex-wrap items-center gap-2"
          >
            {(
              [
                { id: 'component', labelKey: 'ui.url_mode_component' },
                { id: 'full', labelKey: 'ui.url_mode_full' },
              ] as const
            ).map((opt) => {
              const selected = mode === opt.id;
              return (
                <button
                  type="button"
                  key={opt.id}
                  id={`url-mode-${opt.id}`}
                  role="radio"
                  aria-checked={selected}
                  onClick={() => handleModeChange(opt.id)}
                  className={`min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
                    selected
                      ? 'bg-m3-secondary-container text-m3-on-secondary-container border border-m3-primary/35'
                      : 'bg-m3-surface-high text-m3-on-surface-variant border border-transparent hover:text-m3-on-surface'
                  }`}
                >
                  {selected && <Check size={15} aria-hidden="true" />}
                  <span>{label(opt.labelKey)}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            id="url-plus-toggle"
            role="switch"
            aria-checked={plusAsSpace}
            onClick={handleTogglePlus}
            className={`min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
              plusAsSpace
                ? 'bg-m3-tertiary-container text-m3-on-tertiary-container border border-m3-tertiary/30'
                : 'bg-m3-surface-high text-m3-on-surface-variant border border-transparent hover:text-m3-on-surface'
            }`}
          >
            {plusAsSpace ? (
              <Check size={15} aria-hidden="true" />
            ) : (
              <Space size={15} aria-hidden="true" />
            )}
            <span>{label('ui.url_plus_space')}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            id="url-sample-btn"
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

      {/* Explicit Percent-Encoding Error Banner */}
      {decodeError && (
        <div
          id="url-error-msg"
          role="alert"
          className="p-3.5 bg-m3-error-container text-m3-on-error-container rounded-2xl text-xs sm:text-sm font-medium flex items-start gap-2.5"
        >
          <AlertCircle size={17} className="shrink-0 mt-0.5" aria-hidden="true" />
          <span>{decodeError}</span>
        </div>
      )}

      {/* Side-by-Side Decoded & Encoded Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-m3-surface-container rounded-2xl p-4 sm:p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 min-h-[44px]">
            <label
              htmlFor="decoded-url"
              className="text-xs font-bold text-m3-on-surface flex items-center gap-2 cursor-pointer"
            >
              <Link2 size={15} className="text-m3-primary" aria-hidden="true" />
              <span>{label('ui.decoded_url')}</span>
            </label>

            <button
              type="button"
              id="copy-decoded-btn"
              onClick={handleCopyDecoded}
              disabled={!decodedText}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-m3-secondary-container text-m3-on-secondary-container hover:brightness-96 dark:hover:brightness-110 transition-all disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
            >
              {decodedClipboard.copied ? (
                <Check size={14} aria-hidden="true" />
              ) : (
                <Copy size={14} aria-hidden="true" />
              )}
              <span>
                {decodedClipboard.copied ? label('ui.copied') : label('ui.url_copy_decoded')}
              </span>
            </button>
          </div>

          <textarea
            id="decoded-url"
            value={decodedText}
            onChange={(e) => handleDecodedChange(e.target.value)}
            placeholder={label('ui.enter_decoded')}
            spellCheck={false}
            className="w-full min-h-[220px] sm:min-h-[300px] rounded-xl p-4 bg-m3-surface-lowest dark:bg-m3-surface-low border border-m3-outline-variant/45 text-m3-on-surface placeholder:text-m3-on-surface-variant/75 font-mono text-sm leading-relaxed resize-y focus:outline-none focus:border-m3-primary focus:ring-2 focus:ring-m3-primary/25 transition-all"
          />

          <div className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums text-m3-on-surface-variant pt-0.5">
            <span>UTF-8 Text</span>
            <span>
              {decodedText.length.toLocaleString()} {label('ui.b64_chars')} ·{' '}
              {formatByteSize(decodedBytes)}
            </span>
          </div>
        </section>

        <section className="bg-m3-surface-container rounded-2xl p-4 sm:p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 min-h-[44px]">
            <label
              htmlFor="encoded-url"
              className="text-xs font-bold text-m3-on-surface flex items-center gap-2 cursor-pointer"
            >
              <Code2 size={15} className="text-m3-primary" aria-hidden="true" />
              <span>{label('ui.encoded_url')}</span>
            </label>

            <button
              type="button"
              id="copy-encoded-btn"
              onClick={handleCopyEncoded}
              disabled={!encodedText}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-m3-secondary-container text-m3-on-secondary-container hover:brightness-96 dark:hover:brightness-110 transition-all disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
            >
              {encodedClipboard.copied ? (
                <Check size={14} aria-hidden="true" />
              ) : (
                <Copy size={14} aria-hidden="true" />
              )}
              <span>
                {encodedClipboard.copied ? label('ui.copied') : label('ui.url_copy_encoded')}
              </span>
            </button>
          </div>

          <textarea
            id="encoded-url"
            value={encodedText}
            onChange={(e) => handleEncodedChange(e.target.value)}
            placeholder={label('ui.enter_encoded')}
            spellCheck={false}
            aria-invalid={Boolean(decodeError)}
            className={`w-full min-h-[220px] sm:min-h-[300px] rounded-xl p-4 bg-m3-surface-lowest dark:bg-m3-surface-low border text-m3-on-surface placeholder:text-m3-on-surface-variant/75 font-mono text-sm leading-relaxed resize-y focus:outline-none focus:ring-2 transition-all ${
              decodeError
                ? 'border-m3-error focus:border-m3-error focus:ring-m3-error/25'
                : 'border-m3-outline-variant/45 focus:border-m3-primary focus:ring-m3-primary/25'
            }`}
          />

          <div className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums text-m3-on-surface-variant pt-0.5">
            <span>{mode === 'full' ? 'encodeURI' : 'encodeURIComponent'}</span>
            <span>
              {encodedText.length.toLocaleString()} {label('ui.b64_chars')} ·{' '}
              {formatByteSize(encodedBytes)}
            </span>
          </div>
        </section>
      </div>

      <PrivacyShieldCard
        t={label}
        descKey="ui.url_privacy_desc"
        decorIcon={Link2}
      />
    </div>
  );
}

export default withErrorBoundary(UrlTool);
