import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useOrgFeatureFlag, useOrgFeatureFlags } from './useOrgFeatureFlags';

const h = vi.hoisted(() => ({
  listOrgFeatureFlags: vi.fn(),
  authConfigured: false,
  sessionUser: null as { id: string } | null,
}));

vi.mock('@api/domains/orgFeatureFlags', () => ({
  listOrgFeatureFlags: h.listOrgFeatureFlags,
}));

vi.mock('@api/domains/auth', () => ({
  isAuthConfigured: () => h.authConfigured,
  getSessionUserAuth: async () => ({ data: { user: h.sessionUser }, error: null }),
}));

function wrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

describe('useOrgFeatureFlags', () => {
  beforeEach(() => {
    h.listOrgFeatureFlags.mockReset();
    h.authConfigured = false;
    h.sessionUser = null;
  });

  it('reads rollout flags on by default for an organization and keeps training consent opt-in', async () => {
    h.listOrgFeatureFlags.mockResolvedValue({ data: [], error: null });
    const { result } = renderHook(() => useOrgFeatureFlags('org-a'), { wrapper: wrapper() });
    expect(result.current.isEnabled('tasks.task_bank')).toBe(true);
    expect(result.current.isEnabled('phil.training_consent')).toBe(false);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.isEnabled('tasks.task_bank')).toBe(true);
    expect(result.current.isEnabled('billing.plan_tiers')).toBe(true);
    expect(result.current.isEnabled('cards.build_with_phil')).toBe(true);
    expect(result.current.isEnabled('phil.training_consent')).toBe(false);
    expect(result.current.error).toBe(false);
    expect(h.listOrgFeatureFlags).toHaveBeenCalledWith('org-a');
  });

  it('honors an explicit enabled = false kill switch and explicit training consent opt-in', async () => {
    h.listOrgFeatureFlags.mockResolvedValue({
      data: [
        { flag_key: 'tasks.task_bank', enabled: false },
        { flag_key: 'phil.training_consent', enabled: true },
      ],
      error: null,
    });
    const { result } = renderHook(() => useOrgFeatureFlags('org-a'), {
      wrapper: wrapper(),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.isEnabled('tasks.task_bank')).toBe(false);
    expect(result.current.isEnabled('phil.training_consent')).toBe(true);
    expect(result.current.isEnabled('home.card_grid')).toBe(true);
  });

  it('reads useOrgFeatureFlag on for a rollout flag when the organization has no rows', async () => {
    h.listOrgFeatureFlags.mockResolvedValue({ data: [], error: null });
    const { result } = renderHook(() => useOrgFeatureFlag('tasks.task_bank', 'org-a'), {
      wrapper: wrapper(),
    });
    await waitFor(() => expect(h.listOrgFeatureFlags).toHaveBeenCalled());
    expect(result.current).toBe(true);
  });

  it('fails closed when the read fails', async () => {
    h.listOrgFeatureFlags.mockResolvedValue({
      data: [{ flag_key: 'tasks.task_bank', enabled: true }],
      error: new Error('permission denied for table org_feature_flags'),
    });
    const { result } = renderHook(() => useOrgFeatureFlags('org-a'), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.error).toBe(true));
    expect(result.current.isEnabled('tasks.task_bank')).toBe(false);
  });

  it('fails closed when the read throws', async () => {
    h.listOrgFeatureFlags.mockRejectedValue(new Error('network down'));
    const { result } = renderHook(() => useOrgFeatureFlags('org-a'), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.error).toBe(true));
    expect(result.current.isEnabled('tasks.task_bank')).toBe(false);
  });

  it('reads every flag off and never queries without a resolved organization', () => {
    for (const emptyOrg of [null, undefined, '', 'unclaimed-user-dashboard'] as const) {
      const { result } = renderHook(() => useOrgFeatureFlags(emptyOrg), { wrapper: wrapper() });
      expect(result.current.isEnabled('tasks.task_bank')).toBe(false);
      expect(result.current.getOverride('phil.actors_runtime')).toBeUndefined();
      expect(result.current.loading).toBe(false);
    }
    expect(h.listOrgFeatureFlags).not.toHaveBeenCalled();
  });

  it('exposes explicit per-org overrides separately from default-off flags and mounts safely without a QueryClientProvider', async () => {
    h.listOrgFeatureFlags.mockResolvedValue({
      data: [
        { flag_key: 'rail.four_rooms', enabled: true },
        { flag_key: 'phil_gemma4_v8_multilora', enabled: false },
        { flag_key: 'phil.manage_page', enabled: false },
      ],
      error: null,
    });
    const { result } = renderHook(() => useOrgFeatureFlags('org-a'), { wrapper: wrapper() });
    // Synchronous initial state before query settles
    expect(result.current.isEnabled('rail.four_rooms')).toBe(false);
    expect(result.current.isEnabled('phil_gemma4_v8_multilora')).toBe(true);
    expect(result.current.isEnabled('phil.actors_runtime')).toBe(true);
    expect(result.current.isEnabled('phil.manage_page')).toBe(true);
    expect(result.current.getOverride('rail.four_rooms')).toBeUndefined();
    expect(result.current.getOverride('phil_gemma4_v8_multilora')).toBeUndefined();

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.isEnabled('rail.four_rooms')).toBe(true);
    expect(result.current.getOverride('rail.four_rooms')).toBe(true);
    expect(result.current.isEnabled('phil_gemma4_v8_multilora')).toBe(false);
    expect(result.current.getOverride('phil_gemma4_v8_multilora')).toBe(false);
    expect(result.current.isEnabled('phil.manage_page')).toBe(false);
    expect(result.current.getOverride('phil.manage_page')).toBe(false);
    expect(result.current.getOverride('org.record_model_v2')).toBeUndefined();

    // Bare renderHook without QueryClientProvider does not throw or fire network calls
    h.listOrgFeatureFlags.mockClear();
    const bare = renderHook(() => useOrgFeatureFlags('org-a'));
    expect(bare.result.current.isEnabled('tasks.task_bank')).toBe(true);
    expect(bare.result.current.isEnabled('phil.actors_runtime')).toBe(true);
    expect(bare.result.current.isEnabled('phil_gemma4_v8_multilora')).toBe(true);
    expect(bare.result.current.isEnabled('rail.four_rooms')).toBe(false);
    expect(bare.result.current.getOverride('phil_gemma4_v8_multilora')).toBeUndefined();
    expect(h.listOrgFeatureFlags).not.toHaveBeenCalled();
  });

  it('skips querying for static demo org IDs and returns all flags off', () => {
    for (const demoOrg of [
      'Oak Street Community Center',
      'oak-street',
      'oak-street-staff-home-0',
      'demo-nonprofit',
    ]) {
      const { result } = renderHook(() => useOrgFeatureFlags(demoOrg), { wrapper: wrapper() });
      expect(result.current.isEnabled('tasks.task_bank')).toBe(false);
      expect(result.current.isEnabled('phil.widget_create')).toBe(false);
      expect(result.current.getOverride('tasks.task_bank')).toBeUndefined();
      expect(result.current.loading).toBe(false);
      expect(result.current.error).toBe(false);
    }
    expect(h.listOrgFeatureFlags).not.toHaveBeenCalled();
  });

  it('skips querying when auth is configured with no signed-in user', async () => {
    h.authConfigured = true;
    h.sessionUser = null;
    const { result } = renderHook(() => useOrgFeatureFlags('org-a'), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.isEnabled('tasks.task_bank')).toBe(false);
    expect(result.current.error).toBe(false);
    expect(h.listOrgFeatureFlags).not.toHaveBeenCalled();

    h.sessionUser = { id: 'user-1' };
    h.listOrgFeatureFlags.mockResolvedValue({ data: [], error: null });
    const signedIn = renderHook(() => useOrgFeatureFlags('org-a'), { wrapper: wrapper() });
    await waitFor(() => expect(signedIn.result.current.loading).toBe(false));
    expect(h.listOrgFeatureFlags).toHaveBeenCalledWith('org-a');
    expect(signedIn.result.current.isEnabled('tasks.task_bank')).toBe(true);
  });

  it('stages ring_0 dark flags on mind-light-test-nonprofit while keeping explicitOnly flags and customer defaults off', async () => {
    h.listOrgFeatureFlags.mockResolvedValue({ data: [], error: null });
    const sandbox = renderHook(() => useOrgFeatureFlags('mind-light-test-nonprofit'), {
      wrapper: wrapper(),
    });
    expect(sandbox.result.current.isEnabled('multi_stakeholder_orchestration_v1')).toBe(true);
    expect(sandbox.result.current.isEnabled('financials.disbursements')).toBe(true);
    expect(sandbox.result.current.isEnabled('verification.eligibility_grid')).toBe(true);
    expect(sandbox.result.current.isEnabled('rail.four_rooms')).toBe(false);
    expect(sandbox.result.current.isEnabled('phil.training_consent')).toBe(false);
    await waitFor(() => expect(sandbox.result.current.loading).toBe(false));
    expect(sandbox.result.current.isEnabled('multi_stakeholder_orchestration_v1')).toBe(true);
    expect(sandbox.result.current.isEnabled('rail.four_rooms')).toBe(false);

    const customer = renderHook(() => useOrgFeatureFlags('org-a'), { wrapper: wrapper() });
    await waitFor(() => expect(customer.result.current.loading).toBe(false));
    expect(customer.result.current.isEnabled('multi_stakeholder_orchestration_v1')).toBe(false);
    expect(customer.result.current.isEnabled('financials.disbursements')).toBe(false);
    expect(customer.result.current.isEnabled('verification.eligibility_grid')).toBe(false);
  });
});
