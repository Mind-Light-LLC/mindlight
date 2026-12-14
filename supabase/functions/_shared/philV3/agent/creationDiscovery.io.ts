/**
 * Adaptive Multi-Phase Creation Discovery Engine for Phil (Edge / Deno runtime).
 *
 * Ensures that whenever a user wants to create or prepare any of the 7 core
 * operational items (`volunteer_opportunity`, `event`, `program`,
 * `grant_submission`, `board_report`, `grant_report`, `filing_1099`), Phil
 * conducts a natural, adaptive multi-turn conversation grounded in the
 * organization's live records before staging a proposal.
 *
 * Pure data and functions; no I/O, no `any`, no em dashes.
 */

import {
  FACETS_BY_ITEM,
  ITEM_INTENT_PATTERNS,
  type CreationFacetSpec,
  type CreationItemKind,
} from '../../phil/creationDiscoverySpecs.io.ts';

export type { CreationFacetSpec, CreationItemKind };

export interface CreationHistoryTurn {
  readonly role: string;
  readonly text: string;
}

export interface CreationDiscoveryAnalysis {
  readonly itemKind: CreationItemKind;
  readonly itemLabel: string;
  readonly targetCapability: string;
  readonly phase: 'phase1_initial_framing' | 'phase2_adaptive_deepening' | 'ready_to_stage';
  readonly groundedFacets: readonly string[];
  readonly missingFacets: readonly string[];
  readonly missingFacetReasons: readonly string[];
  readonly userRequestedImmediateStage: boolean;
  readonly volatileGuidance: string;
}

const IMMEDIATE_STAGE_BYPASS_RE =
  /\b(?:just\s+(?:stage|draft|create|submit)\s+it|use\s+what\s+you\s+have|go\s+ahead\s+and\s+(?:stage|draft|create)|skip\s+the\s+questions|draft\s+now\s+with\s+defaults)\b/i;

const COMPOUND_ORG_DISCOVERY_RE =
  /\b(?:learn|find\s+out|research|look|review|check|see)\b[\s\S]{0,80}\b(?:what\s+we\s+do|about\s+us|our\s+org(?:anization)?|our\s+mission|our\s+work)\b/i;

function detectCreationKindInText(text: string): CreationItemKind | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  for (const [kind, re] of ITEM_INTENT_PATTERNS) {
    if (re.test(trimmed)) return kind;
  }
  return null;
}

/**
 * Detect whether a single message expresses creation intent for one of the 7 core items. Pure.
 */
export function detectCreationItemIntent(text: string): CreationItemKind | null {
  return detectCreationKindInText(text);
}

/** The facet list one item kind is drafted from (read by creationDraft.ts). Pure. */
export function creationFacetsFor(kind: CreationItemKind): {
  readonly label: string;
  readonly targetCapability: string;
  readonly facets: readonly CreationFacetSpec[];
} {
  return FACETS_BY_ITEM[kind];
}

/**
 * Detect whether the current turn (or an active multi-turn thread) is inside one of
 * the 7 creation workflows, and compute which facets are already understood vs. still
 * open. Pure.
 */
export function analyzeCreationDiscovery(
  message: string,
  history?: ReadonlyArray<CreationHistoryTurn>,
): CreationDiscoveryAnalysis | null {
  const directKind = detectCreationKindInText(message);
  let activeKind: CreationItemKind | null = directKind;

  const recentUserTexts: string[] = [];
  if (Array.isArray(history) && history.length > 0) {
    const tail = history.slice(-6);
    for (let i = tail.length - 1; i >= 0; i--) {
      const t = tail[i];
      if (!t || typeof t.text !== 'string') continue;
      if (t.role === 'user') {
        recentUserTexts.unshift(t.text);
        if (!activeKind) {
          activeKind = detectCreationKindInText(t.text);
        }
      }
    }
  }

  if (!activeKind) return null;

  const spec = FACETS_BY_ITEM[activeKind];
  const combinedCorpus = [...recentUserTexts, message].join('\n');
  const userRequestedImmediateStage = IMMEDIATE_STAGE_BYPASS_RE.test(message);

  const groundedFacets: string[] = [];
  const missingFacets: string[] = [];
  const missingFacetReasons: string[] = [];

  for (const facet of spec.facets) {
    if (facet.detector.test(combinedCorpus)) {
      groundedFacets.push(facet.label);
    } else {
      missingFacets.push(facet.label);
      missingFacetReasons.push(`${facet.label} (${facet.whyItMatters})`);
    }
  }

  const compoundOrgDiscovery = activeKind === 'program' && COMPOUND_ORG_DISCOVERY_RE.test(message);
  const isComplete =
    userRequestedImmediateStage ||
    compoundOrgDiscovery ||
    groundedFacets.length >= spec.minFacetsToStage;

  const phase: CreationDiscoveryAnalysis['phase'] = isComplete
    ? 'ready_to_stage'
    : directKind !== null && recentUserTexts.length === 0
      ? 'phase1_initial_framing'
      : 'phase2_adaptive_deepening';

  const volunteerDomainRules =
    activeKind === 'volunteer_opportunity'
      ? ' DOMAIN GUARDRAILS: Volunteer opportunities belong in the Volunteers workspace (`volunteer-opportunity-create`), NEVER the Events workspace (`event-create`). ' +
        'Volunteer contacts live in the Volunteers workspace (`volunteer_people`, populated via Volunteers > Import Volunteers CSV or Google Sheets sync), NEVER in the Donors workspace. ' +
        (phase === 'ready_to_stage'
          ? "Stage `volunteer-opportunity-create` immediately with `status: 'active'` (unless the user explicitly requested a draft) so the posting appears on `/volunteer/:orgRef` and `discover_volunteer_opportunities`, passing shift hours (`startTime`, `endTime`, `shifts`), street `address`/`city`/`state`/`zip` (or `isVirtual`), hands-on `description`, Good-to-know `requirements`, coordinator contact, and `notifyVolunteerList`. Call `list_volunteers` to report active `volunteer_people` count truthfully (pointing to Volunteers > Import Volunteers CSV or Google Sheets sync if 0 active volunteers exist, never Donors)."
          : 'Call `list_volunteers` first to inspect the `volunteer_people` roster and truthfully report how many active volunteers are on file (pointing to Volunteers > Import Volunteers CSV or Google Sheets sync when the roster is empty, never Donors), while concisely asking for the missing essentials (exact location/street address or virtual format, concrete hands-on duties and Good-to-know lifting/shoe/age requirements, and full-day vs. split shifts or on-site coordinator).')
      : '';

  const volatileGuidance = compoundOrgDiscovery
    ? `[Multi-Phase Creation Discovery: ${spec.label} -> DISCOVERY THEN STAGE] ` +
      'The user asked you to learn what the organization does and create programs. ' +
      'First read workspace identity, Finance, Programs, and Grants (plus public web search if internal records are sparse) before asking follow-up questions. ' +
      `Synthesize candidate programs strictly grounded in those records, call \`${spec.targetCapability}\` once per candidate program to stage them, ` +
      `and separate cited findings ([cite:...]) from your staged proposals paragraph (\\n\\n) tagged with [proposal:idea] and [action:${spec.targetCapability}].`
    : phase === 'ready_to_stage'
      ? `[Multi-Phase Creation Discovery: ${spec.label} -> READY TO STAGE] ` +
        `You now have sufficient context across ${groundedFacets.length} core dimensions (${groundedFacets.join('; ')}). ` +
        `Read any matching workspace records if needed, then stage \`${spec.targetCapability}\` (or the matching draft block) ` +
        'for human approval and summarize what you staged clearly.' +
        volunteerDomainRules
      : `[Multi-Phase Creation Discovery: ${spec.label} -> ${phase.toUpperCase()}] ` +
        `The user is creating a ${spec.label}. Do NOT dump a bare, ungrounded form or stage \`${spec.targetCapability}\` prematurely before understanding the full notion of what is needed. ` +
        (groundedFacets.length > 0
          ? `Already understood from the conversation: ${groundedFacets.join('; ')}. Acknowledge and build on what the user just shared. `
          : 'The user just expressed initial intent with minimal detail. ') +
        `Still open to understand: ${missingFacetReasons.slice(0, 3).join('; ')}. ` +
        'First consult relevant workspace read tools so you never ask for facts the record already holds. ' +
        'Then call `ask_clarifying_questions` with 1 to 3 structured questions (2 to 4 concrete options each, grounded in workspace records where applicable) ' +
        'that adapt directly to what is still open above, paired with one short lead-in sentence and never a numbered prose questionnaire.' +
        volunteerDomainRules;

  return {
    itemKind: activeKind,
    itemLabel: spec.label,
    targetCapability: spec.targetCapability,
    phase,
    groundedFacets,
    missingFacets,
    missingFacetReasons,
    userRequestedImmediateStage,
    volatileGuidance,
  };
}
