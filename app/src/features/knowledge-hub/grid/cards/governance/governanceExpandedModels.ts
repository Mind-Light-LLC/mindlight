/**
 * Expanded stencil models for the two Governance Memory cards:
 * Phil wants to save (`action-queue` ledger) and House rules (`creator-studio` wide).
 * Preserves provenance, editable review, and explicit human confirmation before
 * persisting any AI candidate fact.
 */
import { useState } from 'react';
import type {
  ActionQueueModel,
  CreatorStudioModel,
  ExpandedAction,
  ExpandedStencilContext,
} from '@features/widgets';
import { classifyMemoryFacet } from '../../../memories/memoryFacets';
import {
  memoryLearnedAt,
  resolveMemoryActorName,
  resolveMemoryChannel,
  resolveMemoryProvenance,
  sanitizeFactDisplayText,
} from '../../../memories/memoryProvenance';
import type { MemoryEntry } from '../../../types';
import { countText, shortDate } from '../../memoryFaces';
import { useMemoryPageData } from '../../memoryPageData';
import {
  buildMemoryDigestDraft,
  openMemorySidePortalDraft,
} from '../../workbench/memorySidePortalBridge';
import { sanitizeRoutingRuleText } from './governanceFaces';
import {
  CONFIRM_EMPTY_MESSAGE,
  CONFIRM_WHEN,
  HOUSE_RULES_EMPTY_MESSAGE,
  HOUSE_RULES_WHEN,
  formatCapabilityLabel,
  useCandidateMemories,
  useHouseRulesData,
} from './governanceModel';

const FACET_LABELS: Record<string, string> = {
  identity: 'Identity',
  programs: 'Programs',
  impact: 'Impact',
  fundraising: 'Fundraising',
  working: 'House rule',
  general: 'Memory',
};

function clipPrompt(text: string, max = 56): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 3)}...` : clean;
}

function candidateProvenanceLine(
  entry: MemoryEntry,
  team: ReturnType<typeof useMemoryPageData>['team']['value'],
): string {
  const prov = resolveMemoryProvenance(entry);
  const provLabel =
    prov === 'provided'
      ? 'Stated by team'
      : prov === 'inferred'
        ? 'Inferred by Phil'
        : 'Heard in Chats';
  const channel = resolveMemoryChannel(entry).label;
  const actor = resolveMemoryActorName(entry, team);
  const when = shortDate(memoryLearnedAt(entry));
  return [provLabel, channel, actor, when].filter(Boolean).join(' · ');
}

export function useConfirmExpandedModel(ctx: ExpandedStencilContext): ActionQueueModel {
  const pageData = useMemoryPageData();
  const { read, busyId, saveCandidate, skipCandidate } = useCandidateMemories();
  const [lens, setLens] = useState<'all' | 'inferred' | 'provided'>('all');

  if (read.state === 'loading') {
    return {
      loading: true,
      kpis: [],
      rows: [],
      zeroLine: CONFIRM_EMPTY_MESSAGE,
    };
  }
  if (read.state === 'failed') {
    return {
      error: 'Could not load candidate memories right now.',
      kpis: [],
      rows: [],
      zeroLine: CONFIRM_EMPTY_MESSAGE,
    };
  }

  const allCandidates = read.value;
  const inferredCount = allCandidates.filter(
    (e) => resolveMemoryProvenance(e) !== 'provided',
  ).length;
  const providedCount = allCandidates.length - inferredCount;

  const selectedId = ctx.initialFilter?.item?.trim() || null;
  const ordered = selectedId
    ? [
        ...allCandidates.filter((e) => e.id === selectedId),
        ...allCandidates.filter((e) => e.id !== selectedId),
      ]
    : allCandidates;

  const filtered = ordered.filter((entry) => {
    if (lens === 'all') return true;
    const prov = resolveMemoryProvenance(entry);
    return lens === 'provided' ? prov === 'provided' : prov !== 'provided';
  });

  const isSummary = ctx.visibility === 'summary';
  const kpis = [
    { label: 'Waiting review', value: countText(allCandidates.length) },
    { label: 'Phil inferred', value: countText(inferredCount) },
    { label: 'Team stated', value: countText(providedCount) },
  ];

  const rows: ActionQueueModel['rows'] = isSummary
    ? []
    : filtered.map((entry) => {
        const clean = sanitizeFactDisplayText(entry.content) || 'Candidate memory';
        const facetKey = classifyMemoryFacet(entry);
        const chip = FACET_LABELS[facetKey] ?? 'Memory';
        const snippet = clipPrompt(clean, 52);
        const isBusy = busyId === entry.id;
        return {
          id: entry.id,
          primary: clean,
          secondary: candidateProvenanceLine(entry, pageData.team.value),
          chip,
          amount: isBusy ? 'Saving...' : 'Candidate',
          amountSub: 'Needs confirmation',
          actions: [
            {
              id: 'save',
              label: 'Save',
              tone: 'primary',
              disabled: isBusy,
              confirm: {
                prompt: `Save "${snippet}" to organization memory?`,
                confirmLabel: 'Confirm save',
              },
            },
            {
              id: 'edit-review',
              label: 'Review & edit',
              tone: 'outline',
              disabled: isBusy,
            },
            {
              id: 'skip',
              label: 'Skip',
              tone: 'quiet',
              disabled: isBusy,
              confirm: {
                prompt: `Skip "${snippet}" so Phil forgets it?`,
                confirmLabel: 'Confirm skip',
              },
            },
          ],
        };
      });

  return {
    headline: `${countText(allCandidates.length)} waiting`,
    statusPill: CONFIRM_WHEN,
    lens: {
      activeId: lens,
      chips: [
        { id: 'all', label: 'All waiting' },
        { id: 'inferred', label: 'Phil inferred' },
        { id: 'provided', label: 'Team stated' },
      ],
    },
    headerActions:
      allCandidates.length > 0 && !isSummary
        ? [{ id: 'open-digest', label: 'Open review digest', tone: 'outline' }]
        : undefined,
    kpis,
    rows,
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (
          groupId === 'lens' &&
          (chipId === 'all' || chipId === 'inferred' || chipId === 'provided')
        ) {
          setLens(chipId);
        }
      },
      onAction: async ({ actionId, itemId }) => {
        if (actionId === 'save' && itemId) {
          await saveCandidate(itemId);
          ctx.onDataMutated?.(['confirm']);
        } else if (actionId === 'skip' && itemId) {
          await skipCandidate(itemId);
          ctx.onDataMutated?.(['confirm']);
        } else if (actionId === 'edit-review' || actionId === 'open-digest') {
          const entry = itemId ? allCandidates.find((c) => c.id === itemId) : undefined;
          const orgName =
            typeof pageData.org.value?.name === 'string' ? pageData.org.value.name : undefined;
          const draft = buildMemoryDigestDraft({
            candidates: entry ? [entry] : allCandidates,
            savedFacts: [],
            orgName,
          });
          openMemorySidePortalDraft(draft, ctx.collapse);
        }
      },
    },
    zeroLine: isSummary
      ? 'Summary view hides candidate memory text. Full access is required to review.'
      : CONFIRM_EMPTY_MESSAGE,
  };
}

export function useHouseRulesExpandedModel(ctx: ExpandedStencilContext): CreatorStudioModel {
  const pageData = useMemoryPageData();
  const {
    read,
    workingRules,
    routingRules,
    canManage,
    busyId,
    forgetRule,
    pausedIds,
    toggleRuleActive,
  } = useHouseRulesData();
  const [selectedRuleId, setSelectedRuleId] = useState<string | null>(null);

  if (read.state === 'loading') {
    return {
      loading: true,
      fields: [],
      preview: {
        tag: 'House rules',
        title: 'Loading rules',
        subtitle: HOUSE_RULES_WHEN,
        facts: [],
      },
      actions: [],
      zeroLine: HOUSE_RULES_EMPTY_MESSAGE,
    };
  }
  if (read.state === 'failed') {
    return {
      error: 'Could not load house rules right now.',
      fields: [],
      preview: {
        tag: 'House rules',
        title: 'Unavailable',
        subtitle: 'Could not load house rules.',
        facts: [],
      },
      actions: [],
      zeroLine: HOUSE_RULES_EMPTY_MESSAGE,
    };
  }

  const totalRules = workingRules.length + routingRules.length;
  const isSummary = ctx.visibility === 'summary';
  const activeEntry = workingRules.find((r) => r.id === selectedRuleId) ?? workingRules[0] ?? null;
  const isPaused = activeEntry ? pausedIds.has(activeEntry.id) : false;
  const isBusy = activeEntry ? busyId === activeEntry.id : false;

  const fields: CreatorStudioModel['fields'] =
    totalRules === 0
      ? []
      : isSummary
        ? [
            {
              id: 'scope',
              label: 'Summary',
              activeId: 'totals',
              options: [{ id: 'totals', label: `${countText(totalRules)} rules` }],
            },
          ]
        : [
            ...(workingRules.length > 0
              ? [
                  {
                    id: 'rule',
                    label: 'House rules',
                    activeId: activeEntry?.id ?? '',
                    options: workingRules.slice(0, 6).map((r, idx) => ({
                      id: r.id,
                      label: clipPrompt(r.content?.trim() || `Rule ${idx + 1}`, 18),
                    })),
                  },
                  {
                    id: 'state',
                    label: 'Rule status',
                    activeId: isPaused ? 'paused' : 'active',
                    options: [
                      { id: 'active', label: 'Active' },
                      { id: 'paused', label: 'Paused' },
                    ],
                  },
                ]
              : [
                  {
                    id: 'routing',
                    label: 'Team routing',
                    activeId: routingRules[0]?.key ?? 'routing',
                    options: routingRules.slice(0, 6).map((r) => ({
                      id: r.key,
                      label: formatCapabilityLabel(r.key),
                    })),
                  },
                ]),
          ];

  const routingFacts = isSummary
    ? [
        { label: 'Working rules', value: countText(workingRules.length) },
        { label: 'Routing rules', value: countText(routingRules.length) },
      ]
    : routingRules.slice(0, 4).map((r) => ({
        label: formatCapabilityLabel(r.key),
        value: sanitizeRoutingRuleText(r.text, r.key),
      }));

  const actions: ExpandedAction[] = [];
  if (!isSummary && canManage && activeEntry) {
    actions.push({
      id: 'toggle-active',
      label: isPaused ? 'Resume rule' : 'Pause rule',
      tone: 'primary',
      disabled: isBusy,
    });
    actions.push({
      id: 'forget-rule',
      label: 'Forget rule',
      tone: 'outline',
      disabled: isBusy,
      confirm: {
        prompt: 'Forget this house rule so Phil stops following it?',
        confirmLabel: 'Confirm forget',
      },
    });
  }
  actions.push({ id: 'open-team', label: 'Edit in Team', tone: 'quiet' });

  return {
    headline: totalRules > 0 ? `${countText(totalRules)} rules` : undefined,
    statusPill: activeEntry ? (isPaused ? 'Paused' : 'Active') : undefined,
    fields,
    preview: {
      tag: isSummary
        ? 'Summary'
        : activeEntry
          ? isPaused
            ? 'Paused rule'
            : 'Active rule'
          : 'Team routing',
      title: isSummary
        ? `${countText(totalRules)} house rules on record`
        : activeEntry
          ? activeEntry.content?.trim() || 'House rule'
          : 'Team routing rules',
      subtitle: isSummary ? 'Summary view hides individual rule wording.' : HOUSE_RULES_WHEN,
      facts:
        routingFacts.length > 0 ? routingFacts : [{ label: 'Source', value: HOUSE_RULES_WHEN }],
    },
    actions,
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (groupId === 'rule') {
          setSelectedRuleId(chipId);
        } else if (groupId === 'state' && canManage && activeEntry) {
          const wantPaused = chipId === 'paused';
          if (wantPaused !== isPaused) {
            void toggleRuleActive(activeEntry);
          }
        }
      },
      onAction: async ({ actionId }) => {
        if (actionId === 'toggle-active' && canManage && activeEntry) {
          await toggleRuleActive(activeEntry);
          ctx.onDataMutated?.(['rules']);
        } else if (actionId === 'forget-rule' && canManage && activeEntry) {
          await forgetRule(activeEntry.id);
          ctx.onDataMutated?.(['rules']);
        } else if (actionId === 'open-team') {
          pageData.edit('team');
          ctx.collapse();
        }
      },
    },
    zeroLine: HOUSE_RULES_EMPTY_MESSAGE,
  };
}
