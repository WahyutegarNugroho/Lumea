import { withErrorBoundary } from '../ui/withErrorBoundary';
import { useState, useEffect, useRef, useCallback } from 'react';
// @ts-expect-error -- bwip-js has no TS types
import bwipjs from 'bwip-js';
import { Download, Barcode, ShieldCheck, Zap, Info, Settings2, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useTranslations } from '../../lib/i18n';
import { useDownload } from '../../lib/hooks/useDownload';

interface Props {
  lang?: string;
}

const BARCODE_TYPES = [
  { id: 'code128', name: 'Code 128 (General)', desc: 'Supports all ASCII characters' },
  { id: 'ean13', name: 'EAN-13 (Retail)', desc: 'Requires exactly 13 digits' },
  { id: 'ean8', name: 'EAN-8 (Retail)', desc: 'Requires exactly 8 digits' },
  { id: 'upca', name: 'UPC-A (USA Retail)', desc: 'Requires exactly 12 digits' },
  { id: 'code39', name: 'Code 39 (Industrial)', desc: 'Uppercase letters, numbers, and some symbols' },
  { id: 'itf14', name: 'ITF-14 (Shipping)', desc: 'Requires 14 digits' },
];

function BarcodeGenerator({ lang = 'en' }: Props) {
  const t = useTranslations(lang);
  const { download } = useDownload();
  const [content, setContent] = useState('1234567890');
  const [type, setType] = useState('code128');
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const renderTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const generateBarcode = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (!content.trim()) {
      setError(t('ui.barcode_content_empty') || 'Content cannot be empty');
      return;
    }

    try {
      bwipjs.toCanvas(canvas, {
        bcid: type,       
        text: content,    
        scale: 4,         
        height: 12,       
        includetext: true, 
        textxalign: 'center',
        paddingwidth: 15,
        paddingheight: 15,
        backgroundcolor: 'ffffff'
      });
      setError(null);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : (t('ui.barcode_data_invalid') || 'Invalid barcode data');
      setError(msg.split(':').pop()?.trim() || msg);
    }
  }, [content, type, t]);

  useEffect(() => {
    if (renderTimeout.current) clearTimeout(renderTimeout.current);
    
    renderTimeout.current = setTimeout(() => {
      generateBarcode();
    }, 50);

    return () => {
      if (renderTimeout.current) clearTimeout(renderTimeout.current);
    };
  }, [content, type, generateBarcode]);

  const downloadBarcode = () => {
    if (!canvasRef.current || error) return;
    const url = canvasRef.current.toDataURL('image/png');
    download(url, `barcode-${type}-${content}.png`);
  };

  const selectedTypeInfo = BARCODE_TYPES.find(t => t.id === type);

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
        {/* Input Area */}
        <div className="space-y-6 flex flex-col justify-center">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 shadow-xs space-y-6">
            <div className="flex items-center gap-4">
               <div className="w-12 h-12 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-lg flex items-center justify-center shrink-0">
                  <Barcode size={24} />
               </div>
               <div>
                  <h4 className="font-bold text-zinc-900 dark:text-zinc-100 text-lg tracking-tight">{t('ui.barcode_engine')}</h4>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 font-bold uppercase tracking-wider mt-0.5">{t('ui.smart_validation')}</p>
               </div>
            </div>

            <div className="space-y-5">
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <Settings2 size={14} className="text-zinc-500 dark:text-zinc-400" />
                  <label htmlFor="barcode-type" className="text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider">{t('ui.barcode_type')}</label>
                </div>
                <select 
                  id="barcode-type"
                  value={type}
                  onChange={(e) => setType(e.target.value)}
                  className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-4 py-2.5 font-bold text-zinc-900 dark:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 cursor-pointer"
                >
                  {BARCODE_TYPES.map(t => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5 pt-0.5">
                  <Info size={12} className="shrink-0" /> {selectedTypeInfo?.desc}
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <Zap size={14} className="text-zinc-500 dark:text-zinc-400" />
                  <label htmlFor="barcode-content" className="text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider">{t('ui.barcode_content')}</label>
                </div>
                <input 
                  id="barcode-content"
                  type="text" 
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder={t('ui.barcode_placeholder')}
                  className={`w-full bg-zinc-50 dark:bg-zinc-950 border rounded-lg px-4 py-2.5 font-mono font-bold text-zinc-900 dark:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 ${
                    error 
                      ? 'border-rose-500 focus-visible:ring-rose-500' 
                      : 'border-zinc-200 dark:border-zinc-800 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100'
                  }`}
                />
                
                {error ? (
                  <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 p-2.5 rounded-lg border border-rose-200 dark:border-rose-900/50">
                    <AlertCircle size={16} className="shrink-0" />
                    <p className="text-xs font-medium">{error}</p>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 p-2.5 rounded-lg border border-emerald-200 dark:border-emerald-900/50">
                    <CheckCircle2 size={16} className="shrink-0" />
                    <p className="text-xs font-medium">{t('ui.format_correct')}</p>
                  </div>
                )}
              </div>
            </div>

            <button 
              type="button"
              onClick={downloadBarcode}
              disabled={!!error}
              className={`w-full py-3.5 px-6 rounded-lg font-bold flex items-center justify-center gap-2 transition-all shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 ${
                error 
                  ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-400 dark:text-zinc-600 cursor-not-allowed shadow-none' 
                  : 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-white'
              }`}
            >
              <Download size={18} />
              {t('ui.download_png')}
            </button>
          </div>

          <div className="bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/40 rounded-xl p-5 flex gap-4 items-start">
            <div className="w-10 h-10 bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 rounded-lg flex items-center justify-center shrink-0 border border-emerald-200 dark:border-emerald-800/40">
              <ShieldCheck size={20} />
            </div>
            <div className="space-y-1">
              <h4 className="font-bold text-zinc-900 dark:text-zinc-100 text-sm">{t('ui.on_device_generation')}</h4>
              <p className="text-zinc-600 dark:text-zinc-400 text-xs leading-relaxed">
                {t('ui.barcode_privacy_desc')}
              </p>
            </div>
          </div>
        </div>

        {/* Preview Area */}
        <div className="space-y-6">
          <div className="bg-zinc-950 rounded-xl border border-zinc-800 shadow-xs overflow-hidden min-h-[460px] flex flex-col group relative">
             <div className="flex items-center justify-between p-5 border-b border-zinc-800 bg-zinc-900/50">
                <div className="flex items-center gap-2.5">
                   <div className="w-8 h-8 bg-zinc-800 rounded-lg flex items-center justify-center border border-zinc-700">
                      <Barcode size={16} className="text-zinc-400" />
                   </div>
                   <h4 className="text-white font-bold font-outfit text-base">{t('ui.realtime_preview')}</h4>
                </div>
             </div>

             <div className="flex-1 p-8 flex flex-col items-center justify-center relative overflow-hidden bg-zinc-900/30">
                <div className={`bg-white p-8 rounded-xl shadow-md transition-opacity duration-300 relative z-10 ${
                  error ? 'opacity-20' : 'opacity-100'
                }`}>
                   <canvas ref={canvasRef} className="max-w-full h-auto"></canvas>
                </div>
                
                {error && (
                  <div className="absolute inset-0 z-20 flex flex-col items-center justify-center space-y-3 p-8 text-center bg-zinc-950/80 backdrop-blur-xs">
                     <div className="w-14 h-14 bg-rose-950/40 text-rose-400 rounded-xl flex items-center justify-center border border-rose-900/50">
                        <AlertCircle size={28} />
                     </div>
                     <div className="space-y-1">
                        <p className="text-white font-bold text-base">{t('ui.invalid_input')}</p>
                        <p className="text-zinc-400 text-xs max-w-[220px]">{t('ui.barcode_preview_error')}</p>
                     </div>
                  </div>
                )}

                {!error && (
                  <div className="mt-8 text-center relative z-10">
                    <div className="px-3.5 py-1.5 bg-zinc-900/80 rounded-full border border-zinc-800 flex items-center gap-2">
                        <span className="w-2 h-2 bg-emerald-400 rounded-full"></span>
                        <p className="text-xs font-mono text-zinc-400 uppercase tracking-wider">{t('ui.engine_active')}</p>
                    </div>
                  </div>
                )}
             </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default withErrorBoundary(BarcodeGenerator);
