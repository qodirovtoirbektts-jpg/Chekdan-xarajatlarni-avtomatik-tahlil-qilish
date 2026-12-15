import type { PreprocessingSettings } from '../types/receipt.ts';

export const DEFAULT_PREPROCESSING: PreprocessingSettings = {
  angleDeg: 0,
  contrast: 120,
  brightness: 102,
  grayscale: true,
  denoise: false,
  sharpen: false,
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

/**
 * Estimates the optimal deskew rotation angle (-10..+10 deg) using
 * horizontal projection profile variance on an offscreen downsampled canvas.
 * Aligned text rows produce maximum row-to-row luminance variance.
 */
export function estimateDeskewAngle(img: HTMLImageElement): number {
  const maxDim = 220;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(32, Math.round(img.naturalWidth * scale));
  const h = Math.max(32, Math.round(img.naturalHeight * scale));

  const offscreen = document.createElement('canvas');
  offscreen.width = w;
  offscreen.height = h;
  const ctx = offscreen.getContext('2d', { willReadFrequently: true });
  if (!ctx) return 0;

  let bestAngle = 0;
  let bestVariance = -1;

  for (let angle = -10; angle <= 10; angle += 0.5) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate((angle * Math.PI) / 180);
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    ctx.restore();

    const { data } = ctx.getImageData(0, 0, w, h);
    const rowDarkness = new Float64Array(h);
    let totalSum = 0;

    for (let y = 0; y < h; y++) {
      let rowSum = 0;
      const rowOffset = y * w * 4;
      for (let x = 0; x < w; x++) {
        const idx = rowOffset + x * 4;
        const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
        rowSum += 255 - lum;
      }
      rowDarkness[y] = rowSum / w;
      totalSum += rowDarkness[y];
    }

    const mean = totalSum / h;
    let variance = 0;
    for (let y = 0; y < h; y++) {
      const diff = rowDarkness[y] - mean;
      variance += diff * diff;
    }

    if (variance > bestVariance) {
      bestVariance = variance;
      bestAngle = angle;
    }
  }

  return Math.round(bestAngle * 2) / 2;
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

  // 2. Pixel-level brightness, contrast, and grayscale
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

  // 4. Optional 3x3 Laplacian sharpen filter for crisp thermal characters
  if (settings.sharpen) {
    const srcCopy = new Uint8ClampedArray(data);
    const w = targetWidth;
    const h = targetHeight;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const c = (y * w + x) * 4;
        const up = ((y - 1) * w + x) * 4;
        const down = ((y + 1) * w + x) * 4;
        const left = (y * w + (x - 1)) * 4;
        const right = (y * w + (x + 1)) * 4;

        for (let ch = 0; ch < 3; ch++) {
          const val =
            5 * srcCopy[c + ch] -
            srcCopy[up + ch] -
            srcCopy[down + ch] -
            srcCopy[left + ch] -
            srcCopy[right + ch];
          data[c + ch] = Math.max(0, Math.min(255, val));
        }
      }
    }
  }

  // 5. Optional binary thresholding for high-contrast thermal text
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
    `Yorug‘lik ${settings.brightness}%`,
  ];
  if (settings.grayscale) parts.push('Kulrang');
  if (settings.denoise) parts.push('Denoise');
  if (settings.sharpen) parts.push('O‘tkirlash');
  if (settings.threshold) parts.push(`Binar (${settings.thresholdLevel})`);
  return parts.join(' · ');
}

