/**
 * Client mirror of the Finances domain blocks Phil returns when a finances task
 * needs a person (Phase 7.1). The Edge side, which parses and bounds every
 * block before it reaches this runtime, is
 * `supabase/functions/_shared/philV3/domainBlocks/finances.io.ts`.
 *
 * DUPLICATION IS INTENTIONAL across runtimes: there is no import between `src/`
 * and `supabase/functions/` (see `.claude/rules/edge-functions.md`). Change
 * both together.
 *
 * The blocks are self-contained and data-driven, so any producer (Phil, or a
 * finance workflow) can feed them. Conventions: amounts are integer minor
 * units with an ISO 4217 `currency`, an approval binds to an
 * `approvalRevision`, and `null` means unknown, never zero.
 */

import type { PhilCitation } from '@/types/philEnvelope';

export const FINANCES_BLOCK_KINDS = [
  'finances.gift_match',
  'finances.restriction_release',
  'finances.journal_preview',
  'finances.acknowledgment_batch',
] as const;
export type FinancesBlockKind = (typeof FINANCES_BLOCK_KINDS)[number];

/** Kinds whose primary control always requires a named human approval. */
export const FINANCES_APPROVAL_KINDS: readonly FinancesBlockKind[] = FINANCES_BLOCK_KINDS.filter(
  (kind) => kind !== 'finances.gift_match',
);

export type FundRestriction = 'unrestricted' | 'temporarily_restricted' | 'permanently_restricted';
export type FinancesCitedTerm = { source: string; clause: string; reference?: string };
export type FinancesFundRef = { id: string; name: string; restriction: FundRestriction };

interface ApprovalFields {
  requiresApproval: true;
  approvalRevision: number | null;
  citations?: PhilCitation[];
}

export interface GiftMatchBlock {
  kind: 'finances.gift_match';
  id: string;
  currency: string;
  gift: { id: string; donorName: string; amountMinor: number; receivedOn: string };
  deposit: { id: string; account: string; amountMinor: number; depositedOn: string };
  fund: FinancesFundRef;
  confidence: number;
  reason: string;
  citations?: PhilCitation[];
}

export interface RestrictionReleaseBlock extends ApprovalFields {
  kind: 'finances.restriction_release';
  id: string;
  currency: string;
  fund: FinancesFundRef;
  restrictedMinor: number;
  releaseMinor: number;
  purpose: string;
  term: FinancesCitedTerm;
}

export type JournalLine = {
  accountName: string;
  debitMinor: number;
  creditMinor: number;
  memo?: string;
};

export type JournalBalance = {
  accountName: string;
  beforeMinor: number | null;
  afterMinor: number | null;
};

export interface JournalPreviewBlock extends ApprovalFields {
  kind: 'finances.journal_preview';
  id: string;
  currency: string;
  target: 'quickbooks';
  entryDate: string;
  memo: string;
  lines: JournalLine[];
  balances: JournalBalance[];
}

export interface AcknowledgmentLetter {
  giftId: string;
  donorName: string;
  amountMinor: number;
  receivedOn: string;
  jurisdictionClause: FinancesCitedTerm;
  quidProQuo?: { goodsDescription: string; fairMarketValueMinor: number; deductibleMinor: number };
  preview?: string;
}

export interface AcknowledgmentBatchBlock extends ApprovalFields {
  kind: 'finances.acknowledgment_batch';
  id: string;
  currency: 'USD';
  letters: AcknowledgmentLetter[];
}

export type FinancesBlock =
  GiftMatchBlock | RestrictionReleaseBlock | JournalPreviewBlock | AcknowledgmentBatchBlock;

export function isFinancesBlockKind(value: unknown): value is FinancesBlockKind {
  return typeof value === 'string' && FINANCES_BLOCK_KINDS.includes(value as FinancesBlockKind);
}

export function financesKindRequiresApproval(kind: FinancesBlockKind): boolean {
  return FINANCES_APPROVAL_KINDS.includes(kind);
}

/** `$1,234.56` for USD, `1,234.56 EUR` otherwise; `null` reads as unknown, never `$0`. */
export function formatMinor(value: number | null, currency: string): string {
  if (value === null || !Number.isFinite(value)) return 'Unknown';
  const abs = Math.abs(value);
  const whole = Math.floor(abs / 100).toLocaleString('en-US');
  const amount = `${whole}.${String(abs % 100).padStart(2, '0')}`;
  const sign = value < 0 ? '-' : '';
  return currency === 'USD' ? `${sign}$${amount}` : `${sign}${amount} ${currency}`;
}

const RESTRICTION_LABEL: Record<FundRestriction, string> = {
  unrestricted: 'Unrestricted',
  temporarily_restricted: 'Restricted, temporary',
  permanently_restricted: 'Restricted, permanent',
};

/** A person reads a label, never the enum. */
export function restrictionLabel(restriction: FundRestriction): string {
  return RESTRICTION_LABEL[restriction];
}
