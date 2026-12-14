/**
 * Shared Side Portal bridge for Programs card workbenches and `ProgramsCardPage`.
 * Opens grounded program notes, briefs, summaries, and one-pagers in `WorkspaceSidePortal`
 * with the Programs domain label and teal accent, keeping the card popup open when the
 * side-by-side workbench slot is mounted in the DOM.
 */
import { openSidePortal, type SidePortalLiveDraftPayload } from '@features/phil';
import type { CardModule } from '@features/widgets';
import type { ProgramsPageData } from '../data/programsPageData';

const PROGRAMS_DOMAIN_LABEL = 'Programs';
const PROGRAMS_ACCENT_HEX = '#0d9488';
const SIDE_PORTAL_WORKBENCH_SLOT_ID = 'ml-side-portal-card-workbench-slot';

export type ProgramSidePortalDraftPayload = SidePortalLiveDraftPayload & {
  domainLabel?: string;
  accentHex?: string;
  artifactKind?: 'program-story';
  eyebrowLabel?: string;
  bodyLabel?: string;
};

export function openProgramSidePortalDraft(
  payload: ProgramSidePortalDraftPayload,
  closePopup?: () => void,
): ProgramSidePortalDraftPayload {
  const liveDraft: ProgramSidePortalDraftPayload = {
    ...payload,
    domainLabel: payload.domainLabel ?? PROGRAMS_DOMAIN_LABEL,
    accentHex: payload.accentHex ?? PROGRAMS_ACCENT_HEX,
  };
  openSidePortal({
    action: 'open',
    tab: 'live_draft',
    liveDraft,
  });
  if (typeof document === 'undefined' || !document.getElementById(SIDE_PORTAL_WORKBENCH_SLOT_ID)) {
    closePopup?.();
  }
  return liveDraft;
}

function summarizeProgramStatuses(data: ProgramsPageData): string {
  const counts = new Map<string, number>();
  for (const program of data.programs) {
    const raw = (program.status ?? 'active').trim().toLowerCase() || 'active';
    counts.set(raw, (counts.get(raw) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([status, count]) => `${count.toLocaleString('en-US')} ${status}`)
    .join(', ');
}

export function buildProgramCardBriefDraft(
  module: CardModule,
  data: ProgramsPageData,
): ProgramSidePortalDraftPayload {
  const cardTitle = module.card.title;
  const programCount = data.programs.length;
  const citations: string[] = [];

  if (programCount > 0) {
    citations.push(
      `Program directory: ${programCount.toLocaleString('en-US')} ${programCount === 1 ? 'program' : 'programs'} (${summarizeProgramStatuses(data)})`,
    );
  }
  if (data.activeEnrollment) {
    citations.push(
      `Active enrollment: ${data.activeEnrollment.total.toLocaleString('en-US')} ${data.activeEnrollment.total === 1 ? 'person' : 'people'} enrolled right now`,
    );
  }
  if (data.peopleServed) {
    citations.push(
      `30-day service window: ${data.peopleServed.active_people.toLocaleString('en-US')} people served across ${data.peopleServed.enrollments.toLocaleString('en-US')} enrollments and ${data.peopleServed.service_events.toLocaleString('en-US')} services`,
    );
  }
  if (data.fieldReports.count > 0) {
    citations.push(
      `Field proposal queue: ${data.fieldReports.count.toLocaleString('en-US')} pending ${data.fieldReports.count === 1 ? 'report' : 'reports'} awaiting review`,
    );
  }

  const fallbackLines: string[] =
    programCount === 0
      ? [
          `Program brief: ${cardTitle}`,
          '',
          'No programs are recorded yet for this organization.',
          'Create a program or import from your Form 990 and website to start tracking enrollments, service sessions, and outcomes.',
        ]
      : [
          `Program brief: ${cardTitle}`,
          `Programs on record: ${programCount.toLocaleString('en-US')} (${summarizeProgramStatuses(data)}).`,
          data.activeEnrollment
            ? `Active enrollment right now: ${data.activeEnrollment.total.toLocaleString('en-US')} ${data.activeEnrollment.total === 1 ? 'person' : 'people'}.`
            : 'Active enrollment right now: server count not recorded yet.',
          data.peopleServed
            ? `Last 30 days: ${data.peopleServed.active_people.toLocaleString('en-US')} people served across ${data.peopleServed.service_events.toLocaleString('en-US')} logged service events.`
            : 'Last 30 days: service count not available right now.',
          '',
          'Next operator steps:',
          `1. Review ${cardTitle} against your active program rosters and recorded capacities.`,
          '2. Confirm pending referrals, waitlisted seats, or unreviewed field proposals before publishing updates.',
        ];

  return {
    id: `programs-card-brief-${module.card.key}`,
    kind: 'donor_brief',
    artifactKind: 'program-story',
    eyebrowLabel: 'Programs Read',
    bodyLabel: 'Program Brief',
    title: `${cardTitle} · Program Brief`,
    subject: `Program brief: ${cardTitle}`,
    fallbackBody: fallbackLines.join('\n'),
    prompt: `Write a concise, grounded Program Brief for the "${cardTitle}" card using only recorded program statuses, active enrollments, 30-day service counts, and pending field reports. Do not invent unrecorded figures.`,
    citations,
    autoStream: true,
  };
}
