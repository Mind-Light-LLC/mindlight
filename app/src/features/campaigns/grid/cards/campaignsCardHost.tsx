/**
 * Shared context and card builders for the five Campaigns cards (`raised`, `gift-range`,
 * `case`, `quiet-phase`, `timeline`). Cards read data from `useCampaignsPageData()` and
 * optional action doors from `useCampaignsCardHost()`, so every card renders cleanly both
 * inside `CampaignsCardPage` and standalone in unit tests or previews.
 */
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { SurfaceState } from '@components/ui/SurfaceState';
import { PHIL_UI_ACTION_EVENT, consumePhilUiActionHandoff } from '@features/phil';
import {
  V8Col,
  V8Sub,
  V8Table,
  cardSize,
  defineCard,
  emptyCardState,
  tabDoor,
  v8Faces,
  type CardDefinition,
  type CardPopupFilter,
  type CardSize,
  type CardState,
} from '@features/widgets';
import { CAMPAIGN_LINKED_PROGRAM_SEED_KEY } from '@lib/programWorkspace.constants';
import type { CampaignsOverviewSectionProps } from '../../components/CampaignsOverviewSection';
import { useCampaignsPageData } from '../data/CampaignsPageDataProvider';
import type { CampaignsPageData } from '../data/campaignsPageData';
import { cardForTabId } from '../deepLinks';
import { usd, type FaceModel } from './faceModel';
import { giftRangeFace } from './giftRangeFace';

export type CampaignBodyRecord = NonNullable<CampaignsOverviewSectionProps['campaigns']>[number];

export interface CampaignsCardPermissions {
  canCreateCampaigns: boolean;
  canEditCampaigns: boolean;
  canArchiveCampaigns: boolean;
  canDeleteCampaigns: boolean;
}

export interface CampaignsCardHostValue {
  now: Date;
  planType: string;
  nonprofit: Record<string, unknown> | null;
  rawCampaigns: CampaignBodyRecord[];
  selectedCampaign: CampaignBodyRecord | null;
  setSelectedCampaign: (campaign: CampaignBodyRecord | undefined) => void;
  userPermissions: CampaignsCardPermissions;
  onNewCampaign: () => void;
  onEditCampaign: (campaign: CampaignBodyRecord) => void;
  onViewGrants: (campaign: CampaignBodyRecord) => void;
  onArchive: (campaign: CampaignBodyRecord) => void;
  onDelete: (campaign: CampaignBodyRecord) => void;
  onOpenDocument: (campaign: CampaignBodyRecord) => void;
  onRecordPledge: () => void;
  onOpenCard: (key: string) => void;
}

const CampaignsCardHostContext = createContext<CampaignsCardHostValue | null>(null);

export function CampaignsCardHostProvider(props: {
  value: CampaignsCardHostValue;
  children: ReactNode;
}) {
  return (
    <CampaignsCardHostContext.Provider value={props.value}>
      {props.children}
    </CampaignsCardHostContext.Provider>
  );
}

export function useCampaignsCardHost(): CampaignsCardHostValue | null {
  return useContext(CampaignsCardHostContext);
}

export const ONE_BY_ONE = cardSize(1, 1);
export const TWO_BY_ONE = cardSize(2, 1);
export const TWO_BY_TWO = cardSize(2, 2);
export const FOUR_BY_ONE = cardSize(4, 1);
export const FOUR_BY_TWO = cardSize(4, 2);

export function campaignsCardSpec(
  key: string,
  title: string,
  span: CardSize,
  group: 'money-totals' | 'programs' = 'programs',
): CardDefinition {
  const isWideBanner = span.colSpan === 4 && span.rowSpan === 1;
  const size = isWideBanner
    ? {
        min: TWO_BY_ONE,
        max: FOUR_BY_TWO,
        presets: [TWO_BY_ONE, FOUR_BY_ONE, FOUR_BY_TWO],
        defaultSize: span,
      }
    : {
        min: ONE_BY_ONE,
        max: FOUR_BY_TWO,
        presets:
          span.colSpan === 2 && span.rowSpan === 2
            ? [ONE_BY_ONE, TWO_BY_ONE, TWO_BY_TWO, FOUR_BY_TWO]
            : [ONE_BY_ONE, TWO_BY_ONE, TWO_BY_TWO],
        defaultSize: span,
      };
  return defineCard({
    key,
    title,
    page: 'campaigns',
    group,
    hasSummaryFace: true,
    size,
  });
}

/** Maps a pure `FaceModel` onto `CardFrame`'s loading, error, empty, and ready states. */
export function campaignsFaceState(
  face: FaceModel<unknown>,
  retry: () => void,
  emptyAction?: { label: string; onClick: () => void },
  emptyTitle = 'No campaign yet',
): CardState {
  if (face.state === 'loading') return { status: 'loading' };
  if (face.state === 'failed') return { status: 'error', retry };
  if (face.state === 'empty') {
    return emptyCardState({
      title: emptyTitle,
      message: face.sentence,
      action: emptyAction ?? tabDoor('campaigns', 'Start a campaign'),
    });
  }
  return { status: 'ready' };
}

/** Fallback campaign rows for pop-ups rendered outside `CampaignsCardHostProvider`. */
export function fallbackBodyCampaigns(data: CampaignsPageData): CampaignBodyRecord[] {
  return data.campaigns.map((campaign) => ({
    id: campaign.id,
    name: campaign.name,
    status: campaign.status ?? undefined,
    goal: campaign.goal ?? undefined,
    raised: data.giftTotals[campaign.id]?.received,
    start_date: campaign.startDate ?? undefined,
    end_date: campaign.endDate ?? undefined,
    document_content: campaign.document
      ? { word_count: campaign.document.words, updated_at: campaign.document.savedAt ?? undefined }
      : undefined,
  }));
}

export function resolveActiveBodyCampaign(
  data: CampaignsPageData,
  host: CampaignsCardHostValue | null,
): { campaigns: CampaignBodyRecord[]; active: CampaignBodyRecord | null } {
  const campaigns = host ? host.rawCampaigns : fallbackBodyCampaigns(data);
  if (host?.selectedCampaign) return { campaigns, active: host.selectedCampaign };
  const targetId = data.campaign?.id;
  const active =
    (targetId ? campaigns.find((row) => String(row.id) === targetId) : undefined) ??
    campaigns[0] ??
    null;
  return { campaigns, active };
}

export type CampaignSubTab = 'overview' | 'case-builder' | 'quiet-phase' | 'timeline';

export function newCampaignAction(host: CampaignsCardHostValue | null) {
  return host?.userPermissions.canCreateCampaigns && host.onNewCampaign
    ? { label: 'New campaign', onClick: host.onNewCampaign }
    : undefined;
}

export const openCampaignSubTab = (open: (key: string) => void) => (tab: CampaignSubTab) => {
  const next = cardForTabId(tab);
  if (next) open(next);
};

export const makeCampaignCardStateHook =
  (read: (d: CampaignsPageData, h: CampaignsCardHostValue | null) => FaceModel<unknown>) =>
  (): CardState => {
    const data = useCampaignsPageData();
    const host = useCampaignsCardHost();
    return campaignsFaceState(read(data, host), data.retry, newCampaignAction(host));
  };

interface GiftRangePopupBodyProps {
  readonly card: CardDefinition;
  readonly close: () => void;
  readonly open: (key: string) => void;
  readonly initialFilter?: CardPopupFilter;
}

export function GiftRangePopupBody({ open, close, initialFilter }: GiftRangePopupBodyProps) {
  const data = useCampaignsPageData();
  const host = useCampaignsCardHost();
  const [focusedCategory, setFocusedCategory] = useState<string | undefined>(
    initialFilter?.category,
  );

  useEffect(() => {
    setFocusedCategory(initialFilter?.category);
  }, [initialFilter?.category]);

  const face = giftRangeFace(data);
  if (face.state === 'loading') {
    return <SurfaceState state="loading" lines={2} label="Loading Gift range" />;
  }
  if (face.state === 'failed') {
    return (
      <div role="alert">
        <V8Sub>{face.sentence}</V8Sub>
        <button type="button" className={v8Faces.v8Btn} onClick={data.retry}>
          Try again
        </button>
      </div>
    );
  }
  if (face.state === 'empty') return <V8Sub>{face.sentence}</V8Sub>;
  const matched = focusedCategory ? face.levels.filter((l) => l.key === focusedCategory) : [];
  const visibleLevels = matched.length > 0 ? matched : face.levels;
  const rows = visibleLevels.map((l) => [l.label, l.text, usd(l.amount)] as const);
  const btn = `${v8Faces.v8Btn} ${v8Faces.v8BtnSm}`;
  return (
    <V8Col>
      {matched.length > 0 && face.levels.length > 1 ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          <V8Sub>{`Focused on ${matched[0].label}.`}</V8Sub>
          <button
            type="button"
            data-testid="gift-range-popup-reset"
            className={btn}
            onClick={() => setFocusedCategory(undefined)}
          >
            Show all levels
          </button>
        </div>
      ) : null}
      <V8Table tpl="1.4fr 1fr auto" head={['Gift level', 'Pledges', 'Promised']} rows={rows} />
      <V8Sub>{face.line}</V8Sub>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
        <button type="button" className={btn} onClick={() => open('quiet-phase')}>
          Open Quiet phase
        </button>
        {host?.onRecordPledge ? (
          <button
            type="button"
            className={btn}
            onClick={() => {
              close();
              host.onRecordPledge();
            }}
          >
            Record pledge in Donors
          </button>
        ) : null}
      </div>
    </V8Col>
  );
}

/** Opens the campaign blueprint sheet on Phil creation handoff or a linked-program seed. */
export function useCampaignCreationHandoffs(opts: {
  setEditingCampaign: (value: null) => void;
  setSeedCampaign: (value: Record<string, unknown> | null) => void;
  setModalOpen: (open: boolean) => void;
}): void {
  const { setEditingCampaign, setSeedCampaign, setModalOpen } = opts;

  useEffect(() => {
    const openFromPhil = (action: unknown) => {
      if (typeof action !== 'object' || action === null) return;
      const rec = action as Record<string, unknown>;
      if (rec.type !== 'open_creation_flow' || rec.entityKind !== 'campaign') return;
      setEditingCampaign(null);
      setSeedCampaign(
        typeof rec.prefill === 'object' && rec.prefill !== null
          ? (rec.prefill as Record<string, unknown>)
          : null,
      );
      setModalOpen(true);
    };
    const pending = consumePhilUiActionHandoff(
      (action) => action.type === 'open_creation_flow' && action.entityKind === 'campaign',
    );
    if (pending) openFromPhil(pending);
    const onEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ action?: unknown }>).detail;
      openFromPhil(detail?.action);
    };
    window.addEventListener(PHIL_UI_ACTION_EVENT, onEvent);
    return () => window.removeEventListener(PHIL_UI_ACTION_EVENT, onEvent);
  }, [setEditingCampaign, setModalOpen, setSeedCampaign]);

  useEffect(() => {
    try {
      const pid = sessionStorage.getItem(CAMPAIGN_LINKED_PROGRAM_SEED_KEY);
      if (!pid || !/^[0-9a-f-]{36}$/i.test(pid)) return;
      sessionStorage.removeItem(CAMPAIGN_LINKED_PROGRAM_SEED_KEY);
      setSeedCampaign({ program_id: pid });
      setEditingCampaign(null);
      setModalOpen(true);
    } catch {
      /* sessionStorage unavailable */
    }
  }, [setEditingCampaign, setModalOpen, setSeedCampaign]);
}
