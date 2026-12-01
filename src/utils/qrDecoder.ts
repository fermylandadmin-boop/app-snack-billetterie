import jsQR from 'jsqr';

// Browser BarcodeDetector typing for Chrome / Android / Safari 17+ native acceleration
interface DetectedBarcode {
  rawValue?: string;
}

interface BarcodeDetectorInstance {
  detect(source: ImageBitmapSource): Promise<DetectedBarcode[]>;
}

interface BarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): BarcodeDetectorInstance;
  getSupportedFormats?: () => Promise<string[]>;
}

function getNativeBarcodeDetector(): BarcodeDetectorInstance | null {
  try {
    const Win = window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor };
    if (!Win.BarcodeDetector) return null;
    return new Win.BarcodeDetector({
      formats: ['qr_code', 'code_128', 'code_39', 'ean_13', 'aztec', 'pdf417'],
    });
  } catch {
    return null;
  }
}

function applyHighContrastPass(imageData: ImageData): ImageData {
  const src = imageData.data;
  const out = new ImageData(imageData.width, imageData.height);
  const dst = out.data;

  // Compute min/max luminance for contrast stretching
  let minLum = 255;
  let maxLum = 0;
  for (let i = 0; i < src.length; i += 16) {
    const lum = 0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2];
    if (lum < minLum) minLum = lum;
    if (lum > maxLum) maxLum = lum;
  }

  const range = Math.max(1, maxLum - minLum);
  const mid = (minLum + maxLum) / 2;

  for (let i = 0; i < src.length; i += 4) {
    const lum = 0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2];
    const stretched = ((lum - minLum) / range) * 255;
    // Soft S-curve around midpoint to sharpen printed paper / screen QR modules
    const contrasted =
      stretched < mid
        ? Math.max(0, stretched * 0.65)
        : Math.min(255, 255 - (255 - stretched) * 0.65);
    dst[i] = contrasted;
    dst[i + 1] = contrasted;
    dst[i + 2] = contrasted;
    dst[i + 3] = 255;
  }

  return out;
}

function decodeRegionWithJsQr(
  source: CanvasImageSource,
  srcX: number,
  srcY: number,
  srcW: number,
  srcH: number,
  maxTargetDim: number,
  tryContrastPass: boolean = false
): string | null {
  if (srcW <= 4 || srcH <= 4) return null;

  const scale = Math.min(1, maxTargetDim / Math.max(srcW, srcH));
  const targetW = Math.max(16, Math.round(srcW * scale));
  const targetH = Math.max(16, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, srcX, srcY, srcW, srcH, 0, 0, targetW, targetH);

  const imageData = ctx.getImageData(0, 0, targetW, targetH);
  const directHit = jsQR(imageData.data, targetW, targetH, {
    inversionAttempts: 'attemptBoth',
  });
  if (directHit && directHit.data && directHit.data.trim()) {
    return directHit.data.trim();
  }

  if (tryContrastPass) {
    const contrasted = applyHighContrastPass(imageData);
    const contrastHit = jsQR(contrasted.data, targetW, targetH, {
      inversionAttempts: 'attemptBoth',
    });
    if (contrastHit && contrastHit.data && contrastHit.data.trim()) {
      return contrastHit.data.trim();
    }
  }

  return null;
}

async function loadImageSourceFromFile(
  file: File
): Promise<{ source: CanvasImageSource; width: number; height: number; cleanup: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => {
          try {
            bitmap.close();
          } catch {
            // ignore
          }
        },
      };
    } catch {
      // Fallback to HTMLImageElement below
    }
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => URL.revokeObjectURL(objectUrl),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Impossible de lire l'image prise en photo."));
    };
    img.src = objectUrl;
  });
}

/**
 * Decodes a QR code (or 1D barcode when supported) from a photo taken on a phone or tablet.
 * Uses multi-scale, center-crop, corner-quadrant, and contrast-enhanced passes so printed A4
 * Billetweb PDFs and smartphone screens decode reliably.
 */
export async function decodeQrFromImageFile(file: File): Promise<string | null> {
  const loaded = await loadImageSourceFromFile(file);
  const { source, width, height, cleanup } = loaded;

  try {
    // 1. Try hardware-accelerated native BarcodeDetector first if available
    const nativeDetector = getNativeBarcodeDetector();
    if (nativeDetector) {
      try {
        const results = await nativeDetector.detect(source as ImageBitmapSource);
        const match = results.find(r => r.rawValue && r.rawValue.trim());
        if (match?.rawValue) {
          return match.rawValue.trim();
        }
      } catch {
        // Continue to jsQR multi-pass fallback
      }
    }

    // 2. Pass A: Full photo at standard 1200px resolution (+ high-contrast retry)
    const passFull1200 = decodeRegionWithJsQr(source, 0, 0, width, height, 1200, true);
    if (passFull1200) return passFull1200;

    // 3. Pass B: Full photo at higher 1900px resolution (small QR code on full A4 ticket)
    const passFull1900 = decodeRegionWithJsQr(source, 0, 0, width, height, 1900, false);
    if (passFull1900) return passFull1900;

    // 4. Pass C: Center 62% crop (when user aimed camera at QR code with background around it)
    const centerW = Math.round(width * 0.62);
    const centerH = Math.round(height * 0.62);
    const centerX = Math.round((width - centerW) / 2);
    const centerY = Math.round((height - centerH) / 2);
    const passCenter = decodeRegionWithJsQr(
      source,
      centerX,
      centerY,
      centerW,
      centerH,
      1200,
      true
    );
    if (passCenter) return passCenter;

    // 5. Pass D: Top half & corners (Billetweb A4 PDFs place QR codes in the top header corners)
    const halfH = Math.round(height * 0.55);
    const halfW = Math.round(width * 0.58);
    const regions: Array<[number, number, number, number]> = [
      [width - halfW, 0, halfW, halfH], // Top-right
      [0, 0, halfW, halfH], // Top-left
      [0, height - halfH, halfW, halfH], // Bottom-left
      [width - halfW, height - halfH, halfW, halfH], // Bottom-right
    ];

    for (const [rx, ry, rw, rh] of regions) {
      const hit = decodeRegionWithJsQr(source, rx, ry, rw, rh, 1100, true);
      if (hit) return hit;
    }

    return null;
  } finally {
    cleanup();
  }
}

/**
 * Decodes a QR code from a live <video> element frame.
 */
export async function decodeQrFromVideoFrame(
  video: HTMLVideoElement,
  scratchCanvas: HTMLCanvasElement
): Promise<string | null> {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return null;

  const nativeDetector = getNativeBarcodeDetector();
  if (nativeDetector) {
    try {
      const detected = await nativeDetector.detect(video);
      const match = detected.find(d => d.rawValue && d.rawValue.trim());
      if (match?.rawValue) {
        return match.rawValue.trim();
      }
    } catch {
      // Fallback to canvas jsQR below
    }
  }

  const maxDim = 900;
  const scale = Math.min(1, maxDim / Math.max(vw, vh));
  const cw = Math.max(16, Math.round(vw * scale));
  const ch = Math.max(16, Math.round(vh * scale));

  if (scratchCanvas.width !== cw) scratchCanvas.width = cw;
  if (scratchCanvas.height !== ch) scratchCanvas.height = ch;

  const ctx = scratchCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(video, 0, 0, cw, ch);
  const imgData = ctx.getImageData(0, 0, cw, ch);
  const res = jsQR(imgData.data, cw, ch, {
    inversionAttempts: 'attemptBoth',
  });

  if (res && res.data && res.data.trim()) {
    return res.data.trim();
  }
  return null;
}
