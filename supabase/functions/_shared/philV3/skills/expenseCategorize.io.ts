/**
 * Phil expense_categorize skill typed io + pure helpers (Edge / Deno runtime).
 *
 * Pure type + helper module for the `commits_on_approve` write skill (mirrors
 * grantOutcome.io.ts): no runtime I/O, no provider, no DB, no `any`. It owns:
 *   - `matchesExpenseCategorizeIntent` (a categorize intent cue + an expense noun; the
 *     functional class is NOT required, it is what the caller is asking for),
 *   - the human-confirmed `ExpenseCategorizeConfirmedInput` (never model-supplied),
 *   - the loaded gate row `ExpenseRow`,
 *   - the `ExpenseCategorizeWritePayload` whose `functionType` is the closed
 *     `FunctionType` union, so a tampered arbitrary class is UNREPRESENTABLE,
 *   - the pure `evaluateExpenseGate` deterministic gate,
 *   - `draftActionToExpensePayload`, which REJECTS any `function_type` outside the
 *     three-value allow-list and any missing / non-string org id, and
 *   - the bounded, em-dash-free copy.
 *
 * The write mutates ONLY `financial_transactions.function_type`; no amount, program,
 * or donor field is ever touched. No cross-runtime import. No `any`. No em dashes.
 */

import { FUNCTION_TYPES, isFunctionType, type FunctionType } from './functionalExpense.io.ts';

export { FUNCTION_TYPES, isFunctionType };
export type { FunctionType };

// ─── Routing predicate ─────────────────────────────────────────────────────────

/**
 * Categorize / classify intent cues. Multi-character words that are safe as a
 * substring live here; short or ambiguous tokens go in `CATEGORIZE_WORD_CUES` so
 * they only match on a word boundary ('tag' must not fire on 'stage', and 'file'
 * must not fire on 'profile').
 */
const CATEGORIZE_VERBS: readonly string[] = [
  'categorize',
  'categorise',
  'categorization',
  'categorisation',
  'classify',
  'reclassify',
  'set the function',
  'set function type',
];

/** Intent cues matched on a word boundary only. */
const CATEGORIZE_WORD_CUES: readonly string[] = [
  'tag',
  'assign',
  'file',
  'bucket',
  'category',
  'categories',
];

/** Expense / transaction nouns the predicate requires alongside the intent cue. */
const EXPENSE_NOUNS: readonly string[] = [
  'expense',
  'transaction',
  'spend',
  'cost',
  'payment',
  'bill',
  'charge',
  'receipt',
  'purchase',
];

/** Word-boundary containment for the ambiguous short cues. */
function hasWordCue(lower: string, cues: readonly string[]): boolean {
  return cues.some((cue) => new RegExp(`\\b${cue}\\b`).test(lower));
}

/**
 * The expense_categorize `match()` predicate: true when the message asks to put an
 * expense / transaction into a class.
 *
 * It requires an intent cue AND an expense noun, and deliberately does NOT require
 * the caller to name the functional class. Naming the class was the old third
 * conjunct, and it was wrong by construction: the class is precisely what the user
 * is asking Phil to determine, so no natural phrasing ("categorize this expense for
 * me") could ever satisfy it and every such turn fell through to `assist`, which
 * cannot serve it. Two conjuncts still keep this ahead of the broad catch-alls
 * without colliding with any grant / donor skill, and the finance READ skills are
 * registered BEFORE this one, so they keep their turns regardless.
 *
 * Safety is unchanged: a chat turn carries no human-confirmed class, so `run()`
 * abstains and ASKS which class. Matching more turns stages nothing extra; it
 * replaces a dead end with the question the user was owed. Pure, no I/O.
 */
export function matchesExpenseCategorizeIntent(text: string): boolean {
  const lower = text.toLowerCase();
  const hasIntent =
    CATEGORIZE_VERBS.some((v) => lower.includes(v)) || hasWordCue(lower, CATEGORIZE_WORD_CUES);
  if (!hasIntent) return false;
  return EXPENSE_NOUNS.some((n) => lower.includes(n));
}

// ─── Human-confirmed input (never model-supplied) ──────────────────────────────

/**
 * The HUMAN-CONFIRMED categorization. The model produces NONE of these fields: the
 * target transaction id and the chosen class arrive on the entrypoint request body
 * (human input), exactly as grant_outcome's verdict does.
 */
export interface ExpenseCategorizeConfirmedInput {
  /** The chosen functional class; must be one of the three allowed values. */
  functionType: FunctionType;
}

// ─── Loaded row (the gate columns only) ────────────────────────────────────────

/**
 * The gate columns the categorize read needs, plus the display columns a proposal
 * card needs to name the charge. The display four are OPTIONAL so an older fake
 * (and every existing test) still satisfies the type; a card that has none of them
 * falls back to the id, which is honest but not useful, so the real port reads them.
 *
 * None of these four is ever written. They exist so a human is asked
 * "classify this $412.80 Sysco charge from Aug 12" rather than
 * "classify transaction 8f2c...".
 */
export interface ExpenseRow {
  transactionId: string;
  /** The current function_type, or null when untagged. */
  functionType: string | null;
  /** Display only. `financial_transactions.description`. */
  description?: string | null;
  /** Display only. `financial_transactions.amount`, a numeric. */
  amount?: number | null;
  /** Display only. `financial_transactions.transaction_date`, a date. */
  transactionDate?: string | null;
  /** Display only. `financial_transactions.vendor_name`. */
  vendorName?: string | null;
}

// ─── Proposal (a staged ASK, carrying no class) ────────────────────────────────

/**
 * What a chat turn stages when it has resolved a real row but the human has not
 * chosen a class yet. It is deliberately NOT a write payload: it carries no
 * `functionType`, and it rides `draftAction.proposal` rather than
 * `draftAction.payload`, so `draftActionToExpensePayload` reads it as absent and
 * `commit()` refuses. The class can only enter through the human's choice on the
 * card, threaded back as `ctx.extra.functionType` by the governed action.
 *
 * This mirrors `grant_outcome`, where the verdict and the amount are collected on
 * the card and are never read out of anything the model staged.
 */
export interface ExpenseCategorizeProposal {
  transactionId: string;
  /** The class it already carries, so the card can say "currently management". */
  currentFunctionType: string | null;
  description: string | null;
  amount: number | null;
  transactionDate: string | null;
  vendorName: string | null;
}

/** Build the proposal from a loaded row. Pure. */
export function rowToProposal(row: ExpenseRow): ExpenseCategorizeProposal {
  return {
    transactionId: row.transactionId,
    currentFunctionType: row.functionType,
    description: typeof row.description === 'string' ? row.description : null,
    amount: typeof row.amount === 'number' && Number.isFinite(row.amount) ? row.amount : null,
    transactionDate: typeof row.transactionDate === 'string' ? row.transactionDate : null,
    vendorName: typeof row.vendorName === 'string' ? row.vendorName : null,
  };
}

/**
 * Encode a proposal onto the bounded `draftAction` mirror. The `kind` matches the
 * write mirror so one client parser handles both, and the absent `payload` is what
 * makes it uncommittable.
 */
export function proposalToDraftAction(
  proposal: ExpenseCategorizeProposal,
): Record<string, unknown> {
  return {
    kind: 'expense_categorize',
    transactionId: proposal.transactionId,
    proposal: proposal as unknown as Record<string, unknown>,
  };
}

// ─── Write payload (the EXACT column the UPDATE touches) ───────────────────────

/**
 * The categorize write payload. The port UPDATEs ONLY `function_type` on the
 * identified row. `functionType` is the closed `FunctionType` union, so an arbitrary
 * string is UNREPRESENTABLE by construction (defense in depth behind the decode).
 */
export interface ExpenseCategorizeWritePayload {
  transactionId: string;
  nonprofitId: string;
  /** For the audit source attribution. */
  runId: string;
  /** program | management | fundraising ONLY. */
  functionType: FunctionType;
}

/** The port's write result: whether the gated UPDATE matched a row + the audit row id. */
export interface ExpenseCategorizeWriteResult {
  categorized: boolean;
  transactionId: string | null;
  auditId: string | null;
}

// ─── The categorize gate (pure) ────────────────────────────────────────────────

/**
 * The gate result. `categorizable` is the ONLY decision that authorizes a write; a
 * missing row and an out-of-allow-list class each refuse (no write).
 */
export type ExpenseGateDecision =
  { kind: 'categorizable' } | { kind: 'missing' } | { kind: 'invalid_class' };

/**
 * The pure gate. A missing row (also a foreign-org row, which the port loads as null
 * because the read is org-scoped) is `missing`; a requested class outside the
 * three-value allow-list is `invalid_class`; otherwise the row is `categorizable`.
 * Pure; never throws.
 */
export function evaluateExpenseGate(
  row: ExpenseRow | null,
  requestedClass: string | null,
): ExpenseGateDecision {
  if (!row) return { kind: 'missing' };
  if (!isFunctionType(requestedClass)) return { kind: 'invalid_class' };
  return { kind: 'categorizable' };
}

// ─── Draft-action encode / decode ──────────────────────────────────────────────

/** Encode the staged payload onto the bounded `draftAction` mirror for the envelope + commit. */
export function payloadToDraftAction(
  payload: ExpenseCategorizeWritePayload,
): Record<string, unknown> {
  return {
    kind: 'expense_categorize',
    transactionId: payload.transactionId,
    payload: payload as unknown as Record<string, unknown>,
  };
}

/**
 * Decode the staged payload back from `draftAction` for `commit()`. Null when absent
 * or shape-invalid. The decode REJECTS any `functionType` not in the three-value
 * allow-list and any missing / non-string id, so a tampered payload can never write
 * an arbitrary string or cross an org boundary.
 */
export function draftActionToExpensePayload(
  draftAction: Record<string, unknown> | null | undefined,
): ExpenseCategorizeWritePayload | null {
  if (!draftAction || draftAction.kind !== 'expense_categorize') return null;
  const payload = draftAction.payload;
  if (typeof payload !== 'object' || payload === null) return null;
  const p = payload as Record<string, unknown>;
  if (!isFunctionType(p.functionType)) return null;
  if (
    typeof p.transactionId !== 'string' ||
    p.transactionId.trim().length === 0 ||
    typeof p.nonprofitId !== 'string' ||
    p.nonprofitId.trim().length === 0 ||
    typeof p.runId !== 'string'
  ) {
    return null;
  }
  return {
    transactionId: p.transactionId,
    nonprofitId: p.nonprofitId,
    runId: p.runId,
    functionType: p.functionType,
  };
}

// ─── User-visible copy (bounded, em-dash-free, no domain) ──────────────────────

const EM_DASH = String.fromCharCode(0x2014);
const EXPENSE_TEXT_MAX = 240;

/** Strip any em dash and bound a user-visible string. Pure; never throws. */
export function boundExpenseText(value: string): string {
  const stripped = value.includes(EM_DASH) ? value.split(EM_DASH).join(', ') : value;
  const trimmed = stripped.trim();
  return trimmed.length > EXPENSE_TEXT_MAX ? trimmed.slice(0, EXPENSE_TEXT_MAX) : trimmed;
}

/** The list of allowed classes, for the "which class" copy. */
const ALLOWED_CLASSES_TEXT = FUNCTION_TYPES.join(', ');

/** Copy asking which class (a chat turn with no confirmed class stages nothing). */
export const EXPENSE_ASK_CLASS_TEXT = boundExpenseText(
  `Which functional class should this expense be, ${ALLOWED_CLASSES_TEXT}? Confirm one and I will tag it.`,
);

/** Copy for a missing / foreign-org row. */
export const EXPENSE_MISSING_TEXT = boundExpenseText(
  'I could not find that transaction in your workspace to categorize.',
);

/** Copy for an out-of-allow-list class. */
export const EXPENSE_INVALID_CLASS_TEXT = boundExpenseText(
  `That is not a functional class I can assign. Use one of ${ALLOWED_CLASSES_TEXT}.`,
);

/** The staged-confirmation copy (no write yet; the governed action performs it). */
export function renderCategorizeStagedText(functionType: FunctionType): string {
  return boundExpenseText(
    `Ready to tag this expense as ${functionType}. This only changes its functional class; no amount or fund moves.`,
  );
}

/** The source_attribution prefix the write's audit row carries. */
export const EXPENSE_SOURCE_PREFIX = 'phil:expense_categorize:' as const;

/** Build the documented `phil:expense_categorize:<run_id>` attribution string. */
export function expenseSourceAttribution(runId: string): string {
  return `${EXPENSE_SOURCE_PREFIX}${runId}`;
}
