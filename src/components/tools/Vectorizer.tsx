import { withErrorBoundary } from '../ui/withErrorBoundary';
import toast from 'react-hot-toast';
import { useState, useEffect } from 'react';
// @ts-expect-error -- imagetracerjs has no TS types
import ImageTracer from 'imagetracerjs';
import { Dropzone } from '../ui/Dropzone';
import { Download, Zap, Palette, Loader2 } from 'lucide-react';
import { useTranslations } from '../../lib/i18n';
import { useDownload } from '../../lib/hooks/useDownload';
import DOMPurify from 'dompurify';

interface Props {
  lang?: string;
}

const PRESETS = [
  { id: 'default', name: 'ui.vector_preset_default', colors: 16, blur: 0 },
  { id: 'logo', name: 'ui.vector_preset_logo', colors: 4, blur: 0, lt_desc: 'ui.vector_logo_desc' },
  { id: 'photo', name: 'ui.vector_preset_photo', colors: 64, blur: 1, lt_desc: 'ui.vector_photo_desc' },
  { id: 'bw', name: 'ui.vector_preset_bw', colors: 2, blur: 0, lt_desc: 'ui.vector_bw_desc' },
];

function Vectorizer({ lang = 'en' }: Props) {
  const t = useTranslations(lang);
  const { download } = useDownload();
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [preset, setPreset] = useState(PRESETS[0]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [resultSvg, setResultSvg] = useState<string | null>(null);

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
    setResultSvg(null);
  };

  const clearState = () => {
    setFile(null);
    setResultSvg(null);
  };

  const vectorize = async () => {
    if (!file) return;
    setIsProcessing(true);

    const url = URL.createObjectURL(file);
    try {
      ImageTracer.imageToSVG(url, (svgString: string) => {
        setResultSvg(svgString);
        URL.revokeObjectURL(url);
        setIsProcessing(false);
      }, {
        numberofcolors: preset.colors,
        blurradius: preset.blur,
        pal: preset.id === 'bw' ? [{r:0,g:0,b:0,a:255}, {r:255,g:255,b:255,a:255}] : undefined
      });
    } catch (error) {
      console.error(error);
      URL.revokeObjectURL(url);
      toast.error(t('ui.error_vector_failed') || 'Vectorization failed');
      setIsProcessing(false);
    }
  };

  const downloadSvg = () => {
    if (!resultSvg || !file) return;
    const blob = new Blob([resultSvg], { type: 'image/svg+xml' });
    download(blob, `vector-${file.name.split('.')[0]}.svg`);
  };

  if (!file) {
    return <Dropzone onFilesSelected={handleFiles} accept="image/*" lang={lang} />;
  }

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 flex items-center justify-center min-h-[400px] relative overflow-hidden shadow-inner">
          {!resultSvg ? (
            previewUrl && (
              <img src={previewUrl} className="max-h-[480px] w-auto shadow-sm rounded-lg" alt="Original preview" />
            )
          ) : (
            <div className="w-full h-full flex items-center justify-center" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(resultSvg) }} />
          )}
        </div>

        <div className="space-y-6">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 shadow-xs space-y-4">
            <h3 className="font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2 text-sm uppercase tracking-wider">
              <Palette size={18} />
              {t('ui.settings')}
            </h3>
            
            <div className="space-y-2">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPreset(p)}
                  aria-pressed={preset.id === p.id}
                  className={`w-full p-3.5 rounded-lg text-left transition-colors border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 ${
                    preset.id === p.id 
                      ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-zinc-900 dark:border-zinc-100 shadow-xs' 
                      : 'bg-zinc-50 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-700'
                  }`}
                >
                  <div className="font-bold text-sm">{t(p.name)}</div>
                  <div className={`text-xs mt-0.5 ${preset.id === p.id ? 'text-zinc-300 dark:text-zinc-600' : 'text-zinc-500 dark:text-zinc-400'}`}>
                    {p.colors} {t('ui.colors')} • {p.blur > 0 ? t('ui.smooth') : t('ui.sharp')}
                  </div>
                </button>
              ))}
            </div>

            <div className="pt-2 space-y-2.5">
              <button 
                type="button"
                onClick={vectorize}
                disabled={isProcessing}
                className="w-full py-3.5 px-6 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-lg font-bold flex items-center justify-center gap-2 hover:bg-zinc-800 dark:hover:bg-white transition-all shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 disabled:opacity-50"
              >
                {isProcessing ? <Loader2 size={18} className="animate-spin" /> : <Zap size={18} />}
                {t('tool.vectorizer.title')}
              </button>
              
              {resultSvg && (
                <button 
                  type="button"
                  onClick={downloadSvg}
                  className="w-full py-3.5 px-6 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold flex items-center justify-center gap-2 transition-colors shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  <Download size={18} />
                  {t('ui.download')} SVG
                </button>
              )}

              <button 
                type="button"
                onClick={clearState}
                className="w-full py-3 px-6 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-700 rounded-lg font-bold hover:bg-zinc-50 dark:hover:bg-zinc-700 transition-colors text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
              >
                {t('ui.clear')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default withErrorBoundary(Vectorizer);
