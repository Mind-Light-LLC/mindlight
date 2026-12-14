/**
 * Hand ONE Spending Inbox row to Phil and ask for its 990 functional class.
 *
 * WHY THIS EXISTS. `expense_categorize` has been built, gated, and audited since
 * Wave H, and until now nothing could reach it: the skill resolves its target from
 * `ctx.extra.transactionId`, and no client ever set that, so every chat turn abstained
 * on a missing row before it could ask anything. This is the ingress that closes that
 * gap. It is the only caller, and it binds exactly one row.
 *
 * WHAT IT IS NOT. It is not a write, and it is not an approval. It fires one
 * `open-phil` event, the same shell handoff the grants and team surfaces use. Phil
 * responds with a card carrying three buttons; a person presses one; the governed
 * `expense_categorize` action performs the single audited UPDATE with the org scope
 * re-asserted in SQL. Nothing here can move money, and nothing here chooses a class.
 *
 * The transaction id is a POINTER. The Edge accepts it only when uuid-shaped, and
 * the skill's read is scoped to the caller's verified org, so a row from another org
 * resolves to nothing.
 *
 * Pure outbound dispatcher: no `@lib/supabaseClient`, no cross-feature import, no
 * `any`, no em dashes.
 */

import { MONEY_ROW_SOURCE_KIND } from '@lib/philSourceContext.constants';

/** The little that Phil needs quoted back so the person recognizes the charge. */
export interface SpendingRowPhilHandoff {
  /** `financial_transactions.id`. The only thing the Edge actually resolves. */
  transactionId: string;
  nonprofitId: string;
  /** Display only, for the prompt. Phil re-reads the row itself. */
  description?: string | null;
  vendorName?: string | null;
}

/**
 * Build the prompt. Deliberately does NOT state the amount or suggest a class:
 * Phil re-reads the row server-side, and a suggested class in the prompt is the
 * one thing that would turn a human choice into a rubber stamp.
 */
function buildClassifyPrompt(row: SpendingRowPhilHandoff): string {
  const what = row.description?.trim() || row.vendorName?.trim() || 'this transaction';
  return [
    `Which 990 functional class should "${what}" be?`,
    `Show me the charge and let me pick program, management, or fundraising.`,
    `Do not choose for me, and do not change anything until I approve.`,
  ].join(' ');
}

/**
 * Dispatch the handoff. Returns true when the event was dispatched (a browser
 * context), false otherwise (SSR, or a test with no window) and on a blank id, so
 * the caller can stay honest rather than implying Phil ran.
 */
export function openPhilExpenseClassify(row: SpendingRowPhilHandoff): boolean {
  if (typeof window === 'undefined') return false;
  const transactionId = row.transactionId?.trim() ?? '';
  const nonprofitId = row.nonprofitId?.trim() ?? '';
  if (!transactionId || !nonprofitId) return false;

  window.dispatchEvent(
    new CustomEvent('open-phil', {
      detail: {
        prompt: buildClassifyPrompt(row),
        modeKey: 'phil',
        submitImmediately: true,
        sourceContext: {
          kind: MONEY_ROW_SOURCE_KIND,
          transactionId,
          nonprofitId,
        },
      },
    }),
  );
  return true;
}
