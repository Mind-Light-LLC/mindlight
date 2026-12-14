/**
 * The Finances page as one grid of cards (README.md; spec.md, "The page"), mounted by
 * `../FinancialsView.tsx` while `finances.card_grid` is on. The page's data provider
 * wraps the generic card page, switching on only the reads the placed cards name; Phil's
 * sentence sits above the grid; the open card lives in the `card` search parameter, and
 * every old address (`financials:spending:inbox`, `?tab=financials:funds`) opens the
 * card whose pop-up holds that work. A tab body's own doors go the same way.
 */
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link2 } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { useWorkspace } from '@contexts/WorkspaceContext';
import {
  WorkspaceCardPage,
  cardRegistry,
  createSavedCardLayoutStore,
  readCardParam,
  v8Faces,
  writeCardParam,
} from '@features/widgets';
import type {
  CardModule,
  CardViewer,
  CrossWorkspaceCardLink,
  WorkspaceCardPageProps,
} from '@features/widgets';
import { DASHBOARD_TAB_PARAM } from '@lib/dashboardTabs';
import { getTeamRoleTier } from '@lib/teamRoleTiers';
import type { FinancialsNonprofit } from '../financials-view/types';
import { useFinanceTools } from './cards/page/runwayCard';
import { buildRunwayFace } from './cards/page/runwayFace';
import { buildWaitingFace } from './cards/page/waitingFace';
import { REPORTING_CARDS } from './cards/reporting';
import { financeCardForRoute, financeCardForTab } from './deepLinks';
import {
  FINANCE_CARDS,
  FINANCE_SEEDS,
  FINANCE_SEED_KEYS,
  financeReads,
  watchPlacedCards,
} from './financeCards';
import { FinanceCardDataProvider, useFinanceCardData } from './financeCardData';
import type { FinanceCardData, FinanceCardSpendingPill } from './financeCardData';
import { FINANCE_PERIODS } from './financePeriod';
import type { FinancePeriod } from './financePeriod';
import { buildFinancePhilSentence } from './philSentence';
import {
  buildFinanceAskPhilPayload,
  launchFinanceSidePortalArtifact,
} from './workbench/financeSidePortalBridge';

export interface FinanceCardPageProps {
  nonprofit: FinancialsNonprofit;
  /** Opens another dashboard tab, such as Donors. The dashboard shell owns it. */
  setDashboardTab?: (tab: string) => void;
  /** The dashboard deep link Phil navigates by, for example `financials:spending:inbox`. */
  routeTabId?: string | null;
}

const UNLINKED_BRIEF = 'Connect your bank and books, and Phil fills this page in.';

function hasProgramBudgetData(budgets: FinanceCardData['programBudgets'] | undefined): boolean {
  if (!budgets) return false;
  if (budgets.activeBudget || budgets.budgetId) return true;
  if ((budgets.totalPlanned ?? 0) > 0) return true;
  if ((budgets.lines?.length ?? 0) > 0) return true;
  return (budgets.rows ?? []).some((row) => row.lineItemId !== null || row.planned > 0);
}

/** Phil's sentence, built by code from the runway and waiting faces: never a model call. */
function PhilSentence({ data, linked }: { data: FinanceCardData; linked: boolean }) {
  const parts = linked
    ? buildFinancePhilSentence(buildRunwayFace(data, '1x1'), buildWaitingFace(data))
    : null;
  if (!parts) {
    const text =
      linked && data.readiness.state === 'loading'
        ? 'Checking your cash balances and what is waiting on you.'
        : UNLINKED_BRIEF;
    return <span data-testid="finance-phil-sentence">{text}</span>;
  }
  return (
    <span data-testid="finance-phil-sentence">
      {parts.map((part, index) => (part.strong ? <b key={index}>{part.text}</b> : part.text))}
    </span>
  );
}

function FinanceWorkspaceCardPage(props: WorkspaceCardPageProps) {
  const data = useFinanceCardData();
  const tools = useFinanceTools(data);
  const linked =
    tools.bankConnected ||
    tools.booksConnected ||
    Boolean(data.cash?.cashKnown) ||
    (data.transactions?.length ?? 0) > 0 ||
    (data.donations?.length ?? 0) > 0 ||
    (data.funds?.length ?? 0) > 0 ||
    (data.recurringExpenses?.rows?.length ?? 0) > 0 ||
    (data.costAllocationBases?.rows?.length ?? 0) > 0 ||
    (data.grants?.rows?.length ?? 0) > 0 ||
    hasProgramBudgetData(data.programBudgets);
  const reportedSnapshots = data.statements === 'available' ? [] : (data.reportedSnapshots ?? []);
  const hasReported = reportedSnapshots.length > 0;
  const freshness = linked
    ? 'Books synced'
    : hasReported
      ? 'Reported statement on record'
      : 'Waiting for your bank and books';
  const handleAskPhil = (module: CardModule) => {
    const payload = buildFinanceAskPhilPayload(module, data);
    launchFinanceSidePortalArtifact(payload, () => props.onOpenCardChange(null));
  };
  const topLeftAction = (
    <button
      type="button"
      className={`${v8Faces.v8Btn} ${v8Faces.v8BtnPri}`}
      data-testid="finance-connect-bank-books-btn"
      onClick={() =>
        window.dispatchEvent(
          new CustomEvent('ml-open-connect-tools-modal', {
            detail: { source: 'finances-header' },
          }),
        )
      }
    >
      <Link2 size={15} aria-hidden="true" />
      <span>Connect your bank and books</span>
    </button>
  );
  const connectedLinks = useMemo<readonly CrossWorkspaceCardLink[]>(() => {
    const fundCount = data.funds?.length ?? 0;
    const grantCount = data.grants?.rows?.length ?? 0;
    const donationCount = data.donations?.length ?? 0;
    const canSeeDonors = props.viewer.tier >= 0 && props.viewer.tier <= 4;
    return [
      {
        id: 'finances-to-grants',
        targetPage: 'grants',
        targetCardKey: 'awards',
        workspaceLabel: 'Grants',
        detail:
          grantCount > 0
            ? `${grantCount} ${grantCount === 1 ? 'grant' : 'grants'} · Awards & obligations`
            : 'Awards & obligations',
      },
      {
        id: 'finances-to-programs',
        targetPage: 'programs',
        targetCardKey: 'funding',
        workspaceLabel: 'Programs',
        detail:
          fundCount > 0
            ? `${fundCount} ${fundCount === 1 ? 'fund' : 'funds'} · Program coverage`
            : 'Program budgets & coverage',
      },
      ...(canSeeDonors
        ? [
            {
              id: 'finances-to-donors',
              targetPage: 'donors' as const,
              targetCardKey: 'giving',
              workspaceLabel: 'Donors',
              detail:
                donationCount > 0
                  ? `${donationCount.toLocaleString('en-US')} ${donationCount === 1 ? 'gift' : 'gifts'} · Giving ledger`
                  : 'Giving ledger YTD',
            },
          ]
        : []),
    ];
  }, [data.donations?.length, data.funds?.length, data.grants?.rows?.length, props.viewer.tier]);
  return (
    <WorkspaceCardPage
      {...props}
      onAskPhil={props.onAskPhil ?? handleAskPhil}
      resolveConnectedLinks={props.resolveConnectedLinks ?? (() => connectedLinks)}
      topLeftAction={props.topLeftAction ?? topLeftAction}
      freshnessLabel={freshness}
      brief={<PhilSentence data={data} linked={linked} />}
    />
  );
}

const PAGE_CARDS = Array.from(
  new Map(
    [...FINANCE_CARDS, ...REPORTING_CARDS].map((module) => [module.card.key, module]),
  ).values(),
);
const pageRegistry = cardRegistry('finances', PAGE_CARDS);

/** A card the page can open: one the registry holds. Anything else means the page itself. */
function knownCard(key: string | null): string | null {
  return key && pageRegistry.modules.has(key) ? key : null;
}

export default function FinanceCardPage(props: FinanceCardPageProps) {
  const { nonprofit, setDashboardTab, routeTabId = null } = props;
  const { userRole, expandedStencilV8Enabled } = useWorkspace() as {
    userRole?: string | null;
    expandedStencilV8Enabled?: boolean;
  };
  const [period, setPeriod] = useState<FinancePeriod>('year');
  const viewer = useMemo<CardViewer>(
    () => ({ tier: getTeamRoleTier(userRole), role: userRole ?? null }),
    [userRole],
  );

  const [searchParams, setSearchParams] = useSearchParams();
  const setSearchParamsRef = useRef(setSearchParams);
  setSearchParamsRef.current = setSearchParams;
  const openCard = knownCard(readCardParam(searchParams.toString()));
  const setOpenCard = (key: string | null) =>
    setSearchParamsRef.current(
      (prev) => new URLSearchParams(writeCardParam(prev.toString(), key)),
      { replace: true },
    );

  // An old address opens its card: the Phil route once per value, as the tab view does,
  // and a `?tab=financials:<id>` bookmark on arrival when no card is named yet.
  const appliedRoute = useRef<string | null>(null);
  const bookmark = searchParams.get(DASHBOARD_TAB_PARAM);
  const named = searchParams.has('card');
  useEffect(() => {
    if (routeTabId && appliedRoute.current !== routeTabId) {
      appliedRoute.current = routeTabId;
      const card = knownCard(financeCardForRoute(routeTabId));
      if (card) setOpenCard(card);
      return;
    }
    if (appliedRoute.current === null && !named) {
      appliedRoute.current = bookmark ?? '';
      const card = knownCard(financeCardForRoute(bookmark));
      if (card) setOpenCard(card);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- applied once per route and once on arrival; the bookmark is read only then
  }, [routeTabId]);

  const navigate = (tab: string, spendingPill?: FinanceCardSpendingPill | null) =>
    setOpenCard(knownCard(financeCardForTab(tab, spendingPill)));

  // The store tells the page which cards are on it, so only their reads run.
  const [placed, setPlaced] = useState<readonly string[] | null>(null);
  const store = useMemo(() => watchPlacedCards(createSavedCardLayoutStore(), setPlaced), []);
  const reads = useMemo(
    () => financeReads([...(placed ?? FINANCE_SEED_KEYS), openCard], PAGE_CARDS),
    [placed, openCard],
  );

  const headerTools = (
    <div className={v8Faces.v8Seg} role="group" aria-label="Time period">
      {FINANCE_PERIODS.map(([id, label]) => (
        <button key={id} type="button" aria-pressed={period === id} onClick={() => setPeriod(id)}>
          {label}
        </button>
      ))}
    </div>
  );

  return (
    <FinanceCardDataProvider
      nonprofit={nonprofit}
      period={period}
      reads={reads}
      setDashboardTab={setDashboardTab}
      onNavigate={navigate}
    >
      <Suspense
        fallback={
          <div role="status" aria-busy="true" aria-label="Loading Finances cards">
            <span className="sr-only">Loading Finances cards</span>
          </div>
        }
      >
        <FinanceWorkspaceCardPage
          registry={pageRegistry}
          defaults={FINANCE_SEEDS}
          store={store}
          orgKey={nonprofit.id ?? null}
          viewer={viewer}
          label="Finances cards"
          title="Finances"
          subtitle="Budgets, transactions, and financial health."
          headerTools={headerTools}
          openCard={openCard}
          onOpenCardChange={setOpenCard}
          expandedStencil={expandedStencilV8Enabled}
        />
      </Suspense>
    </FinanceCardDataProvider>
  );
}
