/**
 * Pure expanded stencil model builder for the People card (`graph-explorer`, shape `wide`).
 * Renders donut capacity rings per program with lens filters, drill-down participant/service
 * metrics, Tier-1 confidentiality counts, confirmed cross-program referrals and CSV export,
 * and returns server totals only without personal or program names at summary visibility.
 */
import { utcDateOnly } from '@lib/orgLocalDate';
import {
  clampStencilText,
  type ExpandedAction,
  type ExpandedChip,
  type ExpandedMetric,
  type ExpandedStencilHandlers,
  type GraphExplorerModel,
} from '@features/widgets';
import type {
  ProgramsPageData,
  ProgramsPageProgram,
  ProgramsRead,
} from '../../data/programsPageData';
import type { ProgramSidePortalDraftPayload } from '../../workbench/programSidePortalBridge';
import {
  readProgramCapacity,
  type ServiceLedgerRow,
  type WorkbenchEnrollment,
  type WorkbenchPerson,
} from '../../workbench/programWorkbenchData';
import { countOf, expandedReadState } from '../expandedModelState';

const MAX_DONUT_RINGS = 4; // 4 concentric capacity rings fit the wide graph-explorer donut
const MAX_LENS_PROGRAMS = 5; // 5 program chips plus "All programs" fit one lens bar row

export interface PeopleExpandedInput {
  readonly data: ProgramsPageData;
  readonly visibility: 'full' | 'summary';
  readonly peopleRead: ProgramsRead;
  readonly people: readonly WorkbenchPerson[];
  readonly programFilter: string;
  readonly canRefer: boolean;
  readonly handlers: ExpandedStencilHandlers;
}

export interface DeduplicatedPerson {
  readonly person: WorkbenchPerson;
  readonly enrollments: readonly WorkbenchEnrollment[];
}

function formatShortDate(iso: string | null): string {
  if (!iso) return 'Recorded';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return 'Recorded';
  return utcDateOnly(parsed);
}

/** Deduplicate people by personId and their enrollments within allowed programs. */
export function deduplicatePeople(
  people: readonly WorkbenchPerson[],
  allowedProgramIds: ReadonlySet<string>,
  programFilter: string,
): DeduplicatedPerson[] {
  const seenPeople = new Set<string>();
  const result: DeduplicatedPerson[] = [];

  for (const person of people) {
    if (seenPeople.has(person.personId)) continue;
    seenPeople.add(person.personId);
    const seenEnrollments = new Set<string>();
    const enrollments: WorkbenchEnrollment[] = [];
    for (const e of person.enrollments) {
      if (!allowedProgramIds.has(e.programId)) continue;
      if (seenEnrollments.has(e.enrollmentId)) continue;
      seenEnrollments.add(e.enrollmentId);
      enrollments.push(e);
    }
    if (enrollments.length === 0) continue;
    if (programFilter !== 'all' && !enrollments.some((e) => e.programId === programFilter)) {
      continue;
    }
    result.push({ person, enrollments });
  }
  return result;
}

export function buildLedgerCsvRows(records: readonly DeduplicatedPerson[]): ServiceLedgerRow[] {
  return records.flatMap(({ person, enrollments }) =>
    enrollments.map((enrollment) => ({
      personName: person.displayName,
      email: person.email,
      programName: enrollment.programName,
      status: enrollment.status,
      recordedDate: formatShortDate(enrollment.enrolledAt ?? person.createdAt),
      note: person.notes,
    })),
  );
}

export function buildServiceSummaryDraft(
  data: ProgramsPageData,
  touchCount: number,
): ProgramSidePortalDraftPayload {
  const served = data.peopleServed;
  const citations: string[] = [];
  if (served) {
    citations.push(
      `Server 30-day count: ${served.active_people.toLocaleString('en-US')} people served across ${served.enrollments.toLocaleString('en-US')} enrollments and ${served.service_events.toLocaleString('en-US')} service events`,
    );
  }
  citations.push(
    `Visible delivery ledger: ${touchCount.toLocaleString('en-US')} recorded enrollment touches across ${data.programs.length.toLocaleString('en-US')} programs`,
  );

  const fallbackLines = served
    ? [
        '30-Day Service Delivery Summary',
        '',
        `Active people served (30d): ${served.active_people.toLocaleString('en-US')}.`,
        `Enrollments counted: ${served.enrollments.toLocaleString('en-US')}.`,
        `Service events recorded: ${served.service_events.toLocaleString('en-US')}.`,
        `Programs active on ledger: ${data.programs.map((p) => p.name).join(', ') || 'None'}.`,
      ]
    : [
        '30-Day Service Delivery Summary',
        '',
        'The 30-day server count is not available right now.',
        `Visible ledger rows across ${data.programs.length.toLocaleString('en-US')} programs: ${touchCount.toLocaleString('en-US')}.`,
      ];

  return {
    id: `programs-service-summary-30d-${data.nonprofitId || 'org'}`,
    kind: 'donor_brief',
    artifactKind: 'program-story',
    eyebrowLabel: 'Programs Delivery Read',
    bodyLabel: 'Service Summary',
    title: '30-Day Service Summary',
    subject: '30-Day Service Delivery Summary',
    fallbackBody: fallbackLines.join('\n'),
    prompt:
      'Generate a concise 30-day service delivery and cross-program referral summary grounded strictly in the recorded 30-day people served, enrollments, and service event figures. Do not invent unrecorded outcomes.',
    citations,
    autoStream: true,
  };
}

export function otherProgramsForPerson(
  person: WorkbenchPerson,
  programs: readonly ProgramsPageProgram[],
): ProgramsPageProgram[] {
  const enrolledIds = new Set(person.enrollments.map((e) => e.programId));
  return programs.filter((p) => !enrolledIds.has(p.id));
}

export function findReferralCandidate(
  records: readonly DeduplicatedPerson[],
  programs: readonly ProgramsPageProgram[],
): { record: DeduplicatedPerson; targetProgram: ProgramsPageProgram } | null {
  for (const record of records) {
    const others = otherProgramsForPerson(record.person, programs);
    if (others.length > 0) {
      return { record, targetProgram: others[0] };
    }
  }
  return null;
}

export function buildPeopleExpandedModel(input: PeopleExpandedInput): GraphExplorerModel {
  const { data, visibility, peopleRead, people, programFilter, canRefer, handlers } = input;
  const readState = expandedReadState(data.reads.programs, peopleRead);
  const served = data.peopleServed;
  const zeroLine =
    'No service touches recorded yet. Enroll participants on a program roster to populate the 30-day ledger.';

  if (visibility === 'summary') {
    const summaryText = served
      ? `${countOf(served.active_people, 'person', 'people')} served in the last 30 days across ${countOf(served.enrollments, 'enrollment')} and ${countOf(served.service_events, 'service')}. Totals only.`
      : 'People served in the last 30 days is not available right now. Totals only.';
    return {
      ...readState,
      headline: served ? countOf(served.active_people, 'person', 'people') : undefined,
      statusPill: 'Last 30 days',
      graph: null,
      callout: {
        eyebrow: 'Totals only',
        value: served ? served.active_people.toLocaleString('en-US') : 'Unavailable',
        note: clampStencilText(summaryText, 'calloutNote'),
      },
      metrics: [],
      handlers,
      zeroLine: summaryText,
    };
  }

  if (readState.loading || readState.error) {
    return {
      ...readState,
      graph: null,
      callout: { eyebrow: 'People served', value: '0', note: readState.error ?? '' },
      metrics: [],
      handlers,
      zeroLine,
    };
  }

  const allowedProgramIds = new Set(data.programs.map((p) => p.id));
  const activeFilter =
    programFilter !== 'all' && allowedProgramIds.has(programFilter) ? programFilter : 'all';
  const allRecords = deduplicatePeople(people, allowedProgramIds, 'all');
  const records = deduplicatePeople(people, allowedProgramIds, activeFilter);
  const touchCount = records.reduce((sum, rec) => sum + rec.enrollments.length, 0);
  const restrictedCount = records.filter((rec) => rec.person.restricted).length;

  const rosterCountByProgram = new Map<string, number>();
  for (const rec of allRecords) {
    for (const enr of rec.enrollments) {
      rosterCountByProgram.set(enr.programId, (rosterCountByProgram.get(enr.programId) ?? 0) + 1);
    }
  }

  const ranked = data.programs
    .map((program) => {
      const rosterCount = rosterCountByProgram.get(program.id) ?? 0;
      const activeCount = data.activeEnrollment?.byProgram[program.id] ?? 0;
      const count = Math.max(rosterCount, activeCount);
      const cap = readProgramCapacity(program);
      return { program, count, cap };
    })
    .sort((a, b) => b.count - a.count || a.program.name.localeCompare(b.program.name));

  const totalCount = ranked.reduce((sum, entry) => sum + entry.count, 0);
  const selectedEntry =
    activeFilter === 'all'
      ? null
      : (ranked.find((entry) => entry.program.id === activeFilter) ?? null);

  const ringSource = selectedEntry ? [selectedEntry] : ranked.slice(0, MAX_DONUT_RINGS);
  const rings = ringSource.map((entry) => {
    const denom = entry.cap ?? (totalCount > 0 ? totalCount : 0);
    const pct = denom > 0 ? Math.min(100, Math.round((entry.count / denom) * 100)) : 0;
    return {
      label: clampStencilText(entry.program.name, 'chip'),
      pct,
      valueLabel: entry.count.toLocaleString('en-US'),
      ofLabel: entry.cap
        ? `of ${entry.cap.toLocaleString('en-US')}`
        : totalCount > 0
          ? `of ${totalCount.toLocaleString('en-US')}`
          : undefined,
    };
  });

  if (selectedEntry && ranked.length > 1) {
    const restCount = Math.max(0, totalCount - selectedEntry.count);
    const restPct = totalCount > 0 ? Math.min(100, Math.round((restCount / totalCount) * 100)) : 0;
    rings.push({
      label: 'Other programs',
      pct: restPct,
      valueLabel: restCount.toLocaleString('en-US'),
      ofLabel: undefined,
    });
  }

  const chips: ExpandedChip[] = [
    { id: 'all', label: 'All programs' },
    ...ranked.slice(0, MAX_LENS_PROGRAMS).map((entry) => ({
      id: entry.program.id,
      label: clampStencilText(entry.program.name, 'chip'),
    })),
  ];

  const referral = canRefer ? findReferralCandidate(records, data.programs) : null;

  const headerActions: ExpandedAction[] = [
    ...(referral
      ? [
          {
            id: 'refer',
            label: clampStencilText(`Refer to ${referral.targetProgram.name}`, 'cta'),
            tone: 'primary' as const,
            confirm: {
              prompt: clampStencilText(
                `Refer ${referral.record.person.displayName} to ${referral.targetProgram.name}?`,
                'calloutNote',
              ),
              confirmLabel: 'Refer',
            },
          },
        ]
      : []),
    { id: 'open-waitlist', label: 'View waitlist', tone: 'outline' },
    { id: 'stream-summary', label: '30-day summary', tone: 'outline' },
    {
      id: 'export-csv',
      label: 'Export CSV',
      tone: 'quiet',
      disabled: touchCount === 0,
      confirm: {
        prompt: clampStencilText(
          `Export ${countOf(touchCount, 'service ledger row')} to CSV?`,
          'calloutNote',
        ),
        confirmLabel: 'Export CSV',
      },
    },
  ];

  const hasData = rings.length > 0 && (totalCount > 0 || records.length > 0 || Boolean(served));
  const calloutNote = selectedEntry
    ? selectedEntry.cap
      ? `${selectedEntry.count.toLocaleString('en-US')} of ${selectedEntry.cap.toLocaleString('en-US')} capacity filled. ${countOf(restrictedCount, 'confidential record')}.`
      : `${countOf(records.length, 'deduplicated participant')} across ${countOf(touchCount, 'service touch')}.`
    : `${countOf(records.length, 'participant')} on roster, ${countOf(touchCount, 'service touch')}, ${countOf(restrictedCount, 'confidential record')}.`;

  const metrics: ExpandedMetric[] = hasData
    ? [
        {
          label: 'Served (30d)',
          value: served ? served.active_people.toLocaleString('en-US') : String(records.length),
        },
        { label: 'Participants', value: records.length.toLocaleString('en-US') },
        { label: 'Service touches', value: touchCount.toLocaleString('en-US') },
        { label: 'Confidential', value: restrictedCount.toLocaleString('en-US') },
      ]
    : [];

  return {
    ...readState,
    headline: served
      ? countOf(served.active_people, 'person', 'people')
      : countOf(records.length, 'person', 'people'),
    statusPill: served ? 'Last 30 days' : undefined,
    lens: data.programs.length > 0 ? { chips, activeId: activeFilter } : undefined,
    headerActions,
    graph: hasData ? { kind: 'donut', rings } : null,
    callout: {
      eyebrow: clampStencilText(
        selectedEntry ? selectedEntry.program.name : 'Program capacity',
        'eyebrow',
      ),
      value: selectedEntry
        ? countOf(selectedEntry.count, 'person', 'people')
        : served
          ? countOf(served.active_people, 'person', 'people')
          : countOf(records.length, 'person', 'people'),
      note: clampStencilText(calloutNote, 'calloutNote'),
    },
    metrics,
    handlers,
    zeroLine,
  };
}
