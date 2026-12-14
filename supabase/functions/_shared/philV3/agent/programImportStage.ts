/**
 * Program-import turn: find programs the organization already operates, stage
 * them for approval, then stage a cited grant save per program.
 *
 * Cross-pillar document-intake turns defer to `pillarWriteRank.ts` rather than
 * this program-only web/atlas discovery path. Staging only. No `any`. No em dashes.
 */

import type { PhilV3Citation } from '../citation.ts';
import { detectDocumentIntakeTurn } from './pillarWriteRank.ts';
import type { AgentReadTool, ReadToolContext, RetrievalBudget, RetrievedSource } from './types.ts';

export const PROGRAM_IMPORT_READS = 8;
export const PROGRAM_IMPORT_ACTIONS = 12;
export const PROGRAM_IMPORT_LOOP_CAP = 12;

const PROGRAM_RE = /\bprograms?\b/i;
const SINGLE_NEW_RE = /\b(?:a|an|one|new)\s+program\b/i;
const BULK_RE = /\b(?:all|every|our|the)\s+programs\b|\bprograms?\s+(?:we|that we)\b/i;
// prettier-ignore
const IMPORT_RE = /\b(?:find|import|populate|load|add|create|created|seed|stage|discover|set\s*up|setup)\b/i;
// prettier-ignore
const EXISTING_RE = /\b(?:operate|operates|operating|run|runs|running|offer|offers|provide|provides|already|currently)\b/i;
const WORKSPACE_RE = /\bworkspace\b/i;
const READ_ONLY_RE = /\b(?:what|which|list|show)\b(?:\s+\w+){0,4}\s+programs?\b/i;
const DIRECT_IMPORT_RE = /\b(?:populate|import)\b/i;
// prettier-ignore
const LIST_RE = /(?:programs?|services?|initiatives?|offerings?)\s+(?:include|span|cover|are|focus\s+on)\s+([^.?!]+)/gi;
// prettier-ignore
const OPERATES_RE = /(?:operates|runs|provides|offers|delivers)\s+(?:(?:a|an|the|its|their)\s+)?([^.,;]{4,80})/gi;
const GRANT_RE = /\b(?:grants?|funders?|rfp|funding opportunity|open funding)\b/i;
// prettier-ignore
const STOP = new Set([
  'program', 'programs', 'community', 'center', 'centre', 'services', 'service',
  'people', 'peoples', 'organization', 'nonprofit', 'their', 'with', 'from', 'that', 'this', 'your',
]);

// prettier-ignore
export interface OperatingProgram { name: string; description: string; marker: string }
// prettier-ignore
export interface CitedGrantMatch { title: string; url: string; marker: string; programName: string; grantOpportunityId?: string }
// prettier-ignore
export interface ProgramImportStageRequest { capability: 'program-create' | 'grant-save-to-workspace'; args: Record<string, unknown> }

/** True when the user wants existing programs discovered and staged (not cross-pillar doc intake). */
export function detectProgramImportIntent(message: string): boolean {
  const text = message.trim();
  if (detectDocumentIntakeTurn(text) || !PROGRAM_RE.test(text)) return false;
  if (SINGLE_NEW_RE.test(text) && !BULK_RE.test(text)) return false;
  if (READ_ONLY_RE.test(text) && !IMPORT_RE.test(text)) return false;
  if (!IMPORT_RE.test(text)) return false;
  return (
    DIRECT_IMPORT_RE.test(text) ||
    EXISTING_RE.test(text) ||
    BULK_RE.test(text) ||
    WORKSPACE_RE.test(text)
  );
}

/** Volatile guidance for an import turn: stage from cited sources, do not interview. */
export function programImportDiscoveryGuidance(): string {
  return (
    '[Multi-Phase Creation Discovery: Program -> DISCOVERY THEN STAGE] ' +
    'The user asked you to find programs this organization already operates and stage them in the workspace. ' +
    'Do not ask facet questions and do not ask them to paste a program list when a cited source can name the programs. ' +
    'Read the nonprofit atlas, the public web, and any Form 990 or profile text already retrieved. ' +
    'Cite atlas rows as [nonprofit:<id>] and web pages as [web:<id>] using the citationMarker on each result. ' +
    'Call program-create once per cited program with status active. ' +
    'Then search grants for each program and call grant-save-to-workspace for each good cited match. ' +
    'Tell the user how many grants you staged and that they are in the Grants workspace. ' +
    'Separate cited findings from staged proposals. Nothing is written until they approve.'
  );
}

/** Discovery needs more than the standard 5 reads and 3 stages. Flag-independent. */
export const programImportBudget = (budget: RetrievalBudget): RetrievalBudget => ({
  readsLeft: Math.max(budget.readsLeft, PROGRAM_IMPORT_READS),
  actionsLeft: Math.max(budget.actionsLeft, PROGRAM_IMPORT_ACTIONS),
});

const cleanName = (raw: string): string =>
  raw
    .replace(/^(?:and|or|free|a|an|the|our|their)\s+/i, '')
    .replace(/[.;:,?!]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

function titleCase(phrase: string): string {
  const small = new Set(['and', 'or', 'of', 'for', 'in', 'on', 'to', 'at', 'by', 'with']);
  return phrase
    .split(' ')
    .filter(Boolean)
    .map((word, idx) => {
      const lower = word.toLowerCase();
      return idx > 0 && small.has(lower) ? lower : lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

function addProgram(
  into: OperatingProgram[],
  seen: Set<string>,
  raw: string,
  marker: string,
  description: string,
): void {
  const cleaned = cleanName(raw);
  if (cleaned.length < 4 || cleaned.length > 80) return;
  const name = titleCase(cleaned).slice(0, 80);
  const key = name.toLowerCase();
  if (seen.has(key)) return;
  seen.add(key);
  into.push({ name, description: description.replace(/\s+/g, ' ').trim().slice(0, 240), marker });
}

/** Program names that a cited atlas, web, or 990 block actually lists. Never invents one. */
export function extractOperatingPrograms(
  blocks: readonly { text: string; marker: string }[],
): OperatingProgram[] {
  const out: OperatingProgram[] = [];
  const seen = new Set<string>();
  for (const block of blocks) {
    const text = block.text.replace(/\s+/g, ' ').trim();
    if (text.length < 8) continue;
    const description = text.slice(0, 240);
    for (const match of text.matchAll(new RegExp(LIST_RE.source, 'gi'))) {
      for (const part of (match[1] ?? '').split(/\s*,\s*(?:and\s+)?|\s+and\s+|\s*;\s*/i)) {
        addProgram(out, seen, part, block.marker, description);
        if (out.length >= 6) return out;
      }
    }
    for (const match of text.matchAll(new RegExp(OPERATES_RE.source, 'gi'))) {
      addProgram(out, seen, match[1] ?? '', block.marker, description);
      if (out.length >= 6) return out;
    }
  }
  return out;
}

function markerFor(citation: PhilV3Citation): string {
  if (citation.kind === 'nonprofit') return `[nonprofit:${citation.nonprofitId}]`;
  if (citation.kind === 'web') return `[web:${citation.sourceId}]`;
  if (citation.kind === 'foundation') return `[foundation:${citation.foundationId}]`;
  return '';
}

function sourceBlocks(retrieved: readonly RetrievedSource[]): { text: string; marker: string }[] {
  const blocks: { text: string; marker: string }[] = [];
  for (const source of retrieved) {
    if (!source.citation) continue;
    const marker = markerFor(source.citation);
    if (!marker || !['nonprofit', 'web', 'foundation'].includes(source.citation.kind)) continue;
    blocks.push({
      text: [source.snippet, source.evidence ?? ''].filter(Boolean).join(' '),
      marker,
    });
  }
  return blocks;
}

const tokens = (name: string): string[] =>
  name
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 4 && !STOP.has(t));

// prettier-ignore
interface GrantCandidate { title: string; url: string; text: string; marker: string; grantOpportunityId?: string }

function grantCandidates(retrieved: readonly RetrievedSource[]): GrantCandidate[] {
  const out: GrantCandidate[] = [];
  for (const source of retrieved) {
    const citation = source.citation;
    if (!citation || (citation.kind !== 'web' && citation.kind !== 'opportunity')) continue;
    const text = `${source.label} ${source.snippet} ${source.evidence ?? ''}`;
    if (!GRANT_RE.test(text)) continue;
    const url =
      citation.kind === 'web' ? citation.url : (text.match(/https?:\/\/[^\s\]]+/)?.[0] ?? '');
    if (!url.startsWith('http')) continue;
    const title =
      citation.kind === 'web' && citation.title
        ? citation.title
        : source.label.replace(/\s+/g, ' ').trim().slice(0, 120) || 'Cited grant';
    out.push({
      title,
      url,
      text,
      marker: markerFor(citation),
      ...(citation.kind === 'opportunity' ? { grantOpportunityId: citation.opportunityId } : {}),
    });
  }
  return out;
}

/** Assign each cited grant page to the program it actually names. Cap two per program. */
export function matchGrantsToPrograms(
  programs: readonly OperatingProgram[],
  retrieved: readonly RetrievedSource[],
): CitedGrantMatch[] {
  const counts = new Map<string, number>();
  const used = new Set<string>();
  const matches: CitedGrantMatch[] = [];
  for (const grant of grantCandidates(retrieved)) {
    if (used.has(grant.url)) continue;
    let best: OperatingProgram | null = null;
    let bestScore = 0;
    const haystack = `${grant.title} ${grant.text}`.toLowerCase();
    for (const program of programs) {
      const score = tokens(program.name).filter((t) => haystack.includes(t)).length;
      if (score > bestScore) {
        best = program;
        bestScore = score;
      }
    }
    if (!best || bestScore === 0 || (counts.get(best.name) ?? 0) >= 2) continue;
    counts.set(best.name, (counts.get(best.name) ?? 0) + 1);
    used.add(grant.url);
    matches.push({
      title: grant.title,
      url: grant.url,
      marker: grant.marker,
      programName: best.name,
      ...(grant.grantOpportunityId ? { grantOpportunityId: grant.grantOpportunityId } : {}),
    });
  }
  return matches;
}

export function composeProgramImportReply(
  programs: readonly OperatingProgram[],
  grants: readonly CitedGrantMatch[],
): string {
  const lines = programs.map(
    (p) => `${p.name} is a program this organization operates ${p.marker}.`,
  );
  if (grants.length > 0 && grants[0].marker) {
    lines.push(
      `I found ${grants.length} grants, they're in your Grants workspace ${grants[0].marker}.`,
    );
  }
  return lines.join(' ');
}

function stageRequests(
  programs: readonly OperatingProgram[],
  grants: readonly CitedGrantMatch[],
  already: ReadonlySet<string>,
  slots: number,
): ProgramImportStageRequest[] {
  const stages: ProgramImportStageRequest[] = [];
  for (const program of programs) {
    if (stages.length >= slots) break;
    if (!already.has(program.name.toLowerCase())) {
      stages.push({
        capability: 'program-create',
        args: { name: program.name, description: program.description, status: 'active' },
      });
    }
  }
  const savedUrls = new Set<string>();
  for (const grant of grants) {
    if (stages.length >= slots || savedUrls.has(grant.url)) continue;
    savedUrls.add(grant.url);
    stages.push({
      capability: 'grant-save-to-workspace',
      args: {
        sourceUrl: grant.url,
        title: grant.title,
        programName: grant.programName,
        ...(grant.grantOpportunityId ? { grantOpportunityId: grant.grantOpportunityId } : {}),
        // prettier-ignore
        pursuitAssessment: { decisionStatus: 'pursue', missingVerifiedInputs: [], verifiedReasons: [`Cited match for ${grant.programName}.`], verifiedBlockers: [], verifiedMetrics: [] },
      },
    });
  }
  return stages;
}

export interface ApplyProgramImportInput {
  message: string;
  draftText: string;
  orgName: string;
  retrieved: RetrievedSource[];
  stagedNames: ReadonlySet<string>;
  actionSlots: number;
  readTools: readonly AgentReadTool[];
  readContext: ReadToolContext;
  canRead: () => boolean;
  onRead: () => void;
}

// prettier-ignore
export interface ApplyProgramImportResult { text: string; stages: ProgramImportStageRequest[] }

interface PlannedRead {
  readonly name: string;
  readonly args: Record<string, unknown>;
}

async function callReadsParallel(
  input: ApplyProgramImportInput,
  planned: readonly PlannedRead[],
): Promise<void> {
  const scheduled: Array<{ tool: AgentReadTool; args: Record<string, unknown> }> = [];
  for (const item of planned) {
    if (!input.canRead()) break;
    const tool = input.readTools.find(
      (i) => i.tool.name === item.name || i.capabilityName === item.name,
    );
    if (!tool) continue;
    input.onRead();
    scheduled.push({ tool, args: item.args });
  }
  if (scheduled.length === 0) return;
  const settled = await Promise.allSettled(
    scheduled.map(({ tool, args }) => tool.run(args, input.readContext)),
  );
  for (const outcome of settled) {
    if (outcome.status === 'fulfilled' && outcome.value.ok) {
      for (const source of outcome.value.retrieved) input.retrieved.push(source);
    }
  }
}

export async function applyProgramImportTurn(
  input: ApplyProgramImportInput,
): Promise<ApplyProgramImportResult> {
  if (!detectProgramImportIntent(input.message)) return { text: input.draftText, stages: [] };
  const orgName = input.orgName.trim();
  let programs = extractOperatingPrograms(sourceBlocks(input.retrieved));
  if (programs.length === 0 && orgName.length > 0) {
    await callReadsParallel(input, [
      { name: 'search_nonprofit_atlas', args: { query: orgName } },
      { name: 'search_public_web', args: { query: `${orgName} programs services` } },
    ]);
    programs = extractOperatingPrograms(sourceBlocks(input.retrieved));
  }
  let grants = matchGrantsToPrograms(programs, input.retrieved);
  const unmatched = programs.filter((p) => !grants.some((g) => g.programName === p.name));
  await callReadsParallel(
    input,
    unmatched.slice(0, 4).map((program) => ({
      name: 'search_public_web',
      args: { query: `open grants for ${program.name} nonprofit` },
    })),
  );
  if (unmatched.length > 0) grants = matchGrantsToPrograms(programs, input.retrieved);
  if (programs.length === 0) return { text: input.draftText, stages: [] };
  return {
    text: composeProgramImportReply(programs, grants),
    stages: stageRequests(programs, grants, input.stagedNames, Math.max(0, input.actionSlots)),
  };
}
