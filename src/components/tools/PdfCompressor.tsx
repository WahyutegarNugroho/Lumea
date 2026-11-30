import { withErrorBoundary } from '../ui/withErrorBoundary';
import toast from 'react-hot-toast';
import { useState } from 'react';
import { Dropzone } from '../ui/Dropzone';
import { Download, ArrowDownCircle, ShieldCheck, Loader2, Check, FileText, RotateCcw } from 'lucide-react';
import { useTranslations } from '../../lib/i18n';
import { useDownload } from '../../lib/hooks/useDownload';
import {
  compressPdfDocument,
  type CompressionLevel,
  type CompressionResult,
} from '../../lib/pdfCompressorHelper';

interface Props {
  lang?: string;
}

interface LevelOption {
  id: CompressionLevel;
  labelKey: string;
  hintKey: string;
}

const COMPRESSION_LEVELS: LevelOption[] = [
  { id: 'low', labelKey: 'ui.low', hintKey: 'ui.low_hint' },
  { id: 'medium', labelKey: 'ui.medium', hintKey: 'ui.medium_hint' },
  { id: 'high', labelKey: 'ui.high', hintKey: 'ui.high_hint' },
];

function PdfCompressor({ lang = 'en' }: Props) {
  const t = useTranslations(lang);
  const { download } = useDownload();
  const [file, setFile] = useState<File | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressMessage, setProgressMessage] = useState('');
  const [compressionLevel, setCompressionLevel] = useState<CompressionLevel>('medium');
  const [result, setResult] = useState<CompressionResult | null>(null);

  const handleFiles = (files: File[]) => {
    setFile(files[0]);
    setResult(null);
    setProgress(0);
    setProgressMessage('');
  };

  const handleKeyDown = (e: React.KeyboardEvent, index: number) => {
    let nextIndex = index;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault();
      nextIndex = (index + 1) % COMPRESSION_LEVELS.length;
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault();
      nextIndex = (index - 1 + COMPRESSION_LEVELS.length) % COMPRESSION_LEVELS.length;
    }
    if (nextIndex !== index) {
      setCompressionLevel(COMPRESSION_LEVELS[nextIndex].id);
      const nextButton = document.getElementById(`comp-level-${COMPRESSION_LEVELS[nextIndex].id}`);
      nextButton?.focus();
    }
  };

  const compressPdf = async () => {
    if (!file) return;
    setIsProcessing(true);
    setProgress(5);
    setProgressMessage('');

    try {
      const compressionResult = await compressPdfDocument(
        file,
        { level: compressionLevel },
        (p) => {
          setProgress(p.percent);
          if (p.message) setProgressMessage(p.message);
        }
      );

      setResult(compressionResult);
      setProgress(100);
      toast.success(t('ui.success'));
    } catch (error) {
      console.error('PDF Compression failed:', error);
      toast.error(t('ui.error_compress_failed'));
    } finally {
      setIsProcessing(false);
    }
  };

  const formatSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  if (!file) {
    return <Dropzone onFilesSelected={handleFiles} accept=".pdf" lang={lang} />;
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-[1fr,360px] gap-6">
        {/* Workspace Display Area (Flattened Single Surface) */}
        <div className="bg-m3-surface-low dark:bg-m3-surface-high border border-m3-outline-variant/30 rounded-3xl p-6 sm:p-8 flex flex-col items-center justify-center relative overflow-hidden min-h-[240px] sm:min-h-[340px]">
          <div className="flex flex-col items-center gap-4 max-w-sm w-full">
            <div className="w-14 h-14 sm:w-16 sm:h-16 bg-m3-primary-container text-m3-on-primary-container rounded-2xl flex items-center justify-center shadow-xs">
              <FileText size={28} className="sm:w-8 sm:h-8" />
            </div>
            
            <div className="text-center w-full">
              <h4 
                title={file.name}
                className="font-bold text-m3-on-surface truncate max-w-[260px] sm:max-w-xs mx-auto text-sm sm:text-base cursor-default"
              >
                {file.name}
              </h4>
              <p className="text-m3-on-surface-variant text-xs tabular-nums mt-1 font-medium">
                {t('ui.original_size')}: {formatSize(file.size)}
              </p>
            </div>
            
            {result && (
              <div className="w-full pt-4 border-t border-m3-outline-variant/30 flex flex-col items-center gap-3">
                <div className="flex items-center gap-1.5 flex-wrap justify-center">
                  <span className="px-3 py-0.5 rounded-full bg-m3-tertiary-container text-m3-on-tertiary-container text-[10px] font-bold uppercase tracking-wider">
                    {t('ui.success')}
                  </span>
                </div>

                {/* Before vs After Visual Comparison Meter */}
                <div className="w-full space-y-2 bg-m3-surface-container/40 dark:bg-m3-surface-container/20 rounded-2xl p-4 border border-m3-outline-variant/20">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-m3-on-surface-variant font-medium">{t('ui.original_size')}</span>
                    <span className="tabular-nums font-semibold text-m3-on-surface">{formatSize(result.originalSize)}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-m3-on-surface-variant font-medium">{t('ui.compressed_size')}</span>
                    <span className="tabular-nums font-bold text-emerald-600 dark:text-emerald-400">{formatSize(result.size)}</span>
                  </div>
                  
                  {/* Visual Proportion Bar */}
                  <div className="w-full h-2 bg-m3-surface-container-highest rounded-full overflow-hidden flex" aria-hidden="true">
                    <div 
                      style={{ width: `${Math.max(6, Math.min(100, Math.round((result.size / result.originalSize) * 100)))}%` }} 
                      className="bg-emerald-500 dark:bg-emerald-400 h-full rounded-full transition-all duration-500 ease-out" 
                    />
                  </div>

                  <div className="flex items-center justify-center text-[11px] pt-0.5">
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      {t('ui.reduced_by')} {Math.round(result.reductionRatio * 100)}%
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Processing Overlay (Non-blurry, high readability) */}
          {isProcessing && (
            <div className="absolute inset-0 bg-m3-surface/95 flex flex-col items-center justify-center gap-3.5 z-10 p-6">
              <Loader2 size={36} className="text-m3-primary animate-spin" />
              <div className="text-center space-y-1.5 max-w-xs">
                <p className="font-bold text-m3-on-surface text-sm sm:text-base">{t('ui.compressing')}</p>
                <p className="text-xs font-semibold text-m3-primary tabular-nums">{progress}% {t('ui.complete')}</p>
                {progressMessage && (
                  <p className="text-xs text-m3-on-surface-variant truncate font-medium">{progressMessage}</p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Controls Area */}
        <div className="space-y-4">
          <div className="bg-m3-surface-container border border-m3-outline-variant/30 rounded-3xl p-6 space-y-5">
            <div className="space-y-1.5">
              <h3 className="text-base sm:text-lg font-bold text-m3-on-surface font-outfit flex items-center gap-2">
                <ArrowDownCircle className="text-m3-primary" size={19} />
                {t('tool.pdf-compressor.title')}
              </h3>
              <p className="text-m3-on-surface-variant text-xs leading-relaxed font-normal">
                {t('ui.pdf_compress_desc')}
              </p>
            </div>

            {/* Compression Options with Arrow Key Navigation */}
            <div className="space-y-2">
              <label 
                id="compression-level-label"
                className="text-xs font-bold uppercase tracking-wider text-m3-on-surface-variant block"
              >
                {t('ui.comp_level')}
              </label>
              
              <div 
                role="radiogroup" 
                aria-labelledby="compression-level-label"
                className="grid grid-cols-1 gap-2"
              >
                {COMPRESSION_LEVELS.map((level, idx) => {
                  const isSelected = compressionLevel === level.id;
                  return (
                    <button
                      type="button"
                      id={`comp-level-${level.id}`}
                      key={level.id}
                      role="radio"
                      aria-checked={isSelected}
                      tabIndex={isSelected ? 0 : -1}
                      onKeyDown={(e) => handleKeyDown(e, idx)}
                      onClick={() => setCompressionLevel(level.id)}
                      className={`min-h-[48px] py-2.5 px-4 rounded-2xl text-sm font-semibold transition-all duration-150 flex items-center justify-between cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary border ${
                        isSelected 
                          ? 'bg-m3-secondary-container text-m3-on-secondary-container border-m3-secondary/40 shadow-xs' 
                          : 'bg-m3-surface-low text-m3-on-surface hover:bg-m3-surface-high border-transparent'
                      }`}
                    >
                      <div className="flex flex-col text-left">
                        <span className="capitalize font-bold text-xs sm:text-sm">{t(level.labelKey)}</span>
                        <span className={`text-xs font-medium ${isSelected ? 'text-m3-on-secondary-container' : 'text-m3-on-surface-variant'}`}>
                          {t(level.hintKey)}
                        </span>
                      </div>
                      {isSelected && <Check size={17} className="text-m3-primary shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="pt-3 border-t border-m3-outline-variant/30 space-y-2.5">
              {!result ? (
                <button 
                  type="button"
                  onClick={compressPdf}
                  disabled={isProcessing}
                  className="w-full min-h-[46px] tool-button-primary py-3 flex items-center justify-center gap-2 text-sm font-bold"
                >
                  {isProcessing ? <Loader2 size={18} className="animate-spin" /> : <ArrowDownCircle size={18} />}
                  {t('ui.compress_now')}
                </button>
              ) : (
                <button 
                  type="button"
                  onClick={() => {
                    const safeName = file.name.toLowerCase().endsWith('.pdf') ? file.name : `${file.name}.pdf`;
                    download(result.blob, `lumea-compressed-${safeName}`);
                  }}
                  className="w-full min-h-[46px] tool-button-tonal py-3 flex items-center justify-center gap-2 text-sm font-bold"
                >
                  <Download size={18} />
                  {t('ui.download')} PDF
                </button>
              )}
              
              <button 
                type="button"
                onClick={() => { setFile(null); setResult(null); setProgress(0); setProgressMessage(''); }}
                className="w-full min-h-[42px] tool-button-secondary py-2 flex items-center justify-center gap-2 text-xs font-semibold"
              >
                <RotateCcw size={14} />
                {t('ui.change_file')}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 px-3 text-m3-on-surface-variant">
            <ShieldCheck size={16} className="text-m3-tertiary shrink-0" />
            <span className="text-xs font-semibold">{t('ui.client_side')}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default withErrorBoundary(PdfCompressor);
