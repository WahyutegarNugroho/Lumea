import { withErrorBoundary } from '../ui/withErrorBoundary';
import { PrivacyShieldCard } from '../ui/PrivacyShieldCard';
import { useState, useRef, useEffect, useCallback } from 'react';
import { Dropzone } from '../ui/Dropzone';
import toast from 'react-hot-toast';
import {
  Crop as CropIcon,
  Loader2,
  Maximize,
  RotateCcw,
  RotateCw,
  Check,
  AlertCircle,
  ImageIcon,
  Undo2,
} from 'lucide-react';
import { useTranslations } from '../../lib/i18n';
import { useDownload } from '../../lib/hooks/useDownload';
import {
  formatResizeBytes,
  resolveOutputFormat,
  type ResizeOutputFormat,
} from '../../lib/imageResizerUtils';
import {
  computeCropDragUpdate,
  computeCropPixelRect,
  fitCenteredCropForAspect,
  getAspectNumericValue,
  nudgeCropBox,
  type CropAspectPreset,
  type CropBoxPercent,
  type CropDragHandle,
} from '../../lib/imageCropperUtils';

interface Props {
  lang?: string;
}

const ASPECT_PRESETS: readonly CropAspectPreset[] = ['free', '1:1', '4:3', '16:9', '9:16', '3:2'];

const FALLBACKS: Record<'en' | 'id' | 'es', Record<string, string>> = {
  en: {
    'tool.cropper.title': 'Image Cropper',
    'ui.aspect_ratio': 'Aspect Ratio',
    'ui.free': 'Free',
    'ui.crop_download': 'Crop & Download',
    'ui.cropping_image': 'Cropping...',
    'ui.rotate_left': 'Rotate -90°',
    'ui.rotate_right': 'Rotate +90°',
    'ui.reset_crop': 'Reset Area',
    'ui.choose_different': 'Choose Another',
    'ui.output_format': 'Output Format',
    'ui.output_quality': 'Quality',
    'ui.keep_original': 'Original',
    'ui.original': 'Original',
    'ui.new_dimensions': 'Crop Size',
    'ui.crop_privacy_desc':
      'Your photos stay on your device. Cropping, rotation, and export run 100% locally in your browser.',
    'ui.error_crop_failed': 'Failed to crop and export image.',
  },
  id: {
    'tool.cropper.title': 'Potong Gambar',
    'ui.aspect_ratio': 'Rasio Aspek',
    'ui.free': 'Bebas',
    'ui.crop_download': 'Potong & Unduh',
    'ui.cropping_image': 'Memotong...',
    'ui.rotate_left': 'Putar -90°',
    'ui.rotate_right': 'Putar +90°',
    'ui.reset_crop': 'Reset Area',
    'ui.choose_different': 'Pilih Gambar Lain',
    'ui.output_format': 'Format Keluaran',
    'ui.output_quality': 'Kualitas',
    'ui.keep_original': 'Asli',
    'ui.original': 'Asli',
    'ui.new_dimensions': 'Ukuran Potongan',
    'ui.crop_privacy_desc':
      'Foto Anda tetap di perangkat. Pemotongan, rotasi, dan ekspor berjalan 100% lokal di browser tanpa unggahan server.',
    'ui.error_crop_failed': 'Gagal memotong dan mengekspor gambar.',
  },
  es: {
    'tool.cropper.title': 'Recortar Imagen',
    'ui.aspect_ratio': 'Relación de Aspecto',
    'ui.free': 'Libre',
    'ui.crop_download': 'Recortar y Descargar',
    'ui.cropping_image': 'Recortando...',
    'ui.rotate_left': 'Girar -90°',
    'ui.rotate_right': 'Girar +90°',
    'ui.reset_crop': 'Restablecer',
    'ui.choose_different': 'Elegir Otra',
    'ui.output_format': 'Formato de Salida',
    'ui.output_quality': 'Calidad',
    'ui.keep_original': 'Original',
    'ui.original': 'Original',
    'ui.new_dimensions': 'Tamaño de Recorte',
    'ui.crop_privacy_desc':
      'Sus fotos permanecen en su dispositivo. El recorte, rotación y exportación funcionan 100% localmente en su navegador.',
    'ui.error_crop_failed': 'Error al recortar y exportar la imagen.',
  },
};

function ImageCropper({ lang = 'en' }: Props) {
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
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imgDimensions, setImgDimensions] = useState({ width: 0, height: 0 });
  const [aspectRatio, setAspectRatio] = useState<CropAspectPreset>('free');
  const [crop, setCrop] = useState<CropBoxPercent>({ x: 10, y: 10, width: 80, height: 80 });
  const [outputFormat, setOutputFormat] = useState<ResizeOutputFormat>('original');
  const [quality, setQuality] = useState(92);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [dragType, setDragType] = useState<CropDragHandle | null>(null);
  const moveOffsetRef = useRef({ x: 0, y: 0 });
  const activeUrlRef = useRef<string | null>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);

  const setManagedPreviewUrl = useCallback((nextUrl: string | null) => {
    if (activeUrlRef.current) {
      URL.revokeObjectURL(activeUrlRef.current);
    }
    activeUrlRef.current = nextUrl;
    setPreviewUrl(nextUrl);
  }, []);

  useEffect(() => {
    return () => {
      if (activeUrlRef.current) {
        URL.revokeObjectURL(activeUrlRef.current);
        activeUrlRef.current = null;
      }
      loadedImageRef.current = null;
    };
  }, []);

  const loadWorkingImageUrl = useCallback(
    (objectUrl: string, targetFile: File, presetToApply: CropAspectPreset) => {
      const img = new Image();
      img.onload = () => {
        const w = Math.max(1, img.naturalWidth || img.width);
        const h = Math.max(1, img.naturalHeight || img.height);
        loadedImageRef.current = img;
        setManagedPreviewUrl(objectUrl);
        setFile(targetFile);
        setImgDimensions({ width: w, height: h });
        setCrop(fitCenteredCropForAspect(w / h, presetToApply));
        setErrorMsg(null);
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        const msg = t('ui.error_crop_failed');
        setErrorMsg(msg);
        toast.error(msg);
      };
      img.src = objectUrl;
    },
    [setManagedPreviewUrl, t]
  );

  const handleFiles = (files: File[]) => {
    const selectedFile = files[0];
    if (!selectedFile) return;
    setAspectRatio('free');
    setOutputFormat('original');
    const url = URL.createObjectURL(selectedFile);
    loadWorkingImageUrl(url, selectedFile, 'free');
  };

  const clearState = () => {
    loadedImageRef.current = null;
    setManagedPreviewUrl(null);
    setFile(null);
    setImgDimensions({ width: 0, height: 0 });
    setAspectRatio('free');
    setCrop({ x: 10, y: 10, width: 80, height: 80 });
    setErrorMsg(null);
    setIsProcessing(false);
    setDragType(null);
  };

  const selectAspectPreset = (preset: CropAspectPreset) => {
    setAspectRatio(preset);
    if (!imgDimensions.width || !imgDimensions.height) return;
    const containerAspect =
      containerRef.current && containerRef.current.offsetHeight > 0
        ? containerRef.current.offsetWidth / containerRef.current.offsetHeight
        : imgDimensions.width / imgDimensions.height;
    setCrop(fitCenteredCropForAspect(containerAspect, preset));
  };

  const resetCropArea = () => {
    selectAspectPreset(aspectRatio);
  };

  const rotateWorkingImage = async (degreesClockwise: number) => {
    if (!file || !loadedImageRef.current || isProcessing) return;
    setIsProcessing(true);
    setErrorMsg(null);

    try {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const srcImg = loadedImageRef.current;
      const srcW = srcImg.naturalWidth || srcImg.width;
      const srcH = srcImg.naturalHeight || srcImg.height;

      const canvas = document.createElement('canvas');
      canvas.width = srcH;
      canvas.height = srcW;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable');

      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((degreesClockwise * Math.PI) / 180);
      ctx.drawImage(srcImg, -srcW / 2, -srcH / 2);

      const rotatedBlob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (result) => (result ? resolve(result) : reject(new Error('Rotation failed'))),
          'image/png'
        );
      });

      const rotatedUrl = URL.createObjectURL(rotatedBlob);
      loadWorkingImageUrl(rotatedUrl, file, aspectRatio);
    } catch (error) {
      console.error('Rotation failed:', error);
      const msg = t('ui.error_crop_failed');
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const getPointerPercent = (clientX: number, clientY: number) => {
    if (!containerRef.current) return { x: 0, y: 0 };
    const rect = containerRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
    return {
      x: ((clientX - rect.left) / rect.width) * 100,
      y: ((clientY - rect.top) / rect.height) * 100,
    };
  };

  const startDragging = (type: CropDragHandle, e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const coords = getPointerPercent(e.clientX, e.clientY);
    moveOffsetRef.current = { x: coords.x - crop.x, y: coords.y - crop.y };
    setDragType(type);
  };

  const handlePointerMove = useCallback(
    (e: PointerEvent) => {
      if (!dragType) return;
      if (rafRef.current !== null) return;

      const clientX = e.clientX;
      const clientY = e.clientY;
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        if (!containerRef.current) return;
        const rect = containerRef.current.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;

        const pointerPct = {
          x: ((clientX - rect.left) / rect.width) * 100,
          y: ((clientY - rect.top) / rect.height) * 100,
        };
        const containerAspect = rect.width / rect.height;
        const targetAspect = getAspectNumericValue(aspectRatio);

        setCrop((prev) =>
          computeCropDragUpdate({
            prev,
            dragType,
            pointerPct,
            moveOffsetPct: moveOffsetRef.current,
            targetAspect,
            containerAspect,
          })
        );
      });
    },
    [dragType, aspectRatio]
  );

  const stopDragging = useCallback(() => {
    setDragType(null);
  }, []);

  useEffect(() => {
    if (dragType) {
      window.addEventListener('pointermove', handlePointerMove);
      window.addEventListener('pointerup', stopDragging);
      window.addEventListener('pointercancel', stopDragging);
    }
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', stopDragging);
      window.removeEventListener('pointercancel', stopDragging);
    };
  }, [dragType, handlePointerMove, stopDragging]);

  const handleFrameKeyDown = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 5 : 2;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setCrop((prev) => nudgeCropBox(prev, -step, 0));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setCrop((prev) => nudgeCropBox(prev, step, 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setCrop((prev) => nudgeCropBox(prev, 0, -step));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setCrop((prev) => nudgeCropBox(prev, 0, step));
    }
  };

  const resolvedFormat = resolveOutputFormat(file?.type || 'image/png', outputFormat);
  const cropPixelRect = computeCropPixelRect(
    crop,
    imgDimensions.width || 1,
    imgDimensions.height || 1
  );

  const handleDownload = async () => {
    if (!file || !loadedImageRef.current || isProcessing) return;
    setIsProcessing(true);
    setErrorMsg(null);

    try {
      await new Promise((resolve) => requestAnimationFrame(resolve));

      const srcImg = loadedImageRef.current;
      const { sx, sy, sw, sh } = computeCropPixelRect(
        crop,
        srcImg.naturalWidth || srcImg.width,
        srcImg.naturalHeight || srcImg.height
      );

      const canvas = document.createElement('canvas');
      canvas.width = sw;
      canvas.height = sh;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable');

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(srcImg, sx, sy, sw, sh, 0, 0, sw, sh);

      const exportQuality = resolvedFormat.supportsQuality ? quality / 100 : undefined;
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (result) => (result ? resolve(result) : reject(new Error('Failed to export crop'))),
          resolvedFormat.mime,
          exportQuality
        );
      });

      const baseName = file.name.replace(/\.[^/.]+$/, '') || 'image';
      download(blob, `cropped-${baseName}.${resolvedFormat.ext}`);
    } catch (error) {
      console.error('Crop export failed:', error);
      const msg = t('ui.error_crop_failed');
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsProcessing(false);
    }
  };

  if (!file || !previewUrl) {
    return (
      <div className="space-y-6">
        <Dropzone
          onFilesSelected={handleFiles}
          accept="image/jpeg,image/png,image/webp"
          lang={lang}
        />
        <PrivacyShieldCard t={t} descKey="ui.crop_privacy_desc" decorIcon={CropIcon} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Workbench Bar */}
      <div className="bg-m3-surface-container rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-m3-primary-container flex items-center justify-center shrink-0 text-m3-on-primary-container">
            <ImageIcon size={20} />
          </div>
          <div className="min-w-0">
            <h3 className="font-bold text-m3-on-surface text-sm sm:text-base truncate">
              {file.name}
            </h3>
            <p className="text-xs text-m3-on-surface-variant tabular-nums">
              {formatResizeBytes(file.size)} · {t('ui.original')} {imgDimensions.width} ×{' '}
              {imgDimensions.height} px → {t('ui.new_dimensions')} {cropPixelRect.sw} ×{' '}
              {cropPixelRect.sh} px
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={clearState}
          disabled={isProcessing}
          className="tool-button-secondary min-h-[44px] w-full sm:w-auto px-4 py-2 text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0"
        >
          <RotateCcw size={14} />
          <span>{t('ui.choose_different')}</span>
        </button>
      </div>

      {/* Main Workbench Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 lg:items-start">
        {/* Editor Canvas Stage */}
        <div className="lg:col-span-7 bg-m3-surface-container rounded-2xl p-4 sm:p-5 flex flex-col gap-3">
          <div className="bg-zinc-950 rounded-xl p-3 sm:p-5 flex items-center justify-center relative overflow-hidden min-h-[280px] sm:min-h-[380px] lg:min-h-[460px]">
            <div
              ref={containerRef}
              className="relative inline-block select-none touch-none"
            >
              <img
                src={previewUrl}
                className="max-h-[420px] sm:max-h-[480px] max-w-full w-auto h-auto pointer-events-none opacity-35 select-none block"
                alt={t('ui.original')}
              />

              {/* Bright cropped region masked via clip-path so pixels stay strictly stationary */}
              <img
                src={previewUrl}
                aria-hidden="true"
                className="absolute inset-0 w-full h-full pointer-events-none select-none block"
                style={{
                  clipPath: `inset(${crop.y}% ${Math.max(0, 100 - crop.x - crop.width)}% ${Math.max(0, 100 - crop.y - crop.height)}% ${crop.x}%)`,
                }}
                alt=""
              />

              {/* Crop Frame with Keyboard & Pointer support */}
              <div
                tabIndex={0}
                role="region"
                aria-label={`${t('tool.cropper.title')} (${cropPixelRect.sw} × ${cropPixelRect.sh} px)`}
                onKeyDown={handleFrameKeyDown}
                onPointerDown={(e) => startDragging('move', e)}
                className="absolute border-2 border-white box-border cursor-move touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                style={{
                  left: `${crop.x}%`,
                  top: `${crop.y}%`,
                  width: `${crop.width}%`,
                  height: `${crop.height}%`,
                }}
              >
                {/* Rule of thirds grid */}
                <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 pointer-events-none">
                  <div className="border-r border-white/25 border-b border-white/25" />
                  <div className="border-r border-white/25 border-b border-white/25" />
                  <div className="border-b border-white/25" />
                  <div className="border-r border-white/25 border-b border-white/25" />
                  <div className="border-r border-white/25 border-b border-white/25" />
                  <div className="border-b border-white/25" />
                  <div className="border-r border-white/25" />
                  <div className="border-r border-white/25" />
                  <div />
                </div>

                {/* Corner Handles (expanded 44px touch hit boxes with crisp visual markers) */}
                {(
                  [
                    { id: 'nw', pos: '-top-5 -left-5 cursor-nw-resize' },
                    { id: 'ne', pos: '-top-5 -right-5 cursor-ne-resize' },
                    { id: 'sw', pos: '-bottom-5 -left-5 cursor-sw-resize' },
                    { id: 'se', pos: '-bottom-5 -right-5 cursor-se-resize' },
                  ] as const
                ).map((handle) => (
                  <button
                    key={handle.id}
                    type="button"
                    aria-label={handle.id.toUpperCase()}
                    onPointerDown={(e) => startDragging(handle.id, e)}
                    className={`absolute ${handle.pos} w-11 h-11 flex items-center justify-center touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary rounded-full`}
                  >
                    <span className="w-4 h-4 bg-white border-2 border-m3-primary rounded-full shadow-xs pointer-events-none" />
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-m3-on-surface-variant tabular-nums px-1">
            <span>
              {t('ui.original')}: {imgDimensions.width} × {imgDimensions.height} px
            </span>
            <span className="font-semibold text-m3-on-surface">
              {t('ui.new_dimensions')}: {cropPixelRect.sw} × {cropPixelRect.sh} px
            </span>
          </div>
        </div>

        {/* Settings Sidebar */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-m3-surface-container rounded-2xl p-5 sm:p-6 space-y-5">
            <h3 className="font-bold text-m3-on-surface flex items-center gap-2 text-sm">
              <CropIcon size={17} className="text-m3-primary" />
              <span>{t('ui.aspect_ratio')}</span>
            </h3>

            {/* Aspect Ratio Presets (>= 44px touch targets) */}
            <div className="grid grid-cols-3 gap-2">
              {ASPECT_PRESETS.map((ratio) => {
                const isSelected = aspectRatio === ratio;
                return (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => selectAspectPreset(ratio)}
                    disabled={isProcessing}
                    aria-pressed={isSelected}
                    className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
                      isSelected
                        ? 'bg-m3-secondary-container text-m3-on-secondary-container'
                        : 'bg-m3-surface-high text-m3-on-surface-variant hover:text-m3-on-surface'
                    }`}
                  >
                    {ratio === 'free' ? (
                      <>
                        <Maximize size={14} />
                        <span>{t('ui.free')}</span>
                      </>
                    ) : (
                      ratio
                    )}
                  </button>
                );
              })}
            </div>

            {/* Rotation & Reset Controls */}
            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-m3-outline-variant/40">
              <button
                type="button"
                onClick={() => rotateWorkingImage(-90)}
                disabled={isProcessing}
                className="min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-semibold bg-m3-surface-high text-m3-on-surface-variant hover:text-m3-on-surface flex items-center justify-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
              >
                <RotateCcw size={14} className="shrink-0" />
                <span>{t('ui.rotate_left')}</span>
              </button>

              <button
                type="button"
                onClick={() => rotateWorkingImage(90)}
                disabled={isProcessing}
                className="min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-semibold bg-m3-surface-high text-m3-on-surface-variant hover:text-m3-on-surface flex items-center justify-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
              >
                <RotateCw size={14} className="shrink-0" />
                <span>{t('ui.rotate_right')}</span>
              </button>

              <button
                type="button"
                onClick={resetCropArea}
                disabled={isProcessing}
                className="min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-semibold bg-m3-surface-high text-m3-on-surface-variant hover:text-m3-on-surface flex items-center justify-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
              >
                <Undo2 size={14} className="shrink-0" />
                <span>{t('ui.reset_crop')}</span>
              </button>
            </div>

            {/* Output Format & Quality */}
            <div className="space-y-3 pt-3 border-t border-m3-outline-variant/40">
              <span className="block text-xs font-semibold text-m3-on-surface-variant">
                {t('ui.output_format')}
              </span>
              <div className="grid grid-cols-4 gap-2">
                {(
                  [
                    { id: 'original', label: t('ui.keep_original') },
                    { id: 'image/png', label: 'PNG' },
                    { id: 'image/jpeg', label: 'JPEG' },
                    { id: 'image/webp', label: 'WebP' },
                  ] as const
                ).map((fmt) => {
                  const isActive = outputFormat === fmt.id;
                  return (
                    <button
                      key={fmt.id}
                      type="button"
                      onClick={() => setOutputFormat(fmt.id)}
                      disabled={isProcessing}
                      aria-pressed={isActive}
                      className={`min-h-[44px] px-2 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary ${
                        isActive
                          ? 'bg-m3-secondary-container text-m3-on-secondary-container'
                          : 'bg-m3-surface-high text-m3-on-surface-variant hover:text-m3-on-surface'
                      }`}
                    >
                      {fmt.label}
                    </button>
                  );
                })}
              </div>

              {resolvedFormat.supportsQuality && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex justify-between items-center gap-2">
                    <label
                      htmlFor="crop-quality"
                      className="text-xs font-semibold text-m3-on-surface-variant"
                    >
                      {t('ui.output_quality')}
                    </label>
                    <span className="text-xs font-mono tabular-nums font-bold px-2.5 py-0.5 rounded-full bg-m3-primary-container text-m3-on-primary-container">
                      {quality}%
                    </span>
                  </div>
                  <input
                    id="crop-quality"
                    type="range"
                    min={10}
                    max={100}
                    step={2}
                    value={quality}
                    disabled={isProcessing}
                    aria-valuetext={`${quality}%`}
                    onChange={(e) => setQuality(Number(e.target.value))}
                    className="w-full h-8 accent-m3-primary cursor-pointer rounded-lg"
                  />
                </div>
              )}
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-m3-error-container text-m3-on-error-container text-xs font-semibold flex items-start gap-2"
              >
                <AlertCircle size={16} className="shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Primary Action Button (properly centered) */}
            <div className="pt-1">
              <button
                type="button"
                onClick={handleDownload}
                disabled={isProcessing}
                className="tool-button-primary w-full min-h-[48px] py-3 px-6 flex items-center justify-center gap-2 text-sm"
              >
                {isProcessing ? (
                  <Loader2 className="animate-spin shrink-0" size={18} />
                ) : (
                  <Check className="shrink-0" size={18} />
                )}
                <span>{isProcessing ? t('ui.cropping_image') : t('ui.crop_download')}</span>
              </button>
            </div>
          </div>

          <PrivacyShieldCard t={t} descKey="ui.crop_privacy_desc" decorIcon={CropIcon} />
        </div>
      </div>
    </div>
  );
}

export default withErrorBoundary(ImageCropper);
