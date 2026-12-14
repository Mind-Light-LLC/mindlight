/**
 * Regression for the org-switch race in `useProgramBudgets` (Slice 0.4d).
 *
 * `refetch` is keyed on `nonprofitId` and writes `rows`/`budgetId`/`error`
 * only after every `await`. When `nonprofitId` changes while the financials
 * subtree stays mounted (a deep-link boot on the sentinel
 * `unclaimed-user-dashboard` id, or an in-place org switch on
 * `/dashboard/:id` because the dashboard shell is not keyed by org), two reads
 * overlap and the last to settle used to win. A stale success painted the
 * previous org's programs over the current org's, a stale failure wiped a
 * correctly loaded view with a spurious error banner, and a stale `rows`
 * snapshot plus the current org's `nonprofitId` made `setPlanned` write line
 * items pointing at the previous org's programs.
 *
 * The fix drops any response whose org no longer matches `activeOrgRef.current`,
 * the same guard the sibling financials hooks (`useComplianceReport`,
 * `useReportingReadiness`) already use. These tests pin every leg of it.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

const { pending } = vi.hoisted(() => ({
  pending: () => new Promise<never>(() => {}),
}));

vi.mock('@api', () => ({
  financialsApi: {
    listBudgets: vi.fn(pending),
    listProgramBudgetVsActual: vi.fn(pending),
    listBudgetLineItems: vi.fn(pending),
    createBudget: vi.fn(pending),
    createBudgetLineItem: vi.fn(pending),
    updateBudgetLineItem: vi.fn(pending),
    deleteBudgetLineItem: vi.fn(pending),
  },
  programsApi: {
    list: vi.fn(pending),
  },
}));

import { financialsApi, programsApi } from '@api';
import { useProgramBudgets } from './useProgramBudgets';

const mocked = (fn: unknown) => fn as ReturnType<typeof vi.fn>;

type ReadResult = { data: unknown; error: unknown };
const ok = (data: unknown): ReadResult => ({ data, error: null });

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
}
function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

interface OrgReads {
  programs: Deferred<ReadResult>;
  budgets: Deferred<ReadResult>;
  actuals: Deferred<ReadResult>;
  items: Deferred<ReadResult>;
}
const orgReads = (): OrgReads => ({
  programs: deferred<ReadResult>(),
  budgets: deferred<ReadResult>(),
  actuals: deferred<ReadResult>(),
  items: deferred<ReadResult>(),
});

/**
 * Route each read to a per-org/per-budget deferred by its argument so the two
 * orgs' reads can be settled independently in any order. Reads default to
 * pending-forever, so an unresolved read never settles state.
 */
function routeReads(
  byOrg: Record<string, OrgReads>,
  itemsByBudget: Record<string, Deferred<ReadResult>>,
) {
  mocked(financialsApi.listBudgets).mockImplementation(
    (filters: { nonprofit_id: string }) => byOrg[filters.nonprofit_id].budgets.promise,
  );
  mocked(programsApi.list).mockImplementation((id: string) => byOrg[id].programs.promise);
  mocked(financialsApi.listProgramBudgetVsActual).mockImplementation(
    (id: string) => byOrg[id].actuals.promise,
  );
  mocked(financialsApi.listBudgetLineItems).mockImplementation(
    (bid: string) => itemsByBudget[bid].promise,
  );
}

const realRow = (
  programId = 'p-real',
  name = 'Real Program',
  extras: Record<string, unknown> = {},
) => expect.objectContaining({ programId, programName: name, ...extras });

const settle = async (...ops: Array<() => void>) => {
  await act(async () => {
    for (const op of ops) op();
    await new Promise((r) => setTimeout(r, 0));
  });
};

describe('useProgramBudgets org-switch race', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    // Re-establish the never-resolving default so an unset read never settles.
    mocked(financialsApi.listBudgets).mockImplementation(pending);
    mocked(financialsApi.listProgramBudgetVsActual).mockImplementation(pending);
    mocked(financialsApi.listBudgetLineItems).mockImplementation(pending);
    mocked(financialsApi.createBudget).mockImplementation(pending);
    mocked(financialsApi.createBudgetLineItem).mockImplementation(pending);
    mocked(financialsApi.updateBudgetLineItem).mockImplementation(pending);
    mocked(financialsApi.deleteBudgetLineItem).mockImplementation(pending);
    mocked(programsApi.list).mockImplementation(pending);
  });

  it('keeps the current org when a previous org success resolves last', async () => {
    const fake = orgReads();
    const real = orgReads();
    routeReads({ fake, real }, { 'b-fake': fake.items, 'b-real': real.items });

    const { result, rerender } = renderHook(({ id }) => useProgramBudgets(id), {
      initialProps: { id: 'fake' },
    });
    await waitFor(() => expect(programsApi.list).toHaveBeenCalledWith('fake'));

    // Switch org in place; the "fake" reads stay in flight.
    rerender({ id: 'real' });
    await waitFor(() => expect(programsApi.list).toHaveBeenCalledWith('real'));

    // The CURRENT org (real) resolves first; state is correct.
    await settle(
      () => real.programs.resolve(ok({ programs: [{ id: 'p-real', name: 'Real Program' }] })),
      () => real.budgets.resolve(ok([{ id: 'b-real' }])),
      () => real.actuals.resolve(ok([{ program_id: 'p-real', planned: 1000, actual: 250 }])),
      () => real.items.resolve(ok([{ id: 'li-real', program_id: 'p-real' }])),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.budgetId).toBe('b-real');
    expect(result.current.rows).toEqual([
      realRow('p-real', 'Real Program', { planned: 1000, actual: 250 }),
    ]);
    expect(result.current.error).toBe(false);

    // The STALE org (fake) resolves LAST; the fix must drop its writes.
    await settle(
      () => fake.programs.resolve(ok({ programs: [{ id: 'p-fake', name: 'Fake Program' }] })),
      () => fake.budgets.resolve(ok([{ id: 'b-fake' }])),
      () => fake.actuals.resolve(ok([{ program_id: 'p-fake', planned: 999, actual: 888 }])),
      () => fake.items.resolve(ok([{ id: 'li-fake', program_id: 'p-fake' }])),
    );

    expect(result.current.budgetId).toBe('b-real');
    expect(result.current.rows.map((r) => r.programId)).toEqual(['p-real']);
    expect(result.current.rows).toEqual([
      realRow('p-real', 'Real Program', { planned: 1000, actual: 250 }),
    ]);
    expect(result.current.error).toBe(false);
    expect(result.current.loading).toBe(false);
    expect(console.error).not.toHaveBeenCalled();
  });

  it('keeps a correctly loaded current org when a previous org read rejects last', async () => {
    const fake = orgReads();
    const real = orgReads();
    routeReads({ fake, real }, { 'b-fake': fake.items, 'b-real': real.items });

    const { result, rerender } = renderHook(({ id }) => useProgramBudgets(id), {
      initialProps: { id: 'fake' },
    });
    await waitFor(() => expect(programsApi.list).toHaveBeenCalledWith('fake'));
    rerender({ id: 'real' });
    await waitFor(() => expect(programsApi.list).toHaveBeenCalledWith('real'));

    await settle(
      () => real.programs.resolve(ok({ programs: [{ id: 'p-real', name: 'Real Program' }] })),
      () => real.budgets.resolve(ok([{ id: 'b-real' }])),
      () => real.actuals.resolve(ok([{ program_id: 'p-real', planned: 1000, actual: 250 }])),
      () => real.items.resolve(ok([{ id: 'li-real', program_id: 'p-real' }])),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.rows).toEqual([
      realRow('p-real', 'Real Program', { planned: 1000, actual: 250 }),
    ]);
    expect(result.current.error).toBe(false);

    // The stale org's programs read REJECTS after the current org loaded.
    // Without the catch guard this would wipe rows and raise an error banner.
    await settle(() => fake.programs.reject(new Error('fake org read failed')));

    expect(result.current.rows.map((r) => r.programId)).toEqual(['p-real']);
    expect(result.current.rows).toEqual([
      realRow('p-real', 'Real Program', { planned: 1000, actual: 250 }),
    ]);
    expect(result.current.budgetId).toBe('b-real');
    expect(result.current.error).toBe(false);
    expect(result.current.loading).toBe(false);
  });

  it('does not clear the loading spinner when a stale org resolves while the current org is still loading', async () => {
    const fake = orgReads();
    const real = orgReads();
    routeReads({ fake, real }, { 'b-fake': fake.items, 'b-real': real.items });

    const { result, rerender } = renderHook(({ id }) => useProgramBudgets(id), {
      initialProps: { id: 'fake' },
    });
    await waitFor(() => expect(programsApi.list).toHaveBeenCalledWith('fake'));
    rerender({ id: 'real' });
    await waitFor(() => expect(programsApi.list).toHaveBeenCalledWith('real'));
    expect(result.current.loading).toBe(true);

    // The stale org resolves fully while the current org is STILL pending.
    await settle(
      () => fake.programs.resolve(ok({ programs: [{ id: 'p-fake', name: 'Fake Program' }] })),
      () => fake.budgets.resolve(ok([{ id: 'b-fake' }])),
      () => fake.actuals.resolve(ok([{ program_id: 'p-fake', planned: 999, actual: 888 }])),
      () => fake.items.resolve(ok([{ id: 'li-fake', program_id: 'p-fake' }])),
    );

    // The spinner stays up and no stale rows leak in.
    expect(result.current.loading).toBe(true);
    expect(result.current.rows).toEqual([]);
    expect(result.current.budgetId).toBeNull();

    // The current org resolves last and wins.
    await settle(
      () => real.programs.resolve(ok({ programs: [{ id: 'p-real', name: 'Real Program' }] })),
      () => real.budgets.resolve(ok([{ id: 'b-real' }])),
      () => real.actuals.resolve(ok([{ program_id: 'p-real', planned: 1000, actual: 250 }])),
      () => real.items.resolve(ok([{ id: 'li-real', program_id: 'p-real' }])),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.rows).toEqual([
      realRow('p-real', 'Real Program', { planned: 1000, actual: 250 }),
    ]);
    expect(result.current.budgetId).toBe('b-real');
    expect(result.current.error).toBe(false);
  });

  it('ignores a late read after the organization becomes null', async () => {
    const fake = orgReads();
    routeReads({ fake }, { 'b-fake': fake.items });

    const { result, rerender } = renderHook(({ id }) => useProgramBudgets(id), {
      initialProps: { id: 'fake' },
    });
    await waitFor(() => expect(programsApi.list).toHaveBeenCalledWith('fake'));

    rerender({ id: null });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.rows).toEqual([]);
    expect(result.current.budgetId).toBeNull();
    expect(result.current.error).toBe(false);

    // A late read for the previous org must not repaint anything.
    await settle(
      () => fake.programs.resolve(ok({ programs: [{ id: 'p-fake', name: 'Fake Program' }] })),
      () => fake.budgets.resolve(ok([{ id: 'b-fake' }])),
      () => fake.actuals.resolve(ok([{ program_id: 'p-fake', planned: 999, actual: 888 }])),
      () => fake.items.resolve(ok([{ id: 'li-fake', program_id: 'p-fake' }])),
    );

    expect(result.current.rows).toEqual([]);
    expect(result.current.budgetId).toBeNull();
    expect(result.current.error).toBe(false);
    expect(result.current.loading).toBe(false);
  });

  it('saves the current org program after a race, not the previous org program', async () => {
    const fake = orgReads();
    const real = orgReads();
    routeReads({ fake, real }, { 'b-fake': fake.items, 'b-real': real.items });

    // The current org has an active budget but nothing planned yet, so a save
    // takes the createBudgetLineItem path that carries `program_id`, the exact
    // path the cross-org corruption report describes.
    mocked(financialsApi.createBudgetLineItem).mockResolvedValue({
      data: { id: 'li-new' },
      error: null,
    });

    const { result, rerender } = renderHook(({ id }) => useProgramBudgets(id), {
      initialProps: { id: 'fake' },
    });
    await waitFor(() => expect(programsApi.list).toHaveBeenCalledWith('fake'));
    rerender({ id: 'real' });
    await waitFor(() => expect(programsApi.list).toHaveBeenCalledWith('real'));

    await settle(
      () => real.programs.resolve(ok({ programs: [{ id: 'p-real', name: 'Real Program' }] })),
      () => real.budgets.resolve(ok([{ id: 'b-real' }])),
      () => real.actuals.resolve(ok([{ program_id: 'p-real', planned: 0, actual: 0 }])),
      () => real.items.resolve(ok([])),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));

    // The stale org resolves last and is dropped.
    await settle(
      () => fake.programs.resolve(ok({ programs: [{ id: 'p-fake', name: 'Fake Program' }] })),
      () => fake.budgets.resolve(ok([{ id: 'b-fake' }])),
      () => fake.actuals.resolve(ok([{ program_id: 'p-fake', planned: 999, actual: 888 }])),
      () => fake.items.resolve(ok([{ id: 'li-fake', program_id: 'p-fake' }])),
    );
    expect(result.current.rows.map((r) => r.programId)).toEqual(['p-real']);

    let saved: boolean | undefined;
    await act(async () => {
      saved = await result.current.setPlanned('p-real', 500);
    });
    expect(saved).toBe(true);

    // The line item is written against the CURRENT org's budget and program,
    // never against the previous org's program ids.
    expect(financialsApi.createBudgetLineItem).toHaveBeenCalledWith({
      nonprofit_id: 'real',
      budget_id: 'b-real',
      program_id: 'p-real',
      planned_amount: 500,
    });
    expect(financialsApi.createBudgetLineItem).not.toHaveBeenCalledWith(
      expect.objectContaining({ nonprofit_id: 'fake' }),
    );
    expect(financialsApi.createBudgetLineItem).not.toHaveBeenCalledWith(
      expect.objectContaining({ program_id: 'p-fake' }),
    );
    // After the save the rows still belong to the current org.
    expect(result.current.rows.map((r) => r.programId)).toEqual(['p-real']);
    expect(result.current.saving).toBe(false);
    expect(result.current.budgetId).toBe('b-real');
    expect(result.current.error).toBe(false);
  });

  it('drops a stale error-envelope (not a rejection) when the current org has loaded', async () => {
    // A read that RESOLVES with `{ error }` does not reject, so it never enters
    // `catch`; the post-`await` guard is what must drop it, before `failedReads`
    // would otherwise throw and wipe the current org.
    const fake = orgReads();
    const real = orgReads();
    routeReads({ fake, real }, { 'b-fake': fake.items, 'b-real': real.items });

    const { result, rerender } = renderHook(({ id }) => useProgramBudgets(id), {
      initialProps: { id: 'fake' },
    });
    await waitFor(() => expect(programsApi.list).toHaveBeenCalledWith('fake'));
    rerender({ id: 'real' });
    await waitFor(() => expect(programsApi.list).toHaveBeenCalledWith('real'));

    await settle(
      () => real.programs.resolve(ok({ programs: [{ id: 'p-real', name: 'Real Program' }] })),
      () => real.budgets.resolve(ok([{ id: 'b-real' }])),
      () => real.actuals.resolve(ok([{ program_id: 'p-real', planned: 1000, actual: 250 }])),
      () => real.items.resolve(ok([{ id: 'li-real', program_id: 'p-real' }])),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.rows).toEqual([
      realRow('p-real', 'Real Program', { planned: 1000, actual: 250 }),
    ]);
    expect(result.current.error).toBe(false);

    // The stale org's budgets read RESOLVES with an error envelope (not reject)
    // after the current org loaded.
    await settle(
      () => fake.programs.resolve(ok({ programs: [] })),
      () => fake.budgets.resolve({ data: [], error: { message: 'stale budgets failed' } }),
      () => fake.actuals.resolve(ok([])),
    );

    expect(result.current.rows.map((r) => r.programId)).toEqual(['p-real']);
    expect(result.current.rows).toEqual([
      realRow('p-real', 'Real Program', { planned: 1000, actual: 250 }),
    ]);
    expect(result.current.budgetId).toBe('b-real');
    expect(result.current.error).toBe(false);
    expect(result.current.loading).toBe(false);
  });

  it('still writes current-org state on a same-org refetch after a save', async () => {
    // The guard must not suppress legitimate same-org writes: after a save the
    // hook re-`refetch`es for the SAME org and must update rows/budgetId. This
    // pins the false-positive risk of the guard (skipping an in-org reload).
    const real = orgReads();
    routeReads({ real }, { 'b-real': real.items });
    mocked(financialsApi.createBudgetLineItem).mockResolvedValue({
      data: { id: 'li-new' },
      error: null,
    });

    const { result } = renderHook(({ id }) => useProgramBudgets(id), {
      initialProps: { id: 'real' },
    });
    await waitFor(() => expect(programsApi.list).toHaveBeenCalledWith('real'));

    await settle(
      () => real.programs.resolve(ok({ programs: [{ id: 'p-real', name: 'Real Program' }] })),
      () => real.budgets.resolve(ok([{ id: 'b-real' }])),
      () => real.actuals.resolve(ok([{ program_id: 'p-real', planned: 0, actual: 0 }])),
      () => real.items.resolve(ok([])),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.rows.map((r) => r.programId)).toEqual(['p-real']);

    // A save triggers a re-`refetch` for the same org; the reads are re-routed
    // to fresh pending deferreds, so fire the save (it awaits the refetch) and
    // only then settle the reads, so `setPlanned` can complete.
    const reReads = orgReads();
    routeReads({ real: reReads }, { 'b-real': reReads.items });
    let saveDone: Promise<boolean> | undefined;
    act(() => {
      saveDone = result.current.setPlanned('p-real', 500);
    });

    expect(financialsApi.createBudgetLineItem).toHaveBeenCalledWith({
      nonprofit_id: 'real',
      budget_id: 'b-real',
      program_id: 'p-real',
      planned_amount: 500,
    });
    // The reload fired for the same org (programsApi.list called again).
    await waitFor(() => expect(programsApi.list).toHaveBeenCalledTimes(2));

    await settle(
      () => reReads.programs.resolve(ok({ programs: [{ id: 'p-real', name: 'Real Program' }] })),
      () => reReads.budgets.resolve(ok([{ id: 'b-real' }])),
      () => reReads.actuals.resolve(ok([{ program_id: 'p-real', planned: 500, actual: 0 }])),
      () => reReads.items.resolve(ok([{ id: 'li-new', program_id: 'p-real' }])),
    );
    await act(async () => {
      const saved = await saveDone;
      expect(saved).toBe(true);
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    // Same-org reload wrote through: planned now reflects the persisted 500.
    expect(result.current.rows).toEqual([
      realRow('p-real', 'Real Program', { lineItemId: 'li-new', planned: 500, actual: 0 }),
    ]);
    expect(result.current.saving).toBe(false);
    expect(result.current.error).toBe(false);
  });

  it('saves a planned amount via the create-budget path for the current org', async () => {
    // When the current org has NO active budget, a save creates the budget with
    // the current `nonprofit_id` before writing the line item. This pins that
    // the create-budget branch never crosses orgs and updates `budgetId`.
    const real = orgReads();
    routeReads({ real }, {});
    mocked(financialsApi.createBudget).mockResolvedValue({
      data: { id: 'b-created' },
      error: null,
    });
    mocked(financialsApi.createBudgetLineItem).mockResolvedValue({
      data: { id: 'li-new' },
      error: null,
    });

    const { result } = renderHook(({ id }) => useProgramBudgets(id), {
      initialProps: { id: 'real' },
    });
    await waitFor(() => expect(programsApi.list).toHaveBeenCalledWith('real'));

    await settle(
      () => real.programs.resolve(ok({ programs: [{ id: 'p-real', name: 'Real Program' }] })),
      () => real.budgets.resolve(ok([])),
      () => real.actuals.resolve(ok([{ program_id: 'p-real', planned: 0, actual: 0 }])),
      () => real.items.resolve(ok([])),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.budgetId).toBeNull();

    // Fire the save (it creates the budget, then awaits a re-`refetch` reading
    // fresh pending deferreds); settle those reads so the save can complete.
    const reReads = orgReads();
    routeReads({ real: reReads }, { 'b-created': reReads.items });
    let saveDone: Promise<boolean> | undefined;
    act(() => {
      saveDone = result.current.setPlanned('p-real', 750);
    });
    // Let the awaited createBudget resolve so setPlanned proceeds to call
    // createBudgetLineItem before asserting on it.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });

    expect(financialsApi.createBudget).toHaveBeenCalledWith(
      expect.objectContaining({ nonprofit_id: 'real', status: 'active' }),
    );
    expect(financialsApi.createBudgetLineItem).toHaveBeenCalledWith({
      nonprofit_id: 'real',
      budget_id: 'b-created',
      program_id: 'p-real',
      planned_amount: 750,
    });
    expect(financialsApi.createBudgetLineItem).not.toHaveBeenCalledWith(
      expect.objectContaining({ program_id: 'p-fake' }),
    );

    await settle(
      () => reReads.programs.resolve(ok({ programs: [{ id: 'p-real', name: 'Real Program' }] })),
      () => reReads.budgets.resolve(ok([{ id: 'b-created' }])),
      () => reReads.actuals.resolve(ok([{ program_id: 'p-real', planned: 750, actual: 0 }])),
      () => reReads.items.resolve(ok([{ id: 'li-new', program_id: 'p-real' }])),
    );
    await act(async () => {
      const saved = await saveDone;
      expect(saved).toBe(true);
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    // budgetId was updated by the save path and the reload kept it.
    expect(result.current.budgetId).toBe('b-created');
    expect(result.current.saving).toBe(false);
  });
});
