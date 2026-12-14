import {
  mocks,
  fixtureInput as input,
  deferred,
  attempt,
} from './createAccountLifecycle.testUtils';
import { describe, expect, it, vi } from 'vitest';
import { establishSessionAfterCreateAccountOtp } from './createAccountEmailOtpRun';
import type { SignUpResponse } from './createAccountFlowTypes';
const verified: SignUpResponse = { data: { user: { id: 'fixture-user' } }, error: null };
function runOtp(
  guard: ReturnType<typeof attempt>,
  profile: Parameters<typeof establishSessionAfterCreateAccountOtp>[4],
  verify: Parameters<typeof establishSessionAfterCreateAccountOtp>[3] = vi
    .fn()
    .mockResolvedValue(verified),
) {
  return establishSessionAfterCreateAccountOtp(
    input,
    input.email,
    '123456',
    verify,
    profile,
    guard,
  );
}
describe('OTP continuation ownership', () => {
  it('stops before metadata, assent and profile when verification is abandoned', async () => {
    const response = deferred<SignUpResponse>();
    const guard = attempt();
    const profile = vi.fn().mockResolvedValue(null);
    const task = runOtp(guard, profile, () => response.promise);
    guard.abandon();
    response.resolve(verified);
    await expect(task).rejects.toThrow('abandoned attempt');
    expect(mocks.metadata).not.toHaveBeenCalled();
    expect(mocks.assent).not.toHaveBeenCalled();
    expect(profile).not.toHaveBeenCalled();
  });

  it.each(['metadata', 'assent'])(
    'stops after pending %s returns to an abandoned flow',
    async (boundary) => {
      const response = deferred<{ error: null }>();
      mocks[boundary as 'metadata' | 'assent'].mockReturnValueOnce(response.promise);
      const guard = attempt();
      const profile = vi.fn().mockResolvedValue(null);
      const task = runOtp(guard, profile);
      await vi.waitFor(() =>
        expect(mocks[boundary as 'metadata' | 'assent']).toHaveBeenCalledTimes(1),
      );
      guard.abandon();
      response.resolve({ error: null });
      await expect(task).rejects.toThrow('abandoned attempt');
      expect(profile).not.toHaveBeenCalled();
      if (boundary === 'metadata') expect(mocks.assent).not.toHaveBeenCalled();
    },
  );

  it('does not return a usable session after an abandoned profile refresh', async () => {
    const response = deferred<Record<string, unknown> | null>();
    const guard = attempt();
    const profile = vi.fn(() => response.promise);
    const task = runOtp(guard, profile);
    await vi.waitFor(() => expect(profile).toHaveBeenCalledTimes(1));
    guard.abandon();
    response.resolve(null);
    await expect(task).rejects.toThrow('abandoned attempt');
  });

  it.each([
    ['preserves active assent and profile behavior', false],
    ['preserves the nonfatal assent-error behavior for an active flow', true],
  ] as const)('%s', async (_name, assentError) => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    if (assentError) mocks.assent.mockResolvedValue({ error: new Error('receipt unavailable') });
    const profile = vi.fn().mockResolvedValue(null);
    await expect(runOtp(attempt(), profile)).resolves.toEqual({
      claimantId: 'fixture-user',
      accessToken: null,
    });
    expect(mocks.metadata).toHaveBeenCalledTimes(1);
    expect(mocks.assent).toHaveBeenCalledWith('fixture-user', 'onboarding-chain');
    expect(profile).toHaveBeenCalledWith('fixture-user', { silent: true });
    expect(profile).toHaveBeenCalledTimes(1);
    logged.mockRestore();
  });

  it('preserves active invalid-code errors without starting metadata work', async () => {
    await expect(
      runOtp(attempt(), vi.fn(), vi.fn().mockResolvedValue({ error: new Error('invalid code') })),
    ).rejects.toThrow('invalid code');
    expect(mocks.metadata).not.toHaveBeenCalled();
  });
});
