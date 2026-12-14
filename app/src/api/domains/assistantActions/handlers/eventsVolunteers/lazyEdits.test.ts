import { describe, expect, it, vi } from 'vitest';

/**
 * The eager stubs and the lazily loaded handlers must name the same six tools,
 * or an approved edit would run nothing. An unknown name refuses, never throws.
 */

vi.mock('@api/client', () => ({ default: { supabase: {} } }));

import { EDIT_HANDLERS } from './edits';
import { lazyEdit, lazyEventEditHandlers, lazyVolunteerEditHandlers } from './lazyEdits';

describe('lazy edit stubs', () => {
  it('cover exactly the loaded edit handlers', () => {
    const stubs = [
      ...Object.keys(lazyEventEditHandlers),
      ...Object.keys(lazyVolunteerEditHandlers),
    ];
    expect(stubs.sort()).toEqual(Object.keys(EDIT_HANDLERS).sort());
    expect(stubs).toHaveLength(6);
  });

  it('refuses an unknown tool instead of throwing', async () => {
    const res = await lazyEdit('no_such_tool')({ executeImmediately: true }, 'np-1');
    expect(res).toMatchObject({ success: false, message: 'This change has no handler.' });
  });

  it('forwards to the real handler, which still refuses an unapproved run', async () => {
    const res = await lazyEventEditHandlers.set_event_public_visibility(
      { event_id: 'ev1' },
      'np-1',
    );
    expect(res.success).toBe(false);
    expect(res.message).toMatch(/needs your approval/);
  });
});
