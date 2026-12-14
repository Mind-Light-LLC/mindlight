import type { PhilV3Citation } from '../citation.ts';
import { composeSystemPrompt, PHIL_IDENTITY } from '../identity.ts';
import { fenceUntrusted, PROVENANCE_DIRECTIVE } from '../provenance.ts';
import type { GenerateRequest } from '../providers/types.ts';
import { citationKey } from './grantDraft.io.ts';
import type { RecipeGroundingPack } from './recipe.io.ts';

export const PROGRESS_REPORT_SECTIONS = [
  'summary',
  'progressAgainstGoals',
  'challenges',
  'nextPeriod',
] as const;

export type ProgressReportSection = (typeof PROGRESS_REPORT_SECTIONS)[number];

export interface ProgressReportClaim {
  text: string;
  citationKey: string;
}

export interface ProgressReportProposal {
  summary: ProgressReportClaim[];
  progressAgainstGoals: ProgressReportClaim[];
  challenges: ProgressReportClaim[];
  nextPeriod: ProgressReportClaim[];
}

export interface ProgressReportParseResult {
  value: ProgressReportProposal | null;
  issues: string[];
}

export interface ProgressReportSourceEntry {
  citation: PhilV3Citation;
  text: string;
}

const MAX_RESPONSE_CHARS = 24_000;
const MAX_CLAIMS_PER_SECTION = 4;
const MAX_CLAIM_TEXT = 1_000;
const MAX_CITATION_KEY = 256;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function exactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  return actual.length === expected.length && actual.every((key, index) => key === expected[index]);
}

function responseSchema(): Record<string, unknown> {
  const claim = {
    type: 'object',
    additionalProperties: false,
    required: ['text', 'citationKey'],
    properties: {
      text: { type: 'string', minLength: 1, maxLength: MAX_CLAIM_TEXT },
      citationKey: { type: 'string', minLength: 1, maxLength: MAX_CITATION_KEY },
    },
  };
  return {
    type: 'object',
    additionalProperties: false,
    required: [...PROGRESS_REPORT_SECTIONS],
    properties: Object.fromEntries(
      PROGRESS_REPORT_SECTIONS.map((section) => [
        section,
        {
          type: 'array',
          minItems: 1,
          maxItems: MAX_CLAIMS_PER_SECTION,
          items: claim,
        },
      ]),
    ),
  };
}

export function progressReportSourceIndex(
  pack: RecipeGroundingPack,
): Map<string, ProgressReportSourceEntry> {
  const sources = new Map<string, ProgressReportSourceEntry>();
  for (const entry of pack.ledger) {
    sources.set(citationKey(entry.citation), { citation: entry.citation, text: entry.snippet });
  }
  for (const entry of pack.programs) {
    sources.set(citationKey(entry.citation), {
      citation: entry.citation,
      text: `${entry.name}. ${entry.snippet}`,
    });
  }
  for (const entry of pack.outcomes) {
    sources.set(citationKey(entry.citation), { citation: entry.citation, text: entry.snippet });
  }
  for (const entry of pack.chunks) {
    sources.set(citationKey(entry.citation), { citation: entry.citation, text: entry.snippet });
  }
  return sources;
}

function serializeSources(pack: RecipeGroundingPack): string {
  return [...progressReportSourceIndex(pack)]
    .map(([key, entry]) => `[${key}] ${entry.text}`)
    .join('\n');
}

export function buildProgressReportRequest(args: {
  model: string;
  request: string;
  pack: RecipeGroundingPack;
}): GenerateRequest {
  const system = composeSystemPrompt(
    PHIL_IDENTITY,
    'Draft a grant progress report as JSON with four required section arrays: summary, ' +
      'progressAgainstGoals, challenges, and nextPeriod. Each array must contain one to four ' +
      'objects with exactly {"text": string, "citationKey": string}. There is no free-form body. ' +
      'Every object is one complete factual claim and must carry one exact canonical citation key ' +
      'from the source pack that fully supports it. Separate actual from target, planned from ' +
      'completed, and reporting period from cumulative totals. Preserve the entity, value, unit, ' +
      'status, and time scope. Do not infer causes or effects. The operator request is intent, not ' +
      'evidence. Never use a fact from it unless the source pack also supports that fact. Do not ' +
      'emit placeholders, [TO CONFIRM], [IMPACT], markdown headings, citation markers inside text, ' +
      `or unsupported filler. ${PROVENANCE_DIRECTIVE}`,
  );
  const boundedRequest = args.request.trim().slice(0, 2_000);
  const sources = fenceUntrusted('SOURCE PACK', serializeSources(args.pack));
  return {
    model: args.model,
    system,
    messages: [
      {
        role: 'user',
        content:
          `REQUEST:\n${boundedRequest || 'Draft the progress report.'}\n\n` +
          `SOURCE PACK:\n${sources || '(empty)'}\n\nReturn the report JSON now.`,
      },
    ],
    responseSchema: responseSchema(),
    maxTokens: 2_200,
    temperature: 0,
    jsonMode: true,
  };
}

function parseClaim(
  value: unknown,
  label: string,
): { value: ProgressReportClaim | null; issue: string } {
  if (!isRecord(value) || !exactKeys(value, ['text', 'citationKey'])) {
    return { value: null, issue: `${label}: claim must contain only text and citationKey.` };
  }
  if (
    typeof value.text !== 'string' ||
    value.text.trim() !== value.text ||
    value.text.length === 0 ||
    value.text.length > MAX_CLAIM_TEXT ||
    value.text.includes('\n') ||
    value.text.includes('—') ||
    /\[[^\]]*\]/.test(value.text)
  ) {
    return { value: null, issue: `${label}: claim text is invalid or contains a placeholder.` };
  }
  if (
    typeof value.citationKey !== 'string' ||
    value.citationKey.trim() !== value.citationKey ||
    value.citationKey.length === 0 ||
    value.citationKey.length > MAX_CITATION_KEY
  ) {
    return { value: null, issue: `${label}: citation key is missing or invalid.` };
  }
  return { value: { text: value.text, citationKey: value.citationKey }, issue: '' };
}

export function parseProgressReportResponse(text: string): ProgressReportParseResult {
  if (text.length === 0 || text.length > MAX_RESPONSE_CHARS) {
    return { value: null, issues: ['Progress report response is empty or oversized.'] };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.trim());
  } catch {
    return { value: null, issues: ['Progress report response is malformed JSON.'] };
  }
  if (!isRecord(parsed) || !exactKeys(parsed, PROGRESS_REPORT_SECTIONS)) {
    return { value: null, issues: ['Progress report response has missing or extra sections.'] };
  }

  const proposal: ProgressReportProposal = {
    summary: [],
    progressAgainstGoals: [],
    challenges: [],
    nextPeriod: [],
  };
  const issues: string[] = [];
  const seenText = new Set<string>();
  for (const section of PROGRESS_REPORT_SECTIONS) {
    const values = parsed[section];
    if (!Array.isArray(values) || values.length === 0 || values.length > MAX_CLAIMS_PER_SECTION) {
      issues.push(`${section}: section must contain one to ${MAX_CLAIMS_PER_SECTION} claims.`);
      continue;
    }
    values.forEach((value, index) => {
      const claim = parseClaim(value, `${section}[${index}]`);
      if (!claim.value) {
        issues.push(claim.issue);
        return;
      }
      const normalized = claim.value.text.toLocaleLowerCase();
      if (seenText.has(normalized)) {
        issues.push(`${section}[${index}]: duplicate claim text.`);
        return;
      }
      seenText.add(normalized);
      proposal[section].push(claim.value);
    });
  }
  return issues.length > 0 ? { value: null, issues } : { value: proposal, issues: [] };
}
