import { describe, expect, it } from 'vitest';
import type { FederatedNonprofit } from '@lib/nonprofitFederatedSearch';
import {
  CREATE_ACCOUNT_PROGRESS_STEPS,
  federatedRowLinkBlockReason,
  federatedRowSignupBadge,
  isFederatedRowLinkableForSignup,
  isKnownOnboardingMachineState,
  linkBlockReasonToUserMessage,
  machineStateHeadline,
  ONBOARDING_MACHINE_STATES,
  resolveUiMachineState,
} from './onboardingMachine';

const mlOpen = (overrides: Partial<FederatedNonprofit> = {}): FederatedNonprofit => ({
  id: 'np-uuid',
  name: 'Open Org',
  ein: '12-3456789',
  city: 'Austin',
  state: 'TX',
  address: '',
  category: '',
  description: '',
  logo_url: null,
  website_url: null,
  owner_id: null,
  source: 'mindlight',
  is_verified: true,
  total_revenue: null,
  ntee_code: null,
  ...overrides,
});

describe('onboardingMachine', () => {
  it('enumerates known machine states', () => {
    expect(ONBOARDING_MACHINE_STATES).toContain('search');
    expect(ONBOARDING_MACHINE_STATES).toContain('dashboard_open');
    expect(isKnownOnboardingMachineState('search')).toBe(true);
    expect(isKnownOnboardingMachineState('nope')).toBe(false);
  });

  it('progress steps align with orchestrate → readiness_verified', () => {
    expect(CREATE_ACCOUNT_PROGRESS_STEPS.map((s) => s.id)).toEqual([
      'orchestrate',
      'signup',
      'linked',
      'readiness_verified',
    ]);
  });

  it('blocks unselected rows', () => {
    expect(federatedRowLinkBlockReason(null)).toBe('no_selection');
  });

  it('allows propublica rows that carry an EIN (auto-provisioned at submit)', () => {
    expect(
      federatedRowLinkBlockReason({
        ...mlOpen(),
        source: 'propublica',
        id: 'propublica_1',
        is_verified: false,
      }),
    ).toBe(null);
  });

  it('blocks propublica rows with no EIN (cannot provision a workspace)', () => {
    expect(
      federatedRowLinkBlockReason({
        ...mlOpen(),
        source: 'propublica',
        id: 'propublica_2',
        ein: null,
        is_verified: false,
      }),
    ).toBe('missing_ein');
  });

  it('blocks claimed mindlight workspaces', () => {
    expect(federatedRowLinkBlockReason(mlOpen({ owner_id: 'user-1' }))).toBe('workspace_claimed');
  });

  it('allows unclaimed mindlight workspace', () => {
    expect(federatedRowLinkBlockReason(mlOpen())).toBe(null);
    expect(isFederatedRowLinkableForSignup(mlOpen())).toBe(true);
  });

  it('maps UI machine state from phase and index', () => {
    expect(resolveUiMachineState({ phase: 'form', activeStepIndex: 0, departing: false })).toBe(
      'search',
    );
    expect(resolveUiMachineState({ phase: 'progress', activeStepIndex: 0, departing: false })).toBe(
      'orchestrate',
    );
    expect(resolveUiMachineState({ phase: 'progress', activeStepIndex: 3, departing: false })).toBe(
      'readiness_verified',
    );
    expect(resolveUiMachineState({ phase: 'progress', activeStepIndex: 0, departing: true })).toBe(
      'dashboard_open',
    );
    expect(
      resolveUiMachineState({ phase: 'progress', activeStepIndex: 99, departing: false }),
    ).toBe('unknown');
  });

  it('provides user-facing link block copy', () => {
    const missing = linkBlockReasonToUserMessage('missing_ein');
    // The block is "this row carries no identifier at all", which is true in every
    // country. Naming it an EIN told a Canadian or Australian founder their
    // Business Number or ABN was the wrong kind of thing, so the copy names the
    // general term and the reason-code keeps its historical key.
    expect(missing).toContain('registration number');
    expect(missing).not.toContain('EIN');
    expect(linkBlockReasonToUserMessage('workspace_claimed')).toContain('admin');
    expect(machineStateHeadline('unknown')).toContain('Unexpected');
  });

  it('labels typeahead rows', () => {
    // ProPublica rows with an EIN are treated the same as unclaimed Mind Light rows —
    // they're all "Available to claim" to the user; provisioning happens server-side.
    expect(federatedRowSignupBadge(mlOpen({ source: 'propublica', id: 'p' })).tone).toBe(
      'linkable',
    );
    expect(federatedRowSignupBadge(mlOpen({ source: 'propublica', id: 'p' })).text).toBe(
      'Available to claim',
    );
    expect(federatedRowSignupBadge(mlOpen({ source: 'propublica', id: 'p', ein: null })).tone).toBe(
      'blocked',
    );
    expect(federatedRowSignupBadge(mlOpen({ owner_id: 'x' })).tone).toBe('claimed');
    expect(federatedRowSignupBadge(mlOpen()).tone).toBe('linkable');
  });
});
