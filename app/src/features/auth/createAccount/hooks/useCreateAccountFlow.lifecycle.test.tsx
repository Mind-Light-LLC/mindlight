import {
  mocks,
  inputA,
  inputB,
  verified,
  provisioned,
  deferred,
  renderOtp,
  startTask,
  startVerification,
  resolveTask,
} from './createAccountLifecycle.testUtils';
import { StrictMode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useCreateAccountFlow } from './useCreateAccountFlow';
import {
  readCreateAccountResumeState,
  resumeStateFromCreateAccountInput,
  writeCreateAccountResumeState,
} from './createAccountResumeState';
import type { SignUpResponse } from './createAccountFlowTypes';
describe('create-account attempt lifecycle', () => {
  it.each([
    ['preserves B after unmounted A send success', true, 'success'],
    ['preserves B after unmounted A send failure', true, 'failure'],
    ['preserves B after unmounted A send rejection', true, 'rejection'],
    ['keeps a replacement organization and email within the same hook', false, 'success'],
  ] as const)('%s', async (_name, remount, result) => {
    const oldSend = deferred<SignUpResponse>();
    mocks.send.mockReturnValueOnce(oldSend.promise);
    const oldFlow = renderHook(() => useCreateAccountFlow());
    const oldTask = startTask(() => oldFlow.result.current.runCreateFlow(inputA));
    if (remount) oldFlow.unmount();
    const newFlow = remount ? renderHook(() => useCreateAccountFlow()) : oldFlow;
    await act(() => newFlow.result.current.runCreateFlow(inputB));
    expect(readCreateAccountResumeState()?.organizationName).toBe('Organization B');
    await act(async () => {
      if (result === 'rejection') oldSend.reject(new Error('old send failed'));
      else
        oldSend.resolve({
          data: {},
          error: result === 'failure' ? new Error('old send failed') : null,
        });
      await oldTask;
    });
    expect(readCreateAccountResumeState()?.organizationName).toBe('Organization B');
    expect(newFlow.result.current.error).toBe('');
    expect(newFlow.result.current.otpEmail).toBe(inputB.email);
    expect(readCreateAccountResumeState()?.organizationName).toBe(inputB.nonprofitName);
  });

  it.each(['success', 'failure'])('keeps reset state after old send %s', async (result) => {
    const oldSend = deferred<SignUpResponse>();
    mocks.send.mockReturnValueOnce(oldSend.promise);
    const flow = renderHook(() => useCreateAccountFlow());
    const oldTask = startTask(() => flow.result.current.runCreateFlow(inputA));
    act(() => flow.result.current.resetToForm());
    await resolveTask(
      oldSend,
      {
        data: {},
        error: result === 'failure' ? new Error('old send failed') : null,
      },
      oldTask,
    );
    expect(flow.result.current.phase).toBe('form');
    expect(flow.result.current.error).toBe('');
    expect(readCreateAccountResumeState()).toBeNull();
  });

  it.each(['unmount', 'reset', 'back'])(
    'starts no follow-up after verification %s',
    async (action) => {
      const oldVerify = deferred<SignUpResponse>();
      mocks.verify.mockReturnValueOnce(oldVerify.promise);
      const flow = renderOtp();
      const oldTask = startVerification(flow);
      if (action === 'unmount') flow.unmount();
      else if (action === 'reset') act(() => flow.result.current.resetToForm());
      else act(() => flow.result.current.backFromOtpToForm());
      await resolveTask(oldVerify, verified, oldTask);
      expect(mocks.metadata).not.toHaveBeenCalled();
      expect(mocks.assent).not.toHaveBeenCalled();
      expect(mocks.profile).not.toHaveBeenCalled();
      expect(mocks.save).not.toHaveBeenCalled();
      expect(mocks.provision).not.toHaveBeenCalled();
      expect(mocks.bootstrap).not.toHaveBeenCalled();
      expect(mocks.navigate).not.toHaveBeenCalled();
      expect(mocks.complete).not.toHaveBeenCalled();
    },
  );

  it('does not begin provisioning after an abandoned recovery save settles', async () => {
    const oldSave = deferred<{ ok: boolean }>();
    mocks.save.mockReturnValueOnce(oldSave.promise);
    const flow = renderOtp();
    const oldTask = startVerification(flow);
    await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(1));
    flow.unmount();
    await resolveTask(oldSave, { ok: true }, oldTask);
    expect(mocks.provision).not.toHaveBeenCalled();
    expect(mocks.bootstrap).not.toHaveBeenCalled();
    expect(mocks.navigate).not.toHaveBeenCalled();
    expect(mocks.complete).not.toHaveBeenCalled();
  });

  it('does not poll, bootstrap, navigate or settle recovery after abandoned provision success', async () => {
    const oldProvision = deferred<typeof provisioned>();
    mocks.provision.mockReturnValueOnce(oldProvision.promise);
    const flow = renderOtp();
    const oldTask = startVerification(flow);
    await waitFor(() => expect(mocks.provision).toHaveBeenCalledTimes(1));
    const profileBefore = mocks.profile.mock.calls.length;
    flow.unmount();
    await resolveTask(oldProvision, provisioned, oldTask);
    expect(mocks.profile).toHaveBeenCalledTimes(profileBefore);
    expect(mocks.bootstrap).not.toHaveBeenCalled();
    expect(mocks.navigate).not.toHaveBeenCalled();
    expect(mocks.complete).not.toHaveBeenCalled();
  });

  it('does not automatically request access after an abandoned claimed response', async () => {
    const oldProvision = deferred<unknown>();
    mocks.provision.mockReturnValueOnce(oldProvision.promise);
    const flow = renderOtp();
    const oldTask = startVerification(flow);
    await waitFor(() => expect(mocks.provision).toHaveBeenCalledTimes(1));
    flow.unmount();
    await resolveTask(
      oldProvision,
      {
        data: { success: false, code: 'already_claimed', nonprofitId: 'np-A' },
        error: null,
      },
      oldTask,
    );
    expect(mocks.join).not.toHaveBeenCalled();
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it.each(['navigate', 'unmount', 'intercept'])('settles the active flow with %s', async (mode) => {
    const onProvisioned = vi.fn();
    const flow = renderOtp(mode === 'intercept' ? { onProvisioned } : undefined);
    if (mode === 'unmount') mocks.navigate.mockImplementation(() => flow.unmount());
    await act(() => flow.result.current.submitVerificationCodeAndProvision('123456'));
    expect(mocks.provision).toHaveBeenCalledTimes(1);
    expect(mocks.complete).toHaveBeenCalledTimes(1);
    expect(mocks.navigate).toHaveBeenCalledTimes(mode === 'intercept' ? 0 : 1);
    if (mode === 'intercept') {
      expect(onProvisioned).toHaveBeenCalledWith('np-A', provisioned.data.dashboardPath);
    } else {
      expect(mocks.navigate).toHaveBeenCalledWith(provisioned.data.dashboardPath, {
        replace: true,
      });
    }
    if (mode === 'navigate') expect(flow.result.current.progressStage).toBe('workspace_ready');
  });

  it.each(['other-user', 'fixture-user'])(
    'ignores verify after identity changes through %s',
    async (lastIdentity) => {
      mocks.user = { id: 'fixture-user' };
      const oldVerify = deferred<SignUpResponse>();
      mocks.verify.mockReturnValueOnce(oldVerify.promise);
      const flow = renderOtp();
      const oldTask = startVerification(flow);
      mocks.user = { id: 'other-user' };
      flow.rerender();
      mocks.user = { id: lastIdentity };
      flow.rerender();
      await resolveTask(oldVerify, verified, oldTask);
      expect(mocks.metadata).not.toHaveBeenCalled();
      expect(mocks.provision).not.toHaveBeenCalled();
      expect(flow.result.current.phase).toBe('form');
    },
  );

  it('allows the first verified session identity to arrive before the OTP response', async () => {
    const response = deferred<SignUpResponse>();
    mocks.verify.mockReturnValueOnce(response.promise);
    const flow = renderOtp();
    const task = startVerification(flow);
    mocks.user = { id: 'fixture-user' };
    flow.rerender();
    await resolveTask(response, verified, task);
    expect(mocks.provision).toHaveBeenCalledTimes(1);
    expect(mocks.complete).toHaveBeenCalledTimes(1);
  });

  it.each([false, true])('resumes through StrictMode with delayed identity %s', async (delayed) => {
    if (!delayed) mocks.user = { id: 'fixture-user' };
    writeCreateAccountResumeState(resumeStateFromCreateAccountInput(inputA, 'provisioning'));
    const response = deferred<typeof provisioned>();
    mocks.provision.mockReturnValueOnce(response.promise);
    const flow = renderHook(() => useCreateAccountFlow(), { wrapper: StrictMode });
    if (delayed) {
      mocks.user = { id: 'fixture-user' };
      flow.rerender();
    }
    expect(mocks.provision).toHaveBeenCalledTimes(1);
    await act(async () => {
      response.resolve(provisioned);
    });
    await waitFor(() => expect(mocks.complete).toHaveBeenCalledTimes(1));
    expect(mocks.navigate).toHaveBeenCalledTimes(1);
    expect(mocks.verify).not.toHaveBeenCalled();
  });

  it('ignores a verification rejection after reset', async () => {
    const response = deferred<SignUpResponse>();
    mocks.verify.mockReturnValueOnce(response.promise);
    const flow = renderOtp();
    const task = startVerification(flow);
    act(() => flow.result.current.resetToForm());
    await act(async () => {
      response.reject(new Error('old invalid code'));
      await task;
    });
    expect(flow.result.current.error).toBe('');
    expect(flow.result.current.phase).toBe('form');
  });

  it.each([null, 'fixture-user', 'other-user'])(
    'keeps a retry bound to its claimant after %s hydration',
    async (identity) => {
      mocks.provision.mockResolvedValueOnce({
        data: { success: false, code: 'email_domain_mismatch', message: 'Use a work email.' },
        error: null,
      });
      const flow = renderOtp();
      await act(() => flow.result.current.submitVerificationCodeAndProvision('123456'));
      expect(flow.result.current.provisionRefusal?.code).toBe('email_domain_mismatch');
      const response = deferred<typeof provisioned>();
      mocks.provision.mockReturnValueOnce(response.promise);
      const retry = startTask(() => flow.result.current.retryProvisioning());
      if (identity) {
        mocks.user = { id: identity };
        flow.rerender();
      }
      const active = identity !== 'other-user';
      expect(await resolveTask(response, provisioned, retry)).toBe(active);
      expect(mocks.verify).toHaveBeenCalledTimes(1);
      expect(mocks.provision).toHaveBeenCalledTimes(2);
      expect(mocks.navigate).toHaveBeenCalledTimes(active ? 1 : 0);
      expect(mocks.complete).toHaveBeenCalledTimes(active ? 1 : 0);
      expect(flow.result.current.phase).toBe(active ? 'progress' : 'form');
    },
  );
});
