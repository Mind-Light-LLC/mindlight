import { beforeEach, describe, expect, it, vi } from 'vitest';

const invokeMock = vi.fn();

vi.mock('@api/client', () => ({
  default: {
    invoke: (...args: unknown[]) => invokeMock(...args),
    rpc: vi.fn(),
    get: vi.fn(),
    insert: vi.fn(),
    supabase: {},
  },
}));

import { intelligenceApiMethodsPart1 } from './intelligenceApiPart1';
import type { IntelligenceApiGetter } from './intelligenceApiTypes';

function buildPart1() {
  const getter: IntelligenceApiGetter = () => {
    throw new Error('getter should not be called in routing unit tests');
  };
  return intelligenceApiMethodsPart1(getter);
}

describe('intelligenceApiMethodsPart1 governed nonprofit-api routing', () => {
  beforeEach(() => {
    invokeMock.mockReset();
  });

  it('routes philStagedRuntimeParseIntent to nonprofit-api parse-intent', async () => {
    invokeMock.mockResolvedValue({
      data: { confidence: 0.9, intentType: 'program_creation' },
      error: null,
    });
    const methods = buildPart1();
    await methods.philStagedRuntimeParseIntent({
      nonprofitId: 'np-1',
      prompt: 'Stand up an after-school tutoring program',
    });
    expect(invokeMock).toHaveBeenCalledWith('nonprofit-api', {
      nonprofitId: 'np-1',
      prompt: 'Stand up an after-school tutoring program',
      action: 'parse-intent',
    });
  });

  it('routes philStagedWebsiteImport preview and execute sub-actions to nonprofit-api without clobbering importAction', async () => {
    invokeMock.mockResolvedValue({ data: { ok: true }, error: null });
    const methods = buildPart1();

    await methods.philStagedWebsiteImport({
      action: 'preview',
      nonprofitId: 'np-1',
      siteUrl: 'https://example.org',
    });
    expect(invokeMock).toHaveBeenNthCalledWith(1, 'nonprofit-api', {
      nonprofitId: 'np-1',
      siteUrl: 'https://example.org',
      importAction: 'preview',
      action: 'website-import',
    });

    await methods.philStagedWebsiteImport({
      action: 'execute',
      nonprofitId: 'np-1',
      siteUrl: 'https://example.org',
      importPayload: { programs: [{ name: 'Food Pantry' }], campaigns: [] },
    });
    expect(invokeMock).toHaveBeenNthCalledWith(2, 'nonprofit-api', {
      nonprofitId: 'np-1',
      siteUrl: 'https://example.org',
      importPayload: { programs: [{ name: 'Food Pantry' }], campaigns: [] },
      importAction: 'execute',
      action: 'website-import',
    });
  });

  it('preserves explicit importAction when provided directly', async () => {
    invokeMock.mockResolvedValue({ data: { ok: true }, error: null });
    const methods = buildPart1();
    await methods.philStagedWebsiteImport({
      nonprofitId: 'np-2',
      importAction: 'suggest_site',
    });
    expect(invokeMock).toHaveBeenCalledWith('nonprofit-api', {
      nonprofitId: 'np-2',
      importAction: 'suggest_site',
      action: 'website-import',
    });
  });

  it('includes clientTimezone on outgoing philV3Chat requests', async () => {
    invokeMock.mockResolvedValue({ data: { ok: true }, error: null });
    const methods = buildPart1();
    await methods.philV3Chat({
      nonprofitId: 'np-3',
      prompt: 'hey phil',
      clientTimezone: 'America/Los_Angeles',
    });
    expect(invokeMock).toHaveBeenCalledWith(
      'phil',
      expect.objectContaining({
        action: 'chat',
        nonprofitId: 'np-3',
        prompt: 'hey phil',
        clientTimezone: 'America/Los_Angeles',
      }),
    );
  });
});
