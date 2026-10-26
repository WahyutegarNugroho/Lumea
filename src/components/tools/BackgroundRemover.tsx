import { withErrorBoundary } from '../ui/withErrorBoundary';
import toast from 'react-hot-toast';
import { useState, useRef, useEffect } from 'react';
import { Dropzone } from '../ui/Dropzone';
import { Download, Eraser, ImageIcon, Loader2, Zap, ShieldCheck } from 'lucide-react';
import { useTranslations } from '../../lib/i18n';
import { useDownload } from '../../lib/hooks/useDownload';

interface Props {
  lang?: string;
}

function BackgroundRemover({ lang = 'en' }: Props) {
  const t = useTranslations(lang);
  const { download } = useDownload();
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [smoothness, setSmoothness] = useState(1.0);
  const [sensitivity, setSensitivity] = useState(1.0);
  const [expansion, setExpansion] = useState(-0.25);
  const [modelType, setModelType] = useState<0 | 1>(1);
  const [hdMode, setHdMode] = useState(true);
  
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Manage preview object URL to prevent memory leaks
  useEffect(() => {
    if (!file) {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  const handleFiles = (files: File[]) => {
    setFile(files[0]);
    setResultUrl(null);
    setProgress(0);
  };

  const clearState = () => {
    setFile(null);
    setResultUrl(null);
    setProgress(0);
  };

  const removeBackground = async () => {
    if (!file) return;
    setIsProcessing(true);
    setProgress(10);

    try {
      interface SegmentationConfig {
        locateFile: (file: string) => string;
      }
      interface SegmentationResults {
        segmentationMask: HTMLCanvasElement;
        image: HTMLCanvasElement;
      }
      interface SegmentationInstance {
        setOptions: (opts: { modelSelection: number }) => void;
        onResults: (cb: (results: SegmentationResults) => void) => void;
        send: (opts: { image: HTMLImageElement }) => Promise<void>;
        close?: () => void;
      }
      interface SegmentationConstructor {
        new (config: SegmentationConfig): SegmentationInstance;
      }
      interface SelfieSegModule {
        SelfieSegmentation?: SegmentationConstructor;
        default?: { SelfieSegmentation?: SegmentationConstructor };
      }

      const pkg = (await import('@mediapipe/selfie_segmentation')) as SelfieSegModule;
      const SelfieSegmentation = pkg.SelfieSegmentation || pkg.default?.SelfieSegmentation;
      if (!SelfieSegmentation) throw new Error('SelfieSegmentation module not found');
      
      const segmentation = new SelfieSegmentation({
        locateFile: (file: string) => `https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation/${file}`,
      });

      segmentation.setOptions({
        modelSelection: modelType,
      });

      const img = new Image();
      const objectUrl = URL.createObjectURL(file);
      img.src = objectUrl;
      await img.decode();
      setProgress(40);

      const canvas = canvasRef.current!;
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      canvas.width = img.width;
      canvas.height = img.height;

      segmentation.onResults((results: SegmentationResults) => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.save();
        
        const maskRes = 256;
        const scaleFactor = canvas.width / maskRes;
        
        ctx.globalCompositeOperation = 'copy';
        
        if (hdMode) {
          const smoothBlur = (smoothness * scaleFactor) / 2.5;
          const brightnessVal = 100 + (expansion * 130);
          ctx.filter = `blur(${smoothBlur}px) brightness(${brightnessVal}%) contrast(2500%)`;
        } else {
          ctx.filter = `blur(${smoothness * 2}px) contrast(300%)`;
        }
        
        ctx.drawImage(results.segmentationMask, 0, 0, canvas.width, canvas.height);
        
        // Subject isolation
        ctx.globalCompositeOperation = 'source-in';
        ctx.filter = 'none';
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(results.image, 0, 0, canvas.width, canvas.height);
        
        ctx.restore();
        
        setResultUrl(canvas.toDataURL('image/png', 1.0));
        setProgress(100);
        setIsProcessing(false);
        URL.revokeObjectURL(objectUrl);
      });

      await segmentation.send({ image: img });
    } catch (error) {
      console.error(error);
      toast(t('ui.error_bg_remover_failed'));
      setIsProcessing(false);
    }
  };

  if (!file) {
    return <Dropzone onFilesSelected={handleFiles} accept="image/*" lang={lang} />;
  }

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
        {/* Preview Area */}
        <div className="bg-zinc-100 dark:bg-zinc-800/80 rounded-xl p-6 lg:p-8 flex items-center justify-center relative overflow-hidden border border-zinc-200 dark:border-zinc-800 shadow-inner min-h-[420px] lg:min-h-[500px]">
          {!resultUrl ? (
            <div className="relative">
              {previewUrl && (
                <img src={previewUrl} className="max-h-[480px] w-auto rounded-lg shadow-sm" alt="Original preview" />
              )}
            </div>
          ) : (
            <div className="relative">
              <div className="absolute inset-0 rounded-lg overflow-hidden bg-[radial-gradient(#e5e7eb_1px,transparent_1px)] dark:bg-[radial-gradient(#27272a_1px,transparent_1px)] [background-size:12px_12px] opacity-40"></div>
              <img src={resultUrl} className="relative z-10 max-h-[480px] w-auto rounded-lg" alt="Background removed result" />
            </div>
          )}
        </div>

        {/* Controls Area */}
        <div className="space-y-6">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 lg:p-8 shadow-xs space-y-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 font-outfit flex items-center gap-2">
                  <ImageIcon className="text-zinc-500 dark:text-zinc-400" size={20} />
                  {t('tool.background-remover.title')}
                </h3>
                <label className="flex items-center gap-2 bg-zinc-100 dark:bg-zinc-800 px-3 py-1.5 rounded-full border border-zinc-200 dark:border-zinc-700 cursor-pointer">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">{t('ui.pro_engine')}</span>
                  <input 
                    type="checkbox" 
                    checked={hdMode} 
                    onChange={(e) => setHdMode(e.target.checked)}
                    className="w-4 h-4 accent-zinc-900 dark:accent-zinc-100 cursor-pointer"
                  />
                </label>
              </div>
              <p className="text-zinc-600 dark:text-zinc-400 text-sm leading-relaxed">
                {t('ui.bg_remover_desc')}
              </p>
            </div>

            {!resultUrl && !isProcessing && (
              <div className="space-y-6 pt-4 border-t border-zinc-200 dark:border-zinc-800">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="space-y-2.5">
                    <div className="flex justify-between items-center">
                      <label htmlFor="edge-smooth" className="text-xs font-bold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5 uppercase tracking-wider">
                        <Eraser size={14} /> {t('ui.edge_smooth')}
                      </label>
                      <span className="text-xs font-mono tabular-nums font-bold bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 rounded border border-zinc-200 dark:border-zinc-700">{smoothness}px</span>
                    </div>
                    <input 
                      id="edge-smooth"
                      type="range" min="0" max="5" step="0.1" 
                      value={smoothness} 
                      onChange={(e) => setSmoothness(parseFloat(e.target.value))}
                      className="w-full accent-zinc-900 dark:accent-zinc-100 cursor-pointer"
                    />
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex justify-between items-center">
                      <label htmlFor="shrink-grow" className="text-xs font-bold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5 uppercase tracking-wider">
                        {t('ui.shrink_grow')}
                      </label>
                      <span className="text-xs font-mono tabular-nums font-bold bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 rounded border border-zinc-200 dark:border-zinc-700">{expansion > 0 ? '+' : ''}{Math.round(expansion * 100)}%</span>
                    </div>
                    <input 
                      id="shrink-grow"
                      type="range" min="-1" max="1" step="0.05" 
                      value={expansion} 
                      onChange={(e) => setExpansion(parseFloat(e.target.value))}
                      className="w-full accent-zinc-900 dark:accent-zinc-100 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="flex justify-between items-center">
                    <label htmlFor="refinement" className="text-xs font-bold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5 uppercase tracking-wider">
                      {t('ui.refinement')}
                    </label>
                    <span className="text-xs font-mono tabular-nums font-bold bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 rounded border border-zinc-200 dark:border-zinc-700">{sensitivity.toFixed(1)}x</span>
                  </div>
                  <input 
                    id="refinement"
                    type="range" min="0.1" max="2" step="0.1" 
                    value={sensitivity} 
                    onChange={(e) => setSensitivity(parseFloat(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100 cursor-pointer"
                  />
                </div>

                <div className="space-y-2.5">
                  <span className="text-xs font-bold text-zinc-700 dark:text-zinc-300 block uppercase tracking-wider">
                    {t('ui.ai_engine')}
                  </span>
                  <div className="grid grid-cols-2 gap-3">
                    <button 
                      type="button"
                      onClick={() => setModelType(0)}
                      aria-pressed={modelType === 0}
                      className={`py-3 px-4 rounded-lg text-xs font-bold border transition-colors flex flex-col items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 ${
                        modelType === 0 
                          ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-zinc-900 dark:border-zinc-100' 
                          : 'bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-700'
                      }`}
                    >
                      <Zap size={16} />
                      {t('ui.fast_standard')}
                    </button>
                    <button 
                      type="button"
                      onClick={() => setModelType(1)}
                      aria-pressed={modelType === 1}
                      className={`py-3 px-4 rounded-lg text-xs font-bold border transition-colors flex flex-col items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 ${
                        modelType === 1 
                          ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-zinc-900 dark:border-zinc-100' 
                          : 'bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-700'
                      }`}
                    >
                      <ShieldCheck size={16} />
                      {t('ui.pro_accuracy')}
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="pt-2 space-y-3">
              {!resultUrl ? (
                <button 
                  type="button"
                  onClick={removeBackground}
                  disabled={isProcessing}
                  className="w-full py-3.5 px-6 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-lg font-bold flex items-center justify-center gap-2 hover:bg-zinc-800 dark:hover:bg-white transition-all shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 disabled:opacity-50"
                >
                  {isProcessing ? <Loader2 size={18} className="animate-spin" /> : <Eraser size={18} />}
                  {isProcessing ? t('ui.processing_ai') : t('tool.background-remover.title')}
                </button>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button 
                    type="button"
                    onClick={() => {
                      if (!resultUrl) return;
                      download(resultUrl, `no-bg-${file.name.split('.')[0]}.png`);
                    }}
                    className="py-3.5 px-6 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-lg font-bold flex items-center justify-center gap-2 hover:bg-zinc-800 dark:hover:bg-white transition-all shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
                  >
                    <Download size={18} />
                    {t('ui.download')} PNG
                  </button>
                  <button 
                    type="button"
                    onClick={clearState}
                    className="py-3.5 px-6 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-700 rounded-lg font-bold hover:bg-zinc-50 dark:hover:bg-zinc-700 transition-colors text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
                  >
                    {t('ui.clear')}
                  </button>
                </div>
              )}
            </div>

            {isProcessing && (
              <div className="space-y-2 pt-2">
                <div className="flex justify-between text-xs font-mono tabular-nums font-bold text-zinc-600 dark:text-zinc-400 uppercase tracking-wider">
                  <span>{t('ui.extracting')}</span>
                  <span>{progress}%</span>
                </div>
                <div className="w-full h-2 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-zinc-900 dark:bg-zinc-100 transition-all duration-300 ease-out"
                    style={{ width: `${progress}%` }}
                  ></div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Hidden canvas for processing */}
      <canvas ref={canvasRef} className="hidden" />
    </div>
  );
}

export default withErrorBoundary(BackgroundRemover);
