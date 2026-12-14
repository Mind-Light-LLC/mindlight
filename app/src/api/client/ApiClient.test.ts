import { describe, expect, it, vi } from 'vitest';

/**
 * Pins that write validation is registered by the client itself. The schemas
 * used to be registered at import time by campaigns.ts and grantsApi.ts, which
 * held only while the `@api` barrel loaded every domain on every page. Importing
 * the client alone, with no domain module, must still validate those tables.
 */

vi.mock('@lib/supabaseClient', () => ({ supabase: {} }));

import { api } from './ApiClient';

describe('ApiClient write validation', () => {
  it('registers the campaign and grant schemas without loading their domains', () => {
    expect(Object.keys(api.schemas).sort()).toEqual([
      'campaign_entities',
      'campaigns',
      'nonprofit_grants',
    ]);
  });

  it('refuses a grant without its required fields, as before the move', () => {
    expect(() => api._validate('nonprofit_grants', { funder_name: 'F' })).toThrow(
      'amount_requested is required for nonprofit_grants',
    );
    expect(() =>
      api._validate('nonprofit_grants', { funder_name: 'F', amount_requested: '5' }),
    ).toThrow('amount_requested must be a number');
    expect(() =>
      api._validate('nonprofit_grants', { funder_name: 'F', amount_requested: 5 }),
    ).not.toThrow();
  });

  it('refuses a campaign without a goal on create, and allows a partial update', () => {
    expect(() => api._validate('campaigns', { name: 'N', status: 'draft' })).toThrow(
      'goal is required for campaigns',
    );
    expect(() => api._validate('campaigns', { status: 'live' }, true)).not.toThrow();
  });
});
