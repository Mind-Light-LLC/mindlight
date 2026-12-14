import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import { useCreateAccountFlow } from './useCreateAccountFlow';
import {
  resumeStateFromCreateAccountInput,
  writeCreateAccountResumeState,
} from './createAccountResumeState';
import type { CreateAccountInput, SignUpResponse } from './createAccountFlowTypes';
const mocks = vi.hoisted(() => ({
  user: null as { id: string } | null,
  send: vi.fn(),
  verify: vi.fn(),
  profile: vi.fn(),
  metadata: vi.fn(),
  assent: vi.fn(),
  save: vi.fn(),
  complete: vi.fn(),
  provision: vi.fn(),
  readiness: vi.fn(),
  join: vi.fn(),
  bootstrap: vi.fn(),
  navigate: vi.fn(),
}));
vi.mock('react-router', () => ({ useNavigate: () => mocks.navigate }));
vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({
    user: mocks.user,
    signInWithOtp: mocks.send,
    verifyOtp: mocks.verify,
    clearAuthError: vi.fn(),
  }),
}));
vi.mock('@contexts/UserProfileContext', () => ({
  useProfile: () => ({ fetchProfile: mocks.profile }),
}));
vi.mock('@api/domains/auth', () => ({
  isAuthConfigured: () => true,
  updateUserAuth: mocks.metadata,
}));
vi.mock('@api/domains/legalAssent', () => ({
  legalAssentApi: { recordSignupAssent: mocks.assent },
}));
vi.mock('@api', () => ({
  adminApi: {
    linkCreateAccountExistingNonprofit: mocks.provision,
    createAccountProvisionFromEin: mocks.provision,
    verifyDashboardReadiness: mocks.readiness,
    submitJoinRequest: mocks.join,
  },
  onboardingRecoveryApi: { saveRun: mocks.save, completeRun: mocks.complete },
}));
vi.mock('./startMissionLedgerBootstrap', () => ({
  startMissionLedgerBootstrap: mocks.bootstrap,
}));
vi.mock('@lib/monitoring', () => ({ trackEvent: vi.fn(), trackError: vi.fn() }));

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}
const inputA: CreateAccountInput = {
  fullName: 'Alex Fixture',
  nonprofitName: 'Organization A',
  positionTitle: 'Founder',
  email: 'alex@org-a.example',
  registryMatch: null,
  entryMode: 'ein_not_listed',
  einRaw: '47-1820934',
  country: 'US',
  nonprofitWebsiteUrl: '',
};
const inputB = {
  ...inputA,
  nonprofitName: 'Organization B',
  email: 'sam@org-b.example',
  einRaw: '47-1820935',
};
const verified: SignUpResponse = {
  data: { user: { id: 'fixture-user' }, session: { access_token: 'synthetic-fixture-token' } },
  error: null,
};
const provisioned = {
  data: { success: true, nonprofitId: 'np-A', dashboardPath: '/dashboard/np-A?receipt=fixture' },
  error: null,
};
function renderOtp(options?: Parameters<typeof useCreateAccountFlow>[0]) {
  writeCreateAccountResumeState(resumeStateFromCreateAccountInput(inputA, 'otp_code'));
  return renderHook(() => useCreateAccountFlow(options));
}
const fixtureInput = {
  ...inputA,
  nonprofitName: 'Fixture Organization',
  email: 'alex@fixture.example',
};
beforeEach(() => {
  vi.resetAllMocks();
  mocks.user = null;
  sessionStorage.clear();
  localStorage.clear();
  mocks.send.mockResolvedValue({ data: {}, error: null });
  mocks.verify.mockResolvedValue(verified);
  mocks.metadata.mockResolvedValue({ error: null });
  mocks.assent.mockResolvedValue({ error: null });
  mocks.save.mockResolvedValue({ ok: true });
  mocks.complete.mockResolvedValue({ error: null });
  mocks.provision.mockResolvedValue(provisioned);
  mocks.profile.mockResolvedValue({ nonprofit_id: 'np-A', user_type: 'nonprofit_admin' });
  mocks.join.mockResolvedValue({ data: { success: true }, error: null });
});
afterEach(cleanup);
function attempt() {
  let active = true;
  const assertCurrent = () => {
    if (!active) throw new Error('abandoned attempt');
  };
  return {
    abandon: () => {
      active = false;
    },
    isCurrent: () => active,
    assertCurrent,
    run: async <T>(operation: () => Promise<T>) => {
      assertCurrent();
      const result = await operation();
      assertCurrent();
      return result;
    },
  };
}
function startTask<T>(run: () => Promise<T>): Promise<T> {
  let task!: Promise<T>;
  act(() => {
    task = run();
  });
  return task;
}
function startVerification(flow: { result: { current: ReturnType<typeof useCreateAccountFlow> } }) {
  return startTask(() => flow.result.current.submitVerificationCodeAndProvision('123456'));
}
async function resolveTask<T, R>(
  response: { resolve: (value: T) => void },
  value: T,
  task: Promise<R>,
) {
  let result!: R;
  await act(async () => {
    response.resolve(value);
    result = await task;
  });
  return result;
}
export {
  mocks,
  inputA,
  inputB,
  fixtureInput,
  verified,
  provisioned,
  deferred,
  renderOtp,
  attempt,
  startTask,
  startVerification,
  resolveTask,
};
