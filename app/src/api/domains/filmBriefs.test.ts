import { describe, it, expect, vi, beforeEach } from 'vitest';

const upsert = vi.fn();
const maybeSingle = vi.fn();
const eq = vi.fn(() => ({ maybeSingle }));
const select = vi.fn(() => ({ eq }));
const from = vi.fn(() => ({ upsert, select }));

vi.mock('@lib/supabaseClient', () => ({
  supabase: { from: (...args: unknown[]) => from(...args) },
}));

import { saveFilmBrief, getMyFilmBrief } from './filmBriefs';

const selections = { goal: ['give'], audience: ['board'], shape: [] };

describe('saveFilmBrief', () => {
  beforeEach(() => vi.clearAllMocks());

  it('upserts one row per owner with the denormalized brief', async () => {
    upsert.mockResolvedValueOnce({ error: null });
    const result = await saveFilmBrief({
      ownerId: 'user-1',
      selections,
      briefText: 'You want a film that will move people to give.',
      bandId: 'short-film',
      confidence: 'derived',
      orgName: '  All Peoples  ',
    });
    expect(result).toEqual({ ok: true });
    expect(from).toHaveBeenCalledWith('film_briefs');
    expect(upsert).toHaveBeenCalledWith(
      {
        owner_id: 'user-1',
        selections,
        brief_text: 'You want a film that will move people to give.',
        band_id: 'short-film',
        confidence: 'derived',
        org_name: 'All Peoples',
      },
      { onConflict: 'owner_id' },
    );
  });

  it('reports failure as a tagged result, never a throw', async () => {
    upsert.mockResolvedValueOnce({ error: { message: 'rls says no' } });
    const result = await saveFilmBrief({
      ownerId: 'user-1',
      selections,
      briefText: null,
      bandId: null,
      confidence: null,
    });
    expect(result.ok).toBe(false);
    expect(result.error).toBeTruthy();
  });

  it('refuses an empty ownerId before touching the network', async () => {
    const result = await saveFilmBrief({
      ownerId: '',
      selections,
      briefText: null,
      bandId: null,
      confidence: null,
    });
    expect(result.ok).toBe(false);
    expect(from).not.toHaveBeenCalled();
  });
});

describe('getMyFilmBrief', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns ok with a null brief when none is saved, which is not an error', async () => {
    maybeSingle.mockResolvedValueOnce({ data: null, error: null });
    const result = await getMyFilmBrief('user-1');
    expect(result).toEqual({ ok: true, brief: null });
  });

  it('reads a row back into the camelCase record', async () => {
    maybeSingle.mockResolvedValueOnce({
      data: {
        selections,
        brief_text: 'A brief.',
        band_id: 'coverage',
        confidence: 'stated',
        org_name: 'All Peoples',
        updated_at: '2026-08-18T00:00:00Z',
      },
      error: null,
    });
    const result = await getMyFilmBrief('user-1');
    expect(result.ok).toBe(true);
    expect(result.brief).toEqual({
      selections,
      briefText: 'A brief.',
      bandId: 'coverage',
      confidence: 'stated',
      orgName: 'All Peoples',
      updatedAt: '2026-08-18T00:00:00Z',
    });
    expect(eq).toHaveBeenCalledWith('owner_id', 'user-1');
  });

  it('does not trust the stored jsonb shape', async () => {
    maybeSingle.mockResolvedValueOnce({
      data: {
        selections: { goal: 'not-an-array', audience: [1, 'board'], extra: true },
        brief_text: 7,
        band_id: null,
        confidence: 'weird',
        org_name: null,
        updated_at: null,
      },
      error: null,
    });
    const result = await getMyFilmBrief('user-1');
    expect(result.brief?.selections).toEqual({ goal: [], audience: ['board'], shape: [] });
    expect(result.brief?.briefText).toBeNull();
    expect(result.brief?.confidence).toBeNull();
  });

  it('tags a query error instead of throwing', async () => {
    maybeSingle.mockResolvedValueOnce({ data: null, error: { message: 'boom' } });
    const result = await getMyFilmBrief('user-1');
    expect(result.ok).toBe(false);
    expect(result.brief).toBeNull();
  });
});
