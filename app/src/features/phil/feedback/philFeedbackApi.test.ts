import { beforeEach, describe, expect, it, vi } from 'vitest';

const supabaseMocks = vi.hoisted(() => {
  return {
    lastInsert: null as Record<string, unknown> | null,
    includeGetSession: true,
    getSession: vi.fn(async () => ({
      data: { session: { user: { id: 'user-42' } } },
      error: null as Error | null,
    })),
    getUser: vi.fn(async () => ({ data: { user: { id: 'user-fallback' } }, error: null })),
    single: vi.fn(async () => ({ data: { id: 'fb-1' }, error: null as unknown })),
  };
});

vi.mock('@lib/supabaseClient', () => {
  const from = vi.fn(() => {
    const builder: Record<string, unknown> = {};
    builder.insert = vi.fn((row: Record<string, unknown>) => {
      supabaseMocks.lastInsert = row;
      return builder;
    });
    builder.select = vi.fn(() => builder);
    builder.single = vi.fn(() => supabaseMocks.single());
    return builder;
  });
  return {
    supabase: {
      get auth() {
        if (!supabaseMocks.includeGetSession) {
          return { getUser: supabaseMocks.getUser };
        }
        return {
          getSession: supabaseMocks.getSession,
          getUser: supabaseMocks.getUser,
        };
      },
      from,
    },
  };
});

import { writePhilFeedback } from './philFeedbackApi';

describe('writePhilFeedback', () => {
  beforeEach(() => {
    supabaseMocks.lastInsert = null;
    supabaseMocks.includeGetSession = true;
    supabaseMocks.getSession.mockClear();
    supabaseMocks.getUser.mockClear();
    supabaseMocks.getSession.mockResolvedValue({
      data: { session: { user: { id: 'user-42' } } },
      error: null,
    });
    supabaseMocks.single.mockResolvedValue({ data: { id: 'fb-1' }, error: null });
  });

  it('forwards a non-null editAppliedText into edit_applied_text and uses getSession without getUser', async () => {
    const result = await writePhilFeedback({
      nonprofitId: 'np-1',
      assistantRunId: 'run-1',
      conversationId: 'conv-1',
      messageId: 'msg-1',
      rating: 0,
      tag: 'correctness',
      editAppliedText: 'What Phil should have said.',
    });

    expect(result.ok).toBe(true);
    expect(supabaseMocks.getSession).toHaveBeenCalledTimes(1);
    expect(supabaseMocks.getUser).not.toHaveBeenCalled();
    expect(supabaseMocks.lastInsert).not.toBeNull();
    expect(supabaseMocks.lastInsert?.profile_id).toBe('user-42');
    expect(supabaseMocks.lastInsert?.edit_applied_text).toBe('What Phil should have said.');
    expect(supabaseMocks.lastInsert?.rating).toBe(0);
    expect(supabaseMocks.lastInsert?.assistant_run_id).toBe('run-1');
  });

  it('falls back to getUser when getSession is omitted on a test stub', async () => {
    supabaseMocks.includeGetSession = false;

    const result = await writePhilFeedback({
      nonprofitId: 'np-1',
      assistantRunId: 'run-1',
      rating: 1,
    });

    expect(result.ok).toBe(true);
    expect(supabaseMocks.getSession).not.toHaveBeenCalled();
    expect(supabaseMocks.getUser).toHaveBeenCalledTimes(1);
    expect(supabaseMocks.lastInsert?.profile_id).toBe('user-fallback');
  });

  it('defaults edit_applied_text to null when not provided (thumbs-only path)', async () => {
    await writePhilFeedback({
      nonprofitId: 'np-1',
      assistantRunId: 'run-1',
      rating: 1,
    });

    expect(supabaseMocks.lastInsert?.edit_applied_text).toBeNull();
  });
});
