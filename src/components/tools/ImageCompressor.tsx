import { useState, useEffect } from 'react';
import imageCompression from 'browser-image-compression';
import { Dropzone } from '../ui/Dropzone';
import { Download, Shrink, FileImage, Loader2, X } from 'lucide-react';
import { useTranslations } from '../../lib/i18n';
import toast from 'react-hot-toast';
import { withErrorBoundary } from '../ui/withErrorBoundary';
import { useDownload } from '../../lib/hooks/useDownload';

interface Props {
  lang?: string;
}

interface CompressedFile {
  file: File;
  originalSize: number;
  compressedSize: number;
  url: string;
  previewUrl: string;
  status: 'pending' | 'processing' | 'completed' | 'error';
}

function ImageCompressor({ lang = 'en' }: Props) {
  const t = useTranslations(lang);
  const { download } = useDownload();
  const [files, setFiles] = useState<CompressedFile[]>([]);
  const [quality, setQuality] = useState(0.8);
  const [isProcessingAll, setIsProcessingAll] = useState(false);

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      files.forEach(f => {
        if (f.previewUrl) URL.revokeObjectURL(f.previewUrl);
        if (f.url) URL.revokeObjectURL(f.url);
      });
    };
  }, [files]);

  const handleFiles = (newFiles: File[]) => {
    const formatted = newFiles.map(f => ({
      file: f,
      originalSize: f.size,
      compressedSize: 0,
      url: '',
      previewUrl: URL.createObjectURL(f),
      status: 'pending' as const
    }));
    setFiles(prev => [...prev, ...formatted]);
  };

  const removeFile = (index: number) => {
    const item = files[index];
    if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    if (item.url) URL.revokeObjectURL(item.url);
    setFiles(prev => prev.filter((_, i) => i !== index));
  };

  const clearFiles = () => {
    files.forEach(f => {
      if (f.previewUrl) URL.revokeObjectURL(f.previewUrl);
      if (f.url) URL.revokeObjectURL(f.url);
    });
    setFiles([]);
  };

  const compressAll = async () => {
    setIsProcessingAll(true);
    let successCount = 0;
    
    const updatedFiles = [...files];
    const processingToast = toast.loading(t('ui.compressing') || "Compressing images...");
    
    for (let i = 0; i < updatedFiles.length; i++) {
      if (updatedFiles[i].status === 'completed') continue;
      
      try {
        updatedFiles[i].status = 'processing';
        setFiles([...updatedFiles]);

        const options = {
          maxSizeMB: 1,
          maxWidthOrHeight: 1920,
          useWebWorker: true,
          initialQuality: quality
        };

        const compressedFile = await imageCompression(updatedFiles[i].file, options);
        
        updatedFiles[i].compressedSize = compressedFile.size;
        updatedFiles[i].url = URL.createObjectURL(compressedFile);
        updatedFiles[i].status = 'completed';
        setFiles([...updatedFiles]);
        successCount++;
      } catch (error) {
        console.error(error);
        updatedFiles[i].status = 'error';
        setFiles([...updatedFiles]);
      }
    }
    
    setIsProcessingAll(false);
    
    if (successCount > 0) {
      const msg = successCount === 1
        ? (t('ui.image_compressed') || "Image compressed")
        : `${successCount} ${t('ui.images_compressed') || "images compressed"}`;
      toast.success(msg, { id: processingToast });
    } else {
      toast.error(t('ui.error_compress_failed') || "Compression failed", { id: processingToast });
    }
  };

  return (
    <div className="space-y-8">
      {files.length === 0 ? (
        <Dropzone onFilesSelected={handleFiles} accept="image/*" multiple={true} lang={lang} />
      ) : (
        <div className="space-y-6">
          <div className="bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6">
            <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
              <h3 className="font-bold text-zinc-900 dark:text-zinc-50 flex items-center gap-2 uppercase tracking-wider text-sm">
                <FileImage size={18} />
                {t('tool.compressor.title')} ({files.length})
              </h3>
              <div className="flex items-center gap-3">
                <label htmlFor="img-quality" className="text-xs font-bold text-zinc-600 dark:text-zinc-400 uppercase tracking-wider">
                  {t('ui.settings')}
                </label>
                <input 
                  id="img-quality"
                  type="range" 
                  min="0.1" 
                  max="1" 
                  step="0.1" 
                  value={quality}
                  onChange={(e) => setQuality(parseFloat(e.target.value))}
                  className="accent-zinc-900 dark:accent-zinc-100 w-28 cursor-pointer"
                />
                <span className="text-xs font-mono tabular-nums font-bold text-zinc-900 dark:text-zinc-100 w-10 text-right">
                  {Math.round(quality * 100)}%
                </span>
              </div>
            </div>

            <div className="space-y-3">
              {files.map((item, index) => (
                <div key={`${item.file.name}-${index}`} className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 flex items-center gap-4">
                  <div className="w-12 h-12 bg-zinc-50 dark:bg-zinc-950 rounded-lg overflow-hidden flex-shrink-0 border border-zinc-100 dark:border-zinc-800">
                    <img src={item.previewUrl} className="w-full h-full object-cover" alt={`${item.file.name} preview`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate">{item.file.name}</div>
                    <div className="text-[11px] font-mono tabular-nums text-zinc-600 dark:text-zinc-400">
                      {(item.originalSize / 1024).toFixed(1)} KB 
                      {item.compressedSize > 0 && ` → ${(item.compressedSize / 1024).toFixed(1)} KB`}
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-2">
                    {item.status === 'processing' && <Loader2 size={18} className="animate-spin text-zinc-500 dark:text-zinc-400" />}
                    {item.status === 'completed' && (
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded">
                          -{Math.round((1 - item.compressedSize / item.originalSize) * 100)}%
                        </span>
                        <button 
                          type="button"
                          onClick={() => {
                            download(item.url, `compressed-${item.file.name}`);
                            toast.success("Download started");
                          }}
                          className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
                          aria-label={`${t('ui.download')} ${item.file.name}`}
                        >
                          <Download size={18} />
                        </button>
                      </div>
                    )}
                    <button 
                      type="button"
                      onClick={() => removeFile(index)} 
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-zinc-400 dark:text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500" 
                      aria-label={`${t('ui.remove_file')} ${item.file.name}`}
                    >
                      <X size={18} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <button 
              type="button"
              onClick={compressAll}
              disabled={isProcessingAll || files.every(f => f.status === 'completed')}
              className="flex-1 py-3.5 px-6 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-lg font-bold flex items-center justify-center gap-2 hover:bg-zinc-800 dark:hover:bg-white transition-all shadow-xs disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
            >
              {isProcessingAll ? <Loader2 size={18} className="animate-spin" /> : <Shrink size={18} />}
              {t('tool.compressor.title')}
            </button>
            <button 
              type="button"
              onClick={clearFiles}
              className="px-6 py-3.5 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 rounded-lg font-bold hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-all disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
            >
              {t('ui.clear')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default withErrorBoundary(ImageCompressor);
