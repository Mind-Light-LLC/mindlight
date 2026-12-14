import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Blob as NodeBlob } from 'node:buffer';
import { readFileSync } from 'node:fs';
import { webcrypto, createHash } from 'node:crypto';
import { resolve } from 'node:path';
import type { DocumentTheme, ReportAssetSnapshot } from '@features/artifacts';
import {
  assertReportTextSupported,
  captureReportBrand,
  loadReportFonts,
  UnsupportedReportTextError,
  verifyCapturedReportLogo,
  type ReportFontStyle,
} from './index';

const png = Uint8Array.from(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
  ),
);
const theme: DocumentTheme = {
  orgName: 'Nárika',
  logoUrl: 'https://mindlight.studio/logo.png',
  accent: '#87ae73',
  accentInk: '#516846',
  fontHeading: 'Fraunces',
  fontBody: 'Manrope',
  ground: '#ffffff',
  ink: '#14110b',
};
const styles: ReportFontStyle[] = ['normal', 'bold', 'italic', 'bolditalic'];
const names = { normal: 'Regular', bold: 'Bold', italic: 'Italic', bolditalic: 'BoldItalic' };
const digest = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const fontPath = (name: string) =>
  resolve(process.cwd(), 'src/lib/export/reportAssets/fonts', name);
const blob = (bytes = png, type = 'image/png') => new NodeBlob([bytes], { type }) as Blob;
const snapshot = (bytes = png): ReportAssetSnapshot => ({
  state: 'captured',
  sourceUrl: theme.logoUrl,
  sha256: digest(bytes),
  dataUrl: `data:image/png;base64,${Buffer.from(bytes).toString('base64')}`,
});
const decoder = vi.fn(async () => ({ width: 1, height: 1, close: vi.fn() }));
const fetcher = vi.fn();

beforeEach(() => {
  vi.stubGlobal('Blob', NodeBlob);
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('createImageBitmap', decoder);
  vi.stubGlobal('fetch', fetcher);
  decoder.mockReset().mockResolvedValue({ width: 1, height: 1, close: vi.fn() });
  fetcher.mockReset().mockImplementation(async (url: string) => {
    const name = /LiberationSans-[A-Za-z]+\.ttf/.exec(String(url))?.[0];
    if (!name) throw new Error('Unexpected font path');
    const bytes = readFileSync(fontPath(name));
    return new Response(bytes);
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('captureReportBrand', () => {
  it('copies the theme, preserves both accent colors and captures a verified logo', async () => {
    const input = { ...theme };
    const result = await captureReportBrand(input, blob());
    input.orgName = 'Changed';
    expect(result.brand.theme).toEqual({
      ...theme,
      fontHeading: 'Liberation Sans',
      fontBody: 'Liberation Sans',
    });
    expect(result.brand.fontStatus).toBe('fallback');
    expect(result.brand.logo).toEqual(snapshot());
    expect(result.issues.map((i) => i.code)).toContain('FONT_FALLBACK');
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('records a deliberately missing logo without fetching it', async () => {
    const result = await captureReportBrand({ ...theme, logoUrl: null });
    expect(result.brand.logo).toEqual({
      state: 'missing',
      sourceUrl: null,
      sha256: null,
      dataUrl: null,
    });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('records a configured but unavailable logo as unresolved', async () => {
    const result = await captureReportBrand(theme);
    expect(result.brand.logo.state).toBe('unresolved');
    expect(result.brand.logo.sourceUrl).toBe(theme.logoUrl);
    expect(result.issues.map((i) => i.code)).toContain('LOGO_UNRESOLVED');
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('does not accept an SVG declared as a PNG', async () => {
    const result = await captureReportBrand(theme, blob(new TextEncoder().encode('<svg/>')));
    expect(result.brand.logo.state).toBe('unresolved');
    expect(decoder).not.toHaveBeenCalled();
  });

  it('does not decode a file over 1 MiB', async () => {
    const result = await captureReportBrand(theme, blob(new Uint8Array(1024 * 1024 + 1)));
    expect(result.issues.map((i) => i.code)).toContain('LOGO_SIZE');
    expect(decoder).not.toHaveBeenCalled();
  });
});

describe('verifyCapturedReportLogo', () => {
  it('returns exact independent bytes, digest and browser-verified dimensions', async () => {
    const result = await verifyCapturedReportLogo(snapshot());
    expect(result.issues).toEqual([]);
    expect(result.value).toMatchObject({
      mime: 'image/png',
      width: 1,
      height: 1,
      sha256: digest(png),
    });
    const bytes = result.value!.bytes;
    bytes[0] = 0;
    expect(result.value!.bytes).toEqual(png);
    expect(decoder).toHaveBeenCalledOnce();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('refuses a mismatched digest before browser decoding', async () => {
    const result = await verifyCapturedReportLogo({ ...snapshot(), sha256: '0'.repeat(64) });
    expect(result.value).toBeNull();
    expect(result.issues[0].code).toBe('LOGO_DIGEST');
    expect(decoder).not.toHaveBeenCalled();
  });

  it.each([
    [4097, 1],
    [4096, 4096],
    [0, 1],
  ])('bounds dimensions %i x %i before decoding', async (w, h) => {
    const bytes = png.slice();
    const view = new DataView(bytes.buffer);
    view.setUint32(16, w);
    view.setUint32(20, h);
    const result = await verifyCapturedReportLogo(snapshot(bytes));
    expect(result.value).toBeNull();
    expect(result.issues[0].code).toBe('LOGO_DIMENSIONS');
    expect(decoder).not.toHaveBeenCalled();
  });

  it.each([
    'data:image/svg+xml;base64,PHN2Zy8+',
    'data:image/png;base64,%%%%',
    'https://mindlight.studio/logo.png',
  ])('refuses unsafe encoded input %s', async (dataUrl) => {
    const result = await verifyCapturedReportLogo({ ...snapshot(), dataUrl });
    expect(result.value).toBeNull();
    expect(decoder).not.toHaveBeenCalled();
  });

  it('rejects excessive base64 before allocation and decoding', async () => {
    const result = await verifyCapturedReportLogo({
      ...snapshot(),
      dataUrl: `data:image/png;base64,${'A'.repeat(1_398_108)}`,
    });
    expect(result.value).toBeNull();
    expect(result.issues[0].code).toBe('LOGO_SIZE');
    expect(decoder).not.toHaveBeenCalled();
  });

  it('rejects a truncated image even if its stored digest matches', async () => {
    const result = await verifyCapturedReportLogo(snapshot(png.slice(0, 25)));
    expect(result.value).toBeNull();
    expect(decoder).not.toHaveBeenCalled();
  });

  it('fails closed when the real browser decoder rejects the file', async () => {
    decoder.mockRejectedValueOnce(new Error('decode failed'));
    const result = await verifyCapturedReportLogo(snapshot());
    expect(result.value).toBeNull();
    expect(result.issues[0].code).toBe('LOGO_DECODE');
  });

  it('rejects inconsistent decoded dimensions and closes the image', async () => {
    const close = vi.fn();
    decoder.mockResolvedValueOnce({ width: 2, height: 1, close });
    const result = await verifyCapturedReportLogo(snapshot());
    expect(result.value).toBeNull();
    expect(close).toHaveBeenCalledOnce();
  });

  it('reports unavailable digest verification rather than pretending capture succeeded', async () => {
    vi.stubGlobal('crypto', {});
    const result = await verifyCapturedReportLogo(snapshot());
    expect(result.value).toBeNull();
    expect(result.issues[0].code).toBe('ASSET_CRYPTO_UNAVAILABLE');
  });
});

describe('loadReportFonts and text support', () => {
  it('verifies all four real font files and provides immutable independent data', async () => {
    const result = await loadReportFonts();
    expect(result.issues).toEqual([]);
    expect(result.value!.family).toBe('Liberation Sans');
    for (const style of styles) {
      const face = result.value!.faces[style];
      const original = readFileSync(fontPath(`LiberationSans-${names[style]}.ttf`));
      expect(face.sha256).toBe(digest(original));
      expect(face.bytes).toEqual(new Uint8Array(original));
      face.bytes[0] = 255;
      expect(face.bytes[0]).toBe(0);
      expect(face.cmap[65]).toBeGreaterThan(0);
      expect(Object.isFrozen(face.cmap)).toBe(true);
    }
  });

  it('uses the vendored assets, with no public directory or remote font service', async () => {
    const result = await loadReportFonts();
    expect(result.value).not.toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(4);
    for (const [url] of fetcher.mock.calls) {
      expect(url).toContain('/reportAssets/fonts/LiberationSans-');
      expect(url).not.toMatch(/^https?:/);
    }
  });

  it('rejects a changed font instead of returning a partial set', async () => {
    fetcher.mockResolvedValueOnce(new Response(new Uint8Array(50)));
    const result = await loadReportFonts();
    expect(result.value).toBeNull();
    expect(result.issues[0].code).toBe('FONT_DIGEST');
  });

  it('makes a failed font download recoverable', async () => {
    fetcher.mockResolvedValueOnce(new Response(null, { status: 404 }));
    const result = await loadReportFonts();
    expect(result.value).toBeNull();
    expect(result.issues[0].code).toBe('FONT_LOAD');
  });

  it('honors an aborted load without making requests', async () => {
    const controller = new AbortController();
    controller.abort();
    const result = await loadReportFonts(controller.signal);
    expect(result.value).toBeNull();
    expect(result.issues[0].code).toBe('ASSET_ABORTED');
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('preserves supported accents, Greek, Cyrillic, currencies and negative amounts in every face', async () => {
    const fonts = (await loadReportFonts()).value!;
    for (const style of styles) {
      expect(() =>
        assertReportTextSupported(
          'Nárika café Ελληνικά Кириллица $ € £ ¥ −125.50\n\t',
          fonts,
          style,
        ),
      ).not.toThrow();
    }
  });

  it.each([
    ['A😀', 'supplementary', 0x1f600],
    ['Ae\u0301', 'combining', 0x301],
    ['Aשלום', 'rtl', 0x5e9],
    ['Aالعربية', 'rtl', 0x627],
    ['Aक', 'shaping', 0x915],
    ['A\ue000', 'unmapped', 0xe000],
    ['A\u200d', 'shaping', 0x200d],
    ['A\u202e', 'rtl', 0x202e],
  ])('identifies unsupported text %s before rendering', async (text, reason, codePoint) => {
    const fonts = (await loadReportFonts()).value!;
    let failure: unknown;
    try {
      assertReportTextSupported(text, fonts, 'bolditalic');
    } catch (error) {
      failure = error;
    }
    expect(failure).toBeInstanceOf(UnsupportedReportTextError);
    expect(failure).toMatchObject({
      reason,
      codePoint,
      style: 'bolditalic',
      position: text.indexOf(String.fromCodePoint(Number(codePoint))),
    });
  });
});
