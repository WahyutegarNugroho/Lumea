import { withErrorBoundary } from '../ui/withErrorBoundary';
import { PrivacyShieldCard } from '../ui/PrivacyShieldCard';
import {
  useState,
  useMemo,
  useCallback,
  useEffect,
  useRef,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import {
  Copy,
  Check,
  Palette,
  Pipette,
  Shuffle,
  Trash2,
  Plus,
  BookmarkCheck,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useTranslations } from '../../lib/i18n';
import { useCopyToClipboard } from '../../lib/hooks/useCopyToClipboard';
import {
  clamp,
  cmykToRgb,
  COLOR_HISTORY_STORAGE_KEY,
  DEFAULT_PICKER_COLOR,
  fill2dFieldPixels,
  fillAxisStripPixels,
  formatCmykString,
  formatHslString,
  formatRgbString,
  generateRandomHexColor,
  generateShadesAndTints,
  getAccessibleTextColor,
  getAxisCoordinates,
  getContrastRatio,
  getWcagLevel,
  hexToHsb,
  hexToRgb,
  hsbToRgb,
  labToRgb,
  MAX_COLOR_HISTORY,
  normalizeHexColor,
  resolveColorFromAxisCoordinates,
  rgbToCmyk,
  rgbToHex,
  rgbToHsb,
  rgbToLab,
  snapRgbWebSafe,
  type HsbColor,
  type PickerAxis,
  type RgbColor,
} from '../../lib/colorPickerUtils';

interface Props {
  lang?: string;
}

interface EyeDropperCtor {
  new (): { open: () => Promise<{ sRGBHex: string }> };
}

const KEY_FALLBACKS: Record<string, string> = {
  'ui.copied': 'Copied!',
  'ui.clear': 'Clear',
  'ui.color_history': 'Color History',
  'ui.recent_picked_colors': 'Saved swatches and picked colors.',
  'ui.qr_hex_invalid': 'Enter a valid HEX color (#RRGGBB).',
  'ui.color_hex_label': 'HEX Value',
  'ui.color_click_pick': 'Click to pick color',
  'ui.color_random': 'Random',
  'ui.color_eyedropper': 'Eyedropper',
  'ui.color_formats': 'Color Formats',
  'ui.color_tap_to_copy': 'Click any card to copy',
  'ui.color_contrast_title': 'WCAG Contrast Preview',
  'ui.color_sample_white': 'White Text',
  'ui.color_sample_dark': 'Dark Text',
  'ui.color_shades_tints': 'Shades & Tints',
  'ui.color_new': 'new',
  'ui.color_current': 'current',
  'ui.color_web_safe': 'Only Web Colors',
  'ui.color_add_swatch': 'Add to Swatches',
  'ui.color_set_current': 'Set as Current',
  'ui.color_swatches': 'Swatches & History',
  'ui.color_privacy_desc':
    'Color selection, HSB/RGB/Lab/CMYK conversion, and contrast calculation run 100% locally in your browser.',
};

interface ChannelInputProps {
  id: string;
  labelText: string;
  value: number;
  min: number;
  max: number;
  suffix?: string;
  axisOption?: PickerAxis;
  activeAxis?: PickerAxis;
  onSelectAxis?: (axis: PickerAxis) => void;
  onChangeValue: (next: number) => void;
}

function ChannelNumberInput({
  id,
  labelText,
  value,
  min,
  max,
  suffix,
  axisOption,
  activeAxis,
  onSelectAxis,
  onChangeValue,
}: ChannelInputProps) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(String(value));

  const handleChange = (raw: string) => {
    setDraft(raw);
    const parsed = parseInt(raw, 10);
    if (!Number.isNaN(parsed)) {
      onChangeValue(clamp(parsed, min, max));
    }
  };

  const handleBlur = () => {
    setFocused(false);
    const parsed = parseInt(draft, 10);
    const finalVal = Number.isNaN(parsed) ? value : clamp(parsed, min, max);
    setDraft(String(finalVal));
    if (finalVal !== value) {
      onChangeValue(finalVal);
    }
  };

  const isSelected = Boolean(axisOption && activeAxis === axisOption);

  return (
    <div className="flex items-center gap-1.5 min-w-0">
      {axisOption && onSelectAxis ? (
        <button
          type="button"
          onClick={() => onSelectAxis(axisOption)}
          role="radio"
          aria-checked={isSelected}
          aria-label={`Use ${labelText} axis`}
          className={`min-h-[44px] w-11 shrink-0 rounded-xl flex items-center justify-center gap-1.5 text-xs font-bold border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
            isSelected
              ? 'bg-m3-secondary-container text-m3-on-secondary-container border-m3-primary/40'
              : 'bg-m3-surface-lowest dark:bg-m3-surface-low text-m3-on-surface-variant border-m3-outline-variant/45 hover:text-m3-on-surface'
          }`}
        >
          <span
            className={`w-2.5 h-2.5 rounded-full border flex items-center justify-center ${
              isSelected ? 'border-m3-primary bg-m3-primary' : 'border-m3-outline'
            }`}
          />
          <span>{labelText}:</span>
        </button>
      ) : (
        <label
          htmlFor={id}
          className="min-h-[44px] w-8 shrink-0 flex items-center justify-end pr-1 text-xs font-bold text-m3-on-surface-variant select-none"
        >
          {labelText}:
        </label>
      )}

      <div className="relative flex-1 min-w-0">
        <input
          id={id}
          type="number"
          min={min}
          max={max}
          value={focused ? draft : value}
          onFocus={() => {
            setFocused(true);
            setDraft(String(value));
          }}
          onChange={(e) => handleChange(e.target.value)}
          onBlur={handleBlur}
          aria-label={labelText}
          className="min-h-[44px] w-full rounded-xl pl-2.5 pr-6 py-1.5 font-mono text-xs sm:text-sm font-bold tabular-nums bg-m3-surface-lowest dark:bg-m3-surface-low border border-m3-outline-variant/50 text-m3-on-surface focus:outline-none focus:border-m3-primary focus:ring-2 focus:ring-m3-primary/25"
        />
        {suffix && (
          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-m3-on-surface-variant pointer-events-none select-none">
            {suffix}
          </span>
        )}
      </div>
    </div>
  );
}

function readInitialSwatches(): string[] {
  if (typeof window === 'undefined') return [DEFAULT_PICKER_COLOR];
  try {
    const raw = window.localStorage.getItem(COLOR_HISTORY_STORAGE_KEY);
    if (!raw) return [DEFAULT_PICKER_COLOR];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [DEFAULT_PICKER_COLOR];
    const valid = parsed
      .map((item) => (typeof item === 'string' ? normalizeHexColor(item) : null))
      .filter((item): item is string => Boolean(item));
    return valid.length > 0 ? valid.slice(0, MAX_COLOR_HISTORY) : [DEFAULT_PICKER_COLOR];
  } catch {
    return [DEFAULT_PICKER_COLOR];
  }
}

function ColorPicker({ lang = 'en' }: Props) {
  const t = useTranslations(lang);
  const { copy } = useCopyToClipboard();

  const label = useCallback(
    (key: string): string => {
      const value = t(key);
      return value === key && KEY_FALLBACKS[key] ? KEY_FALLBACKS[key] : value;
    },
    [t]
  );

  const [rgb, setRgb] = useState<RgbColor>(() => hexToRgb(DEFAULT_PICKER_COLOR));
  const [hsb, setHsb] = useState<HsbColor>(() => hexToHsb(DEFAULT_PICKER_COLOR));
  const [currentColor, setCurrentColor] = useState<string>(DEFAULT_PICKER_COLOR);
  const [axis, setAxis] = useState<PickerAxis>('H');
  const [webSafe, setWebSafe] = useState<boolean>(false);
  const [hexInput, setHexInput] = useState<string>(DEFAULT_PICKER_COLOR.slice(1));
  const [hexError, setHexError] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [swatches, setSwatches] = useState<string[]>(readInitialSwatches);

  const fieldCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stripCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const hex = useMemo(() => rgbToHex(rgb.r, rgb.g, rgb.b), [rgb]);
  const cmyk = useMemo(() => rgbToCmyk(rgb.r, rgb.g, rgb.b), [rgb]);
  const lab = useMemo(() => rgbToLab(rgb.r, rgb.g, rgb.b), [rgb]);
  const coords = useMemo(() => getAxisCoordinates(axis, hsb, rgb), [axis, hsb, rgb]);

  const supportsEyeDropper = typeof window !== 'undefined' && 'EyeDropper' in window;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(COLOR_HISTORY_STORAGE_KEY, JSON.stringify(swatches));
    } catch {
      // Ignore storage quota restrictions
    }
  }, [swatches]);

  const applyRgbAndHsb = useCallback(
    (nextRgb: RgbColor, nextHsb?: HsbColor) => {
      const resolvedRgb = webSafe ? snapRgbWebSafe(nextRgb) : nextRgb;
      const resolvedHsb = webSafe
        ? rgbToHsb(resolvedRgb.r, resolvedRgb.g, resolvedRgb.b)
        : nextHsb ?? rgbToHsb(resolvedRgb.r, resolvedRgb.g, resolvedRgb.b);
      setRgb(resolvedRgb);
      setHsb(resolvedHsb);
      setHexInput(rgbToHex(resolvedRgb.r, resolvedRgb.g, resolvedRgb.b).slice(1));
      setHexError('');
    },
    [webSafe]
  );

  const applyHex = useCallback(
    (rawHex: string, alsoSaveSwatch = false) => {
      const norm = normalizeHexColor(rawHex);
      if (!norm) return;
      const baseRgb = hexToRgb(norm);
      const finalRgb = webSafe ? snapRgbWebSafe(baseRgb) : baseRgb;
      const finalHex = rgbToHex(finalRgb.r, finalRgb.g, finalRgb.b);
      setRgb(finalRgb);
      setHsb(rgbToHsb(finalRgb.r, finalRgb.g, finalRgb.b));
      setHexInput(finalHex.slice(1));
      setHexError('');
      if (alsoSaveSwatch) {
        setSwatches((prev) =>
          [finalHex, ...prev.filter((item) => item !== finalHex)].slice(0, MAX_COLOR_HISTORY)
        );
      }
    },
    [webSafe]
  );

  // Draw 2D Field Canvas
  useEffect(() => {
    const canvas = fieldCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(canvas.width, canvas.height);
    fill2dFieldPixels(axis, coords.slider, canvas.width, canvas.height, webSafe, img.data);
    ctx.putImageData(img, 0, 0);
  }, [axis, coords.slider, webSafe]);

  // Draw Vertical Spectrum Strip Canvas
  useEffect(() => {
    const canvas = stripCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(canvas.width, canvas.height);
    fillAxisStripPixels(axis, hsb, rgb, canvas.width, canvas.height, webSafe, img.data);
    ctx.putImageData(img, 0, 0);
  }, [axis, hsb, rgb, webSafe]);

  const handleFieldPointer = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const xNorm = clamp((e.clientX - rect.left) / rect.width, 0, 1);
    const yNorm = clamp((e.clientY - rect.top) / rect.height, 0, 1);
    const next = resolveColorFromAxisCoordinates(axis, xNorm, yNorm, coords.slider, webSafe);
    setRgb(next.rgb);
    setHsb(next.hsb);
    setHexInput(next.hex.slice(1));
    setHexError('');
  };

  const handleStripPointer = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.height <= 0) return;
    const sNorm = clamp((e.clientY - rect.top) / rect.height, 0, 1);
    const next = resolveColorFromAxisCoordinates(axis, coords.x, coords.y, sNorm, webSafe);
    setRgb(next.rgb);
    setHsb(next.hsb);
    setHexInput(next.hex.slice(1));
    setHexError('');
  };

  const handleFieldKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 0.05 : 0.01;
    let dx = 0;
    let dy = 0;
    if (e.key === 'ArrowLeft') dx = -step;
    else if (e.key === 'ArrowRight') dx = step;
    else if (e.key === 'ArrowUp') dy = -step;
    else if (e.key === 'ArrowDown') dy = step;
    else return;

    e.preventDefault();
    const next = resolveColorFromAxisCoordinates(
      axis,
      clamp(coords.x + dx, 0, 1),
      clamp(coords.y + dy, 0, 1),
      coords.slider,
      webSafe
    );
    setRgb(next.rgb);
    setHsb(next.hsb);
    setHexInput(next.hex.slice(1));
    setHexError('');
  };

  const handleStripKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 0.05 : 0.01;
    let ds = 0;
    if (e.key === 'ArrowUp' || e.key === 'PageUp') ds = -step;
    else if (e.key === 'ArrowDown' || e.key === 'PageDown') ds = step;
    else return;

    e.preventDefault();
    const next = resolveColorFromAxisCoordinates(
      axis,
      coords.x,
      coords.y,
      clamp(coords.slider + ds, 0, 1),
      webSafe
    );
    setRgb(next.rgb);
    setHsb(next.hsb);
    setHexInput(next.hex.slice(1));
    setHexError('');
  };

  const handleToggleWebSafe = (checked: boolean) => {
    setWebSafe(checked);
    if (checked) {
      const snapped = snapRgbWebSafe(rgb);
      setRgb(snapped);
      setHsb(rgbToHsb(snapped.r, snapped.g, snapped.b));
      setHexInput(rgbToHex(snapped.r, snapped.g, snapped.b).slice(1));
      setHexError('');
    }
  };

  const handleHexChange = (val: string) => {
    setHexInput(val);
    const norm = normalizeHexColor(val);
    if (norm) {
      const nextRgb = hexToRgb(norm);
      setRgb(nextRgb);
      setHsb(rgbToHsb(nextRgb.r, nextRgb.g, nextRgb.b));
      setHexError('');
    } else {
      setHexError(label('ui.qr_hex_invalid'));
    }
  };

  const handleHexBlur = (rawValue: string) => {
    const norm = normalizeHexColor(rawValue);
    if (norm) {
      applyHex(norm, false);
    } else {
      setHexInput(hex.slice(1));
      setHexError('');
    }
  };

  const handleAddSwatch = () => {
    setSwatches((prev) =>
      [hex, ...prev.filter((item) => item !== hex)].slice(0, MAX_COLOR_HISTORY)
    );
    setCurrentColor(hex);
  };

  const handleCopyValue = (id: string, value: string) => {
    copy(value);
    setCopiedId(id);
    toast.success(`${label('ui.copied')} (${value})`);
    setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1600);
  };

  const handleEyeDropper = async () => {
    if (!supportsEyeDropper) return;
    try {
      const EyeDropperApi = (window as unknown as { EyeDropper: EyeDropperCtor }).EyeDropper;
      const dropper = new EyeDropperApi();
      const result = await dropper.open();
      if (result?.sRGBHex) {
        applyHex(result.sRGBHex, true);
      }
    } catch {
      // User dismissed eyedropper cleanly
    }
  };

  const rgbStr = useMemo(() => formatRgbString(hex), [hex]);
  const hslStr = useMemo(() => formatHslString(hex), [hex]);
  const cmykStr = useMemo(() => formatCmykString(hex), [hex]);
  const shades = useMemo(() => generateShadesAndTints(hex), [hex]);

  const newInk = useMemo(() => getAccessibleTextColor(hex), [hex]);
  const currentInk = useMemo(() => getAccessibleTextColor(currentColor), [currentColor]);
  const whiteContrast = useMemo(() => getContrastRatio(hex, '#FFFFFF'), [hex]);
  const darkContrast = useMemo(() => getContrastRatio(hex, '#111827'), [hex]);

  const formatEntries = useMemo(
    () => [
      { id: 'hex', name: 'HEX', value: hex },
      { id: 'rgb', name: 'RGB', value: rgbStr },
      { id: 'hsl', name: 'HSL', value: hslStr },
      { id: 'cmyk', name: 'CMYK', value: cmykStr },
    ],
    [hex, rgbStr, hslStr, cmykStr]
  );

  return (
    <div className="space-y-6">
      {/* Main Photoshop-Style Interactive Picker Studio */}
      <section className="bg-m3-surface-container rounded-2xl p-4 sm:p-6 space-y-5">
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left Stage: 2D Spectrum Field + Vertical Axis Slider */}
          <div className="xl:col-span-6 space-y-3">
            <div className="flex items-stretch gap-3">
              {/* 2D Saturation / Brightness (or Active Axis) Field */}
              <div
                id="ps-color-field"
                role="application"
                tabIndex={0}
                aria-label="2D color spectrum field (use arrow keys to adjust)"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  handleFieldPointer(e);
                }}
                onPointerMove={(e) => {
                  if (e.buttons === 1 || e.pointerType === 'touch') {
                    handleFieldPointer(e);
                  }
                }}
                onKeyDown={handleFieldKeyDown}
                className="relative flex-1 aspect-square min-h-[220px] max-h-[340px] rounded-xl overflow-hidden border border-m3-outline-variant/60 cursor-crosshair touch-none select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
              >
                <canvas
                  ref={fieldCanvasRef}
                  width={180}
                  height={180}
                  className="w-full h-full block"
                />
                <div
                  aria-hidden="true"
                  className="w-4 h-4 rounded-full -translate-x-1/2 -translate-y-1/2 pointer-events-none absolute border-2 border-white"
                  style={{
                    left: `${coords.x * 100}%`,
                    top: `${coords.y * 100}%`,
                    boxShadow: '0 0 0 1.5px rgba(0, 0, 0, 0.78), inset 0 0 0 1px rgba(0, 0, 0, 0.45)',
                  }}
                />
              </div>

              {/* Vertical Spectrum Strip */}
              <div
                id="ps-axis-strip"
                role="slider"
                tabIndex={0}
                aria-label={`Color axis slider (${axis})`}
                aria-orientation="vertical"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round((1 - coords.slider) * 100)}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  handleStripPointer(e);
                }}
                onPointerMove={(e) => {
                  if (e.buttons === 1 || e.pointerType === 'touch') {
                    handleStripPointer(e);
                  }
                }}
                onKeyDown={handleStripKeyDown}
                className="relative w-11 shrink-0 rounded-xl cursor-ns-resize touch-none select-none flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
              >
                <canvas
                  ref={stripCanvasRef}
                  width={24}
                  height={180}
                  className="w-7 h-full rounded-lg border border-m3-outline-variant/60 block"
                />
                {/* Dual side-arrow handle */}
                <div
                  aria-hidden="true"
                  className="absolute left-0 right-0 -translate-y-1/2 pointer-events-none flex items-center justify-between"
                  style={{ top: `${coords.slider * 100}%` }}
                >
                  <span className="w-2 h-2.5 bg-m3-on-surface rounded-r-sm shadow-xs" />
                  <span className="w-2 h-2.5 bg-m3-on-surface rounded-l-sm shadow-xs" />
                </div>
              </div>
            </div>

            {/* Bottom Controls: Only Web Colors + Quick Picker Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="web-safe-checkbox"
                className="min-h-[44px] inline-flex items-center gap-2 px-3.5 rounded-xl bg-m3-surface-lowest dark:bg-m3-surface-low border border-m3-outline-variant/45 cursor-pointer text-xs sm:text-sm font-medium text-m3-on-surface select-none"
              >
                <input
                  id="web-safe-checkbox"
                  type="checkbox"
                  checked={webSafe}
                  onChange={(e) => handleToggleWebSafe(e.target.checked)}
                  className="w-4 h-4 accent-m3-primary rounded cursor-pointer"
                />
                <span>{label('ui.color_web_safe')}</span>
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  id="random-color-btn"
                  onClick={() => applyHex(generateRandomHexColor(), false)}
                  className="tool-button-secondary min-h-[44px] inline-flex items-center gap-1.5 text-xs sm:text-sm px-4"
                >
                  <Shuffle size={15} aria-hidden="true" />
                  <span>{label('ui.color_random')}</span>
                </button>

                {supportsEyeDropper && (
                  <button
                    type="button"
                    id="eyedropper-btn"
                    onClick={handleEyeDropper}
                    className="tool-button-secondary min-h-[44px] inline-flex items-center gap-1.5 text-xs sm:text-sm px-4"
                  >
                    <Pipette size={15} aria-hidden="true" />
                    <span>{label('ui.color_eyedropper')}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Right Stage: New/Current Swatch + HSB / RGB / Lab / CMYK + HEX */}
          <div className="xl:col-span-6 space-y-4">
            {/* New vs Current Comparison + Swatch Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-m3-surface-lowest dark:bg-m3-surface-low rounded-xl p-3 border border-m3-outline-variant/45">
              <div className="flex items-center gap-3">
                <div className="w-32 rounded-lg overflow-hidden border border-m3-outline-variant/60 shrink-0">
                  <div
                    id="swatch-new-preview"
                    className="h-11 px-2.5 flex items-center justify-between gap-2 text-[11px] font-bold uppercase"
                    style={{ backgroundColor: hex, color: newInk }}
                  >
                    <span>{label('ui.color_new')}</span>
                    <span className="font-mono">{hex.slice(1)}</span>
                  </div>
                  <button
                    type="button"
                    id="swatch-current-btn"
                    onClick={() => applyHex(currentColor, false)}
                    title={`${label('ui.color_current')}: ${currentColor}`}
                    className="w-full h-11 px-2.5 flex items-center justify-between gap-2 text-[11px] font-bold uppercase cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                    style={{ backgroundColor: currentColor, color: currentInk }}
                  >
                    <span>{label('ui.color_current')}</span>
                    <span className="font-mono">{currentColor.slice(1)}</span>
                  </button>
                </div>

                <div className="space-y-1">
                  <div className="font-mono text-sm font-bold text-m3-on-surface tabular-nums">
                    {hex}
                  </div>
                  <div className="text-xs text-m3-on-surface-variant font-mono tabular-nums">
                    {rgbStr}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  id="add-swatch-btn"
                  onClick={handleAddSwatch}
                  className="tool-button-primary min-h-[44px] inline-flex items-center gap-1.5 text-xs sm:text-sm px-4"
                >
                  <Plus size={15} aria-hidden="true" />
                  <span>{label('ui.color_add_swatch')}</span>
                </button>
                <button
                  type="button"
                  id="set-current-btn"
                  onClick={() => setCurrentColor(hex)}
                  disabled={hex === currentColor}
                  className="tool-button-secondary min-h-[44px] inline-flex items-center gap-1.5 text-xs px-3.5"
                >
                  <BookmarkCheck size={14} aria-hidden="true" />
                  <span>{label('ui.color_set_current')}</span>
                </button>
              </div>
            </div>

            {/* Numeric Color Space Channels Grid (Photoshop Layout) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Left Channel Column: HSB + RGB with Axis Radios */}
              <div className="space-y-3" role="radiogroup" aria-label="2D picker primary axis">
                <div className="space-y-1.5">
                  <ChannelNumberInput
                    id="ch-h"
                    labelText="H"
                    suffix="°"
                    value={hsb.h}
                    min={0}
                    max={359}
                    axisOption="H"
                    activeAxis={axis}
                    onSelectAxis={setAxis}
                    onChangeValue={(h) => {
                      const nextHsb = { ...hsb, h };
                      applyRgbAndHsb(hsbToRgb(nextHsb.h, nextHsb.s, nextHsb.b), nextHsb);
                    }}
                  />
                  <ChannelNumberInput
                    id="ch-s"
                    labelText="S"
                    suffix="%"
                    value={hsb.s}
                    min={0}
                    max={100}
                    axisOption="S"
                    activeAxis={axis}
                    onSelectAxis={setAxis}
                    onChangeValue={(s) => {
                      const nextHsb = { ...hsb, s };
                      applyRgbAndHsb(hsbToRgb(nextHsb.h, nextHsb.s, nextHsb.b), nextHsb);
                    }}
                  />
                  <ChannelNumberInput
                    id="ch-b"
                    labelText="B"
                    suffix="%"
                    value={hsb.b}
                    min={0}
                    max={100}
                    axisOption="B"
                    activeAxis={axis}
                    onSelectAxis={setAxis}
                    onChangeValue={(b) => {
                      const nextHsb = { ...hsb, b };
                      applyRgbAndHsb(hsbToRgb(nextHsb.h, nextHsb.s, nextHsb.b), nextHsb);
                    }}
                  />
                </div>

                <div className="space-y-1.5 pt-2 border-t border-m3-outline-variant/35">
                  <ChannelNumberInput
                    id="ch-r"
                    labelText="R"
                    value={rgb.r}
                    min={0}
                    max={255}
                    axisOption="R"
                    activeAxis={axis}
                    onSelectAxis={setAxis}
                    onChangeValue={(r) => applyRgbAndHsb({ ...rgb, r })}
                  />
                  <ChannelNumberInput
                    id="ch-g"
                    labelText="G"
                    value={rgb.g}
                    min={0}
                    max={255}
                    axisOption="G"
                    activeAxis={axis}
                    onSelectAxis={setAxis}
                    onChangeValue={(g) => applyRgbAndHsb({ ...rgb, g })}
                  />
                  <ChannelNumberInput
                    id="ch-b-rgb"
                    labelText="B"
                    value={rgb.b}
                    min={0}
                    max={255}
                    axisOption="B_RGB"
                    activeAxis={axis}
                    onSelectAxis={setAxis}
                    onChangeValue={(b) => applyRgbAndHsb({ ...rgb, b })}
                  />
                </div>
              </div>

              {/* Right Channel Column: Lab + CMYK */}
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <ChannelNumberInput
                    id="ch-lab-l"
                    labelText="L"
                    value={lab.l}
                    min={0}
                    max={100}
                    onChangeValue={(l) => applyRgbAndHsb(labToRgb(l, lab.a, lab.b))}
                  />
                  <ChannelNumberInput
                    id="ch-lab-a"
                    labelText="a"
                    value={lab.a}
                    min={-128}
                    max={127}
                    onChangeValue={(a) => applyRgbAndHsb(labToRgb(lab.l, a, lab.b))}
                  />
                  <ChannelNumberInput
                    id="ch-lab-b"
                    labelText="b"
                    value={lab.b}
                    min={-128}
                    max={127}
                    onChangeValue={(b) => applyRgbAndHsb(labToRgb(lab.l, lab.a, b))}
                  />
                </div>

                <div className="space-y-1.5 pt-2 border-t border-m3-outline-variant/35">
                  <ChannelNumberInput
                    id="ch-c"
                    labelText="C"
                    suffix="%"
                    value={cmyk.c}
                    min={0}
                    max={100}
                    onChangeValue={(c) => applyRgbAndHsb(cmykToRgb(c, cmyk.m, cmyk.y, cmyk.k))}
                  />
                  <ChannelNumberInput
                    id="ch-m"
                    labelText="M"
                    suffix="%"
                    value={cmyk.m}
                    min={0}
                    max={100}
                    onChangeValue={(m) => applyRgbAndHsb(cmykToRgb(cmyk.c, m, cmyk.y, cmyk.k))}
                  />
                  <ChannelNumberInput
                    id="ch-y"
                    labelText="Y"
                    suffix="%"
                    value={cmyk.y}
                    min={0}
                    max={100}
                    onChangeValue={(y) => applyRgbAndHsb(cmykToRgb(cmyk.c, cmyk.m, y, cmyk.k))}
                  />
                  <ChannelNumberInput
                    id="ch-k"
                    labelText="K"
                    suffix="%"
                    value={cmyk.k}
                    min={0}
                    max={100}
                    onChangeValue={(k) => applyRgbAndHsb(cmykToRgb(cmyk.c, cmyk.m, cmyk.y, k))}
                  />
                </div>
              </div>
            </div>

            {/* HEX Input Bar */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <label
                  htmlFor="hex-input"
                  className="min-h-[44px] px-2 flex items-center text-sm font-mono font-bold text-m3-on-surface-variant select-none"
                >
                  #
                </label>
                <input
                  id="hex-input"
                  type="text"
                  value={hexInput}
                  onChange={(e) => handleHexChange(e.target.value)}
                  onBlur={(e) => handleHexBlur(e.currentTarget.value)}
                  placeholder="CCB6A3"
                  spellCheck={false}
                  maxLength={7}
                  aria-label={label('ui.color_hex_label')}
                  aria-invalid={Boolean(hexError)}
                  className="min-h-[44px] flex-1 min-w-0 rounded-xl px-3.5 py-2 font-mono font-bold text-sm uppercase bg-m3-surface-lowest dark:bg-m3-surface-low border border-m3-outline-variant/50 text-m3-on-surface focus:outline-none focus:border-m3-primary focus:ring-2 focus:ring-m3-primary/25"
                />
                <button
                  type="button"
                  id="hex-copy-btn"
                  onClick={() => handleCopyValue('hex-btn', hex)}
                  aria-label={`${label('ui.color_hex_label')} Copy`}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl bg-m3-primary-container hover:bg-m3-primary text-m3-on-primary-container hover:text-m3-on-primary transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary shrink-0"
                >
                  {copiedId === 'hex-btn' ? (
                    <Check size={17} aria-hidden="true" />
                  ) : (
                    <Copy size={17} aria-hidden="true" />
                  )}
                </button>
              </div>
              {hexError && (
                <p role="alert" className="text-xs font-medium text-m3-error">
                  {hexError}
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Secondary Panels: Copyable Formats + Contrast + Shades + Swatches */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Formats & WCAG Contrast */}
        <div className="lg:col-span-6 space-y-5">
          <section className="bg-m3-surface-container rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-m3-on-surface">{label('ui.color_formats')}</h3>
              <span className="text-xs text-m3-on-surface-variant">
                {label('ui.color_tap_to_copy')}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2">
              {formatEntries.map((item) => {
                const isCopied = copiedId === item.id;
                return (
                  <button
                    type="button"
                    key={item.id}
                    id={`copy-format-${item.id}`}
                    onClick={() => handleCopyValue(item.id, item.value)}
                    className="min-h-[44px] w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-m3-surface-lowest dark:bg-m3-surface-low border border-m3-outline-variant/45 hover:border-m3-primary/50 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-11 shrink-0 text-xs font-bold text-m3-on-surface-variant">
                        {item.name}
                      </span>
                      <span className="font-mono text-xs sm:text-sm font-bold text-m3-on-surface tabular-nums truncate">
                        {item.value}
                      </span>
                    </div>
                    <span className="shrink-0 text-m3-on-surface-variant">
                      {isCopied ? (
                        <Check size={16} className="text-m3-tertiary" aria-hidden="true" />
                      ) : (
                        <Copy size={16} aria-hidden="true" />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="bg-m3-surface-container rounded-2xl p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-bold text-m3-on-surface">
              {label('ui.color_contrast_title')}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div
                className="rounded-xl p-3.5 border border-m3-outline-variant/35 flex items-center justify-between gap-2"
                style={{ backgroundColor: hex, color: '#FFFFFF' }}
              >
                <div>
                  <div className="text-xs font-bold">{label('ui.color_sample_white')}</div>
                  <div className="font-mono text-xs tabular-nums opacity-95">
                    {whiteContrast}:1
                  </div>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold border border-white/40 bg-black/25 text-white tabular-nums">
                  {getWcagLevel(whiteContrast)}
                </span>
              </div>

              <div
                className="rounded-xl p-3.5 border border-m3-outline-variant/35 flex items-center justify-between gap-2"
                style={{ backgroundColor: hex, color: '#111827' }}
              >
                <div>
                  <div className="text-xs font-bold">{label('ui.color_sample_dark')}</div>
                  <div className="font-mono text-xs tabular-nums opacity-95">
                    {darkContrast}:1
                  </div>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold border border-black/25 bg-white/65 text-gray-900 tabular-nums">
                  {getWcagLevel(darkContrast)}
                </span>
              </div>
            </div>
          </section>
        </div>

        {/* Right: Shades & Tints + Swatches */}
        <div className="lg:col-span-6 space-y-5">
          <section className="bg-m3-surface-container rounded-2xl p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-bold text-m3-on-surface">
              {label('ui.color_shades_tints')}
            </h3>
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
              {shades.map((shade) => {
                const ink = getAccessibleTextColor(shade);
                return (
                  <button
                    type="button"
                    key={shade}
                    onClick={() => applyHex(shade, false)}
                    title={shade}
                    aria-label={`Select shade ${shade}`}
                    className="min-h-[44px] rounded-xl border border-m3-outline-variant/40 flex items-center justify-center font-mono text-[11px] font-bold transition-transform hover:scale-[1.03] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                    style={{ backgroundColor: shade, color: ink }}
                  >
                    {shade.slice(1)}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="bg-m3-surface-container rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-m3-on-surface">
                  {label('ui.color_swatches')}
                </h3>
                <p className="text-xs text-m3-on-surface-variant">
                  {label('ui.recent_picked_colors')}
                </p>
              </div>
              <button
                type="button"
                id="clear-history-btn"
                onClick={() => setSwatches([hex])}
                disabled={swatches.length <= 1 && swatches[0] === hex}
                className="tool-button-secondary min-h-[44px] inline-flex items-center gap-1.5 text-xs px-3.5"
              >
                <Trash2 size={14} aria-hidden="true" />
                <span>{label('ui.clear')}</span>
              </button>
            </div>

            <div
              className="grid grid-cols-4 sm:grid-cols-5 gap-2"
              role="group"
              aria-label={label('ui.color_swatches')}
            >
              {swatches.map((item) => {
                const active = item === hex;
                const ink = getAccessibleTextColor(item);
                return (
                  <button
                    type="button"
                    key={item}
                    onClick={() => applyHex(item, false)}
                    aria-label={`Select color ${item}`}
                    aria-pressed={active}
                    title={item}
                    className={`min-h-[44px] rounded-xl border font-mono text-xs font-bold flex items-center justify-center transition-transform hover:scale-[1.03] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
                      active
                        ? 'border-m3-primary ring-2 ring-m3-primary/40'
                        : 'border-m3-outline-variant/45'
                    }`}
                    style={{ backgroundColor: item, color: ink }}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>

      <PrivacyShieldCard
        t={label}
        descKey="ui.color_privacy_desc"
        decorIcon={Palette}
      />
    </div>
  );
}

export default withErrorBoundary(ColorPicker);
