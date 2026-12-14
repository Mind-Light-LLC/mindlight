/**
 * ═══════════════════════════════════════════════════════════════════════════
 * SETUP TURN SHAPING: what a raised rung actually becomes on the wire
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Pure and side-effect free. `setupInterview.io.ts` decides WHETHER to raise and
 * in what SHAPE; this module turns that decision plus the composed copy into the
 * envelope pieces the client already renders.
 *
 * Two rules run through everything here:
 *
 * 1. **The model writes prose and nothing else.** `ask` and `why` arrive from the
 *    compose call. Every other field, the provider, the action label, the clarify
 *    header, is DERIVED from the row. A model that can pick the provider can pick
 *    the wrong one, and a credential card pointing at the wrong service is worse
 *    than no card.
 *
 * 2. **Nothing switches on a known `step_key`.** The live database has no
 *    constraint on `step_key` or `unlocks` (attested 2026-08-05), and rungs are
 *    added by migration, so a rung this file has never heard of has to behave
 *    sensibly. Shape comes from `cost`, the clarify header comes from `unlocks`
 *    with a default branch, and the ONLY name-keyed table is the credential
 *    provider map, whose miss case is "emit no card" rather than "guess".
 *
 * No em dashes in the composed surfaces. No `any`. No cross-runtime import.
 */

import type { SetupLadderRow } from './setupInterview.io.ts';
import type {
  PhilBlock,
  PhilClarifyOption,
  PhilClarifyQuestion,
  PhilMessage,
  PhilSetupStepBlock,
  PhilToolInventoryBlock,
  PhilToolInventoryOption,
} from './envelope.ts';
import { BLOCK_CAPS, validateBlock } from './blocks.io.ts';
import { CLARIFY_QUESTION_CAPS } from './agent/loop.ts';

/**
 * The connector a credential rung hands off to. Deliberately a small explicit
 * table rather than anything derived: this is the one place a wrong answer sends
 * somebody to the wrong company's consent screen.
 *
 * `connect_donor_crm` is absent ON PURPOSE. There are seven catalogued donor
 * CRMs and no default among them, so the provider comes from what the org has
 * already told us and is left undefined otherwise, which suppresses the card.
 *
 * The inverse of this map lives at `setupStepKeyForConnector` in
 * `src/api/domains/workspaceSetupTypes.ts`. The two runtimes cannot import each
 * other, so both sides are pinned by tests naming the same pairs.
 */
export const SETUP_STEP_PROVIDERS: Readonly<Record<string, string>> = {
  connect_bank: 'plaid',
  connect_accounting: 'quickbooks',
  enable_giving: 'stripe',
};

/** The rung whose provider is whichever CRM the org already uses. */
export const DONOR_CRM_STEP_KEY = 'connect_donor_crm';

/**
 * The donor systems the inventory offers, in the order they are shown.
 *
 * DERIVED, not composed. Rule 1 of this module says the model writes prose and
 * nothing else, and that applies with more force here than anywhere: a model
 * allowed to name the tools will eventually offer one nobody has integrated, and
 * an org that ticks it has answered a question we then cannot act on.
 *
 * Ordered by how likely a small organization is to be running it, not
 * alphabetically, because the list is scanned rather than read. The five with a
 * working connect path lead; the rest are catalogued and still worth ticking,
 * because knowing an org runs Blackbaud is what tells us to register that OAuth
 * app, and recording the answer costs nothing while the adapter catches up.
 *
 * `key` is the connector key, so the client draws the real brand mark and a
 * later turn can resolve it to a `setup_step`. `label` is how the vendor spells
 * its own name.
 */
export const DONOR_SYSTEM_OPTIONS: readonly PhilToolInventoryOption[] = [
  { key: 'littlegreenlight', label: 'Little Green Light' },
  { key: 'bloomerang', label: 'Bloomerang' },
  { key: 'donorperfect', label: 'DonorPerfect' },
  { key: 'neoncrm', label: 'Neon CRM' },
  { key: 'kindful', label: 'Kindful' },
  { key: 'salesforce', label: 'Salesforce' },
  { key: 'blackbaud', label: 'Blackbaud' },
  { key: 'mailchimp', label: 'Mailchimp' },
  { key: 'hubspot', label: 'HubSpot' },
] as const;

/**
 * The connector key a credential rung should open, or null.
 *
 * Null is a real answer and it means "emit no card": a credential step whose
 * provider cannot be resolved has no honest primary affordance, and a card with
 * a dead button is worse than staying quiet. A non-credential rung is also null,
 * because it never renders a card at all.
 */
export function providerForSetupStep(
  step: Pick<SetupLadderRow, 'step_key' | 'cost'>,
  knownCrmProvider?: string | null,
): string | null {
  if (step.cost !== 'credential') return null;
  if (step.step_key === DONOR_CRM_STEP_KEY) {
    const known = (knownCrmProvider ?? '').trim().toLowerCase();
    return known === '' ? null : known;
  }
  return SETUP_STEP_PROVIDERS[step.step_key] ?? null;
}

/** How each connector spells its own name. Used for the action label only. */
const PROVIDER_LABELS: Readonly<Record<string, string>> = {
  plaid: 'your bank',
  quickbooks: 'QuickBooks',
  financialedge: 'Financial Edge',
  stripe: 'Stripe',
  salesforce: 'Salesforce',
  bloomerang: 'Bloomerang',
  donorperfect: 'DonorPerfect',
  littlegreenlight: 'Little Green Light',
  blackbaud: 'Blackbaud',
  neoncrm: 'Neon CRM',
  kindful: 'Kindful',
};

/**
 * The primary affordance's label, derived from the provider rather than written.
 * An unmapped provider falls back to its own key capitalized, so a connector
 * added tomorrow reads as "Connect Xero" instead of breaking the card.
 */
export function setupActionLabel(provider: string): string {
  const key = provider.trim().toLowerCase();
  const label = PROVIDER_LABELS[key] ?? key.charAt(0).toUpperCase() + key.slice(1);
  return `Connect ${label}`.slice(0, BLOCK_CAPS.setupActionLabelMax);
}

/**
 * The chip header above a clarify question. The submitted reply is
 * `"<header>: <label>"` (see `PhilClarifyQuestionChips`), so this is what makes
 * the follow-up turn readable: "Financials: we run July to June".
 *
 * Derived from `unlocks`, which is unconstrained free text on the live database,
 * hence the default branch. 'Setup' is a tag, not copy.
 */
export function setupClarifyHeader(step: Pick<SetupLadderRow, 'unlocks'>): string {
  const raw = (step.unlocks ?? '').trim();
  if (raw === '') return 'Setup';
  const spaced = raw.replace(/[-_]+/g, ' ');
  const titled = spaced
    .split(' ')
    .filter((w) => w.length > 0)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
  return titled.slice(0, CLARIFY_QUESTION_CAPS.headerChars) || 'Setup';
}

/** The copy the compose call is allowed to produce, and nothing else. */
export interface SetupComposedCopy {
  /** The outcome in the org's own terms. */
  ask: string;
  /** One sentence of why, grounded in what Phil already knows about them. */
  why: string;
  /** Reply chip labels. Only read for the clarify shape. */
  replies: string[];
}

/**
 * Build the credential card. Returns null when there is no provider, which is
 * the "stay quiet" branch rather than an error: see `providerForSetupStep`.
 *
 * The block is returned UNBOUNDED; the caller runs it through `validateBlock`,
 * which is the single place caps and structure are enforced before emit.
 */
export function buildSetupStepBlock(
  step: SetupLadderRow,
  copy: SetupComposedCopy,
  provider: string | null,
): PhilSetupStepBlock | null {
  if (!provider) return null;
  return {
    kind: 'setup_step',
    stepKey: step.step_key,
    ask: copy.ask,
    why: copy.why,
    cost: step.cost,
    actionLabel: setupActionLabel(provider),
    provider,
  };
}

/**
 * Build the tool inventory for the donor-system rung.
 *
 * This is the branch that used to stay silent. `providerForSetupStep` returns
 * null for `connect_donor_crm` whenever the org has not already named a CRM,
 * because there are nine catalogued donor systems and no default among them, and
 * a credential card pointing at a guess is worse than no card. That reasoning is
 * still right about the CARD and was always wrong about the TURN: the org knows
 * the answer, and nobody ever asked them.
 *
 * So the same missing provider that suppresses the card is what selects this
 * block. One cheap multi-select replaces a guess, and its answer is what lets
 * every later rung name a real connector.
 *
 * The model supplies `ask` and `why` only. Options are the derived list above.
 * Returned UNBOUNDED; the caller runs `validateBlock`, which is the one place
 * caps and structure are enforced.
 */
export function buildToolInventoryBlock(
  step: SetupLadderRow,
  copy: SetupComposedCopy,
  options: readonly PhilToolInventoryOption[] = DONOR_SYSTEM_OPTIONS,
): PhilToolInventoryBlock | null {
  if (options.length < 2) return null;
  return {
    kind: 'tool_inventory',
    stepKey: step.step_key,
    ask: copy.ask,
    why: copy.why,
    options: [...options],
    actionLabel: 'That is everything',
    noneLabel: 'None of these',
  };
}

/**
 * Build the reply chips for a non-credential rung. Returns null when the compose
 * call did not produce enough usable options, because two chips is the point at
 * which "choose one" is a choice; one chip is a button pretending to be a
 * conversation.
 */
export function buildSetupClarifyQuestion(
  step: SetupLadderRow,
  copy: SetupComposedCopy,
): PhilClarifyQuestion | null {
  const options: PhilClarifyOption[] = [];
  for (const raw of copy.replies) {
    const label = typeof raw === 'string' ? raw.trim() : '';
    if (label === '') continue;
    if (options.some((o) => o.label.toLowerCase() === label.toLowerCase())) continue;
    options.push({ label: label.slice(0, CLARIFY_QUESTION_CAPS.labelChars) });
    if (options.length >= CLARIFY_QUESTION_CAPS.maxOptions) break;
  }
  if (options.length < CLARIFY_QUESTION_CAPS.minOptions) return null;

  const question = copy.ask.trim().slice(0, CLARIFY_QUESTION_CAPS.questionChars);
  if (question === '') return null;

  return { header: setupClarifyHeader(step), question, options };
}

// ─── Attaching to the message, without eating the turn's own answer ──────────
//
// The client renders `message.text` ONLY while `message.blocks` is empty
// (`PhilAssistantMessageBody`: `hasDisplayBlocks ? null : mainTextBody`). So the
// first block added to a text-only turn does not sit BESIDE the answer, it
// REPLACES it. Both helpers below exist to make that impossible to get wrong:
// they carry the existing text into a prose block whenever they are the ones
// turning a text turn into a block turn.

/**
 * Append a setup block to the message. Returns null when the answer would not
 * survive the move, which happens when the turn's text is longer than a prose
 * block may carry: truncating somebody's answer to make room for a setup ask is
 * exactly the trade this feature is not allowed to make, so it stays quiet
 * instead.
 *
 * Takes either setup block kind. Both are subject to the same hazard for the
 * same reason (the client renders `text` only while `blocks` is empty), so
 * widening this rather than writing a second nearly-identical helper is what
 * keeps the text-carrying rule in ONE place.
 */
export function withSetupCard(
  message: PhilMessage,
  block: PhilSetupStepBlock | PhilToolInventoryBlock,
): PhilMessage | null {
  const validated = validateBlock(block);
  if (!validated) return null;

  const existing = Array.isArray(message.blocks) ? message.blocks : [];
  const text = message.text.trim();
  const blocks: PhilBlock[] = [...existing];

  if (existing.length === 0 && text !== '') {
    if (text.length > BLOCK_CAPS.proseMarkdownMax) return null;
    const carried = validateBlock({ kind: 'prose', markdown: text });
    if (!carried) return null;
    blocks.push(carried);
  }

  blocks.push(validated);
  if (blocks.length > BLOCK_CAPS.maxBlocks) return null;
  return { ...message, blocks };
}

/**
 * Append one short paragraph of setup prose. On a text-only turn it joins the
 * answer text, which is where prose belongs; on a turn that already renders
 * blocks it becomes another prose block, because text would not be shown.
 */
export function withSetupProse(message: PhilMessage, prose: string): PhilMessage | null {
  const paragraph = prose.trim();
  if (paragraph === '') return null;

  const existing = Array.isArray(message.blocks) ? message.blocks : [];
  if (existing.length === 0) {
    const text = message.text.trim();
    return { ...message, text: text === '' ? paragraph : `${text}\n\n${paragraph}` };
  }

  const block = validateBlock({ kind: 'prose', markdown: paragraph });
  if (!block) return null;
  if (existing.length + 1 > BLOCK_CAPS.maxBlocks) return null;
  return { ...message, blocks: [...existing, block] };
}
