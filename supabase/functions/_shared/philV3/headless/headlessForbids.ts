/**
 * Phil headless run: the widget's `forbids` list, enforced per proposed action
 * (pure). Phil always-on program, track B1 (2026-10-12).
 *
 * `allowedActions` is the allowlist that decides what a run may propose at all;
 * this is the second, independent refusal. A widget that says it never moves
 * money or never sends email is held to that even when its action list, a later
 * template edit, or a model mistake would put such an action in front of a
 * person. Each limit names the capabilities it covers:
 *
 *   move_money        stakes class `money` (stageCritic.ts STAKES_BY_CAPABILITY)
 *   send_email,
 *   send_sms          stakes class `outbound`, and the generic communications send
 *   delete_records    a capability whose name is a delete, remove or purge verb
 *   post_publicly     a capability whose name publishes or posts publicly
 *
 * `read_confidential_notes` limits reads, not actions, so it never refuses here.
 * No I/O. No `any`. No em dashes.
 */

import { stakesFor } from '../agent/stageCritic.ts';

const OUTBOUND_SENDS: ReadonlySet<string> = new Set([
  'communications.send',
  'send_email',
  'send_sms',
]);
const DELETE_VERB = /(^|[_.-])(delete|remove|purge|destroy)([_.-]|$)/i;
const PUBLIC_POST = /(^|[_.-])(publish|post_public|post_publicly)([_.-]|$)/i;

/** The first limit in `forbids` that covers `target`, or null when none does. */
export function forbiddenBy(target: string, forbids: readonly string[]): string | null {
  if (forbids.length === 0) return null;
  const stakes = stakesFor(target);
  for (const limit of forbids) {
    switch (limit) {
      case 'move_money':
        if (stakes.includes('money')) return limit;
        break;
      case 'send_email':
      case 'send_sms':
        if (stakes.includes('outbound') || OUTBOUND_SENDS.has(target)) return limit;
        break;
      case 'delete_records':
        if (DELETE_VERB.test(target)) return limit;
        break;
      case 'post_publicly':
        if (PUBLIC_POST.test(target)) return limit;
        break;
      default:
        break;
    }
  }
  return null;
}

/**
 * True when `target` moves money or reaches outside the org. Such an action
 * stays at Approve always: no install level, autonomy setting or future Auto
 * executor may run it without a person deciding.
 */
export function alwaysNeedsApproval(target: string): boolean {
  const stakes = stakesFor(target);
  return stakes.includes('money') || stakes.includes('outbound') || OUTBOUND_SENDS.has(target);
}
