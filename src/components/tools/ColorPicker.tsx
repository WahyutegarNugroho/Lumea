import { withErrorBoundary } from '../ui/withErrorBoundary';
import { useState } from 'react';
import { Copy } from 'lucide-react';
import { useTranslations } from '../../lib/i18n';
import toast from 'react-hot-toast';

interface Props {
  lang?: string;
}

function hexToRgb(hex: string) {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!result) return { r: 0, g: 0, b: 0 };
  return {
    r: parseInt(result[1], 16),
    g: parseInt(result[2], 16),
    b: parseInt(result[3], 16),
  };
}

function hexToHsl(hex: string) {
  let { r, g, b } = hexToRgb(hex);
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
      case g: h = ((b - r) / d + 2) / 6; break;
      case b: h = ((r - g) / d + 4) / 6; break;
    }
  }
  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

function ColorPicker({ lang = 'en' }: Props) {
  const t = useTranslations(lang);
  const [color, setColor] = useState('#10b981'); // Brand emerald accent (R-29)
  const [history, setHistory] = useState<string[]>(['#10b981']);

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text)
      .then(() => toast.success(`${text} copied`))
      .catch(() => toast('Failed to copy to clipboard'));
  };

  const addToHistory = (newColor: string) => {
    if (!history.includes(newColor)) {
      setHistory(prev => [newColor, ...prev].slice(0, 10));
    }
  };

  const rgb = hexToRgb(color);
  const hsl = hexToHsl(color);

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-8 shadow-sm flex flex-col items-center justify-center space-y-8">
          <div 
            className="w-44 h-44 rounded-full border-4 border-zinc-200 dark:border-zinc-700 shadow-sm relative cursor-pointer focus-within:ring-2 focus-within:ring-zinc-900 dark:focus-within:ring-zinc-100"
            style={{ backgroundColor: color }}
          >
             <input 
                type="color" 
                aria-label={t('ui.color_picker') || 'Color picker'}
                value={color}
                onChange={(e) => {
                    setColor(e.target.value);
                    addToHistory(e.target.value);
                }}
                className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
             />
          </div>
          
          <div className="w-full max-w-sm space-y-4">
            <div className="flex items-center justify-between p-3.5 bg-zinc-50 dark:bg-zinc-950 rounded-lg border border-zinc-200 dark:border-zinc-800">
               <span className="font-mono font-bold text-lg text-zinc-900 dark:text-zinc-50 uppercase">{color}</span>
                <button 
                 type="button"
                 onClick={() => copyToClipboard(color)}
                 className="p-2 hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded-md transition-colors text-zinc-600 dark:text-zinc-400 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
                 aria-label={t('ui.copy')}
                >
                  <Copy size={18} />
                </button>
            </div>
            
            <div className="grid grid-cols-2 gap-3">
               <div className="p-3.5 bg-zinc-50 dark:bg-zinc-950 rounded-lg border border-zinc-200 dark:border-zinc-800 text-center">
                  <span className="text-[10px] font-bold uppercase text-zinc-500 dark:text-zinc-400 block mb-1">RGB</span>
                  <span className="font-mono font-bold text-xs text-zinc-800 dark:text-zinc-200 tabular-nums">
                    {`rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`}
                  </span>
               </div>
               <div className="p-3.5 bg-zinc-50 dark:bg-zinc-950 rounded-lg border border-zinc-200 dark:border-zinc-800 text-center">
                  <span className="text-[10px] font-bold uppercase text-zinc-500 dark:text-zinc-400 block mb-1">HSL</span>
                   <span className="font-mono font-bold text-xs text-zinc-800 dark:text-zinc-200 tabular-nums">
                    {`hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`}
                  </span>
               </div>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-8 shadow-sm space-y-6">
           <div className="space-y-1">
              <h3 className="text-lg font-bold font-outfit text-zinc-900 dark:text-zinc-50">{t('ui.color_history')}</h3>
              <p className="text-zinc-500 dark:text-zinc-400 text-xs">{t('ui.recent_picked_colors')}</p>
           </div>
           
           <div className="grid grid-cols-5 gap-3" role="group" aria-label={t('ui.color_history')}>
              {history.map((h, i) => (
                <button
                  type="button"
                  key={i}
                  onClick={() => setColor(h)}
                  className="w-full aspect-square rounded-lg border border-zinc-300 dark:border-zinc-700 transition-transform hover:scale-105 cursor-pointer shadow-2xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
                  style={{ backgroundColor: h }}
                  aria-label={`Select color ${h}`}
                  title={h}
                />
              ))}
              {Array.from({ length: Math.max(0, 10 - history.length) }).map((_, i) => (
                <div key={i} className="w-full aspect-square rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 border-dashed" />
              ))}
           </div>

           <div className="pt-6 border-t border-zinc-100 dark:border-zinc-800">
              <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed italic">
                {t('ui.color_picker_tip')}
              </p>
           </div>
        </div>
      </div>
    </div>
  );
}

export default withErrorBoundary(ColorPicker);
