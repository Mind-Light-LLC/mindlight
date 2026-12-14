import { describe, expect, it } from 'vitest';
import { resolveCreateAccountWorkspaceState } from './createAccountWorkspaceStatus';

function einInput(
  overrides: Partial<{
    raw: string;
    affiliationOk: boolean;
    affiliationMessage: string;
    verifying: boolean;
  }> = {},
) {
  return {
    raw: '',
    affiliationOk: false,
    affiliationMessage: '',
    verifying: false,
    ...overrides,
  };
}

describe('resolveCreateAccountWorkspaceState', () => {
  it('blocks submit until the registry step is opened', () => {
    expect(resolveCreateAccountWorkspaceState(false, null, einInput())).toMatchObject({
      canSubmit: false,
      label: 'Organization',
      tone: 'neutral',
    });
  });

  it('shows searching state', () => {
    expect(resolveCreateAccountWorkspaceState(true, 'searching', einInput())).toMatchObject({
      canSubmit: false,
      label: 'Searching registry',
      tone: 'neutral',
    });
  });

  it('shows pick state', () => {
    expect(resolveCreateAccountWorkspaceState(true, 'pick', einInput())).toMatchObject({
      canSubmit: false,
      label: 'Select a match',
      tone: 'neutral',
    });
  });

  it('requires full EIN when panel is open in ein phase', () => {
    expect(resolveCreateAccountWorkspaceState(true, 'ein', einInput({ raw: '12' }))).toMatchObject({
      canSubmit: false,
      label: 'EIN required',
      tone: 'neutral',
    });
  });

  it('requires EIN verification after 9 digits', () => {
    expect(
      resolveCreateAccountWorkspaceState(
        true,
        'ein',
        einInput({ raw: '123456789', affiliationOk: false, affiliationMessage: '' }),
      ),
    ).toMatchObject({
      canSubmit: false,
      label: 'Verify work email & EIN',
    });
  });

  it('shows verifying state', () => {
    expect(
      resolveCreateAccountWorkspaceState(
        true,
        'ein',
        einInput({ raw: '123456789', verifying: true }),
      ),
    ).toMatchObject({
      canSubmit: false,
      label: 'Verifying organization',
    });
  });

  it('allows submit after successful ein verification', () => {
    expect(
      resolveCreateAccountWorkspaceState(
        true,
        'ein',
        einInput({
          raw: '123456789',
          affiliationOk: true,
          affiliationMessage: 'ok',
        }),
      ),
    ).toMatchObject({
      canSubmit: true,
      tone: 'success',
    });
  });
});
