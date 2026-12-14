/**
 * Expanded stencil models for Who we are (`dossier-split`) and Yearly numbers (`graph-explorer`).
 */
import { useState } from 'react';
import {
  compactSlotMoney,
  type DossierSplitModel,
  type ExpandedStencilContext,
  type GraphExplorerModel,
} from '@features/widgets';
import { formatEin, formatPlace, formatUsd } from '../../../body-of-knowledge/orgProfile';
import { countText, whoFace, yearlyFace, type MemoryOrgRow } from '../../memoryFaces';
import { useMemoryPageData } from '../../memoryPageData';
import {
  buildModuleAskPhilDraft,
  openMemorySidePortalDraft,
} from '../../workbench/memorySidePortalBridge';

const PROFILE_EDIT_TAB = 'settings:org-profile';

function numericValue(value: number | string | null | undefined): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Number(value.replace(/[^0-9.-]/g, ''));
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

export function useWhoExpandedModel(ctx: ExpandedStencilContext): DossierSplitModel {
  const data = useMemoryPageData();
  const face = whoFace(data.org.value, data.now);
  const org: MemoryOrgRow | null = data.org.value;

  const sections = [
    { id: 'mission', label: 'Mission', value: face?.headline ?? null },
    { id: 'ein', label: 'EIN', value: org ? formatEin(org.ein) : null },
    {
      id: 'founded',
      label: 'Founded',
      value: org?.founded_year != null ? String(org.founded_year).trim() || null : null,
    },
    { id: 'address', label: 'Address', value: org ? formatPlace(org) : null },
    {
      id: 'category',
      label: 'Category',
      value: typeof org?.category === 'string' && org.category.trim() ? org.category.trim() : null,
    },
  ];

  const [selectedId, setSelectedId] = useState<string>(ctx.initialFilter?.item || 'mission');
  const filledCount = sections.filter((s) => s.value !== null).length;

  if (data.org.state === 'loading') {
    return {
      loading: true,
      listTitle: 'Organization profile',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: 'Your mission, EIN and address are not on record yet.',
    };
  }
  if (data.org.state === 'failed') {
    return {
      error: 'Could not load your organization profile right now.',
      listTitle: 'Organization profile',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: 'Your mission, EIN and address are not on record yet.',
    };
  }

  const isSummary = ctx.visibility === 'summary';
  const items = face
    ? sections.map((s) => ({
        id: s.id,
        title: s.label,
        sub: isSummary
          ? s.value
            ? 'Recorded on profile'
            : 'Missing'
          : (s.value ?? 'Not recorded yet'),
        badge: s.value ? 'Recorded' : 'Missing',
      }))
    : [];

  const active = sections.find((s) => s.id === selectedId) ?? sections[0] ?? null;

  return {
    headline: `${filledCount} of ${sections.length}`,
    statusPill: face?.chip ?? (filledCount === sections.length ? 'Complete' : 'Needs details'),
    headerActions: [{ id: 'edit-profile', label: 'Edit profile', tone: 'primary' }],
    listTitle: 'Identity record',
    items,
    selectedId: active?.id ?? null,
    detail:
      face && active
        ? {
            eyebrow: 'Organization profile',
            title: active.label,
            subtitle: isSummary
              ? 'Summary view hides organization profile details.'
              : (active.value ?? 'Not recorded yet.'),
            pairs: [
              { label: 'Status', value: active.value ? 'On record' : 'Missing' },
              { label: 'Source', value: face.when },
            ],
            actions: [
              { id: 'edit-profile', label: 'Edit in Profile', tone: 'primary' },
              { id: 'ask-phil', label: 'Ask Phil to review', tone: 'outline' },
            ],
          }
        : null,
    handlers: {
      onSelectItem: setSelectedId,
      onAction: ({ actionId }) => {
        if (actionId === 'edit-profile') {
          data.edit(PROFILE_EDIT_TAB);
          ctx.collapse();
        } else if (actionId === 'ask-phil') {
          const draft = buildModuleAskPhilDraft({
            cardKey: 'who',
            cardTitle: 'Who we are',
            org: data.org.value,
            programs: data.programs.value,
            team: data.team.value,
            now: data.now,
          });
          openMemorySidePortalDraft(draft, ctx.collapse);
        }
      },
    },
    zeroLine: 'Your mission, EIN and address are not on record yet.',
  };
}

export function useYearlyExpandedModel(ctx: ExpandedStencilContext): GraphExplorerModel {
  const data = useMemoryPageData();
  const [lens, setLens] = useState<'all' | 'financial'>('all');
  const face = yearlyFace(data.org.value, data.now);
  const org = data.org.value;

  if (data.org.state === 'loading') {
    return {
      loading: true,
      graph: null,
      callout: { eyebrow: 'Yearly numbers', value: '$0', note: 'Loading organization figures.' },
      metrics: [],
      zeroLine: 'Revenue, expenses and people served are not on record yet.',
    };
  }
  if (data.org.state === 'failed') {
    return {
      error: 'Could not load yearly numbers right now.',
      graph: null,
      callout: { eyebrow: 'Yearly numbers', value: '$0', note: 'Could not load figures.' },
      metrics: [],
      zeroLine: 'Revenue, expenses and people served are not on record yet.',
    };
  }

  const revenue = numericValue(org?.annual_revenue ?? org?.revenue);
  const expenses = numericValue(org?.annual_expenses ?? org?.expenses);
  const people = numericValue(org?.people_served_annually);
  const hasFinancial = revenue > 0 || expenses > 0;

  const cols: number[][] = [];
  const ax: string[] = [];
  if (lens === 'financial' || hasFinancial) {
    if (revenue > 0) {
      cols.push([Math.round(revenue / 1000), 0]);
      ax.push('Revenue ($K)');
    }
    if (expenses > 0) {
      cols.push([0, Math.round(expenses / 1000)]);
      ax.push('Expenses ($K)');
    }
  }
  if (lens === 'all' && people > 0 && cols.length === 0) {
    cols.push([people]);
    ax.push('People served');
  }

  const lead = face?.figures[0];
  const revDisplay = formatUsd(revenue) ?? '$0';
  const expDisplay = formatUsd(expenses) ?? '$0';

  return {
    headline: lead ? lead.value : undefined,
    statusPill: face?.chip ?? (face?.year ? `FY ${face.year}` : undefined),
    lens: {
      activeId: lens,
      chips: [
        { id: 'all', label: 'All figures' },
        { id: 'financial', label: 'Revenue & expenses' },
      ],
    },
    headerActions: [{ id: 'edit-profile', label: 'Edit profile', tone: 'primary' }],
    graph:
      face && cols.length > 0
        ? {
            kind: 'bars',
            data: {
              cols,
              slots: Math.max(cols.length, 2),
              ax,
              channels:
                lens === 'all' && !hasFinancial ? ['People served'] : ['Revenue', 'Expenses'],
            },
            channels: lens === 'all' && !hasFinancial ? ['People served'] : ['Revenue', 'Expenses'],
          }
        : null,
    callout: {
      eyebrow: face?.year ? `Fiscal year ${face.year}` : 'Organization profile',
      value: revenue > 0 ? compactSlotMoney(revenue, 'pill') : (lead?.value ?? '$0'),
      note:
        face?.when ??
        'One value per figure is on record today. Earlier years appear once each year is kept.',
    },
    metrics: face
      ? [
          { label: 'Revenue', value: revDisplay },
          { label: 'Expenses', value: expDisplay },
          { label: 'People served', value: countText(people) },
        ]
      : [],
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (groupId === 'lens' && (chipId === 'all' || chipId === 'financial')) {
          setLens(chipId);
        }
      },
      onAction: ({ actionId }) => {
        if (actionId === 'edit-profile') {
          data.edit(PROFILE_EDIT_TAB);
          ctx.collapse();
        }
      },
    },
    zeroLine: 'Revenue, expenses and people served are not on record yet.',
  };
}
