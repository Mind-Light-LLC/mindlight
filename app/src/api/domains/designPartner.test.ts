import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  lastTable: null as string | null,
  lastInsert: null as Record<string, unknown> | null,
  insertError: null as { message: string } | null,
}));

vi.mock('@lib/supabaseClient', () => ({
  supabase: {
    from: vi.fn((table: string) => {
      mocks.lastTable = table;
      return {
        insert: vi.fn(async (row: Record<string, unknown>) => {
          mocks.lastInsert = row;
          return { error: mocks.insertError };
        }),
      };
    }),
  },
}));

import { applyForDesignPartnership } from './designPartner';

const VALID = {
  fullName: 'Alex Rivera',
  email: 'alex@example.org',
  organizationName: 'Example Foundation',
};

describe('applyForDesignPartnership', () => {
  beforeEach(() => {
    mocks.lastTable = null;
    mocks.lastInsert = null;
    mocks.insertError = null;
  });

  it('writes to design_partner_applications', async () => {
    const result = await applyForDesignPartnership(VALID);
    expect(result.ok).toBe(true);
    expect(mocks.lastTable).toBe('design_partner_applications');
  });

  it('rejects a missing name before touching the database', async () => {
    const result = await applyForDesignPartnership({ ...VALID, fullName: '   ' });
    expect(result).toEqual({ ok: false, error: 'Enter your name.' });
    expect(mocks.lastInsert).toBeNull();
  });

  it('rejects a malformed email before touching the database', async () => {
    const result = await applyForDesignPartnership({ ...VALID, email: 'not-an-email' });
    expect(result.ok).toBe(false);
    expect(mocks.lastInsert).toBeNull();
  });

  it('rejects a missing organization before touching the database', async () => {
    const result = await applyForDesignPartnership({ ...VALID, organizationName: '' });
    expect(result).toEqual({ ok: false, error: 'Enter your organization.' });
    expect(mocks.lastInsert).toBeNull();
  });

  it('always opens the row in the untriaged state, so an applicant cannot self-accept', async () => {
    await applyForDesignPartnership(VALID);
    expect(mocks.lastInsert?.status).toBe('new');
  });

  it('stores blank optional fields as null rather than empty strings', async () => {
    await applyForDesignPartnership({ ...VALID, title: '  ', primaryChallenge: '' });
    expect(mocks.lastInsert?.title).toBeNull();
    expect(mocks.lastInsert?.primary_challenge).toBeNull();
    expect(mocks.lastInsert?.annual_budget_band).toBeNull();
  });

  it('drops empty entries from the systems list and nulls an empty list', async () => {
    await applyForDesignPartnership({ ...VALID, systemsOfRecord: ['  ', 'QuickBooks'] });
    expect(mocks.lastInsert?.systems_of_record).toEqual(['QuickBooks']);

    await applyForDesignPartnership({ ...VALID, systemsOfRecord: [] });
    expect(mocks.lastInsert?.systems_of_record).toBeNull();
  });

  it('defaults the source when the caller does not name one', async () => {
    await applyForDesignPartnership(VALID);
    expect(mocks.lastInsert?.source).toBe('design_partner_page');
  });

  it('truncates free text to the column bound the RLS policy enforces', async () => {
    await applyForDesignPartnership({ ...VALID, primaryChallenge: 'x'.repeat(5000) });
    expect((mocks.lastInsert?.primary_challenge as string).length).toBe(4000);
  });

  it('never leaks a database message to the visitor', async () => {
    mocks.insertError = { message: 'duplicate key value violates unique constraint' };
    const result = await applyForDesignPartnership(VALID);
    expect(result.ok).toBe(false);
    expect(result.error).toBe('Could not send your application. Please try again.');
  });
});
