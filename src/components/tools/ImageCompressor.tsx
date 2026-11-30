import { useState, useEffect, useRef, useCallback } from 'react';
import imageCompression from 'browser-image-compression';
import { Dropzone } from '../ui/Dropzone';
import { PrivacyShieldCard } from '../ui/PrivacyShieldCard';
import {
  Download,
  Shrink,
  FileImage,
  Loader2,
  X,
  Plus,
  Archive,
  AlertCircle,
  RotateCcw,
} from 'lucide-react';
import { useTranslations } from '../../lib/i18n';
import toast from 'react-hot-toast';
import { withErrorBoundary } from '../ui/withErrorBoundary';
import { useDownload } from '../../lib/hooks/useDownload';
import { zipSync } from 'fflate';

interface Props {
  lang?: string;
}

interface CompressedFile {
  id: string;
  file: File;
  originalSize: number;
  compressedSize: number;
  compressedBlob: Blob | null;
  url: string;
  previewUrl: string;
  status: 'pending' | 'processing' | 'completed' | 'error';
}

type MaxDimensionOption = 0 | 1920 | 1280;

const MAX_DIMENSION_OPTIONS: MaxDimensionOption[] = [0, 1920, 1280];

const FALLBACKS: Record<'en' | 'id' | 'es', Record<string, string>> = {
  en: {
    'ui.error_image_compress_failed': 'Failed to compress image. Please try another JPG, PNG, or WebP file.',
    'ui.image_quality_label': 'Compression Quality',
    'ui.image_max_dimension': 'Max Resolution',
    'ui.keep_original_res': 'Original',
    'ui.add_more_images': 'Add More Images',
    'ui.total_saved': 'Total Saved',
    'ui.compress_privacy_desc': 'Your photos stay on your device. Image compression runs 100% locally in your browser using Web Workers.',
    'ui.download_started': 'Download started',
    'ui.compress_status_failed': 'Failed',
  },
  id: {
    'ui.error_image_compress_failed': 'Gagal mengompres gambar. Silakan coba file JPG, PNG, atau WebP lain.',
    'ui.image_quality_label': 'Kualitas Kompresi',
    'ui.image_max_dimension': 'Resolusi Maksimal',
    'ui.keep_original_res': 'Asli',
    'ui.add_more_images': 'Tambah Gambar',
    'ui.total_saved': 'Total Dihemat',
    'ui.compress_privacy_desc': 'Foto Anda tetap berada di perangkat Anda. Kompresi gambar berjalan 100% lokal di browser menggunakan Web Workers.',
    'ui.download_started': 'Unduhan dimulai',
    'ui.compress_status_failed': 'Gagal',
  },
  es: {
    'ui.error_image_compress_failed': 'Error al comprimir la imagen. Pruebe con otro archivo JPG, PNG o WebP.',
    'ui.image_quality_label': 'Calidad de Compresión',
    'ui.image_max_dimension': 'Resolución Máxima',
    'ui.keep_original_res': 'Original',
    'ui.add_more_images': 'Añadir Imágenes',
    'ui.total_saved': 'Total Ahorrado',
    'ui.compress_privacy_desc': 'Sus fotos permanecen en su dispositivo. La compresión se ejecuta 100% localmente en su navegador con Web Workers.',
    'ui.download_started': 'Descarga iniciada',
    'ui.compress_status_failed': 'Error',
  },
};

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function ImageCompressor({ lang = 'en' }: Props) {
  const rawT = useTranslations(lang);
  const safeLang = (['en', 'id', 'es'].includes(lang) ? lang : 'en') as 'en' | 'id' | 'es';
  const t = useCallback(
    (key: string): string => {
      const val = rawT(key);
      if (!val || val === key || val.startsWith('ui.') || val.startsWith('tool.')) {
        return FALLBACKS[safeLang]?.[key] || FALLBACKS.en[key] || key;
      }
      return val;
    },
    [rawT, safeLang]
  );
  const { download } = useDownload();
  const [files, setFiles] = useState<CompressedFile[]>([]);
  const [quality, setQuality] = useState<number>(0.8);
  const [maxDimension, setMaxDimension] = useState<MaxDimensionOption>(1920);
  const [isProcessingAll, setIsProcessingAll] = useState<boolean>(false);
  const [isZipping, setIsZipping] = useState<boolean>(false);

  const activeUrlsRef = useRef<Set<string>>(new Set());
  const addInputRef = useRef<HTMLInputElement | null>(null);

  const trackUrl = useCallback((url: string): string => {
    if (url) activeUrlsRef.current.add(url);
    return url;
  }, []);

  const revokeUrl = useCallback((url: string) => {
    if (!url) return;
    URL.revokeObjectURL(url);
    activeUrlsRef.current.delete(url);
  }, []);

  // Revoke only remaining active object URLs when unmounting
  useEffect(() => {
    const urls = activeUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  const handleFiles = (newFiles: File[]) => {
    if (!newFiles.length) return;
    const formatted: CompressedFile[] = newFiles.map((f, idx) => ({
      id: `${f.name}-${f.size}-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
      file: f,
      originalSize: f.size,
      compressedSize: 0,
      compressedBlob: null,
      url: '',
      previewUrl: trackUrl(URL.createObjectURL(f)),
      status: 'pending',
    }));
    setFiles((prev) => [...prev, ...formatted]);
  };

  const handleAddInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files || []);
    if (selected.length > 0) {
      handleFiles(selected);
    }
    e.target.value = '';
  };

  const resetCompletedStatuses = useCallback(() => {
    setFiles((prev) =>
      prev.map((item) => {
        if (item.status === 'processing') return item;
        if (item.url) revokeUrl(item.url);
        return {
          ...item,
          compressedSize: 0,
          compressedBlob: null,
          url: '',
          status: 'pending',
        };
      })
    );
  }, [revokeUrl]);

  const handleQualityChange = (newQuality: number) => {
    setQuality(newQuality);
    resetCompletedStatuses();
  };

  const handleDimensionChange = (dim: MaxDimensionOption) => {
    setMaxDimension(dim);
    resetCompletedStatuses();
  };

  const removeFile = (id: string) => {
    setFiles((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) {
        revokeUrl(target.previewUrl);
        revokeUrl(target.url);
      }
      return prev.filter((item) => item.id !== id);
    });
  };

  const clearFiles = () => {
    files.forEach((f) => {
      revokeUrl(f.previewUrl);
      revokeUrl(f.url);
    });
    setFiles([]);
  };

  const compressAll = async () => {
    if (isProcessingAll) return;
    setIsProcessingAll(true);
    let successCount = 0;

    const updatedFiles = [...files];
    const processingToast = toast.loading(t('ui.compressing'));

    for (let i = 0; i < updatedFiles.length; i++) {
      if (updatedFiles[i].status === 'completed') continue;

      try {
        updatedFiles[i] = { ...updatedFiles[i], status: 'processing' };
        setFiles([...updatedFiles]);

        const options = {
          maxSizeMB: maxDimension > 0 ? 2 : 10,
          ...(maxDimension > 0 ? { maxWidthOrHeight: maxDimension } : {}),
          useWebWorker: true,
          initialQuality: quality,
        };

        const compressedBlob = await imageCompression(updatedFiles[i].file, options);
        if (updatedFiles[i].url) revokeUrl(updatedFiles[i].url);

        updatedFiles[i] = {
          ...updatedFiles[i],
          compressedSize: compressedBlob.size,
          compressedBlob,
          url: trackUrl(URL.createObjectURL(compressedBlob)),
          status: 'completed',
        };
        setFiles([...updatedFiles]);
        successCount++;
      } catch (error) {
        console.error(error);
        updatedFiles[i] = { ...updatedFiles[i], status: 'error' };
        setFiles([...updatedFiles]);
      }
    }

    setIsProcessingAll(false);

    if (successCount > 0) {
      const msg =
        successCount === 1
          ? t('ui.image_compressed')
          : `${successCount} ${t('ui.images_compressed')}`;
      toast.success(msg, { id: processingToast });
    } else {
      toast.error(t('ui.error_image_compress_failed'), { id: processingToast });
    }
  };

  const downloadAllZip = async () => {
    const completed = files.filter((f) => f.status === 'completed' && f.compressedBlob);
    if (completed.length === 0 || isZipping) return;

    setIsZipping(true);
    try {
      const zipEntries: Record<string, Uint8Array> = {};
      const usedNames = new Set<string>();

      for (const item of completed) {
        let candidate = `compressed-${item.file.name}`;
        let counter = 1;
        while (usedNames.has(candidate)) {
          const dotIdx = item.file.name.lastIndexOf('.');
          const base = dotIdx > 0 ? item.file.name.slice(0, dotIdx) : item.file.name;
          const ext = dotIdx > 0 ? item.file.name.slice(dotIdx) : '';
          candidate = `compressed-${base}-${counter}${ext}`;
          counter++;
        }
        usedNames.add(candidate);
        const buf = await item.compressedBlob!.arrayBuffer();
        zipEntries[candidate] = new Uint8Array(buf);
      }

      const zipped = zipSync(zipEntries);
      const zipBlob = new Blob([zipped.buffer as ArrayBuffer], { type: 'application/zip' });
      download(zipBlob, 'compressed-images.zip');
      toast.success(t('ui.download_started'));
    } catch (error) {
      console.error('ZIP creation failed:', error);
      toast.error(t('ui.error_image_compress_failed'));
    } finally {
      setIsZipping(false);
    }
  };

  const completedFiles = files.filter((f) => f.status === 'completed');
  const totalOriginalBytes = completedFiles.reduce((acc, f) => acc + f.originalSize, 0);
  const totalCompressedBytes = completedFiles.reduce((acc, f) => acc + f.compressedSize, 0);
  const totalSavedBytes = totalOriginalBytes - totalCompressedBytes;
  const totalSavedPercent =
    totalOriginalBytes > 0 ? Math.round((totalSavedBytes / totalOriginalBytes) * 100) : 0;

  const hasPendingOrError = files.some((f) => f.status === 'pending' || f.status === 'error');

  if (files.length === 0) {
    return (
      <div className="space-y-6">
        <Dropzone
          onFilesSelected={handleFiles}
          accept="image/jpeg,image/png,image/webp"
          multiple={true}
          lang={lang}
        />
        <PrivacyShieldCard t={t} descKey="ui.compress_privacy_desc" decorIcon={Shrink} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Hidden input for adding additional images */}
      <input
        ref={addInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        onChange={handleAddInputChange}
        className="sr-only"
        aria-label={t('ui.add_more_images')}
      />

      {/* Top Workbench Header & Compression Controls */}
      <div className="bg-m3-surface-container rounded-[28px] p-4 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-m3-outline-variant/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-m3-primary-container flex items-center justify-center shrink-0 text-m3-on-primary-container">
              <FileImage size={20} />
            </div>
            <div>
              <h3 className="font-bold text-m3-on-surface text-sm sm:text-base tabular-nums">
                {t('tool.compressor.title')} ({files.length})
              </h3>
              <p className="text-xs text-m3-on-surface-variant">JPG · PNG · WebP</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => addInputRef.current?.click()}
              disabled={isProcessingAll}
              className="tool-button-tonal min-h-[44px] px-4 py-2 text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <Plus size={15} />
              <span>{t('ui.add_more_images')}</span>
            </button>
            <button
              type="button"
              onClick={clearFiles}
              disabled={isProcessingAll}
              className="tool-button-secondary min-h-[44px] px-4 py-2 text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <RotateCcw size={14} />
              <span>{t('ui.clear')}</span>
            </button>
          </div>
        </div>

        {/* Compression Settings Bar */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Quality Slider */}
          <div className="bg-m3-surface-low rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label
              htmlFor="img-quality"
              className="text-xs font-bold text-m3-on-surface uppercase tracking-wider shrink-0"
            >
              {t('ui.image_quality_label')}
            </label>
            <div className="flex items-center gap-3 flex-1 sm:justify-end">
              <input
                id="img-quality"
                type="range"
                min="0.1"
                max="1"
                step="0.05"
                value={quality}
                onChange={(e) => handleQualityChange(parseFloat(e.target.value))}
                disabled={isProcessingAll}
                aria-valuetext={`${Math.round(quality * 100)}%`}
                className="accent-m3-primary w-full sm:w-36 h-8 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary rounded-lg"
              />
              <span className="text-xs font-mono tabular-nums font-bold text-m3-on-primary-container bg-m3-primary-container px-2.5 py-1 rounded-full min-w-[52px] text-center">
                {Math.round(quality * 100)}%
              </span>
            </div>
          </div>

          {/* Max Resolution Options */}
          <div className="bg-m3-surface-low rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span
              id="max-res-label"
              className="text-xs font-bold text-m3-on-surface uppercase tracking-wider shrink-0"
            >
              {t('ui.image_max_dimension')}
            </span>
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-labelledby="max-res-label"
            >
              {MAX_DIMENSION_OPTIONS.map((dim) => {
                const isSelected = maxDimension === dim;
                return (
                  <button
                    key={dim}
                    type="button"
                    onClick={() => handleDimensionChange(dim)}
                    disabled={isProcessingAll}
                    aria-pressed={isSelected}
                    className={`min-h-[36px] px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
                      isSelected
                        ? 'bg-m3-primary text-m3-on-primary'
                        : 'bg-m3-surface-high text-m3-on-surface-variant hover:text-m3-on-surface'
                    }`}
                  >
                    {dim === 0 ? t('ui.keep_original_res') : `${dim}px`}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* File Queue List */}
        <div className="space-y-3">
          {files.map((item) => {
            const deltaPercent =
              item.originalSize > 0
                ? Math.round((1 - item.compressedSize / item.originalSize) * 100)
                : 0;
            const badgeText = deltaPercent >= 0 ? `-${deltaPercent}%` : `+${Math.abs(deltaPercent)}%`;

            return (
              <div
                key={item.id}
                className="bg-m3-surface-low rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4"
              >
                {/* File Identity & Size Info */}
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-12 h-12 bg-m3-surface-high rounded-xl overflow-hidden shrink-0">
                    <img
                      src={item.previewUrl}
                      className="w-full h-full object-cover"
                      alt={item.file.name}
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-m3-on-surface truncate" title={item.file.name}>
                      {item.file.name}
                    </p>
                    <p className="text-xs font-mono tabular-nums text-m3-on-surface-variant mt-0.5">
                      {formatFileSize(item.originalSize)}
                      {item.compressedSize > 0 && ` → ${formatFileSize(item.compressedSize)}`}
                    </p>
                  </div>
                </div>

                {/* Row Status & Touch-Friendly Actions */}
                <div className="flex items-center justify-end gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-m3-outline-variant/30">
                  {item.status === 'processing' && (
                    <div
                      role="status"
                      aria-live="polite"
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-m3-surface-high text-m3-primary text-xs font-semibold"
                    >
                      <Loader2 size={15} className="animate-spin" />
                      <span>{t('ui.compressing')}</span>
                    </div>
                  )}

                  {item.status === 'error' && (
                    <div
                      role="status"
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-m3-error-container text-m3-on-error-container text-xs font-semibold"
                    >
                      <AlertCircle size={14} />
                      <span>{t('ui.compress_status_failed')}</span>
                    </div>
                  )}

                  {item.status === 'completed' && (
                    <>
                      <span
                        className={`text-xs font-mono tabular-nums font-bold px-2.5 py-1 rounded-full ${
                          deltaPercent > 0
                            ? 'text-m3-on-tertiary-container bg-m3-tertiary-container'
                            : 'text-m3-on-surface-variant bg-m3-surface-high'
                        }`}
                      >
                        {badgeText}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          download(item.url, `compressed-${item.file.name}`);
                          toast.success(t('ui.download_started'));
                        }}
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-m3-primary-container text-m3-on-primary-container hover:bg-m3-primary hover:text-m3-on-primary transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                        aria-label={`${t('ui.download')} ${item.file.name}`}
                        title={`${t('ui.download')} ${item.file.name}`}
                      >
                        <Download size={18} />
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => removeFile(item.id)}
                    disabled={isProcessingAll && item.status === 'processing'}
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-m3-on-surface-variant hover:text-m3-error hover:bg-m3-error-container/50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-error disabled:opacity-40"
                    aria-label={`${t('ui.remove_file')} ${item.file.name}`}
                    title={`${t('ui.remove_file')} ${item.file.name}`}
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Summary Savings Banner */}
        {completedFiles.length > 0 && (
          <div className="p-4 rounded-2xl bg-m3-surface-low flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="font-bold text-m3-on-surface uppercase tracking-wider">
              {t('ui.total_saved')}
            </span>
            <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
              <span className="text-m3-on-surface-variant">
                {formatFileSize(totalOriginalBytes)} → {formatFileSize(totalCompressedBytes)}
              </span>
              {totalSavedBytes > 0 && (
                <span className="px-2.5 py-1 rounded-full bg-m3-tertiary-container text-m3-on-tertiary-container font-bold">
                  -{formatFileSize(totalSavedBytes)} (-{totalSavedPercent}%)
                </span>
              )}
            </div>
          </div>
        )}

        {/* Primary & Batch Actions Footer */}
        <div className="flex flex-col sm:flex-row gap-3 pt-1">
          <button
            type="button"
            onClick={compressAll}
            disabled={isProcessingAll || !hasPendingOrError}
            className="tool-button-primary flex-1 min-h-[48px] py-3 px-6 flex items-center justify-center gap-2 text-sm"
          >
            {isProcessingAll ? <Loader2 size={18} className="animate-spin" /> : <Shrink size={18} />}
            <span>{isProcessingAll ? t('ui.compressing') : t('tool.compressor.title')}</span>
          </button>

          {completedFiles.length > 1 && (
            <button
              type="button"
              onClick={downloadAllZip}
              disabled={isZipping || isProcessingAll}
              className="tool-button-tonal min-h-[48px] px-6 py-3 flex items-center justify-center gap-2 text-sm"
            >
              {isZipping ? <Loader2 size={18} className="animate-spin" /> : <Archive size={18} />}
              <span>{t('ui.download_all_zip')}</span>
            </button>
          )}
        </div>
      </div>

      <PrivacyShieldCard t={t} descKey="ui.compress_privacy_desc" decorIcon={Shrink} />
    </div>
  );
}

export default withErrorBoundary(ImageCompressor);
