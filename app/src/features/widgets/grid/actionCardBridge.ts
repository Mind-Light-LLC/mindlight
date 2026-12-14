/**
 * Unified Action Card Bridge (Phase 2).
 *
 * Adapts BOTH existing card systems onto the single `ActionCardContract` spine:
 * 1. Nonprofit `CardModule` / `CardRegistry` (`src/features/widgets/grid/cardModule.ts`)
 * 2. Stakeholder `StakeholderCardDefinition` / `StakeholderRoomDefinition`
 *    (`src/api/domains/stakeholderWorkspaces/`)
 *
 * This lets every workspace (Nonprofit, Foundation, Corporate CSR, Board,
 * Individual/Donor+Volunteer, Benefits) share one contract, one access gate,
 * and one catalog without breaking any existing reachable surface (`D-2026-09-28b`).
 *
 * Pure adapters only. No React, no network I/O, no `any`.
 */
import type {
  StakeholderCardDefinition,
  StakeholderRoomDefinition,
  WorkspaceStakeholderKind,
} from '@api';
import { placementKey } from './cardLayout';
import type { CardModule, CardRegistry } from './cardModule';
import type {
  ActionCardActionSpec,
  ActionCardConfidentiality,
  ActionCardContract,
} from './actionCardContract';

export interface NonprofitCardContractOptions {
  readonly requiredScopes?: readonly string[];
  readonly confidentiality?: ActionCardConfidentiality;
  readonly actions?: readonly ActionCardActionSpec[];
  readonly philTaskTemplateKey?: string | null;
  readonly workspaceKinds?: readonly WorkspaceStakeholderKind[];
}

export interface StakeholderCardContractOptions {
  readonly requiredScopes?: readonly string[];
  readonly confidentiality?: ActionCardConfidentiality;
  readonly actions?: readonly ActionCardActionSpec[];
  readonly philTaskTemplateKey?: string | null;
}

/** Infer default confidentiality from a Nonprofit card's access policy. */
function inferConfidentiality(module: CardModule): ActionCardConfidentiality {
  if (module.card.accessPolicy?.requiresAssignedCaseAccess) {
    return 'restricted_never_share';
  }
  return 'standard';
}

/** Adapt a Nonprofit `CardModule` onto the unified `ActionCardContract`. */
export function fromNonprofitCardModule(
  module: CardModule,
  options: NonprofitCardContractOptions = {},
): ActionCardContract {
  const contractKey = placementKey(module.card, module.card.page);
  const actions: ActionCardActionSpec[] = options.actions
    ? [...options.actions]
    : module.capture
      ? [
          {
            id: `${contractKey}:capture`,
            label: module.capture.label,
            authority: 'direct_record_write',
          },
        ]
      : [];

  return {
    contractKey,
    title: module.card.title,
    description: module.popup.sentence ?? '',
    sourceKind: 'nonprofit_module',
    workspaceKinds: options.workspaceKinds ?? ['nonprofit'],
    roomKey: module.card.page,
    requiredScopes: options.requiredScopes ?? [`${module.card.page}:read`],
    confidentiality: options.confidentiality ?? inferConfidentiality(module),
    accessPolicy: module.card.accessPolicy,
    actions,
    philTaskTemplateKey: options.philTaskTemplateKey ?? null,
  };
}

/** Map a stakeholder discipline authority onto the unified card action authority. */
function mapDisciplineAuthority(
  authority: StakeholderCardDefinition['authority'],
): ActionCardActionSpec['authority'] {
  if (authority === 'auto') return 'governed_auto';
  if (authority === 'approve' || authority === 'human_only') return 'governed_approve';
  return 'governed_suggest';
}

/** Adapt a Stakeholder `StakeholderCardDefinition` onto the unified `ActionCardContract`. */
export function fromStakeholderCardDefinition(
  kind: WorkspaceStakeholderKind,
  roomKey: string,
  def: StakeholderCardDefinition,
  options: StakeholderCardContractOptions = {},
): ActionCardContract {
  const defaultActions: ActionCardActionSpec[] = def.actionId
    ? [
        {
          id: def.actionId,
          label: def.emptyState.actionLabel || def.title,
          authority: mapDisciplineAuthority(def.authority),
        },
      ]
    : [];

  return {
    contractKey: def.key,
    title: def.title,
    description: def.emptyState.sentence || def.source,
    sourceKind: 'stakeholder_catalog',
    workspaceKinds: [kind],
    roomKey,
    requiredScopes: options.requiredScopes ?? [`${kind}:${roomKey}:read`],
    confidentiality: options.confidentiality ?? 'standard',
    actions: options.actions ?? defaultActions,
    philTaskTemplateKey: options.philTaskTemplateKey ?? null,
  };
}

export interface UnifiedCatalogSources {
  readonly nonprofitRegistries?: readonly CardRegistry[];
  readonly stakeholderRooms?: ReadonlyArray<{
    readonly kind: WorkspaceStakeholderKind;
    readonly room: StakeholderRoomDefinition;
  }>;
}

/**
 * Build one unified contract map from Nonprofit registries and Stakeholder rooms.
 * First registration wins on duplicate `contractKey` to preserve deterministic resolution.
 */
export function buildUnifiedWorkspaceCatalog(
  sources: UnifiedCatalogSources,
): ReadonlyMap<string, ActionCardContract> {
  const map = new Map<string, ActionCardContract>();

  for (const registry of sources.nonprofitRegistries ?? []) {
    for (const module of registry.modules.values()) {
      const contract = fromNonprofitCardModule(module);
      if (!map.has(contract.contractKey)) {
        map.set(contract.contractKey, contract);
      }
    }
  }

  for (const entry of sources.stakeholderRooms ?? []) {
    for (const card of entry.room.cards) {
      const contract = fromStakeholderCardDefinition(entry.kind, entry.room.key, card);
      if (!map.has(contract.contractKey)) {
        map.set(contract.contractKey, contract);
      }
    }
  }

  return map;
}
