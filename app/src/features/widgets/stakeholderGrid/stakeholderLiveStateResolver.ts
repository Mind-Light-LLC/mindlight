/**
 * Honest live-card state resolution (`not-connected` vs `empty`) and real-record
 * freshness timestamp helper (`latestIsoTimestamp`).
 * Zero `any`, zero em dashes.
 */
import type { StakeholderCardDefinition } from '@api';
import type { CorporateCsrLiveDataset } from './corporateCsrLiveProjectionHelpers';
import type { FoundationGmsLiveBundle } from './foundationLiveProjections';
import type {
  StakeholderCardResolvedData,
  StakeholderRoomLiveBundle,
} from './stakeholderCardProjections';

export const DISCONNECTED_SOURCE_BY_KEY: Readonly<Record<string, string>> = {
  connections: 'Bilateral workspace invite links',
  'stakeholder-partners': 'Partner workspace invite links',
  people: 'Workspace team memberships',
  'charity-approver-matrix': 'Team approval routing rules',
  'charity-imessage-seats': 'Verified staff mobile seats',
  'charity-daily-cash-pulse': 'Plaid bank connection',
  'cash-position': 'Plaid bank and QuickBooks sync',
  'charity-bank-recon': 'Plaid and QuickBooks reconciliation',
  'board-financials': 'Nonprofit board financial grant',
  'portfolio-overview': 'Connected grantee rooms',
  'grantee-room': 'Connected grantee rooms',
  'csr-pool': 'Corporate CSR matching policy',
  'corp-employee-caps': 'Corporate CSR employee cap policy',
  'corp-vto-allowance': 'Corporate VTO policy settings',
  'corp-slack-bot-feed': 'Slack workspace integration',
  'corp-mcp-agent-policy': 'Enterprise MCP agent gateway',
  'corp-verified-outcomes': 'Connected charity outcome stream',
  'my-gifts': 'Connected nonprofit giving stream',
  'my-hours': 'Connected nonprofit shift stream',
  'donor-imessage-commands': 'iMessage phone pairing',
  'pass-balance': 'Sponsoring nonprofit pass program',
};

export function latestIsoOrNull(
  candidates: ReadonlyArray<string | null | undefined>,
): string | null {
  let bestIso: string | null = null;
  let bestMs = Number.NEGATIVE_INFINITY;
  for (const candidate of candidates) {
    if (!candidate) continue;
    const ms = Date.parse(candidate);
    if (Number.isFinite(ms) && ms > bestMs) {
      bestMs = ms;
      bestIso = candidate;
    }
  }
  return bestIso;
}

export function latestIsoTimestamp(
  candidates: ReadonlyArray<string | null | undefined>,
  fallback: string,
): string {
  return latestIsoOrNull(candidates) ?? fallback;
}

function asNotConnected(
  cardKey: string,
  resolved: StakeholderCardResolvedData,
): StakeholderCardResolvedData {
  return {
    ...resolved,
    cardState: 'not-connected',
    notConnectedSource:
      resolved.notConnectedSource ??
      DISCONNECTED_SOURCE_BY_KEY[cardKey] ??
      'Workspace integration required',
  };
}

function asEmpty(resolved: StakeholderCardResolvedData): StakeholderCardResolvedData {
  return { ...resolved, cardState: 'empty' };
}

export function resolveHonestLiveCardState(
  card: StakeholderCardDefinition,
  bundle: StakeholderRoomLiveBundle,
  resolved: StakeholderCardResolvedData,
): StakeholderCardResolvedData {
  if (
    !resolved.isEmpty ||
    resolved.cardState === 'loading' ||
    resolved.cardState === 'error' ||
    resolved.cardState === 'not-connected' ||
    resolved.cardState === 'empty'
  ) {
    return resolved;
  }
  const policy = bundle.corporateCsr?.policy ?? bundle.csrPolicy;
  const employees = bundle.corporateCsr?.employees ?? [];
  const hasConnectedContext = Boolean(
    bundle.foundationGms || bundle.corporateCsr?.policy || bundle.bilateralGrants.length > 0,
  );

  switch (card.key) {
    case 'corp-slack-bot-feed':
      return policy?.slack_team_id ? asEmpty(resolved) : asNotConnected(card.key, resolved);
    case 'corp-mcp-agent-policy':
      return policy?.mcp_enabled ? asEmpty(resolved) : asNotConnected(card.key, resolved);
    case 'csr-pool':
    case 'corp-employee-caps':
      return policy ? asEmpty(resolved) : asNotConnected(card.key, resolved);
    case 'corp-vto-allowance':
      return !policy && employees.length === 0
        ? asNotConnected(card.key, resolved)
        : asEmpty(resolved);
    case 'corp-verified-outcomes':
      return bundle.bilateralGrants.length === 0
        ? asNotConnected(card.key, resolved)
        : asEmpty(resolved);
    case 'board-financials':
    case 'grantee-room':
      return bundle.bilateralGrants.length === 0 &&
        !bundle.granteeProjection &&
        (bundle.foundationGms?.granteeProjections?.length ?? 0) === 0
        ? asNotConnected(card.key, resolved)
        : asEmpty(resolved);
    case 'portfolio-overview':
      return bundle.bilateralGrants.length === 0 && (bundle.foundationGms?.awards.length ?? 0) === 0
        ? asNotConnected(card.key, resolved)
        : asEmpty(resolved);
    default: {
      if (DISCONNECTED_SOURCE_BY_KEY[card.key]) {
        return asNotConnected(card.key, resolved);
      }
      return hasConnectedContext ? asEmpty(resolved) : resolved;
    }
  }
}

export function resolveFoundationEmptyState(
  card: StakeholderCardDefinition,
  bundle: FoundationGmsLiveBundle,
  resolved: StakeholderCardResolvedData,
): StakeholderCardResolvedData {
  if (!resolved.isEmpty || resolved.cardState === 'loading' || resolved.cardState === 'error') {
    return resolved;
  }
  if (card.key === 'portfolio-overview' && bundle.awards.length === 0) {
    return asNotConnected(card.key, resolved);
  }
  if (card.key === 'grantee-room' && (bundle.granteeProjections?.length ?? 0) === 0) {
    return asNotConnected(card.key, resolved);
  }
  return asEmpty(resolved);
}

export function resolveCorporateEmptyState(
  cardKey: string,
  ds: CorporateCsrLiveDataset,
  resolved: StakeholderCardResolvedData,
): StakeholderCardResolvedData {
  if (!resolved.isEmpty || resolved.cardState === 'loading' || resolved.cardState === 'error') {
    return resolved;
  }
  switch (cardKey) {
    case 'corp-slack-bot-feed':
      return ds.policy?.slack_team_id ? asEmpty(resolved) : asNotConnected(cardKey, resolved);
    case 'corp-mcp-agent-policy':
      return ds.policy?.mcp_enabled ? asEmpty(resolved) : asNotConnected(cardKey, resolved);
    case 'csr-pool':
    case 'corp-employee-caps':
      return ds.policy ? asEmpty(resolved) : asNotConnected(cardKey, resolved);
    case 'corp-vto-allowance':
      return !ds.policy && ds.employees.length === 0
        ? asNotConnected(cardKey, resolved)
        : asEmpty(resolved);
    case 'corp-verified-outcomes':
      return (ds.partnerOutcomeCount ?? 0) <= 0
        ? asNotConnected(cardKey, resolved)
        : asEmpty(resolved);
    default:
      return asEmpty(resolved);
  }
}
