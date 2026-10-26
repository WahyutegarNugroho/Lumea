import { withErrorBoundary } from '../ui/withErrorBoundary';
import { useState, useEffect, useRef } from 'react';
import { Dropzone } from '../ui/Dropzone';
import { Download, ShieldCheck, Maximize2, RefreshCw, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { useTranslations } from '../../lib/i18n';
import { useDownload } from '../../lib/hooks/useDownload';
import DOMPurify from 'dompurify';

interface Props {
  lang?: string;
}

function SvgToPng({ lang = 'en' }: Props) {
  const t = useTranslations(lang);
  const { download } = useDownload();
  const [file, setFile] = useState<File | null>(null);
  const [svgContent, setSvgContent] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0, originalWidth: 0, originalHeight: 0 });
  const [scale, setScale] = useState(1);
  const readerRef = useRef<FileReader | null>(null);

  useEffect(() => {
    if (file) {
      readerRef.current?.abort();
      const reader = new FileReader();
      readerRef.current = reader;
      reader.onload = (e) => {
        try {
          const content = e.target?.result as string;
          setSvgContent(content);
          
          const parser = new DOMParser();
          const doc = parser.parseFromString(content, 'image/svg+xml');
          const svg = doc.querySelector('svg');
          if (svg) {
            const w = parseInt(svg.getAttribute('width') || '512');
            const h = parseInt(svg.getAttribute('height') || '512');
            setDimensions({ width: w, height: h, originalWidth: w, originalHeight: h });
          }
        } catch {
          toast.error('Failed to parse SVG file');
        }
      };
      reader.onerror = () => toast.error('Failed to read SVG file');
      reader.readAsText(file);
    }
    return () => {
      readerRef.current?.abort();
      readerRef.current = null;
    };
  }, [file]);

  const handleFiles = (files: File[]) => {
    setFile(files[0]);
  };

  const clearFile = () => {
    setFile(null);
    setSvgContent(null);
    setScale(1);
  };

  const updateScale = (newScale: number) => {
    setScale(newScale);
    setDimensions(prev => ({
      ...prev,
      width: Math.round(prev.originalWidth * newScale),
      height: Math.round(prev.originalHeight * newScale)
    }));
  };

  const convertToPng = () => {
    if (!svgContent) return;
    setIsProcessing(true);

    const img = new Image();
    const svgBlob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = dimensions.width;
        canvas.height = dimensions.height;
        const ctx = canvas.getContext('2d');
        
        if (ctx) {
          ctx.drawImage(img, 0, 0, dimensions.width, dimensions.height);
          const pngUrl = canvas.toDataURL('image/png');
          download(pngUrl, `${file?.name.replace('.svg', '') || 'vector'}.png`);
        }
      } catch (err) {
        console.error(err);
        toast.error('Failed to convert SVG to PNG');
      } finally {
        URL.revokeObjectURL(url);
        setIsProcessing(false);
      }
    };
    img.onerror = () => {
      toast.error('Failed to load SVG for rendering');
      URL.revokeObjectURL(url);
      setIsProcessing(false);
    };
    img.src = url;
  };

  if (!file) {
    return <Dropzone onFilesSelected={handleFiles} accept=".svg" lang={lang} />;
  }

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
        {/* Preview Area */}
        <div className="space-y-6">
          <div className="bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 shadow-inner flex items-center justify-center min-h-[380px] overflow-hidden relative group">
            {svgContent ? (
              <div 
                className="max-w-full max-h-[380px] shadow-sm bg-white dark:bg-zinc-900 rounded-lg p-4 border border-zinc-200 dark:border-zinc-800"
                dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(svgContent) }}
              />
            ) : (
              <div className="animate-pulse flex flex-col items-center gap-3">
                 <div className="w-16 h-16 bg-zinc-200 dark:bg-zinc-800 rounded-xl"></div>
                 <div className="w-28 h-3 bg-zinc-200 dark:bg-zinc-800 rounded-full"></div>
              </div>
            )}
            <button 
              type="button"
              onClick={clearFile}
              className="absolute top-4 right-4 min-w-[40px] min-h-[40px] bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg flex items-center justify-center shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
              aria-label={t('ui.remove_file')}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Controls Area */}
        <div className="space-y-6 flex flex-col justify-center">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 shadow-xs space-y-6">
            <div className="flex items-center gap-3.5">
               <div className="w-10 h-10 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-lg flex items-center justify-center shrink-0">
                  <Maximize2 size={20} />
               </div>
               <div>
                  <h4 className="font-bold text-zinc-900 dark:text-zinc-100 text-base">{t('ui.output_size')}</h4>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">{t('ui.res_adjust_desc')}</p>
               </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
               <div className="space-y-1.5">
                  <label htmlFor="svg-width" className="text-xs font-bold text-zinc-600 dark:text-zinc-400 uppercase tracking-wider">{t('ui.width_px')}</label>
                  <input 
                    id="svg-width"
                    type="number" 
                    value={dimensions.width}
                    onChange={(e) => {
                      const w = parseInt(e.target.value) || 0;
                      setDimensions(prev => ({ ...prev, width: w, height: Math.round(w * (prev.originalHeight / prev.originalWidth)) }));
                    }}
                    className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 font-mono tabular-nums font-bold text-zinc-900 dark:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
                  />
               </div>
               <div className="space-y-1.5">
                  <label htmlFor="svg-height" className="text-xs font-bold text-zinc-600 dark:text-zinc-400 uppercase tracking-wider">{t('ui.height_px')}</label>
                  <input 
                    id="svg-height"
                    type="number" 
                    value={dimensions.height}
                    onChange={(e) => {
                      const h = parseInt(e.target.value) || 0;
                      setDimensions(prev => ({ ...prev, height: h, width: Math.round(h * (prev.originalWidth / prev.originalHeight)) }));
                    }}
                    className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 font-mono tabular-nums font-bold text-zinc-900 dark:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
                  />
               </div>
            </div>

            <div className="space-y-1.5">
               <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400 uppercase tracking-wider block">Scale Preset</span>
               <div className="flex gap-2">
                  {[1, 2, 4, 8].map(s => (
                    <button 
                      key={s}
                      type="button"
                      onClick={() => updateScale(s)}
                      aria-pressed={scale === s}
                      className={`flex-1 py-2 rounded-lg text-xs font-bold uppercase transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 ${
                        scale === s 
                          ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900' 
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                      }`}
                    >
                      {s}x
                    </button>
                  ))}
               </div>
            </div>

            <button 
              type="button"
              onClick={convertToPng}
              disabled={isProcessing}
              className="w-full py-3.5 px-6 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-lg font-bold flex items-center justify-center gap-2 hover:bg-zinc-800 dark:hover:bg-white transition-all shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 disabled:opacity-50"
            >
              {isProcessing ? <RefreshCw size={18} className="animate-spin" /> : <Download size={18} />}
              {t('ui.convert_svg')}
            </button>
          </div>

          <div className="bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 flex gap-4 items-start">
            <div className="p-2 bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 rounded-lg border border-emerald-200 dark:border-emerald-800/40">
               <ShieldCheck size={20} />
            </div>
            <div>
               <h4 className="font-bold text-zinc-900 dark:text-zinc-100 text-sm mb-0.5">{t('ui.lossless_rendering')}</h4>
               <p className="text-zinc-600 dark:text-zinc-400 text-xs leading-relaxed">
                 {t('ui.svg_privacy_desc')}
               </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default withErrorBoundary(SvgToPng);
