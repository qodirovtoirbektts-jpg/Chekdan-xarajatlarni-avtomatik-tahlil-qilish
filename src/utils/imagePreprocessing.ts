import type { PreprocessingSettings } from '../types/receipt.ts';

export const DEFAULT_PREPROCESSING: PreprocessingSettings = {
  angleDeg: 0,
  contrast: 120,
  brightness: 102,
  grayscale: true,
  denoise: false,
  threshold: false,
  thresholdLevel: 145,
};

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Rasmni yuklab bo‘lmadi.'));
    img.src = src;
  });
}

export function renderPreprocessedCanvas(
  img: HTMLImageElement,
  canvas: HTMLCanvasElement,
  settings: PreprocessingSettings,
  maxDimension = 1200,
): string {
  const scale = Math.min(1, maxDimension / Math.max(img.naturalWidth, img.naturalHeight));
  const targetWidth = Math.max(1, Math.round(img.naturalWidth * scale));
  const targetHeight = Math.max(1, Math.round(img.naturalHeight * scale));

  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Canvas konteksti topilmadi.');
  }

  // 1. Deskew (rotation around center on clean paper-toned background)
  ctx.save();
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.translate(targetWidth / 2, targetHeight / 2);
  ctx.rotate((settings.angleDeg * Math.PI) / 180);
  ctx.drawImage(img, -targetWidth / 2, -targetHeight / 2, targetWidth, targetHeight);
  ctx.restore();

  // 2. Pixel-level brightness, contrast, grayscale, denoise, and adaptive threshold
  const imageData = ctx.getImageData(0, 0, targetWidth, targetHeight);
  const data = imageData.data;

  const contrastFactor = Math.pow(settings.contrast / 100, 1.4);
  const brightnessOffset = (settings.brightness - 100) * 2.1;

  for (let i = 0; i < data.length; i += 4) {
    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];

    if (settings.grayscale || settings.threshold) {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      r = lum;
      g = lum;
      b = lum;
    }

    r = (r - 128) * contrastFactor + 128 + brightnessOffset;
    g = (g - 128) * contrastFactor + 128 + brightnessOffset;
    b = (b - 128) * contrastFactor + 128 + brightnessOffset;

    data[i] = Math.max(0, Math.min(255, r));
    data[i + 1] = Math.max(0, Math.min(255, g));
    data[i + 2] = Math.max(0, Math.min(255, b));
  }

  // 3. Optional 3x3 box denoise smoothing
  if (settings.denoise) {
    const srcCopy = new Uint8ClampedArray(data);
    const w = targetWidth;
    const h = targetHeight;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const idx = ((y + dy) * w + (x + dx)) * 4;
            sumR += srcCopy[idx];
            sumG += srcCopy[idx + 1];
            sumB += srcCopy[idx + 2];
          }
        }
        const outIdx = (y * w + x) * 4;
        data[outIdx] = sumR / 9;
        data[outIdx + 1] = sumG / 9;
        data[outIdx + 2] = sumB / 9;
      }
    }
  }

  // 4. Optional binary thresholding for high-contrast thermal text
  if (settings.threshold) {
    const cutoff = settings.thresholdLevel;
    for (let i = 0; i < data.length; i += 4) {
      const val = data[i] >= cutoff ? 255 : 18;
      data[i] = val;
      data[i + 1] = val;
      data[i + 2] = val;
    }
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas.toDataURL('image/jpeg', 0.92);
}

export function summarizePreprocessing(settings: PreprocessingSettings): string {
  const parts = [
    `Deskew ${settings.angleDeg}°`,
    `Kontrast ${settings.contrast}%`,
  ];
  if (settings.grayscale) parts.push('Kulrang');
  if (settings.denoise) parts.push('Denoise');
  if (settings.threshold) parts.push(`Binar (${settings.thresholdLevel})`);
  return parts.join(' · ');
}
