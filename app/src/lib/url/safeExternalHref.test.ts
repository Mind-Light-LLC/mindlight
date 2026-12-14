import { describe, expect, it } from 'vitest';
import { safeExternalHref } from './safeExternalHref';

describe('safeExternalHref', () => {
  it('hands back an explicit http(s) URL exactly as stored, only trimmed', () => {
    for (const url of [
      'https://example.org',
      'https://give.example.org/campaign/740121/donate?utm=map#top',
      'http://example.org/',
      'HTTPS://Example.org/Path',
    ]) {
      expect(safeExternalHref(url)).toBe(url);
    }
    expect(safeExternalHref('  https://example.org/a \n')).toBe('https://example.org/a');
  });

  it('refuses every script-capable or non-web scheme, however it is spelled', () => {
    for (const url of [
      'javascript:alert(1)',
      'JavaScript:alert(1)',
      ' javascript:alert(1)',
      '\tjavascript:alert(1)',
      'java\nscript:alert(1)',
      '\u0000javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox(1)',
      'file:///etc/passwd',
      'blob:https://example.org/0b6c',
      'mailto:hello@example.org',
    ]) {
      expect(safeExternalHref(url), JSON.stringify(url)).toBeUndefined();
    }
  });

  it('gives no link for a value that does not spell out http(s)://, as every local copy did', () => {
    for (const value of [
      'example.org',
      'example.org/donate',
      '//example.org/p',
      'https:example.org',
      '/relative/path',
      '#top',
      'N/A',
    ]) {
      expect(safeExternalHref(value), value).toBeUndefined();
    }
  });

  it('gives no link for an http(s) prefix that does not parse to a host', () => {
    for (const value of ['https://', 'http:///', 'https:// bad host']) {
      expect(safeExternalHref(value), value).toBeUndefined();
    }
  });

  it('treats empty and non-string values as no link', () => {
    for (const value of ['', '   ', null, undefined, 42, {}]) {
      expect(safeExternalHref(value)).toBeUndefined();
    }
  });
});
