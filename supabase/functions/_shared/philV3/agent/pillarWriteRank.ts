/**
 * Rank a routed turn's write tools by request match (cell F3) and assemble the
 * per-pillar or cross-pillar document-intake tool pack (cell 4).
 *
 * Pure. No model call, no I/O, no `any`, no em dashes.
 */

import { getToolDecl } from '../../lam/tools/mod.ts';
import type { AgentActionTool, AgentReadTool } from './types.ts';

// prettier-ignore
const STOP_WORDS: ReadonlySet<string> = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'can', 'do', 'for', 'from', 'i', 'in', 'into',
  'is', 'it', 'me', 'my', 'of', 'on', 'or', 'our', 'please', 'the', 'this', 'that', 'to', 'up',
  'us', 'we', 'with', 'you', 'your', 'new', 'add', 'create', 'set', 'stage', 'update', 'change',
  'edit', 'make', 'phil',
]);

// prettier-ignore
export const SYNONYM_PREFERRED: ReadonlyArray<readonly [string, string]> = [
  ['stage_expense_category', 'expense_categorize'], ['mission_edit', 'stage_mission_edit'],
  ['mission_seed', 'stage_mission_seed'], ['grant_approve', 'grant_approval'],
];

export function dedupeToolSynonyms<T extends { tool: { name: string } }>(
  items: readonly T[],
  presentNames: ReadonlySet<string>,
): T[] {
  const drop = new Set(
    SYNONYM_PREFERRED.filter(([leg, pref]) => presentNames.has(leg) && presentNames.has(pref)).map(
      ([leg]) => leg,
    ),
  );
  return items.filter((t) => !drop.has(t.tool.name));
}

/** Lowercase word stems: letters and digits only, a trailing plural `s` dropped. */
export function requestTerms(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.toLowerCase().split(/[^a-z0-9]+/)) {
    if (raw.length < 2 || STOP_WORDS.has(raw)) continue;
    out.push(raw.length > 3 && raw.endsWith('s') && !raw.endsWith('ss') ? raw.slice(0, -1) : raw);
  }
  return out;
}

const normalizedPhrase = (text: string): string => ` ${requestTerms(text).join(' ')} `;

export interface WriteVocab {
  readonly title: string;
  readonly keywords?: readonly string[];
}

export type WriteVocabLookup = (toolName: string) => WriteVocab | undefined;

export const declaredWriteVocab: WriteVocabLookup = (toolName) => {
  const decl = getToolDecl(toolName);
  return decl ? { title: decl.card.title, keywords: decl.keywords } : undefined;
};

/** How well one tool matches the request. 0 means no evidence either way. */
export function writeMatchScore(
  toolName: string,
  request: string,
  lookup: WriteVocabLookup = declaredWriteVocab,
): number {
  const known = lookup(toolName);
  const vocab = new Set(requestTerms(`${toolName} ${known?.title ?? ''}`));
  const asked = new Set(requestTerms(request));
  let score = 0;
  for (const term of vocab) if (asked.has(term)) score += 1;
  const phrase = normalizedPhrase(request);
  for (const keyword of known?.keywords ?? []) {
    const terms = requestTerms(keyword);
    if (terms.length > 0 && phrase.includes(` ${terms.join(' ')} `)) score += 2 * terms.length;
  }
  return score;
}

/** The `slots` best-matching tools, returned in catalog order (ties keep catalog order). */
export function pickWritesByRequest<T extends { tool: { name: string } }>(
  tools: readonly T[],
  slots: number,
  request: string | null | undefined,
  lookup: WriteVocabLookup = declaredWriteVocab,
): T[] {
  const take = Math.max(0, slots);
  const text = (request ?? '').trim();
  if (tools.length <= take || text.length === 0) return tools.slice(0, take);
  const ranked = tools
    .map((tool, index) => ({ index, score: writeMatchScore(tool.tool.name, text, lookup) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, take)
    .map((entry) => entry.index)
    .sort((a, b) => a - b);
  return ranked.map((index) => tools[index]);
}

const ORG_DOC_READ_NAMES: ReadonlySet<string> = new Set(['search_org_knowledge', 'open_passage']);

/** Select `slots` read tools while retaining `search_org_knowledge` and `open_passage`. */
export function pickReadsWithOrgKnowledge(
  reads: readonly AgentReadTool[],
  slots: number,
  request: string | null | undefined,
): AgentReadTool[] {
  const take = Math.max(0, slots);
  if (take === 0 || reads.length === 0) return [];
  if (reads.length <= take) return [...reads];
  const docReads = reads.filter(
    (t) => ORG_DOC_READ_NAMES.has(t.tool.name) || ORG_DOC_READ_NAMES.has(t.capabilityName),
  );
  const domainReads = reads.filter(
    (t) => !ORG_DOC_READ_NAMES.has(t.tool.name) && !ORG_DOC_READ_NAMES.has(t.capabilityName),
  );
  const keptDocs = docReads.slice(
    0,
    Math.min(docReads.length, Math.max(0, take - Math.min(2, domainReads.length))),
  );
  const keptDomain = pickWritesByRequest(
    domainReads,
    Math.max(0, take - keptDocs.length),
    request,
    () => undefined,
  );
  const selected = new Set([...keptDomain, ...keptDocs]);
  return reads.filter((t) => selected.has(t));
}

const WORKSPACE_FILE_CUE_RE = /\b(?:workspaceFileId|workspace_file_id)\b/i;

const EXPLICIT_WORKSPACE_INTAKE_RE =
  /(?:(?<!\b(?:a|one|each)\s)\b(?:stage|populate|import|ingest|hydrate|sync)\s+(?:all\s+|our\s+|the\s+|missing\s+|candidate\s+|extracted\s+|workspace\s+)*records\b|\b(?:update|populate|set\s*up|build|seed|sync|hydrate|configure|fill\s+in)\s+(?:our|my|the)\s+(?:entire\s+|whole\s+)?workspace\s+from\b|\bonboard(?:\s+(?:us|me|our\s+(?:org|organization|nonprofit|workspace)))?\s+from\b)/i;

const DOCUMENT_SOURCE_CUE_RE =
  /(?:\b(?:uploaded|attached)\s+(?:files?|documents?|pdfs?|word\s+docs?|docx|spreadsheets?|sheets?|workbooks?|csvs?|990s?|audits?|budgets?|bylaws|letters?|packets?|nofos?|agreements?|statements?|notes?)\b|\b(?:this|that|these|the)\s+(?:documents?|files?|pdfs?|word\s+docs?|docx|spreadsheets?|sheets?|workbooks?|csvs?|attachments?|packets?|nofos?)\b|\b(?:attachments?|uploaded\s+to\s+(?:our\s+|the\s+)?workspace|from\s+(?:the\s+|our\s+)?(?:uploaded|attached)\b)\b|\b[a-z0-9_.-]+\.(?:pdf|docx?|xlsx?|csv|txt|md|markdown)\b|\b(?:audited\s+financials?|financial\s+audit|audit\s+(?:report|statements?|pdf|file|document)|(?:our|the|fy\s*\d{2,4})\s+(?:fy\s*\d{2,4}\s+)?audit|form\s+990(?:-[a-z0-9]+)?|irs\s+990|\b990\s+(?:filing|return|pdf|document)|bylaws|articles\s+of\s+incorporation|determination\s+letter|501\s*\(\s*c\s*\)\s*\(\s*3\s*\)\s+letter|award\s+letter|grant\s+agreement|nofo\s+(?:pdf|file|document|attachment)|budget\s+(?:sheet|spreadsheet|workbook|pdf|file|document)|from\s+(?:our|the|this)\s+(?:fy\s*\d{2,4}\s+|annual\s+|operating\s+|approved\s+|board[-\s]approved\s+)?budget)\b)/i;

const INTAKE_MUTATION_CUE_RE =
  /(?:\b(?:stage|staging|import|ingest|extract|populate|onboard|onboarding|hydrate|seed|sync|set\s*up|setup|update|create|add|record|log|enter|load|apply|capture|build\s+out|fill\s+in)\b|\b(?:take|put|pull|bring|save|move|copy)\s+(?:it|this|these|that|everything|all(?:\s+of\s+(?:it|this|them))?)\s+(?:in\s*to|into|to)\s+(?:our|my|the)\s+(?:details|profile|workspace|records?|organization|org|account|system)\b)/i;

// prettier-ignore
const MULTI_DOMAIN_NOUN_PATTERNS: ReadonlyArray<RegExp> = [
  /\bprograms?\b/i, /\b(?:budgets?|operating\s+budget)\b/i, /\b(?:funds?|endowments?|net\s+assets?)\b/i,
  /\b(?:grants?|awards?|allocations?)\b/i, /\b(?:donors?|pledges?)\b/i,
  /\b(?:org(?:anization)?\s+profile|mission|ein|bylaws|determination\s+letter)\b/i,
];

/** True when a turn ingests uploaded documents or stages records across 3+ domains. */
export function detectDocumentIntakeTurn(question: string | null | undefined): boolean {
  const q = (question ?? '').trim();
  if (q.length === 0) return false;
  if (WORKSPACE_FILE_CUE_RE.test(q) || EXPLICIT_WORKSPACE_INTAKE_RE.test(q)) return true;
  if (DOCUMENT_SOURCE_CUE_RE.test(q) && INTAKE_MUTATION_CUE_RE.test(q)) return true;
  return (
    /\b(?:stage|populate|import|ingest|onboard|hydrate|seed)\b/i.test(q) &&
    MULTI_DOMAIN_NOUN_PATTERNS.filter((re) => re.test(q)).length >= 3
  );
}

// prettier-ignore
const DOC_INTAKE_PRIORITY_READS: readonly string[] = [
  'search_org_knowledge', 'open_passage', 'list_active_programs', 'list_programs', 'get_program_detail',
  'list_budgets', 'list_funds', 'list_awarded_grants', 'list_grant_applications', 'list_grants',
  'list_grant_allocations', 'list_top_donors', 'list_recent_donations', 'get_burn_summary',
  'get_compliance_posture', 'delegate_to_auditor', 'delegate_to_programs', 'delegate_to_grants',
  'delegate_to_development', 'delegate_to_compliance',
];
const DOC_INTAKE_READ_SET: ReadonlySet<string> = new Set(DOC_INTAKE_PRIORITY_READS);

// prettier-ignore
const DOC_INTAKE_EXACT_WRITES: ReadonlySet<string> = new Set([
  'budget_create_or_approve', 'fund_upsert', 'org_financial_snapshot_stage',
  'grant_allocation_upsert', 'vendor_invoice_create',
  'program-create', 'program_update', 'program_budget_line_add', 'program_budget_line_update',
  'record_awarded_grant', 'grant-create', 'grant_application_update',
  'create_donor_pledge', 'donor-add',
  'org_profile_update', 'org_identity_compliance_stage', 'mission_edit', 'stage_mission_edit',
]);

// prettier-ignore
const DOC_INTAKE_WRITE_PREFIXES: ReadonlyArray<RegExp> = [
  /^fund_(?:upsert|create|update|stage)$/i,
  /^(?:org_)?financial_snapshot_(?:stage|upsert|update|create)$/i,
  /^(?:create_)?donor_pledge(?:_create|_upsert|_stage)?$/i,
  /^org_(?:identity|compliance)_[a-z0-9_]+$/i,
];

export const isDocumentIntakeReadTool = (name: string): boolean =>
  DOC_INTAKE_READ_SET.has(name.trim());
export const isDocumentIntakeWriteTool = (name: string): boolean => {
  const clean = name.trim();
  return (
    DOC_INTAKE_EXACT_WRITES.has(clean) || DOC_INTAKE_WRITE_PREFIXES.some((re) => re.test(clean))
  );
};

export function selectDocumentIntakePack(
  readTools: readonly AgentReadTool[],
  actionTools: readonly AgentActionTool[],
  isTrap: (name: string) => boolean,
  requestText: string | null | undefined,
  intakeCap = 32,
): { boundedReads: AgentReadTool[]; boundedActions: AgentActionTool[] } {
  const safeReads = readTools.filter(
    (t) =>
      !isTrap(t.capabilityName) &&
      !isTrap(t.tool.name) &&
      (isDocumentIntakeReadTool(t.tool.name) || isDocumentIntakeReadTool(t.capabilityName)),
  );
  const safeActions = actionTools.filter(
    (t) =>
      !isTrap(t.capabilityName) &&
      !isTrap(t.tool.name) &&
      (isDocumentIntakeWriteTool(t.tool.name) || isDocumentIntakeWriteTool(t.capabilityName)),
  );
  const present = new Set([
    ...safeReads.map((t) => t.tool.name),
    ...safeActions.map((t) => t.tool.name),
  ]);
  const dedupedReads = dedupeToolSynonyms(safeReads, present);
  const dedupedActions = dedupeToolSynonyms(safeActions, present);
  const rank = (t: AgentReadTool): number => {
    const idx = DOC_INTAKE_PRIORITY_READS.indexOf(t.tool.name);
    if (idx >= 0) return idx;
    const capIdx = DOC_INTAKE_PRIORITY_READS.indexOf(t.capabilityName);
    return capIdx >= 0 ? capIdx : DOC_INTAKE_PRIORITY_READS.length;
  };
  const maxReads = Math.min(12, Math.max(4, intakeCap - dedupedActions.length));
  const boundedReads = [...dedupedReads].sort((a, b) => rank(a) - rank(b)).slice(0, maxReads);
  const boundedActions = pickWritesByRequest(
    dedupedActions,
    Math.max(0, intakeCap - boundedReads.length),
    requestText,
  );
  return { boundedReads, boundedActions };
}

export function selectStandardPillarPack(args: {
  readTools: readonly AgentReadTool[];
  actionTools: readonly AgentActionTool[];
  allowedReads: ReadonlySet<string>;
  allowedWrites: ReadonlySet<string>;
  includeConnectors: boolean;
  isTrap: (name: string) => boolean;
  totalCap: number;
  requestText: string | null | undefined;
}): { boundedReads: AgentReadTool[]; boundedActions: AgentActionTool[] } {
  const safeReads = args.readTools.filter(
    (t) =>
      !args.isTrap(t.capabilityName) &&
      !args.isTrap(t.tool.name) &&
      (args.allowedReads.has(t.tool.name) ||
        args.allowedReads.has(t.capabilityName) ||
        (args.includeConnectors && /^list_[a-z0-9_]+_records$/.test(t.tool.name))),
  );
  const safeActions = args.actionTools.filter(
    (t) =>
      !args.isTrap(t.capabilityName) &&
      !args.isTrap(t.tool.name) &&
      (args.allowedWrites.has(t.tool.name) ||
        args.allowedWrites.has(t.capabilityName) ||
        (args.includeConnectors && /^[a-z0-9_]+_in_[a-z0-9_]+$/.test(t.tool.name))),
  );
  const present = new Set([
    ...safeReads.map((t) => t.tool.name),
    ...safeActions.map((t) => t.tool.name),
  ]);
  const dedupedReads = dedupeToolSynonyms(safeReads, present);
  const dedupedActions = dedupeToolSynonyms(safeActions, present);
  const actionSlots = Math.min(dedupedActions.length, Math.max(2, Math.floor(args.totalCap / 2)));
  const boundedReads = pickReadsWithOrgKnowledge(
    dedupedReads,
    Math.max(0, args.totalCap - actionSlots),
    args.requestText,
  );
  const boundedActions = pickWritesByRequest(
    dedupedActions,
    Math.max(0, args.totalCap - boundedReads.length),
    args.requestText,
  );
  return { boundedReads, boundedActions };
}
