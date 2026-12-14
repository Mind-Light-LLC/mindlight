/**
 * Typed bridge between Finances card workbenches and WorkspaceSidePortal.
 * Launches grounded financial briefs, board memos, and stewardship notes into
 * the Side Portal while preserving docked card_workbench tabs when mounted.
 */
import { openSidePortal, type SidePortalLiveDraftPayload } from '@features/phil';
import { countUncodedExpenses, countUnthankedGifts } from '../../utils/reportingReadinessModel';
import type { FinanceCardData } from '../financeCardData';

export type FinanceLiveArtifactPayload = SidePortalLiveDraftPayload & {
  domainLabel?: string;
  accentHex?: string;
  eyebrowLabel?: string;
  bodyLabel?: string;
  artifactKind?: string;
};

const FINANCE_DOMAIN_LABEL = 'Finances';
const FINANCE_ACCENT_HEX = '#22c55e';

export function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

export function formatUsd(amount: number): string {
  const safe = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  const abs = Math.abs(Math.round(safe));
  return `${safe < 0 ? '-' : ''}$${abs.toLocaleString('en-US')}`;
}

export function launchFinanceSidePortalArtifact(
  draft: FinanceLiveArtifactPayload,
  closePopup?: () => void,
): FinanceLiveArtifactPayload {
  const payload: FinanceLiveArtifactPayload = {
    ...draft,
    domainLabel: draft.domainLabel ?? FINANCE_DOMAIN_LABEL,
    accentHex: draft.accentHex ?? FINANCE_ACCENT_HEX,
  };
  openSidePortal({ action: 'open', tab: 'live_draft', liveDraft: payload });
  if (
    typeof document !== 'undefined' &&
    !document.getElementById('ml-side-portal-card-workbench-slot')
  ) {
    closePopup?.();
  }
  return payload;
}

export function buildFinanceCitationsFromData(data: FinanceCardData): string[] {
  const citations: string[] = [];
  if (data.cash?.cashKnown) {
    const unrestricted = Number(data.cash.unrestricted ?? data.cash.bankBalance ?? 0);
    citations.push(
      `Cash ledger: ${formatUsd(Number(data.cash.bankBalance ?? 0))} bank balance (${formatUsd(unrestricted)} free to spend)`,
    );
    if (data.cash.cashAsOf) {
      citations.push(`Balances recorded as of ${String(data.cash.cashAsOf).slice(0, 10)}`);
    }
  }
  const avgBurn = Number(data.cash?.provenanceCounts?.avgMonthlyBurn ?? 0);
  const burn = avgBurn > 0 ? avgBurn : Number(data.monthlyBurn ?? 0);
  if (burn > 0) {
    citations.push(`Recorded monthly burn pace: ${formatUsd(burn)}/month`);
  }
  const uncodedCount = countUncodedExpenses(data.transactions ?? []);
  if ((data.transactions?.length ?? 0) > 0) {
    citations.push(
      `Transactions feed: ${data.transactions.length} recorded (${uncodedCount} awaiting coding)`,
    );
  }
  const giftCount = data.donations?.length ?? 0;
  if (giftCount > 0) {
    const giftTotal = data.donations.reduce((sum, g) => sum + (Number(g.amount) || 0), 0);
    const unthanked = countUnthankedGifts(data.donations);
    citations.push(
      `Donations ledger: ${giftCount} ${giftCount === 1 ? 'gift' : 'gifts'} totaling ${formatUsd(giftTotal)} (${unthanked} awaiting thank-you)`,
    );
  }
  if ((data.funds?.length ?? 0) > 0) {
    citations.push(`Fund register: ${data.funds.length} tracked funds on record`);
  }
  const activePledges = (data.pledges?.rows ?? []).filter(
    (p) => (p.status ?? 'active') === 'active',
  );
  if (activePledges.length > 0) {
    const owed = activePledges.reduce(
      (sum, p) => sum + Math.max(0, Number(p.total_amount ?? 0) - Number(p.received_amount ?? 0)),
      0,
    );
    citations.push(
      `Pledges receivable: ${activePledges.length} active (${formatUsd(owed)} remaining)`,
    );
  }
  if (citations.length === 0) {
    citations.push('Finance workspace: awaiting connected bank, books, or recorded entries');
  }
  return citations;
}

export function buildFinanceAskPhilPayload(
  module: { readonly card: { readonly key: string; readonly title: string } },
  data: FinanceCardData,
): FinanceLiveArtifactPayload {
  const citations = buildFinanceCitationsFromData(data);
  const orgName = data.nonprofit?.name?.trim() || 'this organization';
  const cardTitle = module.card.title;
  const fallbackLines = [
    `Grounded Finance Brief: ${cardTitle} (${orgName})`,
    '',
    'Verified figures on record:',
    ...citations.map((line) => `- ${line}`),
    '',
    'Recommended operator check:',
    `Review ${cardTitle.toLowerCase()} against open coding, fund restrictions, and board reporting timelines before finalizing outward statements.`,
  ];

  return {
    id: `finance-ask-phil-${module.card.key}-${data.nonprofitId ?? 'org'}`,
    kind: 'donor_brief',
    artifactKind: 'board-memo',
    domainLabel: FINANCE_DOMAIN_LABEL,
    accentHex: FINANCE_ACCENT_HEX,
    eyebrowLabel: 'Finance Brief',
    bodyLabel: `${cardTitle} Summary`,
    title: `${cardTitle} · Finance Brief`,
    subject: `Finance brief: ${cardTitle}`,
    fallbackBody: fallbackLines.join('\n'),
    prompt: `Prepare a concise, grounded Finance brief for "${cardTitle}" at ${orgName} using strictly verified ledger figures: ${citations.join('; ')}. State any unrecorded figures plainly and never speculate.`,
    citations,
    autoStream: true,
  };
}
