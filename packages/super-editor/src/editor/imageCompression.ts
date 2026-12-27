export interface CompressionOptions {
  maxWidth?: number;
  maxHeight?: number;
  targetMaxBytes?: number;
  hardMaxBytes?: number;
}

export interface CompressedImageResult {
  dataUrl: string;
  width: number;
  height: number;
  originalBytes: number;
  compressedBytes: number;
  mimeType: string;
  warning?: string;
}

const DEFAULT_OPTIONS: Required<CompressionOptions> = {
  maxWidth: 1280,
  maxHeight: 1280,
  targetMaxBytes: 180 * 1024, // 180 KB ideal target for SN encrypted sync payloads
  hardMaxBytes: 450 * 1024, // 450 KB warning threshold
};

export function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const base64Length = dataUrl.length - commaIdx - 1;
  return Math.floor((base64Length * 3) / 4);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function fitWithinBounds(
  width: number,
  height: number,
  maxWidth: number,
  maxHeight: number,
): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width: 0, height: 0 };
  const ratio = Math.min(maxWidth / width, maxHeight / height, 1);
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
  };
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not decode image file.'));
    };
    img.src = objectUrl;
  });
}

function canvasEncode(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number,
): string {
  return canvas.toDataURL(mimeType, quality);
}

export async function compressImageFile(
  file: File,
  options?: CompressionOptions,
): Promise<CompressedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (PNG, JPEG, WebP, or GIF).');
  }

  const opts = { ...DEFAULT_OPTIONS, ...options };
  const img = await loadImage(file);
  const originalWidth = img.naturalWidth || img.width;
  const originalHeight = img.naturalHeight || img.height;

  // Prefer WebP when supported by canvas, fall back to JPEG
  const testCanvas = document.createElement('canvas');
  testCanvas.width = 1;
  testCanvas.height = 1;
  const supportsWebp = testCanvas.toDataURL('image/webp', 0.8).startsWith('data:image/webp');
  const mimeType = supportsWebp ? 'image/webp' : 'image/jpeg';

  let { width, height } = fitWithinBounds(
    originalWidth,
    originalHeight,
    opts.maxWidth,
    opts.maxHeight,
  );

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  const qualities = [0.82, 0.7, 0.58, 0.45];
  let dataUrl = '';
  let compressedBytes = Number.POSITIVE_INFINITY;

  for (let scaleAttempt = 0; scaleAttempt < 3; scaleAttempt += 1) {
    canvas.width = width;
    canvas.height = height;
    ctx.clearRect(0, 0, width, height);
    if (mimeType === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.drawImage(img, 0, 0, width, height);

    for (const q of qualities) {
      const candidate = canvasEncode(canvas, mimeType, q);
      const bytes = estimateDataUrlBytes(candidate);
      if (bytes < compressedBytes) {
        dataUrl = candidate;
        compressedBytes = bytes;
      }
      if (bytes <= opts.targetMaxBytes) {
        return {
          dataUrl: candidate,
          width,
          height,
          originalBytes: file.size,
          compressedBytes: bytes,
          mimeType,
        };
      }
    }

    // Still above target — shrink dimensions by 25% and try again
    width = Math.max(320, Math.round(width * 0.75));
    height = Math.max(180, Math.round(height * 0.75));
  }

  const warning =
    compressedBytes > opts.hardMaxBytes
      ? `Compressed image is ${formatBytes(compressedBytes)}, which is large for Standard Notes encrypted sync. Consider hosting externally for best sync performance.`
      : undefined;

  return {
    dataUrl,
    width,
    height,
    originalBytes: file.size,
    compressedBytes,
    mimeType,
    warning,
  };
}
