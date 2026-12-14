/**
 * Pure models and grounded Side Portal payload builders for the Deadlines, Pipeline,
 * and Application Section workbenches. Keeps every workbench component well below
 * the 300 effective-line modularity soft target. No em dashes.
 */
import {
  applicationFunder,
  applicationTitle,
  type EnrichedApplicationRow,
} from '../../workspace-v2/portfolio/applicationDisplay';
import { formatCompactAmount, toDisplayStatus } from '../../workspace-v2/portfolio/statusModel';
import { buildGrantCitations, type GrantSidePortalDraftInput } from './grantSidePortalBridge';

// ── Deadlines Workbench Model ────────────────────────────────────────────────

export type UrgencyWindow = 'all' | 'overdue' | 'next_14' | 'next_60';

export const URGENCY_FILTERS: ReadonlyArray<{ key: UrgencyWindow; label: string }> = [
  { key: 'overdue', label: 'Overdue' },
  { key: 'next_14', label: 'Next 14 days' },
  { key: 'next_60', label: 'Next 60 days' },
  { key: 'all', label: 'All' },
];

export function matchesUrgency(
  days: number | null,
  lateOrOverdue: boolean,
  filter: UrgencyWindow,
): boolean {
  if (filter === 'all') return true;
  if (days === null) return false;
  if (filter === 'overdue') return lateOrOverdue || days < 0;
  if (filter === 'next_14') return !lateOrOverdue && days >= 0 && days <= 14;
  return !lateOrOverdue && days >= 0 && days <= 60;
}

export function nextApplicationStage(
  rawStatus: string | null | undefined,
): { nextStatus: string; nextLabel: string } | null {
  const key = toDisplayStatus(rawStatus).key;
  if (key === 'researching') return { nextStatus: 'in_progress', nextLabel: 'Drafting' };
  if (key === 'drafting' || key === 'unknown') {
    return { nextStatus: 'in_review', nextLabel: 'In review' };
  }
  if (key === 'in_review') return { nextStatus: 'submitted', nextLabel: 'Submitted' };
  return null;
}

export function buildDeadlinePrepDraft(
  row: EnrichedApplicationRow,
  deadlineLabel: string,
  now: Date,
): GrantSidePortalDraftInput {
  const title = applicationTitle(row);
  const funder = applicationFunder(row);
  const stageLabel = toDisplayStatus(row.status).label;
  return {
    id: `grant-deadline-prep-${row.id}`,
    kind: 'donor_brief',
    artifactKind: 'grant-section',
    eyebrowLabel: 'Grant Deadline Prep',
    bodyLabel: 'Deadline & LOI Prep Brief',
    title: `${title} · Deadline Prep Brief`,
    subject: `LOI & Deadline Prep: ${title}`,
    fallbackBody: [
      `Grant Deadline & LOI Prep Brief · ${title}`,
      `Funder: ${funder} · Status: ${stageLabel} · Window: ${deadlineLabel}.`,
      '',
      'Submission readiness checklist:',
      '1. Confirm eligibility alignment, page limits, and required attachments from the NOFO.',
      '2. Finalize narrative sections and align budget figures with your Finances record.',
      '3. Route the completed draft for named leadership sign-off ahead of the deadline.',
    ].join('\n'),
    prompt: `Prepare a concise LOI and deadline readiness brief for "${title}" (${funder}), currently at "${stageLabel}" with deadline "${deadlineLabel}". Cite only verified facts from our organization and Grants record.`,
    citations: buildGrantCitations(row, [`Target window: ${deadlineLabel}`], now),
    autoStream: true,
  };
}

// ── Pipeline Progression Model ───────────────────────────────────────────────

export type PipelineStageKey = 'Researching' | 'LOI' | 'Drafting' | 'Submitted' | 'Awarded';
export type StageFilter = 'All' | PipelineStageKey;

export const PIPELINE_STAGES: readonly PipelineStageKey[] = [
  'Researching',
  'LOI',
  'Drafting',
  'Submitted',
  'Awarded',
];

export const STAGE_TO_RAW: Record<PipelineStageKey, string> = {
  Researching: 'saved',
  LOI: 'loi',
  Drafting: 'in_progress',
  Submitted: 'submitted',
  Awarded: 'awarded',
};

export function resolvePipelineStage(
  rawStatus: string | null | undefined,
): PipelineStageKey | null {
  const norm = typeof rawStatus === 'string' ? rawStatus.trim().toLowerCase() : '';
  if (norm === 'loi') return 'LOI';
  const key = toDisplayStatus(rawStatus).key;
  if (key === 'declined') return null;
  if (key === 'researching') return 'Researching';
  if (key === 'submitted') return 'Submitted';
  if (key === 'awarded') return 'Awarded';
  return 'Drafting';
}

export function nextStageOf(stage: PipelineStageKey): PipelineStageKey | null {
  const idx = PIPELINE_STAGES.indexOf(stage);
  if (idx < 0 || idx >= PIPELINE_STAGES.length - 1) return null;
  return PIPELINE_STAGES[idx + 1] ?? null;
}

export function buildPipelineBriefDraft(
  nonprofitId: string,
  counts: Record<PipelineStageKey, number>,
  rows: ReadonlyArray<{ row: EnrichedApplicationRow; stage: PipelineStageKey }>,
): GrantSidePortalDraftInput {
  const totalRequested = rows.reduce(
    (sum, { row }) => sum + (typeof row.amount_requested === 'number' ? row.amount_requested : 0),
    0,
  );
  const stageSummary = PIPELINE_STAGES.map((st) => `${st}: ${counts[st]}`).join(' · ');
  const topCitations = rows.slice(0, 4).flatMap(({ row }) => buildGrantCitations(row).slice(0, 1));

  return {
    id: `grant-pipeline-brief-${nonprofitId}`,
    kind: 'donor_brief',
    artifactKind: 'grant-section',
    eyebrowLabel: 'Grant Pipeline Brief',
    bodyLabel: 'Pipeline Status Brief',
    title: 'Grant Pipeline Status Brief',
    subject: 'Grant Pipeline & Win-Rate Status Brief',
    fallbackBody: [
      'Grant Pipeline Status Brief',
      `Stage distribution: ${stageSummary}.`,
      totalRequested > 0
        ? `Recorded asks across active and decided grants: ${formatCompactAmount(totalRequested)}.`
        : 'Recorded ask amounts: none entered yet on current rows.',
      '',
      'Priority pipeline actions:',
      '1. Convert qualified Researching opportunities into LOI or Drafting with target dates.',
      '2. Route completed Drafting packages through leadership sign-off before submission.',
    ].join('\n'),
    prompt: `Stream a concise, strictly grounded Grant Pipeline Status Brief summarizing our stage distribution (${stageSummary}), active asks, nearest bottlenecks, and recommended next operator moves from our Grants record.`,
    citations: [`Pipeline stage counts: ${stageSummary}`, ...topCitations],
    autoStream: true,
  };
}

// ── Narrative Section Workbench Model ────────────────────────────────────────

export type SectionStatus = 'not_started' | 'drafting' | 'in_review' | 'done';

export interface CanonicalSectionSpec {
  key: string;
  title: string;
  guidance: string;
}

export const CANONICAL_SECTIONS: readonly CanonicalSectionSpec[] = [
  {
    key: 'statement_of_need',
    title: 'Statement of Need',
    guidance: 'Community need, target population served, and local evidence.',
  },
  {
    key: 'program_design',
    title: 'Program Design',
    guidance: 'Delivery model, timeline, staffing, and participant workflow.',
  },
  {
    key: 'outcomes_evaluation',
    title: 'Outcomes & Evaluation',
    guidance: 'Measurable deliverables, milestones, and how outcomes are verified.',
  },
  {
    key: 'budget_narrative',
    title: 'Budget Narrative',
    guidance: 'Line-item justification reconciled with your Finances record.',
  },
  {
    key: 'org_capacity',
    title: 'Org Capacity',
    guidance: 'Mission history, board governance, and track record managing grants.',
  },
];

const STATUS_CYCLE: readonly SectionStatus[] = ['not_started', 'drafting', 'in_review', 'done'];

export const SECTION_STATUS_LABELS: Record<SectionStatus, string> = {
  not_started: 'Not started',
  drafting: 'Drafting',
  in_review: 'In review',
  done: 'Complete',
};

export function countSectionWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export function readRawAnswersMap(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return { ...(raw as Record<string, unknown>) };
  }
  return {};
}

export function nextSectionStatus(current: SectionStatus): SectionStatus {
  const idx = STATUS_CYCLE.indexOf(current);
  return STATUS_CYCLE[(idx + 1) % STATUS_CYCLE.length] ?? 'drafting';
}

export function hydrateSectionState(
  rawMap: Record<string, unknown>,
  spec: CanonicalSectionSpec,
): { content: string; status: SectionStatus; sourceKey: string } {
  let matchedKey = spec.key;
  let candidate: unknown = rawMap[spec.key];
  if (candidate === undefined) {
    for (const [k, val] of Object.entries(rawMap)) {
      if (val && typeof val === 'object' && !Array.isArray(val)) {
        const t = (val as { title?: unknown }).title;
        if (typeof t === 'string' && t.trim().toLowerCase() === spec.title.toLowerCase()) {
          matchedKey = k;
          candidate = val;
          break;
        }
      }
    }
  }
  if (typeof candidate === 'string') {
    return {
      content: candidate,
      status: candidate.trim().length > 0 ? 'drafting' : 'not_started',
      sourceKey: matchedKey,
    };
  }
  if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
    const rec = candidate as Record<string, unknown>;
    const content = typeof rec.content === 'string' ? rec.content : '';
    const rawStatus = typeof rec.status === 'string' ? rec.status : '';
    const validStatus = STATUS_CYCLE.includes(rawStatus as SectionStatus)
      ? (rawStatus as SectionStatus)
      : content.trim().length > 0
        ? 'drafting'
        : 'not_started';
    return { content, status: validStatus, sourceKey: matchedKey };
  }
  return { content: '', status: 'not_started', sourceKey: spec.key };
}

export function buildSectionPortalDraft(
  application: EnrichedApplicationRow,
  spec: CanonicalSectionSpec,
  content: string,
  libraryLabels: readonly string[],
): GrantSidePortalDraftInput {
  const appTitle = applicationTitle(application);
  const funder = applicationFunder(application);
  const trimmed = content.trim();
  const libraryCitations = libraryLabels
    .slice(0, 2)
    .map((label) => `Reusable Answer Library: ${label}`);
  return {
    id: `grant-section-${application.id}-${spec.key}`,
    kind: 'donor_brief',
    artifactKind: 'grant-section',
    eyebrowLabel: 'Grant Narrative Workbench',
    bodyLabel: 'Grant Narrative Section',
    title: `${spec.title} · ${appTitle}`,
    subject: `${spec.title}: ${appTitle}`,
    ...(trimmed ? { initialBody: trimmed } : {}),
    fallbackBody:
      trimmed ||
      [
        `${spec.title} (${appTitle} · ${funder})`,
        '',
        `Section focus: ${spec.guidance}`,
        '',
        'Grounded drafting scaffold:',
        '- Cite verified program participants, outcomes, and staffing from your Programs record.',
        '- Align requested grant dollars and line items strictly with your Finances record.',
        '- Flag any unrecorded metric for human input rather than estimating.',
      ].join('\n'),
    prompt: `Draft the "${spec.title}" narrative section for our grant application "${appTitle}" (${funder}). Focus on: ${spec.guidance} Ground every figure, program detail, and outcome strictly in our verified organizational record and Answer Library with citations, and flag any missing fact instead of inventing numbers.`,
    citations: buildGrantCitations(application, [
      `Narrative section: ${spec.title}`,
      ...libraryCitations,
    ]),
    autoStream: true,
  };
}
