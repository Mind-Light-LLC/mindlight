import { describe, expect, it, vi, beforeEach } from 'vitest';

const uploadMock = vi.fn();
const addMock = vi.fn();
const compressLogoMock = vi.fn();
const compressOrgImageMock = vi.fn();

vi.mock('./storage', () => ({
  storageApi: {
    upload: (...args: unknown[]) => uploadMock(...args),
  },
}));

vi.mock('./workspaceLibrary', () => ({
  addWorkspaceFile: (...args: unknown[]) => addMock(...args),
}));

vi.mock('./nonprofitLogoCompress', () => ({
  compressNonprofitLogo: (...args: unknown[]) => compressLogoMock(...args),
  compressOrganizationImage: (...args: unknown[]) => compressOrgImageMock(...args),
}));

vi.mock('@lib/uploadGuard', () => ({
  MAX_FILE_SIZE: 10 * 1024 * 1024,
  MAX_RAW_IMAGE_SIZE: 50 * 1024 * 1024,
  MAX_WORKSPACE_FILE_SIZE: 25 * 1024 * 1024,
  validateFile: (file: File, opts?: { maxSize?: number }) => {
    const cap = opts?.maxSize ?? 10 * 1024 * 1024;
    return file.size <= cap
      ? { valid: true, reason: null }
      : { valid: false, reason: 'File is too large.' };
  },
}));

import { uploadWorkspaceFile, isPublicMediaDoor, bucketForDoor } from './workspaceLibraryUpload';

beforeEach(() => {
  uploadMock.mockReset();
  addMock.mockReset();
  compressLogoMock.mockReset();
  compressOrgImageMock.mockReset();
  uploadMock.mockResolvedValue({ url: 'https://cdn/file.pdf', error: null });
  addMock.mockResolvedValue({ data: { id: 'new' }, error: null });
  compressLogoMock.mockImplementation(async (file: File) => file);
  compressOrgImageMock.mockImplementation(async (file: File) => file);
});

describe('uploadWorkspaceFile', () => {
  it('uploads private doors to the workspace prefix in nonprofit-assets and records metadata', async () => {
    const file = new File(['hello'], 'brochure.pdf', { type: 'application/pdf' });
    const result = await uploadWorkspaceFile({
      nonprofitId: 'org-1',
      file,
      source: 'files_panel',
      discipline: 'development',
      folder: 'marketing-materials',
    });

    expect(result.data?.id).toBe('new');
    expect(uploadMock).toHaveBeenCalledWith(
      'nonprofit-assets',
      expect.stringMatching(/^org-1\/workspace\/.+_brochure\.pdf$/),
      file,
      expect.objectContaining({ maxSize: 25 * 1024 * 1024 }),
    );
    expect(addMock).toHaveBeenCalledWith(
      expect.objectContaining({
        nonprofitId: 'org-1',
        title: 'brochure.pdf',
        storageBucket: 'nonprofit-assets',
        publicUrl: 'https://cdn/file.pdf',
        discipline: 'development',
        folder: 'marketing-materials',
      }),
    );
  });

  it('routes marketing doors to the public media bucket at the media prefix', async () => {
    const file = new File(['img'], 'gala cover.png', { type: 'image/png' });
    const result = await uploadWorkspaceFile({
      nonprofitId: 'org-1',
      file,
      source: 'event_header',
      discipline: 'events',
    });

    expect(result.error).toBeNull();
    expect(compressOrgImageMock).toHaveBeenCalledWith(file, 10 * 1024 * 1024);
    expect(uploadMock).toHaveBeenCalledWith(
      'nonprofit-public-media',
      expect.stringMatching(/^org-1\/media\/.+_gala-cover\.png$/),
      file,
      expect.objectContaining({ maxSize: 10 * 1024 * 1024, skipImageRecompress: true }),
    );
    expect(addMock).toHaveBeenCalledWith(
      expect.objectContaining({ storageBucket: 'nonprofit-public-media' }),
    );
  });

  it('accepts a 20MB raw organization image on public media doors and compresses it before storage upload', async () => {
    const rawPhoto = new File(['huge'], 'campus-hero.png', { type: 'image/png' });
    Object.defineProperty(rawPhoto, 'size', { value: 20 * 1024 * 1024 });
    const compressedWebp = new File(['small'], 'campus-hero.webp', { type: 'image/webp' });
    compressOrgImageMock.mockResolvedValue(compressedWebp);

    const result = await uploadWorkspaceFile({
      nonprofitId: 'org-1',
      file: rawPhoto,
      source: 'profile_background',
    });

    expect(result.error).toBeNull();
    expect(compressOrgImageMock).toHaveBeenCalledWith(rawPhoto, 10 * 1024 * 1024);
    expect(uploadMock).toHaveBeenCalledWith(
      'nonprofit-public-media',
      expect.stringMatching(/^org-1\/media\/.+_campus-hero\.webp$/),
      compressedWebp,
      expect.objectContaining({
        contentType: 'image/webp',
        maxSize: 10 * 1024 * 1024,
        skipImageRecompress: true,
      }),
    );
  });

  it('refuses a non-image on a marketing door without touching storage', async () => {
    const file = new File(['doc'], 'notes.pdf', { type: 'application/pdf' });
    const result = await uploadWorkspaceFile({
      nonprofitId: 'org-1',
      file,
      source: 'event_asset',
    });

    expect(result.data).toBeNull();
    expect(result.error?.message).toMatch(/image/i);
    expect(uploadMock).not.toHaveBeenCalled();
    expect(addMock).not.toHaveBeenCalled();
  });

  it('sends the org logo through logo normalization to nonprofit-logos under its 5MB bucket cap', async () => {
    const file = new File(['img'], 'mark.webp', { type: 'image/webp' });
    Object.defineProperty(file, 'size', { value: 9 * 1024 * 1024 });
    const normalizedPng = new File(['clean'], 'mark.png', { type: 'image/png' });
    compressLogoMock.mockResolvedValue(normalizedPng);

    await uploadWorkspaceFile({ nonprofitId: 'org-1', file, source: 'org_logo' });

    expect(compressLogoMock).toHaveBeenCalledWith(file);
    expect(uploadMock).toHaveBeenCalledWith(
      'nonprofit-logos',
      expect.stringMatching(/^org-1\/media\/.+_mark\.png$/),
      normalizedPng,
      expect.objectContaining({
        contentType: 'image/png',
        maxSize: 5 * 1024 * 1024,
        skipImageRecompress: true,
      }),
    );
    expect(addMock).toHaveBeenCalledWith(
      expect.objectContaining({
        storageBucket: 'nonprofit-logos',
        mimeType: 'image/png',
      }),
    );
  });

  it('routes the profile background to the public media bucket', async () => {
    const file = new File(['img'], 'bg.jpg', { type: 'image/jpeg' });
    await uploadWorkspaceFile({ nonprofitId: 'org-1', file, source: 'profile_background' });
    expect(uploadMock).toHaveBeenCalledWith(
      'nonprofit-public-media',
      expect.any(String),
      file,
      expect.any(Object),
    );
  });

  it('routes the program cover to the public media bucket', async () => {
    const file = new File(['img'], 'cover.png', { type: 'image/png' });
    await uploadWorkspaceFile({ nonprofitId: 'org-1', file, source: 'program_cover' });
    expect(uploadMock).toHaveBeenCalledWith(
      'nonprofit-public-media',
      expect.any(String),
      file,
      expect.any(Object),
    );
  });
});

describe('isPublicMediaDoor', () => {
  it('names every door whose images reach anonymous visitors', () => {
    for (const door of [
      'event_header',
      'event_asset',
      'program_cover',
      'org_logo',
      'profile_background',
    ] as const) {
      expect(isPublicMediaDoor(door)).toBe(true);
    }
  });

  it('leaves private doors private', () => {
    for (const door of [
      'files_panel',
      'phil_chat',
      'compliance',
      'expense_receipt',
      'resume',
    ] as const) {
      expect(isPublicMediaDoor(door)).toBe(false);
      expect(bucketForDoor(door)).toBe('nonprofit-assets');
    }
  });
});
