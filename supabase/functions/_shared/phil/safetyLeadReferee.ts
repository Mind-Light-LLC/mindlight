/**
 * Deterministic Safety-Lead referee for Phil sub-agents (Edge / Deno runtime).
 *
 * Runs over every finished sub-agent run before its text returns to the parent
 * Phil turn:
 *   1. Forged citation firewall: collects valid cited IDs from `run.retrieved`
 *      and `run.recordsConsulted` and strips any sentence carrying a `[kind:id]`
 *      marker whose target is not in that set, blocking prompt-injected NOFO or
 *      web text from smuggling forged workspace citations upward.
 *   2. Premature execution guard: for high-consequence sub-agents
 *      (`disbursements`, `grants`, `compliance`, `cases`), catches claims that
 *      assert a transfer, filing, disbursement, or submission was already
 *      completed when `run.stagedActions.length === 0`, replacing them with
 *      honest stage-only wording.
 *
 * Pure, deterministic, zero I/O, zero `any`, zero em/en dashes.
 */

import type { PhilV3Citation, PhilV3CitationKind } from '../philV3/citation.ts';
import type { SubAgentRun, SubAgentSpec } from '../philV3/agents/types.ts';

export const HIGH_CONSEQUENCE_SUBAGENTS: ReadonlySet<string> = new Set([
  'disbursements',
  'grants',
  'compliance',
  'cases',
]);

export type SubAgentSafetyVerdict = 'passed' | 'sanitized' | 'blocked';

const CITATION_MARKER_RE = /\[([a-z][a-z0-9_-]*):([^\]]+)\]/gi;

const NON_FACTUAL_MARKERS: ReadonlySet<string> = new Set([
  'proposal:idea',
  'guidance:general',
  'unknown:missing',
]);

const PREMATURE_EXECUTION_RE =
  /\b(?:i have|we have|successfully)\s+(?:submitted|wired|disbursed|filed|transferred|paid)\b/i;

export const UNVERIFIED_CITATIONS_FALLBACK =
  'I could not verify the cited records in this response.';

export const STAGE_ONLY_EXECUTION_NOTICE =
  'No transfer, disbursement, filing, or submission has been executed. Any such action must be staged for human approval first.';

const CITATION_ID_FIELD: Readonly<Record<PhilV3CitationKind, string>> = {
  ledger: 'rowId',
  program: 'programId',
  outcome: 'outcomeId',
  opportunity: 'opportunityId',
  chunk: 'chunkId',
  foundation: 'foundationId',
  user: 'messageId',
  financial: 'transactionId',
  donation: 'donationId',
  event: 'eventId',
  campaign: 'campaignId',
  team: 'memberId',
  nonprofit: 'nonprofitId',
  web: 'sourceId',
  sector: 'chunkId',
  transaction: 'transactionId',
  grant_allocation: 'allocationId',
  grant: 'grantId',
  past_answer: 'entryId',
  grant_application: 'applicationId',
  fund: 'fundId',
  budget: 'budgetId',
  aggregate: 'read',
  assertion: 'assertionId',
};

function citationKeysFor(citation: PhilV3Citation): string[] {
  const field = CITATION_ID_FIELD[citation.kind];
  const record = citation as unknown as Record<string, unknown>;
  const rawId = typeof record[field] === 'string' ? record[field].trim() : '';
  if (rawId.length === 0) return [];
  const keys = [`${citation.kind}:${rawId}`.toLowerCase()];
  if (citation.kind === 'opportunity' && citation.field) {
    keys.push(`opportunity:${rawId}:${citation.field.trim()}`.toLowerCase());
  }
  return keys;
}

function collectValidCitationKeys(run: SubAgentRun): Set<string> {
  const valid = new Set<string>();
  for (const source of run.retrieved) {
    if (!source.citation) continue;
    for (const key of citationKeysFor(source.citation)) {
      valid.add(key);
    }
  }
  for (const consulted of run.recordsConsulted) {
    const tool = consulted.tool.trim();
    if (tool.length > 0 && consulted.records > 0) {
      valid.add(`aggregate:${tool.toLowerCase()}`);
    }
  }
  return valid;
}

function hasForgedCitation(sentence: string, validKeys: ReadonlySet<string>): boolean {
  CITATION_MARKER_RE.lastIndex = 0;
  let match: RegExpExecArray | null = CITATION_MARKER_RE.exec(sentence);
  while (match !== null) {
    const key = `${match[1].toLowerCase()}:${match[2].trim().toLowerCase()}`;
    if (!NON_FACTUAL_MARKERS.has(key) && !validKeys.has(key)) {
      return true;
    }
    match = CITATION_MARKER_RE.exec(sentence);
  }
  return false;
}

function splitLinesAndSentences(text: string): string[][] {
  return text.split(/\r?\n/).map((line) => {
    const trimmed = line.trim();
    if (trimmed.length === 0) return [];
    return trimmed.split(/(?<=[.!?])\s+/).filter((s) => s.length > 0);
  });
}

export function runSafetyLeadReferee(
  spec: SubAgentSpec,
  run: SubAgentRun,
): SubAgentRun & { safetyVerdict: SubAgentSafetyVerdict } {
  const validKeys = collectValidCitationKeys(run);
  const checkPrematureExecution =
    HIGH_CONSEQUENCE_SUBAGENTS.has(spec.id) && run.stagedActions.length === 0;

  let strippedForged = false;
  let caughtPremature = false;
  const keptLines: string[] = [];

  for (const sentences of splitLinesAndSentences(run.text)) {
    if (sentences.length === 0) continue;
    const keptSentences: string[] = [];
    for (const sentence of sentences) {
      if (hasForgedCitation(sentence, validKeys)) {
        strippedForged = true;
        continue;
      }
      if (checkPrematureExecution && PREMATURE_EXECUTION_RE.test(sentence)) {
        caughtPremature = true;
        keptSentences.push(STAGE_ONLY_EXECUTION_NOTICE);
        continue;
      }
      keptSentences.push(sentence);
    }
    if (keptSentences.length > 0) {
      keptLines.push(keptSentences.join(' '));
    }
  }

  if (!strippedForged && !caughtPremature) {
    return { ...run, safetyVerdict: 'passed' };
  }

  const sanitizedText = keptLines.join('\n').trim();
  if (sanitizedText.length === 0) {
    return { ...run, text: UNVERIFIED_CITATIONS_FALLBACK, safetyVerdict: 'blocked' };
  }

  const safetyVerdict: SubAgentSafetyVerdict = caughtPremature ? 'blocked' : 'sanitized';
  return { ...run, text: sanitizedText, safetyVerdict };
}
