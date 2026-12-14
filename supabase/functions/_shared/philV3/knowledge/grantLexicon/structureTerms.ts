/**
 * Phil grant lexicon: STRUCTURE terms (Edge / Deno runtime).
 *
 * Human-curated v1 baseline. Standard grant-writing structure vocabulary (the
 * concepts a strong narrative is built around) with a plain definition and the
 * canonical phrasing. BASELINE knowledge meant to be extended, not org data; no
 * RLS, never a citation source (it shapes wording and structure only).
 *
 * Deno-clean: plain data only. No imports beyond the local term type. No `any`.
 * No em dashes. Kept well under the modularity cap.
 */

import type { GrantLexiconTerm } from './types.ts';

/** Curated structure-category lexicon terms. */
export const STRUCTURE_TERMS: readonly GrantLexiconTerm[] = [
  {
    key: 'logic-model',
    term: 'Logic model',
    definition:
      'A one-page map of how a program works: the inputs and activities lead to outputs, which lead to short-term and long-term outcomes. It shows the chain from resources to impact.',
    canonicalPhrasing:
      'Our logic model links inputs and activities to outputs and to the measurable outcomes they produce.',
    category: 'structure',
    aliases: ['logframe', 'logical framework', 'results framework'],
  },
  {
    key: 'theory-of-change',
    term: 'Theory of change',
    definition:
      'The explained reasoning for why the planned activities are expected to produce the intended outcomes, including the assumptions that connect them. It is the why behind the logic model.',
    canonicalPhrasing:
      'Our theory of change states the assumptions that connect each activity to the outcome it is designed to achieve.',
    category: 'structure',
    aliases: ['theory-of-change', 'change model', 'impact pathway'],
  },
  {
    key: 'smart-objectives',
    term: 'SMART objectives',
    definition:
      'Objectives written to be Specific, Measurable, Achievable, Relevant, and Time-bound, so progress can be tracked against a clear target and deadline.',
    canonicalPhrasing:
      'Each objective is specific, measurable, achievable, relevant, and time-bound, with a named target and timeframe.',
    category: 'structure',
    aliases: ['smart goals', 'smart goal', 'measurable objectives'],
  },
  {
    key: 'outputs',
    term: 'Outputs',
    definition:
      'The direct, countable products of program activities, such as the number of people served or sessions delivered. Outputs describe what was done, not the change it caused.',
    canonicalPhrasing:
      'Outputs count what the program delivers, such as participants served and services completed.',
    category: 'structure',
    aliases: ['output', 'deliverables count'],
  },
  {
    key: 'outcomes',
    term: 'Outcomes',
    definition:
      'The changes in knowledge, behavior, condition, or status that result from the program, such as improved test scores or increased housing stability. Outcomes describe the difference made.',
    canonicalPhrasing:
      'Outcomes describe the measurable change participants experience as a result of the program.',
    category: 'structure',
    aliases: ['outcome', 'results', 'impact'],
  },
  {
    key: 'outputs-vs-outcomes',
    term: 'Outputs versus outcomes',
    definition:
      'The distinction reviewers look for: outputs are what you produced (counts of activity) and outcomes are the change those outputs caused. Strong proposals report both and do not confuse them.',
    canonicalPhrasing:
      'We report outputs as units of activity and outcomes as the resulting change, keeping the two distinct.',
    category: 'structure',
    aliases: ['outputs and outcomes', 'output versus outcome'],
  },
  {
    key: 'evaluation-plan',
    term: 'Evaluation plan',
    definition:
      'The plan for measuring whether the program met its objectives: what data is collected, how and when, who collects it, and how results will be used to learn and improve.',
    canonicalPhrasing:
      'Our evaluation plan names the indicators, data sources, collection methods, and the schedule for measuring each objective.',
    category: 'structure',
    aliases: ['evaluation', 'measurement plan', 'monitoring and evaluation'],
  },
  {
    key: 'baseline-data',
    term: 'Baseline data',
    definition:
      'The starting-point measurement taken before or at the launch of a program, used as the reference against which later progress and outcomes are compared.',
    canonicalPhrasing:
      'We establish baseline data at intake so change can be measured against a documented starting point.',
    category: 'structure',
    aliases: ['baseline', 'baseline measure'],
  },
  {
    key: 'sustainability-plan',
    term: 'Sustainability plan',
    definition:
      'The plan for continuing the program or its benefits after the grant ends, covering future funding, partnerships, or institutionalization rather than a single funder dependency.',
    canonicalPhrasing:
      'Our sustainability plan describes the diversified funding and partnerships that will carry the work beyond the grant period.',
    category: 'structure',
    aliases: ['sustainability', 'continuation plan'],
  },
  {
    key: 'statement-of-need',
    term: 'Statement of need',
    definition:
      'The section that establishes the problem the project addresses, using evidence and local data to show the gap and who is affected, without describing the applicant solution yet.',
    canonicalPhrasing:
      'The statement of need documents the problem with current, local evidence and identifies who is affected.',
    category: 'structure',
    aliases: ['needs statement', 'problem statement', 'need statement'],
  },
  {
    key: 'goals',
    term: 'Goals',
    definition:
      'The broad, long-term results the project is working toward. Goals set direction; objectives translate each goal into specific, measurable steps.',
    canonicalPhrasing:
      'Goals state the long-term result we seek, and each goal is paired with measurable objectives.',
    category: 'structure',
    aliases: ['goal', 'program goals', 'project goals'],
  },
  {
    key: 'deliverables',
    term: 'Deliverables',
    definition:
      'The concrete products or services the project commits to produce by set points in the project, often tied to a timeline and used to track progress.',
    canonicalPhrasing:
      'Deliverables are defined with a due date so progress can be verified against the work plan.',
    category: 'structure',
    aliases: ['deliverable', 'milestones'],
  },
];
