/**
 * Unit tests for the DB-write wrapper buildWorkspaceFromExtract.
 * Mocks the Supabase client to test idempotency, section/milestone insertion,
 * and error propagation without a live DB connection.
 */
import { describe, it, expect, vi } from 'vitest';
import { buildWorkspaceFromExtract } from './buildWorkspaceFromExtract';
import type { BuildWorkspaceInput } from './buildWorkspaceFromExtract';

// ── Supabase client mock factory ─────────────────────────────────────────────

type SelectResult = { data: Array<{ id: string }> | null; error: null | { message: string } };
type InsertResult = { data: Array<{ id: string }> | null; error: null | { message: string } };

function makeClient({
  existingSections = [] as Array<{ id: string }>,
  existingMilestones = [] as Array<{ id: string }>,
  insertedSectionIds = ['sec-1', 'sec-2'] as string[],
  insertedMilestoneIds = ['mil-1'] as string[],
  sectionSelectError = null as null | { message: string },
  sectionInsertError = null as null | { message: string },
  milestoneSelectError = null as null | { message: string },
  milestoneInsertError = null as null | { message: string },
} = {}) {
  const insertMock = vi.fn();
  const selectAfterInsert = vi.fn();
  const selectQuery = vi.fn();
  const eqMock = vi.fn();
  const limitMock = vi.fn();

  // Track call order to differentiate sections vs milestone select calls
  let selectCallCount = 0;

  const fromMock = vi.fn().mockImplementation((table: string) => {
    return {
      select: vi.fn().mockImplementation(() => {
        selectCallCount++;
        const isFirst = selectCallCount <= 1 || table === 'grant_application_sections';
        return {
          eq: vi.fn().mockReturnThis(),
          limit: vi.fn().mockImplementation((): SelectResult => {
            if (table === 'grant_application_sections') {
              if (selectCallCount === 1) {
                return { data: existingSections, error: sectionSelectError };
              }
              return { data: existingSections, error: sectionSelectError };
            }
            // grant_milestones
            return { data: existingMilestones, error: milestoneSelectError };
          }),
        };
      }),
      insert: vi.fn().mockImplementation(() => ({
        select: vi.fn().mockImplementation((): InsertResult => {
          if (table === 'grant_application_sections') {
            return {
              data: sectionInsertError ? null : insertedSectionIds.map((id) => ({ id })),
              error: sectionInsertError,
            };
          }
          return {
            data: milestoneInsertError ? null : insertedMilestoneIds.map((id) => ({ id })),
            error: milestoneInsertError,
          };
        }),
      })),
    };
  });

  return { from: fromMock };
}

const BASE_INPUT: Omit<BuildWorkspaceInput, 'client'> = {
  applicationId: 'app-123',
  nonprofitId: 'np-456',
  nofoExtract: {
    application_tasks: {
      narrative: [
        { task: 'Statement of need', description: 'Describe the problem.' },
        { task: 'Project design', description: 'Describe the approach.' },
      ],
      financial: [{ task: 'Budget', description: 'Itemize costs.' }],
    },
    timeline: {
      application_deadline: '2026-05-01',
      award_announcement: '2026-07-01',
    },
  },
};

describe('buildWorkspaceFromExtract (DB writer)', () => {
  it('happy path: inserts sections and milestones, returns IDs', async () => {
    const client = makeClient({
      insertedSectionIds: ['s1', 's2', 's3'],
      insertedMilestoneIds: ['m1', 'm2', 'm3'],
    });

    const result = await buildWorkspaceFromExtract({
      ...BASE_INPUT,
      client: client as unknown as BuildWorkspaceInput['client'],
    });

    expect(result.skipped).toBe(false);
    expect(result.sectionIds).toEqual(['s1', 's2', 's3']);
    expect(result.milestoneIds).toEqual(['m1', 'm2', 'm3']);
  });

  it('idempotency: returns skipped=true when sections already exist, makes no inserts', async () => {
    const client = makeClient({ existingSections: [{ id: 'existing-sec' }] });
    const insertSpy = vi.spyOn(client, 'from');

    const result = await buildWorkspaceFromExtract({
      ...BASE_INPUT,
      client: client as unknown as BuildWorkspaceInput['client'],
    });

    expect(result.skipped).toBe(true);
    expect(result.sectionIds).toEqual([]);
    expect(result.milestoneIds).toEqual([]);
    // insert should never have been called
    const fromCalls = insertSpy.mock.calls;
    // The only from() call should be for the sections select check
    const insertCalledTables = fromCalls.map((call) => call[0]);
    // No insert call should have fired on any table
    expect(insertCalledTables).toHaveLength(1);
  });

  it('milestone idempotency: skips milestone insert when milestones exist, sections still written', async () => {
    const client = makeClient({
      existingMilestones: [{ id: 'existing-mil' }],
      insertedSectionIds: ['s1', 's2'],
    });

    const result = await buildWorkspaceFromExtract({
      ...BASE_INPUT,
      client: client as unknown as BuildWorkspaceInput['client'],
    });

    expect(result.skipped).toBe(false);
    expect(result.sectionIds).toEqual(['s1', 's2']);
    expect(result.milestoneIds).toEqual([]);
  });

  it('empty application_tasks: returns sectionIds=[], does not throw', async () => {
    const client = makeClient({ insertedSectionIds: [], insertedMilestoneIds: ['m1'] });

    const result = await buildWorkspaceFromExtract({
      ...BASE_INPUT,
      nofoExtract: { application_tasks: {} },
      client: client as unknown as BuildWorkspaceInput['client'],
    });

    expect(result.skipped).toBe(false);
    expect(result.sectionIds).toEqual([]);
    // Milestones always get the 3 standard internal starters
    expect(result.milestoneIds).toEqual(['m1']);
  });

  it('missing timeline: returns milestoneIds that include internal starters only', async () => {
    const client = makeClient({ insertedSectionIds: ['s1'], insertedMilestoneIds: ['m1'] });

    const result = await buildWorkspaceFromExtract({
      ...BASE_INPUT,
      nofoExtract: {
        application_tasks: { narrative: [{ task: 'SoN', description: 'x' }] },
      },
      client: client as unknown as BuildWorkspaceInput['client'],
    });

    expect(result.sectionIds).toEqual(['s1']);
    expect(result.milestoneIds).toEqual(['m1']);
  });

  it('null extract: returns empty sections, internal milestones, no error', async () => {
    const client = makeClient({
      insertedSectionIds: [],
      insertedMilestoneIds: ['m1', 'm2', 'm3'],
    });

    const result = await buildWorkspaceFromExtract({
      ...BASE_INPUT,
      nofoExtract: null,
      client: client as unknown as BuildWorkspaceInput['client'],
    });

    expect(result.skipped).toBe(false);
    expect(result.sectionIds).toEqual([]);
    expect(result.milestoneIds).toEqual(['m1', 'm2', 'm3']);
  });

  it('section insert error: throws with the DB error message', async () => {
    const client = makeClient({ sectionInsertError: { message: 'DB constraint violation' } });

    await expect(
      buildWorkspaceFromExtract({
        ...BASE_INPUT,
        client: client as unknown as BuildWorkspaceInput['client'],
      }),
    ).rejects.toThrow('DB constraint violation');
  });

  it('section select error: throws with the DB error message', async () => {
    const client = makeClient({ sectionSelectError: { message: 'Connection refused' } });

    await expect(
      buildWorkspaceFromExtract({
        ...BASE_INPUT,
        client: client as unknown as BuildWorkspaceInput['client'],
      }),
    ).rejects.toThrow('Connection refused');
  });
});
