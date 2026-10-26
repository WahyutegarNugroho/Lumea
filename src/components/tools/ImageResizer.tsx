import { withErrorBoundary } from '../ui/withErrorBoundary';
import { useDownload } from '../../lib/hooks/useDownload';
import { useState, useRef } from 'react';
import { Dropzone } from '../ui/Dropzone';
import { Maximize, RefreshCw, Lock, Unlock } from 'lucide-react';
import { useTranslations } from '../../lib/i18n';

interface Props {
  lang?: string;
}

function ImageResizer({ lang = 'en' }: Props) {
  const t = useTranslations(lang);
  const { download } = useDownload();
  const [file, setFile] = useState<File | null>(null);
  const [originalSize, setOriginalSize] = useState({ width: 0, height: 0 });
  const [newSize, setNewSize] = useState({ width: 0, height: 0 });
  const [aspectRatio, setAspectRatio] = useState(1);
  const [isLocked, setIsLocked] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [imgSrc, setImgSrc] = useState('');
  
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  const handleFiles = (files: File[]) => {
    const selectedFile = files[0];
    const reader = new FileReader();
    reader.onload = (e) => {
      const src = e.target?.result as string;
      const img = new Image();
      img.onload = () => {
        setFile(selectedFile);
        setImgSrc(src);
        setOriginalSize({ width: img.width, height: img.height });
        setNewSize({ width: img.width, height: img.height });
        setAspectRatio(img.width / img.height);
        imgRef.current = img;
      };
      img.src = src;
    };
    reader.readAsDataURL(selectedFile);
  };

  const handleWidthChange = (width: number) => {
    if (isLocked) {
      setNewSize({ width, height: Math.round(width / aspectRatio) });
    } else {
      setNewSize({ ...newSize, width });
    }
  };

  const handleHeightChange = (height: number) => {
    if (isLocked) {
      setNewSize({ width: Math.round(height * aspectRatio), height });
    } else {
      setNewSize({ ...newSize, height });
    }
  };

  const resizeAndDownload = () => {
    if (!imgRef.current || !canvasRef.current) return;
    setIsProcessing(true);

    const canvas = canvasRef.current;
    canvas.width = newSize.width;
    canvas.height = newSize.height;
    const ctx = canvas.getContext('2d');
    
    if (ctx) {
      ctx.drawImage(imgRef.current, 0, 0, newSize.width, newSize.height);
      const dataUrl = canvas.toDataURL(file?.type || 'image/png');
      download(dataUrl, `resized-${file?.name || 'image'}`);
    }
    
    setIsProcessing(false);
  };

  if (!file) {
    return <Dropzone onFilesSelected={handleFiles} lang={lang} />;
  }

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
        <div className="space-y-4">
          <h3 className="font-bold text-zinc-900 dark:text-zinc-100 font-outfit uppercase tracking-wider text-sm">{t('ui.image_preview')}</h3>
          <div className="aspect-video bg-zinc-100 dark:bg-zinc-800 rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 flex items-center justify-center p-4">
            <img 
              src={imgSrc} 
              alt={t('ui.preview')} 
              className="max-w-full max-h-full object-contain rounded" 
            />
          </div>
          <div className="flex justify-between text-xs font-mono tabular-nums font-bold text-zinc-600 dark:text-zinc-400 uppercase tracking-wider px-1">
            <span>{t('ui.original')}: {originalSize.width} × {originalSize.height} px</span>
            <span>{t('ui.type')}: {file.type.split('/')[1]?.toUpperCase() || 'IMAGE'}</span>
          </div>
        </div>

        <div className="space-y-6">
          <h3 className="font-bold text-zinc-900 dark:text-zinc-100 font-outfit uppercase tracking-wider text-sm">{t('ui.resize_dimensions')}</h3>
          <div className="bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 space-y-6 shadow-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 relative">
              <div className="space-y-1.5">
                <label htmlFor="resize-width" className="text-xs font-bold text-zinc-600 dark:text-zinc-400 uppercase tracking-wider">{t('ui.width_px')}</label>
                <input 
                  id="resize-width"
                  type="number" 
                  value={newSize.width} 
                  onChange={(e) => handleWidthChange(parseInt(e.target.value) || 0)}
                  className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-3 font-mono tabular-nums font-bold text-zinc-900 dark:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="resize-height" className="text-xs font-bold text-zinc-600 dark:text-zinc-400 uppercase tracking-wider">{t('ui.height_px')}</label>
                  <button 
                    type="button"
                    onClick={() => setIsLocked(!isLocked)}
                    aria-pressed={isLocked}
                    className={`p-1 rounded text-xs flex items-center gap-1 font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 ${
                      isLocked ? 'text-zinc-900 dark:text-zinc-100' : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                    aria-label={isLocked ? t('ui.aspect_ratio_unlock') : t('ui.aspect_ratio_lock')}
                  >
                    {isLocked ? <Lock size={14} /> : <Unlock size={14} />}
                    <span className="text-[10px] uppercase">{isLocked ? 'Locked' : 'Unlocked'}</span>
                  </button>
                </div>
                <input 
                  id="resize-height"
                  type="number" 
                  value={newSize.height} 
                  onChange={(e) => handleHeightChange(parseInt(e.target.value) || 0)}
                  className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg p-3 font-mono tabular-nums font-bold text-zinc-900 dark:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
                />
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <button 
                type="button"
                onClick={resizeAndDownload}
                disabled={isProcessing}
                className="w-full py-3.5 px-6 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-lg font-bold flex items-center justify-center gap-2 hover:bg-zinc-800 dark:hover:bg-white transition-all shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 disabled:opacity-50"
              >
                {isProcessing ? <RefreshCw className="animate-spin" size={18} /> : <Maximize size={18} />}
                {t('ui.resize_download')}
              </button>
              <button 
                type="button"
                onClick={() => setFile(null)}
                className="w-full py-3 px-6 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-700 rounded-lg font-bold hover:bg-zinc-50 dark:hover:bg-zinc-700 transition-colors text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
              >
                {t('ui.choose_different')}
              </button>
            </div>
          </div>
        </div>
      </div>

      <canvas ref={canvasRef} className="hidden" />
    </div>
  );
}

export default withErrorBoundary(ImageResizer);
