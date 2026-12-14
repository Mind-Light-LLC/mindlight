import {
  mocks,
  fixtureInput as input,
  provisioned as success,
  deferred,
  attempt,
} from './createAccountLifecycle.testUtils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { provisionCreateAccountWorkspace } from './provisionCreateAccountWorkspace';
import type { CreateAccountInput } from './createAccountFlowTypes';
const claimed = {
  data: { success: false, code: 'already_claimed', nonprofitId: 'np-A' },
  error: null,
};
function dependencies() {
  const guard = attempt();
  return {
    abandon: guard.abandon,
    attempt: guard,
    navigate: vi.fn(),
    fetchProfile: vi.fn().mockResolvedValue({
      nonprofit_id: 'np-A',
      user_type: 'nonprofit_admin',
    }),
    setClaimBlockedContext: vi.fn(),
    setClaimantSnapshot: vi.fn(),
    setError: vi.fn(),
    setPhase: vi.fn(),
  };
}
afterEach(() => vi.useRealTimers());
describe('provision continuation ownership', () => {
  it.each(['success', 'claimed'])(
    'stops follow-on work after abandoned provision %s',
    async (result) => {
      const response = deferred<unknown>();
      mocks.provision.mockReturnValueOnce(response.promise);
      const deps = dependencies();
      const task = provisionCreateAccountWorkspace(input, 'fixture-user', null, deps);
      deps.abandon();
      response.resolve(result === 'success' ? success : claimed);
      await expect(task).rejects.toThrow('abandoned attempt');
      expect(deps.fetchProfile).not.toHaveBeenCalled();
      expect(mocks.join).not.toHaveBeenCalled();
      expect(mocks.bootstrap).not.toHaveBeenCalled();
      expect(deps.navigate).not.toHaveBeenCalled();
    },
  );

  it('stops after an already-started profile poll returns', async () => {
    const response = deferred<Record<string, unknown> | null>();
    const deps = dependencies();
    deps.fetchProfile.mockReturnValueOnce(response.promise);
    const task = provisionCreateAccountWorkspace(input, 'fixture-user', null, deps);
    await vi.waitFor(() => expect(deps.fetchProfile).toHaveBeenCalledTimes(1));
    deps.abandon();
    response.resolve({ nonprofit_id: 'np-A', user_type: 'nonprofit_admin' });
    await expect(task).rejects.toThrow('abandoned attempt');
    expect(deps.fetchProfile).toHaveBeenCalledTimes(1);
    expect(mocks.readiness).not.toHaveBeenCalled();
    expect(mocks.bootstrap).not.toHaveBeenCalled();
    expect(deps.navigate).not.toHaveBeenCalled();
  });

  it('stops after an already-started access request returns', async () => {
    const response = deferred<{ data: { success: boolean }; error: null }>();
    mocks.provision.mockResolvedValue(claimed);
    mocks.join.mockReturnValueOnce(response.promise);
    const deps = dependencies();
    const task = provisionCreateAccountWorkspace(input, 'fixture-user', null, deps);
    await vi.waitFor(() => expect(mocks.join).toHaveBeenCalledTimes(1));
    deps.abandon();
    response.resolve({ data: { success: true }, error: null });
    await expect(task).rejects.toThrow('abandoned attempt');
    expect(deps.navigate).not.toHaveBeenCalled();
    expect(deps.setClaimantSnapshot).not.toHaveBeenCalled();
  });

  it('stops after already-started readiness without another profile request', async () => {
    vi.useFakeTimers();
    const response = deferred<{ data: { ready: boolean }; error: null }>();
    mocks.readiness.mockReturnValueOnce(response.promise);
    const deps = dependencies();
    deps.fetchProfile.mockResolvedValue(null);
    const task = provisionCreateAccountWorkspace(input, 'fixture-user', null, deps);
    const settled = task.then(
      (result) => result,
      (error: unknown) => error,
    );
    await vi.advanceTimersByTimeAsync(10000);
    expect(mocks.readiness).toHaveBeenCalledTimes(1);
    expect(deps.fetchProfile).toHaveBeenCalledTimes(25);
    deps.abandon();
    deps.fetchProfile.mockResolvedValue({ nonprofit_id: 'np-A', user_type: 'nonprofit_admin' });
    response.resolve({ data: { ready: true }, error: null });
    await vi.advanceTimersByTimeAsync(2000);
    expect(await settled).toEqual(new Error('abandoned attempt'));
    expect(deps.fetchProfile).toHaveBeenCalledTimes(25);
    expect(deps.navigate).not.toHaveBeenCalled();
  });

  it('keeps active provisioning and the exact server destination', async () => {
    const deps = dependencies();
    await expect(
      provisionCreateAccountWorkspace(input, 'fixture-user', null, deps),
    ).resolves.toEqual({ kind: 'navigated', destination: success.data.dashboardPath });
    expect(mocks.bootstrap).toHaveBeenCalledTimes(1);
    expect(deps.navigate).toHaveBeenCalledWith(success.data.dashboardPath, { replace: true });
  });

  it('preserves the existing-workspace link path and token payload', async () => {
    const selected: CreateAccountInput = {
      ...input,
      entryMode: 'workspace_list',
      registryMatch: {
        id: 'np-A',
        name: 'Fixture Organization',
        ein: '47-1820934',
        source: 'mindlight',
        city: '',
        state: '',
        zip: '',
        address: '',
        category: '',
        description: '',
        logo_url: null,
        website_url: null,
        owner_id: null,
        is_verified: false,
        total_revenue: null,
        ntee_code: null,
      },
    };
    await provisionCreateAccountWorkspace(selected, 'fixture-user', null, dependencies());
    expect(mocks.provision).toHaveBeenCalledWith(
      expect.objectContaining({ nonprofitId: 'np-A', adminIntent: true }),
      { accessToken: null },
    );
  });
});
