/**
 * Pure face model and row fold for Funder reports (`reports`, fixed 1x1, group `grants`,
 * maps/programs.md). Counts awarded grants with `toDisplayStatus` and states both facts:
 * report dates live in each award notice and are not linked to individual programs.
 */
import type { ProgramOutcome } from '@api';
import { toDisplayStatus } from '@config/grantApplicationStatus';
import type { FigureModel } from '@features/widgets';
import type {
  ProgramsPageData,
  ProgramsPageProgram,
  ProgramsPageReads,
  ProgramsReadState,
} from '../../data/programsPageData';
import { countText, plural, readNotReady, type FaceFigure, type FaceModel } from '../faceModel';

export interface OutcomeHighlightItem {
  id: string;
  label: string;
  source: string;
}

export interface AwardedGrant {
  id: string;
  title: string;
  funder: string | null;
  awardedAmount: number | null;
}

export interface AwardedGrantsRead {
  state: ProgramsReadState;
  awards: AwardedGrant[] | null;
  retry: () => void;
}

export interface ReportsFaceReady {
  figure: FaceFigure;
  line: string;
}

const cleanText = (v: unknown): string | null =>
  typeof v === 'string' && v.trim() !== '' ? v.trim() : null;

export function awardedGrantsOf(rows: unknown): AwardedGrant[] | null {
  if (!Array.isArray(rows)) return null;
  const awards: AwardedGrant[] = [];
  for (const item of rows) {
    if (typeof item !== 'object' || item === null) continue;
    const row = item as Record<string, unknown>;
    const id = cleanText(row.id);
    const status = typeof row.status === 'string' ? row.status : null;
    if (!id || toDisplayStatus(status).key !== 'awarded') continue;
    const rawOpp: unknown = Array.isArray(row.grant_opportunity)
      ? row.grant_opportunity[0]
      : row.grant_opportunity;
    const opp =
      typeof rawOpp === 'object' && rawOpp !== null ? (rawOpp as Record<string, unknown>) : null;
    const title = cleanText(row.title) ?? cleanText(opp?.title) ?? 'Untitled grant award';
    const funder = cleanText(row.funder_name) ?? cleanText(opp?.funder_name);
    const amt = Number(row.amount_awarded);
    awards.push({ id, title, funder, awardedAmount: Number.isFinite(amt) && amt > 0 ? amt : null });
  }
  return awards;
}

export function reportsFace(
  reads: Pick<ProgramsPageReads, 'programs'>,
  awardsRead: Pick<AwardedGrantsRead, 'state' | 'awards'>,
): FaceModel<ReportsFaceReady> {
  const waiting = readNotReady(reads.programs, 'Your programs could not be read.');
  if (waiting) return waiting;
  if (awardsRead.state === 'loading') return { state: 'loading' };
  if (awardsRead.state === 'failed' || !awardsRead.awards) {
    return { state: 'failed', sentence: 'Awarded grants could not be read.' };
  }
  const count = awardsRead.awards.length;
  if (count === 0) {
    return {
      state: 'empty',
      sentence: 'No awards on record yet. Funder reports start with an award.',
    };
  }
  return {
    state: 'ready',
    figure: { value: count, unit: plural(count, 'award', 'awards') },
    line: 'Report dates live in each award notice and are not linked to programs.',
  };
}

/** Stencil figure model for Funder reports (`reports`). */
export function reportsFigureModel(
  reads: Pick<ProgramsPageReads, 'programs'>,
  awardsRead: Pick<AwardedGrantsRead, 'state' | 'awards'>,
): FigureModel {
  const face = reportsFace(reads, awardsRead);
  if (face.state !== 'ready') {
    return {
      value: { display: '0', unit: 'awards', zero: true },
      status: { label: 'Per award notice', tone: 'quiet' },
      line: 'Report dates live in each award notice and are not linked to programs.',
    };
  }
  return {
    value: {
      display: countText(face.figure.value),
      unit: face.figure.unit,
      zero: face.figure.value === 0,
    },
    status: { label: 'Per award notice', tone: 'quiet' },
    line: face.line,
  };
}

export function buildReportOutcomeHighlights(
  data: ProgramsPageData,
  selectedProgram: ProgramsPageProgram | null,
  outcomes: readonly ProgramOutcome[],
  added: readonly OutcomeHighlightItem[],
): OutcomeHighlightItem[] {
  const list: OutcomeHighlightItem[] = [];
  if (selectedProgram) {
    const activeCount = data.activeEnrollment?.byProgram[selectedProgram.id];
    if (typeof activeCount === 'number') {
      list.push({
        id: `enroll-${selectedProgram.id}`,
        label: `${activeCount.toLocaleString('en-US')} active participants currently enrolled in ${selectedProgram.name}`,
        source: 'Live enrollment count',
      });
    } else if (typeof selectedProgram.beneficiaries_served === 'number') {
      list.push({
        id: `served-prog-${selectedProgram.id}`,
        label: `${selectedProgram.beneficiaries_served.toLocaleString('en-US')} participants recorded on ${selectedProgram.name}`,
        source: 'Program record',
      });
    }
  }
  if (data.peopleServed) {
    list.push({
      id: 'people-served-30d',
      label: `${data.peopleServed.active_people.toLocaleString('en-US')} people served across ${data.peopleServed.service_events.toLocaleString('en-US')} service events in the last 30 days`,
      source: '30-day service log',
    });
  }
  const programOutcomes = outcomes.filter(
    (row) => !selectedProgram || !row.program_id || row.program_id === selectedProgram.id,
  );
  for (const row of programOutcomes.slice(0, 4)) {
    const achieved =
      row.metric_achieved !== null ? row.metric_achieved.toLocaleString('en-US') : 'not recorded';
    const target =
      row.metric_target !== null ? ` of ${row.metric_target.toLocaleString('en-US')}` : '';
    const unit = row.metric_unit ? ` ${row.metric_unit}` : '';
    list.push({
      id: `outcome-${row.id}`,
      label: `${row.metric_name}: ${achieved}${target}${unit}`,
      source: row.source_attribution || 'Measured outcome',
    });
  }
  const matchingProposals = data.fieldReports.proposals.filter(
    (p) => !selectedProgram || p.program_id === selectedProgram.id,
  );
  for (const prop of matchingProposals.slice(0, 2)) {
    list.push({
      id: `field-${prop.id}`,
      label: `${prop.proposed.summary} (${prop.proposed.suggestedValue ?? 0} ${prop.proposed.suggestedUnit ?? 'units'})`,
      source: 'Field report log',
    });
  }
  return [...list, ...added];
}
