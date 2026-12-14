/**
 * Ask-first v2 (org flag `phil.ask_first_v2`): the running creation draft and the
 * per-turn question shaping that goes with it.
 *
 * When a person asks Phil to create one of the six core items, the draft lists that
 * item's fields (the facet list in creationDiscovery.io.ts, a nonprofit fact, not a
 * model one) and fills each from what the person already said:
 *   - an answer line the ask-first card sent back (`Header: value`),
 *   - a fact stated in a message (the facet detector matched),
 *   - otherwise Phil's suggested option for the question that asks about it,
 *   - otherwise empty.
 * The draft is display only. Nothing is saved until a staged action is approved.
 *
 * Fewer questions whenever fewer are enough: on a creation turn a question about a
 * field the person already gave is dropped, and the turn never asks more questions
 * than the draft has open fields. The overall ceiling (6) lives in loop/clarify.ts.
 *
 * Flag off (no per-org cap, or the clarify tool not offered) resolves to a no-op:
 * questions pass through untouched, no draft, no per-turn note.
 *
 * Pure. No `any`. No em dashes.
 */

import type {
  PhilV3ClarifyQuestion,
  PhilV3CreationDraft,
  PhilV3CreationDraftField,
} from '../envelope.ts';
import {
  analyzeCreationDiscovery,
  type CreationFacetSpec,
  type CreationHistoryTurn,
  type CreationItemKind,
  creationFacetsFor,
} from './creationDiscovery.io.ts';
import { detectProgramImportIntent } from './programImportStage.ts';
import { type ClarifyPolicy, LEGACY_CLARIFY_POLICY, resolveClarifyPolicy } from './loop/clarify.ts';

/** Short field labels for the draft card, by facet key. */
const DRAFT_FIELD_LABELS: Readonly<Record<string, string>> = {
  role_and_duties: 'Role and duties',
  date_and_shift_hours: 'Date and shifts',
  location_and_checkin: 'Location',
  capacity_and_requirements: 'Spots and requirements',
  coordinator_publishing_and_outreach: 'Coordinator and outreach',
  concept_and_title: 'Name and kind',
  audience_and_stakeholders: 'Guests',
  date_and_timing: 'Date and time',
  venue_and_format: 'Place',
  admission_and_revenue_model: 'Admission',
  capacity_and_logistics: 'Headcount & setup',
  program_name_and_mission: 'Name',
  beneficiary_and_geography: 'Who it serves',
  cadence_and_delivery: 'Schedule',
  outcome_target_kpi: 'Goal',
  funding_and_visibility: 'Funding',
  funder_and_opportunity: 'Funder',
  anchored_program: 'Program',
  requested_amount_and_period: 'Amount and period',
  named_human_approver: 'Approver',
  reporting_window_and_meeting: 'Period',
  financial_focus: 'Financial focus',
  program_highlights_and_risks: 'Highlights and risks',
  board_decisions_and_asks: 'Board asks',
  award_and_funder: 'Award',
  reporting_period_and_type: 'Report type and period',
  outcomes_and_spend_variance: 'Outcomes and spend',
  challenges_and_next_steps: 'Next steps',
  tax_year_and_contractors: 'Tax year and contractors',
  w9_and_entity_classification: 'W-9s',
  box_type_and_payment_method: 'Payment type',
};

/** Kinds whose first facet is the record's own name, so it can title the draft. */
const NAMED_KINDS: ReadonlySet<CreationItemKind> = new Set(['event', 'program']);

const SOURCE_ANSWER = 'your answer';
const SOURCE_MESSAGE = 'your message';
const SOURCE_SUGGESTED = 'suggested by Phil';
const VALUE_CHARS = 80;
const CLAUSE_CHARS = 40;
const HISTORY_TAIL = 6;
const ANSWER_LINE_RE = /^\s*([^:\n]{1,40}):\s*(\S.*?)\s*$/;
const CLAUSE_BREAK_RE = /[.,;!?\n]/;
const STOP_WORDS = new Set(['and', 'the', 'it', 'is', 'for', 'who', 'of', 'type', 'model']);

/** One creation turn's ask-first shape. The legacy value changes nothing. */
export interface AskFirstTurn {
  readonly policy: ClarifyPolicy;
  /** Per-turn note naming the draft fields and the question limit; '' when none. */
  readonly volatileNote: string;
  /** Drop questions about fields already given and bound the count for this turn. */
  shapeQuestions(questions: PhilV3ClarifyQuestion[]): PhilV3ClarifyQuestion[];
  /** The draft to show above these questions, or undefined when there is none. */
  draftFor(questions: readonly PhilV3ClarifyQuestion[]): PhilV3CreationDraft | undefined;
}

export interface AskFirstTurnArgs {
  readonly message: string;
  readonly history?: ReadonlyArray<CreationHistoryTurn>;
  readonly clarifyQuestionsEnabled?: boolean;
  /** Per-org question cap; present only when `phil.ask_first_v2` is on. */
  readonly clarifyQuestionCap?: number;
}

const LEGACY_ASK_FIRST: AskFirstTurn = {
  policy: LEGACY_CLARIFY_POLICY,
  volatileNote: '',
  shapeQuestions: (questions) => questions,
  draftFor: () => undefined,
};

/** Resolve this turn's ask-first shape. Flag off or clarify not offered: a no-op. */
export function resolveAskFirstTurn(args: AskFirstTurnArgs): AskFirstTurn {
  const policy = resolveClarifyPolicy(args.clarifyQuestionCap);
  if (args.clarifyQuestionsEnabled !== true || !policy.v2) return LEGACY_ASK_FIRST;
  const analysis = detectProgramImportIntent(args.message)
    ? null
    : analyzeCreationDiscovery(args.message, args.history);
  if (!analysis) {
    return { ...LEGACY_ASK_FIRST, policy };
  }
  const userTexts = recentUserTexts(args.message, args.history);
  const spec = creationFacetsFor(analysis.itemKind);
  const given = buildCreationDraft(analysis.itemKind, userTexts, []);
  const filled = new Set(given.fields.filter((f) => f.state === 'filled').map((f) => f.key));
  const openCount = spec.facets.length - filled.size;
  const turnCap = Math.min(policy.maxQuestions, Math.max(1, openCount));
  return {
    policy,
    volatileNote: askFirstDraftNote(spec.label, given.fields, turnCap),
    shapeQuestions: (questions) => {
      const open = questions.filter((q) => !q.fieldKey || !filled.has(q.fieldKey));
      // Fail open: when every question repeats a known field, keep them rather than
      // finish the turn on a guess. The count bound still applies.
      return (open.length > 0 ? open : questions).slice(0, turnCap);
    },
    draftFor: (questions) => buildCreationDraft(analysis.itemKind, userTexts, questions),
  };
}

/**
 * Build the draft for one item kind from the person's recent messages (newest last)
 * and the questions this turn asks. Exported for tests.
 */
export function buildCreationDraft(
  kind: CreationItemKind,
  userTexts: readonly string[],
  questions: readonly PhilV3ClarifyQuestion[],
): PhilV3CreationDraft {
  const spec = creationFacetsFor(kind);
  const newestFirst = [...userTexts].reverse();
  const fields = spec.facets.map((facet) => draftField(facet, newestFirst, questions));
  const first = fields[0];
  const title =
    NAMED_KINDS.has(kind) && first && first.state === 'filled' && first.value
      ? first.value
      : `New ${spec.label.toLowerCase()}`;
  return { capability: spec.targetCapability, title, fields };
}

function draftField(
  facet: CreationFacetSpec,
  newestFirst: readonly string[],
  questions: readonly PhilV3ClarifyQuestion[],
): PhilV3CreationDraftField {
  const label = DRAFT_FIELD_LABELS[facet.key] ?? facet.label;
  const given = givenValue(facet, label, newestFirst);
  if (given)
    return { key: facet.key, label, value: given.value, state: 'filled', source: given.source };
  const suggested = suggestedValue(facet.key, questions);
  if (suggested) {
    return {
      key: facet.key,
      label,
      value: suggested,
      state: 'suggested',
      source: SOURCE_SUGGESTED,
    };
  }
  return { key: facet.key, label, value: null, state: 'empty' };
}

/** The newest value the person gave for this field, from an answer line or a message. */
function givenValue(
  facet: CreationFacetSpec,
  label: string,
  newestFirst: readonly string[],
): { value: string; source: string } | null {
  const aliases = aliasTokens(facet.key, label);
  for (const text of newestFirst) {
    for (const line of text.split('\n')) {
      const answer = ANSWER_LINE_RE.exec(line);
      if (answer && tokens(answer[1]).some((t) => aliases.has(t))) {
        return { value: answer[2].slice(0, VALUE_CHARS), source: SOURCE_ANSWER };
      }
    }
  }
  for (const text of newestFirst) {
    for (const line of text.split('\n')) {
      const answer = ANSWER_LINE_RE.exec(line);
      if (answer && facet.detector.test(answer[2])) {
        return { value: answer[2].slice(0, VALUE_CHARS), source: SOURCE_ANSWER };
      }
      const hit = facet.detector.exec(line);
      if (hit) return { value: clauseAround(line, hit), source: SOURCE_MESSAGE };
    }
  }
  return null;
}

function suggestedValue(key: string, questions: readonly PhilV3ClarifyQuestion[]): string | null {
  for (const q of questions) {
    if (q.fieldKey !== key || typeof q.recommended !== 'number') continue;
    const option = q.options[q.recommended];
    if (option) return option.label;
  }
  return null;
}

/** The clause holding the match when it is short; otherwise the matched words alone. */
function clauseAround(line: string, hit: RegExpExecArray): string {
  let start = hit.index;
  while (start > 0 && !CLAUSE_BREAK_RE.test(line[start - 1] ?? '')) start -= 1;
  let end = hit.index + hit[0].length;
  while (end < line.length && !CLAUSE_BREAK_RE.test(line[end] ?? '')) end += 1;
  const clause = line.slice(start, end).trim();
  return clause.length > 0 && clause.length <= CLAUSE_CHARS
    ? clause
    : hit[0].trim().slice(0, VALUE_CHARS);
}

function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));
}

function aliasTokens(key: string, label: string): Set<string> {
  return new Set([...tokens(key.replace(/_/g, ' ')), ...tokens(label)]);
}

function recentUserTexts(
  message: string,
  history: ReadonlyArray<CreationHistoryTurn> | undefined,
): string[] {
  const prior = (history ?? [])
    .slice(-HISTORY_TAIL)
    .filter((t) => t && t.role === 'user' && typeof t.text === 'string')
    .map((t) => t.text);
  return [...prior, message];
}

/** The per-turn note: field keys, which are open, and this turn's question limit. */
function askFirstDraftNote(
  itemLabel: string,
  fields: readonly PhilV3CreationDraftField[],
  turnCap: number,
): string {
  const listed = fields
    .map((f) => `${f.key} (${f.label}): ${f.state === 'filled' ? `given, ${f.value}` : 'open'}`)
    .join('; ');
  return (
    `[Ask-first draft: ${itemLabel}] Draft fields: ${listed}. Ask only about open fields, ` +
    `at most ${turnCap} question${turnCap === 1 ? '' : 's'} this turn, each with fieldKey ` +
    'set to the field it fills. This limit replaces any other question count above.'
  );
}
