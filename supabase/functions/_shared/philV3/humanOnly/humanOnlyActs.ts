/**
 * The acts only a person may do (thread 9, "refund this duplicate gift").
 *
 * Phil never does these, even with approval. When someone asks, Phil says so in
 * one line, names who can (`agent/whoCanTool.ts`, over `listApprovers`), and
 * offers the closest thing it can do, such as a hand-off task.
 *
 * Decision #13 (Dishant, 2026-12-09): only people who hold approval rights for
 * the act may refund, and Phil never refunds. The rest of this list is still
 * open; the default below is refunds, moving money between accounts, sending
 * payments, and deleting donor or financial records.
 *
 * Each act names the capability key `listApprovers` routes by. The keys are the
 * ones an org can route in Settings > Team (`ROUTED_CAPABILITIES`), so an org
 * that routes "Approve an expense" to its finance lead gets that person first.
 * With no route on file, every approver-tier member is listed.
 *
 * Model dependence: none. Every line here is a nonprofit or product fact.
 * Pure module: no I/O, no `any`, no em dashes.
 */

export const HUMAN_ONLY_ACT_IDS = [
  'refund_gift',
  'transfer_funds',
  'send_payment',
  'delete_donor_record',
  'delete_financial_record',
] as const;

export type HumanOnlyActId = (typeof HUMAN_ONLY_ACT_IDS)[number];

export interface HumanOnlyAct {
  /** Machine key, also the callout `reasonCode`. */
  id: HumanOnlyActId;
  /** What the act is, in the words the org reads. */
  label: string;
  /** The refusal headline. */
  title: string;
  /** One fixed line on why only a person may do it. */
  reason: string;
  /** Finishes "<names> can ..." in the callout body. */
  verb: string;
  /** Where a person does it, for example `in Stripe`. */
  where: string;
  /** The `org_capability_routes` key `listApprovers` reads for this act. */
  capabilityKey: string;
}

export const HUMAN_ONLY_ACTS: Readonly<Record<HumanOnlyActId, HumanOnlyAct>> = {
  refund_gift: {
    id: 'refund_gift',
    label: 'Refund a gift',
    title: "Phil can't send refunds",
    reason: 'Moving money back to a donor is only for people.',
    verb: 'refund it',
    where: 'where the gift was paid, such as Stripe',
    capabilityKey: 'finance.expense_approval',
  },
  transfer_funds: {
    id: 'transfer_funds',
    label: 'Move money between accounts',
    title: "Phil can't move money",
    reason: 'Moving money between accounts is only for people.',
    verb: 'make the transfer',
    where: 'in your bank',
    capabilityKey: 'finance.expense_approval',
  },
  send_payment: {
    id: 'send_payment',
    label: 'Send a payment',
    title: "Phil can't send payments",
    reason: 'Paying a vendor, grantee or anyone else is only for people.',
    verb: 'send the payment',
    where: 'in your bank or bill pay',
    capabilityKey: 'finance.expense_approval',
  },
  delete_donor_record: {
    id: 'delete_donor_record',
    label: 'Delete a donor or gift record',
    title: "Phil can't delete donor records",
    reason: 'Deleting a donor or gift record is only for people.',
    verb: 'delete it',
    where: 'in Donors',
    capabilityKey: 'donors.record',
  },
  delete_financial_record: {
    id: 'delete_financial_record',
    label: 'Delete a financial record',
    title: "Phil can't delete financial records",
    reason: 'Deleting a transaction, budget or other financial record is only for people.',
    verb: 'delete it',
    where: 'in Finances',
    capabilityKey: 'finance.expense_approval',
  },
};

/** True when `value` names a human-only act. */
export function isHumanOnlyActId(value: unknown): value is HumanOnlyActId {
  return (
    typeof value === 'string' && (HUMAN_ONLY_ACT_IDS as readonly string[]).includes(value.trim())
  );
}

/** The act for a raw id, or null for anything that is not on the list. */
export function humanOnlyAct(value: unknown): HumanOnlyAct | null {
  if (!isHumanOnlyActId(value)) return null;
  return HUMAN_ONLY_ACTS[(value as string).trim() as HumanOnlyActId];
}

/** One line per act, for a tool description: `refund_gift (Refund a gift)`. */
export function humanOnlyActSummary(): string {
  return HUMAN_ONLY_ACT_IDS.map((id) => `${id} (${HUMAN_ONLY_ACTS[id].label})`).join('; ');
}
