import { withErrorBoundary } from '../ui/withErrorBoundary';
import { PrivacyShieldCard } from '../ui/PrivacyShieldCard';
import { useState, useMemo, useCallback } from 'react';
import {
  Copy,
  Check,
  RefreshCw,
  ShieldCheck,
  ShieldAlert,
  Shield,
  Minus,
  Plus,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useTranslations } from '../../lib/i18n';
import { useCopyToClipboard } from '../../lib/hooks/useCopyToClipboard';
import {
  calculatePasswordEntropy,
  generateSecurePassword,
  type PasswordOptions,
  type PasswordStrength,
} from '../../lib/passwordGeneratorUtils';

interface Props {
  lang?: string;
}

const LENGTH_PRESETS = [12, 16, 24, 32] as const;

const KEY_FALLBACKS: Record<string, string> = {
  'ui.generate_new': 'Generate New',
  'ui.password_length': 'Password Length',
  'ui.char_sets': 'Character Sets',
  'ui.uppercase': 'Uppercase Letters (A-Z)',
  'ui.lowercase': 'Lowercase Letters (a-z)',
  'ui.numbers': 'Numbers (0-9)',
  'ui.symbols': 'Symbols (!@#$%^&*)',
  'ui.security_analysis': 'Security Analysis',
  'ui.crypto_api_desc':
    'Generated using crypto.getRandomValues(), the industry standard for secure randomness.',
  'ui.entropy_desc': 'Entropy is calculated from active character pool size and password length.',
  'ui.privacy_promise': 'Privacy Promise',
  'ui.privacy_promise_desc': "Your passwords never leave your computer. We don't log or store anything.",
  'ui.pwd_exclude_ambiguous': 'Exclude similar characters (0, O, o, 1, l, I)',
  'ui.pwd_strength_label': 'Strength',
  'ui.pwd_strength_weak': 'Weak',
  'ui.pwd_strength_fair': 'Fair',
  'ui.pwd_strength_strong': 'Strong',
  'ui.pwd_strength_very_strong': 'Very Strong',
  'ui.pwd_entropy_bits': '{bits} bits',
  'ui.pwd_entropy_label': 'Entropy',
  'ui.pwd_pool_size': 'Pool: {size} chars',
  'ui.b64_chars': 'chars',
  'ui.pwd_min_one_set': 'At least one character set must stay enabled.',
  'ui.pwd_copy': 'Copy Password',
};

function PasswordGenerator({ lang = 'en' }: Props) {
  const t = useTranslations(lang);
  const { copied, copy } = useCopyToClipboard();

  const label = useCallback(
    (key: string): string => {
      const value = t(key);
      return value === key && KEY_FALLBACKS[key] ? KEY_FALLBACKS[key] : value;
    },
    [t]
  );

  const [options, setOptions] = useState<PasswordOptions>({
    length: 16,
    upper: true,
    lower: true,
    numbers: true,
    symbols: true,
    excludeAmbiguous: false,
  });

  const [password, setPassword] = useState<string>(() =>
    generateSecurePassword({
      length: 16,
      upper: true,
      lower: true,
      numbers: true,
      symbols: true,
      excludeAmbiguous: false,
    })
  );
  const [spinning, setSpinning] = useState(false);

  const entropy = useMemo(
    () =>
      calculatePasswordEntropy(options.length, {
        upper: options.upper,
        lower: options.lower,
        numbers: options.numbers,
        symbols: options.symbols,
        excludeAmbiguous: options.excludeAmbiguous,
      }),
    [options]
  );

  const regenerate = (nextOptions: PasswordOptions = options) => {
    setPassword(generateSecurePassword(nextOptions));
    setSpinning(true);
    setTimeout(() => setSpinning(false), 350);
  };

  const updateLength = (nextLength: number) => {
    const clamped = Math.max(4, Math.min(64, nextLength));
    const next = { ...options, length: clamped };
    setOptions(next);
    regenerate(next);
  };

  const toggleCoreSet = (key: 'upper' | 'lower' | 'numbers' | 'symbols') => {
    const enabledCount =
      Number(options.upper) +
      Number(options.lower) +
      Number(options.numbers) +
      Number(options.symbols);

    if (options[key] && enabledCount <= 1) {
      toast(label('ui.pwd_min_one_set'));
      return;
    }

    const next = { ...options, [key]: !options[key] };
    setOptions(next);
    regenerate(next);
  };

  const toggleAmbiguous = () => {
    const next = { ...options, excludeAmbiguous: !options.excludeAmbiguous };
    setOptions(next);
    regenerate(next);
  };

  const handleCopy = () => {
    if (!password) return;
    copy(password);
    toast.success(label('ui.copied'));
  };

  const strengthMeta: Record<
    PasswordStrength,
    { labelKey: string; barColor: string; segments: number; Icon: typeof ShieldCheck }
  > = {
    weak: {
      labelKey: 'ui.pwd_strength_weak',
      barColor: 'bg-m3-error',
      segments: 1,
      Icon: ShieldAlert,
    },
    fair: {
      labelKey: 'ui.pwd_strength_fair',
      barColor: 'bg-m3-secondary',
      segments: 2,
      Icon: Shield,
    },
    strong: {
      labelKey: 'ui.pwd_strength_strong',
      barColor: 'bg-m3-primary',
      segments: 3,
      Icon: ShieldCheck,
    },
    'very-strong': {
      labelKey: 'ui.pwd_strength_very_strong',
      barColor: 'bg-m3-tertiary',
      segments: 4,
      Icon: ShieldCheck,
    },
  };

  const activeStrength = strengthMeta[entropy.strength];
  const StrengthIcon = activeStrength.Icon;

  return (
    <div className="space-y-6">
      {/* Password Stage Card */}
      <div className="bg-m3-primary-container text-m3-on-primary-container rounded-[28px] p-6 sm:p-8 text-center space-y-5">
        <output
          id="password-display"
          htmlFor="length include-upper include-lower include-numbers include-symbols"
          aria-live="polite"
          className="block text-xl sm:text-3xl font-mono font-bold break-all tracking-wider select-all min-h-[2.25rem]"
        >
          {password}
        </output>

        {/* Visual Strength & Entropy Meter */}
        <div className="max-w-md mx-auto space-y-2">
          <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
            {[1, 2, 3, 4].map((step) => (
              <div
                key={step}
                className={`h-2 rounded-full transition-colors ${
                  step <= activeStrength.segments
                    ? activeStrength.barColor
                    : 'bg-m3-surface-lowest/40'
                }`}
              />
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-m3-surface-lowest text-m3-on-surface">
              <StrengthIcon size={14} aria-hidden="true" />
              <span>{label(activeStrength.labelKey)}</span>
            </span>
            <span className="font-mono tabular-nums px-2.5 py-1 rounded-full bg-m3-surface-lowest/75 text-m3-on-surface">
              {label('ui.pwd_entropy_bits').replace('{bits}', String(entropy.bits))}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap justify-center gap-3 pt-1">
          <button
            id="generate-btn"
            type="button"
            onClick={() => regenerate()}
            className="tool-button-primary min-h-[44px] inline-flex items-center justify-center gap-2 text-sm px-6"
          >
            <RefreshCw
              size={16}
              className={spinning ? 'animate-spin' : ''}
              aria-hidden="true"
            />
            <span>{label('ui.generate_new')}</span>
          </button>

          <button
            id="copy-btn"
            type="button"
            onClick={handleCopy}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-m3-surface-lowest text-m3-on-surface hover:bg-m3-surface-low rounded-full font-semibold transition-colors text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
          >
            {copied ? (
              <Check size={16} className="text-m3-tertiary" aria-hidden="true" />
            ) : (
              <Copy size={16} aria-hidden="true" />
            )}
            <span>{copied ? label('ui.copied') : label('ui.pwd_copy')}</span>
          </button>
        </div>
      </div>

      {/* Options & Live Telemetry Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 bg-m3-surface-container rounded-2xl p-4 sm:p-5 space-y-5">
          {/* Password Length Controls */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="length"
                className="text-xs font-bold text-m3-on-surface"
              >
                {label('ui.password_length')}
              </label>
              <span
                id="length-val"
                className="px-3 py-1 rounded-full bg-m3-secondary-container text-m3-on-secondary-container font-mono font-bold tabular-nums text-xs"
              >
                {options.length}
              </span>
            </div>

            {/* Slider with 44x44 step buttons */}
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                id="length-dec-btn"
                onClick={() => updateLength(options.length - 1)}
                disabled={options.length <= 4}
                aria-label="Decrease password length"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full bg-m3-surface-lowest dark:bg-m3-surface-low border border-m3-outline-variant/50 text-m3-on-surface hover:bg-m3-surface-high disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
              >
                <Minus size={16} aria-hidden="true" />
              </button>

              <input
                type="range"
                id="length"
                min={4}
                max={64}
                value={options.length}
                onChange={(e) => updateLength(Number(e.target.value))}
                className="flex-1 min-h-[44px] accent-m3-primary cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary rounded-full"
              />

              <button
                type="button"
                id="length-inc-btn"
                onClick={() => updateLength(options.length + 1)}
                disabled={options.length >= 64}
                aria-label="Increase password length"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full bg-m3-surface-lowest dark:bg-m3-surface-low border border-m3-outline-variant/50 text-m3-on-surface hover:bg-m3-surface-high disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
              >
                <Plus size={16} aria-hidden="true" />
              </button>
            </div>

            {/* Length Presets */}
            <div className="flex flex-wrap items-center gap-2">
              {LENGTH_PRESETS.map((preset) => {
                const active = options.length === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => updateLength(preset)}
                    aria-pressed={active}
                    className={`min-h-[44px] min-w-[52px] px-3.5 rounded-full font-mono text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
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

          {/* Character Sets */}
          <div className="space-y-2.5">
            <span className="block text-xs font-bold text-m3-on-surface">
              {label('ui.char_sets')}
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(
                [
                  { id: 'include-upper', key: 'upper', labelKey: 'ui.uppercase' },
                  { id: 'include-lower', key: 'lower', labelKey: 'ui.lowercase' },
                  { id: 'include-numbers', key: 'numbers', labelKey: 'ui.numbers' },
                  { id: 'include-symbols', key: 'symbols', labelKey: 'ui.symbols' },
                ] as const
              ).map((item) => (
                <label
                  key={item.id}
                  className="min-h-[48px] flex items-center gap-3 px-4 py-3 bg-m3-surface-lowest dark:bg-m3-surface-low hover:bg-m3-surface-high rounded-xl border border-m3-outline-variant/40 cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-m3-primary"
                >
                  <input
                    type="checkbox"
                    id={item.id}
                    checked={options[item.key]}
                    onChange={() => toggleCoreSet(item.key)}
                    className="w-4 h-4 accent-m3-primary rounded cursor-pointer"
                  />
                  <span className="text-sm font-semibold text-m3-on-surface">
                    {label(item.labelKey)}
                  </span>
                </label>
              ))}

              <label className="sm:col-span-2 min-h-[48px] flex items-center gap-3 px-4 py-3 bg-m3-surface-lowest dark:bg-m3-surface-low hover:bg-m3-surface-high rounded-xl border border-m3-outline-variant/40 cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-m3-primary">
                <input
                  type="checkbox"
                  id="exclude-ambiguous"
                  checked={Boolean(options.excludeAmbiguous)}
                  onChange={toggleAmbiguous}
                  className="w-4 h-4 accent-m3-primary rounded cursor-pointer"
                />
                <span className="text-sm font-semibold text-m3-on-surface">
                  {label('ui.pwd_exclude_ambiguous')}
                </span>
              </label>
            </div>
          </div>
        </div>

        {/* Live Cryptographic Breakdown Card */}
        <section className="lg:col-span-5 bg-m3-surface-container rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-m3-tertiary-container text-m3-on-tertiary-container flex items-center justify-center shrink-0">
              <ShieldCheck size={16} aria-hidden="true" />
            </div>
            <h4 className="font-bold text-m3-on-surface text-sm">
              {label('ui.security_analysis')}
            </h4>
          </div>

          <dl className="divide-y divide-m3-outline-variant/40 text-xs sm:text-sm bg-m3-surface-lowest dark:bg-m3-surface-low rounded-xl px-4 border border-m3-outline-variant/35">
            <div className="py-2.5 flex items-center justify-between gap-3">
              <dt className="text-m3-on-surface-variant font-medium">
                {label('ui.pwd_strength_label')}
              </dt>
              <dd className="font-semibold text-m3-on-surface">
                {label(activeStrength.labelKey)}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-3">
              <dt className="text-m3-on-surface-variant font-medium">
                {label('ui.pwd_entropy_label')}
              </dt>
              <dd className="font-mono tabular-nums font-semibold text-m3-on-surface">
                {label('ui.pwd_entropy_bits').replace('{bits}', String(entropy.bits))}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-3">
              <dt className="text-m3-on-surface-variant font-medium">
                {label('ui.char_sets')}
              </dt>
              <dd className="font-mono tabular-nums font-semibold text-m3-on-surface">
                {entropy.poolSize} {label('ui.b64_chars')}
              </dd>
            </div>
          </dl>

          <p className="text-xs sm:text-sm text-m3-on-surface-variant leading-relaxed">
            {label('ui.crypto_api_desc')} {label('ui.entropy_desc')}
          </p>
        </section>
      </div>

      <PrivacyShieldCard
        t={label}
        titleKey="ui.privacy_promise"
        descKey="ui.privacy_promise_desc"
        decorIcon={ShieldCheck}
      />
    </div>
  );
}

export default withErrorBoundary(PasswordGenerator);
