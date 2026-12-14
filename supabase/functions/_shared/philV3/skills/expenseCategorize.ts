import { EXPENSE_CATEGORIZE_CONTRACT } from './contracts.generated.ts'; /**
 * Phil expense_categorize skill (Edge / Deno runtime).
 *
 * A `commits_on_approve` WRITE skill that assigns a `financial_transactions` row's
 * 990 functional class (`program | management | fundraising`), WITHOUT ever writing
 * from the model loop. It makes NO model call: the gate is deterministic and the
 * target id + chosen class are pure HUMAN inputs threaded through the entrypoint.
 *
 * `run()` loads the gate row via the port, runs the pure `evaluateExpenseGate`, and:
 *   - on a missing / foreign-org row, ABSTAINS (no write, no draftAction),
 *   - on an out-of-allow-list class, ABSTAINS (no write, no draftAction),
 *   - on a chat turn with NO human-confirmed class, ABSTAINS asking which class
 *     (a categorize turn carries no approved verdict yet, mirroring grant_outcome),
 *   - on a categorizable row + a confirmed class, STAGES the assignment on
 *     `draftAction` with ZERO factual claims. The loop stages this class and never
 *     calls `commit()`.
 *
 * The actual audited `UPDATE financial_transactions SET function_type` happens ONLY in
 * `commit()`, invoked by the governed `expenseCategorizeAction.ts` after a human
 * approval, with the org scope re-asserted in SQL. `draftActionToExpensePayload`
 * rejects any class outside the three-value allow-list, so a tampered payload can
 * never write an arbitrary string.
 *
 * Consumes the spine ONLY via `../mod.ts`. No cross-runtime import. No `any`. No em
 * dashes.
 */

import type {
  Skill,
  SkillCommit,
  SkillContract,
  SkillDraft,
  SkillMessage,
  SkillRunArgs,
  SkillSession,
} from '../mod.ts';
import {
  draftActionToExpensePayload,
  evaluateExpenseGate,
  EXPENSE_ASK_CLASS_TEXT,
  EXPENSE_INVALID_CLASS_TEXT,
  EXPENSE_MISSING_TEXT,
  isFunctionType,
  matchesExpenseCategorizeIntent,
  payloadToDraftAction,
  proposalToDraftAction,
  renderCategorizeStagedText,
  rowToProposal,
  type ExpenseCategorizeConfirmedInput,
  type ExpenseCategorizeWritePayload,
  type ExpenseGateDecision,
  type ExpenseRow,
  type FunctionType,
} from './expenseCategorize.io.ts';
import {
  ExpenseCategorizePortError,
  type ExpenseCategorizePort,
} from './expenseCategorize.port.ts';

/** The declarative contract. Pure metadata the registry, validator, and evals read. */
/** Read the target transaction id from the resolved turn context (ingress resolves it). */
function readTransactionId(args: SkillRunArgs): string | null {
  const fromExtra = args.ctx.extra?.transactionId;
  if (typeof fromExtra === 'string' && fromExtra.trim().length > 0) return fromExtra.trim();
  return null;
}

/**
 * Read the human-confirmed class from the resolved turn context. The entrypoint
 * action threads it on `ctx.extra.functionType`; the chat loop never carries it (a
 * chat turn has no approved verdict yet, so it abstains asking which class). The
 * model NEVER supplies this.
 */
export function readConfirmedInput(args: SkillRunArgs): ExpenseCategorizeConfirmedInput | null {
  const raw = args.ctx.extra?.functionType;
  if (!isFunctionType(raw)) return null;
  return { functionType: raw };
}

/**
 * Whether the caller supplied a class at all, regardless of whether it is valid.
 *
 * `readConfirmedInput` collapses "nothing was chosen" and "something invalid was
 * chosen" into the same null, and those two deserve different answers: the first is
 * a question to put on a card, the second is a refusal. Keeping them apart is what
 * stops an out-of-allow-list class from being quietly re-asked as though the caller
 * had said nothing.
 */
function classWasSupplied(args: SkillRunArgs): boolean {
  const raw = args.ctx.extra?.functionType;
  return typeof raw === 'string' && raw.trim().length > 0;
}

/** An abstain draft: zero citations, zero asserted claims, no draftAction. */
function abstainDraft(reason: string, recoverable = false): SkillDraft {
  return {
    text: reason,
    reasoningSummary: null,
    citations: [],
    assertedClaims: [],
    taskActions: [],
    draftAction: null,
    abstained: { reason, recoverable },
  };
}

/**
 * Map a non-categorizable gate decision to its abstain copy. `missing` is handled
 * at the call site (it is also where `row` gets narrowed), so in practice this maps
 * `invalid_class`; the `missing` arm stays so the function is total.
 */
function abstainForDecision(decision: ExpenseGateDecision): SkillDraft {
  if (decision.kind === 'missing') return abstainDraft(EXPENSE_MISSING_TEXT, true);
  return abstainDraft(EXPENSE_INVALID_CLASS_TEXT);
}

/**
 * The expense_categorize skill, parameterized by an injected port. The port owns ALL
 * I/O; this body is the pure gate plus the staged payload assembled from human input.
 * The loop STAGES this `commits_on_approve` class and does NOT auto-call `commit()`;
 * the entrypoint action invokes `commit()` after re-running `run()`.
 */
export function createExpenseCategorizeSkill(port: ExpenseCategorizePort): Skill {
  return {
    contract: EXPENSE_CATEGORIZE_CONTRACT,

    // Specific categorize-an-expense-into-a-class predicate; pure, no I/O, no provider.
    match(message: SkillMessage, _session: SkillSession): boolean {
      return matchesExpenseCategorizeIntent(message.text);
    },

    async run(args: SkillRunArgs): Promise<SkillDraft> {
      const nonprofitId = args.message.nonprofitId;
      const transactionId = readTransactionId(args);
      if (!transactionId) return abstainDraft(EXPENSE_MISSING_TEXT, true);

      let row: ExpenseRow | null;
      try {
        row = await port.loadTransaction(nonprofitId, transactionId);
      } catch (err) {
        if (err instanceof ExpenseCategorizePortError) return abstainDraft(EXPENSE_MISSING_TEXT);
        throw err;
      }

      // A chat turn carries no confirmed class, so a bare turn asks which class on a
      // card. The entrypoint action threads the confirmed class on ctx.extra.
      const confirmed = readConfirmedInput(args);
      const decision = evaluateExpenseGate(row, confirmed?.functionType ?? null);

      // A missing row is a hard refuse regardless of the confirmed class. The
      // explicit null check is what narrows `row` for the proposal below; the gate
      // already reports `missing` for exactly this case, and both are kept so a
      // future gate change cannot silently un-narrow it.
      if (!row || decision.kind === 'missing') return abstainDraft(EXPENSE_MISSING_TEXT, true);
      // No confirmed class yet: STAGE A PROPOSAL and ask on the card.
      //
      // This used to be `abstainDraft(EXPENSE_ASK_CLASS_TEXT, true)`, which was
      // honest about the missing class and cost the turn its card: `core.ts` emits
      // an abstained draft terminally, so its `draftAction` never reaches the
      // envelope, and a RECOVERABLE abstain is additionally handed back to assist,
      // which replaces the draft outright. Either way the human got prose and had
      // to type a class Phil could already have offered as three buttons.
      //
      // The proposal is not a write and cannot become one: it carries no
      // `functionType` and rides `draftAction.proposal`, so
      // `draftActionToExpensePayload` reads null and `commit()` refuses. Same
      // contract as `grant_outcome`, whose verdict is also collected on the card.
      if (!confirmed) {
        // A class WAS supplied and it is not one of the three. Refuse; do not put a
        // card up as if nothing had been chosen.
        if (classWasSupplied(args)) return abstainDraft(EXPENSE_INVALID_CLASS_TEXT);
        return {
          text: EXPENSE_ASK_CLASS_TEXT,
          reasoningSummary: null,
          citations: [],
          assertedClaims: [],
          taskActions: [],
          draftAction: proposalToDraftAction(rowToProposal(row)),
          abstained: null,
        };
      }
      // An out-of-allow-list class refuses (defense in depth; readConfirmedInput
      // already rejects a non-FunctionType, so this is unreachable via the action).
      if (decision.kind !== 'categorizable') return abstainForDecision(decision);

      // Categorizable + confirmed: STAGE the assignment. No factual claim; the loop
      // emits a `completed` envelope carrying this draftAction and writes nothing. The
      // actual write is performed by `commit()`, invoked from the entrypoint action.
      const functionType: FunctionType = confirmed.functionType;
      const payload: ExpenseCategorizeWritePayload = {
        transactionId,
        nonprofitId,
        runId: args.ctx.runId ?? '',
        functionType,
      };

      return {
        text: renderCategorizeStagedText(functionType),
        reasoningSummary: null,
        citations: [],
        assertedClaims: [],
        taskActions: [],
        draftAction: payloadToDraftAction(payload),
        abstained: null,
      };
    },

    // Governed write: run the single gated function_type UPDATE + ONE audit row via the
    // port. Invoked by the entrypoint `expense_categorize` action (NOT by the chat loop,
    // which stages this class). The port re-asserts the org scope in SQL.
    async commit(draft: SkillDraft, _session: SkillSession): Promise<SkillCommit> {
      const payload = draftActionToExpensePayload(draft.draftAction);
      if (payload) {
        await port.categorizeExpense(payload);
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
