import type { PhilUiAction, PhilUiActionGate } from '../../runtime/philEnvelope';
import {
  dispatchDashboardTabNavigation,
  executePhilUiAction,
  getPhilUiActionTargetTab,
} from '../../runtime/philUiActionBus';
import { LAM_OPEN_MODAL_TARGETS } from '../catalog/targets/modals';
import { isValidNavigateTarget } from '../catalog/targets/navigation';

export type SafePhilUiLauncher = Extract<
  PhilUiAction,
  { type: 'open_creation_flow' | 'open_team_invite' | 'open_integration_connect' }
>;

const AVAILABLE_LAUNCHER_GATE: PhilUiActionGate = {
  activityKey: 'phil.ui_launcher',
  availability: 'available',
  reasonCode: 'available',
  reasonText: '',
  upgradePath: null,
  requestAccessHint: null,
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readTrimmedString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function resolveEntityKind(value: unknown): 'event' | 'campaign' | 'program' | null {
  const normalized = readTrimmedString(value)?.toLowerCase();
  if (normalized === 'event' || normalized === 'events') return 'event';
  if (normalized === 'campaign' || normalized === 'campaigns') return 'campaign';
  if (normalized === 'program' || normalized === 'programs') return 'program';
  return null;
}

function normalizeGate(raw: unknown): PhilUiActionGate | null {
  if (!isPlainObject(raw)) return AVAILABLE_LAUNCHER_GATE;
  if (raw.availability === 'blocked') return null;
  return {
    activityKey: readTrimmedString(raw.activityKey) ?? AVAILABLE_LAUNCHER_GATE.activityKey,
    availability: 'available',
    reasonCode: readTrimmedString(raw.reasonCode) ?? AVAILABLE_LAUNCHER_GATE.reasonCode,
    reasonText: typeof raw.reasonText === 'string' ? raw.reasonText : '',
    upgradePath: readTrimmedString(raw.upgradePath),
    requestAccessHint: readTrimmedString(raw.requestAccessHint),
  };
}

/**
 * Parses an unknown candidate into a safe, non-mutating workspace UI launcher
 * (`open_creation_flow`, `open_team_invite`, `open_integration_connect`), or
 * returns `null` when blocked or unrecognized.
 */
export function parseSafePhilUiLauncher(candidate: unknown): SafePhilUiLauncher | null {
  if (!isPlainObject(candidate)) return null;
  const gate = normalizeGate(candidate.gate);
  if (!gate) return null;

  if (candidate.type === 'open_creation_flow') {
    const entityKind = resolveEntityKind(candidate.entityKind);
    if (!entityKind) return null;
    const presentation = candidate.presentation === 'full_screen' ? 'full_screen' : 'modal';
    const prefill = isPlainObject(candidate.prefill) ? candidate.prefill : {};
    const label = readTrimmedString(candidate.label) ?? `Open ${entityKind} builder`;
    return {
      type: 'open_creation_flow',
      label,
      entityKind,
      presentation,
      prefill,
      gate,
    };
  }

  if (candidate.type === 'open_team_invite') {
    const prefill = isPlainObject(candidate.prefill) ? candidate.prefill : {};
    const label = readTrimmedString(candidate.label) ?? 'Invite team member';
    return {
      type: 'open_team_invite',
      label,
      prefill,
      gate,
    };
  }

  if (candidate.type === 'open_integration_connect') {
    const provider = readTrimmedString(candidate.provider);
    if (!provider) return null;
    const label = readTrimmedString(candidate.label) ?? `Connect ${provider}`;
    return {
      type: 'open_integration_connect',
      label,
      provider,
      gate,
    };
  }

  return null;
}

/**
 * Dispatches one validated safe UI launcher onto `philUiActionBus`, honoring
 * the caller's `canNavigate` tab allowlist.
 */
export async function dispatchSafePhilUiLauncher(
  launcher: SafePhilUiLauncher,
  opts?: { canNavigate?: (modeKey: string) => boolean },
): Promise<boolean> {
  const targetTab = getPhilUiActionTargetTab(launcher);
  if (opts?.canNavigate && !opts.canNavigate(targetTab)) {
    return false;
  }
  const executed = await executePhilUiAction(launcher, {
    toast: { error: () => 0 },
  });
  return Boolean(executed);
}

/**
 * Extracts deduplicated safe UI launchers from a turn payload (`uiActions`,
 * `artifacts.uiActions`) and any card `data.uiAction` / `data.uiActions` entries.
 */
export function extractSafePhilUiLaunchers(
  payload: Record<string, unknown>,
  cards?: ReadonlyArray<{ data?: Record<string, unknown> }> | null,
): SafePhilUiLauncher[] {
  const candidates: unknown[] = [];
  if (Array.isArray(payload.uiActions)) {
    candidates.push(...payload.uiActions);
  }
  if (isPlainObject(payload.artifacts) && Array.isArray(payload.artifacts.uiActions)) {
    candidates.push(...payload.artifacts.uiActions);
  }
  if (Array.isArray(cards)) {
    for (const card of cards) {
      if (!card || !isPlainObject(card.data)) continue;
      if (card.data.uiAction !== undefined) {
        candidates.push(card.data.uiAction);
      }
      if (Array.isArray(card.data.uiActions)) {
        candidates.push(...card.data.uiActions);
      }
    }
  }

  const seen = new Set<string>();
  const out: SafePhilUiLauncher[] = [];
  for (const raw of candidates) {
    const parsed = parseSafePhilUiLauncher(raw);
    if (!parsed) continue;
    const dedupeKey =
      parsed.type === 'open_creation_flow'
        ? `${parsed.type}:${parsed.entityKind}:${JSON.stringify(parsed.prefill)}`
        : parsed.type === 'open_integration_connect'
          ? `${parsed.type}:${parsed.provider.toLowerCase()}`
          : `${parsed.type}:${JSON.stringify(parsed.prefill)}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    out.push(parsed);
  }
  return out;
}

/**
 * Dispatches an allowlisted `open_modal` LAM step (`LAM_OPEN_MODAL_TARGETS`)
 * cleanly onto the workspace UI bus (`philUiActionBus`).
 */
export async function dispatchLamOpenModal(
  target: string,
  args: Record<string, unknown>,
  intent?: string,
  opts?: { canNavigate?: (modeKey: string) => boolean },
): Promise<boolean> {
  const trimmedTarget = target.trim();
  if (!LAM_OPEN_MODAL_TARGETS.has(trimmedTarget)) return false;

  const directLauncher = parseSafePhilUiLauncher(args.uiAction ?? args);
  if (directLauncher) {
    return dispatchSafePhilUiLauncher(directLauncher, opts);
  }

  const prefill = isPlainObject(args.prefill) ? args.prefill : args;
  const label = readTrimmedString(args.label) ?? readTrimmedString(intent) ?? 'Open builder';

  if (trimmedTarget === 'program_work_builder') {
    return dispatchSafePhilUiLauncher(
      {
        type: 'open_creation_flow',
        label,
        entityKind: 'program',
        presentation: 'modal',
        prefill,
        gate: AVAILABLE_LAUNCHER_GATE,
      },
      opts,
    );
  }

  if (trimmedTarget === 'domain_intake') {
    const domain = readTrimmedString(args.domainKey)?.toLowerCase();
    if (domain === 'team') {
      return dispatchSafePhilUiLauncher(
        {
          type: 'open_team_invite',
          label,
          prefill,
          gate: AVAILABLE_LAUNCHER_GATE,
        },
        opts,
      );
    }

    const provider = readTrimmedString(args.provider);
    if (provider) {
      return dispatchSafePhilUiLauncher(
        {
          type: 'open_integration_connect',
          label,
          provider,
          gate: AVAILABLE_LAUNCHER_GATE,
        },
        opts,
      );
    }

    const entityKind = resolveEntityKind(args.entityKind ?? args.domainKey);
    if (entityKind) {
      return dispatchSafePhilUiLauncher(
        {
          type: 'open_creation_flow',
          label,
          entityKind,
          presentation: 'modal',
          prefill,
          gate: AVAILABLE_LAUNCHER_GATE,
        },
        opts,
      );
    }

    const modeKey = readTrimmedString(args.modeKey);
    if (modeKey && isValidNavigateTarget(modeKey)) {
      if (opts?.canNavigate && !opts.canNavigate(modeKey)) {
        return false;
      }
      dispatchDashboardTabNavigation(modeKey, label);
      return true;
    }
  }

  return false;
}
