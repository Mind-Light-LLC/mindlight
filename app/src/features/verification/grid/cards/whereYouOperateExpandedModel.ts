/**
 * Expanded stencil model (`dossier-split`, wide) for the `where-you-operate` Compliance card.
 * Reads `useCompliancePageData()` and routes registration standing writes through `orgAssertionsApi`.
 */
import { useMemo, useState } from 'react';
import { orgAssertionsApi } from '@api';
import { useAuth } from '@contexts/AuthContext';
import { useProfile } from '@contexts/UserProfileContext';
import type {
  DossierSplitModel,
  ExpandedAction,
  ExpandedActionEvent,
  ExpandedStencilContext,
} from '@features/widgets';
import { currentFacts } from '../data/compliancePageData';
import { useCompliancePageData } from '../data/CompliancePageDataProvider';
import { openComplianceSidePortalDraft } from '../workbench/complianceSidePortalBridge';
import {
  REGISTRATIONS,
  buildRenewalDraft,
  deriveEntries,
  formatChain,
  resolveParty,
  useOptionalWorkspaceData,
} from '../workbench/whereYouOperateStaging';
import { resolveJurisdictionSummary } from './jurisdictionFormat';

function resolveOrgName(nonprofit: Record<string, unknown> | null): string {
  const raw = nonprofit?.name;
  return typeof raw === 'string' && raw.trim().length > 0 ? raw.trim() : 'Your organization';
}

export function useWhereYouOperateExpandedModel(ctx: ExpandedStencilContext): DossierSplitModel {
  const data = useCompliancePageData();
  const ws = useOptionalWorkspaceData();
  const { user } = useAuth() as { user?: unknown };
  const { profile } = useProfile();
  const summaryOnly = ctx.visibility === 'summary';
  const [selectedId, setSelectedId] = useState<string>(
    ctx.initialFilter?.item?.trim() || 'federal',
  );
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const held = useMemo(() => currentFacts(data.orgFacts), [data.orgFacts]);

  if (!data.nonprofit) {
    return {
      listTitle: 'Jurisdictions and registrations',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: 'No organization is open.',
    };
  }

  const resolved = resolveJurisdictionSummary(data.nonprofit);
  const entries = deriveEntries(resolved.hasOverlay, held, {});
  const orgName = resolveOrgName(data.nonprofit);
  const chain = formatChain(data.nonprofit);

  const items = [
    {
      id: 'federal',
      title: resolved.summary.rows[0]?.[0] ?? 'Federal rules',
      sub: summaryOnly ? 'Primary rule pack' : (resolved.summary.rows[0]?.[1] ?? 'Unrecorded'),
      badge: resolved.count > 0 ? 'Active' : 'Unrecorded',
    },
    {
      id: 'state',
      title: resolved.summary.rows[1]?.[0] ?? 'State overlay',
      sub: summaryOnly ? 'Regional rule pack' : (resolved.summary.rows[1]?.[1] ?? 'Unrecorded'),
      badge: resolved.hasOverlay ? 'Active' : 'Unrecorded',
    },
    ...REGISTRATIONS.map(([key, label, authority]) => {
      const entry = entries[key];
      return {
        id: key,
        title: label,
        sub: summaryOnly ? 'State registration' : authority,
        badge: entry?.status ?? 'Pending',
      };
    }),
  ];

  const activeId = items.some((item) => item.id === selectedId)
    ? selectedId
    : (items[0]?.id ?? null);
  const matchedReg = REGISTRATIONS.find(([key]) => key === activeId) ?? null;

  const detailActions: ExpandedAction[] = [];
  if (!summaryOnly && matchedReg && data.canAct) {
    const [regKey, regLabel] = matchedReg;
    const currentStatus = entries[regKey]?.status ?? 'Pending';
    if (currentStatus !== 'Current') {
      detailActions.push({
        id: `mark-current:${regKey}`,
        label: busyKey === regKey ? 'Saving...' : 'Record as Current',
        tone: 'primary',
        disabled: busyKey !== null,
        confirm: {
          prompt: `Record ${regLabel} standing as Current on ${orgName}'s organization record?`,
          confirmLabel: 'Record standing',
        },
      });
    }
  }

  const onAction = async (event: ExpandedActionEvent) => {
    setActionError(null);
    if (event.actionId === 'draft-renewal') {
      const party = resolveParty(orgName, data.nonprofit, data.identity.email, ws, {
        user,
        profile,
      });
      const draft = buildRenewalDraft(
        data.nonprofitId,
        orgName,
        data.nonprofit,
        chain,
        entries,
        party,
        true,
      );
      openComplianceSidePortalDraft(draft, ctx.collapse);
      return;
    }
    if (event.actionId.startsWith('mark-current:') && data.nonprofitId) {
      const regKey = event.actionId.slice('mark-current:'.length);
      const spec = REGISTRATIONS.find(([key]) => key === regKey);
      if (!spec) return;
      const [, , , fieldKey] = spec;
      setBusyKey(regKey);
      try {
        const renewalDate = entries[regKey]?.renewalDate || '';
        const res = await orgAssertionsApi.recordFact({
          nonprofitId: data.nonprofitId,
          entityDomain: 'governance',
          fieldKey,
          valueScalar: renewalDate ? `Current (${renewalDate})` : 'Current',
          valueStructured: { status: 'Current', renewalDate },
          supersessionReason: 'annual_renewal',
        });
        if (res.error) {
          setActionError(res.error.message || 'Could not record registration standing.');
          return;
        }
        data.retry();
        ctx.onDataMutated?.(['where-you-operate', 'obligations']);
      } finally {
        setBusyKey(null);
      }
    }
  };

  const detail = matchedReg
    ? {
        eyebrow: 'State registration',
        title: matchedReg[1],
        subtitle: summaryOnly ? 'Registration standing.' : matchedReg[2],
        pairs: summaryOnly
          ? [{ label: 'Status', value: entries[matchedReg[0]]?.status ?? 'Pending' }]
          : [
              { label: 'Authority', value: matchedReg[2] },
              { label: 'Standing', value: entries[matchedReg[0]]?.status ?? 'Pending' },
              {
                label: 'Renewal date',
                value: entries[matchedReg[0]]?.renewalDate || 'Not scheduled',
              },
            ],
        actions: detailActions,
      }
    : {
        eyebrow: activeId === 'federal' ? 'Primary rule pack' : 'Regional rule pack',
        title:
          activeId === 'federal'
            ? (resolved.summary.rows[0]?.[0] ?? 'Federal rules')
            : (resolved.summary.rows[1]?.[0] ?? 'State overlay'),
        subtitle: summaryOnly ? resolved.summaryLine : resolved.summary.detail,
        pairs: summaryOnly
          ? [
              { label: 'Active packs', value: String(resolved.count) },
              { label: 'Status', value: resolved.summary.pill },
            ]
          : [
              { label: 'Rule pack chain', value: chain },
              {
                label: 'Binding scope',
                value:
                  activeId === 'federal'
                    ? (resolved.summary.rows[0]?.[1] ?? 'Unrecorded')
                    : (resolved.summary.rows[1]?.[1] ?? 'Unrecorded'),
              },
            ],
        actions: [],
      };

  return {
    headline: `${resolved.count} ${resolved.count === 1 ? 'pack' : 'packs'}`,
    statusPill: resolved.summary.pill,
    error: actionError ?? undefined,
    listTitle: 'Jurisdictions and registrations',
    items,
    selectedId: activeId,
    detail,
    headerActions: summaryOnly
      ? []
      : [{ id: 'draft-renewal', label: 'Draft renewal note', tone: 'outline' }],
    handlers: { onSelectItem: setSelectedId, onAction },
    zeroLine: 'No jurisdiction rules on record.',
  };
}
