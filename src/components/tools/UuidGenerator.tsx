import { withErrorBoundary } from '../ui/withErrorBoundary';
import { PrivacyShieldCard } from '../ui/PrivacyShieldCard';
import { useState, useMemo, useCallback } from 'react';
import {
  Copy,
  Check,
  RefreshCw,
  Trash2,
  Download,
  Fingerprint,
  Braces,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useTranslations } from '../../lib/i18n';
import { useCopyToClipboard } from '../../lib/hooks/useCopyToClipboard';
import { useDownload } from '../../lib/hooks/useDownload';
import { formatByteSize } from '../../lib/jsonFormatterUtils';
import { getTextByteLength } from '../../lib/base64Utils';
import {
  clampUuidQuantity,
  generateUuidBatch,
  MAX_UUID_QUANTITY,
  MIN_UUID_QUANTITY,
} from '../../lib/uuidGeneratorUtils';

interface Props {
  lang?: string;
}

const QUANTITY_PRESETS = [1, 5, 10, 25, 50] as const;

const KEY_FALLBACKS: Record<string, string> = {
  'ui.quantity': 'Quantity',
  'ui.generate_uuids': 'Generate UUIDs',
  'ui.generated_uuids': 'Generated UUIDs (v4)',
  'ui.copy_all': 'Copy All',
  'ui.uuid_uppercase': 'Uppercase (A-F)',
  'ui.uuid_hyphens': 'Include Hyphens (-)',
  'ui.uuid_as_json': 'JSON Array',
  'ui.uuid_download_txt': 'Download TXT',
  'ui.uuid_count_badge': '{count} UUIDs',
  'ui.uuid_empty_hint': 'Click Generate UUIDs or pick a preset quantity above.',
  'ui.uuid_privacy_desc':
    'UUIDs are generated locally inside your browser using crypto.getRandomValues(). Nothing is ever transmitted.',
  'ui.md_clear': 'Clear',
};

function reformatExistingUuids(
  uuids: string[],
  uppercase: boolean,
  hyphens: boolean
): string[] {
  return uuids.map((id) => {
    const bare = id.replace(/-/g, '').toLowerCase();
    const formatted = hyphens
      ? `${bare.slice(0, 8)}-${bare.slice(8, 12)}-${bare.slice(12, 16)}-${bare.slice(16, 20)}-${bare.slice(20)}`
      : bare;
    return uppercase ? formatted.toUpperCase() : formatted;
  });
}

function UuidGenerator({ lang = 'en' }: Props) {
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

  const [quantityInput, setQuantityInput] = useState('5');
  const [uppercase, setUppercase] = useState(false);
  const [hyphens, setHyphens] = useState(true);
  const [asJson, setAsJson] = useState(false);
  const [uuids, setUuids] = useState<string[]>(() =>
    generateUuidBatch({ quantity: 5, uppercase: false, hyphens: true }).uuids
  );
  const [spinning, setSpinning] = useState(false);

  const formattedUuids = useMemo(
    () => reformatExistingUuids(uuids, uppercase, hyphens),
    [uuids, uppercase, hyphens]
  );

  const formattedOutput = useMemo(() => {
    if (formattedUuids.length === 0) return '';
    return asJson ? JSON.stringify(formattedUuids, null, 2) : formattedUuids.join('\n');
  }, [formattedUuids, asJson]);

  const outputBytes = useMemo(() => getTextByteLength(formattedOutput), [formattedOutput]);

  const runBatch = (qty: number) => {
    const result = generateUuidBatch({
      quantity: qty,
      uppercase: false,
      hyphens: true,
    });
    setQuantityInput(String(result.clampedQuantity));
    setUuids(result.uuids);
    setSpinning(true);
    setTimeout(() => setSpinning(false), 350);
  };

  const handleGenerateClick = () => {
    const parsed = parseInt(quantityInput, 10);
    runBatch(Number.isNaN(parsed) ? MIN_UUID_QUANTITY : parsed);
  };

  const handlePresetClick = (preset: number) => {
    runBatch(preset);
  };

  const handleToggleUppercase = () => {
    setUppercase((prev) => !prev);
  };

  const handleToggleHyphens = () => {
    setHyphens((prev) => !prev);
  };

  const handleCopyAll = () => {
    if (!formattedOutput) return;
    copy(formattedOutput);
    toast.success(label('ui.copied'));
  };

  const handleDownload = () => {
    if (!formattedOutput) return;
    const ext = asJson ? 'json' : 'txt';
    const mime = asJson ? 'application/json;charset=utf-8' : 'text/plain;charset=utf-8';
    const blob = new Blob([formattedOutput], { type: mime });
    download(blob, `uuids-v4-${Date.now()}.${ext}`);
  };

  const handleClear = () => {
    if (uuids.length === 0) return;
    setUuids([]);
  };

  const activeQuantityNum = clampUuidQuantity(parseInt(quantityInput, 10) || 0);

  return (
    <div className="space-y-6">
      {/* Top Batch & Format Controls */}
      <div className="bg-m3-surface-container rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2">
            <label
              htmlFor="quantity"
              className="block text-xs font-bold text-m3-on-surface"
            >
              {label('ui.quantity')} (1–100)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="number"
                id="quantity"
                min={MIN_UUID_QUANTITY}
                max={MAX_UUID_QUANTITY}
                value={quantityInput}
                onChange={(e) => setQuantityInput(e.target.value)}
                onBlur={() => {
                  const parsed = parseInt(quantityInput, 10);
                  setQuantityInput(
                    String(clampUuidQuantity(Number.isNaN(parsed) ? MIN_UUID_QUANTITY : parsed))
                  );
                }}
                className="min-h-[44px] w-24 rounded-xl px-3 py-2 text-center font-mono font-bold tabular-nums bg-m3-surface-lowest dark:bg-m3-surface-low border border-m3-outline-variant/50 text-m3-on-surface focus:outline-none focus:border-m3-primary focus:ring-2 focus:ring-m3-primary/25"
              />

              <div className="flex flex-wrap items-center gap-1.5">
                {QUANTITY_PRESETS.map((preset) => {
                  const active = activeQuantityNum === preset && uuids.length === preset;
                  return (
                    <button
                      type="button"
                      key={preset}
                      onClick={() => handlePresetClick(preset)}
                      aria-pressed={active}
                      className={`min-h-[44px] min-w-[44px] px-3 rounded-full font-mono text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
                        active
                          ? 'bg-m3-secondary-container text-m3-on-secondary-container border border-m3-primary/35'
                          : 'bg-m3-surface-lowest dark:bg-m3-surface-low text-m3-on-surface-variant border border-m3-outline-variant/45 hover:text-m3-on-surface'
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <button
            type="button"
            id="generate-btn"
            onClick={handleGenerateClick}
            className="tool-button-primary min-h-[44px] inline-flex items-center justify-center gap-2 text-sm px-6 shrink-0"
          >
            <RefreshCw
              size={16}
              className={spinning ? 'animate-spin' : ''}
              aria-hidden="true"
            />
            <span>{label('ui.generate_uuids')}</span>
          </button>
        </div>

        {/* Format Toggles */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-m3-outline-variant/40">
          <button
            type="button"
            id="uuid-uppercase-toggle"
            role="switch"
            aria-checked={uppercase}
            onClick={handleToggleUppercase}
            className={`min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
              uppercase
                ? 'bg-m3-secondary-container text-m3-on-secondary-container border border-m3-primary/35'
                : 'bg-m3-surface-lowest dark:bg-m3-surface-low text-m3-on-surface-variant border border-m3-outline-variant/45 hover:text-m3-on-surface'
            }`}
          >
            {uppercase && <Check size={14} aria-hidden="true" />}
            <span>{label('ui.uuid_uppercase')}</span>
          </button>

          <button
            type="button"
            id="uuid-hyphens-toggle"
            role="switch"
            aria-checked={hyphens}
            onClick={handleToggleHyphens}
            className={`min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
              hyphens
                ? 'bg-m3-secondary-container text-m3-on-secondary-container border border-m3-primary/35'
                : 'bg-m3-surface-lowest dark:bg-m3-surface-low text-m3-on-surface-variant border border-m3-outline-variant/45 hover:text-m3-on-surface'
            }`}
          >
            {hyphens && <Check size={14} aria-hidden="true" />}
            <span>{label('ui.uuid_hyphens')}</span>
          </button>

          <button
            type="button"
            id="uuid-json-toggle"
            role="switch"
            aria-checked={asJson}
            onClick={() => setAsJson((prev) => !prev)}
            className={`min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
              asJson
                ? 'bg-m3-secondary-container text-m3-on-secondary-container border border-m3-primary/35'
                : 'bg-m3-surface-lowest dark:bg-m3-surface-low text-m3-on-surface-variant border border-m3-outline-variant/45 hover:text-m3-on-surface'
            }`}
          >
            {asJson ? (
              <Check size={14} aria-hidden="true" />
            ) : (
              <Braces size={14} aria-hidden="true" />
            )}
            <span>{label('ui.uuid_as_json')}</span>
          </button>
        </div>
      </div>

      {/* Output Panel */}
      <section className="bg-m3-surface-container rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 min-h-[44px]">
          <label
            htmlFor="uuid-output"
            className="text-xs font-bold text-m3-on-surface flex items-center gap-2 cursor-pointer"
          >
            <Fingerprint size={15} className="text-m3-primary" aria-hidden="true" />
            <span>{label('ui.generated_uuids')}</span>
          </label>

          <span className="text-xs font-mono tabular-nums font-semibold text-m3-on-surface-variant">
            {label('ui.uuid_count_badge').replace('{count}', String(uuids.length))} ·{' '}
            {formatByteSize(outputBytes)}
          </span>
        </div>

        <textarea
          id="uuid-output"
          value={formattedOutput}
          readOnly
          wrap="off"
          placeholder={label('ui.uuid_empty_hint')}
          spellCheck={false}
          className="w-full min-h-[240px] sm:min-h-[300px] rounded-xl p-4 bg-m3-surface-lowest dark:bg-m3-surface-low border border-m3-outline-variant/45 text-m3-on-surface placeholder:text-m3-on-surface-variant/75 font-mono text-xs sm:text-sm leading-relaxed whitespace-pre overflow-x-auto resize-y focus:outline-none focus:border-m3-primary focus:ring-2 focus:ring-m3-primary/25 transition-all"
        />

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            id="copy-btn"
            onClick={handleCopyAll}
            disabled={!formattedOutput}
            className="tool-button-secondary min-h-[44px] inline-flex items-center gap-2 text-sm px-5"
          >
            {copied ? (
              <Check size={16} className="text-m3-tertiary" aria-hidden="true" />
            ) : (
              <Copy size={16} aria-hidden="true" />
            )}
            <span>{copied ? label('ui.copied') : label('ui.copy_all')}</span>
          </button>

          <button
            type="button"
            id="download-btn"
            onClick={handleDownload}
            disabled={!formattedOutput}
            className="tool-button-secondary min-h-[44px] inline-flex items-center gap-2 text-sm px-5"
          >
            <Download size={16} aria-hidden="true" />
            <span>{label('ui.uuid_download_txt')}</span>
          </button>

          <button
            type="button"
            id="clear-btn"
            onClick={handleClear}
            disabled={!formattedOutput}
            className="tool-button-secondary min-h-[44px] inline-flex items-center gap-2 text-sm px-5"
          >
            <Trash2 size={16} aria-hidden="true" />
            <span>{label('ui.md_clear')}</span>
          </button>
        </div>
      </section>

      <PrivacyShieldCard
        t={label}
        descKey="ui.uuid_privacy_desc"
        decorIcon={Fingerprint}
      />
    </div>
  );
}

export default withErrorBoundary(UuidGenerator);
