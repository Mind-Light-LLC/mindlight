/**
 * Grounded Side Portal live-draft payload builders for Programs action workbenches:
 * participant check-in notes, program one-pagers, and intake follow-up emails.
 */
import { v8Usd } from '@features/widgets';
import { resolveProgramStaffing } from '../../utils/programStaff';
import type { ProgramsPageData, ProgramsPageProgram } from '../data/programsPageData';
import type { ProgramSidePortalDraftPayload } from './programSidePortalBridge';
import {
  readProgramCapacity,
  type WorkbenchEnrollment,
  type WorkbenchPerson,
} from './programWorkbenchData';

export function buildParticipantCheckInDraft(
  person: WorkbenchPerson,
  enrollment: WorkbenchEnrollment,
  loggedSessions: number,
): ProgramSidePortalDraftPayload {
  const citations = [
    `Active enrollment: ${person.displayName} in ${enrollment.programName}`,
    ...(loggedSessions > 0
      ? [
          `Service ledger: ${loggedSessions} ${loggedSessions === 1 ? 'session' : 'sessions'} logged today`,
        ]
      : []),
  ];
  return {
    id: `program-checkin-${person.personId}-${enrollment.programId}`,
    kind: 'stewardship_note',
    artifactKind: 'program-story',
    stewardshipKind: 'check_in',
    donorName: person.displayName,
    donorEmail: person.email,
    title: `Check-in · ${person.displayName}`,
    subject: `${enrollment.programName} check-in`,
    fallbackBody: [
      `Hi ${person.firstName},`,
      '',
      `We wanted to check in with you from ${enrollment.programName} and make sure you have everything you need for your upcoming sessions. Reply anytime if our team can support you.`,
      '',
      'Warmly,',
    ].join('\n'),
    prompt: `Draft a warm, concise participant check-in note to ${person.displayName} enrolled in ${enrollment.programName}. Keep every detail grounded in their active enrollment without inventing unrecorded details.`,
    citations,
    autoStream: true,
  };
}

export function buildProgramOnePagerDraft(
  program: ProgramsPageProgram,
  data: ProgramsPageData,
): ProgramSidePortalDraftPayload {
  const lead = resolveProgramStaffing(program, data.roster).lead?.name ?? null;
  const fin = data.financials[program.id];
  const cap = readProgramCapacity(program);
  const enrolled = data.activeEnrollment?.byProgram[program.id] ?? null;
  const rawStatus = typeof program.status === 'string' ? program.status.trim().toLowerCase() : '';
  const status = rawStatus === 'planning' || rawStatus === 'paused' ? rawStatus : 'active';
  const citations: string[] = [`Program record: ${program.name} (status: ${status})`];
  if (lead) citations.push(`Assigned lead: ${lead}`);
  if (typeof fin?.budget === 'number' && fin.budget > 0) {
    citations.push(`Recorded program budget: ${v8Usd(fin.budget)}`);
  }
  if (cap !== null) {
    citations.push(`Target capacity: ${cap.toLocaleString('en-US')} participants`);
  }

  return {
    id: `program-one-pager-${program.id}`,
    kind: 'donor_brief',
    artifactKind: 'program-story',
    eyebrowLabel: 'Programs Brief',
    bodyLabel: 'Program One-Pager',
    title: `${program.name} · One-Pager`,
    subject: `Program One-Pager: ${program.name}`,
    fallbackBody: [
      `${program.name} (${status.charAt(0).toUpperCase() + status.slice(1)})`,
      typeof program.description === 'string' && program.description.trim()
        ? program.description.trim()
        : 'Mission summary: Recorded program in your organization directory.',
      lead ? `Program lead: ${lead}.` : 'Program lead: Not assigned yet.',
      typeof fin?.budget === 'number' && fin.budget > 0
        ? `Financial snapshot: ${v8Usd(fin.budget)} budget${typeof fin.spend === 'number' ? `, ${v8Usd(fin.spend)} recorded spend` : ''}.`
        : 'Financial snapshot: Budget not recorded yet.',
      enrolled !== null || cap !== null
        ? `Enrollment & capacity: ${enrolled !== null ? `${enrolled.toLocaleString('en-US')} active` : 'active count pending'}${cap !== null ? `, target ${cap.toLocaleString('en-US')} seats` : ''}.`
        : 'Enrollment & capacity: Target capacity not set yet.',
    ].join('\n\n'),
    prompt: `Draft a concise, funder-ready Program One-Pager for "${program.name}" using only recorded status, staffing, budget, spend, and enrollment facts. Do not invent outcomes or unrecorded figures.`,
    citations,
    autoStream: true,
  };
}

export function buildIntakeFollowUpDraft(
  person: WorkbenchPerson,
  enrollment: WorkbenchEnrollment,
  targetProgramId: string,
  targetProgramName: string,
): ProgramSidePortalDraftPayload {
  return {
    id: `intake-followup-${person.personId}-${targetProgramId}`,
    kind: 'stewardship_note',
    artifactKind: 'program-story',
    stewardshipKind: 'check_in',
    donorName: person.displayName,
    donorEmail: person.email,
    title: `Intake follow-up · ${person.displayName}`,
    subject: `Next steps for ${targetProgramName}`,
    fallbackBody: [
      `Hi ${person.firstName},`,
      '',
      `Thank you for signing up for ${targetProgramName}. Please reply with your preferred start availability or any intake questions so our team can finalize your placement.`,
      '',
      'Best,',
    ].join('\n'),
    prompt: `Draft a helpful, concise intake follow-up email to ${person.displayName} referred to ${targetProgramName}. Ask for confirmation of availability without inventing unrecorded requirements.`,
    citations: [
      `Pending referral intake: ${person.displayName} referred to ${enrollment.programName}`,
    ],
    autoStream: true,
  };
}
