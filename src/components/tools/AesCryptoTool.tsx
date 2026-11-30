import { withErrorBoundary } from '../ui/withErrorBoundary';
import { PrivacyShieldCard } from '../ui/PrivacyShieldCard';
import { useState, useMemo, useCallback } from 'react';
import {
  Lock,
  Unlock,
  KeyRound,
  Eye,
  EyeOff,
  Copy,
  Check,
  Download,
  Trash2,
  RotateCcw,
  ArrowLeftRight,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useTranslations } from '../../lib/i18n';
import { useCopyToClipboard } from '../../lib/hooks/useCopyToClipboard';
import { useDownload } from '../../lib/hooks/useDownload';
import { formatByteSize } from '../../lib/jsonFormatterUtils';
import { getTextByteLength } from '../../lib/base64Utils';
import {
  decryptAesGcm,
  encryptAesGcm,
  generatePassphrase,
  getAesSamplePlaintext,
} from '../../lib/aesCryptoUtils';

interface Props {
  lang?: string;
}

type CryptoMode = 'encrypt' | 'decrypt';

const KEY_FALLBACKS: Record<string, string> = {
  'ui.aes_mode_encrypt': 'Encrypt',
  'ui.aes_mode_decrypt': 'Decrypt',
  'ui.aes_passphrase': 'Secret Passphrase',
  'ui.aes_passphrase_placeholder': 'Enter strong secret key or generate one...',
  'ui.aes_generate_key': 'Generate Key',
  'ui.aes_show_key': 'Show passphrase',
  'ui.aes_hide_key': 'Hide passphrase',
  'ui.aes_encrypt_btn': 'Encrypt Text',
  'ui.aes_decrypt_btn': 'Decrypt Text',
  'ui.aes_processing': 'Processing...',
  'ui.aes_input_plain': 'Plaintext Input',
  'ui.aes_input_cipher': 'Encrypted Base64 Payload',
  'ui.aes_output_cipher': 'Encrypted Output (AES-GCM 256-bit)',
  'ui.aes_output_plain': 'Decrypted Output',
  'ui.aes_plain_placeholder': 'Type or paste sensitive text to encrypt...',
  'ui.aes_cipher_placeholder': 'Paste AES-GCM encrypted Base64 payload to decrypt...',
  'ui.aes_output_placeholder': 'Result appears here after clicking Encrypt or Decrypt.',
  'ui.aes_swap_mode': 'Use Output as Input',
  'ui.aes_copy_output': 'Copy Result',
  'ui.aes_download_txt': 'Download TXT',
  'ui.aes_err_invalid_payload': 'Invalid encrypted payload format or corrupted Base64.',
  'ui.aes_err_decrypt_failed':
    'Decryption failed. The passphrase may be incorrect or the ciphertext was modified.',
  'ui.aes_privacy_desc':
    'Encryption and decryption run purely in browser memory using Web Crypto AES-GCM 256-bit and PBKDF2. No key or text is ever sent.',
  'ui.json_sample': 'Sample',
  'ui.md_clear': 'Clear',
  'ui.b64_chars': 'chars',
};

function AesCryptoTool({ lang = 'en' }: Props) {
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

  const [mode, setMode] = useState<CryptoMode>('encrypt');
  const [inputText, setInputText] = useState('');
  const [outputText, setOutputText] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canRun = inputText.trim().length > 0 && passphrase.length > 0 && !isProcessing;
  const hasAny = inputText.length > 0 || outputText.length > 0 || passphrase.length > 0;

  const inputBytes = useMemo(() => getTextByteLength(inputText), [inputText]);
  const outputBytes = useMemo(() => getTextByteLength(outputText), [outputText]);

  const handleModeSwitch = (nextMode: CryptoMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    setErrorMsg(null);
  };

  const handleGenerateKey = () => {
    setPassphrase(generatePassphrase(24));
    setShowKey(true);
    setErrorMsg(null);
  };

  const handleLoadSample = () => {
    setMode('encrypt');
    setInputText(getAesSamplePlaintext(lang));
    if (!passphrase) {
      setPassphrase(generatePassphrase(24));
      setShowKey(true);
    }
    setOutputText('');
    setErrorMsg(null);
  };

  const handleClear = () => {
    if (!hasAny && !errorMsg) return;
    setInputText('');
    setOutputText('');
    setPassphrase('');
    setErrorMsg(null);
  };

  const handleRun = async () => {
    if (!canRun) return;
    setIsProcessing(true);
    setErrorMsg(null);

    try {
      if (mode === 'encrypt') {
        const encrypted = await encryptAesGcm(inputText, passphrase);
        setOutputText(encrypted);
      } else {
        const result = await decryptAesGcm(inputText, passphrase);
        if (result.ok) {
          setOutputText(result.plaintext);
        } else {
          setOutputText('');
          setErrorMsg(
            result.code === 'invalid_payload'
              ? label('ui.aes_err_invalid_payload')
              : label('ui.aes_err_decrypt_failed')
          );
        }
      }
    } catch {
      setOutputText('');
      setErrorMsg(label('ui.aes_err_decrypt_failed'));
    } finally {
      setIsProcessing(false);
    }
  };

  const handleUseOutputAsInput = () => {
    if (!outputText) return;
    const nextMode: CryptoMode = mode === 'encrypt' ? 'decrypt' : 'encrypt';
    setInputText(outputText);
    setOutputText('');
    setMode(nextMode);
    setErrorMsg(null);
  };

  const handleCopyOutput = () => {
    if (!outputText) return;
    copy(outputText);
    toast.success(label('ui.copied'));
  };

  const handleDownloadOutput = () => {
    if (!outputText) return;
    const blob = new Blob([outputText], { type: 'text/plain;charset=utf-8' });
    download(blob, `aes-${mode}-${Date.now()}.txt`);
  };

  return (
    <div className="space-y-6">
      {/* Top Mode Tabs & Utility Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="AES Mode"
          className="inline-flex items-center gap-1 p-1 rounded-full bg-m3-surface-container"
        >
          <button
            type="button"
            id="mode-encrypt-btn"
            role="tab"
            aria-selected={mode === 'encrypt'}
            onClick={() => handleModeSwitch('encrypt')}
            className={`min-h-[44px] inline-flex items-center gap-2 px-5 py-2 rounded-full text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
              mode === 'encrypt'
                ? 'bg-m3-primary text-m3-on-primary shadow-xs'
                : 'text-m3-on-surface-variant hover:text-m3-on-surface'
            }`}
          >
            <Lock size={15} aria-hidden="true" />
            <span>{label('ui.aes_mode_encrypt')}</span>
          </button>

          <button
            type="button"
            id="mode-decrypt-btn"
            role="tab"
            aria-selected={mode === 'decrypt'}
            onClick={() => handleModeSwitch('decrypt')}
            className={`min-h-[44px] inline-flex items-center gap-2 px-5 py-2 rounded-full text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
              mode === 'decrypt'
                ? 'bg-m3-primary text-m3-on-primary shadow-xs'
                : 'text-m3-on-surface-variant hover:text-m3-on-surface'
            }`}
          >
            <Unlock size={15} aria-hidden="true" />
            <span>{label('ui.aes_mode_decrypt')}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            id="aes-sample-btn"
            onClick={handleLoadSample}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold bg-m3-surface-container text-m3-on-surface border border-m3-outline-variant/60 hover:bg-m3-surface-high transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
          >
            <RotateCcw size={15} aria-hidden="true" />
            <span>{label('ui.json_sample')}</span>
          </button>

          <button
            type="button"
            id="aes-clear-btn"
            onClick={handleClear}
            disabled={!hasAny && !errorMsg}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold bg-m3-surface-container text-m3-on-surface-variant border border-m3-outline-variant/60 hover:text-m3-on-surface hover:bg-m3-surface-high transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
          >
            <Trash2 size={15} aria-hidden="true" />
            <span>{label('ui.md_clear')}</span>
          </button>
        </div>
      </div>

      {/* Secret Key / Passphrase Card */}
      <div className="bg-m3-surface-container rounded-2xl p-4 sm:p-5 space-y-2.5">
        <label
          htmlFor="aes-passphrase"
          className="text-xs font-bold text-m3-on-surface flex items-center gap-2"
        >
          <KeyRound size={15} className="text-m3-primary" aria-hidden="true" />
          <span>{label('ui.aes_passphrase')}</span>
        </label>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative flex-1 flex items-center">
            <input
              id="aes-passphrase"
              type={showKey ? 'text' : 'password'}
              value={passphrase}
              onChange={(e) => {
                setPassphrase(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder={label('ui.aes_passphrase_placeholder')}
              autoComplete="off"
              spellCheck={false}
              className="w-full min-h-[44px] rounded-xl pl-4 pr-12 py-2.5 bg-m3-surface-lowest dark:bg-m3-surface-low border border-m3-outline-variant/50 text-m3-on-surface placeholder:text-m3-on-surface-variant/75 font-mono text-sm focus:outline-none focus:border-m3-primary focus:ring-2 focus:ring-m3-primary/25 transition-all"
            />
            <button
              type="button"
              id="aes-toggle-visibility"
              onClick={() => setShowKey((prev) => !prev)}
              aria-label={showKey ? label('ui.aes_hide_key') : label('ui.aes_show_key')}
              className="absolute right-0.5 w-11 h-11 inline-flex items-center justify-center rounded-xl text-m3-on-surface-variant hover:text-m3-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
            >
              {showKey ? (
                <EyeOff size={17} aria-hidden="true" />
              ) : (
                <Eye size={17} aria-hidden="true" />
              )}
            </button>
          </div>

          <button
            type="button"
            id="aes-generate-key-btn"
            onClick={handleGenerateKey}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold bg-m3-secondary-container text-m3-on-secondary-container hover:brightness-96 dark:hover:brightness-110 transition-all shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
          >
            <KeyRound size={15} aria-hidden="true" />
            <span>{label('ui.aes_generate_key')}</span>
          </button>
        </div>
      </div>

      {/* Explicit Decryption / Validation Alert */}
      {errorMsg && (
        <div
          id="aes-error-msg"
          role="alert"
          className="p-3.5 bg-m3-error-container text-m3-on-error-container rounded-2xl text-xs sm:text-sm font-medium flex items-start gap-2.5"
        >
          <AlertCircle size={17} className="shrink-0 mt-0.5" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Dual Input & Output Workspaces */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Input Panel */}
        <section className="bg-m3-surface-container rounded-2xl p-4 sm:p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 min-h-[44px]">
            <label
              htmlFor="aes-input"
              className="text-xs font-bold text-m3-on-surface cursor-pointer"
            >
              {mode === 'encrypt' ? label('ui.aes_input_plain') : label('ui.aes_input_cipher')}
            </label>
            <span className="text-xs font-mono tabular-nums text-m3-on-surface-variant">
              {inputText.length.toLocaleString()} {label('ui.b64_chars')} ·{' '}
              {formatByteSize(inputBytes)}
            </span>
          </div>

          <textarea
            id="aes-input"
            value={inputText}
            onChange={(e) => {
              setInputText(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            placeholder={
              mode === 'encrypt'
                ? label('ui.aes_plain_placeholder')
                : label('ui.aes_cipher_placeholder')
            }
            spellCheck={false}
            className="w-full min-h-[200px] sm:min-h-[260px] rounded-xl p-4 bg-m3-surface-lowest dark:bg-m3-surface-low border border-m3-outline-variant/45 text-m3-on-surface placeholder:text-m3-on-surface-variant/75 font-mono text-sm leading-relaxed resize-y focus:outline-none focus:border-m3-primary focus:ring-2 focus:ring-m3-primary/25 transition-all"
          />

          <div className="pt-1">
            <button
              type="button"
              id="aes-run-btn"
              onClick={handleRun}
              disabled={!canRun}
              className="tool-button-primary w-full min-h-[44px] inline-flex items-center justify-center gap-2 text-sm px-6"
            >
              {isProcessing ? (
                <RefreshCw size={16} className="animate-spin" aria-hidden="true" />
              ) : mode === 'encrypt' ? (
                <Lock size={16} aria-hidden="true" />
              ) : (
                <Unlock size={16} aria-hidden="true" />
              )}
              <span>
                {isProcessing
                  ? label('ui.aes_processing')
                  : mode === 'encrypt'
                    ? label('ui.aes_encrypt_btn')
                    : label('ui.aes_decrypt_btn')}
              </span>
            </button>
          </div>
        </section>

        {/* Output Panel */}
        <section className="bg-m3-surface-container rounded-2xl p-4 sm:p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 min-h-[44px]">
            <label
              htmlFor="aes-output"
              className="text-xs font-bold text-m3-on-surface cursor-pointer"
            >
              {mode === 'encrypt' ? label('ui.aes_output_cipher') : label('ui.aes_output_plain')}
            </label>
            <span className="text-xs font-mono tabular-nums text-m3-on-surface-variant">
              {outputText.length.toLocaleString()} {label('ui.b64_chars')} ·{' '}
              {formatByteSize(outputBytes)}
            </span>
          </div>

          <textarea
            id="aes-output"
            value={outputText}
            readOnly
            placeholder={label('ui.aes_output_placeholder')}
            spellCheck={false}
            className="w-full min-h-[200px] sm:min-h-[260px] rounded-xl p-4 bg-m3-surface-lowest dark:bg-m3-surface-low border border-m3-outline-variant/45 text-m3-on-surface placeholder:text-m3-on-surface-variant/75 font-mono text-sm leading-relaxed resize-y focus:outline-none focus:border-m3-primary focus:ring-2 focus:ring-m3-primary/25 transition-all"
          />

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              id="aes-copy-btn"
              onClick={handleCopyOutput}
              disabled={!outputText}
              className="tool-button-secondary min-h-[44px] inline-flex items-center gap-2 text-xs sm:text-sm px-4"
            >
              {copied ? (
                <Check size={15} className="text-m3-tertiary" aria-hidden="true" />
              ) : (
                <Copy size={15} aria-hidden="true" />
              )}
              <span>{copied ? label('ui.copied') : label('ui.aes_copy_output')}</span>
            </button>

            <button
              type="button"
              id="aes-download-btn"
              onClick={handleDownloadOutput}
              disabled={!outputText}
              className="tool-button-secondary min-h-[44px] inline-flex items-center gap-2 text-xs sm:text-sm px-4"
            >
              <Download size={15} aria-hidden="true" />
              <span>{label('ui.aes_download_txt')}</span>
            </button>

            <button
              type="button"
              id="aes-swap-btn"
              onClick={handleUseOutputAsInput}
              disabled={!outputText}
              className="tool-button-tonal min-h-[44px] inline-flex items-center gap-2 text-xs sm:text-sm px-4 ml-auto"
            >
              <ArrowLeftRight size={15} aria-hidden="true" />
              <span>{label('ui.aes_swap_mode')}</span>
            </button>
          </div>
        </section>
      </div>

      {/* Standard Lumea Privacy Card */}
      <PrivacyShieldCard
        t={label}
        descKey="ui.aes_privacy_desc"
        decorIcon={KeyRound}
      />
    </div>
  );
}

export default withErrorBoundary(AesCryptoTool);
