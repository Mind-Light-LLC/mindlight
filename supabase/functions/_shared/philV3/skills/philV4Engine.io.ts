/**
 * Phil runtime operational envelope, scale classification, monetary claim guard,
 * and minimal volatile portal/discovery routing (frontier-model-first; custom
 * LoRA / student-model prompt injection removed).
 */
import {
  analyzeCreationDiscovery,
  type CreationHistoryTurn,
} from '../agent/creationDiscovery.io.ts';
import {
  detectProgramImportIntent,
  programImportDiscoveryGuidance,
} from '../agent/programImportStage.ts';
import {
  authorityFor,
  completionFromExecution,
  FIRST_JOURNEY,
  type JourneyStep,
  type PrincipalKind,
  type Readback,
} from '../agent/platformContract.ts';
import {
  buildStakeholderPortalDirective,
  resolveStakeholderPersona,
} from '../agent/stakeholderPortals.io.ts';
import type { PhilV3Citation } from '../citation.ts';
import type { ArtifactTemplate } from '../templates/contracts.generated.ts';
import {
  type EvidenceCounts,
  renderStagedLine,
  summarizeCoverage,
  type TemplateCoverage,
} from './artifactCompose.io.ts';
import type { NonprofitAtlasHit } from './nonprofitAtlas.io.ts';
import { matchesProgramIntakeIntent } from './programIntake.io.ts';
import {
  extractSurfaceModuleCandidate,
  matchesSurfaceEditIntent,
  SURFACE_EDIT_MODULE_TYPES,
  type SurfaceEditModuleType,
} from './surfaceEdit.io.ts';

export const PHIL_V4_ENGINE_VERSION = 'phil-v4.0' as const;
export const PHIL_V4_STUDENT_MODEL_ID = 'frontier-governed-enrichment' as const;
export const PHIL_V4_OPS_ADAPTER_ID = 'frontier-governed-ops' as const;

export type PhilV4RevenueScaleTier = 'micro' | 'small' | 'medium' | 'large' | 'major';
export type PhilV4StaffScaleTier = 'volunteer' | 'small' | 'medium' | 'large';
export type PhilV4RevenueScaleSource =
  | 'irs_bmf_revenue_amt'
  | 'irs_bmf_income_amt'
  | 'irs_bmf_income_cd'
  | 'irs_990n_epostcard_under_50k'
  | 'irs_statutory_exempt'
  | 'ccew_latest_income_gbp'
  | 'ccew_new_registration_under_threshold'
  | 'student_qlora_web_enrichment'
  | 'unknown';

export interface PhilV4ScaleInput {
  revenueUsd?: number | null;
  incomeUsd?: number | null;
  irsIncomeCd?: string | null;
  irsAssetCd?: string | null;
  irsFilingReqCd?: string | null;
  ukLatestIncomeGbp?: number | null;
  ukReportingStatus?: string | null;
}

export interface PhilV4ScaleResult {
  estimatedBudgetTier: PhilV4RevenueScaleTier;
  estimatedStaffTier: PhilV4StaffScaleTier;
  scaleSource: PhilV4RevenueScaleSource;
  rationale: string;
}

const INCOME_CD_MAP: Readonly<
  Record<string, [PhilV4RevenueScaleTier, PhilV4StaffScaleTier, string]>
> = {
  '1': ['micro', 'volunteer', 'IRS BMF bracket 1 (<$10k).'],
  '2': ['micro', 'volunteer', 'IRS BMF bracket 2 ($10k-$24k).'],
  '3': ['small', 'small', 'IRS BMF bracket 3 ($25k-$99k).'],
  '4': ['small', 'small', 'IRS BMF bracket 4 ($100k-$499k).'],
  '5': ['medium', 'small', 'IRS BMF bracket 5 ($500k-$999k).'],
  '6': ['large', 'medium', 'IRS BMF bracket 6 ($1M-$4.99M).'],
  '7': ['major', 'large', 'IRS BMF bracket 7 ($5M-$9.99M).'],
  '8': ['major', 'large', 'IRS BMF bracket 8 ($10M-$49.99M).'],
  '9': ['major', 'large', 'IRS BMF bracket 9 ($50M+).'],
};

const tierRes = (
  estimatedBudgetTier: PhilV4RevenueScaleTier,
  estimatedStaffTier: PhilV4StaffScaleTier,
  scaleSource: PhilV4RevenueScaleSource,
  rationale: string,
): PhilV4ScaleResult => ({ estimatedBudgetTier, estimatedStaffTier, scaleSource, rationale });

function classifyUsd(amt: number, src: PhilV4RevenueScaleSource, lbl: string): PhilV4ScaleResult {
  const f = Math.round(amt).toLocaleString('en-US');
  if (amt < 50_000) return tierRes('micro', 'volunteer', src, `${lbl} ($${f}) <$50k.`);
  if (amt < 250_000) return tierRes('small', 'small', src, `${lbl} ($${f}) $50k-$249k.`);
  if (amt < 1_000_000) return tierRes('medium', 'small', src, `${lbl} ($${f}) $250k-$999k.`);
  if (amt < 5_000_000) return tierRes('large', 'medium', src, `${lbl} ($${f}) $1M-$4.99M.`);
  return tierRes('major', 'large', src, `${lbl} ($${f}) $5M+.`);
}

const isPos = (v: number | null | undefined): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0;

export function inferDeterministicBudgetTier(input: PhilV4ScaleInput): PhilV4ScaleResult {
  if (isPos(input.revenueUsd))
    return classifyUsd(input.revenueUsd, 'irs_bmf_revenue_amt', 'IRS BMF REVENUE_AMT');
  if (isPos(input.incomeUsd))
    return classifyUsd(input.incomeUsd, 'irs_bmf_income_amt', 'IRS BMF INCOME_AMT');
  if (isPos(input.ukLatestIncomeGbp))
    return classifyUsd(input.ukLatestIncomeGbp * 1.27, 'ccew_latest_income_gbp', 'UK CCEW GBP');
  const uk = (input.ukReportingStatus ?? '').trim().toLowerCase();
  if (uk.includes('new') || uk.includes('under'))
    return tierRes('micro', 'volunteer', 'ccew_new_registration_under_threshold', 'UK new.');
  const b = INCOME_CD_MAP[(input.irsIncomeCd ?? input.irsAssetCd ?? '').trim()];
  if (b) return tierRes(b[0], b[1], 'irs_bmf_income_cd', b[2]);
  const f = (input.irsFilingReqCd ?? '').trim().toUpperCase();
  if (f === '2' || f === '02' || f === '990-N' || f === '990N')
    return tierRes('micro', 'volunteer', 'irs_990n_epostcard_under_50k', 'IRS 990-N <= $50k.');
  if (f === '6' || f === '06' || f === '13' || f === '14')
    return tierRes('small', 'small', 'irs_statutory_exempt', `IRS statutory ${f}.`);
  return tierRes('micro', 'volunteer', 'unknown', 'No public revenue filing signal on record.');
}

export function verifyPhilV4MonetaryClaims(
  draftText: string,
  facts: { awardAmountUsd?: number | null; spentAmountUsd?: number | null },
): {
  valid: boolean;
  reasonCode?: 'award_spend_role_swap' | 'missing_spent_citation';
  correctedHint?: string;
} {
  const { awardAmountUsd: award, spentAmountUsd: spent } = facts;
  if (!isPos(award) || !isPos(spent) || Math.round(award) === Math.round(spent))
    return { valid: true };
  const awardVars = [Math.round(award).toLocaleString('en-US'), String(Math.round(award))];
  const spentVars = [Math.round(spent).toLocaleString('en-US'), String(Math.round(spent))];
  const spendVerb = /\b(spent|expended|disbursed|utilized|drawn\s+down|used)\b/i;
  for (const clause of draftText.split(/[.!?;]+|\b(?:while|whereas|and|but)\b/i)) {
    if (
      spendVerb.test(clause) &&
      awardVars.some((s) => clause.includes(s)) &&
      !spentVars.some((s) => clause.includes(s))
    ) {
      return {
        valid: false,
        reasonCode: 'award_spend_role_swap',
        correctedHint: `Award is $${awardVars[0]}, while spent/expended is $${spentVars[0]}.`,
      };
    }
  }
  return { valid: true };
}

export interface PhilV4PeerCohortQuery {
  nonprofitId?: string;
  ein?: string;
  registrationNumber?: string;
  query?: string;
  country?: string;
  state?: string;
  city?: string;
  category?: string;
  nteeCode?: string;
  operatingScale?: string;
  estimatedBudgetTier?: PhilV4RevenueScaleTier | string;
  isDirectService?: boolean;
  topK?: number;
}

export interface PhilV4EnqueueReceipt {
  nonprofitId: string;
  studentModelId: typeof PHIL_V4_STUDENT_MODEL_ID;
  reason: string;
  queued: boolean;
}

export interface PhilV4EnrichedHit extends NonprofitAtlasHit {
  inferredBudgetTier: PhilV4RevenueScaleTier;
  inferredStaffTier: PhilV4StaffScaleTier;
  scaleSource: PhilV4RevenueScaleSource;
  scaleRationale: string;
}

export interface PhilV4OperationalInput {
  userMessage: string;
  principalKind?: PrincipalKind;
  modelSaysComplete?: boolean;
  readback?: Readback;
  artifactTemplate?: ArtifactTemplate | null;
  evidenceCounts?: EvidenceCounts | null;
}

export interface PhilV4OperationalEnvelope {
  opsAdapterId: typeof PHIL_V4_OPS_ADAPTER_ID;
  principalKind: PrincipalKind;
  authorityGrants: readonly string[];
  completionStatus: 'completed_and_verified' | 'unconfirmed';
  journeyStep: JourneyStep;
  allowedSurfaceModules: typeof SURFACE_EDIT_MODULE_TYPES;
  stagedSurfaceEdit: { type: SurfaceEditModuleType; title: string } | null;
  isProgramIntake: boolean;
  isCaseManagementLog: boolean;
  authorityBlockedReason: string | null;
  artifactCoverage: (TemplateCoverage & { stagedLine: string }) | null;
}

const CASE_LOG_RE =
  /\b(case\s*#?\d+|intake|check-?in|triage|survivor|fellow|enrollment|home\s+visit|safety\s+plan|service\s+event)\b/i;
const SENSITIVE_WRITE_RE =
  /\b(wire\s+\$|bank\s+transfer|export\s+donor|delete\s+all|confidential\s+case\s+notes)\b/i;

export function resolvePhilV4OperationalTurn(
  input: PhilV4OperationalInput,
): PhilV4OperationalEnvelope {
  const principalKind: PrincipalKind = input.principalKind ?? 'nonprofit';
  const authorityGrants = authorityFor(principalKind);
  const completionStatus = completionFromExecution({
    modelSaysComplete: Boolean(input.modelSaysComplete),
    readback: input.readback ?? null,
  });
  const text = input.userMessage.trim();
  const isOrgStaff = principalKind === 'nonprofit' || principalKind === 'admin';
  const cand = matchesSurfaceEditIntent(text) ? extractSurfaceModuleCandidate(text) : null;
  let stagedSurfaceEdit =
    cand && cand.type !== null ? { type: cand.type, title: cand.title } : null;
  const isProgramIntake = matchesProgramIntakeIntent(text);
  const isCaseManagementLog =
    (isOrgStaff || principalKind === 'frontline') && CASE_LOG_RE.test(text);
  const authorityBlockedReason =
    !isOrgStaff && (stagedSurfaceEdit !== null || isProgramIntake)
      ? ((stagedSurfaceEdit = null),
        `PrincipalKind '${principalKind}' holds [${authorityGrants.join(',')}] and cannot reconfigure org_record surfaces.`)
      : !isOrgStaff && SENSITIVE_WRITE_RE.test(text)
        ? `PrincipalKind '${principalKind}' holds [${authorityGrants.join(',')}] and cannot execute sensitive org_record writes or confidential exports.`
        : null;
  const cov =
    input.artifactTemplate && input.evidenceCounts
      ? summarizeCoverage(input.artifactTemplate, input.evidenceCounts)
      : null;
  const artifactCoverage =
    cov && input.artifactTemplate
      ? { ...cov, stagedLine: renderStagedLine(input.artifactTemplate, cov) }
      : null;
  const journeyStep: JourneyStep = artifactCoverage
    ? artifactCoverage.blockedBy
      ? FIRST_JOURNEY[2]
      : FIRST_JOURNEY[3]
    : isCaseManagementLog || stagedSurfaceEdit !== null || isProgramIntake
      ? FIRST_JOURNEY[1]
      : FIRST_JOURNEY[0];
  return {
    opsAdapterId: PHIL_V4_OPS_ADAPTER_ID,
    principalKind,
    authorityGrants,
    completionStatus,
    journeyStep,
    allowedSurfaceModules: SURFACE_EDIT_MODULE_TYPES,
    stagedSurfaceEdit,
    isProgramIntake,
    isCaseManagementLog,
    authorityBlockedReason,
    artifactCoverage,
  };
}

const EXPLICIT_TEXT_DELIVERABLE_RE =
  /\b(?:draft|write(?:\s+(?:a|an|the|out|up|me|our))?|compose|letter\s+of\s+inquiry|\bloi\b|thank[- ]you\s+(?:letter|note|email)|appeal\s+letter|grant\s+narrative|board\s+(?:update|report|memo)|full\s+(?:list|breakdown|draft|report)|explain\s+in\s+detail|detailed\s+breakdown|step[- ]by[- ]step)\b/i;

export function buildMobileMessagingMediumDirective(args: {
  readonly question: string;
  readonly messagingChannel?: 'imessage' | 'sms' | 'whatsapp' | null;
  readonly responseLength?: 'concise' | 'balanced' | 'detailed' | null;
}): string {
  if (!args.messagingChannel) return '';
  if (
    args.responseLength === 'detailed' ||
    EXPLICIT_TEXT_DELIVERABLE_RE.test((args.question ?? '').trim())
  ) {
    return (
      'Medium (iMessage / mobile text): the person is reading on a phone messaging thread where ' +
      'markdown pipe tables, ## headings, and **bold** markup do not render. Never output markdown ' +
      'pipe tables (| Col | Col |) or ## headings; write clean plain paragraphs (plus Subject: line ' +
      'when drafting an email) and keep exact [kind:id] citation markers intact.'
    );
  }
  return (
    'Medium (iMessage / mobile text): the person is texting you from their phone, where markdown ' +
    'pipe tables, ## headings, and **bold** markup do not render and multi-screen replies feel ' +
    'heavy. Override any table formatting rule: NEVER output markdown pipe tables (| Col | Col |) ' +
    'or ## headings. Keep your entire reply to 1 to 3 short, natural sentences (1 to 2 short ' +
    'paragraphs, under 320 characters total). Lead with the direct answer in sentence 1. If ' +
    'summarizing multiple records, name at most the top 2 or 3 inline or as 2 to 3 compact ' +
    'one-line "- " bullets and offer to text the rest. State refusals or missing connectors in 1 ' +
    'plain sentence. Keep exact [kind:id] citation markers intact.'
  );
}

export function formatPhilV4OpsVolatileRules(
  question: string,
  baseVolatile: string,
  opts?: {
    readonly history?: ReadonlyArray<CreationHistoryTurn>;
    readonly role?: string | null;
    readonly callerScope?: 'workspace' | 'donor_portal' | 'public' | null;
    readonly responseLength?: 'concise' | 'balanced' | 'detailed' | null;
    readonly anchors?: { readonly messagingChannel?: 'imessage' | 'sms' | 'whatsapp' | null };
  },
): string {
  const ops = resolvePhilV4OperationalTurn({ userMessage: question });
  const rule =
    ops.authorityBlockedReason ??
    (ops.stagedSurfaceEdit
      ? `Stage surface_edit on '${ops.stagedSurfaceEdit.type}' (${ops.stagedSurfaceEdit.title}).`
      : ops.isCaseManagementLog
        ? 'Route frontline case log via program_intake.'
        : '');
  const persona = resolveStakeholderPersona({
    role: opts?.role,
    callerScope: opts?.callerScope,
    message: question,
  });
  const trimmedRole = (opts?.role ?? '').trim();
  const portalDirective =
    persona !== 'nonprofit'
      ? buildStakeholderPortalDirective({
          role: opts?.role,
          callerScope: opts?.callerScope,
          message: question,
        })
      : trimmedRole || opts?.callerScope
        ? `[Stakeholder Portal: Nonprofit Governed Operating Workspace (persona=nonprofit${trimmedRole ? `, role=${trimmedRole}` : ''})]`
        : '';
  const importing = detectProgramImportIntent(question);
  const discovery = importing ? null : analyzeCreationDiscovery(question, opts?.history);
  const mobileDirective = buildMobileMessagingMediumDirective({
    question,
    messagingChannel: opts?.anchors?.messagingChannel ?? null,
    responseLength: opts?.responseLength ?? null,
  });
  return [
    baseVolatile,
    rule,
    portalDirective,
    importing ? programImportDiscoveryGuidance() : '',
    discovery ? discovery.volatileGuidance : '',
    mobileDirective,
  ]
    .filter((s) => s.trim().length > 0)
    .join('\n');
}

export interface PhilV4TurnEnvelope {
  engineVersion: typeof PHIL_V4_ENGINE_VERSION;
  studentWorkerModel: typeof PHIL_V4_STUDENT_MODEL_ID;
  opsAdapterId: typeof PHIL_V4_OPS_ADAPTER_ID;
  hits: readonly PhilV4EnrichedHit[];
  citations: readonly string[];
  philCitations?: readonly PhilV3Citation[];
  // WAVE4-COMPAT: remove in W4-C1
  philV3Citations?: readonly PhilV3Citation[];
  enqueuedStudentJobs: readonly PhilV4EnqueueReceipt[];
  monetaryVerification: {
    valid: boolean;
    reasonCode?: 'award_spend_role_swap' | 'missing_spent_citation';
    correctedHint?: string;
  };
  operationalAlignment?: PhilV4OperationalEnvelope;
}

export interface PhilV4EngineRunArgs {
  cohortQuery: PhilV4PeerCohortQuery;
  draftText?: string;
  monetaryFacts?: { awardAmountUsd?: number | null; spentAmountUsd?: number | null };
  registrySignalsById?: Readonly<Record<string, PhilV4ScaleInput>>;
  operationalInput?: PhilV4OperationalInput;
}

export interface PhilV4EnginePort {
  runTurn(args: PhilV4EngineRunArgs): Promise<PhilV4TurnEnvelope>;
}
