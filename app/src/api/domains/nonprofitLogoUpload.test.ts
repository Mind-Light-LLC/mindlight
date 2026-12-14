import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const uploadMock = vi.hoisted(() => vi.fn());
const auditLogMock = vi.hoisted(() => vi.fn());
const updateNonprofitMock = vi.hoisted(() => vi.fn());
const imageCompressionMock = vi.hoisted(() => vi.fn());

vi.mock('@api/client', () => ({
  api: {
    upload: (...args: unknown[]) => uploadMock(...args),
    auditLog: (...args: unknown[]) => auditLogMock(...args),
  },
}));

vi.mock('./nonprofits', () => ({
  updateNonprofit: (...args: unknown[]) => updateNonprofitMock(...args),
}));

vi.mock('browser-image-compression', () => ({
  default: (...args: unknown[]) => imageCompressionMock(...args),
}));

import { MAX_LOGO_BYTES } from '@lib/export/reportAssets/imageHeaders';
import {
  compressNonprofitLogo,
  TARGET_LOGO_BYTES,
  TARGET_LOGO_MAX_DIMENSION,
} from './nonprofitLogoCompress';
import { MAX_LOGO_SIZE, uploadNonprofitLogo } from './nonprofitLogoUpload';

/** Minimal valid 1x1 static RGBA PNG (67 bytes). */
const VALID_1X1_PNG = Uint8Array.from(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==',
    'base64',
  ),
);

function largeFile(type: string, sizeBytes: number, name: string): File {
  const file = new File(['raw-pixels'], name, { type });
  Object.defineProperty(file, 'size', { value: sizeBytes });
  return file;
}

describe('nonprofitLogoCompress & uploadNonprofitLogo', () => {
  beforeEach(() => {
    uploadMock.mockReset();
    auditLogMock.mockReset();
    updateNonprofitMock.mockReset();
    imageCompressionMock.mockReset();

    uploadMock.mockResolvedValue({
      url: 'https://zdcbqrqriawuutsbambd.supabase.co/storage/v1/object/public/nonprofit-logos/org-1/logo.png',
      error: null,
    });
    updateNonprofitMock.mockResolvedValue({ data: { id: 'org-1' }, error: null });
    auditLogMock.mockResolvedValue({ success: true });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('keeps TARGET_LOGO_BYTES strictly under the 1 MiB report cap and 5 MB bucket cap', () => {
    expect(TARGET_LOGO_BYTES).toBeLessThan(MAX_LOGO_BYTES);
    expect(MAX_LOGO_BYTES).toBeLessThan(MAX_LOGO_SIZE);
    expect(TARGET_LOGO_MAX_DIMENSION).toBe(1600);
  });

  it('leaves a small, valid static PNG logo untouched without re-encoding', async () => {
    const cleanPng = new File([VALID_1X1_PNG], 'clean-mark.png', { type: 'image/png' });
    const prepared = await compressNonprofitLogo(cleanPng);
    expect(prepared).toBe(cleanPng);
    expect(imageCompressionMock).not.toHaveBeenCalled();
  });

  it('compresses a 12MB PNG brand asset below 1 MiB on the first try instead of rejecting at 5MB', async () => {
    const compressedBytes = new Uint8Array(240 * 1024);
    imageCompressionMock.mockResolvedValue(new Blob([compressedBytes], { type: 'image/png' }));

    const oversizedLogo = largeFile('image/png', 12 * 1024 * 1024, 'press-kit-logo.png');
    const result = await uploadNonprofitLogo({
      nonprofitId: 'intuit-art-museum',
      file: oversizedLogo,
    });

    expect(result.error).toBeNull();
    expect(result.data?.logoUrl).toContain('nonprofit-logos');
    expect(imageCompressionMock).toHaveBeenCalledTimes(1);

    const [bucket, storagePath, uploadedFile, options] = uploadMock.mock.calls[0] as [
      string,
      string,
      File,
      Record<string, unknown>,
    ];
    expect(bucket).toBe('nonprofit-logos');
    expect(storagePath).toMatch(/^intuit-art-museum\/logo_.+\.png$/);
    expect(uploadedFile.size).toBe(compressedBytes.byteLength);
    expect(uploadedFile.size).toBeLessThanOrEqual(TARGET_LOGO_BYTES);
    expect(options).toMatchObject({
      maxSize: MAX_LOGO_SIZE,
      contentType: 'image/png',
      skipImageRecompress: true,
    });
    expect(updateNonprofitMock).toHaveBeenCalledWith('intuit-art-museum', {
      logo_url: result.data?.logoUrl,
    });
  });

  it('transcodes a WebP logo to static PNG or JPEG so downstream PDF/Word reports accept it', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({
        width: 2400,
        height: 1200,
        close: vi.fn(),
      })),
    );

    const getContextSpy = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockImplementation((() => ({
        fillStyle: '#ffffff',
        fillRect: vi.fn(),
        drawImage: vi.fn(),
        getImageData: () => ({
          // Opaque pixels (alpha = 255) -> encodes as crisp JPEG
          data: new Uint8ClampedArray([20, 30, 40, 255, 50, 60, 70, 255]),
        }),
      })) as unknown as typeof HTMLCanvasElement.prototype.getContext);

    const toBlobSpy = vi
      .spyOn(HTMLCanvasElement.prototype, 'toBlob')
      .mockImplementation((cb, mimeType) => {
        cb(new Blob([new Uint8Array(120 * 1024)], { type: mimeType || 'image/jpeg' }));
      });

    const webpLogo = largeFile('image/webp', 8 * 1024 * 1024, 'hero-mark.webp');
    const result = await uploadNonprofitLogo({
      nonprofitId: 'intuit-art-museum',
      file: webpLogo,
    });

    expect(result.error).toBeNull();
    const [, storagePath, uploadedFile, options] = uploadMock.mock.calls[0] as [
      string,
      string,
      File,
      Record<string, unknown>,
    ];
    expect(storagePath).toMatch(/^intuit-art-museum\/logo_.+\.jpg$/);
    expect(uploadedFile.type).toBe('image/jpeg');
    expect(uploadedFile.size).toBeLessThanOrEqual(TARGET_LOGO_BYTES);
    expect(options.contentType).toBe('image/jpeg');

    getContextSpy.mockRestore();
    toBlobSpy.mockRestore();
  });

  it('preserves alpha transparency as PNG when normalizing a high-resolution transparent logo', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({
        width: 3200,
        height: 3200,
        close: vi.fn(),
      })),
    );

    const getContextSpy = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockImplementation((() => ({
        fillStyle: '#ffffff',
        fillRect: vi.fn(),
        drawImage: vi.fn(),
        getImageData: () => ({
          // Transparent background pixel (alpha = 0) -> preserves PNG alpha
          data: new Uint8ClampedArray([0, 0, 0, 0, 25, 45, 85, 255]),
        }),
      })) as unknown as typeof HTMLCanvasElement.prototype.getContext);

    const toBlobSpy = vi
      .spyOn(HTMLCanvasElement.prototype, 'toBlob')
      .mockImplementation((cb, mimeType) => {
        cb(new Blob([new Uint8Array(180 * 1024)], { type: mimeType || 'image/png' }));
      });

    const hugeTransparent = largeFile('image/webp', 15 * 1024 * 1024, 'transparent-mark.webp');
    const prepared = await compressNonprofitLogo(hugeTransparent);

    expect(prepared.type).toBe('image/png');
    expect(prepared.name).toBe('transparent-mark.png');
    expect(prepared.size).toBeLessThanOrEqual(TARGET_LOGO_BYTES);

    getContextSpy.mockRestore();
    toBlobSpy.mockRestore();
  });

  it('continues to refuse active-content SVGs before any compression or upload runs', async () => {
    const svg = new File(['<svg onload="alert(1)"/>'], 'logo.svg', { type: 'image/svg+xml' });
    const result = await uploadNonprofitLogo({ nonprofitId: 'org-1', file: svg });

    expect(result.data).toBeNull();
    expect(result.error?.message).toMatch(/security reasons/i);
    expect(uploadMock).not.toHaveBeenCalled();
    expect(updateNonprofitMock).not.toHaveBeenCalled();
  });

  it('reports organization update failure cleanly when storage succeeded', async () => {
    updateNonprofitMock.mockResolvedValue({ data: null, error: new Error('rls') });
    const cleanPng = new File([VALID_1X1_PNG], 'logo.png', { type: 'image/png' });

    const result = await uploadNonprofitLogo({ nonprofitId: 'org-1', file: cleanPng });

    expect(result.data).toBeNull();
    expect(result.error?.message).toBe(
      'The image uploaded but the organization could not be updated.',
    );
  });
});
