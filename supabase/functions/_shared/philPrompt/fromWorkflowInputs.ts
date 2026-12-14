/**
 * Phil use-case mapping: turn the existing workflow prompt inputs into a typed
 * PhilPromptContext. This is the thin adapter that lets the runtime move off the
 * 146-line char-sliced template in philWorkflowPrompt.ts without changing what
 * the model is told. The per-section maxTokens below reproduce the legacy char
 * caps (chars / 4), so behaviour is at parity by default; the global budget and
 * priority-based dropping in the allocator are the upgrade on top.
 *
 * The engine (types/allocator/render) is generic. Only this file encodes Phil's
 * domain judgment, so other AI features can reuse the engine with their own map.
 */
import {
  PHIL_PROMPT_CONTEXT_VERSION,
  type PhilContextSection,
  type PhilPromptContext,
} from './types.ts';

/**
 * Canonical section priorities for Phil's nonprofit-operator use case.
 * Lower = kept first under budget pressure. The judgment: deterministic numbers,
 * what is missing, governance, and the user's ask never degrade; research,
 * generic context, and traces degrade first.
 */
export const PHIL_SECTION_PRIORITY = {
  verifiedCalculations: 1,
  missingInputs: 2,
  approvalRoute: 2,
  routing: 3,
  jobContract: 3,
  attachmentContext: 3,
  domainSnapshot: 4,
  orgContextPack: 4,
  memoryBundle: 5,
  researchEvidence: 5,
  dataCensus: 6,
  userContext: 6,
  extraContext: 7,
} as const;

export interface PhilWorkflowContextInput {
  preamble: string;
  userRequest: string;
  routing?: unknown;
  jobContract?: unknown;
  verifiedCalculations?: unknown;
  missingInputs?: unknown;
  researchEvidence?: unknown;
  domainSnapshot?: unknown;
  memoryEntries?: unknown[];
  approvalRoute?: unknown;
  dataCensus?: unknown;
  userContext?: unknown;
  extraContext?: unknown;
  orgContextPack?: unknown;
  attachmentContext?: string;
}

function jsonBody(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return '';
  }
}

interface SectionSpec {
  id: string;
  title: string;
  body: string;
  priority: number;
  required?: boolean;
  compressible?: boolean;
  maxTokens?: number;
}

function toSection(spec: SectionSpec): PhilContextSection | null {
  if (!spec.body.trim()) return null;
  return {
    id: spec.id,
    title: spec.title,
    body: spec.body,
    priority: spec.priority,
    required: spec.required,
    compressible: spec.compressible,
    maxTokens: spec.maxTokens,
  };
}

export function philPromptContextFromWorkflow(input: PhilWorkflowContextInput): PhilPromptContext {
  const specs: SectionSpec[] = [
    {
      id: 'verified_calculations',
      title: 'VERIFIED CALCULATIONS',
      body: jsonBody(input.verifiedCalculations),
      priority: PHIL_SECTION_PRIORITY.verifiedCalculations,
      required: true,
      compressible: false,
      maxTokens: 1000,
    },
    {
      id: 'missing_inputs',
      title: 'MISSING VERIFIED INPUTS',
      body: jsonBody(input.missingInputs),
      priority: PHIL_SECTION_PRIORITY.missingInputs,
      required: true,
      maxTokens: 550,
    },
    {
      id: 'approval_route',
      title: 'APPROVAL ROUTE',
      body: jsonBody(input.approvalRoute),
      priority: PHIL_SECTION_PRIORITY.approvalRoute,
      required: true,
      maxTokens: 300,
    },
    {
      id: 'routing',
      title: 'ROUTING',
      body: jsonBody(input.routing),
      priority: PHIL_SECTION_PRIORITY.routing,
      maxTokens: 600,
    },
    {
      id: 'job_contract',
      title: 'JOB CONTRACT',
      body: jsonBody(input.jobContract),
      priority: PHIL_SECTION_PRIORITY.jobContract,
      maxTokens: 400,
    },
    {
      id: 'attachment_context',
      title: 'UPLOADED CONTEXT',
      body: input.attachmentContext ?? '',
      priority: PHIL_SECTION_PRIORITY.attachmentContext,
      maxTokens: 600,
    },
    {
      id: 'domain_snapshot',
      title: 'DOMAIN SNAPSHOT SUMMARY',
      body: jsonBody(input.domainSnapshot),
      priority: PHIL_SECTION_PRIORITY.domainSnapshot,
      maxTokens: 1000,
    },
    {
      id: 'org_context_pack',
      title: 'ORG CONTEXT PACK',
      body: jsonBody(input.orgContextPack),
      priority: PHIL_SECTION_PRIORITY.orgContextPack,
      maxTokens: 1050,
    },
    {
      id: 'memory_bundle',
      title: 'MEMORY BUNDLE',
      body: jsonBody((input.memoryEntries ?? []).slice(0, 12)),
      priority: PHIL_SECTION_PRIORITY.memoryBundle,
      maxTokens: 800,
    },
    {
      id: 'research_evidence',
      title: 'RESEARCH EVIDENCE',
      body: jsonBody(input.researchEvidence),
      priority: PHIL_SECTION_PRIORITY.researchEvidence,
      maxTokens: 650,
    },
    {
      id: 'data_census',
      title: 'DATA CENSUS',
      body: jsonBody(input.dataCensus),
      priority: PHIL_SECTION_PRIORITY.dataCensus,
      maxTokens: 300,
    },
    {
      id: 'user_context',
      title: 'USER CONTEXT',
      body: jsonBody(input.userContext),
      priority: PHIL_SECTION_PRIORITY.userContext,
      maxTokens: 350,
    },
    {
      id: 'extra_context',
      title: 'EXTRA CONTEXT',
      body: jsonBody(input.extraContext),
      priority: PHIL_SECTION_PRIORITY.extraContext,
      maxTokens: 450,
    },
  ];

  const sections = specs.map(toSection).filter((s): s is PhilContextSection => s !== null);

  return {
    schemaVersion: PHIL_PROMPT_CONTEXT_VERSION,
    preamble: input.preamble,
    sections,
    userRequest: input.userRequest,
  };
}
