/**
 * Deterministic Form 990 tax-filing vs audited financials provenance guard for
 * `grant_draft` (Edge / Deno).
 *
 * Keeps the honest distinction between IRS Form 990 tax-return figures /
 * unverified `annual_revenue` size signals and audited financial statements,
 * live books, or board-approved budgets. Audited financial statement chunks
 * and confirmed financial assertions in the organization corpus cleanly satisfy
 * funder-facing financial grounding; when only Form 990 or size-signal figures
 * exist, emits an explicit placeholder / abstention note.
 *
 * Pure; no I/O, no provider, no DB, no `any`, no em dashes.
 */

import type { GrantDraftSourcePack, NofoQuestion } from './grantDraft.types.ts';

const BOOKS_BACKED_FINANCIAL_RE =
  /\b(?:(?:organizational|organisation|organization(?:'s)?|operating|annual|agency|board[- ]approved|current(?:\s+fiscal)?)\s+(?:operating\s+)?budget|(?:organizational|organisation|organization(?:'s)?|agency)\s+financials?|audit(?:ed)?\s+(?:financials?|financial\s+statements?|accounts?|reports?|revenues?(?:\s*(?:\/|and)\s*expenses?)?|expenses?)|independent\s+audit|balance\s+sheet|financial\s+(?:statements?|position|records?|reports?|overview|summary|attachments?)|statement\s+of\s+(?:financial\s+position|activities|functional\s+expenses|cash\s+flows)|income\s+statement|profit\s+and\s+loss)\b/i;

const SUMMARY_990_RE =
  /^\s*(?:#\s*)?Financial Summary\s*(?::|\u2014|-|$)|Figures (?:in this summary come|are drawn) from .*public IRS Form 990|Revenue on record \(size signal, not a funder-facing budget figure\)/im;

const FORM_990_ONLY_RE =
  /\b(?:form\s*990|irs\s*990|990-pf|990-ez|propublica|public\s+tax\s+(?:filing|return))\b/i;

const BOOKS_TEXT_RE =
  /\b(?:audited\s+(?:financial|statements?|reports?|revenues?|expenses?|results?|totals?|numbers?|figures?)|independent\s+audit(?:or(?:'s|s')?)?|auditor(?:'s|s')?\s+report|unmodified\s+opinion|unqualified\s+opinion|(?:annual|financial|single|cpa|gaap)\s+audit|\bfy\s*\d{2,4}\s+audit\b|balance\s+sheet|board[- ]approved\s+(?:operating\s+)?budget|operating\s+budget|live\s+books|general\s+ledger|trial\s+balance|profit\s+and\s+loss|quickbooks(?:\s+online)?|xero|plaid|statement\s+of\s+(?:financial\s+position|activities|functional\s+expenses|cash\s+flows)|net\s+assets\s+with(?:out)?\s+donor\s+restrictions|income\s+statement)\b/i;

const AUDIT_OR_BOOKS_ANCHOR_RE =
  /\b(?:audited\s+(?:financial|statements?|reports?|revenues?|expenses?)|independent\s+audit(?:or)?|auditor(?:'s|s')?\s+report|unmodified\s+opinion|unqualified\s+opinion|statement\s+of\s+(?:financial\s+position|activities|functional\s+expenses|cash\s+flows)|cpa\b|gaap\b|quickbooks|xero|plaid|board[- ]approved)\b/i;

const FIN_KEY_RE =
  /\b(?:financial|budget|audit|revenue|expense|asset|balance_sheet|books|quickbooks|operating_reserve)\b/i;

const CONFIRMED_TBL_RE =
  /^(?:financial_transactions|trial_balance_lines|org_financial_statements|nonprofit_budgets|audited_financials)$/;

/** Concise missing-fact description surfaced on `missingFactPlaceholders` for financial sections. */
export const FINANCIAL_MISSING_FACT_LABEL =
  'latest independent audit (California requires an independent audit at $2M or more in gross revenue) or, below that threshold, a QuickBooks Online connection and the board-approved budget';

/** Explicit `[MISSING FACT: ...]` placeholder token for ungrounded financial sections. */
export const FINANCIAL_MISSING_FACT_PLACEHOLDER = `[MISSING FACT: ${FINANCIAL_MISSING_FACT_LABEL}]`;

export const FINANCIAL_ABSTENTION_NOTE =
  'I cannot state public IRS Form 990 tax-filing figures as your operating budget or audited financials. ' +
  'Provide your latest independent audit (California requires an independent audit at $2M or more in gross revenue) ' +
  'or, below that threshold, connect QuickBooks Online and provide your board-approved budget.';

export const FINANCIAL_REVIEW_NOTE =
  'Review required: public IRS tax-filing figures cannot be stated as your operating budget or audited financials. ' +
  'Provide your latest independent audit (California requires an independent audit at two million dollars or more in gross revenue) ' +
  'or, below that threshold, connect QuickBooks Online and provide your board-approved budget.';

/** True when `question` asks for organizational financials, operating budget, or audited revenue/expenses. */
export function requiresBooksBackedFinancials(question: NofoQuestion): boolean {
  return BOOKS_BACKED_FINANCIAL_RE.test(
    [question.section ?? '', question.text, question.requirements ?? ''].join(' '),
  );
}

function isNon990BooksChunk(snippet: string): boolean {
  if (SUMMARY_990_RE.test(snippet)) return false;
  if (!BOOKS_TEXT_RE.test(snippet)) return false;
  if (
    FORM_990_ONLY_RE.test(snippet) &&
    /\b(?:rather than|must not|cannot be stated|not audited)\b/i.test(snippet)
  ) {
    return false;
  }
  if (FORM_990_ONLY_RE.test(snippet) && !AUDIT_OR_BOOKS_ANCHOR_RE.test(snippet)) {
    return false;
  }
  return true;
}

/** True when `pack` contains an audited financial, books, or board-budget chunk or confirmed assertion. */
export function packHasConfirmedFinancialSource(pack: GrantDraftSourcePack): boolean {
  const raw = 'assertions' in pack ? (pack as { assertions?: unknown }).assertions : undefined;
  const pick = (r: Record<string, unknown>, keys: string[]) =>
    keys.map((k) => String(r[k] ?? '')).join(' ');

  const okAssert =
    Array.isArray(raw) &&
    raw.some((x) => {
      if (!x || typeof x !== 'object') return false;
      const r = x as Record<string, unknown>;
      if (r.confirmed === false) return false;
      const confirmed =
        r.confirmed === true ||
        (r.licensesOrgClaim === true && r.providedOrInferred !== 'inferred') ||
        /^(?:confirmed|verified|L1|L2|L3)$/i.test(String(r.status ?? r.verification_level ?? ''));
      if (!confirmed) return false;
      const srcLabel = pick(r, ['source', 'provenance', 'sourceKind']);
      const bodyText = pick(r, ['statement', 'content', 'value']);
      if (FORM_990_ONLY_RE.test(srcLabel) || /990/i.test(srcLabel)) return false;
      if (SUMMARY_990_RE.test(bodyText)) return false;
      if (FORM_990_ONLY_RE.test(bodyText) && !AUDIT_OR_BOOKS_ANCHOR_RE.test(bodyText)) {
        return false;
      }
      return (
        FIN_KEY_RE.test(
          pick(r, ['domain', 'category', 'field', 'field_key', 'key', 'statement', 'content']),
        ) || BOOKS_TEXT_RE.test(bodyText)
      );
    });

  const okLedger = pack.ledger.some((e) => {
    if (SUMMARY_990_RE.test(e.snippet)) return false;
    const kind: string = e.citation.kind;
    if (kind === 'assertion') {
      return (
        isNon990BooksChunk(e.snippet) ||
        (!FORM_990_ONLY_RE.test(e.snippet) && FIN_KEY_RE.test(e.snippet))
      );
    }
    if (e.citation.kind === 'chunk') {
      if (/^org-fact:[^:]+:profile-/.test(e.citation.chunkId)) return false;
      if (isNon990BooksChunk(e.snippet)) return true;
      return (
        /^org-fact:(?:budget|financial|audit):(?:fact|assertion)-/.test(e.citation.chunkId) &&
        !FORM_990_ONLY_RE.test(e.snippet) &&
        FIN_KEY_RE.test(e.snippet)
      );
    }
    if (e.citation.kind !== 'ledger') return false;
    const t = e.citation.table.toLowerCase();
    if (/990/.test(t)) return false;
    if (CONFIRMED_TBL_RE.test(t)) return true;
    return (
      /^(?:org_assertions|nonprofit_field_facts)$/.test(t) &&
      (isNon990BooksChunk(e.snippet) ||
        (!FORM_990_ONLY_RE.test(e.snippet) &&
          (BOOKS_TEXT_RE.test(e.snippet) || FIN_KEY_RE.test(e.snippet))))
    );
  });

  return okAssert || okLedger || pack.chunks.some((c) => isNon990BooksChunk(c.snippet));
}

/** System-prompt directive keeping Form 990 revenue distinct from audited financials and operating budgets. */
export function buildFinancialSectionDirective(
  pack: GrantDraftSourcePack,
  question: NofoQuestion,
): string {
  if (!requiresBooksBackedFinancials(question)) return '';
  if (packHasConfirmedFinancialSource(pack)) {
    return (
      ' FINANCIAL PROVENANCE RULE: Ground organizational financials and operating budget figures in the ' +
      'audited financial statements, board-approved budget, or live books in the SOURCE PACK, and keep ' +
      'any IRS Form 990 tax-filing revenue clearly distinguished from audited financials.'
    );
  }
  return (
    ' FINANCIAL HONESTY RULE: This section asks for organizational financials, an operating budget, ' +
    'or audited revenue/expenses, and the SOURCE PACK contains NO confirmed books-backed source, ' +
    'board-approved budget, audited financial statement, or confirmed financial assertion. ' +
    'You MUST NOT state any IRS Form 990 figure or profile revenue size signal as the operating budget ' +
    `or audited financials. Emit ${FINANCIAL_MISSING_FACT_PLACEHOLDER} instead of any Form 990 number.`
  );
}
