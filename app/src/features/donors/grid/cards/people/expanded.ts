/**
 * Expanded stencil model hooks for the People group (`directory` dossier-split,
 * `commitments` graph-explorer gantt, `segments` creator-studio, `new-donors`
 * action-queue). All four sit in `donor-detail` and honor summary visibility.
 */
import { useCallback, useMemo, useState } from 'react';
import { clampStencilText, compactSlotMoney, v8Usd } from '@features/widgets';
import type {
  DossierSplitModel,
  ExpandedActionEvent,
  ExpandedChipEvent,
  ExpandedStencilContext,
  GanttLaneDatum,
  GraphExplorerModel,
} from '@features/widgets';
import {
  buildDonorLiveDraftPayload,
  pushDraftToSidePortal,
} from '../../../donor-attention/donorSidePortalBridge';
import { useDonorHouseholds } from '../../../donor-households/useDonorHouseholds';
import {
  formatDay,
  isClosedPledge,
  pledgeHealth,
  pledgeHealthLabel,
  pledgeProgress,
  todayIso,
} from '../../../donor-pledges/pledgeModel';
import { useDonorCardData } from '../../data/DonorCardData';
import { useDonorPeople, useDonorsPage } from '../../data/cardHost';

type DirectoryLens = 'all' | 'major' | 'recent' | 'lapsing';
const MAX_DIRECTORY_ITEMS = 50;
const MAX_GANTT_LANES = 10;

export function useDirectoryExpanded(ctx: ExpandedStencilContext): DossierSplitModel {
  const { people } = useDonorPeople();
  const { nonprofitId, orgName } = useDonorCardData();
  const { importGiving } = useDonorsPage();
  const [lens, setLens] = useState<DirectoryLens>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const households = useDonorHouseholds(nonprofitId, ctx.visibility === 'full');

  const lapsingIds = useMemo(
    () => new Set(people.lapsing.map((d) => String(d.id))),
    [people.lapsing],
  );
  const newIds = useMemo(
    () => new Set(people.newDonors.map((d) => String(d.id))),
    [people.newDonors],
  );

  const filtered = useMemo(() => {
    const base = [...people.donors].sort((a, b) => (b.totalGiven ?? 0) - (a.totalGiven ?? 0));
    if (lens === 'major') return base.filter((d) => (d.totalGiven ?? 0) >= 1000);
    if (lens === 'recent') return base.filter((d) => newIds.has(String(d.id)));
    if (lens === 'lapsing') return base.filter((d) => lapsingIds.has(String(d.id)));
    return base;
  }, [lapsingIds, lens, newIds, people.donors]);

  const activeDonor = useMemo(
    () => filtered.find((d) => String(d.id) === selectedId) ?? filtered[0] ?? null,
    [filtered, selectedId],
  );

  const onSelectChip = useCallback((ev: ExpandedChipEvent) => {
    if (ev.groupId !== 'lens') return;
    if (
      ev.chipId === 'all' ||
      ev.chipId === 'major' ||
      ev.chipId === 'recent' ||
      ev.chipId === 'lapsing'
    ) {
      setLens(ev.chipId);
      setSelectedId(null);
    }
  }, []);

  const onAction = useCallback(
    (ev: ExpandedActionEvent) => {
      if (ev.actionId === 'import-csv') {
        importGiving?.();
        return;
      }
      if (!activeDonor) return;
      if (ev.actionId === 'draft-note' || ev.actionId === 'call-brief') {
        const payload = buildDonorLiveDraftPayload({
          donor: activeDonor,
          orgName,
          mode: ev.actionId === 'call-brief' ? 'brief' : 'note',
          stewardshipKind: 'check_in',
        });
        pushDraftToSidePortal(payload, { openPortal: true, closeModal: true });
        ctx.collapse();
      }
    },
    [activeDonor, ctx, importGiving, orgName],
  );

  const isSummary = ctx.visibility === 'summary';
  const items = isSummary
    ? []
    : filtered.slice(0, MAX_DIRECTORY_ITEMS).map((d) => {
        const emailText = typeof d.email === 'string' ? d.email.trim() : '';
        return {
          id: String(d.id),
          title: clampStencilText(d.name?.trim() || 'Anonymous', 'rowTitle'),
          sub: clampStencilText(
            emailText || `${d.giftCount ?? 0} ${(d.giftCount ?? 0) === 1 ? 'gift' : 'gifts'}`,
            'rowTitle',
          ),
          badge: compactSlotMoney(d.totalGiven ?? 0, 'pill'),
        };
      });

  const activeEmail =
    activeDonor && typeof activeDonor.email === 'string' ? activeDonor.email.trim() : '';

  const detail: DossierSplitModel['detail'] =
    isSummary || !activeDonor
      ? null
      : {
          eyebrow: (activeDonor.totalGiven ?? 0) >= 1000 ? 'Major donor' : 'Donor record',
          title: clampStencilText(activeDonor.name?.trim() || 'Anonymous', 'rowTitle'),
          subtitle: clampStencilText(activeEmail || 'No email on file', 'calloutNote'),
          pairs: [
            { label: 'Lifetime giving', value: v8Usd(activeDonor.totalGiven ?? 0) },
            { label: 'Recorded gifts', value: String(activeDonor.giftCount ?? 0) },
            {
              label: 'Last gift',
              value: activeDonor.lastGift ? formatDay(activeDonor.lastGift) : 'None',
            },
            {
              label: 'Households',
              value:
                households.households.length > 0
                  ? `${households.households.length} tracked`
                  : 'Individual',
            },
          ],
          actions: [
            { id: 'draft-note', label: 'Draft note', tone: 'primary' },
            { id: 'call-brief', label: 'Call brief', tone: 'outline' },
          ],
        };

  return {
    headline: `${people.donors.length.toLocaleString('en-US')} donors`,
    statusPill: people.contactsTruncated ? 'Showing top contacts' : `${filtered.length} shown`,
    lens: {
      activeId: lens,
      chips: [
        { id: 'all', label: `All (${people.donors.length})` },
        { id: 'major', label: 'Major ($1K+)' },
        { id: 'recent', label: `New (${people.newDonors.length})` },
        { id: 'lapsing', label: `Quiet (${people.lapsing.length})` },
      ],
    },
    headerActions: importGiving ? [{ id: 'import-csv', label: 'Import CSV', tone: 'outline' }] : [],
    handlers: { onSelectChip, onSelectItem: setSelectedId, onAction },
    loading: people.loading && people.donors.length === 0,
    error: people.error ?? undefined,
    listTitle: 'Donor directory',
    items,
    selectedId: activeDonor ? String(activeDonor.id) : null,
    detail,
    zeroLine: isSummary
      ? `${people.donors.length} donors on record. Individual names and contact details are hidden in summary view.`
      : 'No donors match this filter yet.',
  };
}

export function useCommitmentsExpanded(ctx: ExpandedStencilContext): GraphExplorerModel {
  const { pledges, asOf } = useDonorCardData();
  const [lens, setLens] = useState<'active' | 'overdue'>('active');
  const today = todayIso(asOf);

  const visible = useMemo(() => {
    const active = pledges.items.filter((p) => {
      const h = pledgeHealth(p, p.installments, today);
      if (lens === 'overdue') return h === 'overdue' || h === 'dueSoon';
      return h !== 'closed';
    });
    return active.slice(0, MAX_GANTT_LANES);
  }, [lens, pledges.items, today]);

  const lanes = useMemo<GanttLaneDatum[]>(
    () =>
      visible.map((pledge, idx) => {
        const health = pledgeHealth(pledge, pledge.installments, today);
        const pct = Math.max(8, Math.min(100, Math.round(pledgeProgress(pledge) * 100)));
        const label =
          ctx.visibility === 'summary'
            ? `Pledge #${idx + 1}`
            : clampStencilText(pledge.donor_name || 'Donor pledge', 'rowTitle');
        return {
          id: pledge.id,
          label,
          sublabel: pledgeHealthLabel(health, pledge.status),
          startPct: 0,
          widthPct: pct,
          tone: health === 'overdue' ? 's4' : health === 'complete' ? 's2' : 's1',
          amountLabel: compactSlotMoney(Number(pledge.total_amount) || 0, 'pill'),
          warn: health === 'overdue',
        };
      }),
    [ctx.visibility, today, visible],
  );

  const onSelectChip = useCallback((ev: ExpandedChipEvent) => {
    if (ev.groupId !== 'lens') return;
    if (ev.chipId === 'active' || ev.chipId === 'overdue') setLens(ev.chipId);
  }, []);

  const onAction = useCallback(
    (ev: ExpandedActionEvent) => {
      if (ev.actionId === 'open-schedules') ctx.open('pledge-schedules');
    },
    [ctx],
  );

  const activeCount = useMemo(
    () => pledges.items.filter((p) => !isClosedPledge(p)).length,
    [pledges.items],
  );
  const outstanding = Math.max(0, pledges.totals.committed - pledges.totals.received);

  return {
    headline: v8Usd(pledges.totals.committed),
    statusPill: pledges.overdue > 0 ? `${pledges.overdue} overdue` : `${activeCount} active`,
    lens: {
      activeId: lens,
      chips: [
        { id: 'active', label: `Active (${activeCount})` },
        { id: 'overdue', label: `Due / overdue (${pledges.overdue + pledges.dueSoon})` },
      ],
    },
    headerActions: [{ id: 'open-schedules', label: 'Pledge schedules', tone: 'outline' }],
    handlers: { onSelectChip, onAction },
    loading: pledges.loading && pledges.items.length === 0,
    error: pledges.error ?? undefined,
    graph:
      lanes.length > 0
        ? { kind: 'gantt', lanes, axis: ['0% received', '50%', '100% fulfilled'] }
        : null,
    callout: {
      eyebrow: 'Outstanding balance',
      value: v8Usd(outstanding),
      note: clampStencilText(
        pledges.nextDue
          ? `Next installment of ${compactSlotMoney(pledges.nextDue.amount, 'pill')} due ${formatDay(pledges.nextDue.dueDate)}.`
          : 'No upcoming unpaid installments scheduled.',
        'calloutNote',
      ),
    },
    metrics: [
      { label: 'Committed', value: compactSlotMoney(pledges.totals.committed, 'pill') },
      { label: 'Received', value: compactSlotMoney(pledges.totals.received, 'pill') },
      { label: 'Overdue', value: pledges.overdue.toLocaleString('en-US') },
    ],
    zeroLine: 'No active donor pledges recorded yet.',
  };
}

export { useSegmentsExpanded, useNewDonorsExpanded } from './expandedCohorts';
