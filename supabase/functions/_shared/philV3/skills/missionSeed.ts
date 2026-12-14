/**
 * Phil mission_seed skill (Edge / Deno runtime).
 *
 * A `commits_on_approve` skill that DRAFTS a starter Mission Ledger (mission, pillars,
 * aspirations, voice) for a human to confirm, each field cited to its source, and
 * ABSTAINS when there is no source to seed from. The source is a `foundation_profiles`
 * 990-PF row (a `foundation` citation) or an explicit user statement in the transcript
 * (a `user` citation); seeding an empty Ledger can never cite the Ledger itself.
 *
 * Flow:
 *   - `run()` loads the foundation source via the port, resolves the user context,
 *     and runs the pure `evaluateSeedSource` gate. No source -> ABSTAIN (route the
 *     human to manual entry; no write, no model call beyond the cheap gate).
 *   - With a source, it builds the cited draft. On the chat turn the provider MAY
 *     phrase the draft (Anthropic via the seam); on the confirm action a no-op
 *     provider is injected and the human-confirmed draft rides `ctx.extra.confirmedDraft`,
 *     so the confirm path re-asserts the source gate WITHOUT re-calling the model.
 *   - cite-or-strip drops any field with no surviving citation; if NOTHING survives,
 *     the skill abstains. Otherwise it STAGES the draft on `draftAction`, so the loop
 *     emits a `completed` envelope carrying the staged draft and writes nothing
 *     (core.ts stages `commits_on_approve` skills, it does NOT auto-call `commit()`).
 *
 * The actual audited write happens in `commit()`, which the dedicated entrypoint
 * `mission_seed` ACTION invokes after re-running `run()`. The port writes the four
 * Ledger CONTENT tables (the `applyStarterLedger` upsert / insert pattern, setting
 * `source_system='phil'` + `updated_by=<JWT actor>`) so the SECURITY DEFINER
 * `log_mission_ledger_revision()` trigger appends the revisions. There is NEVER a
 * direct `mission_ledger_revisions` INSERT.
 *
 * Consumes the spine ONLY via `../mod.ts`. No cross-runtime import. No `any`. No em
 * dashes.
 */

import type {
  Skill,
  SkillCommit,
  SkillContract,
  SkillDraft,
  SkillMessage,
  SkillRunArgs,
  SkillSession,
} from '../mod.ts';
import { matchesMissionEditIntent } from './missionEdit.ts';
import {
  boundSeedField,
  collectSeedCitations,
  countSeededFields,
  decodeSeedPayload,
  draftActionToSeedPayload,
  evaluateSeedSource,
  foundationCitation,
  orgRecordCitation,
  payloadToSeedDraftAction,
  renderSeedText,
  seedAbstainReason,
  trimOrNull,
  userCitation,
  MISSION_SEED_KIND,
  type FoundationSourceRow,
  type MissionSeedContext,
  type MissionSeedDraftPayload,
  type MissionSeedPort,
  type OrgSeedRecord,
  type SeedGateDecision,
  type SeededField,
  type SeededMission,
  type SeededPillar,
  type SeededVoice,
} from './missionSeed.io.ts';
import type { PhilV3Citation } from '../citation.ts';
import type { SourceAttributionMap } from '../../missionLedger/types.ts';
import { MISSION_SEED_CONTRACT } from './contracts.generated.ts';

/**
 * Seed-intent shape the routing predicate recognizes: a set-up verb, an optional
 * determiner, then the mission / ledger noun. Specific, not a catch-all.
 *
 * This was a hand-enumerated phrase list, which is a cross product of verbs times
 * determiners times nouns and was therefore incomplete: it listed 'seed the ledger'
 * and 'seed our ledger' and 'seed the mission ledger' but never 'seed our mission
 * ledger', and 'set up the mission ledger' but never 'set up our mission ledger'. Both
 * of those are ordinary phrasings and both dead-ended at `assist`. Matching the shape
 * instead of the enumeration removes the whole class of determiner gaps.
 */
const SEED_VERBS = 'seed|draft|start|set up|create|build|generate|initialize|initialise';
const SEED_DETERMINERS = '(?:the|our|my|a|an)\\s+';
const SEED_NOUNS = '(?:mission ledger|mission|ledger)';
const SEED_INTENT_RE = new RegExp(
  `\\b(?:${SEED_VERBS})\\s+(?:${SEED_DETERMINERS})?${SEED_NOUNS}\\b`,
  'i',
);

/**
 * The seed `match()` predicate: true when the message asks to SEED / DRAFT / SET UP
 * the Mission Ledger from scratch. An edit-the-mission intent ("change the mission",
 * "update the tone") is explicitly excluded so mission_edit keeps it. Pure; no I/O.
 */
export function matchesMissionSeedIntent(text: string): boolean {
  const lower = text.toLowerCase();
  if (matchesMissionEditIntent(lower)) return false;
  return SEED_INTENT_RE.test(lower);
}

/** The declarative contract. Pure metadata the registry, validator, and evals read. */
/**
 * Extract the mission statement the user typed ALONGSIDE the seed command, e.g.
 * "set up my mission profile: we provide after-school mentoring in LA". The
 * command phrase itself is stripped; what remains only counts when it is a real
 * sentence (a bare command yields null). Exported for tests. Pure.
 */
export function userContextFromMessageText(text: string): string | null {
  const match = SEED_INTENT_RE.exec(text);
  if (!match) return null;
  const remainder = (text.slice(0, match.index) + text.slice(match.index + match[0].length))
    // Drop the connective residue around the removed command ("please", ":", "-").
    .replace(/^\s*(?:please|hey|hi|phil)[,\s]*/i, '')
    .replace(/^[\s:;,.!-]+|[\s:;,-]+$/g, '')
    .replace(/^(?:profile|ledger|for me|for us)\b[\s:;,.-]*/i, '')
    .trim();
  return remainder.length >= 12 ? remainder : null;
}

/**
 * Read the user context: the explicit `ctx.extra.userContext` (the dedicated
 * action path), else the statement typed alongside the seed command in the chat
 * message itself. Until 2026-08-11 ONLY the extra was read, and ingress never
 * populates it on a chat turn, so "set up my mission: we do X" dead-ended even
 * though the user had just said exactly what to seed from.
 */
function readUserContext(args: SkillRunArgs): string | null {
  const fromExtra = args.ctx.extra?.userContext;
  const explicit = typeof fromExtra === 'string' ? trimOrNull(fromExtra) : null;
  if (explicit) return explicit;
  return userContextFromMessageText(args.message.text);
}

/** An abstain draft: zero citations, zero asserted claims; the loop emits `abstained`. */
function abstainDraft(reason: string): SkillDraft {
  return {
    text: reason,
    reasoningSummary: null,
    citations: [],
    assertedClaims: [],
    taskActions: [],
    draftAction: null,
    abstained: { reason },
  };
}

/** Build a `SeededField` from a candidate value + citation; null when the value is empty. */
function seededField(value: string | null, citation: PhilV3Citation): SeededField | null {
  const trimmed = trimOrNull(value);
  return trimmed ? { value: boundSeedField(trimmed), citation } : null;
}

/** Join a string[] (geographic_focus / topic_areas) into a bounded human phrase. */
function joinList(values: string[]): string | null {
  const cleaned = values.map((v) => v.trim()).filter((v) => v.length > 0);
  return cleaned.length > 0 ? cleaned.join(', ') : null;
}

/** Build a stable per-org pillar slug from a topic-area label. */
function pillarSlug(label: string, index: number): string {
  const base = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base.length > 0 ? base.slice(0, 48) : `pillar-${index + 1}`;
}

/**
 * Build the deterministic cited draft from a `foundation_profiles` 990-PF row. A
 * 990-PF carries financial + geographic + topic data, NOT a mission sentence, so the
 * mission narrative fields stay null (no fabrication) and the draft cites what the row
 * supports: primary population + geographic scope from topics / geography, and a
 * pillar per topic area. Each field cites the foundation row id (optionally a field).
 */
function draftFromFoundation(
  nonprofitId: string,
  foundation: FoundationSourceRow,
): MissionSeedDraftPayload {
  const fid = foundation.id;
  const population = joinList(foundation.topicAreas);
  const geography = joinList(foundation.geographicFocus);

  const mission: SeededMission = {
    // A 990-PF has no mission sentence: leave narrative null rather than fabricate.
    missionStatement: null,
    primaryPopulation: seededField(population, foundationCitation(fid, 'topic_areas')),
    geographicScope: seededField(geography, foundationCitation(fid, 'geographic_focus')),
    problemStatement: null,
  };

  const pillars: SeededPillar[] = foundation.topicAreas
    .map((topic) => topic.trim())
    .filter((topic) => topic.length > 0)
    .slice(0, 9)
    .map((topic, index) => ({
      slug: pillarSlug(topic, index),
      name: boundSeedField(topic),
      description: null,
      citation: foundationCitation(fid, 'topic_areas'),
    }));

  const voice: SeededVoice = { tone: null };

  return {
    kind: MISSION_SEED_KIND,
    nonprofitId,
    mission,
    pillars,
    aspirations: [],
    voice,
    sourceAttribution: buildSourceAttribution('foundation', foundation),
  };
}

/**
 * Build the deterministic cited draft from an explicit user statement. The whole
 * statement seeds the mission narrative, cited to the user turn; pillars / aspirations
 * stay empty (a single statement does not enumerate them) and the human refines them.
 */
function draftFromUserContext(
  context: MissionSeedContext,
  userContext: string,
): MissionSeedDraftPayload {
  const citation = userCitation(context.sessionId, context.messageId);
  const mission: SeededMission = {
    missionStatement: seededField(userContext, citation),
    primaryPopulation: null,
    geographicScope: null,
    problemStatement: null,
  };
  return {
    kind: MISSION_SEED_KIND,
    nonprofitId: context.nonprofitId,
    mission,
    pillars: [],
    aspirations: [],
    voice: { tone: null },
    sourceAttribution: buildSourceAttribution('user', context),
  };
}

/**
 * Build the deterministic cited draft from the org's own `nonprofits` record.
 * The strongest available field seeds the mission narrative (mission_statement,
 * else description, else tagline), cited to the org row + field. Pillars and
 * aspirations stay empty (a profile paragraph does not enumerate them); the
 * human refines after approving.
 */
function draftFromOrgRecord(record: OrgSeedRecord): MissionSeedDraftPayload {
  const candidates: Array<{ field: string; value: string | null }> = [
    { field: 'mission_statement', value: record.missionStatement },
    { field: 'description', value: record.description },
    { field: 'tagline', value: record.tagline },
  ];
  const found = candidates.find((c) => typeof c.value === 'string' && c.value.trim().length > 0);
  const mission: SeededMission = {
    missionStatement: found
      ? seededField(found.value, orgRecordCitation(record.rowId, found.field))
      : null,
    primaryPopulation: null,
    geographicScope: null,
    problemStatement: null,
  };
  return {
    kind: MISSION_SEED_KIND,
    nonprofitId: record.rowId,
    mission,
    pillars: [],
    aspirations: [],
    voice: { tone: null },
    sourceAttribution: buildSourceAttribution('org_record', record),
  };
}

/** The per-field provenance map the port stamps onto the content rows' source_attribution. */
function buildSourceAttribution(
  source: 'foundation' | 'user' | 'org_record',
  ref: FoundationSourceRow | MissionSeedContext | OrgSeedRecord,
): SourceAttributionMap {
  const ingestedAt = new Date().toISOString();
  if (source === 'foundation') {
    const foundation = ref as FoundationSourceRow;
    return {
      mission: {
        source: 'irs_990',
        source_ref: `foundation_profiles:${foundation.id}`,
        source_confidence: 'medium',
        ingested_at: ingestedAt,
        evidence: foundation.dataSource ?? 'propublica_990pf',
      },
    };
  }
  if (source === 'org_record') {
    const record = ref as OrgSeedRecord;
    return {
      mission: {
        source: 'phil_suggestion',
        source_ref: `nonprofits:${record.rowId}`,
        source_confidence: 'medium',
        ingested_at: ingestedAt,
        evidence: 'seeded from the organization record (mission_statement/description/tagline)',
      },
    };
  }
  const context = ref as MissionSeedContext;
  return {
    mission: {
      source: 'admin_entry',
      source_ref: `user:${context.sessionId}:${context.messageId}`,
      source_confidence: 'high',
      ingested_at: ingestedAt,
      evidence: trimOrNull(context.userContext),
    },
  };
}

/** Read a human-confirmed draft off the turn ctx (the confirm action path). Null on a chat turn. */
export function readConfirmedDraft(args: SkillRunArgs): MissionSeedDraftPayload | null {
  const raw = args.ctx.extra?.confirmedDraft;
  return decodeSeedPayload(raw as Record<string, unknown> | null | undefined);
}

/**
 * The mission_seed skill, parameterized by an injected port. The port owns ALL I/O;
 * this body is the pure source gate + the cited draft assembly. The loop STAGES this
 * `commits_on_approve` class and does NOT auto-call `commit()`; the entrypoint
 * `mission_seed` action invokes `commit()` after re-running `run()`.
 */
export function createMissionSeedSkill(port: MissionSeedPort): Skill {
  return {
    contract: MISSION_SEED_CONTRACT,

    // Specific seed-the-mission predicate; pure, no I/O, no provider.
    match(message: SkillMessage, _session: SkillSession): boolean {
      return matchesMissionSeedIntent(message.text);
    },

    async run(args: SkillRunArgs): Promise<SkillDraft> {
      const nonprofitId = args.message.nonprofitId;
      const userContext = readUserContext(args);

      // Load the 990-PF source via the port (fails closed to null -> the gate
      // abstains), plus the org's own record (optional port method; a missing
      // method or read failure just means no org-record source).
      const foundation = await port.loadFoundationSource(nonprofitId);
      let orgRecord: OrgSeedRecord | null = null;
      if (typeof port.loadOrgSeedRecord === 'function') {
        try {
          orgRecord = await port.loadOrgSeedRecord(nonprofitId);
        } catch {
          orgRecord = null;
        }
      }
      const context: MissionSeedContext = {
        nonprofitId,
        foundation,
        userContext,
        orgRecord,
        sessionId: args.session.id,
        messageId: args.message.sessionToken,
      };

      const decision: SeedGateDecision = evaluateSeedSource(context);
      const abstainReason = seedAbstainReason(decision);
      if (abstainReason || decision.kind !== 'seedable') {
        return abstainDraft(abstainReason ?? renderSeedText(decision));
      }

      // The confirm action threads the human-confirmed draft (the provider already
      // phrased it on the prior chat turn); the chat turn builds the deterministic
      // cited draft from the source. Either way the source gate above must clear.
      const confirmed = readConfirmedDraft(args);
      const payload =
        confirmed && confirmed.nonprofitId === nonprofitId
          ? confirmed
          : decision.source === 'foundation' && foundation
            ? draftFromFoundation(nonprofitId, foundation)
            : decision.source === 'org_record' && orgRecord
              ? draftFromOrgRecord(orgRecord)
              : draftFromUserContext(context, userContext ?? '');

      // cite-or-strip: a field with no surviving citation was dropped at build time.
      // If NOTHING survives, abstain (route to manual entry) rather than write nothing.
      if (countSeededFields(payload) === 0) {
        return abstainDraft(renderSeedText({ kind: 'abstain' }));
      }

      // STAGE the cited draft. No un-cited factual claim leaves this turn. The loop
      // emits a `completed` envelope carrying this draftAction and writes nothing; the
      // actual write is performed by `commit()`, invoked from the entrypoint action.
      return {
        text: renderSeedText(decision),
        reasoningSummary: null,
        citations: collectSeedCitations(payload),
        assertedClaims: MISSION_SEED_CONTRACT.factualClaims,
        taskActions: [],
        draftAction: payloadToSeedDraftAction(payload),
        abstained: null,
      };
    },

    // Governed write: run the single audited content-table seed via the port. Invoked
    // by the entrypoint `mission_seed` action (NOT by the chat loop, which stages this
    // class). The port writes the Ledger content tables (firing the revision trigger);
    // it NEVER inserts mission_ledger_revisions directly.
    async commit(draft: SkillDraft, _session: SkillSession): Promise<SkillCommit> {
      const payload = draftActionToSeedPayload(draft.draftAction);
      if (payload) {
        await port.applyMissionSeed(payload);
      }
      return {
        text: draft.text,
        citations: draft.citations,
        taskActions: draft.taskActions ?? [],
        draftAction: draft.draftAction ?? null,
      };
    },
  };
}
