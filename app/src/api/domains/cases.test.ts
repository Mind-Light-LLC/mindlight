import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@api/client', () => ({ default: { query: vi.fn(), create: vi.fn(), update: vi.fn() } }));

import api from '@api/client';
import {
  checklistMissingCount,
  getCaseFile,
  groupChecklistByProgram,
  listCaseMessages,
  listChecklistItems,
  listConsents,
  listHouseholdMembers,
  listHouseholds,
  toChecklistItem,
} from './cases';

type Call = [string, unknown[]];
type Builder = (q: unknown) => unknown;

const query = vi.mocked(api.query);
const calls: Record<string, Call[]> = {};

/** Runs the domain's builder against a recorder, then answers with the queued response. */
function answer(...responses: Array<{ data: unknown; error: unknown }>) {
  for (const response of responses) {
    query.mockImplementationOnce(async (table: string, build: Builder) => {
      const recorded: Call[] = [];
      const chain: object = new Proxy(
        {},
        {
          get:
            (_target, name: string) =>
            (...args: unknown[]) => {
              recorded.push([name, args]);
              return chain;
            },
        },
      );
      build(chain);
      calls[table] = recorded;
      return { ...response, count: null, hasMore: false } as never;
    });
  }
}

const HH = '11111111-1111-4111-8111-111111111111';
const P1 = '22222222-2222-4222-8222-222222222222';
const household = {
  id: HH,
  nonprofit_id: 'np1',
  display_name: 'Delgado',
  head_person_id: P1,
  declared_size: 4,
  city: 'Oakland',
  state: 'CA',
  postal_code: '94601',
  restricted: false,
  created_at: '2026-11-14T15:00:00Z',
  updated_at: '2026-11-17T09:00:00Z',
};
const member = {
  id: 'm1',
  household_id: HH,
  person_id: P1,
  relationship: 'head',
  counts_toward_size: true,
  joined_on: '2026-11-14',
  left_on: null,
  people: { display_name: 'Maria Delgado' },
};
const consent = {
  id: 'c1',
  person_id: P1,
  household_id: HH,
  consent_kind: 'release_of_information',
  scope: 'Bayline and approved partners',
  method: 'verify_link',
  consent_text_version: 'roi-v1',
  granted_at: '2026-11-14T15:12:00Z',
  expires_at: null,
  revoked_at: null,
};
const message = {
  id: 'msg1',
  person_id: P1,
  household_id: HH,
  direction: 'inbound',
  channel: 'imessage',
  sender_identity: 'agency',
  original_text: 'Ya lo hice.',
  original_language: 'es',
  translated_text: 'I did it.',
  translated_language: 'en',
  attachment_refs: ['cases/hh/shutoff-notice.jpg'],
  delivery_status: 'received',
  sent_by: null,
  occurred_at: '2026-11-17T07:48:00Z',
};
const item = {
  id: 'i1',
  enrollment_id: 'e1',
  program_id: 'prog-rent',
  person_id: P1,
  item_key: 'landlord_w9',
  label: 'Landlord W-9',
  required: true,
  status: 'open',
  due_on: null,
  consent_id: null,
  receipt_id: null,
  completed_at: null,
  nonprofit_programs: { name: 'Rent Relief' },
};

beforeEach(() => {
  query.mockReset();
  for (const key of Object.keys(calls)) delete calls[key];
});

describe('listHouseholds', () => {
  it('reads households for the organization, newest first', async () => {
    answer({ data: [household], error: null });
    const res = await listHouseholds('np1');
    expect(res.error).toBeNull();
    expect(res.data?.[0]).toMatchObject({ id: HH, displayName: 'Delgado', declaredSize: 4 });
    expect(calls.households).toContainEqual(['eq', ['nonprofit_id', 'np1']]);
    expect(calls.households).toContainEqual(['order', ['updated_at', { ascending: false }]]);
  });

  it('returns an empty list as data, not an error', async () => {
    answer({ data: [], error: null });
    expect(await listHouseholds('np1')).toEqual({ data: [], error: null });
  });

  it('strips filter syntax from a search', async () => {
    answer({ data: [], error: null });
    await listHouseholds('np1', { search: 'Del%,ga(do)' });
    expect(calls.households).toContainEqual(['ilike', ['display_name', '%Del  ga do%']]);
  });

  it('refuses a blank organization without calling the database', async () => {
    const res = await listHouseholds(' ');
    expect(res.error?.code).toBe('invalid_input');
    expect(query).not.toHaveBeenCalled();
  });

  it.each([
    ['42P01', 'not_available'],
    ['42501', 'forbidden'],
    ['08006', 'database'],
  ])('maps database error %s to %s', async (code, expected) => {
    answer({ data: [], error: { code, message: 'x' } });
    expect((await listHouseholds('np1')).error?.code).toBe(expected);
  });

  it('refuses a row in an unexpected shape', async () => {
    answer({ data: [{ ...household, restricted: 'no' }], error: null });
    expect((await listHouseholds('np1')).error?.code).toBe('unexpected_shape');
  });
});

describe('member, consent, message and checklist reads', () => {
  it('reads current members with their names', async () => {
    answer({ data: [member, { ...member, id: 'm2', people: null }], error: null });
    const res = await listHouseholdMembers(HH);
    expect(res.data?.map((m) => m.displayName)).toEqual(['Maria Delgado', null]);
    expect(calls.household_members).toContainEqual(['is', ['left_on', null]]);
  });

  it('includes former members when asked', async () => {
    answer({ data: [], error: null });
    await listHouseholdMembers(HH, { includeFormer: true });
    expect(calls.household_members).not.toContainEqual(['is', ['left_on', null]]);
  });

  it('scopes consents to the household and its members', async () => {
    answer({ data: [consent], error: null });
    const res = await listConsents(HH, [P1, 'not-a-uuid']);
    expect(res.data?.[0]).toMatchObject({ kind: 'release_of_information', method: 'verify_link' });
    expect(calls.resident_consents).toContainEqual([
      'or',
      [`household_id.eq.${HH},person_id.in.(${P1})`],
    ]);
  });

  it('reads messages newest first, paging with before', async () => {
    answer({ data: [message], error: null });
    const res = await listCaseMessages([P1], { before: '2026-11-18T00:00:00Z', limit: 20 });
    expect(res.data?.[0]).toMatchObject({
      translatedText: 'I did it.',
      attachmentRefs: ['cases/hh/shutoff-notice.jpg'],
    });
    expect(calls.case_messages).toContainEqual(['lt', ['occurred_at', '2026-11-18T00:00:00Z']]);
    expect(calls.case_messages).toContainEqual(['limit', [20]]);
  });

  it('refuses a message whose attachments are not a list', async () => {
    answer({ data: [{ ...message, attachment_refs: 'x' }], error: null });
    expect((await listCaseMessages([P1])).error?.code).toBe('unexpected_shape');
  });

  it('answers empty without a call when there are no people', async () => {
    expect(await listCaseMessages([])).toEqual({ data: [], error: null });
    expect(await listChecklistItems(['bad'])).toEqual({ data: [], error: null });
    expect(query).not.toHaveBeenCalled();
  });

  it('reads checklist items with their program names', async () => {
    answer({ data: [item], error: null });
    const res = await listChecklistItems([P1]);
    expect(res.data?.[0]).toMatchObject({ programName: 'Rent Relief', status: 'open' });
  });
});

describe('getCaseFile', () => {
  it('assembles the household, members, consents, checklist and messages', async () => {
    answer(
      { data: household, error: null },
      { data: [member], error: null },
      { data: [consent], error: null },
      { data: [item], error: null },
      { data: [message], error: null },
    );
    const res = await getCaseFile(HH);
    expect(res.error).toBeNull();
    expect(res.data?.household.displayName).toBe('Delgado');
    expect(res.data?.members).toHaveLength(1);
    expect(res.data?.consents).toHaveLength(1);
    expect(res.data?.checklist).toHaveLength(1);
    expect(res.data?.messages).toHaveLength(1);
  });

  it('is not_found when the household is hidden or gone', async () => {
    answer({ data: null, error: null });
    expect((await getCaseFile(HH)).error?.code).toBe('not_found');
  });

  it('fails as a whole when one part fails', async () => {
    answer(
      { data: household, error: null },
      { data: [member], error: null },
      { data: [], error: { code: '42501', message: 'x' } },
      { data: [], error: null },
      { data: [], error: null },
    );
    const res = await getCaseFile(HH);
    expect(res).toEqual({ data: null, error: expect.objectContaining({ code: 'forbidden' }) });
  });
});

describe('checklist folds', () => {
  const base = toChecklistItem(item);
  const items = [
    base,
    { ...base, id: 'i2', status: 'done' as const },
    { ...base, id: 'i3', programId: 'prog-util', programName: 'Utility', required: false },
  ];

  it('counts required open items as missing', () => {
    expect(checklistMissingCount(items)).toBe(1);
  });

  it('groups by program with a missing count each', () => {
    const groups = groupChecklistByProgram(items);
    expect(groups.map((g) => [g.programName, g.items.length, g.missing])).toEqual([
      ['Rent Relief', 2, 1],
      ['Utility', 1, 0],
    ]);
  });
});
