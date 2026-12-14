import { beforeEach, describe, expect, it, vi } from 'vitest';

const invokeMock = vi.fn();

vi.mock('@api/client', () => ({
  default: {
    invoke: (...args: unknown[]) => invokeMock(...args),
  },
}));

import {
  intelligenceApiWebsiteImportMethods,
  normalizeWebsiteImportUrl,
  parseWebsiteImportQueueResponse,
  parseWebsiteImportSuggestion,
} from './websiteImportQueue';

describe('normalizeWebsiteImportUrl', () => {
  it('adds https when the admin typed a bare host', () => {
    expect(normalizeWebsiteImportUrl('example.org')).toBe('https://example.org/');
  });

  it('keeps an explicit scheme and path', () => {
    expect(normalizeWebsiteImportUrl('http://example.org/programs')).toBe(
      'http://example.org/programs',
    );
  });

  it('rejects input that is not a host', () => {
    expect(normalizeWebsiteImportUrl('')).toBeNull();
    expect(normalizeWebsiteImportUrl('   ')).toBeNull();
    expect(normalizeWebsiteImportUrl('localhost')).toBeNull();
    expect(normalizeWebsiteImportUrl('not a url')).toBeNull();
    expect(normalizeWebsiteImportUrl('example.')).toBeNull();
  });

  it('rejects a non-http scheme so nothing but a public page is ever requested', () => {
    expect(normalizeWebsiteImportUrl('file:///etc/passwd')).toBeNull();
    expect(normalizeWebsiteImportUrl('javascript:alert(1)')).toBeNull();
  });
});

describe('parseWebsiteImportSuggestion', () => {
  it('reads a profile suggestion', () => {
    expect(
      parseWebsiteImportSuggestion({
        ok: true,
        suggestedUrl: 'https://example.org',
        source: 'profile',
        confidence: 1,
      }),
    ).toEqual({ suggestedUrl: 'https://example.org', source: 'profile', confidence: 1 });
  });

  it('reports no suggestion when the url is absent, whatever the source claims', () => {
    expect(
      parseWebsiteImportSuggestion({ ok: true, suggestedUrl: null, source: 'inferred' }),
    ).toEqual({ suggestedUrl: null, source: 'none', confidence: 0 });
  });

  it('falls back to none on an unreadable payload', () => {
    expect(parseWebsiteImportSuggestion(null)).toEqual({
      suggestedUrl: null,
      source: 'none',
      confidence: 0,
    });
    expect(parseWebsiteImportSuggestion('nope')).toEqual({
      suggestedUrl: null,
      source: 'none',
      confidence: 0,
    });
  });
});

describe('parseWebsiteImportQueueResponse', () => {
  const SITE = 'https://example.org/';

  it('reports the drafts a green run staged', () => {
    const result = parseWebsiteImportQueueResponse(
      {
        data: {
          ok: true,
          orchestrationRunId: 'run-1',
          siteUrl: SITE,
          programsSeen: 5,
          workItemIds: ['wi-1', 'wi-2'],
          workItemCount: 2,
          duplicateUrlWarning: null,
        },
        error: null,
      },
      SITE,
    );
    expect(result).toEqual({
      ok: true,
      error: null,
      queued: {
        orchestrationRunId: 'run-1',
        siteUrl: SITE,
        programsSeen: 5,
        workItemIds: ['wi-1', 'wi-2'],
        workItemCount: 2,
        previouslyImportedAt: null,
      },
    });
  });

  it('surfaces the repeat-import window so a no-op run is not read as an empty site', () => {
    const result = parseWebsiteImportQueueResponse(
      {
        data: {
          ok: true,
          orchestrationRunId: 'run-2',
          siteUrl: SITE,
          programsSeen: 4,
          workItemIds: [],
          workItemCount: 0,
          duplicateUrlWarning: {
            previousRunId: 'run-1',
            previousRunCreatedAt: '2026-08-15T10:00:00.000Z',
            previousStatus: 'completed',
          },
        },
        error: null,
      },
      SITE,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.queued.workItemCount).toBe(0);
    expect(result.queued.previouslyImportedAt).toBe('2026-08-15T10:00:00.000Z');
  });

  it('trusts the ids over a missing count', () => {
    const result = parseWebsiteImportQueueResponse(
      {
        data: { ok: true, orchestrationRunId: 'run-3', workItemIds: ['wi-1', 'wi-2', 'wi-3'] },
        error: null,
      },
      SITE,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.queued.workItemCount).toBe(3);
    expect(result.queued.siteUrl).toBe(SITE);
  });

  it('reports a transport failure rather than a queued run (@api never throws)', () => {
    const result = parseWebsiteImportQueueResponse(
      { data: null, error: new Error('Forbidden') },
      SITE,
    );
    expect(result).toEqual({ ok: false, queued: null, error: 'Forbidden' });
  });

  it('reports an ok:false body as a failure even though the transport succeeded', () => {
    const result = parseWebsiteImportQueueResponse(
      { data: { ok: false, error: 'PHIL_OPENAI_API_KEY not configured' }, error: null },
      SITE,
    );
    expect(result).toEqual({
      ok: false,
      queued: null,
      error: 'PHIL_OPENAI_API_KEY not configured',
    });
  });

  it('refuses to call an unrecognised payload a success', () => {
    expect(parseWebsiteImportQueueResponse({ data: {}, error: null }, SITE).ok).toBe(false);
    expect(parseWebsiteImportQueueResponse({ data: null, error: null }, SITE).ok).toBe(false);
    expect(
      parseWebsiteImportQueueResponse({ data: { workItemCount: 4 }, error: null }, SITE).ok,
    ).toBe(false);
  });
});

describe('intelligenceApiWebsiteImportMethods routing', () => {
  beforeEach(() => {
    invokeMock.mockReset();
  });

  it('routes suggestWebsiteImportSite through nonprofit-api website-import suggest_site', async () => {
    invokeMock.mockResolvedValue({
      data: {
        ok: true,
        suggestedUrl: 'https://example.org/',
        source: 'profile',
        confidence: 1,
      },
      error: null,
    });
    const methods = intelligenceApiWebsiteImportMethods();
    const out = await methods.suggestWebsiteImportSite('np-1');
    expect(invokeMock).toHaveBeenCalledWith('nonprofit-api', {
      action: 'website-import',
      importAction: 'suggest_site',
      nonprofitId: 'np-1',
    });
    expect(out).toEqual({
      suggestion: {
        suggestedUrl: 'https://example.org/',
        source: 'profile',
        confidence: 1,
      },
      error: null,
    });
  });

  it('routes queueWebsiteImportProgramDrafts through nonprofit-api website-import queue_program_drafts', async () => {
    invokeMock.mockResolvedValue({
      data: {
        ok: true,
        orchestrationRunId: 'run-99',
        siteUrl: 'https://example.org/',
        programsSeen: 3,
        workItemIds: ['wi-a'],
        workItemCount: 1,
        duplicateUrlWarning: null,
      },
      error: null,
    });
    const methods = intelligenceApiWebsiteImportMethods();
    const out = await methods.queueWebsiteImportProgramDrafts({
      nonprofitId: 'np-1',
      siteUrl: 'example.org',
    });
    expect(invokeMock).toHaveBeenCalledWith('nonprofit-api', {
      action: 'website-import',
      importAction: 'queue_program_drafts',
      nonprofitId: 'np-1',
      siteUrl: 'https://example.org/',
    });
    expect(out.ok).toBe(true);
  });

  it('returns transport auth errors honestly without calling a failed invoke queued', async () => {
    invokeMock.mockResolvedValue({
      data: null,
      error: new Error('Unauthorized'),
    });
    const methods = intelligenceApiWebsiteImportMethods();
    const suggestionOut = await methods.suggestWebsiteImportSite('np-1');
    expect(suggestionOut.error).toBe('Unauthorized');
    expect(suggestionOut.suggestion.source).toBe('none');
  });
});
