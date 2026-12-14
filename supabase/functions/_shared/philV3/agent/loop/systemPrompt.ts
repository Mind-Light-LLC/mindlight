import {
  ANSWER_ADMISSION_RULES,
  buildRecoveryDirective,
  CITATION_MARKER_RULES,
  type RecoveryContext,
} from '../answerAdmission.ts';
import {
  ACTION_CARD_BREVITY_DIRECTIVE,
  CONSTRUCTIVE_HELPFULNESS_DIRECTIVE,
} from '../constructivePivot.ts';
import { withLocaleDirective } from '../../localeDirective.ts';
import { withJurisdictionDirective } from '../../jurisdictionDirective.ts';
import {
  buildOpenProgramDirective,
  buildWorkspaceGuide,
  withPageContextDirective,
} from '../../workspaceAtlas.ts';
import { type TurnAnchors, withOpenRecordDirective } from '../anchorDirective.ts';
import { type GrantPlaybook, serializeGrantPlaybook } from '../../skills/grantPlaybook.io.ts';
import { boundContextSnippet, type PerceiveSnapshot } from '../../skills/assist.io.ts';
import { SEND_TO_USER_GUIDANCE } from '../../sendToUser/mod.ts';
import type {
  AwareProactivity,
  AwareResponseLength,
  AwareTone,
  RetrievedSource,
} from '../types.ts';
import { LENGTH_RULES, NARRATION_GUIDANCE, PROACTIVITY_RULES, TONE_RULES } from './guidance.ts';
import {
  admitActiveProgramsByActr,
  computeActrActivation,
  formatDurableOrgMemoryLines,
  type ActrActivationInput,
} from './actrActivation.ts';

export { computeActrActivation, type ActrActivationInput };

/** Appends `SEND_TO_USER_GUIDANCE` when the `send_to_user` gate is active; no-op when off. */
export function withSendToUserGuidance(rules: string, enabled: boolean): string {
  if (!enabled || rules.includes(SEND_TO_USER_GUIDANCE)) return rules;
  return rules.length > 0 ? `${rules}\n\n${SEND_TO_USER_GUIDANCE}` : SEND_TO_USER_GUIDANCE;
}

export const DEFAULT_USER_TIMEZONE = 'America/Los_Angeles' as const;

function isValidIanaTimezone(candidate: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: candidate });
    return true;
  } catch {
    return false;
  }
}

/**
 * Validate an optional IANA timezone string via `Intl.DateTimeFormat`, falling
 * back to `orgTimezone` if valid or `'America/Los_Angeles'` (never UTC). Pure.
 */
export function resolveUserTimezone(clientTimezone?: unknown, orgTimezone?: unknown): string {
  for (const raw of [clientTimezone, orgTimezone]) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.length > 64) continue;
    if (/^(?:utc|etc\/utc|gmt|etc\/gmt)$/i.test(trimmed)) continue;
    if (isValidIanaTimezone(trimmed)) return trimmed;
  }
  return DEFAULT_USER_TIMEZONE;
}

function dayPartForHour(hour24: number): 'morning' | 'afternoon' | 'evening' | 'late night' {
  if (hour24 >= 5 && hour24 < 12) return 'morning';
  if (hour24 >= 12 && hour24 < 17) return 'afternoon';
  if (hour24 >= 17 && hour24 < 22) return 'evening';
  return 'late night';
}

/**
 * Format the situational local-time directive for the user's timezone. Pure;
 * never throws. `now` is injectable for deterministic tests.
 */
export function buildLocalTimeGrounding(
  clientTimezone?: unknown,
  now: Date = new Date(),
  orgTimezone?: unknown,
): string {
  const timeZone = resolveUserTimezone(clientTimezone, orgTimezone);
  const formatted = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZoneName: 'short',
  })
    .format(now)
    .replace(/[\u202f\u00a0]/g, ' ')
    .replace(/\s+at\s+/i, ', ');
  const hourPart = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: 'numeric',
    hourCycle: 'h23',
  })
    .formatToParts(now)
    .find((p) => p.type === 'hour')?.value;
  const hour24 = Number.parseInt(hourPart ?? '12', 10);
  const dayPart = dayPartForHour(Number.isFinite(hour24) ? hour24 % 24 : 12);
  return (
    `Current local time for the user: ${formatted} (${dayPart}). ` +
    'Use this exact local time if greeting or referencing today; never guess a wrong time of day.'
  );
}

/**
 * Calendar + fiscal-year grounding for relative time phrases ("this quarter",
 * "YTD", "this month"). Pure; never throws. `now` is injectable for tests.
 */
export function buildClockGrounding(
  baseline: PerceiveSnapshot,
  now: Date = new Date(),
  clientTimezone?: unknown,
): string {
  const today = now.toISOString().slice(0, 10);
  const calendarYear = now.getUTCFullYear();
  const month = now.getUTCMonth() + 1; // 1-12
  const calendarQuarter = Math.ceil(month / 3);
  const fyEnd = (baseline.snapshot.organization?.fiscalYearEnd ?? '').trim();
  const fyLine =
    fyEnd.length > 0
      ? `The workspace's configured fiscal year end is ${fyEnd} (MM-DD, unconfirmed against external filings unless corroborated by an audit, Form 990, or bylaws). ` +
        'Use it directly without stalling: state it plainly ' +
        'with clear provenance ("Per your organization settings, your fiscal year-end is ...") ' +
        'unless a newer bylaws or audited financial document on file contradicts it.'
      : 'This organization has no fiscal-year-end on file. For "this fiscal year", ' +
        '"fiscal YTD", or "this fiscal quarter", say you do not have the fiscal calendar ' +
        'and ask which dates they mean. For plain calendar phrases ("this month", ' +
        '"this calendar quarter", "calendar YTD"), use today\'s date above.';
  const localTimeLine = buildLocalTimeGrounding(clientTimezone, now);
  return (
    `${localTimeLine} ` +
    `Today's date (UTC) is ${today}. The current calendar year is ${calendarYear}; ` +
    `the current calendar quarter is Q${calendarQuarter}. ` +
    'Use this clock for relative time phrases ("this month", "this quarter", "year to date", ' +
    '"due soon"). Do not invent a different "today". ' +
    fyLine
  );
}

const FNV1A_64_OFFSET = 0xcbf29ce484222325n;
const FNV1A_64_PRIME = 0x100000001b3n;
const FNV1A_64_MASK = 0xffffffffffffffffn;

/**
 * Deterministic 64-bit FNV-1a hex digest over UTF-8 bytes. Pure, synchronous,
 * zero external dependencies. Used to version-hash Layer 2 snapshots and verify
 * Layer 1 + Layer 2 KV prefix stability across consecutive turns.
 */
function fnv1a64Hex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let hash = FNV1A_64_OFFSET;
  for (const byte of bytes) {
    hash ^= BigInt(byte);
    hash = (hash * FNV1A_64_PRIME) & FNV1A_64_MASK;
  }
  return hash.toString(16).padStart(16, '0');
}

/** Deterministic KV-cache prefix hash over Layer 1 (global static) + Layer 2 (org-stable). */
export function computePromptPrefixHash(layer1: string, layer2: string): string {
  return `prefix_v1:${fnv1a64Hex(`${layer1}\0${layer2}`)}`;
}

/**
 * Layer 1 (Global Static Prefix): byte-identical across every organization,
 * user, surface, and turn. Contains zero org-specific names, zero timestamps,
 * and zero per-turn volatile directives so both vLLM Automatic Prefix Caching
 * and Anthropic prompt caching share this prefix across requests.
 */
export function buildGlobalStaticSystemRules(): string {
  return [
    "Read tools fetch this organization's live data (programs, grants, finances, donations, " +
      'donors, events). When a question needs an organization-specific fact not already in the ' +
      'organization snapshot, call the matching read tool instead of guessing; if you cannot ' +
      'fetch it, say plainly that you do not have it. Hard boundaries: you cannot log gifts, ' +
      'send email, submit forms, move money, or change nonprofit records unless a governed ' +
      'action is explicitly staged for human approval. Answer practical real-world questions ' +
      'that help the nonprofit operate or plan (pivoting warmly in one sentence if a request is ' +
      'off-topic and unrelated to running or serving a nonprofit), and uphold three-sided ' +
      'stewardship: serve the mission wholeheartedly, never at the cost of donors, grantmakers, ' +
      'or public trust (restricted funds stay restricted; never fabricate or double-count ' +
      'outcomes or hide shortfalls), and never to the detriment of law and civic order, human ' +
      "values, or the organization's own bylaws and training guides. Once you have enough to " +
      'answer, reply directly and call no further tools.',
    CITATION_MARKER_RULES,
    ANSWER_ADMISSION_RULES,
    buildWorkspaceGuide(),
    'Response shape: lead with the direct answer or outcome in your first sentence; put ' +
      'supporting detail after it, never before. For a pure greeting ("hey", "hey phil", ' +
      '"hi", "good morning"), never output bullet points or a menu of things you can do on ' +
      'a greeting; reply in 1 natural sentence. When user choices are needed before acting ' +
      'and `ask_clarifying_questions` is available, call `ask_clarifying_questions` with a ' +
      'one-sentence lead-in instead of listing questions in prose. Only when ' +
      '`ask_clarifying_questions` is unavailable, ask at most three questions in prose, each ' +
      'on its own line as a numbered "1." / "2." list with a blank line before the list, and ' +
      'end the message after the last question. Never bury a question mid-paragraph. When ' +
      'introducing or confirming an organization profile or dossier, lead with what you found ' +
      '(EIN, mission, programs) and ask 1 or 2 natural conversational follow-up questions; ' +
      'never recite empty workspace zero-counts.',
    'Formatting: use plain sentences and "- " bullets. Use "## " section headers only ' +
      'inside a long deliverable the user explicitly asked for (a draft, a design, a plan), ' +
      'never in a normal answer, and never deeper than "###". Never put a header inside a ' +
      'bullet. Bold a key number or name with ** instead of making it a header. Use a ' +
      'markdown pipe table (header row plus |---| separator row, 4 columns or fewer) ' +
      'whenever you list 3 or more records of the SAME kind sharing the same attributes ' +
      '(programs, grants, funds, budgets, transactions, donors, events). Put any headline ' +
      'total once in your single lead sentence before the table and never follow a table with ' +
      'a separate Totals or Summary bullet list repeating the figures. Use bullets elsewhere.',
    ACTION_CARD_BREVITY_DIRECTIVE,
    CONSTRUCTIVE_HELPFULNESS_DIRECTIVE,
  ]
    .filter((rule) => rule.length > 0)
    .join('\n\n');
}

/**
 * Layer 2 (Org- and Person-Stable Directives): organization identity line,
 * user length / tone / proactivity settings, locale, and jurisdiction pack.
 * Contains zero per-turn timestamps or volatile directives.
 */
export function buildStableOrgDirectives(
  baseline: PerceiveSnapshot,
  locale?: unknown,
  responseLength?: AwareResponseLength,
  tone?: AwareTone,
  proactivity?: AwareProactivity,
): string {
  const orgName = baseline.snapshot.organization?.name?.trim();
  const orgLine =
    orgName && orgName.length > 0
      ? `You are helping the organization "${orgName}".`
      : 'You are helping a nonprofit organization.';
  const orgCore = [
    orgLine,
    LENGTH_RULES[responseLength ?? 'concise'],
    // The person's own tone and proactivity settings. Both default to an EMPTY
    // string, and empties are filtered below, so an untouched account produces
    // the exact prompt this file produced before the settings were wired.
    TONE_RULES[tone ?? 'professional'],
    PROACTIVITY_RULES[proactivity ?? 'moderate'],
  ]
    .filter((rule) => rule.length > 0)
    .join('\n\n');
  // The jurisdiction directive carries the pack chain's clauses in force for the
  // organization (US included since the packs landed) and, for a non-US org, the
  // identity vocabulary, the real filing instrument, the currency, the comms regime,
  // and whether the giving rail is somebody else's. Empty only when no organization
  // resolves, so that prompt stays byte-identical.
  return withJurisdictionDirective(withLocaleDirective(orgCore, locale), {
    countryCode: baseline.snapshot.organization?.jurisdictionCode,
    subdivisionCode: baseline.snapshot.organization?.subdivisionCode,
    identifier: baseline.snapshot.organization?.ein,
    organizationName: orgName,
  });
}

export interface StableOrgMemorySnapshot {
  readonly text: string;
  readonly versionHash: string;
}

export interface StableOrgMemoryOptions {
  /** Max programs admitted into Layer 2 (default 12). */
  readonly maxPrograms?: number;
  /** Max durable memories admitted into Layer 2 (default 16). */
  readonly maxMemories?: number;
  /** Deterministic reference epoch (ms) for 7-day ACT-R recency bucketing. */
  readonly referenceEpochMs?: number;
}

/**
 * Layer 2 (Stable Per-Org Memory Snapshot): deterministic, sorted, version-hashed
 * snapshot of org profile, active programs, team roster, and durable recalled
 * memories. Explicitly excludes `snapshot.generatedAt`, per-turn timestamps,
 * volatile guidance, and fresh per-turn grounding snippets so consecutive turns
 * for the same org reuse the exact same KV prefix cache.
 */
export function buildStableOrgMemorySnapshot(
  baseline: PerceiveSnapshot,
  recalled: readonly RetrievedSource[] = [],
  orgIdOverride?: string,
  options?: StableOrgMemoryOptions,
): StableOrgMemorySnapshot {
  const lines: string[] = [];
  const org = baseline.snapshot.organization;
  const expectedOrgId = (orgIdOverride ?? org?.id ?? baseline.snapshot.nonprofitId ?? '').trim();

  if (org) {
    const name = (org.name ?? '').trim();
    if (name.length > 0) lines.push(`Organization: ${name} (id: ${org.id}).`);
    const ein = (org.ein ?? '').trim();
    if (ein.length > 0) lines.push(`EIN: ${ein}.`);
    const mission = (org.mission ?? '').trim();
    if (mission.length > 0) lines.push(`Mission: ${boundContextSnippet(mission)}`);
    const location = (org.location ?? '').trim();
    if (location.length > 0) lines.push(`Location: ${location}`);
    const category = (org.category ?? '').trim();
    if (category.length > 0) lines.push(`Sector / category: ${category}.`);
    const fyEnd = (org.fiscalYearEnd ?? '').trim();
    if (fyEnd.length > 0) lines.push(`Configured fiscal year end: ${fyEnd}.`);
    if (typeof org.foundedYear === 'number' && Number.isFinite(org.foundedYear)) {
      lines.push(`Founded: ${org.foundedYear}.`);
    }
    if (typeof org.annualBudget === 'number' && Number.isFinite(org.annualBudget)) {
      lines.push(
        `Revenue on record (reported or IRS Form 990): $${Math.round(org.annualBudget).toLocaleString('en-US')}.`,
      );
    }
    const digest = [org.description, org.issue, org.solution]
      .map((s) => (s ?? '').trim())
      .filter((s) => s.length > 0)
      .join(' ');
    if (digest.length > 0) {
      lines.push(`About: ${digest.length > 480 ? digest.slice(0, 480) : digest}`);
    }
  }

  const maxPrograms = Math.max(1, options?.maxPrograms ?? 12);
  const refEpochMs =
    typeof options?.referenceEpochMs === 'number' && Number.isFinite(options.referenceEpochMs)
      ? options.referenceEpochMs
      : 0;
  const activePrograms = admitActiveProgramsByActr(
    baseline.snapshot.programs,
    maxPrograms,
    refEpochMs,
  );
  if (activePrograms.length > 0) {
    lines.push('Active programs (sorted; cite as [program:<id>]):');
    for (const p of activePrograms) {
      const desc = (p.description ?? '').trim();
      const detail = desc.length > 0 ? `: ${boundContextSnippet(desc)}` : '';
      lines.push(`- ${p.name.trim()}${detail} (id: ${p.id})`);
    }
  }

  const activeRoster = [...(baseline.snapshot.team ?? [])]
    .filter((member) => {
      const name = (member.name ?? '').trim();
      const status = (member.status ?? 'active').toLowerCase();
      return name.length > 0 && Boolean(member.id) && status !== 'inactive';
    })
    .sort((a, b) => {
      const byRole = (a.role ?? '').toLowerCase().localeCompare((b.role ?? '').toLowerCase());
      if (byRole !== 0) return byRole;
      const byName = a.name.trim().toLowerCase().localeCompare(b.name.trim().toLowerCase());
      return byName !== 0 ? byName : a.id.localeCompare(b.id);
    })
    .slice(0, 24);
  if (activeRoster.length > 0) {
    lines.push('Organization roster (sorted):');
    for (const member of activeRoster) {
      const title = (member.title ?? '').trim();
      const titlePart = title.length > 0 ? `, ${title}` : '';
      lines.push(`- ${member.name.trim()} (${member.role}${titlePart}, id: ${member.id})`);
    }
  }

  const memoryLines = formatDurableOrgMemoryLines(
    recalled,
    expectedOrgId,
    options?.maxMemories ?? 16,
  );
  if (memoryLines.length > 0) {
    lines.push('Durable organization memories (sorted, background only):');
    lines.push(...memoryLines);
  }

  if (lines.length === 0) {
    return { text: '', versionHash: 'org_snapshot_v1:empty' };
  }

  const body = lines.join('\n');
  const versionHash = `org_snapshot_v1:${fnv1a64Hex(body)}`;
  return {
    text: `Stable organization memory snapshot (version: ${versionHash}):\n${body}`,
    versionHash,
  };
}

export interface ThreeLayerSystemPrompt {
  /** Layer 1: Global static prefix (Phil identity + global rules + tool-surface rules). */
  readonly layer1GlobalStatic: string;
  /** Layer 2: Stable per-org memory snapshot (sorted, version-hashed). */
  readonly layer2OrgMemory: string;
  /** Deterministic hash over Layer 1 + Layer 2 (the cacheable KV prefix). */
  readonly prefixHash: string;
  /** Deterministic version hash of Layer 2 alone. */
  readonly orgSnapshotVersion: string;
  /** Combined cacheable system prompt (Layer 1 + Layer 2) sent as `system`. */
  readonly cachedSystem: string;
  /** Layer 3: Per-turn dynamic directives sent as `volatileSystem` (after cache marker). */
  readonly layer3VolatileSystem: string;
}

export function assembleThreeLayerSystemPrompt(input: {
  layer1GlobalStatic: string;
  layer2OrgMemory: StableOrgMemorySnapshot;
  layer3VolatileSystem: string;
}): ThreeLayerSystemPrompt {
  const layer1 = input.layer1GlobalStatic.trim();
  const layer2 = input.layer2OrgMemory.text.trim();
  const cachedSystem = [layer1, layer2].filter((s) => s.length > 0).join('\n\n');
  return {
    layer1GlobalStatic: layer1,
    layer2OrgMemory: layer2,
    prefixHash: computePromptPrefixHash(layer1, layer2),
    orgSnapshotVersion: input.layer2OrgMemory.versionHash,
    cachedSystem,
    layer3VolatileSystem: input.layer3VolatileSystem.trim(),
  };
}

/**
 * The aware turn's task rules, ordered strictly by cache stability:
 *   1. Layer 1 (Global Static Prefix): read-tool, boundary, citation, admission,
 *      workspace guide, response shape, formatting, and helpfulness rules.
 *   2. Layer 2 (Org- & Person-Stable): org line, length / tone / proactivity,
 *      locale, and jurisdiction directives.
 *   3. Layer 3 (Dynamic Per-Turn, omitted when `withClock = false` and per-turn
 *      inputs are absent): clock grounding, recovery, page context, open program,
 *      open record anchors, and grant playbook.
 *
 * `NARRATION_GUIDANCE` stays subordinate to the rules above it and remains the
 * final block when no playbook is present.
 */
export function buildAwareSystem(
  baseline: PerceiveSnapshot,
  locale?: unknown,
  playbook?: GrantPlaybook | null,
  responseLength?: AwareResponseLength,
  pageContext?: unknown,
  pageEntityId?: unknown,
  programId?: unknown,
  tone?: AwareTone,
  proactivity?: AwareProactivity,
  recovery?: RecoveryContext,
  anchors?: TurnAnchors,
  /** False when the caller sends the date per-turn instead (awareSystem.ts). */
  withClock = true,
): string {
  const layer1 = buildGlobalStaticSystemRules();
  const layer2 = buildStableOrgDirectives(baseline, locale, responseLength, tone, proactivity);
  const stableCore = [layer1, layer2].filter((part) => part.length > 0).join('\n\n');

  // Layer 3 per-turn directives: empty when omitted (which is how `awareSystem.ts`
  // builds the cacheable `stable` prefix with `withClock = false`).
  const dynamicPrefix = [
    stableCore,
    withClock ? buildClockGrounding(baseline) : '',
    buildRecoveryDirective(recovery),
  ]
    .filter((part) => part.length > 0)
    .join('\n\n');
  const pageRules = withPageContextDirective(dynamicPrefix, pageContext, pageEntityId);
  const openProgram = buildOpenProgramDirective(programId);
  const programRules = openProgram.length > 0 ? `${pageRules}\n\n${openProgram}` : pageRules;
  const taskRules = withOpenRecordDirective(programRules, anchors);

  // Tool-flow guidance is appended AFTER the task rules (subordinate to the
  // cite-or-abstain framing) and BEFORE any playbook block when non-empty.
  const narratedRules =
    NARRATION_GUIDANCE.length > 0 ? `${taskRules}\n\n${NARRATION_GUIDANCE}` : taskRules;
  // The playbook is appended LAST so it is subordinate to the rules above. An absent /
  // blank playbook serializes to '', so nothing is appended.
  const playbookBlock = serializeGrantPlaybook(playbook ?? null);
  return playbookBlock.length > 0 ? `${narratedRules}\n\n${playbookBlock}` : narratedRules;
}
