import React from 'react';
import { render, renderHook, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DonorAutomationRule } from '@api';

const listDonorAutomationRules = vi.fn();
const recordDonorAutomationEvaluation = vi.fn();
const createDonorAutomationRule = vi.fn();
const setDonorAutomationRuleActive = vi.fn();
const deleteDonorAutomationRule = vi.fn();
const runAutomationAction = vi.fn();

vi.mock('@api', () => ({
  listDonorAutomationRules: (...a: unknown[]) => listDonorAutomationRules(...a),
  recordDonorAutomationEvaluation: (...a: unknown[]) => recordDonorAutomationEvaluation(...a),
  createDonorAutomationRule: (...a: unknown[]) => createDonorAutomationRule(...a),
  setDonorAutomationRuleActive: (...a: unknown[]) => setDonorAutomationRuleActive(...a),
  deleteDonorAutomationRule: (...a: unknown[]) => deleteDonorAutomationRule(...a),
}));

vi.mock('@contexts/AuthContext', () => ({
  useAuthSession: () => ({ user: { id: 'profile-1' } }),
}));

vi.mock('@features/phil', () => ({ DASHBOARD_TAB_ACCENTS: { donors: '#db2777' } }));

vi.mock('./automationActions', () => ({
  runAutomationAction: (...a: unknown[]) => runAutomationAction(...a),
}));

const { useDonorAutomations, MAX_ACTIONS_PER_CHECK } = await import('./useDonorAutomations');
const { default: AutomationsView } = await import('./AutomationsView');

const RULE: DonorAutomationRule = {
  id: 'rule-1',
  nonprofit_id: 'np-1',
  name: 'Big gifts',
  trigger_kind: 'gift_at_or_above',
  trigger_config: { minAmount: 100 },
  action_kind: 'create_task',
  action_config: {},
  is_active: true,
  last_evaluated_at: null,
  fired_keys: [],
  created_by: 'profile-1',
  created_at: '2026-08-01T00:00:00Z',
  updated_at: '2026-08-01T00:00:00Z',
};

const DONATIONS = Array.from({ length: 8 }, (_, i) => ({
  donor_email: `donor${i}@example.org`,
  donor_name: `Donor ${i}`,
  amount: 500,
  received_date: '2026-07-15',
}));

beforeEach(() => {
  vi.clearAllMocks();
  recordDonorAutomationEvaluation.mockImplementation(async (id, evaluatedAt, firedKeys) => ({
    data: { ...RULE, id, last_evaluated_at: evaluatedAt, fired_keys: [...firedKeys] },
    error: null,
  }));
  runAutomationAction.mockResolvedValue({ ok: true, detail: 'Task created.' });
});

describe('useDonorAutomations', () => {
  it('does not check, stamp, or seed while the donations array is still empty', async () => {
    listDonorAutomationRules.mockResolvedValue({ data: [RULE], error: null });

    const { result } = renderHook(() => useDonorAutomations('np-1', []));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.hasDonors).toBe(false);
    expect(runAutomationAction).not.toHaveBeenCalled();
    expect(recordDonorAutomationEvaluation).not.toHaveBeenCalled();
  });

  it('seeds on the first check once donors arrive: records every match, acts on nobody', async () => {
    listDonorAutomationRules.mockResolvedValue({ data: [RULE], error: null });

    const { result, rerender } = renderHook(
      ({ donations }: { donations: unknown[] }) => useDonorAutomations('np-1', donations),
      { initialProps: { donations: [] as unknown[] } },
    );
    await waitFor(() => expect(result.current.loading).toBe(false));

    rerender({ donations: DONATIONS });

    await waitFor(() => expect(recordDonorAutomationEvaluation).toHaveBeenCalledTimes(1));
    expect(runAutomationAction).not.toHaveBeenCalled();
    const [, , firedKeys] = recordDonorAutomationEvaluation.mock.calls[0];
    expect(firedKeys).toHaveLength(DONATIONS.length);
    await waitFor(() => expect(result.current.reports['rule-1']?.seeded).toBe(true));
  });

  it('acts on a rule that has been checked before, capped at MAX_ACTIONS_PER_CHECK', async () => {
    listDonorAutomationRules.mockResolvedValue({
      data: [{ ...RULE, last_evaluated_at: '2026-08-04T00:00:00Z' }],
      error: null,
    });

    const { result } = renderHook(() => useDonorAutomations('np-1', DONATIONS));

    await waitFor(() => expect(recordDonorAutomationEvaluation).toHaveBeenCalledTimes(1));
    expect(runAutomationAction).toHaveBeenCalledTimes(MAX_ACTIONS_PER_CHECK);
    await waitFor(() =>
      expect(result.current.reports['rule-1']?.deferred).toBe(
        DONATIONS.length - MAX_ACTIONS_PER_CHECK,
      ),
    );
  });

  it('never checks on a mount that declares its donations partial', async () => {
    listDonorAutomationRules.mockResolvedValue({
      data: [{ ...RULE, last_evaluated_at: '2026-08-04T00:00:00Z' }],
      error: null,
    });

    const { result } = renderHook(() =>
      useDonorAutomations('np-1', DONATIONS, { evaluate: false }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(runAutomationAction).not.toHaveBeenCalled();
    expect(recordDonorAutomationEvaluation).not.toHaveBeenCalled();
  });

  it('reports a failed evaluation write instead of showing the keys as saved', async () => {
    listDonorAutomationRules.mockResolvedValue({
      data: [{ ...RULE, last_evaluated_at: '2026-08-04T00:00:00Z' }],
      error: null,
    });
    recordDonorAutomationEvaluation.mockResolvedValue({
      data: null,
      error: { message: 'permission denied' },
    });

    const { result } = renderHook(() => useDonorAutomations('np-1', DONATIONS));

    await waitFor(() => expect(result.current.error).toContain('permission denied'));
    expect(result.current.rules[0].fired_keys).toEqual([]);
  });
});

describe('AutomationsView (Board 32)', () => {
  it('renders stored rules with switches and What ran this week beside them', async () => {
    listDonorAutomationRules.mockResolvedValue({
      data: [{ ...RULE, last_evaluated_at: '2026-08-04T00:00:00Z' }],
      error: null,
    });

    render(<AutomationsView nonprofitId="np-1" donations={DONATIONS} />);

    expect(await screen.findByText('WHAT PHIL DOES WITHOUT ASKING')).toBeInTheDocument();
    expect(screen.getByText('WHAT RAN THIS WEEK')).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Big gifts' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(
      screen.getByText(/Phil posts a follow-up task to you alone; nothing is sent to the donor/i),
    ).toBeInTheDocument();
    expect(await screen.findByText(/5 follow-up tasks posted/i)).toBeInTheDocument();
  });
});
