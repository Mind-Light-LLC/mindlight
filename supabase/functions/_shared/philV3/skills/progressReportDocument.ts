import type { PhilV3Citation } from '../citation.ts';
import {
  reviewCitationEntailment,
  type CitationEntailmentClaim,
} from '../evidence/citationEntailment.ts';
import type { GenerateRequest, GenerateResponse, Provider } from '../providers/types.ts';
import {
  buildProgressReportRequest,
  parseProgressReportResponse,
  PROGRESS_REPORT_SECTIONS,
  progressReportSourceIndex,
  type ProgressReportClaim,
  type ProgressReportProposal,
  type ProgressReportSection,
} from './progressReportContract.ts';
import type { RecipeGroundingPack } from './recipe.io.ts';

export {
  buildProgressReportRequest,
  parseProgressReportResponse,
  PROGRESS_REPORT_SECTIONS,
  type ProgressReportClaim,
  type ProgressReportParseResult,
  type ProgressReportProposal,
  type ProgressReportSection,
} from './progressReportContract.ts';

export interface ProgressReportClaimReceipt extends ProgressReportClaim {
  claimId: string;
  section: ProgressReportSection;
}

export interface ProgressReportGeneration {
  status: 'accepted' | 'rejected' | 'provider_error';
  document: string | null;
  citations: PhilV3Citation[];
  claims: ProgressReportClaimReceipt[];
  issues: string[];
  attempts: number;
}

interface ProposalReview {
  accepted: boolean;
  providerError: boolean;
  citations: PhilV3Citation[];
  claims: ProgressReportClaimReceipt[];
  issues: string[];
}

const MINIMUM_CONFIDENCE = 0.9;
const SECTION_HEADINGS: Record<ProgressReportSection, string> = {
  summary: 'Summary',
  progressAgainstGoals: 'Progress against goals',
  challenges: 'Challenges',
  nextPeriod: 'Next period',
};
const SECTION_ROLES: Record<ProgressReportSection, string> = {
  summary: 'Summary: a concise overview of documented reporting-period work.',
  progressAgainstGoals:
    'Progress against goals: documented activity or achieved outcomes; targets only with actuals.',
  challenges: 'Challenges: a documented barrier, constraint, risk, or shortfall.',
  nextPeriod: 'Next period: a documented future plan, not completed activity.',
};

function flattenProposal(proposal: ProgressReportProposal): ProgressReportClaimReceipt[] {
  return PROGRESS_REPORT_SECTIONS.flatMap((section) =>
    proposal[section].map((claim, index) => ({
      ...claim,
      claimId: `${section}-${index + 1}`,
      section,
    })),
  );
}

async function reviewProposal(args: {
  proposal: ProgressReportProposal;
  pack: RecipeGroundingPack;
  provider: Provider;
  model: string;
  resolveCitation: (citation: PhilV3Citation) => boolean | Promise<boolean>;
}): Promise<ProposalReview> {
  const sources = progressReportSourceIndex(args.pack);
  const claims = flattenProposal(args.proposal);
  const keys = [...new Set(claims.map((claim) => claim.citationKey))];
  const issues: string[] = [];
  const live = new Map<string, boolean>();
  for (const key of keys) {
    const source = sources.get(key);
    if (!source) {
      issues.push(`${key}: citation is outside the source pack.`);
      continue;
    }
    try {
      live.set(key, await args.resolveCitation(source.citation));
    } catch {
      issues.push(`${key}: citation resolution failed.`);
    }
    if (live.get(key) !== true) issues.push(`${key}: citation is not live.`);
  }
  if (issues.length > 0) {
    return { accepted: false, providerError: false, citations: [], claims, issues };
  }

  const semanticClaims: CitationEntailmentClaim[] = claims.map((claim) => ({
    claimId: claim.claimId,
    text: claim.text,
    citationKey: claim.citationKey,
    sourceText: sources.get(claim.citationKey)?.text ?? '',
    requiredRole: SECTION_ROLES[claim.section],
  }));
  const semantic = await reviewCitationEntailment({
    provider: args.provider,
    model: args.model,
    claims: semanticClaims,
    minimumConfidence: MINIMUM_CONFIDENCE,
  });
  if (!semantic.pass) {
    return {
      accepted: false,
      providerError: semantic.providerErrorCode !== null,
      citations: [],
      claims,
      issues: semantic.issues,
    };
  }
  return {
    accepted: true,
    providerError: false,
    citations: keys
      .map((key) => sources.get(key)?.citation)
      .filter((value): value is PhilV3Citation => !!value),
    claims,
    issues: [],
  };
}

function renderProgressReport(proposal: ProgressReportProposal): string {
  const sections = PROGRESS_REPORT_SECTIONS.map((section) => {
    const paragraphs = proposal[section].map((claim) => claim.text).join('\n\n');
    return `## ${SECTION_HEADINGS[section]}\n\n${paragraphs}`;
  });
  return `# Grant progress report\n\n${sections.join('\n\n')}`;
}

function failedGeneration(args: {
  status: 'rejected' | 'provider_error';
  issues: string[];
  attempts: number;
}): ProgressReportGeneration {
  return {
    status: args.status,
    document: null,
    citations: [],
    claims: [],
    issues: args.issues,
    attempts: args.attempts,
  };
}

function repairRequest(
  base: GenerateRequest,
  previous: string,
  issues: readonly string[],
): GenerateRequest {
  return {
    ...base,
    messages: [
      ...base.messages,
      { role: 'assistant', content: previous.slice(0, 6_000) },
      {
        role: 'user',
        content:
          `The draft failed: ${JSON.stringify(issues.slice(0, 12))}. ` +
          'Return a repaired report in the same JSON schema. Use only the original source pack. ' +
          'Keep actual, target, completed, planned, reporting-period, and cumulative roles exact.',
      },
    ],
  };
}

export async function generateProgressReportDocument(args: {
  provider: Provider;
  model: string;
  request: string;
  pack: RecipeGroundingPack;
  resolveCitation: (citation: PhilV3Citation) => boolean | Promise<boolean>;
}): Promise<ProgressReportGeneration> {
  const base = buildProgressReportRequest(args);
  let request = base;
  let issues: string[] = [];
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    let response: GenerateResponse;
    try {
      response = await args.provider.generate(request);
    } catch {
      return failedGeneration({
        status: 'provider_error',
        issues: ['Progress report provider threw an exception.'],
        attempts: attempt,
      });
    }
    if (response.errorCode) {
      return failedGeneration({
        status: 'provider_error',
        issues: [`Progress report provider failed: ${response.errorCode}.`],
        attempts: attempt,
      });
    }

    const parsed = parseProgressReportResponse(response.text);
    if (parsed.value) {
      const reviewed = await reviewProposal({
        proposal: parsed.value,
        pack: args.pack,
        provider: args.provider,
        model: args.model,
        resolveCitation: args.resolveCitation,
      });
      if (reviewed.accepted) {
        return {
          status: 'accepted',
          document: renderProgressReport(parsed.value),
          citations: reviewed.citations,
          claims: reviewed.claims,
          issues: [],
          attempts: attempt,
        };
      }
      if (reviewed.providerError) {
        return failedGeneration({
          status: 'provider_error',
          issues: reviewed.issues,
          attempts: attempt,
        });
      }
      issues = reviewed.issues;
    } else {
      issues = parsed.issues;
    }
    if (attempt === 1) request = repairRequest(base, response.text, issues);
  }
  return failedGeneration({ status: 'rejected', issues, attempts: 2 });
}
