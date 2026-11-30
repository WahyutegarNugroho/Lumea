/**
 * Canvas compositing helpers for combining extracted foreground cutouts with
 * transparent, solid color, blurred original, or custom image backgrounds.
 */

export type BackdropMode = 'transparent' | 'color' | 'blur' | 'image';

export interface CompositeOptions {
  mode: BackdropMode;
  solidColor?: string;
  blurRadius?: number;
  originalImage?: HTMLImageElement | null;
  customBgImage?: HTMLImageElement | null;
}

export function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource & { width: number; height: number },
  targetWidth: number,
  targetHeight: number
): void {
  const srcRatio = image.width / image.height;
  const dstRatio = targetWidth / targetHeight;

  let drawW = targetWidth;
  let drawH = targetHeight;
  let offsetX = 0;
  let offsetY = 0;

  if (srcRatio > dstRatio) {
    drawW = targetHeight * srcRatio;
    offsetX = (targetWidth - drawW) / 2;
  } else {
    drawH = targetWidth / srcRatio;
    offsetY = (targetHeight - drawH) / 2;
  }

  ctx.drawImage(image, offsetX, offsetY, drawW, drawH);
}

/**
 * Composites foreground canvas onto a target canvas using the chosen background mode
 * and returns a rendered PNG or JPEG Blob.
 */
export async function composeCutoutBlob(
  foregroundCanvas: HTMLCanvasElement,
  options: CompositeOptions
): Promise<Blob> {
  const width = foregroundCanvas.width;
  const height = foregroundCanvas.height;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = width;
  outCanvas.height = height;
  const ctx = outCanvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.clearRect(0, 0, width, height);

  if (options.mode === 'color') {
    ctx.fillStyle = options.solidColor || '#ffffff';
    ctx.fillRect(0, 0, width, height);
  } else if (options.mode === 'blur' && options.originalImage) {
    const radius = Math.max(0, options.blurRadius ?? 12);
    ctx.save();
    if ('filter' in ctx && radius > 0) {
      ctx.filter = `blur(${radius}px)`;
      // Slight scale outward so blurred borders do not reveal transparent vignette edges
      const pad = radius * 2;
      ctx.drawImage(
        options.originalImage,
        -pad,
        -pad,
        width + pad * 2,
        height + pad * 2
      );
    } else {
      ctx.drawImage(options.originalImage, 0, 0, width, height);
    }
    ctx.restore();
  } else if (options.mode === 'image' && options.customBgImage) {
    drawCoverImage(ctx, options.customBgImage, width, height);
  }

  ctx.drawImage(foregroundCanvas, 0, 0, width, height);

  const mimeType = options.mode === 'transparent' ? 'image/png' : 'image/png';
  return new Promise<Blob>((resolve, reject) => {
    outCanvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode output image'));
      },
      mimeType,
      1.0
    );
  });
}
