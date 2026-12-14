/**
 * The Donors page as one grid of cards (spec.md, "The page"), mounted by `DonorsView`
 * on its primary mount while `donors.card_grid` is on. The one data provider sits above
 * the generic card page; the open card lives in the URL's `card` parameter, and an old
 * address (`?tab=donors:mailers`, `?dtab=segments`) opens the card its sub-tab maps to,
 * then gives way to `donors:today` once the pop-up is used, so a closed pop-up stays
 * closed. The viewer's tier comes from their team role, as access.md reads it.
 */
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Link2, Upload } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { SurfaceState } from '@components/ui/SurfaceState';
import { useWorkspace } from '@contexts/WorkspaceContext';
import {
  WorkspaceCardPage,
  createSavedCardLayoutStore,
  readCardParam,
  v8Faces,
  v8Usd,
  writeCardParam,
} from '@features/widgets';
import type {
  CardLayoutStore,
  CardModule,
  CardViewer,
  CrossWorkspaceCardLink,
  LayoutSeed,
  WorkspaceCardPageProps,
} from '@features/widgets';
import { parseWorkspaceSubTab } from '@hooks/useWorkspaceSubTabNavModel';
import { DASHBOARD_TAB_PARAM } from '@lib/dashboardTabs';
import { getTeamRoleTier } from '@lib/teamRoleTiers';
import { CLOSE_DONOR_CARD_POPUP_EVENT } from '../donor-attention/donorSidePortalBridge';
import { DONORS_LEGACY_TAB_PARAM } from '../donorsTabGroups';
import { DonorCardDataProvider, useDonorCardData } from './data/DonorCardData';
import { DonorPeopleFromCardData, DonorsPageProvider } from './data/cardHost';
import type { DonorsPageDoors } from './data/cardHost';
import { donorsDeepLink } from './deepLinks';
import type { DonorsDeepLink } from './deepLinks';
import { DONORS_CARD_REGISTRY } from './registry';

/**
 * The default page (pages.md, Donors), each card at its own default size. A key whose
 * card cell has not landed is left out until it has, with no gap on the page.
 */
export const SEEDS: readonly LayoutSeed[] = [
  'today',
  'giving',
  'directory',
  'retention',
  'lapsed',
  'outreach',
  'gift-sizes',
  'thanks',
  'commitments',
];

const PAGE = 'donors';
const HOME_ADDRESS = `${PAGE}:today`;

export interface OpenCardModel {
  open: string | null;
  setOpen: (key: string | null) => void;
  /** The state an old Outreach address asked for, while that address stands. */
  outreachState: DonorsDeepLink['outreachState'];
}

/** The sub-tab the URL names, in the raw words of the address, before any retired id is mapped. */
function rawSubTab(params: URLSearchParams): string | null {
  return (
    parseWorkspaceSubTab(params.get(DASHBOARD_TAB_PARAM), PAGE) ??
    params.get(DONORS_LEGACY_TAB_PARAM)?.trim() ??
    null
  );
}

/**
 * The open card from the URL: `card` first, else the card an old sub-tab address opens.
 * A change writes `card`, retires the legacy parameter, and answers the old address by
 * setting the tab to the page's home, so closing a linked pop-up does not reopen it.
 */
export function useOpenCard(): OpenCardModel {
  const [params, setParams] = useSearchParams();
  const search = params.toString();
  const link = useMemo(() => {
    const subTab = rawSubTab(params);
    return subTab ? donorsDeepLink(subTab) : null;
  }, [params]);
  const open = readCardParam(search) ?? link?.card ?? null;
  const setOpen = useCallback(
    (key: string | null) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(writeCardParam(prev.toString(), key));
          if (rawSubTab(next)) next.set(DASHBOARD_TAB_PARAM, HOME_ADDRESS);
          next.delete(DONORS_LEGACY_TAB_PARAM);
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );
  return { open, setOpen, outreachState: link?.outreachState };
}

export interface DonorsCardPageProps {
  nonprofitId: string;
  /** Printed on year-end statements by the Reports pop-up. */
  orgName?: string;
  /** The workspace gift rows, as `useWorkspaceData` holds them. */
  donations: unknown[];
  /** Opens the giving-history importer the view mounts. */
  onImportGiving: () => void;
  /** Reads the workspace rows again. Try again on a failed read calls it first. */
  onRefresh?: () => void;
  /** The layout store. Left out: the organization's saved layout. A test passes its own. */
  store?: CardLayoutStore;
  /** Pins the clock in tests. */
  now?: Date;
}

/** Deterministic one-line Phil brief above the Donors card grid, grounded in `DonorCardData`. */
function DonorsPhilBrief() {
  const { people, giving } = useDonorCardData();
  if (people.error) {
    return (
      <span data-testid="donors-phil-sentence">
        Donor contacts could not load right now. Try again on a card below.
      </span>
    );
  }
  if (people.loading && people.donors.length === 0 && giving.set.countedGifts === 0) {
    return (
      <span data-testid="donors-phil-sentence">
        Loading your donor relationships and giving history.
      </span>
    );
  }
  if (people.donors.length === 0 && giving.set.countedGifts === 0) {
    return (
      <span data-testid="donors-phil-sentence">
        Import giving history by CSV or connect Zeffy and Bloomerang, and Phil maps relationships
        and thank-you notes.
      </span>
    );
  }

  const worthNoteIds = new Set<string>();
  for (const donor of [...people.thankYousOpen, ...people.lapsing, ...people.rising]) {
    worthNoteIds.add(String(donor.id));
  }
  const todayCount = worthNoteIds.size;
  const nowRow = giving.retention.years.find((row) => row.year === giving.year);
  const thisYearTotal = nowRow?.total ?? 0;
  const unthanked = people.thankYousOpen.length;

  if (todayCount > 0) {
    return (
      <span data-testid="donors-phil-sentence">
        <b>
          {todayCount.toLocaleString('en-US')} {todayCount === 1 ? 'person' : 'people'}
        </b>{' '}
        {todayCount === 1 ? 'is' : 'are'} worth a note today, with <b>{v8Usd(thisYearTotal)}</b>{' '}
        raised in {giving.year}
        {unthanked > 0
          ? ` and ${unthanked.toLocaleString('en-US')} ${unthanked === 1 ? 'gift' : 'gifts'} to thank.`
          : '.'}
      </span>
    );
  }

  const donorCount = Math.max(people.donors.length, giving.set.donors.length);
  return (
    <span data-testid="donors-phil-sentence">
      <b>
        {donorCount.toLocaleString('en-US')} {donorCount === 1 ? 'donor' : 'donors'}
      </b>{' '}
      on record, with <b>{v8Usd(thisYearTotal)}</b> raised in {giving.year} and every recent gift
      thanked.
    </span>
  );
}

export function askPhilAboutDonorsCard(module: CardModule): void {
  const prompt = `Where do our donor relationships stand on ${module.card.title}, and who needs stewardship next?`;
  window.dispatchEvent(new CustomEvent('open-phil', { detail: { prompt } }));
}

function DonorsWorkspaceCardPage(props: WorkspaceCardPageProps) {
  const { giving } = useDonorCardData();
  const connectedLinks = useMemo<readonly CrossWorkspaceCardLink[]>(() => {
    const nowRow = giving.retention.years.find((row) => row.year === giving.year);
    const ytdTotal = nowRow?.total ?? 0;
    const counted = giving.set.countedGifts;
    return [
      {
        id: 'donors-to-finances',
        targetPage: 'finances',
        targetCardKey: 'income',
        workspaceLabel: 'Finances',
        detail:
          counted > 0 ? `${v8Usd(ytdTotal)} YTD · Revenue & funds` : 'Revenue & restricted funds',
      },
      {
        id: 'donors-to-programs',
        targetPage: 'programs',
        targetCardKey: 'directory',
        workspaceLabel: 'Programs',
        detail: 'Designated programs & impact',
      },
      {
        id: 'donors-to-grants',
        targetPage: 'grants',
        targetCardKey: 'awards',
        workspaceLabel: 'Grants',
        detail: 'Grant match & awards',
      },
    ];
  }, [giving]);
  const resolveConnectedLinks = useCallback(() => connectedLinks, [connectedLinks]);
  return <WorkspaceCardPage {...props} resolveConnectedLinks={resolveConnectedLinks} />;
}

export function DonorsCardPage(props: DonorsCardPageProps) {
  const { nonprofitId, orgName, donations, onImportGiving, onRefresh, now } = props;
  const { userRole, expandedStencilV8Enabled } = useWorkspace();
  const role = typeof userRole === 'string' ? userRole : null;
  const viewer = useMemo<CardViewer>(() => ({ tier: getTeamRoleTier(role), role }), [role]);
  const savedStore = useMemo(() => props.store ?? createSavedCardLayoutStore(), [props.store]);
  const { open, setOpen, outreachState } = useOpenCard();

  useEffect(() => {
    const handleClosePopup = () => setOpen(null);
    window.addEventListener(CLOSE_DONOR_CARD_POPUP_EVENT, handleClosePopup);
    return () => window.removeEventListener(CLOSE_DONOR_CARD_POPUP_EVENT, handleClosePopup);
  }, [setOpen]);

  // Try again mounts the provider anew, which is the only way the donor list hook reads
  // its contacts a second time. The grid under it comes back at its saved layout.
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => {
    onRefresh?.();
    setAttempt((n) => n + 1);
  }, [onRefresh]);

  const page = useMemo<DonorsPageDoors>(
    () => ({
      importGiving: onImportGiving,
      openCard: setOpen,
      outreachState: outreachState ?? 'drafts',
      cardKeys: new Set(DONORS_CARD_REGISTRY.modules.keys()),
    }),
    [onImportGiving, outreachState, setOpen],
  );

  const canSeeDonorDetail = viewer.tier >= 0 && viewer.tier <= 4;
  const topLeftAction = (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
      <button
        type="button"
        className={`${v8Faces.v8Btn} ${v8Faces.v8BtnPri}`}
        data-testid="donors-import-csv-btn"
        onClick={onImportGiving}
      >
        <Upload size={15} aria-hidden="true" />
        <span>Import CSV</span>
      </button>
      <button
        type="button"
        className={v8Faces.v8Btn}
        data-testid="donors-connect-crm-btn"
        onClick={() =>
          window.dispatchEvent(
            new CustomEvent('ml-open-connect-tools-modal', {
              detail: { source: 'donors-header' },
            }),
          )
        }
      >
        <Link2 size={15} aria-hidden="true" />
        <span>Connect CRM</span>
      </button>
    </div>
  );
  const headerTools = canSeeDonorDetail ? (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
      <button
        type="button"
        className={v8Faces.v8Btn}
        data-testid="donors-quick-directory-btn"
        onClick={() => setOpen('directory')}
      >
        Donor Directory
      </button>
      <button
        type="button"
        className={v8Faces.v8Btn}
        data-testid="donors-quick-segments-btn"
        onClick={() => setOpen('segments')}
      >
        Segments
      </button>
    </div>
  ) : null;

  return (
    <DonorCardDataProvider
      key={attempt}
      nonprofitId={nonprofitId}
      orgName={orgName}
      donations={donations}
      now={now}
    >
      <DonorPeopleFromCardData retry={retry}>
        <DonorsPageProvider value={page}>
          <Suspense
            fallback={
              <SurfaceState state="loading" shape="rows" lines={3} label="Loading Donors cards" />
            }
          >
            <DonorsWorkspaceCardPage
              registry={DONORS_CARD_REGISTRY}
              defaults={SEEDS}
              store={savedStore}
              orgKey={nonprofitId}
              viewer={viewer}
              label="Donors cards"
              title="Donors"
              subtitle="Relationships, giving history, and stewardship."
              topLeftAction={topLeftAction}
              freshnessLabel="Gifts updated recently"
              headerTools={headerTools}
              brief={<DonorsPhilBrief />}
              openCard={open}
              onOpenCardChange={setOpen}
              onAskPhil={askPhilAboutDonorsCard}
              expandedStencil={Boolean(expandedStencilV8Enabled)}
            />
          </Suspense>
        </DonorsPageProvider>
      </DonorPeopleFromCardData>
    </DonorCardDataProvider>
  );
}

export default DonorsCardPage;
