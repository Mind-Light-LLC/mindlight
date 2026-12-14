/**
 * Four Rooms Verification Eligibility Grid (`D-2026-11-17b`, Wave 3).
 * Mounted by `VerificationView` only when `verification.eligibility_grid` is enabled.
 */
import { Suspense, useCallback, useMemo, useState, type CSSProperties } from 'react';
import { useAuth } from '@contexts/AuthContext';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';
import { workspaceAccentVars } from '@features/phil';
import * as W from '@features/widgets';
import { useMlScene } from '@hooks/useMlScene';
import { getTeamRoleTier } from '@lib/teamRoleTiers';
import type { VerificationOverview } from '@api/domains/eligibilityVerification';
import { VERIFICATION_ERROR, VERIFICATION_INK } from '../theme';
import {
  EligibilityGridProvider,
  useEligibilityGrid,
  type SendLinkPrefill,
} from './eligibilityGridContext';
import { SOURCES_FRESHNESS_LABEL, VERIFICATION_TEAL_ACCENT } from './eligibilityGridModel';
import {
  ELIGIBILITY_PASSES_CARD,
  EMERGENCY_EXCEPTIONS_CARD,
  EXPIRING_PROOFS_CARD,
  SOURCES_CARD,
  WHAT_WE_KEEP_CARD,
} from './passesAndPrivacyCards';
import {
  ASSURANCE_TIERS_CARD,
  PROGRAM_RULE_PACKS_CARD,
  VERIFICATION_QUEUE_CARD,
  WAITING_FOR_APPROVAL_CARD,
} from './queueAndAssuranceCards';
import { SendVerificationLinkModal } from './SendVerificationLinkModal';

const ELIGIBILITY_GRID_MODULES: readonly W.CardModule[] = [
  VERIFICATION_QUEUE_CARD,
  WAITING_FOR_APPROVAL_CARD,
  ASSURANCE_TIERS_CARD,
  PROGRAM_RULE_PACKS_CARD,
  ELIGIBILITY_PASSES_CARD,
  EXPIRING_PROOFS_CARD,
  EMERGENCY_EXCEPTIONS_CARD,
  SOURCES_CARD,
  WHAT_WE_KEEP_CARD,
];

const ELIGIBILITY_SEEDS: readonly W.LayoutSeed[] = ELIGIBILITY_GRID_MODULES.map((m) => m.card.key);

export interface EligibilityVerificationGridProps {
  nonprofitId?: string | null;
  actorUserId?: string | null;
  canAct?: boolean;
  assignedHouseholdIds?: readonly string[];
  initialOverview?: VerificationOverview | null;
  stale?: W.CardStale;
  store?: W.CardLayoutStore;
}

function VerificationPhilBrief() {
  const { state, error, overview } = useEligibilityGrid();
  if (state === 'loading') {
    return (
      <span data-testid="verification-eligibility-brief">
        Checking verification receipts, rule packs, and eligibility passes.
      </span>
    );
  }
  if (state === 'error') {
    return (
      <span role="alert" data-testid="verification-eligibility-brief">
        {error ?? 'Verification records could not be checked right now.'}
      </span>
    );
  }
  if (!overview) return null;
  return (
    <span data-testid="verification-eligibility-brief">
      <b>{`${overview.queue.readyToApproveCount} waiting for approval`}</b>
      {`, ${overview.assuranceTiers.verifiedHouseholds} verified households, and `}
      <b>{`${overview.walletPasses.totalActive} active passes`}</b>.
    </span>
  );
}

interface SurfaceBodyProps {
  store: W.CardLayoutStore;
  viewer: W.CardViewer;
  orgKey: string | null;
  linkModalOpen: boolean;
  linkPrefill: SendLinkPrefill | null;
  onCloseLinkModal: () => void;
  onLinkStaged: () => void;
  openCard: string | null;
  onOpenCardChange: (key: string | null) => void;
  expandedStencil?: boolean;
}

const bannerStyle = (color: string): CSSProperties => ({
  padding: '0.5rem 1.25rem',
  fontSize: '0.85rem',
  color,
});

function EligibilityGridSurface(p: SurfaceBodyProps) {
  const ctx = useEligibilityGrid();
  const registry = useMemo(() => W.cardRegistry('verification', ELIGIBILITY_GRID_MODULES), []);
  const headerTools = (
    <button
      type="button"
      className={W.v8Faces.v8Btn}
      data-testid="send-verification-link-btn"
      onClick={() => ctx.openSendLink()}
    >
      Send verification link
    </button>
  );

  return (
    <>
      {!p.openCard && ctx.actionError ? (
        <div
          role="alert"
          data-testid="eligibility-action-error"
          style={bannerStyle(VERIFICATION_ERROR)}
        >
          {ctx.actionError}
        </div>
      ) : null}
      {!p.openCard && ctx.actionNotice ? (
        <div
          role="status"
          data-testid="eligibility-action-notice"
          style={bannerStyle(VERIFICATION_INK.accent)}
        >
          {ctx.actionNotice}
        </div>
      ) : null}
      <Suspense
        fallback={<div role="status" aria-busy="true" aria-label="Loading Verification room" />}
      >
        <W.WorkspaceCardPage
          registry={registry}
          defaults={ELIGIBILITY_SEEDS}
          store={p.store}
          orgKey={p.orgKey}
          viewer={p.viewer}
          label="Verification cards"
          openCard={p.openCard}
          onOpenCardChange={p.onOpenCardChange}
          title="Verification"
          subtitle="Prove income and household size from the source and have a named person approve each result before it counts."
          freshnessLabel={SOURCES_FRESHNESS_LABEL}
          headerTools={headerTools}
          brief={<VerificationPhilBrief />}
          expandedStencil={p.expandedStencil}
        />
      </Suspense>
      <SendVerificationLinkModal
        isOpen={p.linkModalOpen}
        onClose={p.onCloseLinkModal}
        nonprofitId={ctx.nonprofitId}
        households={ctx.overview?.households ?? []}
        prefill={p.linkPrefill}
        onStaged={p.onLinkStaged}
      />
    </>
  );
}

export function EligibilityVerificationGrid(props: EligibilityVerificationGridProps) {
  const { nonprofit, team, canManageOrganizationSettings, isOwner } = useWorkspaceData();
  const workspace = useWorkspace() as {
    userRole?: unknown;
    isPlatformAdmin?: boolean;
    isDemoMode?: boolean;
    isWorkspaceReadOnly?: boolean;
    expandedStencilV8Enabled?: boolean;
    assignedCaseIds?: readonly string[] | null;
  } | null;
  const { user } = useAuth() as { user?: { id?: string } | null };
  const scene = useMlScene();

  const resolvedNonprofitId =
    props.nonprofitId ?? (typeof nonprofit?.id === 'string' ? nonprofit.id : null);
  const resolvedActorUserId = props.actorUserId ?? (typeof user?.id === 'string' ? user.id : null);
  const resolvedCanAct =
    props.canAct ?? (!workspace?.isDemoMode && !workspace?.isWorkspaceReadOnly);
  const resolvedAssigned = useMemo(
    () => props.assignedHouseholdIds ?? workspace?.assignedCaseIds ?? [],
    [props.assignedHouseholdIds, workspace?.assignedCaseIds],
  );

  const role = typeof workspace?.userRole === 'string' ? workspace.userRole : null;
  const roleTier = getTeamRoleTier(role);
  const hasTeamSeat = Array.isArray(team) && team.length > 0;
  const tier =
    workspace?.isPlatformAdmin === true || workspace?.isDemoMode === true
      ? 0
      : roleTier <= 6
        ? roleTier
        : canManageOrganizationSettings || isOwner
          ? 1
          : hasTeamSeat || Boolean(resolvedActorUserId)
            ? 4
            : 99;
  const viewer = useMemo<W.CardViewer>(
    () => (role && roleTier <= 6 ? { tier, role } : { tier }),
    [role, roleTier, tier],
  );

  const savedStore = useMemo(() => props.store ?? W.createSavedCardLayoutStore(), [props.store]);
  const [openCard, setOpenCard] = useState<string | null>(null);
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkPrefill, setLinkPrefill] = useState<SendLinkPrefill | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const handleOpenSendLink = useCallback((prefill?: SendLinkPrefill) => {
    setLinkPrefill(prefill ?? null);
    setLinkModalOpen(true);
  }, []);

  const accentStyle: CSSProperties = W.v8Vars({ ...workspaceAccentVars('verification', scene) });

  return (
    <div
      data-testid="eligibility-verification-grid"
      data-accent={VERIFICATION_TEAL_ACCENT}
      style={accentStyle}
    >
      <EligibilityGridProvider
        nonprofitId={resolvedNonprofitId}
        actorUserId={resolvedActorUserId}
        canAct={resolvedCanAct}
        assignedHouseholdIds={resolvedAssigned}
        initialOverview={props.initialOverview}
        stale={props.stale}
        onOpenSendLink={handleOpenSendLink}
        onOpenCard={setOpenCard}
        reloadToken={reloadToken}
      >
        <EligibilityGridSurface
          store={savedStore}
          viewer={viewer}
          orgKey={resolvedNonprofitId}
          linkModalOpen={linkModalOpen}
          linkPrefill={linkPrefill}
          onCloseLinkModal={() => setLinkModalOpen(false)}
          onLinkStaged={() => setReloadToken((n) => n + 1)}
          openCard={openCard}
          onOpenCardChange={setOpenCard}
          expandedStencil={workspace?.expandedStencilV8Enabled}
        />
      </EligibilityGridProvider>
    </div>
  );
}
