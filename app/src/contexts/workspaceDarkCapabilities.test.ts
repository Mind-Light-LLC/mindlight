import { describe, expect, it } from 'vitest';
import { defaultFlagState, defaultFlagStateForRing } from '@features/feature-flags';
import {
  CAMPAIGN_ADAPTIVE_BLUEPRINT_CAPABILITY,
  ORG_RECORD_MODEL_V2_CAPABILITY,
  PHIL_ACTORS_RUNTIME_CAPABILITY,
  PHIL_DREAMING_CURRENTS_CAPABILITY,
  PHIL_INLINE_BROWSER_CHAT_UI_CAPABILITY,
  PHIL_LIQUID_GLASS_BAR_CAPABILITY,
  PHIL_MONITORS_V1_CAPABILITY,
  PHIL_PAGE_CAPABILITY,
  PHIL_SEND_TO_USER_GATE_CAPABILITY,
  PHIL_SIDE_PORTAL_OPT_OUT,
  PHOTO_OBSERVATION_CAPTURE_CAPABILITY,
  buildDarkCapabilityPermissions,
  evaluateWorkspaceOrgFlag,
  resolveMultiStakeholderBaseFlag,
} from './workspaceDarkCapabilities';

describe('evaluateWorkspaceOrgFlag', () => {
  const baseCtx = {
    isDemoMode: false,
    activeNonprofitId: 'org-1',
    orgFlags: defaultFlagState(),
    orgFlagOverrides: {},
    orgFlagsError: false,
    userCapabilities: [] as string[],
    teamCapabilities: [] as string[],
  };

  it('stays false in demo mode or without a resolved activeNonprofitId', () => {
    expect(
      evaluateWorkspaceOrgFlag(PHIL_ACTORS_RUNTIME_CAPABILITY, {
        ...baseCtx,
        isDemoMode: true,
        orgFlagOverrides: { [PHIL_ACTORS_RUNTIME_CAPABILITY]: true },
        userCapabilities: [PHIL_ACTORS_RUNTIME_CAPABILITY],
      }),
    ).toBe(false);

    for (const emptyOrg of ['', null, undefined, 'unclaimed-user-dashboard'] as const) {
      expect(
        evaluateWorkspaceOrgFlag(ORG_RECORD_MODEL_V2_CAPABILITY, {
          ...baseCtx,
          activeNonprofitId: emptyOrg,
          orgFlagOverrides: { [ORG_RECORD_MODEL_V2_CAPABILITY]: true },
          userCapabilities: [ORG_RECORD_MODEL_V2_CAPABILITY],
        }),
      ).toBe(false);
    }
  });

  it('fails closed when org_feature_flags read errors even if profile or team capabilities grant the flag', () => {
    expect(
      evaluateWorkspaceOrgFlag(PHIL_ACTORS_RUNTIME_CAPABILITY, {
        ...baseCtx,
        orgFlagsError: true,
        userCapabilities: [PHIL_ACTORS_RUNTIME_CAPABILITY],
        teamCapabilities: [PHIL_ACTORS_RUNTIME_CAPABILITY],
      }),
    ).toBe(false);
  });

  it('treats an explicit enabled = false row as a kill switch over profile and team capabilities', () => {
    expect(
      evaluateWorkspaceOrgFlag(PHIL_MANAGE_KEY(), {
        ...baseCtx,
        orgFlagOverrides: { [PHIL_PAGE_CAPABILITY]: false },
        userCapabilities: [PHIL_PAGE_CAPABILITY],
        teamCapabilities: [PHIL_PAGE_CAPABILITY],
      }),
    ).toBe(false);
  });

  it('enables promoted ring_2 workspace capabilities by default and honors enabled = false kill switches', () => {
    for (const key of [
      PHIL_LIQUID_GLASS_BAR_CAPABILITY,
      ORG_RECORD_MODEL_V2_CAPABILITY,
      PHIL_PAGE_CAPABILITY,
      PHIL_ACTORS_RUNTIME_CAPABILITY,
      PHIL_SEND_TO_USER_GATE_CAPABILITY,
      PHIL_MONITORS_V1_CAPABILITY,
      PHIL_DREAMING_CURRENTS_CAPABILITY,
      PHOTO_OBSERVATION_CAPTURE_CAPABILITY,
      CAMPAIGN_ADAPTIVE_BLUEPRINT_CAPABILITY,
      PHIL_INLINE_BROWSER_CHAT_UI_CAPABILITY,
    ] as const) {
      expect(evaluateWorkspaceOrgFlag(key, baseCtx)).toBe(true);
      expect(
        evaluateWorkspaceOrgFlag(key, {
          ...baseCtx,
          orgFlagOverrides: { [key]: false },
        }),
      ).toBe(false);
    }
  });

  it('falls back to profile or active team capabilities for default-off or unregistered flags when no org_feature_flags row exists', () => {
    expect(evaluateWorkspaceOrgFlag('rail.four_rooms', baseCtx)).toBe(false);
    expect(
      evaluateWorkspaceOrgFlag('rail.four_rooms', {
        ...baseCtx,
        userCapabilities: ['rail.four_rooms'],
      }),
    ).toBe(true);
    expect(evaluateWorkspaceOrgFlag('feature:custom_dark_cap', baseCtx)).toBe(false);
    expect(
      evaluateWorkspaceOrgFlag('feature:custom_dark_cap', {
        ...baseCtx,
        teamCapabilities: ['feature:custom_dark_cap'],
      }),
    ).toBe(true);
  });

  it('resolves default-on rollout flags and honors their kill switches', () => {
    expect(evaluateWorkspaceOrgFlag('tasks.task_bank', baseCtx)).toBe(true);
    expect(
      evaluateWorkspaceOrgFlag('tasks.task_bank', {
        ...baseCtx,
        orgFlagOverrides: { 'tasks.task_bank': false },
      }),
    ).toBe(false);
  });

  it('builds workspace dark permission booleans consistently', () => {
    const perms = buildDarkCapabilityPermissions(
      (key) =>
        evaluateWorkspaceOrgFlag(key, {
          ...baseCtx,
          orgFlagOverrides: {
            [PHIL_LIQUID_GLASS_BAR_CAPABILITY]: true,
            [PHIL_ACTORS_RUNTIME_CAPABILITY]: false,
            [PHOTO_OBSERVATION_CAPTURE_CAPABILITY]: false,
          },
          userCapabilities: [PHIL_ACTORS_RUNTIME_CAPABILITY, PHIL_DREAMING_CURRENTS_CAPABILITY],
          teamCapabilities: [PHIL_SIDE_PORTAL_OPT_OUT],
        }),
      [PHIL_ACTORS_RUNTIME_CAPABILITY, PHIL_DREAMING_CURRENTS_CAPABILITY],
      [PHIL_SIDE_PORTAL_OPT_OUT],
    );
    expect(perms).toEqual({
      philLiquidGlassSimpleBar: true,
      philManagePage: true,
      philActorsRuntimeEnabled: false,
      philSendToUserGateEnabled: true,
      philMonitorsV1Enabled: true,
      philDreamingCurrentsEnabled: true,
      philSidePortalEnabled: false,
      photoObservationCaptureEnabled: false,
    });
  });

  it('stages multi_stakeholder_orchestration_v1 dark by default at ring_0 while honoring explicit overrides and kill switches', () => {
    expect(
      resolveMultiStakeholderBaseFlag({
        isSignedIn: true,
        realNonprofitId: 'customer-org-1',
        orgFlags: defaultFlagState(),
        orgFlagOverrides: {},
      }),
    ).toBe(false);

    expect(
      resolveMultiStakeholderBaseFlag({
        isSignedIn: true,
        realNonprofitId: 'customer-org-1',
        orgFlags: defaultFlagState(),
        orgFlagOverrides: { multi_stakeholder_orchestration_v1: true },
      }),
    ).toBe(true);

    expect(
      resolveMultiStakeholderBaseFlag({
        isSignedIn: true,
        realNonprofitId: 'mind-light-test-nonprofit',
        orgFlags: defaultFlagStateForRing('ring_0'),
        orgFlagOverrides: {},
      }),
    ).toBe(true);

    expect(
      resolveMultiStakeholderBaseFlag({
        isSignedIn: true,
        realNonprofitId: 'mind-light-test-nonprofit',
        orgFlags: defaultFlagStateForRing('ring_0'),
        orgFlagOverrides: { multi_stakeholder_orchestration_v1: false },
      }),
    ).toBe(false);

    expect(
      resolveMultiStakeholderBaseFlag({
        isSignedIn: false,
        realNonprofitId: 'mind-light-test-nonprofit',
        orgFlags: defaultFlagStateForRing('ring_0'),
      }),
    ).toBe(false);
  });
});

function PHIL_MANAGE_KEY(): string {
  return PHIL_PAGE_CAPABILITY;
}
