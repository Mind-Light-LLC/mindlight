/**
 * Pure expanded stencil model builder for the Waitlist card (`action-queue`, shape `ledger`).
 * Orders waitlisted enrollments longest-waiting first alongside open program seats, preserves
 * person deduplication and Tier-1 confidentiality gating, and returns totals only at summary.
 */
import { utcDateOnly } from '@lib/orgLocalDate';
import {
  clampStencilText,
  type ActionQueueModel,
  type ExpandedAction,
  type ExpandedChip,
  type ExpandedStencilHandlers,
} from '@features/widgets';
import type { ProgramsPageData, ProgramsRead } from '../../data/programsPageData';
import type { ProgramSidePortalDraftPayload } from '../../workbench/programSidePortalBridge';
import {
  readProgramCapacity,
  type WorkbenchEnrollment,
  type WorkbenchPerson,
} from '../../workbench/programWorkbenchData';
import { countOf, expandedReadState } from '../expandedModelState';
import { countStatus, type PeopleRoll } from './peopleRoll';

export interface WaitlistQueueItem {
  readonly person: WorkbenchPerson;
  readonly enrollment: WorkbenchEnrollment;
  readonly waitingSinceMs: number;
  readonly waitingLabel: string;
}

export interface WaitlistExpandedInput {
  readonly data: ProgramsPageData;
  readonly visibility: 'full' | 'summary';
  readonly peopleRead: ProgramsRead;
  readonly roll: PeopleRoll | null;
  readonly people: readonly WorkbenchPerson[];
  readonly programFilter: string;
  readonly canPromote: boolean;
  readonly promotedIds: Readonly<Record<string, boolean>>;
  readonly handlers: ExpandedStencilHandlers;
}

function parseWaitingTimestamp(iso: string | null): { ms: number; label: string } {
  if (!iso) return { ms: Number.MAX_SAFE_INTEGER, label: 'Date not recorded' };
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return { ms: Number.MAX_SAFE_INTEGER, label: 'Date not recorded' };
  }
  return { ms: parsed.getTime(), label: `Waiting since ${utcDateOnly(parsed)}` };
}

/** Deduplicate people by personId and enrollments by enrollmentId before queueing. */
export function buildWaitlistQueue(
  people: readonly WorkbenchPerson[],
  allowedProgramIds: ReadonlySet<string>,
): WaitlistQueueItem[] {
  const seenPeople = new Set<string>();
  const seenEnrollments = new Set<string>();
  const items: WaitlistQueueItem[] = [];

  for (const person of people) {
    if (seenPeople.has(person.personId)) continue;
    seenPeople.add(person.personId);
    for (const enrollment of person.enrollments) {
      if (enrollment.status !== 'waitlisted') continue;
      if (!allowedProgramIds.has(enrollment.programId)) continue;
      if (seenEnrollments.has(enrollment.enrollmentId)) continue;
      seenEnrollments.add(enrollment.enrollmentId);
      const stamp = parseWaitingTimestamp(enrollment.enrolledAt ?? person.createdAt);
      items.push({
        person,
        enrollment,
        waitingSinceMs: stamp.ms,
        waitingLabel: stamp.label,
      });
    }
  }

  return items.sort(
    (a, b) =>
      a.waitingSinceMs - b.waitingSinceMs ||
      a.person.displayName.localeCompare(b.person.displayName),
  );
}

/** Grounded Side Portal seat-offer draft payload for a waitlisted person. */
export function buildSeatOfferDraft(item: WaitlistQueueItem): ProgramSidePortalDraftPayload {
  return {
    id: `waitlist-seat-offer-${item.person.personId}-${item.enrollment.programId}`,
    kind: 'stewardship_note',
    artifactKind: 'program-story',
    stewardshipKind: 'welcome',
    donorName: item.person.displayName,
    donorEmail: item.person.email,
    title: `Seat offer: ${item.person.displayName}`,
    subject: `A place is open in ${item.enrollment.programName}`,
    fallbackBody: [
      `Hi ${item.person.firstName},`,
      '',
      `Good news: a seat is now open for you in ${item.enrollment.programName}. Reply to confirm that you would like to take this spot and we will send your welcome details right away.`,
      '',
      'Warmly,',
    ].join('\n'),
    prompt: `Draft a clear, welcoming seat offer email to ${item.person.displayName} who has been waiting on the waitlist for ${item.enrollment.programName}. Do not invent schedule dates or unrecorded details.`,
    citations: [
      `Waitlist queue: ${item.person.displayName} waiting for ${item.enrollment.programName}`,
      item.waitingLabel,
    ],
    autoStream: true,
  };
}

function openSeatsByProgram(
  data: ProgramsPageData,
  people: readonly WorkbenchPerson[],
  allowedProgramIds: ReadonlySet<string>,
): Map<string, number | null> {
  const activeByProgram = new Map<string, number>();
  const seenPeople = new Set<string>();
  for (const person of people) {
    if (seenPeople.has(person.personId)) continue;
    seenPeople.add(person.personId);
    for (const e of person.enrollments) {
      if (e.status === 'active' && allowedProgramIds.has(e.programId)) {
        activeByProgram.set(e.programId, (activeByProgram.get(e.programId) ?? 0) + 1);
      }
    }
  }
  const result = new Map<string, number | null>();
  for (const program of data.programs) {
    const active = Math.max(
      activeByProgram.get(program.id) ?? 0,
      data.activeEnrollment?.byProgram[program.id] ?? 0,
    );
    const cap = readProgramCapacity(program);
    result.set(program.id, cap !== null ? Math.max(0, cap - active) : null);
  }
  return result;
}

export function buildWaitlistExpandedModel(input: WaitlistExpandedInput): ActionQueueModel {
  const { data, visibility, peopleRead, roll, people, programFilter, canPromote, promotedIds } =
    input;
  const readState = expandedReadState(data.reads.programs, peopleRead);
  const allowedProgramIds = new Set(data.programs.map((p) => p.id));

  if (visibility === 'summary') {
    const counts = roll
      ? countStatus(roll, 'waitlisted', allowedProgramIds)
      : { people: 0, byProgram: new Map<string, number>() };
    const progCount = counts.byProgram.size;
    return {
      ...readState,
      headline: countOf(counts.people, 'person', 'people'),
      statusPill: 'Totals only',
      kpis: [
        { label: 'Waiting', value: counts.people.toLocaleString('en-US') },
        { label: 'Programs', value: progCount.toLocaleString('en-US') },
      ],
      rows: [],
      zeroLine:
        counts.people === 0
          ? 'Nobody is waiting for a place.'
          : `${countOf(counts.people, 'person', 'people')} waiting across ${countOf(progCount, 'program')}. Totals only.`,
    };
  }

  const queue = buildWaitlistQueue(people, allowedProgramIds);
  const activeFilter =
    programFilter !== 'all' && allowedProgramIds.has(programFilter) ? programFilter : 'all';
  const visible =
    activeFilter === 'all'
      ? queue
      : queue.filter((item) => item.enrollment.programId === activeFilter);
  const seatsMap = openSeatsByProgram(data, people, allowedProgramIds);

  let trackedSeats = 0;
  let anyTracked = false;
  for (const [programId, seats] of seatsMap) {
    if (activeFilter !== 'all' && programId !== activeFilter) continue;
    if (seats !== null) {
      trackedSeats += seats;
      anyTracked = true;
    }
  }

  const programsWaiting = new Set(visible.map((item) => item.enrollment.programId)).size;
  const chips: ExpandedChip[] = [
    { id: 'all', label: 'All programs' },
    ...data.programs.map((program) => ({
      id: program.id,
      label: clampStencilText(program.name, 'chip'),
    })),
  ];

  const rows = visible.map((item, idx) => {
    const id = item.enrollment.enrollmentId;
    const seats = seatsMap.get(item.enrollment.programId) ?? null;
    const isPromoted = Boolean(promotedIds[id]);
    const actions: ExpandedAction[] = isPromoted
      ? [{ id: 'done', label: 'Promoted', tone: 'done', disabled: true }]
      : [
          ...(canPromote
            ? [
                {
                  id: 'promote',
                  label: clampStencilText('Promote to active', 'cta'),
                  tone: 'primary' as const,
                  confirm: {
                    prompt: clampStencilText(
                      `Promote ${item.person.displayName} from waitlist to active in ${item.enrollment.programName}?`,
                      'calloutNote',
                    ),
                    confirmLabel: 'Promote',
                  },
                },
              ]
            : []),
          {
            id: 'seat-offer',
            label: clampStencilText('Seat offer email', 'cta'),
            tone: 'outline' as const,
          },
        ];

    return {
      id,
      primary: clampStencilText(item.person.displayName, 'rowTitle'),
      secondary: clampStencilText(
        `${item.enrollment.programName} · ${item.waitingLabel}`,
        'rowTitle',
      ),
      chip: clampStencilText(
        item.person.restricted ? 'Confidential' : item.enrollment.programName,
        'chip',
      ),
      amount: `#${idx + 1}`,
      amountSub: seats !== null ? `${seats.toLocaleString('en-US')} open` : 'Seats open',
      handoffNote: item.person.restricted ? 'Restricted record' : undefined,
      actions,
    };
  });

  return {
    ...readState,
    headline: countOf(visible.length, 'person', 'people'),
    statusPill: anyTracked ? clampStencilText(`${trackedSeats} open seats`, 'chip') : undefined,
    lens: data.programs.length > 0 ? { chips, activeId: activeFilter } : undefined,
    kpis: [
      { label: 'Waiting', value: visible.length.toLocaleString('en-US') },
      {
        label: 'Open seats',
        value: anyTracked ? trackedSeats.toLocaleString('en-US') : 'Untracked',
      },
      { label: 'Programs', value: programsWaiting.toLocaleString('en-US') },
    ],
    rows,
    handlers: input.handlers,
    zeroLine: 'Nobody is waiting for a place.',
  };
}
