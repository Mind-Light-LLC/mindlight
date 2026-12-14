import {
  resolveCardAuthority,
  stakeholderWorkspacesApi,
  type StakeholderCardDefinition,
  type WorkspaceStakeholderKind,
} from '@api';
import { BENEFICIARY_CARD_ACTIONS } from './beneficiaryCardActions';
import { BOARD_CARD_ACTIONS } from './boardCardActions';
import {
  buildExecutedRecordRow,
  buildStagedEnvelope,
  type CardActionSpec,
  type ImportantTaskCategory,
} from './cardActionTypes';
import { CORPORATE_CARD_ACTIONS } from './corporateCardActions';
import { DONOR_INDIVIDUAL_CARD_ACTIONS } from './donorIndividualCardActions';
import { FOUNDATION_CARD_ACTIONS } from './foundationCardActions';
import { NONPROFIT_CARD_ACTIONS } from './nonprofitCardActions';

let cachedRegisteredActions: readonly CardActionSpec[] | null = null;

function getRegisteredActions(): readonly CardActionSpec[] {
  if (!cachedRegisteredActions) {
    cachedRegisteredActions = [
      ...CORPORATE_CARD_ACTIONS,
      ...BOARD_CARD_ACTIONS,
      ...FOUNDATION_CARD_ACTIONS,
      ...NONPROFIT_CARD_ACTIONS,
      ...DONOR_INDIVIDUAL_CARD_ACTIONS,
      ...BENEFICIARY_CARD_ACTIONS,
    ];
  }
  return cachedRegisteredActions;
}

function inferImportantTask(card: StakeholderCardDefinition): ImportantTaskCategory | undefined {
  const authority = resolveCardAuthority(card);
  if (authority === 'auto') return undefined;
  const k = card.key;
  if (/tranche|payout|bill|cash|pool|disbursement|wire/.test(k)) return 'money_movement';
  if (/restricted/.test(k)) return 'restricted_fund_release';
  if (/rfp|grant|drawdown|report|990/.test(k)) return 'grant_submission';
  if (/publish|share|receipt|attest/.test(k)) return 'external_publication';
  if (/people|approver|imessage|mcp|consent/.test(k)) return 'role_or_access_change';
  return 'org_policy_threshold';
}

function buildFallbackCardAction(
  kind: WorkspaceStakeholderKind,
  card: StakeholderCardDefinition,
): CardActionSpec {
  const authority = resolveCardAuthority(card);
  const importantTask = inferImportantTask(card);
  const requiresReview = authority !== 'auto' || Boolean(importantTask);

  return {
    id: `record-entry-${kind}-${card.key}`,
    cardKeys: [card.key],
    disciplines: [kind],
    variant: requiresReview ? 'primary' : 'secondary',
    testId: `card-domain-action-${card.key}`,
    importantTask,
    requiresReviewModal: requiresReview,
    fields: [
      {
        key: 'entryTitle',
        label: `${card.title} entry`,
        kind: 'text',
        placeholder: `Describe ${card.title.toLowerCase()} update`,
        defaultValue: `${card.title} verified update`,
      },
      {
        key: 'metricValue',
        label: 'Value or status note',
        kind: 'text',
        placeholder: 'e.g. Verified, $5,000, or 12 spots',
        defaultValue: 'Verified',
      },
    ],
    buttonLabel: () =>
      authority === 'human_only'
        ? `Verify & sign ${card.title.toLowerCase()}`
        : requiresReview
          ? `Stage & approve ${card.title.toLowerCase()}`
          : `Log ${card.title.toLowerCase()}`,
    buildEnvelope: (ctx) => {
      const title = ctx.formValues.entryTitle?.trim() || `${card.title} update`;
      const metric = ctx.formValues.metricValue?.trim() || 'Verified';
      return buildStagedEnvelope({
        id: `stage-${kind}-${card.key}`,
        actionKind: kind === 'foundation' ? 'funder_request' : 'board_allocation',
        title: `${requiresReview ? 'Verify' : 'Record'} ${title}`,
        subtitle: `${ctx.orgName} · Authenticated Mind Light verification (zero SMS keyword approval)`,
        beforeLabel: `${card.title} state`,
        beforeValue: 'Staged for review',
        afterLabel: `${card.title} state`,
        afterValue: `${title} (${metric})`,
        citation: `${card.title} workspace record (${ctx.orgName})`,
        latestRecordUpdatedAtIso: ctx.latestRecordUpdatedAtIso,
      });
    },
    execute: async (ctx) => {
      const title = ctx.formValues.entryTitle?.trim() || `${card.title} verified update`;
      const metric = ctx.formValues.metricValue?.trim() || 'Verified';
      const firstWs = ctx.data && 'customWorkspaceId' in ctx.data ? null : null;
      void firstWs;

      if (ctx.workspaceScopeId && !ctx.workspaceScopeId.includes(':preview:')) {
        try {
          const workspaces = await stakeholderWorkspacesApi.listCustomWorkspaces(
            ctx.workspaceScopeId,
          );
          if (workspaces[0]) {
            await stakeholderWorkspacesApi.insertStoreRow({
              workspaceId: workspaces[0].id,
              workspaceScopeId: ctx.workspaceScopeId,
              rowData: {
                card_key: card.key,
                title,
                metric,
                status: 'Verified',
              },
              sourceOrigin: 'manual',
              provenanceRef: 'Authenticated Mind Light action',
            });
          }
        } catch {
          // Non-fatal when custom workspace store has not been provisioned yet; local verified row still records.
        }
      }

      return {
        ok: true,
        summary: `Recorded "${title}" (${metric}) on ${card.title}`,
        appendedRow: buildExecutedRecordRow({
          id: `exec-${card.key}-${Date.now()}`,
          title,
          category: card.title,
          status: 'Verified',
          amountDisplay: metric,
          provenanceSummary: `Authenticated ${ctx.orgName} session`,
        }),
      };
    },
  };
}

/**
 * Resolves the interactive domain actions for any `(principalKind, card)` pair across
 * all 5 stakeholder workspaces (125 cards across 33 tabs). Explicit workspace specs
 * take precedence; otherwise a governed domain entry action is synthesized from the
 * card's authority and Important Task classification.
 */
export function resolveActionsForCard(
  kind: WorkspaceStakeholderKind,
  card: StakeholderCardDefinition,
): readonly CardActionSpec[] {
  const matched = getRegisteredActions().filter((spec) => {
    const keyMatches = spec.cardKeys.includes(card.key);
    const kindMatches = !spec.disciplines || spec.disciplines.includes(kind);
    return keyMatches && kindMatches;
  });

  if (matched.length > 0) {
    return matched;
  }
  return [buildFallbackCardAction(kind, card)];
}
