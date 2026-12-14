/**
 * Expanded stencil model (`dossier-split`, wide) for the `organization` Compliance card.
 * Reads `useCompliancePageData()` and routes fact confirmations through `orgAssertionsApi`.
 */
import { useState } from 'react';
import { orgAssertionsApi } from '@api';
import type {
  DossierSplitModel,
  ExpandedAction,
  ExpandedActionEvent,
  ExpandedStencilContext,
} from '@features/widgets';
import { useCompliancePageData } from '../data/CompliancePageDataProvider';
import {
  NOT_RECORDED,
  organizationFace,
  plainFactValue,
  type OrganizationFactKey,
} from './organizationFace';
import { useComplianceCardDoors } from './postureCards';

export const SETTINGS_ORG_PROFILE_TAB = 'settings:org-profile';

const ORG_FACT_FIELD_KEYS: Record<OrganizationFactKey, string> = {
  'legal-form': 'identity.legal_form',
  'tax-status': 'identity.tax_status@US',
  'state-exemption': 'identity.tax_status@US-CA',
  sector: 'identity.icnpo_sector',
  founded: 'identity.inception',
};

export function useOrganizationExpandedModel(ctx: ExpandedStencilContext): DossierSplitModel {
  const data = useCompliancePageData();
  const face = organizationFace(data);
  const doors = useComplianceCardDoors();
  const summaryOnly = ctx.visibility === 'summary';
  const [selectedId, setSelectedId] = useState<string>(
    ctx.initialFilter?.item?.trim() || 'legal-form',
  );
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  if (face.state === 'loading') {
    return {
      loading: true,
      listTitle: 'Organization facts',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: 'Loading organization record.',
    };
  }
  if (face.state === 'failed') {
    return {
      error: face.sentence,
      listTitle: 'Organization facts',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: 'Organization record unavailable.',
    };
  }
  if (face.state !== 'ready') {
    return {
      listTitle: 'Organization facts',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: 'Turn on the organization record model to view recorded facts.',
    };
  }

  const items = face.facts.map((entry) => ({
    id: entry.key,
    title: entry.label,
    sub: summaryOnly
      ? entry.recorded
        ? 'Recorded'
        : 'Not recorded'
      : plainFactValue(entry.value, entry.key),
    badge: entry.needsConfirmation ? 'Confirm' : entry.recorded ? 'Recorded' : 'Missing',
  }));
  const activeId = items.some((i) => i.id === selectedId) ? selectedId : (items[0]?.id ?? null);
  const activeFact = face.facts.find((f) => f.key === activeId) ?? null;

  const detailActions: ExpandedAction[] = [];
  if (!summaryOnly && activeFact) {
    if (activeFact.needsConfirmation && activeFact.value !== NOT_RECORDED && data.canAct) {
      detailActions.push({
        id: 'confirm-fact',
        label: busy ? 'Saving...' : 'Confirm fact',
        tone: 'primary',
        disabled: busy,
        confirm: {
          prompt: `Confirm "${plainFactValue(activeFact.value, activeFact.key)}" as ${activeFact.label} on the organization record?`,
          confirmLabel: 'Confirm fact',
        },
      });
    }
    detailActions.push({
      id: 'open-org-profile',
      label: 'Open org profile',
      tone: 'outline',
    });
  }

  const onAction = async (event: ExpandedActionEvent) => {
    setActionError(null);
    if (event.actionId === 'open-org-profile') {
      ctx.collapse();
      doors.onOpenSurface(SETTINGS_ORG_PROFILE_TAB);
      return;
    }
    if (event.actionId === 'confirm-fact' && activeFact && data.nonprofitId) {
      setBusy(true);
      try {
        const res = await orgAssertionsApi.recordFact({
          nonprofitId: data.nonprofitId,
          entityDomain: 'identity',
          fieldKey: ORG_FACT_FIELD_KEYS[activeFact.key],
          valueScalar: activeFact.value,
          supersessionReason: 'human_correction',
        });
        if (res.error) {
          setActionError(res.error.message || 'Could not save organization fact.');
          return;
        }
        data.retry();
        ctx.onDataMutated?.(['organization']);
      } finally {
        setBusy(false);
      }
    }
  };

  return {
    headline: face.line,
    statusPill:
      face.needsConfirmationCount > 0 ? `${face.needsConfirmationCount} to confirm` : 'On record',
    error: actionError ?? undefined,
    listTitle: 'Organization facts',
    items,
    selectedId: activeId,
    detail: activeFact
      ? {
          eyebrow: 'Organization assertion',
          title: activeFact.label,
          subtitle: summaryOnly
            ? activeFact.recorded
              ? 'Recorded on file.'
              : 'Not recorded.'
            : plainFactValue(activeFact.value, activeFact.key),
          pairs: summaryOnly
            ? [{ label: 'Status', value: activeFact.recorded ? 'Recorded' : 'Not recorded' }]
            : [
                {
                  label: 'Recorded value',
                  value: plainFactValue(activeFact.value, activeFact.key),
                },
                { label: 'Provenance', value: activeFact.source ?? 'Unrecorded' },
                {
                  label: 'Confirmation',
                  value: activeFact.needsConfirmation
                    ? 'Needs human confirmation'
                    : activeFact.recorded
                      ? 'Confirmed'
                      : 'Not recorded',
                },
              ],
          actions: detailActions,
        }
      : null,
    handlers: { onSelectItem: setSelectedId, onAction },
    zeroLine: 'No organization facts on record.',
  };
}
