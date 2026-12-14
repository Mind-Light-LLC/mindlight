import { beforeEach, describe, expect, it, vi } from 'vitest';
import { intelligenceApi } from '../intelligence';

vi.mock('../../client', () => ({
  default: {
    supabase: {
      from: vi.fn(),
    },
  },
}));

import originalApi from '@api/client';
const api = originalApi as unknown as {
  supabase: { from: ReturnType<typeof vi.fn> };
};

/**
 * Fakes the `phil_conversations` write chain used by `runPhilConversationWrite`:
 * `.upsert(row, { onConflict })` -> `.select()` -> `.single()` resolves a
 * supabase `{ data, error }`. `.insert()` is included for completeness even
 * though the tests pass `conversationId` (which routes through `upsert`).
 */
const makePhilWriteBuilder = ({ data, error }: { data: unknown; error: unknown }) => {
  const builder: Record<string, unknown> = {};
  builder.upsert = vi.fn(() => builder);
  builder.insert = vi.fn(() => builder);
  builder.select = vi.fn(() => builder);
  builder.single = vi.fn(() => Promise.resolve({ data, error }));
  return builder;
};

/**
 * Fakes the legacy `assistant_conversations` mirror upsert. `saveConversation`
 * does `await supabase.from('assistant_conversations').upsert(row, opts)`, so
 * `.upsert()` returns a thenable resolving to the supabase `{ data, error }`.
 */
const makeLegacyBuilder = ({ error }: { error: unknown }) => {
  const upsert = vi.fn((_row: unknown, _opts: unknown) => Promise.resolve({ data: null, error }));
  return { upsert };
};

const primaryRow = (overrides: Record<string, unknown> = {}) => ({
  id: 'conv-1',
  nonprofit_id: 'np-1',
  user_id: 'user-1',
  assistant_key: 'phil',
  session_title: 'Conversation',
  messages: [{ role: 'user', content: 'hi' }],
  ...overrides,
});

const thread = [
  { role: 'user', content: 'What grants are due this month?' },
  { role: 'assistant', content: 'Two grants are due.' },
];

describe('intelligenceApi.saveConversation', () => {
  beforeEach(() => vi.clearAllMocks());

  it('surfaces a mirror (assistant_conversations) write error instead of swallowing it', async () => {
    const philBuilder = makePhilWriteBuilder({ data: primaryRow(), error: null });
    const legacyError = { message: 'network error: connection terminated unexpectedly' };
    const legacyBuilder = makeLegacyBuilder({ error: legacyError });

    api.supabase.from.mockImplementation((table: string) => {
      if (table === 'phil_conversations') return philBuilder;
      if (table === 'assistant_conversations') return legacyBuilder;
      throw new Error(`unexpected table: ${table}`);
    });

    const result = await intelligenceApi.saveConversation('np-1', 'user-1', 'phil', thread, {
      conversationId: 'conv-1',
    });

    expect(result.error).toEqual(legacyError);
    // Mirrors the primary path's error shape (`{ data: null, error }`) so the
    // existing save-guard retry in usePhilMemory can detect this half of the
    // dual-write, and the success branch keeps `error: null` as the
    // discriminated-union discriminant the UI caller narrows on.
    expect(result.data).toBeNull();
  });

  it('logs the mirror failure so divergence is observable', async () => {
    const philBuilder = makePhilWriteBuilder({ data: primaryRow(), error: null });
    const legacyError = { message: 'mirror down' };
    const legacyBuilder = makeLegacyBuilder({ error: legacyError });
    api.supabase.from.mockImplementation((table: string) =>
      table === 'phil_conversations' ? philBuilder : legacyBuilder,
    );

    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await intelligenceApi.saveConversation('np-1', 'user-1', 'phil', thread, {
        conversationId: 'conv-1',
      });

      expect(spy).toHaveBeenCalledTimes(1);
      const [prefix, err] = spy.mock.calls[0];
      expect(String(prefix)).toContain('failed to mirror conversation to assistant_conversations');
      expect(err).toBe(legacyError);
    } finally {
      spy.mockRestore();
    }
  });

  it('returns error: null and does not log when the mirror write succeeds (happy path)', async () => {
    const philBuilder = makePhilWriteBuilder({
      data: primaryRow({ session_title: 'Grants' }),
      error: null,
    });
    const legacyBuilder = makeLegacyBuilder({ error: null });
    api.supabase.from.mockImplementation((table: string) =>
      table === 'phil_conversations' ? philBuilder : legacyBuilder,
    );

    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const result = await intelligenceApi.saveConversation('np-1', 'user-1', 'phil', thread, {
        conversationId: 'conv-1',
        sessionTitle: 'Grants',
      });

      expect(result.error).toBeNull();
      expect(result.data).not.toBeNull();
      expect((result.data as { session_title: string }).session_title).toBe('Grants');
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  it('returns the primary error and never writes the mirror when the primary write fails', async () => {
    const primaryError = new Error('phil rls denied');
    const philBuilder = makePhilWriteBuilder({ data: null, error: primaryError });
    const legacyBuilder = makeLegacyBuilder({ error: null });

    const tables: string[] = [];
    api.supabase.from.mockImplementation((table: string) => {
      tables.push(table);
      return table === 'phil_conversations' ? philBuilder : legacyBuilder;
    });

    const result = await intelligenceApi.saveConversation('np-1', 'user-1', 'phil', thread, {
      conversationId: 'conv-1',
    });

    expect(result).toEqual({ data: null, error: primaryError });
    expect(tables).not.toContain('assistant_conversations');
    expect(legacyBuilder.upsert).not.toHaveBeenCalled();
  });

  it('writes the mirror with the primary row id, scoped ids, messages, and onConflict: id', async () => {
    const messages = [
      { role: 'user', content: 'hi' },
      { role: 'assistant', content: 'yo' },
    ];
    const philBuilder = makePhilWriteBuilder({ data: primaryRow(), error: null });
    const legacyBuilder = makeLegacyBuilder({ error: null });
    api.supabase.from.mockImplementation((table: string) =>
      table === 'phil_conversations' ? philBuilder : legacyBuilder,
    );

    await intelligenceApi.saveConversation('np-1', 'user-1', 'phil', messages, {
      conversationId: 'conv-1',
      sessionTitle: 'Hello',
      memorySummary: 'summary-x',
    });

    expect(legacyBuilder.upsert).toHaveBeenCalledTimes(1);
    const [row, opts] = legacyBuilder.upsert.mock.calls[0] as [
      Record<string, unknown>,
      { onConflict: string },
    ];
    expect(row).toEqual({
      id: 'conv-1',
      nonprofit_id: 'np-1',
      user_id: 'user-1',
      assistant_key: 'phil',
      title: 'Hello',
      messages,
      message_count: messages.length,
      memory_summary: 'summary-x',
    });
    expect(opts).toEqual({ onConflict: 'id' });
  });
});
