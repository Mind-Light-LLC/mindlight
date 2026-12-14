/**
 * Phil transaction_match skill (Edge / Deno runtime).
 *
 * `commits_on_approve` WRITE: stages linking a txn to invoice / overhead /
 * payroll period (Wave B columns). Chat loop stages; commit runs only from the
 * governed action after human approve. Never moves cash.
 */

import { TRANSACTION_MATCH_CONTRACT } from './contracts.generated.ts';
import type {
  Skill,
  SkillCommit,
  SkillDraft,
  SkillMessage,
  SkillRunArgs,
  SkillSession,
} from '../mod.ts';
import {
  draftActionToMatchPayload,
  evaluateMatchGate,
  MATCH_ALREADY_TEXT,
  MATCH_ASK_TARGET_TEXT,
  MATCH_MISSING_TEXT,
  matchesTransactionMatchIntent,
  payloadToDraftAction,
  renderMatchStagedText,
  type MatchKind,
  type TransactionMatchConfirmedInput,
  type TransactionMatchTarget,
  type TransactionMatchWritePayload,
  isMatchKind,
} from './transactionMatch.io.ts';
import { TransactionMatchPortError, type TransactionMatchPort } from './transactionMatch.port.ts';
import { FINANCE_SPENDING_SURFACES, financeNavigateAction } from './financeWorkplace.io.ts';

function readTransactionId(args: SkillRunArgs): string | null {
  const fromExtra = args.ctx.extra?.transactionId;
  if (typeof fromExtra === 'string' && fromExtra.trim().length > 0) return fromExtra.trim();
  return null;
}

export function readConfirmedMatchInput(args: SkillRunArgs): TransactionMatchConfirmedInput | null {
  const kind = args.ctx.extra?.matchKind;
  if (!isMatchKind(kind)) return null;
  if (kind === 'vendor_invoice') {
    const vendorInvoiceId =
      typeof args.ctx.extra?.vendorInvoiceId === 'string'
        ? args.ctx.extra.vendorInvoiceId.trim()
        : '';
    if (!vendorInvoiceId) return null;
    return { target: { kind, vendorInvoiceId } };
  }
  if (kind === 'recurring_expense') {
    const recurringExpenseId =
      typeof args.ctx.extra?.recurringExpenseId === 'string'
        ? args.ctx.extra.recurringExpenseId.trim()
        : '';
    if (!recurringExpenseId) return null;
    return { target: { kind, recurringExpenseId } };
  }
  const periodStart =
    typeof args.ctx.extra?.periodStart === 'string' ? args.ctx.extra.periodStart.trim() : '';
  const periodEnd =
    typeof args.ctx.extra?.periodEnd === 'string' ? args.ctx.extra.periodEnd.trim() : '';
  if (!periodStart || !periodEnd) return null;
  return { target: { kind: 'payroll_period', periodStart, periodEnd } };
}

function abstainDraft(reason: string, recoverable = false): SkillDraft {
  return {
    text: reason,
    reasoningSummary: null,
    citations: [],
    assertedClaims: [],
    taskActions: [financeNavigateAction(FINANCE_SPENDING_SURFACES.inbox, 'Open Spending › Inbox')],
    draftAction: null,
    abstained: { reason, recoverable },
  };
}

export function createTransactionMatchSkill(port: TransactionMatchPort): Skill {
  return {
    contract: TRANSACTION_MATCH_CONTRACT,

    match(message: SkillMessage, _session: SkillSession): boolean {
      return matchesTransactionMatchIntent(message.text);
    },

    async run(args: SkillRunArgs): Promise<SkillDraft> {
      const nonprofitId = args.message.nonprofitId;
      const transactionId = readTransactionId(args);
      if (!transactionId) return abstainDraft(MATCH_MISSING_TEXT, true);

      let row;
      try {
        row = await port.loadTransaction(nonprofitId, transactionId);
      } catch (err) {
        if (err instanceof TransactionMatchPortError) return abstainDraft(MATCH_MISSING_TEXT);
        throw err;
      }

      const confirmed = readConfirmedMatchInput(args);
      const decision = evaluateMatchGate(row, confirmed);
      if (decision.kind === 'missing') return abstainDraft(MATCH_MISSING_TEXT, true);
      if (decision.kind === 'already_matched') return abstainDraft(MATCH_ALREADY_TEXT, true);
      if (decision.kind === 'needs_target') return abstainDraft(MATCH_ASK_TARGET_TEXT, true);

      const target: TransactionMatchTarget = decision.target;
      const kind: MatchKind = target.kind;
      const payload: TransactionMatchWritePayload = {
        transactionId,
        nonprofitId,
        runId: args.ctx.runId ?? '',
        target,
      };

      return {
        text: renderMatchStagedText(kind),
        reasoningSummary: null,
        citations: [],
        assertedClaims: [],
        taskActions: [
          financeNavigateAction(FINANCE_SPENDING_SURFACES.inbox, 'Open Spending › Inbox'),
        ],
        draftAction: payloadToDraftAction(payload),
        abstained: null,
      };
    },

    async commit(draft: SkillDraft, _session: SkillSession): Promise<SkillCommit> {
      const payload = draftActionToMatchPayload(draft.draftAction);
      if (payload) {
        await port.matchTransaction(payload);
      }
      return {
        text: draft.text,
        citations: draft.citations,
        taskActions: draft.taskActions ?? [],
        draftAction: draft.draftAction ?? null,
      };
    },
  };
}
