import { withErrorBoundary } from '../ui/withErrorBoundary';
import toast from 'react-hot-toast';
import { useState, useEffect } from 'react';
import { Dropzone } from '../ui/Dropzone';
import { FileImage, FileText, X, Plus } from 'lucide-react';
import { useTranslations } from '../../lib/i18n';
import { useDownload } from '../../lib/hooks/useDownload';

interface Props {
  lang?: string;
}

interface ImageItem {
  file: File;
  previewUrl: string;
}

function JpgToPdf({ lang = 'en' }: Props) {
  const t = useTranslations(lang);
  const { download } = useDownload();
  const [images, setImages] = useState<ImageItem[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    return () => {
      images.forEach(img => URL.revokeObjectURL(img.previewUrl));
    };
  }, [images]);

  const handleFiles = (newFiles: File[]) => {
    const items = newFiles.map(f => ({
      file: f,
      previewUrl: URL.createObjectURL(f)
    }));
    setImages(prev => [...prev, ...items]);
  };

  const removeImage = (index: number) => {
    const item = images[index];
    if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl);
    setImages(images.filter((_, i) => i !== index));
  };

  const clearImages = () => {
    images.forEach(img => URL.revokeObjectURL(img.previewUrl));
    setImages([]);
  };

  const convertToPdf = async () => {
    if (images.length === 0) return;
    setIsProcessing(true);

    try {
      const { PDFDocument } = await import('pdf-lib');
      const pdfDoc = await PDFDocument.create();
      
      for (const item of images) {
        const imageBytes = await item.file.arrayBuffer();
        let image;
        
        if (item.file.type === 'image/jpeg' || item.file.type === 'image/jpg') {
          image = await pdfDoc.embedJpg(imageBytes);
        } else if (item.file.type === 'image/png') {
          image = await pdfDoc.embedPng(imageBytes);
        } else {
          continue;
        }

        const page = pdfDoc.addPage([image.width, image.height]);
        page.drawImage(image, {
          x: 0,
          y: 0,
          width: image.width,
          height: image.height,
        });
      }

      const pdfBytes = await pdfDoc.save();
      const blob = new Blob([pdfBytes.buffer] as BlobPart[], { type: 'application/pdf' });
      download(blob, `lumea-images-to-${Date.now()}.pdf`);
    } catch (error) {
      console.error(error);
      toast(t('ui.error_jpg_to_pdf_failed'));
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="space-y-8">
      {images.length === 0 ? (
        <Dropzone onFilesSelected={handleFiles} accept="image/jpeg,image/png" multiple={true} lang={lang} />
      ) : (
        <div className="space-y-6">
          <div className="bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6">
            <h3 className="font-bold text-zinc-900 dark:text-zinc-100 mb-6 flex items-center gap-2 uppercase tracking-wider text-sm">
              <FileImage size={18} />
              {t('ui.images_to_convert')} ({images.length})
            </h3>
            
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {images.map((item, index) => (
                <div key={`${item.file.name}-${index}`} className="relative aspect-square bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-xs overflow-hidden group">
                  <img 
                    src={item.previewUrl} 
                    alt={`${item.file.name} preview`} 
                    className="w-full h-full object-cover" 
                  />
                  <button 
                    type="button"
                    onClick={() => removeImage(index)}
                    className="absolute top-2 right-2 min-w-[40px] min-h-[40px] bg-white/95 dark:bg-zinc-900/95 text-zinc-600 dark:text-zinc-300 rounded-lg flex items-center justify-center hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 dark:hover:text-rose-400 transition-colors shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                    aria-label={`${t('ui.remove_file')} ${item.file.name}`}
                  >
                    <X size={18} />
                  </button>
                  <div className="absolute bottom-0 left-0 right-0 p-2 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-sm border-t border-zinc-200 dark:border-zinc-800">
                    <p className="text-xs font-mono text-zinc-800 dark:text-zinc-200 truncate">{item.file.name}</p>
                  </div>
                </div>
              ))}
              
              <button 
                type="button"
                onClick={() => {
                  const input = document.createElement('input');
                  input.type = 'file';
                  input.accept = 'image/jpeg,image/png';
                  input.multiple = true;
                  input.onchange = (e) => {
                    const newFiles = Array.from((e.target as HTMLInputElement).files || []);
                    handleFiles(newFiles);
                  };
                  input.click();
                }}
                className="aspect-square border-2 border-dashed border-zinc-300 dark:border-zinc-700 rounded-xl flex flex-col items-center justify-center text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
              >
                <Plus size={24} />
                <span className="text-xs font-bold uppercase tracking-wider">{t('ui.add_more')}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button 
              type="button"
              onClick={convertToPdf}
              disabled={isProcessing || images.length === 0}
              className="flex-1 py-3.5 px-6 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-lg font-bold flex items-center justify-center gap-2 hover:bg-zinc-800 dark:hover:bg-white transition-all shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100 disabled:opacity-50"
            >
              {isProcessing ? <div className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin"></div> : <FileText size={18} />}
              {t('ui.convert_to_pdf')}
            </button>
            <button 
              type="button"
              onClick={clearImages}
              className="px-6 py-3.5 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-700 rounded-lg font-bold hover:bg-zinc-50 dark:hover:bg-zinc-700 transition-colors text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100"
            >
              {t('ui.clear')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default withErrorBoundary(JpgToPdf);
