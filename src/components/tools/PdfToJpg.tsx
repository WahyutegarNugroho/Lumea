import { withErrorBoundary } from '../ui/withErrorBoundary';
import toast from 'react-hot-toast';
import { useState } from 'react';
import { Dropzone } from '../ui/Dropzone';
import { FileImage, FileText, Layers, ShieldCheck, Loader2 } from 'lucide-react';
import { useTranslations } from '../../lib/i18n';
import { useDownload } from '../../lib/hooks/useDownload';
import { loadPdfjs, renderPageToDataUrl } from '../../lib/pdfUtils';

interface Props {
  lang?: string;
}

function PdfToJpg({ lang = 'en' }: Props) {
  const t = useTranslations(lang);
  const { download } = useDownload();
  const [file, setFile] = useState<File | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  
  const handleFiles = (files: File[]) => {
    setFile(files[0]);
  };

  const convertToJpg = async () => {
    if (!file) return;
    setIsProcessing(true);

    try {
      const pdfjsLib = await loadPdfjs();

      const arrayBuffer = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      const totalPages = pdf.numPages;
      setProgress({ current: 0, total: totalPages });

      for (let i = 1; i <= totalPages; i++) {
        const page = await pdf.getPage(i);
        const dataUrl = await renderPageToDataUrl(page, 2.0, { type: 'image/jpeg', quality: 0.9 });

        download(dataUrl, `lumea-page-${i}-${file.name.replace('.pdf', '')}.jpg`);

        setProgress(prev => ({ ...prev, current: i }));
      }
    } catch (error) {
      console.error(error);
      toast(t('ui.error_conversion_failed') || 'Conversion failed');
    } finally {
      setIsProcessing(false);
    }
  };

  if (!file) {
    return <Dropzone onFilesSelected={handleFiles} accept="application/pdf" lang={lang} />;
  }

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
        {/* File Card */}
        <div className="bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl p-8 text-center flex flex-col items-center justify-center space-y-6 shadow-xs">
          <div className="w-20 h-20 bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 rounded-xl flex items-center justify-center border border-zinc-200 dark:border-zinc-800">
            <FileText size={40} />
          </div>
          
          <div>
            <h3 className="text-xl font-bold text-zinc-900 dark:text-zinc-100 font-outfit truncate max-w-xs">{file.name}</h3>
            <p className="text-sm font-mono tabular-nums text-zinc-600 dark:text-zinc-400 font-medium mt-1">
              {(file.size / 1024 / 1024).toFixed(2)} MB • {t('ui.ready_to_convert')}
            </p>
          </div>

          {!isProcessing ? (
            <div className="w-full pt-2 space-y-3">
              <button 
                type="button"
                onClick={convertToJpg}
                className="w-full py-3.5 px-6 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-lg font-bold flex items-center justify-center gap-2 hover:bg-zinc-800 dark:hover:bg-white transition-all shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
              >
                <Layers size={18} />
                {t('ui.convert_to_jpg')}
              </button>
              <button 
                type="button"
                onClick={() => setFile(null)}
                className="w-full py-3 px-6 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-700 rounded-lg font-bold hover:bg-zinc-50 dark:hover:bg-zinc-700 transition-colors text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
              >
                {t('ui.change_pdf')}
              </button>
            </div>
          ) : (
            <div className="w-full space-y-3 pt-2">
              <div className="flex justify-between text-xs font-mono tabular-nums font-bold text-zinc-600 dark:text-zinc-400 uppercase tracking-wider">
                <span className="flex items-center gap-2">
                  <Loader2 size={14} className="animate-spin text-zinc-900 dark:text-zinc-100" />
                  {t('ui.processing_pages')}
                </span>
                <span>{progress.current} / {progress.total}</span>
              </div>
              <div className="w-full h-2 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-zinc-900 dark:bg-zinc-100 transition-all duration-300 ease-out"
                  style={{ width: `${progress.total > 0 ? (progress.current / progress.total) * 100 : 0}%` }}
                ></div>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 italic">{t('ui.browser_downloading')}</p>
            </div>
          )}
        </div>

        {/* Feature Info */}
        <div className="space-y-6 flex flex-col justify-center">
          <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 shadow-xs space-y-5">
            <div className="flex gap-4 items-start">
              <div className="w-10 h-10 bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 rounded-lg flex items-center justify-center shrink-0 border border-zinc-200 dark:border-zinc-700">
                <FileImage size={20} />
              </div>
              <div className="space-y-1">
                <h4 className="font-bold text-zinc-900 dark:text-zinc-100 text-base">{t('ui.high_quality_conv')}</h4>
                <p className="text-zinc-600 dark:text-zinc-400 text-sm leading-relaxed">
                  {t('ui.high_quality_conv_desc')}
                </p>
              </div>
            </div>

            <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 flex gap-4 items-start">
              <div className="w-10 h-10 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 rounded-lg flex items-center justify-center shrink-0 border border-emerald-200 dark:border-emerald-800/40">
                <ShieldCheck size={20} />
              </div>
              <div className="space-y-1">
                <h4 className="font-bold text-zinc-900 dark:text-zinc-100 text-base">{t('ui.local_secure')}</h4>
                <p className="text-zinc-600 dark:text-zinc-400 text-sm leading-relaxed">
                  {t('ui.pdf_to_jpg_privacy_desc')}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-zinc-900 dark:bg-zinc-900 border border-zinc-800 rounded-xl p-6 text-white relative overflow-hidden shadow-xs">
             <div className="relative z-10 space-y-2">
                <h5 className="text-xs font-bold uppercase tracking-wider text-emerald-400">{t('ui.pro_tip')}</h5>
                <p className="text-sm text-zinc-300 leading-relaxed">
                  {t('ui.pdf_to_jpg_pro_tip')}
                </p>
             </div>
             <Layers className="absolute -bottom-6 -right-6 w-28 h-28 text-white/5 -rotate-12 pointer-events-none" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default withErrorBoundary(PdfToJpg);
