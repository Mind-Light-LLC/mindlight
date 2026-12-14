/**
 * Pure derivations and Side Portal draft launchers for the Programs workspaces
 * workbenches (`openings`, `stories`).
 */
import { rosterMemberName, type RosterMember } from '../../../utils/programStaff';
import type { ProgramsPageData, ProgramsPageProgram } from '../../data/programsPageData';
import { compactUsd } from '../funding/fundingFace';
import { PROGRAMS_TEAL_HEX, launchProgramsSidePortal } from '../funding/programsPortalDraft';

export type StoryThemeKey = 'donor_update' | 'board_brief' | 'community_milestone' | 'form_990';

export interface StoryThemeOption {
  key: StoryThemeKey;
  label: string;
  audience: string;
}

export interface LoggedFieldHighlight {
  id: string;
  summary: string;
  metricNote: string;
  source: string;
}

export const STORY_THEMES: readonly StoryThemeOption[] = [
  { key: 'donor_update', label: 'Donor Stewardship Update', audience: 'Supporters & Major Donors' },
  { key: 'board_brief', label: 'Board Impact Brief', audience: 'Board of Directors' },
  { key: 'community_milestone', label: 'Community Milestone', audience: 'Community & Newsletter' },
  { key: 'form_990', label: '990 Program Narrative', audience: 'Form 990 Part III Record' },
];

export function mergeAssignedStaffIds(existing: unknown, seatId: string): string[] {
  const base = Array.isArray(existing)
    ? existing.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
    : [];
  return base.includes(seatId) ? base : [seatId, ...base];
}

export function launchLeadHandoffDraft(
  data: ProgramsPageData,
  program: ProgramsPageProgram,
  leadName: string | null,
  leadTitle: string,
  fallbackSeat: RosterMember | null,
  closePopup?: () => void,
): void {
  const recipientName =
    leadName ?? (fallbackSeat ? rosterMemberName(fallbackSeat) : 'Incoming Program Lead');
  const fin = data.financials[program.id];
  const budgetLabel = typeof fin?.budget === 'number' ? compactUsd(fin.budget) : 'Budget unset';
  const spendLabel =
    typeof fin?.spend === 'number' ? compactUsd(fin.spend) : 'No 90-day spend recorded';

  launchProgramsSidePortal(
    {
      id: `program-lead-handoff-${program.id}`,
      kind: 'stewardship_note',
      artifactKind: 'program-story',
      domainLabel: 'Programs',
      accentHex: PROGRAMS_TEAL_HEX,
      eyebrowLabel: 'Program Staffing Handoff',
      bodyLabel: 'Lead Handoff Brief & Email',
      title: `Lead Handoff Brief: ${program.name}`,
      donorName: recipientName,
      audienceLabel: `${recipientName} (Program Lead)`,
      subject: `Program Lead Handoff & Operating Brief: ${program.name}`,
      fallbackBody: [
        `Hi ${recipientName},`,
        '',
        `You are confirmed as the Program Lead on record for ${program.name}. Operating snapshot:`,
        `- Status: ${program.status ?? 'active'} (${program.frequency ?? 'Ongoing cadence'})`,
        `- Budget & 90-Day Spend: ${budgetLabel} | ${spendLabel}`,
        '- Immediate Priorities: Review active enrollments, confirm weekly shifts, and verify grant reporting milestones.',
      ].join('\n'),
      prompt: `Write a concise, grounded Program Lead Handoff Brief and welcome email to ${recipientName} for "${program.name}". Cite its current status (${program.status ?? 'active'}), budget (${budgetLabel}), and 90-day spend (${spendLabel}).`,
      citations: [
        `Program record: ${program.name} (status: ${program.status ?? 'active'})`,
        `Assigned lead: ${recipientName}${leadTitle ? ` (${leadTitle})` : ''}`,
        `Program finances: ${budgetLabel}, 90-day spend ${spendLabel}`,
      ],
      autoStream: true,
    },
    closePopup,
  );
}

export function streamImpactStoryDraft(
  data: ProgramsPageData,
  program: ProgramsPageProgram,
  activeTheme: StoryThemeOption,
  verifiedHighlights: readonly LoggedFieldHighlight[],
  closePopup?: () => void,
): void {
  const served30d = data.peopleServed;
  const enrolledNow =
    data.activeEnrollment?.byProgram[program.id] ?? program.beneficiaries_served ?? null;
  const metricLine = served30d
    ? `${served30d.active_people.toLocaleString('en-US')} people served across ${served30d.service_events.toLocaleString('en-US')} service events in the last 30 days`
    : '30-day service log active on workspace';
  const enrolledLine =
    enrolledNow !== null
      ? `${enrolledNow.toLocaleString('en-US')} active participants on ${program.name}`
      : `Program delivery active on ${program.name}`;

  launchProgramsSidePortal(
    {
      id: `program-impact-story-${program.id}-${activeTheme.key}`,
      kind: 'stewardship_note',
      artifactKind: 'program-story',
      domainLabel: 'Programs',
      accentHex: PROGRAMS_TEAL_HEX,
      eyebrowLabel: 'Impact Story Studio',
      bodyLabel: 'Donor & Board Impact Story',
      title: `${activeTheme.label}: ${program.name}`,
      audienceLabel: activeTheme.audience,
      subject: `${activeTheme.label}: ${program.name}`,
      fallbackBody: [
        `${activeTheme.label}: ${program.name}`,
        `30-Day Verified Reach: ${metricLine}.`,
        `Program Roster Context: ${enrolledLine}.`,
        '',
        'Field & Outcome Highlights:',
        ...(verifiedHighlights.length > 0
          ? verifiedHighlights.map((h) => `- ${h.summary} (${h.metricNote}) [${h.source}]`)
          : ['- Ongoing delivery tracked on the program record.']),
      ].join('\n'),
      prompt: `Write a grounded "${activeTheme.label}" for "${program.name}" tailored to ${activeTheme.audience}. Anchor the narrative in verified 30-day metrics (${metricLine}), enrollment (${enrolledLine}), and field highlights: ${verifiedHighlights.map((h) => `${h.summary} (${h.metricNote})`).join('; ') || 'verified delivery on record'}.`,
      citations: [
        `Program record: ${program.name} (${program.status ?? 'active'})`,
        `30-day service metrics: ${metricLine}`,
        `Program enrollment: ${enrolledLine}`,
        ...verifiedHighlights.map((h) => `${h.source}: ${h.summary} (${h.metricNote})`),
      ],
      autoStream: true,
    },
    closePopup,
  );
}
