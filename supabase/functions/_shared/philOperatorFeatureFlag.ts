/**
 * Reserved Phil operator feature flags (harness levers, off by default in production).
 *
 * Mirrors dark capability constants in `src/contexts/WorkspaceContext.tsx` per D-2026-10-06a.
 * Capability lists are tested only via boolean helpers and never interpolated into prompt strings.
 */

import type { EdgeFeatureFlagKey } from './orgFeatureFlags/registry.ts';

export const PHIL_PHASED_OPERATOR_V1_CAPABILITY = 'phil.phased_operator_v1' as const;
export const PHIL_ACTORS_RUNTIME_CAPABILITY = 'phil.actors_runtime' as const;
export const PHIL_ACTORS_SESSION_CAPABILITY = 'phil.actors_session' as const;
export const PHIL_SEND_TO_USER_GATE_CAPABILITY = 'phil.send_to_user_gate' as const;
export const PHIL_MONITORS_V1_CAPABILITY = 'phil.monitors_v1' as const;
export const PHIL_DREAMING_CURRENTS_CAPABILITY = 'phil.dreaming_currents' as const;
export const PHIL_INSTINCT_V1_CAPABILITY = 'phil.instinct_v1' as const;

/**
 * Org feature flags for Phil chat threads 1 to 9, registered off at `ring_0` in
 * `orgFeatureFlags/registry.ts` (web source: `src/features/feature-flags/philThreadFlags.ts`).
 * These are org flags, not membership capabilities: read them with `isOrgFeatureEnabled`
 * from `orgFeatureFlags/mod.ts`. No env lever or capability list turns them on.
 */
export const PHIL_REPLY_FOOTER_FLAG = 'phil.reply_footer' as const satisfies EdgeFeatureFlagKey;
export const PHIL_ASK_FIRST_V2_FLAG = 'phil.ask_first_v2' as const satisfies EdgeFeatureFlagKey;
export const PHIL_ACTION_RECEIPTS_FLAG =
  'phil.action_receipts' as const satisfies EdgeFeatureFlagKey;
export const PHIL_ACTIVITY_DIGEST_FLAG =
  'phil.activity_digest' as const satisfies EdgeFeatureFlagKey;
export const PHIL_TEAMMATE_ACTIVITY_FLAG =
  'phil.teammate_activity' as const satisfies EdgeFeatureFlagKey;
export const PHIL_REVIEW_CHECKS_FLAG = 'phil.review_checks' as const satisfies EdgeFeatureFlagKey;
export const PHIL_WIDGET_CREATE_FLAG = 'phil.widget_create' as const satisfies EdgeFeatureFlagKey;
export const PHIL_WORKSPACE_PREVIEW_FLAG =
  'phil.workspace_preview' as const satisfies EdgeFeatureFlagKey;
export const PHIL_HUMAN_ONLY_HANDOFF_FLAG =
  'phil.human_only_handoff' as const satisfies EdgeFeatureFlagKey;

export const PHIL_THREAD_ORG_FLAGS = [
  PHIL_REPLY_FOOTER_FLAG,
  PHIL_ASK_FIRST_V2_FLAG,
  PHIL_ACTION_RECEIPTS_FLAG,
  PHIL_ACTIVITY_DIGEST_FLAG,
  PHIL_TEAMMATE_ACTIVITY_FLAG,
  PHIL_REVIEW_CHECKS_FLAG,
  PHIL_WIDGET_CREATE_FLAG,
  PHIL_WORKSPACE_PREVIEW_FLAG,
  PHIL_HUMAN_ONLY_HANDOFF_FLAG,
] as const satisfies readonly EdgeFeatureFlagKey[];

export type PhilOperatorEnvSource =
  | ((key: string) => string | undefined)
  | { get(key: string): string | undefined }
  | Readonly<Record<string, string | undefined>>;

const ENABLED_ENV_VALUES = new Set(['1', 'true', 'yes', 'on']);
const DISABLED_ENV_VALUES = new Set(['0', 'false', 'no', 'off']);

const normalizeToken = (value: unknown): string =>
  String(value || '')
    .trim()
    .toLowerCase();

const readEnvValue = (env: PhilOperatorEnvSource | undefined, envName: string): string => {
  if (!env) {
    try {
      return Deno.env.get(envName) || '';
    } catch {
      return '';
    }
  }
  if (typeof env === 'function') {
    return env(envName) || '';
  }
  if (typeof (env as { get?: unknown }).get === 'function') {
    return (env as { get(key: string): string | undefined }).get(envName) || '';
  }
  return (env as Readonly<Record<string, string | undefined>>)[envName] || '';
};

const isEnvLeverOn = (
  envName: string,
  secondaryEnvName?: string,
  env?: PhilOperatorEnvSource,
): boolean => {
  const primary = normalizeToken(readEnvValue(env, envName));
  if (ENABLED_ENV_VALUES.has(primary)) return true;
  if (!secondaryEnvName) return false;
  const secondary = normalizeToken(readEnvValue(env, secondaryEnvName));
  return ENABLED_ENV_VALUES.has(secondary);
};

const hasCapabilityInList = (list: unknown, targetFlag: string): boolean => {
  if (!Array.isArray(list)) return false;
  const normalizedTarget = normalizeToken(targetFlag);
  return list.some((entry) => normalizeToken(entry) === normalizedTarget);
};

const hasAnyCapabilityFlag = (
  flag: string,
  primaryList?: unknown,
  secondaryList?: unknown,
): boolean => hasCapabilityInList(primaryList, flag) || hasCapabilityInList(secondaryList, flag);

export function isPhilSelfCheckEnabled(): boolean {
  const v = Deno.env.get('PHIL_SELF_CHECK_ENABLED')?.trim();
  if (v === '1' || v === 'true') return true;
  return Deno.env.get('PHIL_SELF_CHECK_V1')?.trim() === '1';
}

export function isPhilRerankerEnabled(): boolean {
  return Deno.env.get('PHIL_RERANKER_V1')?.trim() === '1';
}

/**
 * Phased operator v1 is enabled when either the `PHIL_PHASED_OPERATOR_V1` env
 * lever is on, or the membership carries `phil.phased_operator_v1`.
 */
export function isPhilPhasedOperatorEnabled(
  userOrMemberFlags?: unknown,
  secondaryFlags?: unknown,
): boolean {
  return (
    isEnvLeverOn('PHIL_PHASED_OPERATOR_V1', 'PHIL_PHASED_OPERATOR_V1_ENABLED') ||
    hasAnyCapabilityFlag(PHIL_PHASED_OPERATOR_V1_CAPABILITY, userOrMemberFlags, secondaryFlags)
  );
}

/** Durable Phil actors runtime (`phil.actors_runtime` or `PHIL_ACTORS_RUNTIME`). */
export function isPhilActorsRuntimeEnabled(
  userOrMemberFlags?: unknown,
  secondaryFlags?: unknown,
): boolean {
  return (
    isEnvLeverOn('PHIL_ACTORS_RUNTIME', 'PHIL_ACTORS_RUNTIME_ENABLED') ||
    hasAnyCapabilityFlag(PHIL_ACTORS_RUNTIME_CAPABILITY, userOrMemberFlags, secondaryFlags)
  );
}

/** Dark-flagged SessionActor channel cutover (`phil.actors_session` or `PHIL_ACTORS_SESSION`). */
export function isPhilActorsSessionEnabled(
  userOrMemberFlags?: unknown,
  secondaryFlags?: unknown,
  env?: PhilOperatorEnvSource,
): boolean {
  return (
    isEnvLeverOn('PHIL_ACTORS_SESSION', 'PHIL_ACTORS_SESSION_ENABLED', env) ||
    hasAnyCapabilityFlag(PHIL_ACTORS_SESSION_CAPABILITY, userOrMemberFlags, secondaryFlags)
  );
}

/** Governed send-to-user gate (`phil.send_to_user_gate` or `PHIL_SEND_TO_USER_GATE`). */
export function isPhilSendToUserGateEnabled(
  userOrMemberFlags?: unknown,
  secondaryFlags?: unknown,
): boolean {
  return (
    isEnvLeverOn('PHIL_SEND_TO_USER_GATE', 'PHIL_SEND_TO_USER_GATE_ENABLED') ||
    hasAnyCapabilityFlag(PHIL_SEND_TO_USER_GATE_CAPABILITY, userOrMemberFlags, secondaryFlags)
  );
}

/** Per-tenant parameterized monitors (`phil.monitors_v1` or `PHIL_MONITORS_V1`). */
export function isPhilMonitorsV1Enabled(
  userOrMemberFlags?: unknown,
  secondaryFlags?: unknown,
): boolean {
  return (
    isEnvLeverOn('PHIL_MONITORS_V1', 'PHIL_MONITORS_V1_ENABLED') ||
    hasAnyCapabilityFlag(PHIL_MONITORS_V1_CAPABILITY, userOrMemberFlags, secondaryFlags)
  );
}

/** Event-sourced dreaming memory currents (`phil.dreaming_currents` or `PHIL_DREAMING_CURRENTS`). */
export function isPhilDreamingCurrentsEnabled(
  userOrMemberFlags?: unknown,
  secondaryFlags?: unknown,
): boolean {
  return (
    isEnvLeverOn('PHIL_DREAMING_CURRENTS', 'PHIL_DREAMING_CURRENTS_ENABLED') ||
    hasAnyCapabilityFlag(PHIL_DREAMING_CURRENTS_CAPABILITY, userOrMemberFlags, secondaryFlags)
  );
}

/** Multi-beat instinct delivery posture (GA default-on; emergency kill-switch via PHIL_INSTINCT_V1=0/false or PHIL_INSTINCT_V1_DISABLED=1/true). */
export function isPhilInstinctV1Enabled(
  _userOrMemberFlags?: unknown,
  _secondaryFlags?: unknown,
  env?: PhilOperatorEnvSource,
): boolean {
  if (isEnvLeverOn('PHIL_INSTINCT_V1_DISABLED', undefined, env)) return false;
  const primary = normalizeToken(readEnvValue(env, 'PHIL_INSTINCT_V1'));
  if (DISABLED_ENV_VALUES.has(primary)) return false;
  const secondary = normalizeToken(readEnvValue(env, 'PHIL_INSTINCT_V1_ENABLED'));
  if (DISABLED_ENV_VALUES.has(secondary)) return false;
  return true;
}
