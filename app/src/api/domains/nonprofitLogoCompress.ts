import imageCompression from 'browser-image-compression';
import { imageDimensions, MAX_LOGO_BYTES } from '@lib/export/reportAssets/imageHeaders';

/**
 * Target ceiling (~950 KB) for normalized organization logos.
 *
 * Kept strictly below BOTH downstream limits so a logo accepted once in Settings
 * or on the profile works everywhere on the first try:
 *   1. `MAX_LOGO_BYTES` (1 MiB) + static PNG/JPEG requirement in `captureReportBrand`
 *      for PDF and Word report letterheads.
 *   2. `5 MB` `file_size_limit` on the public `nonprofit-logos` storage bucket.
 */
export const TARGET_LOGO_BYTES = Math.min(950 * 1024, MAX_LOGO_BYTES - 32 * 1024);
export const TARGET_LOGO_MAX_DIMENSION = 1600;
const LOGO_BUCKET_MAX_BYTES = 5 * 1024 * 1024;
const PUBLIC_MEDIA_TARGET_BYTES = 800 * 1024;

interface DecodedRasterSource {
  readonly width: number;
  readonly height: number;
  readonly draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
  readonly close: () => void;
}

function replaceFileExtension(name: string, ext: string): string {
  const base = (name || 'image').trim().replace(/\.[^.]+$/, '') || 'image';
  return `${base}.${ext}`;
}

function isJpegMime(type: string): boolean {
  const normalized = type.trim().toLowerCase();
  return normalized === 'image/jpeg' || normalized === 'image/jpg';
}

async function readFileBytes(file: File): Promise<Uint8Array> {
  if (typeof file.arrayBuffer === 'function') {
    return new Uint8Array(await file.arrayBuffer());
  }
  return new Promise<Uint8Array>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error ?? new Error('FileReader failed'));
    reader.readAsArrayBuffer(file);
  });
}

async function isAlreadyCleanReportSafeLogo(file: File): Promise<boolean> {
  const mime = file.type.trim().toLowerCase();
  if (mime !== 'image/png' && mime !== 'image/jpeg') return false;
  if (file.size <= 0 || file.size > TARGET_LOGO_BYTES) return false;
  try {
    const bytes = await readFileBytes(file);
    const { width, height } = imageDimensions(bytes, mime);
    return width <= TARGET_LOGO_MAX_DIMENSION && height <= TARGET_LOGO_MAX_DIMENSION;
  } catch {
    return false;
  }
}

function canUseBrowserCanvas(): boolean {
  if (typeof document === 'undefined') return false;
  const isJsdom = typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent ?? '');
  if (isJsdom && typeof createImageBitmap !== 'function') return false;
  try {
    return Boolean(document.createElement('canvas').getContext('2d'));
  } catch {
    return false;
  }
}

async function decodeRasterInBrowser(file: File): Promise<DecodedRasterSource | null> {
  if (!canUseBrowserCanvas()) return null;

  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        close: () => bitmap.close(),
      };
    } catch {
      // Fall through to HTMLImageElement decode.
    }
  }

  if (typeof Image === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return null;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      const timer = setTimeout(() => {
        el.onload = null;
        el.onerror = null;
        reject(new Error('Image decode timeout'));
      }, 5000);
      el.onload = () => {
        clearTimeout(timer);
        resolve(el);
      };
      el.onerror = () => {
        clearTimeout(timer);
        reject(new Error('Image decode failed'));
      };
      el.src = objectUrl;
    });
    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      close: () => URL.revokeObjectURL(objectUrl),
    };
  } catch {
    URL.revokeObjectURL(objectUrl);
    return null;
  }
}

function scaledDimensions(
  width: number,
  height: number,
  maxEdge: number,
): { width: number; height: number } {
  if (width <= maxEdge && height <= maxEdge) {
    return { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) };
  }
  const scale = Math.min(maxEdge / width, maxEdge / height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function canvasHasTransparency(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
): boolean {
  const { data } = ctx.getImageData(0, 0, width, height);
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 250) return true;
  }
  return false;
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: 'image/png' | 'image/jpeg',
  quality?: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

async function encodeLogoFromDecodedSource(
  source: DecodedRasterSource,
  originalFile: File,
): Promise<File | null> {
  if (!source.width || !source.height || typeof document === 'undefined') return null;

  const probeSize = scaledDimensions(source.width, source.height, TARGET_LOGO_MAX_DIMENSION);
  const probeCanvas = document.createElement('canvas');
  probeCanvas.width = probeSize.width;
  probeCanvas.height = probeSize.height;
  const probeCtx = probeCanvas.getContext('2d');
  if (!probeCtx) return null;

  source.draw(probeCtx, probeSize.width, probeSize.height);
  const preserveTransparency =
    !isJpegMime(originalFile.type) &&
    canvasHasTransparency(probeCtx, probeSize.width, probeSize.height);

  if (preserveTransparency) {
    const dimensionSteps = [1600, 1200, 960, 720, 512, 384];
    let smallestPng: Blob | null = null;
    for (const maxEdge of dimensionSteps) {
      const target = scaledDimensions(source.width, source.height, maxEdge);
      const canvas =
        maxEdge === TARGET_LOGO_MAX_DIMENSION ? probeCanvas : document.createElement('canvas');
      if (canvas !== probeCanvas) {
        canvas.width = target.width;
        canvas.height = target.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        source.draw(ctx, target.width, target.height);
      }
      const blob = await canvasToBlob(canvas, 'image/png');
      if (!blob) continue;
      smallestPng = blob;
      if (blob.size <= TARGET_LOGO_BYTES) break;
    }
    if (!smallestPng) return null;
    return new File([smallestPng], replaceFileExtension(originalFile.name, 'png'), {
      type: 'image/png',
    });
  }

  const attempts: ReadonlyArray<{ maxEdge: number; quality: number }> = [
    { maxEdge: 1600, quality: 0.9 },
    { maxEdge: 1600, quality: 0.82 },
    { maxEdge: 1600, quality: 0.72 },
    { maxEdge: 1200, quality: 0.8 },
    { maxEdge: 960, quality: 0.72 },
  ];
  let smallestJpeg: Blob | null = null;
  for (const attempt of attempts) {
    const target = scaledDimensions(source.width, source.height, attempt.maxEdge);
    const canvas = document.createElement('canvas');
    canvas.width = target.width;
    canvas.height = target.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, target.width, target.height);
    source.draw(ctx, target.width, target.height);
    const blob = await canvasToBlob(canvas, 'image/jpeg', attempt.quality);
    if (!blob) continue;
    smallestJpeg = blob;
    if (blob.size <= TARGET_LOGO_BYTES) break;
  }
  if (!smallestJpeg) return null;
  return new File([smallestJpeg], replaceFileExtension(originalFile.name, 'jpg'), {
    type: 'image/jpeg',
  });
}

/**
 * Normalize and compress an organization logo before upload so large PNG, JPG,
 * WebP, or GIF brand assets fit under both the 1 MiB report-letterhead cap and
 * the 5 MB `nonprofit-logos` bucket cap on the first try.
 */
export async function compressNonprofitLogo(file: File): Promise<File> {
  if (await isAlreadyCleanReportSafeLogo(file)) {
    return file;
  }

  const decoded = await decodeRasterInBrowser(file);
  if (decoded) {
    try {
      const encoded = await encodeLogoFromDecodedSource(decoded, file);
      if (encoded) return encoded;
    } finally {
      decoded.close();
    }
  }

  const fallbackMime: 'image/jpeg' | 'image/png' = isJpegMime(file.type)
    ? 'image/jpeg'
    : 'image/png';
  try {
    const compressed = await imageCompression(file, {
      maxSizeMB: TARGET_LOGO_BYTES / (1024 * 1024),
      maxWidthOrHeight: TARGET_LOGO_MAX_DIMENSION,
      useWebWorker: true,
      fileType: fallbackMime,
    });
    if (!(compressed instanceof Blob)) throw new Error('Image compression returned no blob');
    const ext = fallbackMime === 'image/jpeg' ? 'jpg' : 'png';
    return new File([compressed], replaceFileExtension(file.name, ext), {
      type: fallbackMime,
    });
  } catch {
    if (file.size <= LOGO_BUCKET_MAX_BYTES) {
      return file;
    }
    throw new Error('Could not compress that image below 5MB. Try exporting a smaller PNG or JPG.');
  }
}

/**
 * Compress a general organization image (profile background, program cover,
 * team photo, event header) to WebP before the storage client's bucket size check.
 */
export async function compressOrganizationImage(file: File, maxBucketBytes: number): Promise<File> {
  const mime = file.type.trim().toLowerCase();
  if (!mime.startsWith('image/')) return file;
  if (mime === 'image/webp' && file.size > 0 && file.size <= PUBLIC_MEDIA_TARGET_BYTES) {
    return file;
  }
  try {
    const compressed = await imageCompression(file, {
      maxSizeMB: 0.8,
      maxWidthOrHeight: 1920,
      useWebWorker: true,
      fileType: 'image/webp',
    });
    if (!(compressed instanceof Blob)) throw new Error('Image compression returned no blob');
    return new File([compressed], replaceFileExtension(file.name, 'webp'), {
      type: 'image/webp',
    });
  } catch {
    if (file.size <= maxBucketBytes) {
      return file;
    }
    const limitMb = Math.round(maxBucketBytes / (1024 * 1024));
    throw new Error(`Could not compress that image below ${limitMb}MB. Try a smaller image file.`);
  }
}
