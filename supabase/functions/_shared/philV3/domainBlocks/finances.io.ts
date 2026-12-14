/**
 * Finances domain blocks: the typed shapes Phil returns when a finances task
 * needs a person (Phase 7.1, Finances first). Pure, Deno-compatible, no I/O,
 * no provider, no DB, no `any`. Same posture as `../blocks.io.ts`: every parser
 * takes untrusted producer output, bounds every string and count, and returns a
 * valid block or `null` to DROP it. It never repairs a figure it cannot trust.
 *
 * Four kinds:
 *   - `finances.gift_match`            gift, deposit and fund side by side.
 *   - `finances.restriction_release`   restricted funds a cited term allows releasing.
 *   - `finances.journal_preview`       the exact QuickBooks entry before it posts.
 *   - `finances.acknowledgment_batch`  gifts of $250 or more owing a written acknowledgment.
 *
 * The blocks are self-contained and data-driven, so any producer (Phil, or a
 * finance workflow) can feed them. Conventions: amounts are integer minor
 * units (`amountMinor`) with an ISO 4217 `currency`, an approval binds to an
 * `approvalRevision`, and unknown stays unknown (`null`), never an inferred
 * zero. A block with an unreadable amount or currency is dropped, because a
 * person cannot decide on a figure nobody can state.
 *
 * The three kinds that move recorded finances or send to donors always carry
 * `requiresApproval: true`; the parser sets it and ignores whatever the
 * producer sent, so a model can never mark a release, a posting or a send as
 * not needing a person. `approvedBy` / `approvedAt` are never accepted from a
 * producer: an approval is recorded by the approval path, not by Phil.
 *
 * `financesBlockToPlainText` is the fallback for channels that cannot render a
 * block (SMS, email). It describes the decision and says where to make it; it
 * never offers an approval by reply.
 *
 * DUPLICATION IS INTENTIONAL across runtimes: the client mirror of these types
 * lives in `src/features/financials/phil/`. No cross-runtime import.
 */

import { isPhilV3Citation, type PhilV3Citation } from '../citation.ts';

/**
 * IRC 170(f)(8): a single contribution of $250 or more needs a contemporaneous
 * written acknowledgment before the donor can deduct it. A domain fact, not a
 * model fact, so it is not a shim. US federal, so it applies to USD batches only.
 */
export const ACKNOWLEDGMENT_THRESHOLD_MINOR_USD = 25_000;

export const FINANCES_BLOCK_CAPS = {
  idMax: 120,
  nameMax: 160,
  reasonMax: 600,
  clauseMax: 1200,
  referenceMax: 160,
  memoMax: 400,
  journalMaxRows: 40,
  ackMaxLetters: 100,
  previewMax: 4000,
  maxCitations: 8,
} as const;
const C = FINANCES_BLOCK_CAPS;

// ─── Types ────────────────────────────────────────────────────────────────────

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

const FUND_RESTRICTIONS = [
  'unrestricted',
  'temporarily_restricted',
  'permanently_restricted',
] as const;
export type FundRestriction = (typeof FUND_RESTRICTIONS)[number];

/** A clause quoted from its source: the grant agreement, donor letter or statute. */
export type FinancesCitedTerm = { source: string; clause: string; reference?: string };
export type FinancesFundRef = { id: string; name: string; restriction: FundRestriction };

/** Shared by the approval kinds. `approvalRevision` null means the revision is unknown. */
interface ApprovalFields {
  requiresApproval: true;
  approvalRevision: number | null;
  citations?: PhilV3Citation[];
}

export interface GiftMatchBlock {
  kind: 'finances.gift_match';
  id: string;
  currency: string;
  gift: { id: string; donorName: string; amountMinor: number; receivedOn: string };
  deposit: { id: string; account: string; amountMinor: number; depositedOn: string };
  fund: FinancesFundRef;
  /** 0 to 1. */
  confidence: number;
  reason: string;
  citations?: PhilV3Citation[];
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

/** Balances are signed; `null` is an unknown balance, shown as unknown. */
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

// ─── Primitive readers ────────────────────────────────────────────────────────

type Rec = Record<string, unknown>;

function rec(value: unknown): Rec | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Rec) : null;
}

function text(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

/** Non-negative integer minor units, from a number or a digit string. */
function minor(value: unknown): number | null {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^\d+$/.test(value))) return null;
  const amount = Number(value);
  return Number.isSafeInteger(amount) && amount >= 0 ? amount : null;
}

/** Signed integer minor units for balances; anything else is unknown. */
function signedMinor(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) ? value : null;
}

function currencyOf(value: unknown): string | null {
  const code = text(value, 3)?.toUpperCase();
  return code && /^[A-Z]{3}$/.test(code) && String(value).trim().length === 3 ? code : null;
}

function date(value: unknown): string | null {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null;
}

function withCitations<T extends { citations?: PhilV3Citation[] }>(block: T, raw: Rec): T {
  if (!Array.isArray(raw.citations)) return block;
  const citations = raw.citations.filter(isPhilV3Citation).slice(0, C.maxCitations);
  if (citations.length > 0) block.citations = citations;
  return block;
}

function approvalFields(r: Rec): Pick<ApprovalFields, 'requiresApproval' | 'approvalRevision'> {
  return { requiresApproval: true, approvalRevision: minor(r.approvalRevision) };
}

function fundOf(value: unknown): FinancesFundRef | null {
  const r = rec(value);
  if (!r) return null;
  const id = text(r.id, C.idMax);
  const name = text(r.name, C.nameMax);
  const restriction = FUND_RESTRICTIONS.find((x) => x === r.restriction);
  if (!id || !name || !restriction) return null;
  return { id, name, restriction };
}

/** A term with no clause text is not a citation; it is dropped, never defaulted. */
function termOf(value: unknown): FinancesCitedTerm | null {
  const r = rec(value);
  if (!r) return null;
  const source = text(r.source, C.nameMax);
  const clause = text(r.clause, C.clauseMax);
  if (!source || !clause) return null;
  const term: FinancesCitedTerm = { source, clause };
  const reference = text(r.reference, C.referenceMax);
  if (reference) term.reference = reference;
  return term;
}

// ─── Per-kind parsers ─────────────────────────────────────────────────────────

function giftOf(value: unknown): GiftMatchBlock['gift'] | null {
  const g = rec(value);
  if (!g) return null;
  const id = text(g.id, C.idMax);
  const donorName = text(g.donorName, C.nameMax);
  const amountMinor = minor(g.amountMinor);
  const receivedOn = date(g.receivedOn);
  if (!id || !donorName || amountMinor === null || !receivedOn) return null;
  return { id, donorName, amountMinor, receivedOn };
}

function depositOf(value: unknown): GiftMatchBlock['deposit'] | null {
  const d = rec(value);
  if (!d) return null;
  const id = text(d.id, C.idMax);
  const account = text(d.account, C.nameMax);
  const amountMinor = minor(d.amountMinor);
  const depositedOn = date(d.depositedOn);
  if (!id || !account || amountMinor === null || !depositedOn) return null;
  return { id, account, amountMinor, depositedOn };
}

function parseGiftMatch(r: Rec, id: string, currency: string): GiftMatchBlock | null {
  const gift = giftOf(r.gift);
  const deposit = depositOf(r.deposit);
  const fund = fundOf(r.fund);
  const reason = text(r.reason, C.reasonMax);
  const confidence = typeof r.confidence === 'number' ? r.confidence : NaN;
  if (!gift || !deposit || !fund || !reason) return null;
  if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1) return null;
  const kind = 'finances.gift_match';
  return withCitations<GiftMatchBlock>(
    { kind, id, currency, gift, deposit, fund, confidence, reason },
    r,
  );
}

function parseRestrictionRelease(
  r: Rec,
  id: string,
  currency: string,
): RestrictionReleaseBlock | null {
  const fund = fundOf(r.fund);
  const restrictedMinor = minor(r.restrictedMinor);
  const releaseMinor = minor(r.releaseMinor);
  const purpose = text(r.purpose, C.reasonMax);
  const term = termOf(r.term);
  if (!fund || !purpose || !term || fund.restriction === 'unrestricted') return null;
  if (restrictedMinor === null || releaseMinor === null) return null;
  // Releasing nothing, or more than is restricted, is not a decision to offer.
  if (releaseMinor === 0 || releaseMinor > restrictedMinor) return null;
  const kind = 'finances.restriction_release' as const;
  const block = { kind, id, currency, fund, restrictedMinor, releaseMinor, purpose, term };
  return withCitations<RestrictionReleaseBlock>({ ...block, ...approvalFields(r) }, r);
}

function parseJournalLine(value: unknown): JournalLine | null {
  const r = rec(value);
  if (!r) return null;
  const accountName = text(r.accountName, C.nameMax);
  const debitMinor = minor(r.debitMinor ?? 0);
  const creditMinor = minor(r.creditMinor ?? 0);
  if (!accountName || debitMinor === null || creditMinor === null) return null;
  // Exactly one side per line.
  if (debitMinor > 0 === creditMinor > 0) return null;
  const line: JournalLine = { accountName, debitMinor, creditMinor };
  const memo = text(r.memo, C.memoMax);
  if (memo) line.memo = memo;
  return line;
}

function parseJournalPreview(r: Rec, id: string, currency: string): JournalPreviewBlock | null {
  const entryDate = date(r.entryDate);
  const memo = text(r.memo, C.memoMax);
  if (!entryDate || !memo || r.target !== 'quickbooks') return null;
  if (!Array.isArray(r.lines) || r.lines.length > C.journalMaxRows) return null;
  const lines: JournalLine[] = [];
  for (const raw of r.lines) {
    const line = parseJournalLine(raw);
    // One bad line makes the whole entry untrustworthy: drop, never post a partial.
    if (!line) return null;
    lines.push(line);
  }
  if (lines.length < 2) return null;
  const debits = lines.reduce((sum, l) => sum + l.debitMinor, 0);
  const credits = lines.reduce((sum, l) => sum + l.creditMinor, 0);
  if (debits !== credits) return null;
  const balances: JournalBalance[] = [];
  for (const raw of Array.isArray(r.balances) ? r.balances.slice(0, C.journalMaxRows) : []) {
    const b = rec(raw);
    const accountName = b ? text(b.accountName, C.nameMax) : null;
    if (!b || !accountName) continue;
    balances.push({
      accountName,
      beforeMinor: signedMinor(b.beforeMinor),
      afterMinor: signedMinor(b.afterMinor),
    });
  }
  if (balances.length === 0) return null;
  const kind = 'finances.journal_preview';
  const target = 'quickbooks';
  const block = { kind, id, currency, target, entryDate, memo, lines, balances } as const;
  return withCitations<JournalPreviewBlock>({ ...block, ...approvalFields(r) }, r);
}

function parseLetter(value: unknown): AcknowledgmentLetter | null {
  const r = rec(value);
  if (!r) return null;
  const giftId = text(r.giftId, C.idMax);
  const donorName = text(r.donorName, C.nameMax);
  const amountMinor = minor(r.amountMinor);
  const receivedOn = date(r.receivedOn);
  const jurisdictionClause = termOf(r.jurisdictionClause);
  if (!giftId || !donorName || amountMinor === null || !receivedOn || !jurisdictionClause) {
    return null;
  }
  if (amountMinor < ACKNOWLEDGMENT_THRESHOLD_MINOR_USD) return null;
  const letter: AcknowledgmentLetter = {
    giftId,
    donorName,
    amountMinor,
    receivedOn,
    jurisdictionClause,
  };
  if (r.quidProQuo !== undefined && r.quidProQuo !== null) {
    const q = rec(r.quidProQuo);
    const goodsDescription = q ? text(q.goodsDescription, C.reasonMax) : null;
    const fmv = q ? minor(q.fairMarketValueMinor) : null;
    // A disclosure we cannot state correctly is worse than none: drop the letter.
    if (!goodsDescription || fmv === null || fmv > amountMinor) return null;
    const deductibleMinor = amountMinor - fmv;
    letter.quidProQuo = { goodsDescription, fairMarketValueMinor: fmv, deductibleMinor };
  }
  const preview = text(r.preview, C.previewMax);
  if (preview) letter.preview = preview;
  return letter;
}

function parseAcknowledgmentBatch(
  r: Rec,
  id: string,
  currency: string,
): AcknowledgmentBatchBlock | null {
  if (currency !== 'USD' || !Array.isArray(r.letters)) return null;
  const letters: AcknowledgmentLetter[] = [];
  const seen = new Set<string>();
  for (const raw of r.letters) {
    const letter = parseLetter(raw);
    if (!letter || seen.has(letter.giftId)) continue;
    seen.add(letter.giftId);
    letters.push(letter);
    if (letters.length >= C.ackMaxLetters) break;
  }
  if (letters.length === 0) return null;
  const kind = 'finances.acknowledgment_batch';
  return withCitations<AcknowledgmentBatchBlock>(
    { kind, id, currency, letters, ...approvalFields(r) },
    r,
  );
}

// ─── Public surface ───────────────────────────────────────────────────────────

export function isFinancesBlockKind(value: unknown): value is FinancesBlockKind {
  return typeof value === 'string' && FINANCES_BLOCK_KINDS.includes(value as FinancesBlockKind);
}

export function financesKindRequiresApproval(kind: FinancesBlockKind): boolean {
  return FINANCES_APPROVAL_KINDS.includes(kind);
}

/** Parse one untrusted candidate. Returns a bounded, valid block or `null`. Never throws. */
export function parseFinancesBlock(value: unknown): FinancesBlock | null {
  const r = rec(value);
  if (!r || !isFinancesBlockKind(r.kind)) return null;
  const id = text(r.id, C.idMax);
  const currency = currencyOf(r.currency);
  if (!id || !currency) return null;
  switch (r.kind) {
    case 'finances.gift_match':
      return parseGiftMatch(r, id, currency);
    case 'finances.restriction_release':
      return parseRestrictionRelease(r, id, currency);
    case 'finances.journal_preview':
      return parseJournalPreview(r, id, currency);
    case 'finances.acknowledgment_batch':
      return parseAcknowledgmentBatch(r, id, currency);
    default:
      return null;
  }
}

// ─── Plain-text fallback (SMS, email) ─────────────────────────────────────────

/** `$1,234.56` for USD, `1,234.56 EUR` otherwise; `null` reads as unknown. */
export function formatMinor(value: number | null, currency: string): string {
  if (value === null) return 'unknown';
  const abs = Math.abs(value);
  const amount = `${Math.floor(abs / 100).toLocaleString('en-US')}.${String(abs % 100).padStart(2, '0')}`;
  const sign = value < 0 ? '-' : '';
  return currency === 'USD' ? `${sign}$${amount}` : `${sign}${amount} ${currency}`;
}

const DECIDE = 'Open Finances in Mind Light to decide. Nothing changes until you do.';
const APPROVE =
  'This needs your approval in Mind Light. A reply to this message does not approve it.';

const cite = (t: FinancesCitedTerm) =>
  `${t.source}${t.reference ? `, ${t.reference}` : ''}: "${t.clause}"`;

export function financesBlockToPlainText(block: FinancesBlock): string {
  const m = (value: number | null) => formatMinor(value, block.currency);
  switch (block.kind) {
    case 'finances.gift_match': {
      const { gift, deposit } = block;
      return [
        `Gift match to confirm (${Math.round(block.confidence * 100)}% confident).`,
        `Gift: ${gift.donorName}, ${m(gift.amountMinor)} on ${gift.receivedOn}.`,
        `Deposit: ${m(deposit.amountMinor)} to ${deposit.account} on ${deposit.depositedOn}.`,
        `Fund: ${block.fund.name}. Why: ${block.reason}`,
        DECIDE,
      ].join('\n');
    }
    case 'finances.restriction_release':
      return [
        `Release ${m(block.releaseMinor)} of ${m(block.restrictedMinor)} restricted in ${block.fund.name}.`,
        `For: ${block.purpose}`,
        `Allowed by ${cite(block.term)}`,
        APPROVE,
      ].join('\n');
    case 'finances.journal_preview':
      return [
        `QuickBooks entry to post, dated ${block.entryDate}: ${block.memo}`,
        ...block.lines.map((l) =>
          l.debitMinor > 0
            ? `  Debit ${l.accountName} ${m(l.debitMinor)}`
            : `  Credit ${l.accountName} ${m(l.creditMinor)}`,
        ),
        'Balances, before and after:',
        ...block.balances.map(
          (b) => `  ${b.accountName}: ${m(b.beforeMinor)} to ${m(b.afterMinor)}`,
        ),
        APPROVE,
      ].join('\n');
    case 'finances.acknowledgment_batch': {
      const n = block.letters.length;
      return [
        `${n} acknowledgment letter${n === 1 ? '' : 's'} ready for gifts of $250 or more:`,
        ...block.letters.map((l) => {
          const q = l.quidProQuo;
          const qpq = q
            ? `, received ${q.goodsDescription} worth ${m(q.fairMarketValueMinor)}`
            : '';
          return `  ${l.donorName}, ${m(l.amountMinor)} on ${l.receivedOn}${qpq}`;
        }),
        APPROVE,
      ].join('\n');
    }
    default:
      return DECIDE;
  }
}
