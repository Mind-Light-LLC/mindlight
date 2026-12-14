/**
 * Typed bridge connecting V8 stakeholder surfaces and `GenesisSheet` to Phil
 * Phase 2 modals, drawers, and the Phil Island conversation dock.
 *
 * Uses typed window CustomEvents plus `storePhilHandoff` so any V8 card,
 * `CardPopup`, or `GenesisSheet` can invoke Phil Phase 2 flows without
 * coupling to dashboard shell internals.
 */

import { useCallback, useMemo } from 'react';
import {
  buildViewerPrincipalEnvelope,
  envelopeToPhilSignals,
  type CardSizeSpan,
  type PhilEnvelopeSignals,
  type StakeholderCustomWorkspace,
  type StakeholderPrincipalKind,
  type StakeholderRoleTier,
  type ViewerPrincipalEnvelope,
} from '@api';
import { useStakeholderPrincipal } from '@contexts/StakeholderPrincipalContext';
import { useWorkspace } from '@contexts/WorkspaceContext';
import type { PhilCitationField } from '../components/PhilCitationDrawer';
import type {
  CanonicalColumnMapping,
  CanonicalIntakeDomain,
  PhilStakeholderRole,
  StagedActionEnvelope,
  VolunteerOnboardingSubmission,
} from '../contracts/philDataStandard';
import { storePhilHandoff, type PhilStoredHandoff } from '../hooks/philHandoff';
import {
  getStakeholderPhilCopy,
  mapPrincipalToPhilRole,
  type StakeholderPhilPromptStarter,
} from './stakeholderPhilRoleMap';

export const PHIL_OPEN_ISLAND_EVENT = 'ml-open-phil-island' as const;
export const STAKEHOLDER_PHIL_CITATION_EVENT = 'ml-stakeholder-phil-citation' as const;
export const STAKEHOLDER_PHIL_ACTION_REVIEW_EVENT = 'ml-stakeholder-phil-action-review' as const;
export const STAKEHOLDER_PHIL_VOLUNTEER_WAIVER_EVENT =
  'ml-stakeholder-phil-volunteer-waiver' as const;
export const STAKEHOLDER_PHIL_CSV_MAPPER_EVENT = 'ml-stakeholder-phil-csv-mapper' as const;
export const STAKEHOLDER_PHIL_MODAL_CLOSE_EVENT = 'ml-stakeholder-phil-modal-close' as const;

export interface ShiftHoldApprovalActionTarget {
  readonly kind: 'approve_shift_hold';
  readonly holdId: string;
  readonly ab488Verified?: boolean;
  readonly governedActionId?: string | null;
}

export interface BeneficiaryPassActivationTarget {
  readonly kind: 'activate_beneficiary_pass';
  readonly allowanceId: string;
}

export type StakeholderStagedActionTarget =
  ShiftHoldApprovalActionTarget | BeneficiaryPassActivationTarget;

export interface OpenPhilCitationRequest {
  readonly citation: string;
  readonly tableName: string;
  readonly fields: ReadonlyArray<PhilCitationField>;
  readonly syncedAtIso?: string;
  readonly recordHref?: string;
}

export interface OpenPhilActionReviewRequest {
  readonly envelope: StagedActionEnvelope;
  readonly latestRecordUpdatedAtIso?: string;
  readonly draftBody?: string;
  readonly recipients?: readonly string[];
  readonly auditNote?: string;
  readonly target?: StakeholderStagedActionTarget;
  readonly undoSummary?: string;
  readonly onConfirm?: (editedDraftBody?: string) => void | Promise<void>;
  readonly onUndo?: () => void | Promise<void>;
  readonly onRefreshDiff?: () => string | void | Promise<string | void>;
}

export interface OpenVolunteerWaiverRequest {
  readonly shiftId: string;
  readonly orgName: string;
  readonly waiverTemplateText?: string;
  readonly waiverTemplateVersion?: string;
  readonly workspaceId?: string | null;
  readonly workspaceScopeId?: string | null;
  readonly onSubmitted?: (submission: VolunteerOnboardingSubmission) => void | Promise<void>;
}

export interface OpenPhilCsvMapperRequest {
  readonly fileName: string;
  readonly domain?: CanonicalIntakeDomain;
  readonly csvText?: string;
  readonly headers?: readonly string[];
  readonly sampleRows?: readonly (readonly string[])[];
  readonly rowCount?: number;
  readonly errorCount?: number;
  readonly initialMapping?: Readonly<Record<string, string>>;
  readonly workspace?: Pick<StakeholderCustomWorkspace, 'id' | 'workspaceScopeId'> | null;
  readonly onConfirm?: (mappings: CanonicalColumnMapping[]) => void | Promise<void>;
}

export interface AskPhilStakeholderOptions {
  readonly contextCardKey?: string | null;
  readonly envelope?: ViewerPrincipalEnvelope | null;
  readonly philRole?: PhilStakeholderRole | null;
  readonly submitImmediately?: boolean;
}

function dispatchWindowEvent<T>(eventName: string, detail?: T): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(eventName, detail === undefined ? undefined : { detail }));
}

export function askPhilFromStakeholderSurface(
  prompt: string,
  contextOrCardKey?: string | AskPhilStakeholderOptions | null,
): PhilStoredHandoff {
  const trimmedPrompt = prompt.trim();
  const opts: AskPhilStakeholderOptions =
    typeof contextOrCardKey === 'string'
      ? { contextCardKey: contextOrCardKey }
      : (contextOrCardKey ?? {});
  const signals = opts.envelope ? envelopeToPhilSignals(opts.envelope) : {};
  const sourceContext: Record<string, unknown> = {
    ...signals,
    ...(opts.philRole ? { phil_stakeholder_role: opts.philRole } : {}),
    ...(opts.contextCardKey ? { context_card_key: opts.contextCardKey } : {}),
    handoff_origin: 'stakeholder_v8_surface',
  };
  const handoff: PhilStoredHandoff = {
    prompt: trimmedPrompt,
    modeKey: opts.envelope?.activeRoom ?? null,
    sourceContext,
    submitImmediately: opts.submitImmediately ?? trimmedPrompt.length > 0,
  };
  storePhilHandoff(handoff);
  dispatchWindowEvent(PHIL_OPEN_ISLAND_EVENT);
  return handoff;
}

export interface OpenPhilCitationFn {
  (request: OpenPhilCitationRequest): void;
  (
    citationToken: string,
    tableName: string,
    fields: ReadonlyArray<PhilCitationField>,
    syncedAtIso?: string,
    recordHref?: string,
  ): void;
}

export const openPhilCitation: OpenPhilCitationFn = (
  citationOrRequest: string | OpenPhilCitationRequest,
  tableName?: string,
  fields?: ReadonlyArray<PhilCitationField>,
  syncedAtIso?: string,
  recordHref?: string,
): void => {
  const detail: OpenPhilCitationRequest =
    typeof citationOrRequest === 'string'
      ? {
          citation: citationOrRequest,
          tableName: tableName ?? 'Verified record',
          fields: fields ?? [],
          syncedAtIso,
          recordHref,
        }
      : citationOrRequest;
  dispatchWindowEvent(STAKEHOLDER_PHIL_CITATION_EVENT, detail);
};

export function openPhilActionReview(request: OpenPhilActionReviewRequest): void {
  dispatchWindowEvent(STAKEHOLDER_PHIL_ACTION_REVIEW_EVENT, request);
}

export function openVolunteerWaiver(request: OpenVolunteerWaiverRequest): void {
  dispatchWindowEvent(STAKEHOLDER_PHIL_VOLUNTEER_WAIVER_EVENT, request);
}

export function openPhilCsvMapper(request: OpenPhilCsvMapperRequest): void {
  dispatchWindowEvent(STAKEHOLDER_PHIL_CSV_MAPPER_EVENT, request);
}

export function closeStakeholderPhilModal(): void {
  dispatchWindowEvent(STAKEHOLDER_PHIL_MODAL_CLOSE_EVENT);
}

export interface UseStakeholderPhilBridgeOptions {
  readonly principalKind?: StakeholderPrincipalKind | string | null;
  readonly principalId?: string | null;
  readonly nonprofitId?: string | null;
  readonly targetNonprofitId?: string | null;
  readonly roleTier?: StakeholderRoleTier | string | null;
  readonly activeRoom?: string | null;
  readonly layouts?: ReadonlyArray<{
    cardKey: string;
    sizeSpan: CardSizeSpan;
    positionIndex: number;
    hidden: boolean;
  }> | null;
  readonly grantedScopes?: readonly string[] | null;
}

export interface StakeholderPhilBridgeValue {
  readonly philRole: PhilStakeholderRole;
  readonly badgeLabel: string;
  readonly placeholder: string;
  readonly starterPrompts: readonly StakeholderPhilPromptStarter[];
  readonly envelope: ViewerPrincipalEnvelope;
  readonly philSignals: PhilEnvelopeSignals;
  readonly askPhilFromStakeholderSurface: (
    prompt: string,
    contextCardKey?: string | null,
  ) => PhilStoredHandoff;
  readonly openPhilCitation: typeof openPhilCitation;
  readonly openPhilActionReview: typeof openPhilActionReview;
  readonly openVolunteerWaiver: typeof openVolunteerWaiver;
  readonly openPhilCsvMapper: typeof openPhilCsvMapper;
  readonly closeStakeholderPhilModal: typeof closeStakeholderPhilModal;
}

export function useStakeholderPhilBridge(
  options?: UseStakeholderPhilBridgeOptions,
): StakeholderPhilBridgeValue {
  const sp = useStakeholderPrincipal();
  const ws = useWorkspace() as { nonprofitId?: string | null; userRole?: string | null };

  const principalKind = options?.principalKind ?? sp.principalKind;
  const principalId = options?.principalId ?? sp.activePrincipal?.id ?? null;
  const nonprofitId =
    options?.nonprofitId !== undefined ? options.nonprofitId : (ws.nonprofitId ?? null);
  const targetNonprofitId =
    options?.targetNonprofitId !== undefined ? options.targetNonprofitId : sp.targetNonprofitId;
  const roleTier = options?.roleTier ?? sp.activeRoleTier ?? ws.userRole ?? null;
  const activeRoom = options?.activeRoom ?? null;
  const layouts = options?.layouts ?? null;
  const grantedScopes = options?.grantedScopes ?? sp.grantedScopes;

  const envelope = useMemo(
    () =>
      buildViewerPrincipalEnvelope({
        principalKind,
        principalId,
        nonprofitId,
        targetNonprofitId,
        roleTier,
        activeRoom,
        layouts,
        grantedScopes,
      }),
    [
      activeRoom,
      grantedScopes,
      layouts,
      nonprofitId,
      principalId,
      principalKind,
      roleTier,
      targetNonprofitId,
    ],
  );

  const philSignals = useMemo(() => envelopeToPhilSignals(envelope), [envelope]);
  const philRole = useMemo(
    () => mapPrincipalToPhilRole(envelope.principalKind, envelope.roleTier),
    [envelope.principalKind, envelope.roleTier],
  );
  const copy = useMemo(
    () => getStakeholderPhilCopy(envelope.principalKind),
    [envelope.principalKind],
  );

  const askPhil = useCallback(
    (prompt: string, contextCardKey?: string | null) =>
      askPhilFromStakeholderSurface(prompt, {
        contextCardKey,
        envelope,
        philRole,
      }),
    [envelope, philRole],
  );

  return useMemo(
    () => ({
      philRole,
      badgeLabel: copy.badgeLabel,
      placeholder: copy.pillBarPlaceholder,
      starterPrompts: copy.starterPrompts,
      envelope,
      philSignals,
      askPhilFromStakeholderSurface: askPhil,
      openPhilCitation,
      openPhilActionReview,
      openVolunteerWaiver,
      openPhilCsvMapper,
      closeStakeholderPhilModal,
    }),
    [askPhil, copy, envelope, philRole, philSignals],
  );
}
