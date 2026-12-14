/**
 * Expanded stencil model hooks for People cohort cards (`segments` creator-studio and
 * `new-donors` action-queue).
 */
import { useCallback, useMemo, useState } from 'react';
import { clampStencilText, compactSlotMoney } from '@features/widgets';
import type {
  ActionQueueModel,
  CreatorStudioModel,
  ExpandedAction,
  ExpandedActionEvent,
  ExpandedChipEvent,
  ExpandedStencilContext,
} from '@features/widgets';
import {
  buildDonorLiveDraftPayload,
  pushDraftToSidePortal,
} from '../../../donor-attention/donorSidePortalBridge';
import { formatDay } from '../../../donor-pledges/pledgeModel';
import { useDonorSegments } from '../../../donor-segment-builder/useDonorSegments';
import { useFiscalYearStartMonth } from '../../../donor-segment-builder/useFiscalYearStartMonth';
import { useDonorCardData } from '../../data/DonorCardData';
import { useDonorPeople } from '../../data/cardHost';

const MAX_NEW_DONOR_ROWS = 40;
const MAX_SEGMENT_CHIPS = 8;
const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function useSegmentsExpanded(ctx: ExpandedStencilContext): CreatorStudioModel {
  const { nonprofitId, giving } = useDonorCardData();
  const { savedSegments, deleteSegment } = useDonorSegments(nonprofitId);
  const fyStart = useFiscalYearStartMonth(nonprofitId);
  const [selectedId, setSelectedId] = useState<string>('builtin:all');

  const builtIn = useMemo(
    () => [
      {
        id: 'builtin:all',
        name: 'All donors',
        count: giving.set.donors.length,
        desc: 'Every donor with at least one completed gift.',
      },
      {
        id: 'builtin:lybunt',
        name: `LYBUNT (${giving.year - 1})`,
        count: giving.lybunt.length,
        desc: `Gave in ${giving.year - 1} and have not yet given in ${giving.year}.`,
      },
      {
        id: 'builtin:major',
        name: 'Major ($1,000+)',
        count: giving.set.donors.filter((d) => d.lifetimeTotal >= 1000).length,
        desc: 'Donors with $1,000 or more in lifetime recorded giving.',
      },
    ],
    [giving.lybunt.length, giving.set.donors, giving.year],
  );

  const selectedSaved = savedSegments.find((s) => s.id === selectedId) ?? null;
  const selectedBuiltIn = builtIn.find((b) => b.id === selectedId) ?? builtIn[0];

  const onSelectChip = useCallback((ev: ExpandedChipEvent) => {
    if (ev.groupId === 'preset' || ev.groupId === 'saved') setSelectedId(ev.chipId);
  }, []);

  const onAction = useCallback(
    (ev: ExpandedActionEvent) => {
      if (ev.actionId === 'open-directory') {
        ctx.open('directory');
      } else if (ev.actionId === 'delete-segment' && selectedSaved) {
        deleteSegment(selectedSaved.id);
        setSelectedId('builtin:all');
        ctx.onDataMutated?.(['segments']);
      }
    },
    [ctx, deleteSegment, selectedSaved],
  );

  const fields: Array<CreatorStudioModel['fields'][number]> = [
    {
      id: 'preset',
      label: 'Standard cohorts',
      options: builtIn.map((b) => ({ id: b.id, label: clampStencilText(b.name, 'chip') })),
      activeId: selectedSaved ? '' : selectedBuiltIn.id,
    },
  ];
  if (savedSegments.length > 0) {
    fields.push({
      id: 'saved',
      label: 'Saved segments',
      options: savedSegments.slice(0, MAX_SEGMENT_CHIPS).map((s) => ({
        id: s.id,
        label: clampStencilText(s.name, 'chip'),
      })),
      activeId: selectedSaved?.id ?? '',
    });
  }

  const actions: ExpandedAction[] = [
    { id: 'open-directory', label: 'Open in directory', tone: 'primary' },
  ];
  if (selectedSaved && !ctx.readOnlyActor) {
    actions.push({
      id: 'delete-segment',
      label: 'Delete segment',
      tone: 'outline',
      confirm: {
        prompt: `Delete saved segment "${selectedSaved.name}"?`,
        confirmLabel: 'Delete segment',
      },
    });
  }

  const fyLabel = MONTH_NAMES[(fyStart - 1 + 12) % 12] ?? 'Jan';

  return {
    headline: `${savedSegments.length} saved`,
    statusPill: `FY starts ${fyLabel}`,
    handlers: { onSelectChip, onAction },
    fields,
    preview: selectedSaved
      ? {
          tag: 'Saved segment',
          title: clampStencilText(selectedSaved.name, 'rowTitle'),
          subtitle: `Saved donor cohort with ${selectedSaved.count} matching donors.`,
          facts: [
            { label: 'Matching donors', value: selectedSaved.count.toLocaleString('en-US') },
            { label: 'Fiscal year', value: `Starts ${fyLabel}` },
          ],
        }
      : {
          tag: 'Built-in cohort',
          title: selectedBuiltIn.name,
          subtitle: selectedBuiltIn.desc,
          facts: [
            { label: 'Matching donors', value: selectedBuiltIn.count.toLocaleString('en-US') },
            { label: 'Saved segments', value: String(savedSegments.length) },
            { label: 'Fiscal year', value: `Starts ${fyLabel}` },
          ],
        },
    actions,
    zeroLine: 'Import giving history to build donor segments.',
  };
}

export function useNewDonorsExpanded(ctx: ExpandedStencilContext): ActionQueueModel {
  const { people } = useDonorPeople();
  const { orgName } = useDonorCardData();
  const newcomers = people.newDonors;

  const onAction = useCallback(
    (ev: ExpandedActionEvent) => {
      if (ev.actionId !== 'draft-welcome' || !ev.itemId) return;
      const donor = newcomers.find((d) => String(d.id) === ev.itemId);
      if (!donor) return;
      const payload = buildDonorLiveDraftPayload({
        donor,
        orgName,
        mode: 'note',
        stewardshipKind: 'welcome',
      });
      pushDraftToSidePortal(payload, { openPortal: true, closeModal: true });
      ctx.collapse();
    },
    [ctx, newcomers, orgName],
  );

  const totalGiven = newcomers.reduce((sum, d) => sum + (d.totalGiven ?? 0), 0);
  const rows =
    ctx.visibility === 'summary'
      ? []
      : newcomers.slice(0, MAX_NEW_DONOR_ROWS).map((donor) => ({
          id: String(donor.id),
          primary: clampStencilText(donor.name?.trim() || 'Anonymous', 'rowTitle'),
          secondary: clampStencilText(
            donor.firstGift
              ? `First gift ${formatDay(donor.firstGift)}`
              : 'First gift in last 45 days',
            'rowTitle',
          ),
          chip: 'New donor',
          amount: compactSlotMoney(donor.totalGiven ?? 0, 'pill'),
          actions: [{ id: 'draft-welcome', label: 'Draft welcome', tone: 'primary' as const }],
        }));

  return {
    headline: `${newcomers.length.toLocaleString('en-US')} new`,
    statusPill: 'Last 45 days',
    handlers: { onAction },
    loading: people.loading && people.donors.length === 0,
    error: people.error ?? undefined,
    kpis: [
      { label: 'New donors', value: newcomers.length.toLocaleString('en-US') },
      { label: 'First-time total', value: compactSlotMoney(totalGiven, 'pill') },
    ],
    rows,
    zeroLine:
      ctx.visibility === 'summary'
        ? `${newcomers.length} first-time donors in the last 45 days. Names are hidden in summary view.`
        : 'No first-time donors recorded in the last 45 days.',
  };
}
