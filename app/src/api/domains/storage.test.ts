import { describe, it, expect, vi, beforeEach } from 'vitest';
import storageApi, {
  PHIL_ATTACHMENT_MAX_IMAGE_BYTES,
  PHIL_ATTACHMENT_MAX_PDF_BYTES,
  nonprofitAssetPathFromUrl,
  resolveNonprofitAssetUrl,
  resolveNonprofitAssetUrls,
  validatePhilAttachmentFile,
} from './storage';

const mocks = vi.hoisted(() => ({
  upload: vi.fn(),
  remove: vi.fn(),
  createSignedUrl: vi.fn(),
  createSignedUrls: vi.fn(),
}));

vi.mock('@api/client', () => ({
  default: {
    upload: mocks.upload,
    supabase: {
      storage: {
        from: vi.fn(() => ({
          remove: mocks.remove,
          createSignedUrl: mocks.createSignedUrl,
          createSignedUrls: mocks.createSignedUrls,
        })),
      },
    },
  },
}));

describe('storageApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('uploadAsset calls api.upload with correct bucket', async () => {
    const path = 'test/path.jpg';
    const file = new Blob(['test'], { type: 'image/jpeg' });
    const options = { contentType: 'image/jpeg' };

    await storageApi.uploadAsset(path, file, options);
    expect(mocks.upload).toHaveBeenCalledWith('nonprofit-assets', path, file, options);
  });

  it('uploadAvatar calls api.upload with avatars bucket', async () => {
    const fileName = 'avatar.png';
    const file = new Blob(['avatar'], { type: 'image/png' });

    await storageApi.uploadAvatar(fileName, file);

    expect(mocks.upload).toHaveBeenCalledWith('avatars', fileName, file);
  });

  it('upload calls api.upload with custom bucket', async () => {
    const bucket = 'custom-bucket';
    const path = 'path/file.txt';
    const file = new Blob(['custom'], { type: 'text/plain' });
    const options = { cacheControl: '3600' };

    await storageApi.upload(bucket, path, file, options);

    expect(mocks.upload).toHaveBeenCalledWith(bucket, path, file, options);
  });

  it('accepts images and multi-format documents with 25MB limits', () => {
    expect(validatePhilAttachmentFile(new File(['x'], 'photo.png', { type: 'image/png' }))).toEqual(
      expect.objectContaining({
        ok: true,
        kind: 'image',
        maxSize: PHIL_ATTACHMENT_MAX_IMAGE_BYTES,
      }),
    );
    expect(PHIL_ATTACHMENT_MAX_IMAGE_BYTES).toBe(25 * 1024 * 1024);
    for (const [name, type] of [
      ['grant.pdf', 'application/pdf'],
      ['notes.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
      ['audit.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
      ['donors.csv', 'text/csv'],
      ['readme.txt', 'text/plain'],
      ['charter.md', 'text/markdown'],
      ['fallback-empty-mime.md', ''],
    ] as const) {
      expect(validatePhilAttachmentFile(new File(['x'], name, { type }))).toEqual(
        expect.objectContaining({
          ok: true,
          kind: 'document',
          maxSize: PHIL_ATTACHMENT_MAX_PDF_BYTES,
        }),
      );
    }
    for (const [legacyName, legacyType] of [
      ['legacy.doc', 'application/msword'],
      ['budget.xls', 'application/vnd.ms-excel'],
      ['empty-mime-legacy.doc', ''],
    ] as const) {
      expect(validatePhilAttachmentFile(new File(['x'], legacyName, { type: legacyType }))).toEqual(
        {
          ok: false,
          message:
            'Legacy .doc and .xls files cannot be read directly. Save the file as .docx, .xlsx, .pdf, or .csv and attach it again.',
        },
      );
    }
    expect(
      validatePhilAttachmentFile(
        new File(['x'], 'installer.exe', { type: 'application/x-msdownload' }),
      ),
    ).toEqual(expect.objectContaining({ ok: false }));
  });

  it('rejects images above 25MB and documents above 25MB while allowing 10MB scans', () => {
    const mediumScan = new File([new Uint8Array(10 * 1024 * 1024)], 'scan.png', {
      type: 'image/png',
    });
    const image = new File([new Uint8Array(PHIL_ATTACHMENT_MAX_IMAGE_BYTES + 1)], 'large.png', {
      type: 'image/png',
    });
    const pdf = new File([new Uint8Array(PHIL_ATTACHMENT_MAX_PDF_BYTES + 1)], 'large.pdf', {
      type: 'application/pdf',
    });
    expect(validatePhilAttachmentFile(mediumScan)).toEqual(expect.objectContaining({ ok: true }));
    expect(validatePhilAttachmentFile(image)).toEqual(
      expect.objectContaining({ ok: false, message: expect.stringContaining('25MB') }),
    );
    expect(validatePhilAttachmentFile(pdf)).toEqual(
      expect.objectContaining({ ok: false, message: expect.stringContaining('25MB') }),
    );
  });

  it('uploads allowed image and Office/CSV attachments with clean storage extensions', async () => {
    mocks.upload.mockResolvedValue({ error: null });
    const file = new File(['image'], 'photo.jpg', { type: 'image/jpeg' });

    const result = await storageApi.uploadPhilAttachment(file, 'np-1', 'user-1');

    expect(result).toEqual({
      ok: true,
      ref: expect.objectContaining({
        kind: 'image',
        mediaType: 'image/jpeg',
        storagePath: expect.stringMatching(/^np-1\/user-1\/.+\.jpg$/),
      }),
    });
    expect(mocks.upload).toHaveBeenCalledWith(
      'phil-attachments',
      expect.stringMatching(/^np-1\/user-1\/.+\.jpg$/),
      file,
      {
        skipImageRecompress: true,
        contentType: 'image/jpeg',
        maxSize: PHIL_ATTACHMENT_MAX_IMAGE_BYTES,
      },
    );

    const docx = new File(['docx-bytes'], 'All Peoples Basic Info.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    const docxRes = await storageApi.uploadPhilAttachment(docx, 'np-1', 'user-1');
    expect(docxRes).toEqual({
      ok: true,
      ref: expect.objectContaining({
        kind: 'document',
        mediaType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        storagePath: expect.stringMatching(/^np-1\/user-1\/.+\.docx$/),
        fileName: 'All Peoples Basic Info.docx',
      }),
    });

    const xlsx = new File(['sheet'], 'schedule.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const xlsxRes = await storageApi.uploadPhilAttachment(xlsx, 'np-1', 'user-1');
    expect(xlsxRes).toEqual({
      ok: true,
      ref: expect.objectContaining({
        kind: 'document',
        mediaType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        storagePath: expect.stringMatching(/^np-1\/user-1\/.+\.xlsx$/),
        fileName: 'schedule.xlsx',
      }),
    });
  });

  it('deletes the transient object after the turn', async () => {
    mocks.remove.mockResolvedValue({ error: null });

    await storageApi.removePhilAttachment('np-1/user-1/file.pdf');

    expect(mocks.remove).toHaveBeenCalledWith(['np-1/user-1/file.pdf']);
  });
});

describe('resolveNonprofitAssetUrl URL scheme safety', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('extracts decoded object paths only from valid http(s) nonprofit-assets URLs', () => {
    expect(
      nonprofitAssetPathFromUrl(
        'https://proj.supabase.co/storage/v1/object/public/nonprofit-assets/org-1/doc%201.pdf?download=1',
      ),
    ).toBe('org-1/doc 1.pdf');
    expect(
      nonprofitAssetPathFromUrl(
        'javascript://x/storage/v1/object/public/nonprofit-assets/org-1/doc.pdf',
      ),
    ).toBeNull();
  });

  it('signs stored public-form nonprofit-assets URLs and valid raw storage object paths', async () => {
    mocks.createSignedUrl.mockResolvedValue({
      data: {
        signedUrl:
          'https://proj.supabase.co/storage/v1/object/sign/nonprofit-assets/org-1/doc.pdf?token=abc',
      },
      error: null,
    });

    await expect(
      resolveNonprofitAssetUrl(
        'https://proj.supabase.co/storage/v1/object/public/nonprofit-assets/org-1/doc.pdf',
      ),
    ).resolves.toBe(
      'https://proj.supabase.co/storage/v1/object/sign/nonprofit-assets/org-1/doc.pdf?token=abc',
    );

    await expect(resolveNonprofitAssetUrl('org-1/doc.pdf')).resolves.toBe(
      'https://proj.supabase.co/storage/v1/object/sign/nonprofit-assets/org-1/doc.pdf?token=abc',
    );
    expect(mocks.createSignedUrl).toHaveBeenCalledTimes(2);
  });

  it('falls back to raw object path or safe http(s) URL when signing fails or URL is external', async () => {
    mocks.createSignedUrl.mockResolvedValue({
      data: null,
      error: { message: 'not authorized' },
    });

    await expect(resolveNonprofitAssetUrl('org-1/doc.pdf')).resolves.toBe('org-1/doc.pdf');
    await expect(
      resolveNonprofitAssetUrl('https://cdn.mindlight.studio/public/logo.png'),
    ).resolves.toBe('https://cdn.mindlight.studio/public/logo.png');
  });

  it.each([
    'javascript:alert(document.cookie)',
    '  JAVASCRIPT:alert(1)',
    'java\nscript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
    'blob:https://mindlight.studio/1234',
    '//evil.example/payload',
    'javascript://evil/storage/v1/object/public/nonprofit-assets/org-1/doc.pdf',
  ])(
    'rejects dangerous scheme or protocol-relative URL %s in single and batch resolvers',
    async (unsafe) => {
      await expect(resolveNonprofitAssetUrl(unsafe)).resolves.toBeNull();
      await expect(
        resolveNonprofitAssetUrls([unsafe, 'https://cdn.mindlight.studio/safe.pdf', null]),
      ).resolves.toEqual([null, 'https://cdn.mindlight.studio/safe.pdf', null]);
      expect(mocks.createSignedUrl).not.toHaveBeenCalled();
      expect(mocks.createSignedUrls).not.toHaveBeenCalled();
    },
  );
});
