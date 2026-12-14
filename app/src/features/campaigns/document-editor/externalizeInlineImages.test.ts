import { describe, expect, it, vi } from 'vitest';
import { externalizeInlineImages, dataUrlToFile } from './externalizeInlineImages';

/** A 1x1 gif, small enough to write inline. */
const GIF = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==';

describe('dataUrlToFile', () => {
  it('decodes a data URL into a typed File', () => {
    const file = dataUrlToFile(GIF, 'image/gif', 'x.gif');
    expect(file).toBeInstanceOf(File);
    expect(file?.type).toBe('image/gif');
    expect(file?.size).toBeGreaterThan(0);
  });

  it('returns null rather than throwing on malformed input', () => {
    expect(dataUrlToFile('not-a-data-url', 'image/gif', 'x.gif')).toBeNull();
    expect(
      dataUrlToFile('data:image/gif;base64,!!!!not base64!!!!', 'image/gif', 'x.gif'),
    ).toBeNull();
  });
});

describe('externalizeInlineImages', () => {
  it('leaves html with no inline images untouched and uploads nothing', async () => {
    const upload = vi.fn();
    const html = '<p>Hello</p><img src="https://cdn/already.png">';
    const result = await externalizeInlineImages(html, upload, new Map());
    expect(result).toEqual({ html, uploaded: 0, failed: 0 });
    expect(upload).not.toHaveBeenCalled();
  });

  it('replaces each inline image with its stored URL', async () => {
    const upload = vi.fn().mockResolvedValue('https://cdn/stored.gif');
    const html = `<p>a</p><img src="${GIF}" alt="x"><p>b</p>`;
    const result = await externalizeInlineImages(html, upload, new Map());

    expect(result.uploaded).toBe(1);
    expect(result.html).toContain('src="https://cdn/stored.gif"');
    expect(result.html).not.toContain('data:image');
    expect(result.html).toContain('alt="x"');
  });

  it('uploads once per distinct image, however many autosaves run', async () => {
    // The editor keeps its inline copy, so the same base64 arrives on every
    // autosave. Without the cache each pass would re-upload the same bytes.
    const upload = vi.fn().mockResolvedValue('https://cdn/stored.gif');
    const seen = new Map<string, string>();
    const html = `<img src="${GIF}">`;

    await externalizeInlineImages(html, upload, seen);
    await externalizeInlineImages(html, upload, seen);
    const third = await externalizeInlineImages(html, upload, seen);

    expect(upload).toHaveBeenCalledTimes(1);
    expect(third.html).toContain('https://cdn/stored.gif');
  });

  it('replaces every occurrence of a repeated image', async () => {
    const upload = vi.fn().mockResolvedValue('https://cdn/stored.gif');
    const html = `<img src="${GIF}"><img src="${GIF}">`;
    const result = await externalizeInlineImages(html, upload, new Map());

    expect(upload).toHaveBeenCalledTimes(1);
    expect(result.html.match(/https:\/\/cdn\/stored\.gif/g)).toHaveLength(2);
    expect(result.html).not.toContain('data:image');
  });

  it('handles several distinct images in one document', async () => {
    const upload = vi
      .fn()
      .mockResolvedValueOnce('https://cdn/one.gif')
      .mockResolvedValueOnce('https://cdn/two.png');
    const result = await externalizeInlineImages(
      `<img src="${GIF}"><img src="${PNG}">`,
      upload,
      new Map(),
    );

    expect(result.uploaded).toBe(2);
    expect(result.html).toContain('https://cdn/one.gif');
    expect(result.html).toContain('https://cdn/two.png');
  });

  it('keeps an image inline when its upload fails, rather than dropping it', async () => {
    // A bigger row beats a hole in someone's fundraising appeal.
    const upload = vi.fn().mockResolvedValue(null);
    const result = await externalizeInlineImages(`<p>a</p><img src="${GIF}">`, upload, new Map());

    expect(result.failed).toBe(1);
    expect(result.uploaded).toBe(0);
    expect(result.html).toContain('data:image/gif');
  });
});
