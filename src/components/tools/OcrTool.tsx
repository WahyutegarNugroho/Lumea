import { withErrorBoundary } from '../ui/withErrorBoundary';
import toast from 'react-hot-toast';
import { useState, useRef, useEffect } from 'react';
import { Dropzone } from '../ui/Dropzone';
import { Copy, ScanText, ShieldCheck, Languages, Check, Trash2 } from 'lucide-react';
import { useTranslations } from '../../lib/i18n';
import { useCopyToClipboard } from '../../lib/hooks/useCopyToClipboard';

interface Props {
  lang?: string;
}

const OCR_LANGS = [
  { code: 'eng', name: 'English' },
  { code: 'ind', name: 'Bahasa Indonesia' },
  { code: 'spa', name: 'Español' },
];

function OcrTool({ lang = 'en' }: Props) {
  const t = useTranslations(lang);
  const { copied, copy } = useCopyToClipboard();
  const [file, setFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [ocrLang, setOcrLang] = useState('eng');
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState('');
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    return () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
    };
  }, [imagePreview]);

  const handleFiles = (files: File[]) => {
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    const selectedFile = files[0];
    setFile(selectedFile);
    setImagePreview(URL.createObjectURL(selectedFile));
    setResult('');
  };

  const clearFile = () => {
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setFile(null);
    setImagePreview(null);
    setResult('');
    setProgress(0);
  };

  const preprocessImage = (imageElement: HTMLImageElement): string => {
    const canvas = canvasRef.current;
    if (!canvas) return imageElement.src;
    
    const ctx = canvas.getContext('2d');
    if (!ctx) return imageElement.src;

    canvas.width = imageElement.width;
    canvas.height = imageElement.height;

    ctx.drawImage(imageElement, 0, 0);

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imageData.data;
    
    for (let i = 0; i < data.length; i += 4) {
      const avg = (data[i] + data[i + 1] + data[i + 2]) / 3;
      const val = avg > 128 ? 255 : 0; 
      data[i] = data[i + 1] = data[i + 2] = val;
    }
    
    ctx.putImageData(imageData, 0, 0);
    return canvas.toDataURL('image/png');
  };

  const processOCR = async () => {
    if (!file || !imagePreview) return;
    setIsProcessing(true);
    setProgress(0);

    try {
      interface TesseractWorker {
        recognize: (src: string) => Promise<{ data: { text: string } }>;
        terminate: () => Promise<void>;
      }
      interface ProgressLog {
        status: string;
        progress: number;
      }
      const { createWorker } = await import('tesseract.js');
      const img = new Image();
      img.src = imagePreview;
      await new Promise<void>(resolve => { img.onload = () => resolve(); });
      
      const processedSrc = preprocessImage(img);

      const worker = (await createWorker(ocrLang, 1, {
        logger: (m: ProgressLog) => {
          if (m.status === 'recognizing text') {
            setProgress(Math.round(m.progress * 100));
          }
        }
      })) as unknown as TesseractWorker;
      
      const { data: { text } } = await worker.recognize(processedSrc);

      const cleanedText = text
        .replace(/[^\x20-\x7E\n\r\t\u00A0-\u00FF\u0100-\u017F\u0180-\u024F]/g, '')
        .replace(/\n\s*\n/g, '\n\n')
        .trim();

      setResult(cleanedText);
      await worker.terminate();
    } catch (error) {
      console.error(error);
      toast.error(t('ui.error_ocr_failed') || 'OCR processing failed');
    } finally {
      setIsProcessing(false);
    }
  };

  const copyToClipboard = () => {
    copy(result);
  };

  if (!file) {
    return <Dropzone onFilesSelected={handleFiles} accept="image/*" lang={lang} />;
  }

  return (
    <div className="space-y-8">
      <canvas ref={canvasRef} className="hidden" />
      
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
        {/* Input/Preview Area */}
        <div className="space-y-6">
          <div className="bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 shadow-inner overflow-hidden flex items-center justify-center min-h-[360px] relative group">
            {imagePreview && (
              <img src={imagePreview} alt="Uploaded document" className="max-w-full max-h-[500px] rounded-lg shadow-sm" />
            )}
            <div className="absolute top-4 right-4 flex gap-2">
              <button 
                type="button"
                onClick={clearFile}
                className="min-w-[40px] min-h-[40px] bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-rose-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg flex items-center justify-center shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                aria-label={t('ui.remove_file')}
              >
                <Trash2 size={18} />
              </button>
            </div>
          </div>

          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 space-y-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-lg flex items-center justify-center">
                  <Languages size={20} />
                </div>
                <div>
                  <h4 className="font-bold text-zinc-900 dark:text-zinc-100 text-sm leading-tight">{t('ui.ocr_lang')}</h4>
                  <p className="text-[10px] text-zinc-500 dark:text-zinc-400 uppercase font-bold tracking-wider mt-0.5">{t('ui.ai_lang_engine')}</p>
                </div>
              </div>
              <select 
                aria-label={t('ui.ocr_lang')}
                value={ocrLang}
                onChange={(e) => setOcrLang(e.target.value)}
                disabled={isProcessing}
                className="bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 cursor-pointer"
              >
                {OCR_LANGS.map(l => (
                  <option key={l.code} value={l.code}>{l.name}</option>
                ))}
              </select>
            </div>

            {!isProcessing ? (
              <div className="pt-2">
                <button 
                  type="button"
                  onClick={processOCR}
                  className="w-full py-3.5 px-6 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-lg font-bold flex items-center justify-center gap-2 hover:bg-zinc-800 dark:hover:bg-white transition-all shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
                >
                  <ScanText size={18} />
                  {t('ui.extract_text')}
                </button>
              </div>
            ) : (
              <div className="space-y-3 pt-2">
                <div className="flex justify-between text-xs font-mono tabular-nums font-bold text-zinc-600 dark:text-zinc-400 uppercase tracking-wider">
                  <span className="flex items-center gap-2">
                    <span className="w-2 h-2 bg-zinc-900 dark:bg-zinc-100 rounded-full animate-ping" />
                    {t('ui.processing_ocr')}
                  </span>
                  <span>{progress}%</span>
                </div>
                <div className="w-full h-2 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-zinc-900 dark:bg-zinc-100 transition-all duration-300"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Result Area */}
        <div className="space-y-6">
          <div className="bg-zinc-950 rounded-xl border border-zinc-800 shadow-xs overflow-hidden min-h-[500px] flex flex-col">
             <div className="flex items-center justify-between p-5 border-b border-zinc-800 bg-zinc-900/50">
                <div className="flex items-center gap-2.5">
                   <div className="w-8 h-8 bg-zinc-800 rounded-lg flex items-center justify-center border border-zinc-700">
                      <ScanText size={16} className="text-zinc-400" />
                   </div>
                   <h4 className="text-white font-bold font-outfit text-base">{t('ui.ai_result')}</h4>
                </div>
                {result && (
                  <button 
                    type="button"
                    onClick={copyToClipboard}
                    className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-white rounded-lg transition-colors flex items-center gap-1.5 font-bold text-xs border border-zinc-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
                  >
                    {copied ? <Check size={16} className="text-emerald-400" /> : <Copy size={16} />}
                    {copied ? t('ui.copied') : t('ui.copy')}
                  </button>
                )}
             </div>

             <div className="flex-1 p-6 relative">
                {result ? (
                  <textarea 
                    value={result}
                    onChange={(e) => setResult(e.target.value)}
                    className="w-full h-full min-h-[420px] bg-transparent border-none text-zinc-200 text-base leading-relaxed focus:outline-none resize-none font-mono selection:bg-zinc-700"
                    placeholder={t('ui.ocr_placeholder')}
                  />
                ) : (
                  <div className="h-full min-h-[420px] flex flex-col items-center justify-center text-center space-y-4">
                    <div className="w-16 h-16 bg-zinc-900 rounded-xl flex items-center justify-center border border-zinc-800 text-zinc-500">
                      <ScanText size={32} />
                    </div>
                    <div className="space-y-1">
                      <p className="text-zinc-400 text-sm font-bold uppercase tracking-wider">{t('ui.ready_for_scan')}</p>
                      <p className="text-zinc-500 text-xs max-w-[240px]">{t('ui.ocr_ready_desc')}</p>
                    </div>
                  </div>
                )}
             </div>
          </div>

          <div className="bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/40 rounded-xl p-5 flex gap-4 items-start">
            <div className="w-10 h-10 bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 rounded-lg flex items-center justify-center shrink-0 border border-emerald-200 dark:border-emerald-700">
              <ShieldCheck size={20} />
            </div>
            <div className="space-y-1">
              <h4 className="font-bold text-zinc-900 dark:text-zinc-100 text-sm">{t('ui.neural_processing')}</h4>
              <p className="text-zinc-600 dark:text-zinc-400 text-xs leading-relaxed">
                {t('ui.ocr_neural_desc')}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default withErrorBoundary(OcrTool);
