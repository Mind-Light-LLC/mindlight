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
 * Records the `.eq()` scoping filters applied to a delete builder so the test
 * can prove `clearAllConversations` never escapes the current user + org.
 */
const makeDeleteBuilder = () => {
  const filters: Array<[string, unknown]> = [];
  const builder: Record<string, unknown> = {};
  builder.delete = vi.fn(() => builder);
  builder.eq = vi.fn((column: string, value: unknown) => {
    filters.push([column, value]);
    // Resolve on the last expected filter (assistant_key) so `await` settles.
    return column === 'assistant_key' ? Promise.resolve({ error: null }) : builder;
  });
  return { builder, filters };
};

describe('intelligenceApi.clearAllConversations', () => {
  beforeEach(() => vi.clearAllMocks());

  it('bulk-deletes both stores scoped to nonprofit + user + assistant key', async () => {
    const philBuilder = makeDeleteBuilder();
    const legacyBuilder = makeDeleteBuilder();

    api.supabase.from.mockImplementation((table: string) =>
      table === 'phil_conversations' ? philBuilder.builder : legacyBuilder.builder,
    );

    const result = await intelligenceApi.clearAllConversations('np-1', 'user-1', 'phil');

    expect(result.error).toBeNull();
    expect(api.supabase.from).toHaveBeenCalledWith('phil_conversations');
    expect(api.supabase.from).toHaveBeenCalledWith('assistant_conversations');

    // Every delete is scoped: no unscoped wipe can reach another org or user.
    for (const scoped of [philBuilder, legacyBuilder]) {
      expect(scoped.builder.delete).toHaveBeenCalledTimes(1);
      expect(scoped.filters).toEqual([
        ['nonprofit_id', 'np-1'],
        ['user_id', 'user-1'],
        ['assistant_key', 'phil'],
      ]);
    }
  });

  it('surfaces a delete error from the primary store', async () => {
    const failing: Record<string, unknown> = {};
    failing.delete = vi.fn(() => failing);
    failing.eq = vi.fn((column: string) =>
      column === 'assistant_key' ? Promise.resolve({ error: new Error('rls denied') }) : failing,
    );

    api.supabase.from.mockReturnValue(failing);

    const result = await intelligenceApi.clearAllConversations('np-1', 'user-1', 'phil');
    expect(result.error).toBeInstanceOf(Error);
    expect((result.error as Error).message).toBe('rls denied');
  });
});
