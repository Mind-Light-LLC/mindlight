/**
 * The human-only refusal callout (thread 9): one fixed line on why Phil can't,
 * who can by name, and where they do it.
 *
 * Built from the `who_can_do` read (`agent/whoCanTool.ts`). Names are allowed
 * under decision #6. The block matches the `callout` contract with tone `block`
 * (T8): `who`, `where` and `reasonCode` are bounded again on the wire by
 * `boundCalloutHandoff`, so the cap here only keeps the body honest about how
 * many names it shows.
 *
 * Pure module: no I/O, no `any`, no em dashes.
 */

import type { PhilV3CalloutBlock, PhilV3CalloutPerson } from '../envelope.ts';
import type { HumanOnlyAct } from './humanOnlyActs.ts';

/** Most names one refusal shows. Matches `CALLOUT_HANDOFF_CAPS.maxWho`. */
export const HUMAN_ONLY_MAX_NAMED = 6;

/** One person who holds approval rights for the act. */
export interface HumanOnlyPerson {
  name: string;
  /** Operator role, for example `admin`. */
  role: string;
  profileId: string;
  /** True when this person is the one asking. */
  isAsker: boolean;
}

const ROLE_LABELS: Readonly<Record<string, string>> = {
  owner: 'Owner',
  admin: 'Admin',
  approver: 'Approver',
};

/** The role in the words the org reads; unknown roles are shown capitalised. */
export function roleLabel(role: string): string {
  const key = role.trim().toLowerCase();
  if (ROLE_LABELS[key]) return ROLE_LABELS[key];
  if (!key) return '';
  return key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, ' ');
}

/** "Dev Patel", "Dev Patel and you", "Ana, Dev and 2 others". */
export function namesPhrase(people: readonly HumanOnlyPerson[], hiddenCount: number): string {
  const others = people.filter((p) => !p.isAsker).map((p) => p.name);
  const parts = people.some((p) => p.isAsker) ? [...others, 'you'] : others;
  if (hiddenCount > 0) parts.push(hiddenCount === 1 ? '1 other' : `${hiddenCount} others`);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0];
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

function capitalise(text: string): string {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

/** The callout body: reason, then who can and where, or that nobody can yet. */
export function humanOnlyBody(
  act: HumanOnlyAct,
  people: readonly HumanOnlyPerson[],
  hiddenCount: number,
): string {
  const names = namesPhrase(people, hiddenCount);
  if (!names) {
    return (
      `${act.reason} No one on the team holds approval rights for this yet. ` +
      'An owner can set that in Settings > Team.'
    );
  }
  return `${act.reason} ${capitalise(names)} can ${act.verb} ${act.where}.`;
}

/** The `block` tone callout for one human-only act. */
export function humanOnlyCallout(
  act: HumanOnlyAct,
  people: readonly HumanOnlyPerson[],
  hiddenCount = 0,
): PhilV3CalloutBlock {
  const shown = people.slice(0, HUMAN_ONLY_MAX_NAMED);
  const hidden = hiddenCount + (people.length - shown.length);
  const who: PhilV3CalloutPerson[] = shown.map((p) => {
    const person: PhilV3CalloutPerson = { name: p.name, profileId: p.profileId };
    const role = roleLabel(p.role);
    if (role) person.role = role;
    return person;
  });
  const block: PhilV3CalloutBlock = {
    kind: 'callout',
    tone: 'block',
    title: act.title,
    body: humanOnlyBody(act, shown, hidden),
    where: act.where,
    reasonCode: act.id,
  };
  if (who.length > 0) block.who = who;
  return block;
}
