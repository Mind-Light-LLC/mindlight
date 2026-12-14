/**
 * Financials disbursement card page (planned_surfaces.financials_disbursements).
 * Mounted by FinancialsView when org flag `financials.disbursements` is enabled.
 */
import { Suspense, useMemo, useState } from 'react';
import { Link2 } from 'lucide-react';
import { useAuth } from '@contexts/AuthContext';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';
import {
  WorkspaceCardPage,
  cardRegistry,
  createLocalCardLayoutStore,
  v8Faces,
  v8Usd,
  type CardLayoutStore,
  type CardModule,
  type CardViewer,
  type LayoutSeed,
} from '@features/widgets';
import { getTeamRoleTier } from '@lib/teamRoleTiers';
import type { FinancialsNonprofit } from '../financials-view/types';
import {
  APPROVAL_TRAIL_CARD,
  BANK_AND_BOOKS_CARD,
  DISBURSEMENT_RUNWAY_CARD,
  NEXT_DRAWDOWN_CARD,
  PAYEES_CARD,
} from './cards/disbursementLedgerCards';
import {
  AT_CLAWBACK_RISK_CARD,
  CLIENT_DISBURSEMENT_REQUESTS_CARD,
  FUND_BURN_CARD,
  PROOF_BACKED_FUNDS_CARD,
  WAITING_ON_YOU_CARD,
} from './cards/disbursementRequestCards';
import {
  DisbursementsDataProvider,
  DisbursementsDataValue,
  useDisbursementsData,
  type DisbursementsDataContextValue,
} from './DisbursementsDataContext';
import { DrawdownPacketModal } from './DrawdownPacketModal';
import { ReviewPaymentsModal } from './ReviewPaymentsModal';

export const DISBURSEMENT_CARD_MODULES: readonly CardModule[] = [
  CLIENT_DISBURSEMENT_REQUESTS_CARD,
  PROOF_BACKED_FUNDS_CARD,
  AT_CLAWBACK_RISK_CARD,
  FUND_BURN_CARD,
  WAITING_ON_YOU_CARD,
  PAYEES_CARD,
  BANK_AND_BOOKS_CARD,
  DISBURSEMENT_RUNWAY_CARD,
  APPROVAL_TRAIL_CARD,
  NEXT_DRAWDOWN_CARD,
];

export const DISBURSEMENT_SEEDS: readonly LayoutSeed[] = DISBURSEMENT_CARD_MODULES.map(
  (mod) => mod.card.key,
);

export const disbursementsRegistry = cardRegistry('finances', DISBURSEMENT_CARD_MODULES);

const FINANCE_APPROVER_ROLES = new Set([
  'founder',
  'owner',
  'executive_director',
  'admin',
  'finance',
  'finance_lead',
  'treasurer',
]);

interface DisbursementsCardPageProps {
  nonprofit: FinancialsNonprofit;
  setDashboardTab?: (tab: string) => void;
  routeTabId?: string | null;
  store?: CardLayoutStore;
  assignedHouseholdIds?: ReadonlySet<string> | readonly string[];
  dataValue?: DisbursementsDataContextValue;
}

function DisbursementsBrief() {
  const { state, model } = useDisbursementsData();
  if (state === 'error') {
    return (
      <span role="alert" data-testid="disbursements-phil-brief">
        Client disbursement records could not be loaded right now.
      </span>
    );
  }
  if (state === 'loading' || !model) {
    return (
      <span data-testid="disbursements-phil-brief">
        Checking Proof-Lock receipts, restricted funds, and staged payments.
      </span>
    );
  }
  return (
    <span data-testid="disbursements-phil-brief">
      <b>{`${v8Usd(model.stagedDollars)} staged across ${model.stagedCount} requests`}</b>
      {`, with ${model.readyCount} Ready and ${model.blockedCount} Blocked by Proof-Lock.`}
    </span>
  );
}

function DisbursementsPageFrame({
  nonprofitId,
  viewer,
  store,
  expandedStencil,
}: {
  nonprofitId: string | null;
  viewer: CardViewer;
  store: CardLayoutStore;
  expandedStencil?: boolean;
}) {
  const {
    model,
    approvingId,
    actionError,
    reviewModalOpen,
    drawdownModalOpen,
    focusedRequestId,
    openReviewModal,
    closeReviewModal,
    closeDrawdownModal,
    approveRequest,
  } = useDisbursementsData();
  const [openCard, setOpenCard] = useState<string | null>(null);

  const headerTools = (
    <button
      type="button"
      className={v8Faces.v8Btn}
      data-testid="disbursements-review-payments-btn"
      onClick={() => openReviewModal()}
    >
      Review payments
    </button>
  );

  const topLeftAction = (
    <button
      type="button"
      className={`${v8Faces.v8Btn} ${v8Faces.v8BtnPri}`}
      data-testid="disbursements-connect-bank-books-btn"
      onClick={() =>
        window.dispatchEvent(
          new CustomEvent('ml-open-connect-tools-modal', {
            detail: { source: 'finances-disbursements-header' },
          }),
        )
      }
    >
      <Link2 size={15} aria-hidden="true" />
      <span>Connect your bank and books</span>
    </button>
  );

  return (
    <div data-testid="financials-disbursements-page">
      <Suspense
        fallback={
          <div role="status" aria-busy="true" aria-label="Loading Finances cards">
            <span className="sr-only">Loading Finances cards</span>
          </div>
        }
      >
        <WorkspaceCardPage
          registry={disbursementsRegistry}
          defaults={DISBURSEMENT_SEEDS}
          store={store}
          orgKey={nonprofitId ? `${nonprofitId}:disbursements` : null}
          viewer={viewer}
          label="Finances disbursement cards"
          title="Finances"
          subtitle="Proof-locked client assistance, restricted funds, and funder drawdowns."
          topLeftAction={topLeftAction}
          freshnessLabel={model?.freshnessLabel ?? 'Bank sync pending'}
          headerTools={headerTools}
          brief={<DisbursementsBrief />}
          openCard={openCard}
          onOpenCardChange={setOpenCard}
          expandedStencil={expandedStencil}
        />
      </Suspense>

      <ReviewPaymentsModal
        isOpen={reviewModalOpen}
        onClose={closeReviewModal}
        rows={model?.allStagedRequestRows ?? []}
        approvingId={approvingId}
        actionError={actionError}
        focusedRequestId={focusedRequestId}
        onApprove={approveRequest}
      />
      <DrawdownPacketModal
        isOpen={drawdownModalOpen}
        onClose={closeDrawdownModal}
        amountDollars={model?.nextDrawdownDollars ?? 0}
        dueLabel={model?.nextDrawdownDueLabel ?? 'No due date set'}
        receiptBackedCount={model?.nextDrawdownReceiptCount ?? 0}
        excludedUnbackedCount={model?.nextDrawdownExcludedCount ?? 0}
        receiptHashes={model?.nextDrawdownHashes ?? []}
        funds={model?.proofBackedFunds ?? []}
      />
    </div>
  );
}

export default function DisbursementsCardPage({
  nonprofit,
  store,
  assignedHouseholdIds,
  dataValue,
}: DisbursementsCardPageProps) {
  const { user } = useAuth() as { user?: { id?: string } | null };
  const { team, isOwner, canManageOrganizationSettings } = useWorkspaceData();
  const { userRole, isPlatformAdmin, isDemoMode, isWorkspaceReadOnly, expandedStencilV8Enabled } =
    useWorkspace() as {
      userRole?: string | null;
      isPlatformAdmin?: boolean;
      isDemoMode?: boolean;
      isWorkspaceReadOnly?: boolean;
      expandedStencilV8Enabled?: boolean;
    };

  const roleNorm = typeof userRole === 'string' ? userRole.trim().toLowerCase() : null;
  const viewer = useMemo<CardViewer>(
    () => ({ tier: getTeamRoleTier(roleNorm), role: roleNorm }),
    [roleNorm],
  );
  const resolvedStore = useMemo(() => store ?? createLocalCardLayoutStore(), [store]);
  const nonprofitId = typeof nonprofit.id === 'string' ? nonprofit.id : null;
  const canApproveFinance = Boolean(
    !isWorkspaceReadOnly &&
    roleNorm !== 'auditor' &&
    (isPlatformAdmin ||
      isDemoMode ||
      isOwner ||
      canManageOrganizationSettings ||
      (roleNorm && FINANCE_APPROVER_ROLES.has(roleNorm))),
  );

  const teamDisplayNamesById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const member of team ?? []) {
      const rec = member as Record<string, unknown>;
      const uid = typeof rec.user_id === 'string' ? rec.user_id : null;
      const name =
        typeof rec.full_name === 'string'
          ? rec.full_name
          : typeof rec.name === 'string'
            ? rec.name
            : null;
      if (uid && name) map[uid] = name;
    }
    return map;
  }, [team]);

  if (dataValue) {
    return (
      <DisbursementsDataValue value={dataValue}>
        <DisbursementsPageFrame
          nonprofitId={dataValue.nonprofitId}
          viewer={viewer}
          store={resolvedStore}
          expandedStencil={expandedStencilV8Enabled}
        />
      </DisbursementsDataValue>
    );
  }

  return (
    <DisbursementsDataProvider
      nonprofit={nonprofit}
      actorUserId={typeof user?.id === 'string' ? user.id : null}
      canApproveFinance={canApproveFinance}
      assignedHouseholdIds={assignedHouseholdIds}
      teamDisplayNamesById={teamDisplayNamesById}
    >
      <DisbursementsPageFrame
        nonprofitId={nonprofitId}
        viewer={viewer}
        store={resolvedStore}
        expandedStencil={expandedStencilV8Enabled}
      />
    </DisbursementsDataProvider>
  );
}
