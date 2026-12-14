/**
 * Phil build_card skill typed io + pure helpers (Edge / Deno runtime).
 *
 * The pure, side-effect-free surface of the "card developer" skill. Per the
 * `<skill>.io.ts` pattern this module has NO I/O, NO provider, NO DB, NO `any`. It
 * declares:
 *   - `matchesBuildCardIntent`: the card-building intent predicate (a closed
 *     keyword list "create an intake form" / "build a form" / "make a card" plus a
 *     NEGATIVE guard so a grant / mission / strategic phrase falls through to its
 *     own skill, which is registered earlier),
 *   - `CARD_PROPOSAL_SCHEMA`: the JSON schema handed to `provider.generate` via the
 *     seam's `responseSchema` field as the structured-output contract (the provider
 *     returns strict JSON cards),
 *   - `parseCardProposals`: parse the provider's reply (or a deterministic
 *     fallback) into a bounded list of raw `CardProposal[]`, tolerating a
 *     non-JSON / malformed reply by returning `[]`,
 *   - `buildCardPrompt`: the system + user prompt that instructs cite-from-context
 *     structured card authoring, and
 *   - `deterministicFormProposal`: a structural intake-form proposal the skill
 *     falls back to when the provider is absent / errors (so CI needs no live LLM).
 *
 * The provider-calling step lives in `buildCard.ts`; everything here is pure.
 *
 * Consumes the spine only via sibling modules. No cross-runtime import. No `any`.
 * No em dashes.
 */

import type { CardProposal } from '../cardBuilder.ts';
import { CARD_CAPS, CARD_FIELD_TYPES } from '../cards.io.ts';
import { composeSystemPrompt, PHIL_IDENTITY } from '../identity.ts';

// ─── Intent predicate (closed keyword list + negative guard) ─────────────────

/**
 * Card-building phrases the routing predicate recognizes. A closed list, NOT a
 * catch-all (assist remains the universal fallback for a general question). These
 * are the "build me a card / form / intake" requests v2 hardcoded as intakeForm /
 * workBuilder; v3 builds them generatively.
 */
const BUILD_CARD_INTENT_KEYWORDS: readonly string[] = [
  'intake form',
  'build a form',
  'build a card',
  'create a form',
  'create a card',
  'make a form',
  'make a card',
  'collect information',
  'collect details',
  'form to collect',
  'card for',
  'a form for',
];

/**
 * Verbs a more-specific dedicated skill owns. When one of these is present the
 * build_card predicate stands down so a grant / mission / strategic phrasing
 * routes to its own skill first (build_card is registered AFTER those skills and
 * BEFORE assist, so the guard plus registration order keeps the first-match
 * contract deterministic). `grant` / `funding` / `nofo` / `rfp` cover the grant
 * skills; `mission` / `pillar` / `aspiration` cover the mission skills.
 */
const BUILD_CARD_NEGATIVE_GUARD: readonly string[] = [
  'grant',
  'funding',
  'funder',
  'nofo',
  'rfp',
  'mission statement',
  'pillar',
  'aspiration',
];

/**
 * True when the message reads as a card-building intent AND does NOT also contain
 * a more-specific verb a dedicated skill owns. Pure, no I/O, mirroring
 * `matchesStrategizeIntent`. Never throws.
 */
export function matchesBuildCardIntent(text: string): boolean {
  const lower = text.toLowerCase();
  const guardText = lower.replace(/\bgrant[- ]funded\b/g, '');
  if (BUILD_CARD_NEGATIVE_GUARD.some((verb) => guardText.includes(verb))) return false;
  return BUILD_CARD_INTENT_KEYWORDS.some((phrase) => lower.includes(phrase));
}

// ─── Structured-output schema (the provider JSON contract) ───────────────────

/**
 * The JSON schema handed to `provider.generate({ responseSchema })` so the
 * provider returns strict card proposals. The shape mirrors `CardProposal` (loose,
 * since the builder + `validateCard` normalize + gate it). The schema bounds the
 * array length up front; `parseCardProposals` and the builder re-bound defensively.
 */
export const CARD_PROPOSAL_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    cards: {
      type: 'array',
      maxItems: CARD_CAPS.maxCards,
      items: {
        type: 'object',
        properties: {
          kind: { type: 'string', description: 'open renderer kind: form | draft | summary | cta' },
          title: { type: 'string' },
          summary: { type: 'string' },
          fields: {
            type: 'array',
            maxItems: CARD_CAPS.maxFields,
            items: {
              type: 'object',
              properties: {
                key: { type: 'string' },
                label: { type: 'string' },
                type: { type: 'string', enum: [...CARD_FIELD_TYPES] },
                required: { type: 'boolean' },
                options: { type: 'array', items: { type: 'string' } },
              },
              required: ['key', 'label', 'type'],
            },
          },
          citations: { type: 'array', items: { type: 'object' } },
        },
        required: ['kind', 'title'],
      },
    },
  },
  required: ['cards'],
};

// ─── Parse the provider reply into raw proposals ─────────────────────────────

/** Coerce one unknown array element into a raw `CardProposal`. Returns null when unusable. */
function toProposal(raw: unknown): CardProposal | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const obj = raw as Record<string, unknown>;
  const proposal: CardProposal = {};
  if (typeof obj.id === 'string') proposal.id = obj.id;
  if (typeof obj.kind === 'string') proposal.kind = obj.kind;
  if (typeof obj.title === 'string') proposal.title = obj.title;
  if (typeof obj.summary === 'string') proposal.summary = obj.summary;
  if (Array.isArray(obj.fields)) {
    // Carry the fields through loosely; boundField gates each one downstream.
    proposal.fields = obj.fields as CardProposal['fields'];
  }
  if (Array.isArray(obj.actions)) {
    proposal.actions = obj.actions as CardProposal['actions'];
  }
  if (obj.data && typeof obj.data === 'object') {
    proposal.data = obj.data as Record<string, unknown>;
  }
  if (Array.isArray(obj.citations)) {
    proposal.citations = obj.citations as CardProposal['citations'];
  }
  // A proposal with neither a kind nor a title is unusable (validateCard would
  // drop it anyway); drop early to keep the list tight.
  if (proposal.kind === undefined && proposal.title === undefined) return null;
  return proposal;
}

/**
 * Parse the provider's reply into a bounded list of raw `CardProposal[]`. The
 * model is asked for JSON `{ cards: [...] }`; a non-JSON / malformed / empty reply
 * yields `[]` (the skill then falls back or abstains). Bounded to
 * `CARD_CAPS.maxCards`. Pure; never throws.
 */
export function parseCardProposals(text: string): CardProposal[] {
  const trimmed = text.trim();
  if (trimmed.length === 0) return [];
  try {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start === -1 || end === -1 || end <= start) return [];
    const parsed = JSON.parse(trimmed.slice(start, end + 1)) as unknown;
    if (typeof parsed !== 'object' || parsed === null) return [];
    const obj = parsed as Record<string, unknown>;
    const rawCards = Array.isArray(obj.cards) ? obj.cards : [];
    const proposals: CardProposal[] = [];
    for (const raw of rawCards) {
      const proposal = toProposal(raw);
      if (proposal) proposals.push(proposal);
      if (proposals.length >= CARD_CAPS.maxCards) break;
    }
    return proposals;
  } catch {
    return [];
  }
}

// ─── Prompt ───────────────────────────────────────────────────────────────────

/**
 * Build the system + user prompt instructing structured card authoring. The model
 * is told to author a small set of cards for the request, to cite any factual
 * claim it makes about the org, and to leave a blank intake form uncited (it
 * asserts no fact). Pure.
 */
export function buildCardPrompt(request: string): { system: string; user: string } {
  const system =
    'You are Phil, building structured UI cards for one nonprofit. Return JSON ' +
    `{"cards": [...]} with at most ${CARD_CAPS.maxCards} cards. Each card has an open "kind" ` +
    '(form, draft, summary, or cta), a short "title", an optional "summary", and for a form an ' +
    'optional "fields" array (each field has "key", "label", and "type" of ' +
    'text, textarea, number, date, select, or checkbox; a select field adds "options"). ' +
    'If a card states a FACT about this organization in its summary or a pre-filled field value, ' +
    'you MUST attach at least one citation to a source you were given; if you cannot cite it, omit ' +
    'the claim. A blank intake form that only collects information asserts no fact and needs no ' +
    'citation. Do not invent data, sources, or ids. Use commas or periods, not dashes.';
  const user = `REQUEST: ${request}`;
  return { system: composeSystemPrompt(PHIL_IDENTITY, system), user };
}

// ─── Deterministic fallback ──────────────────────────────────────────────────

/**
 * Bound a label to the field label cap (matching `boundField`). Pure. */
function clampLabel(value: string): string {
  const trimmed = value.trim();
  return trimmed.length > CARD_CAPS.labelMax ? trimmed.slice(0, CARD_CAPS.labelMax) : trimmed;
}

/**
 * A deterministic STRUCTURAL intake-form proposal the skill falls back to when the
 * provider is absent / errors. It is a blank form (no summary, no pre-filled
 * values), so it asserts NO factual claim and needs NO citation; the builder emits
 * it as-is. This is what keeps build_card answerable with no live LLM in CI. The
 * request text seeds the title only (bounded), never a factual claim. Pure.
 */
export function deterministicFormProposal(request: string): CardProposal {
  const title = clampLabel(`Intake form: ${request}`) || 'Intake form';
  return {
    kind: 'form',
    title: title.length > CARD_CAPS.titleMax ? title.slice(0, CARD_CAPS.titleMax) : title,
    fields: [
      { key: 'name', label: 'Name', type: 'text', required: true },
      { key: 'email', label: 'Email', type: 'text', required: true },
      { key: 'details', label: 'Details', type: 'textarea' },
    ],
  };
}
