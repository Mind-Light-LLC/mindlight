/**
 * Wave 1: turn a parsed NOFO/RFP (the `parse-rfp-intake` extract) into the seed rows
 * for a grant application workspace. Pure and IO-free so it is trivially testable and
 * can be called from the client or mirrored into an Edge function later.
 *
 * The NOFO's questions become the application outline (one section per funder question),
 * and the NOFO's dates become milestones. We only ever set a `due_date` from a date the
 * NOFO actually stated; we never fabricate dates. A couple of standard, date-less internal
 * milestones are seeded so the team has a plan to fill in.
 *
 * Output types are the mapper's own contract (the shape we will insert into
 * grant_application_sections / grant_milestones). They are intentionally local, not the
 * generated Database types, so this logic has no DB dependency.
 */

export type SectionKind =
  'narrative' | 'financial' | 'personnel' | 'formatting' | 'data_table' | 'attachment';

export type MilestoneKind = 'deadline' | 'internal' | 'submit' | 'report' | 'custom';

export interface SectionSeed {
  order_index: number;
  title: string;
  question_text: string | null;
  page_limit: number | null;
  kind: SectionKind;
  source_context: string | null;
}

export interface MilestoneSeed {
  order_index: number;
  title: string;
  kind: MilestoneKind;
  due_date: string | null;
  source: 'nofo' | 'manual' | 'ai';
  source_context: string | null;
}

export interface WorkspaceSeed {
  sections: SectionSeed[];
  milestones: MilestoneSeed[];
}

interface NofoTask {
  task?: string | null;
  description?: string | null;
  page_limit?: number | null;
  source_context?: string | null;
}

interface NofoApplicationTasks {
  narrative?: NofoTask[];
  financial?: NofoTask[];
  personnel?: NofoTask[];
  formatting?: NofoTask[];
  /**
   * The fifth bucket the parser is asked for, and the one that used to be
   * dropped. See TASK_GROUPS.
   */
  other?: NofoTask[];
}

interface NofoTimeline {
  q_and_a_deadline?: string | null;
  application_deadline?: string | null;
  loi_deadline?: string | null;
  award_announcement?: string | null;
  project_start?: string | null;
}

/** One post-award reporting obligation the parser surfaced. */
interface NofoReportingEntry {
  report?: string | null;
  type?: string | null;
  cadence?: string | null;
  /** Verbatim NOFO wording when the timing is a rule rather than a date. */
  due_rule?: string | null;
  /** Set ONLY when the NOFO printed a calendar date. */
  due_date?: string | null;
}

interface NofoPostAward {
  reporting_frequency?: string | null;
  reporting_deadlines?: NofoReportingEntry[] | null;
}

export interface NofoExtract {
  application_tasks?: NofoApplicationTasks;
  timeline?: NofoTimeline;
  post_award?: NofoPostAward;
}

/**
 * Application-task groups become sections, in the order a funder reads them.
 *
 * `other` IS ONE OF THEM, and leaving it out was a silent drop. The extraction
 * prompt in `grant-api` asks the model to file every single thing the applicant
 * must write or provide into five categories, and names 'other' as the fifth.
 * This list read only four, so anything the model put there vanished between the
 * parse and the workspace: no section, no outline row, nothing to tell the
 * writer the funder had asked for it. That is the same defect as a section that
 * renders a locked card, one layer earlier and harder to notice, because a
 * missing section leaves no trace to notice.
 *
 * It lands as `narrative` because that is the shape of a section whose shape we
 * do not know: a titled question with a text answer, always writable, claiming
 * no structure the task may not have. Same reasoning as the fallback in
 * `SectionRenderer/seam.ts`, and it goes last because it is the leftovers.
 */
const TASK_GROUPS: ReadonlyArray<{ key: keyof NofoApplicationTasks; kind: SectionKind }> = [
  { key: 'narrative', kind: 'narrative' },
  { key: 'financial', kind: 'financial' },
  { key: 'personnel', kind: 'personnel' },
  { key: 'formatting', kind: 'formatting' },
  { key: 'other', kind: 'narrative' },
];

function cleanText(value: string | null | undefined): string | null {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return trimmed.length > 0 ? trimmed : null;
}

function cleanDate(value: string | null | undefined): string | null {
  return cleanText(value);
}

function toSections(tasks: NofoApplicationTasks | undefined): SectionSeed[] {
  const sections: SectionSeed[] = [];
  if (!tasks) return sections;

  for (const group of TASK_GROUPS) {
    const items = Array.isArray(tasks[group.key]) ? (tasks[group.key] as NofoTask[]) : [];
    for (const item of items) {
      const title = cleanText(item?.task);
      const question = cleanText(item?.description);
      // Skip rows that carry neither a title nor a prompt.
      if (!title && !question) continue;
      sections.push({
        order_index: sections.length,
        title: title ?? 'Untitled section',
        question_text: question,
        page_limit: typeof item?.page_limit === 'number' ? item.page_limit : null,
        kind: group.kind,
        source_context: cleanText(item?.source_context),
      });
    }
  }

  return sections;
}

function toMilestones(extract: NofoExtract): MilestoneSeed[] {
  const timeline = extract.timeline ?? {};
  const submitBy = cleanDate(timeline.application_deadline) ?? cleanDate(timeline.loi_deadline);
  const reportingFreq = cleanText(extract.post_award?.reporting_frequency);

  // Built in the logical order a team would work them, dated where the NOFO said so.
  const ordered: Array<Omit<MilestoneSeed, 'order_index'> | null> = [
    cleanDate(timeline.q_and_a_deadline)
      ? {
          title: 'Questions and answers deadline',
          kind: 'deadline',
          due_date: cleanDate(timeline.q_and_a_deadline),
          source: 'nofo',
          source_context: null,
        }
      : null,
    {
      title: 'First draft complete',
      kind: 'internal',
      due_date: null,
      source: 'ai',
      source_context: null,
    },
    {
      title: 'Internal review',
      kind: 'internal',
      due_date: null,
      source: 'ai',
      source_context: null,
    },
    {
      title: 'Submit application',
      kind: 'submit',
      due_date: submitBy,
      source: submitBy ? 'nofo' : 'ai',
      source_context: null,
    },
    cleanDate(timeline.award_announcement)
      ? {
          title: 'Award announcement',
          kind: 'custom',
          due_date: cleanDate(timeline.award_announcement),
          source: 'nofo',
          source_context: null,
        }
      : null,
    cleanDate(timeline.project_start)
      ? {
          title: 'Project start',
          kind: 'custom',
          due_date: cleanDate(timeline.project_start),
          source: 'nofo',
          source_context: null,
        }
      : null,
    // Only when the parser found no individual reports: a lone frequency word is
    // better than nothing, but it is the fallback, not the goal.
    reportingFreq && reportingMilestones(extract).length === 0
      ? {
          title: `Reporting: ${reportingFreq}`,
          kind: 'report',
          due_date: null,
          source: 'nofo',
          source_context: null,
        }
      : null,
    ...reportingMilestones(extract),
  ];

  return ordered
    .filter((m): m is Omit<MilestoneSeed, 'order_index'> => m !== null)
    .map((m, order_index) => ({ ...m, order_index }));
}

/**
 * One milestone per post-award report the NOFO named. These sit AFTER the
 * submission milestones on purpose: they are what the org owes once it is
 * operating the grant, which is the half of the lifecycle the workspace could
 * not previously see.
 *
 * `due_date` is carried through only when the parser had a real calendar date.
 * Most post-award timing is relative to an award period nobody knows at research
 * time, so the rule text goes in `source_context` where it stays readable, and
 * the milestone stays undated rather than acquiring an invented deadline.
 */
function reportingMilestones(extract: NofoExtract): Array<Omit<MilestoneSeed, 'order_index'>> {
  const entries = extract.post_award?.reporting_deadlines;
  if (!Array.isArray(entries)) return [];

  const out: Array<Omit<MilestoneSeed, 'order_index'>> = [];
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object') continue;
    const name = cleanText(entry.report) ?? cleanText(entry.type);
    if (!name) continue;
    const cadence = cleanText(entry.cadence);
    out.push({
      title: cadence ? `${name} (${cadence})` : name,
      kind: 'report',
      due_date: cleanDate(entry.due_date),
      source: 'nofo',
      source_context: cleanText(entry.due_rule),
    });
  }
  return out;
}

/**
 * Map a parsed NOFO into the section + milestone seeds for a new grant workspace.
 * Safe on partial or empty extracts: missing groups yield no sections, and the
 * standard internal milestones are always seeded so the workspace is never empty.
 */
export function buildWorkspaceFromExtract(extract: NofoExtract | null | undefined): WorkspaceSeed {
  const safe = extract ?? {};
  return {
    sections: toSections(safe.application_tasks),
    milestones: toMilestones(safe),
  };
}
