import { beforeEach, describe, expect, it, vi } from 'vitest';

const invoke = vi.fn();
const uploadToSignedUrl = vi.fn();
const compress = vi.fn();

vi.mock('../client', () => {
  const api = {
    invoke: (...args: unknown[]) => invoke(...args),
    supabase: { storage: { from: () => ({ uploadToSignedUrl }) } },
  };
  return { api, default: api };
});

vi.mock('browser-image-compression', () => ({
  default: (...args: unknown[]) => compress(...args),
}));

import { captureLinkUrl, listCaptureLinks, sendCapturedFile } from './mediaCapture';

/**
 * The guest half of an ANONYMOUS WRITE PATH, pinned at the seam where the
 * browser meets the Edge function.
 *
 * What these assert is not "the happy path works". It is the three properties
 * that make the path safe, each of which is invisible to a happy-path test:
 *
 *   1. The browser NEVER names an organization. If a `nonprofitId` ever appeared
 *      in one of these payloads it would be a field an attacker could steer, and
 *      the whole "the org comes off the token's row" argument would be fiction.
 *   2. The path uploaded to is the one the SERVER chose, not one composed here.
 *   3. A failure is reported, never swallowed. `api.invoke` resolves rather than
 *      throwing, so an unchecked `error` reads as success.
 */

const file = (name: string, type: string) => new File([new Uint8Array([1, 2, 3])], name, { type });

beforeEach(() => {
  vi.clearAllMocks();
  // Default: compression is a no-op passthrough. Individual tests override.
  compress.mockImplementation((input: File) => Promise.resolve(input));
});

describe('captureLinkUrl', () => {
  it('points at the public sender, with the token escaped', () => {
    expect(captureLinkUrl('abc-123', 'https://mindlight.studio')).toBe(
      'https://mindlight.studio/send/abc-123',
    );
    expect(captureLinkUrl('a/b+c', 'https://mindlight.studio')).toBe(
      'https://mindlight.studio/send/a%2Fb%2Bc',
    );
  });
});

describe('sendCapturedFile', () => {
  it('never sends an organization id in any payload', async () => {
    invoke.mockResolvedValue({
      data: {
        bucket: 'nonprofit-assets',
        path: 'org-1/media/x_a.webp',
        uploadToken: 't',
        remaining: 4,
      },
      error: null,
    });
    uploadToSignedUrl.mockResolvedValue({ error: null });

    await sendCapturedFile('tok', file('a.webp', 'image/webp'));

    expect(invoke).toHaveBeenCalledTimes(2);
    for (const [fn, body] of invoke.mock.calls as Array<[string, Record<string, unknown>]>) {
      expect(fn).toBe('media-capture');
      // The one field that must not exist. Its absence is what makes the org
      // unforgeable rather than merely validated.
      expect(body).not.toHaveProperty('nonprofitId');
      expect(body).not.toHaveProperty('nonprofit_id');
      expect(body.token).toBe('tok');
    }
  });

  it('uploads to the path the server chose and records that same path', async () => {
    const serverPath = 'org-1/media/9f_photo.webp';
    invoke.mockResolvedValue({
      data: { bucket: 'nonprofit-assets', path: serverPath, uploadToken: 'up', remaining: 3 },
      error: null,
    });
    uploadToSignedUrl.mockResolvedValue({ error: null });

    await sendCapturedFile('tok', file('photo.webp', 'image/webp'));

    expect(uploadToSignedUrl).toHaveBeenCalledWith(serverPath, 'up', expect.anything(), {
      contentType: 'image/webp',
    });
    expect(invoke.mock.calls[1][1]).toMatchObject({ action: 'complete', path: serverPath });
  });

  it('reports a refused claim instead of uploading anything', async () => {
    invoke.mockResolvedValueOnce({ data: null, error: { message: 'This link is not working.' } });

    const res = await sendCapturedFile('tok', file('a.webp', 'image/webp'));

    expect(res.error?.message).toBe('This link is not working.');
    expect(uploadToSignedUrl).not.toHaveBeenCalled();
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it('reports a failed byte upload and does not record a row for it', async () => {
    invoke.mockResolvedValue({
      data: {
        bucket: 'nonprofit-assets',
        path: 'org-1/media/x.webp',
        uploadToken: 't',
        remaining: 2,
      },
      error: null,
    });
    uploadToSignedUrl.mockResolvedValue({ error: { message: 'network' } });

    const res = await sendCapturedFile('tok', file('a.webp', 'image/webp'));

    expect(res.error).not.toBeNull();
    // A `complete` here would put a library row in front of bytes that never
    // arrived.
    expect(invoke).toHaveBeenCalledTimes(1);
    // The slot is already spent, and the caller is told so rather than left to
    // assume the count is unchanged.
    expect(res.remaining).toBe(2);
  });

  it('transcodes an iPhone HEIC to webp, because the bucket refuses HEIC', async () => {
    compress.mockResolvedValue(new Blob([new Uint8Array([9])], { type: 'image/webp' }));
    invoke.mockResolvedValue({
      data: {
        bucket: 'nonprofit-assets',
        path: 'org-1/media/x.webp',
        uploadToken: 't',
        remaining: 1,
      },
      error: null,
    });
    uploadToSignedUrl.mockResolvedValue({ error: null });

    await sendCapturedFile('tok', file('IMG_0042.HEIC', 'image/heic'));

    expect(compress).toHaveBeenCalled();
    expect(invoke.mock.calls[0][1]).toMatchObject({
      action: 'prepare',
      mimeType: 'image/webp',
      fileName: 'IMG_0042.webp',
    });
  });

  it('leaves video alone rather than re-encoding it in a browser', async () => {
    invoke.mockResolvedValue({
      data: {
        bucket: 'nonprofit-assets',
        path: 'org-1/media/x.mp4',
        uploadToken: 't',
        remaining: 1,
      },
      error: null,
    });
    uploadToSignedUrl.mockResolvedValue({ error: null });

    await sendCapturedFile('tok', file('clip.mp4', 'video/mp4'));

    expect(compress).not.toHaveBeenCalled();
    expect(invoke.mock.calls[0][1]).toMatchObject({ mimeType: 'video/mp4', fileName: 'clip.mp4' });
  });

  it('falls back to the original file when compression throws', async () => {
    compress.mockRejectedValue(new Error('canvas unavailable'));
    invoke.mockResolvedValue({
      data: {
        bucket: 'nonprofit-assets',
        path: 'org-1/media/x.png',
        uploadToken: 't',
        remaining: 1,
      },
      error: null,
    });
    uploadToSignedUrl.mockResolvedValue({ error: null });

    const res = await sendCapturedFile('tok', file('a.png', 'image/png'));

    // Fail soft: `prepare` refuses anything the bucket would refuse anyway, so
    // the honest move is to let the server say no rather than to give up here.
    expect(res.error).toBeNull();
    expect(invoke.mock.calls[0][1]).toMatchObject({ mimeType: 'image/png', fileName: 'a.png' });
  });
});

describe('listCaptureLinks', () => {
  it('returns the links, and an empty list rather than null on success', async () => {
    invoke.mockResolvedValueOnce({ data: {}, error: null });
    await expect(listCaptureLinks('org-1')).resolves.toEqual({ data: [], error: null });
  });

  it('surfaces an error rather than reporting an empty library', async () => {
    invoke.mockResolvedValueOnce({ data: null, error: { message: 'nope' } });
    const res = await listCaptureLinks('org-1');
    expect(res.data).toBeNull();
    expect(res.error?.message).toBe('nope');
  });
});
