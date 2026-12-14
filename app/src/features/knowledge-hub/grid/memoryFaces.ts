/**
 * What each Memory card says, as plain data: the value, a small "when and where from"
 * line, and an amber chip only when something is due or out of date. Pure, so every
 * rule is tested without a browser. A value the record does not hold is left out, never
 * guessed: the organization profile keeps one value per field today, so Yearly numbers
 * shows that one value with the year it names, and invents no other years.
 */
import type { ChecklistModel, FigureModel, StencilView } from '@features/widgets';
import {
  formatCount,
  formatEin,
  formatPlace,
  formatUsd,
  type OrgProfileSource,
} from '../body-of-knowledge/orgProfile';
import type { TeamMember } from '../types';

/** The `nonprofits` row as Memory reads it: the profile fields plus when and where from. */
export interface MemoryOrgRow extends OrgProfileSource {
  revenue?: number | string | null;
  expenses?: number | string | null;
  fiscal_year?: number | string | null;
  tax_form_990_url?: string | null;
  updated_at?: string | null;
}

/** One program, as the Programs read hands it over. */
export interface MemoryProgram {
  name: string;
  status: string | null;
  updatedAt: string | null;
}

/** One labelled value on a card or in its pop-up. */
export interface MemoryFact {
  label: string;
  value: string;
}

const DAY_MS = 86_400_000;
const STALE_DAYS = 365;

const text = (value: unknown): string | null => {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const time = (iso: string | null | undefined): number | null => {
  if (!iso) return null;
  const at = Date.parse(iso);
  return Number.isFinite(at) ? at : null;
};

export const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);

export const countText = (n: number): string => Math.max(0, Math.round(n)).toLocaleString('en-US');

/** "Nov 13, 2026", or null when there is no readable date. */
export function shortDate(iso: string | null | undefined): string | null {
  const at = time(iso);
  if (at === null) return null;
  return new Date(at).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** True when a record was last changed more than a year before `now`. */
export function isStale(iso: string | null | undefined, now: Date): boolean {
  const at = time(iso);
  return at !== null && now.getTime() - at > STALE_DAYS * DAY_MS;
}

const profileWhen = (org: MemoryOrgRow): string => {
  const date = shortDate(org.updated_at);
  return date
    ? `From your organization profile · updated ${date}`
    : 'From your organization profile';
};

export interface WhoFace {
  /** The mission, or the tagline or description when no mission is written down. */
  headline: string | null;
  facts: MemoryFact[];
  when: string;
  chip: string | null;
}

export function whoFace(org: MemoryOrgRow | null, now: Date): WhoFace | null {
  if (!org) return null;
  const headline = text(org.mission_statement) ?? text(org.tagline) ?? text(org.description);
  const facts: MemoryFact[] = [];
  const push = (label: string, value: string | null) => {
    if (value) facts.push({ label, value });
  };
  push('EIN', formatEin(org.ein));
  push('Founded', text(org.founded_year));
  push('Address', formatPlace(org));
  push('Category', text(org.category));
  if (!headline && facts.length === 0) return null;
  return {
    headline,
    facts,
    when: profileWhen(org),
    chip: isStale(org.updated_at, now) ? 'Not checked in over a year' : null,
  };
}

export interface YearlyFace {
  figures: MemoryFact[];
  /** The year the figures name, as the record states it. Null when it states none. */
  year: string | null;
  when: string;
  chip: string | null;
}

export function yearlyFace(org: MemoryOrgRow | null, now: Date): YearlyFace | null {
  if (!org) return null;
  const figures: MemoryFact[] = [];
  const push = (label: string, value: string | null) => {
    if (value) figures.push({ label, value });
  };
  push('Revenue', formatUsd(org.annual_revenue) ?? formatUsd(org.revenue));
  push('Expenses', formatUsd(org.annual_expenses) ?? formatUsd(org.expenses));
  push('People served', formatCount(org.people_served_annually));
  if (figures.length === 0) return null;
  const year = text(org.fiscal_year);
  const yearNumber = year ? Number(year) : NaN;
  const source = text(org.tax_form_990_url) ? 'from Form 990' : 'from your organization profile';
  const updated = shortDate(org.updated_at);
  const parts = [year ? `Fiscal year ${year}` : 'Year not recorded', source];
  if (updated) parts.push(`updated ${updated}`);
  const outOfDate = Number.isFinite(yearNumber) && yearNumber < now.getUTCFullYear() - 2;
  return {
    figures,
    year,
    when: parts.join(' · '),
    chip: outOfDate ? `Latest year on record is ${year}` : null,
  };
}

/** A program with no status is running, as the Programs page counts it. */
const isRunning = (program: MemoryProgram): boolean =>
  (program.status ?? 'active').trim().toLowerCase() === 'active';

export interface ProgramsFace {
  running: number;
  names: string[];
  ended: number;
  when: string;
}

export function programsFace(programs: readonly MemoryProgram[]): ProgramsFace | null {
  if (programs.length === 0) return null;
  const running = programs.filter(isRunning);
  const latest = programs
    .map((program) => time(program.updatedAt))
    .filter((at): at is number => at !== null)
    .sort((a, b) => b - a)[0];
  const date = latest === undefined ? null : shortDate(new Date(latest).toISOString());
  return {
    running: running.length,
    names: running.map((program) => program.name),
    ended: programs.length - running.length,
    when: date ? `From Programs · updated ${date}` : 'From Programs',
  };
}

const BOARD_ROLES = new Set(['board', 'board_chair', 'board_member']);
const GONE = new Set(['removed', 'inactive', 'left', 'declined']);

export interface TeamFace {
  board: number;
  staff: number;
  volunteers: number;
  boardNames: string[];
  when: string;
}

const memberName = (member: TeamMember): string | null =>
  text(member.full_name) ?? text(member.profiles?.full_name);

export function teamFace(team: readonly TeamMember[]): TeamFace | null {
  const current = team.filter((m) => !GONE.has((m.status ?? '').trim().toLowerCase()));
  if (current.length === 0) return null;
  const role = (m: TeamMember) => (m.role ?? '').trim().toLowerCase();
  const board = current.filter((m) => BOARD_ROLES.has(role(m)));
  const volunteers = current.filter((m) => role(m) === 'volunteer').length;
  return {
    board: board.length,
    staff: current.length - board.length - volunteers,
    volunteers,
    boardNames: board.map(memberName).filter((name): name is string => name !== null),
    when: `From Team · ${current.length} ${plural(current.length, 'person', 'people')} on the roster`,
  };
}

export function whoChecklistModel(
  org: MemoryOrgRow | null,
  now: Date,
  view: Pick<StencilView, 'visibility'>,
): ChecklistModel {
  const zeroLine = 'Your mission, EIN and address are not on record yet.';
  const face = whoFace(org, now);
  if (!org || !face) {
    return { done: 0, total: 0, items: [], zeroLine };
  }
  const checks: Array<{ id: string; label: string; detail: string | null }> = [
    { id: 'mission', label: 'Mission', detail: face.headline },
    { id: 'ein', label: 'EIN', detail: formatEin(org.ein) },
    { id: 'founded', label: 'Founded', detail: text(org.founded_year) },
    { id: 'address', label: 'Address', detail: formatPlace(org) },
    { id: 'category', label: 'Category', detail: text(org.category) },
  ];
  const done = checks.filter((check) => check.detail !== null).length;
  const total = checks.length;
  if (view.visibility === 'summary') {
    return { done, total, items: [], zeroLine };
  }
  const staleStatus = face.chip ? { label: face.chip, tone: 'warn' as const } : undefined;
  const firstVisibleId = checks.find((check) => check.detail === null)?.id ?? checks[0]?.id;
  return {
    done,
    total,
    items: checks.map((check) => ({
      id: check.id,
      title: check.label,
      detail: check.detail ?? 'Missing',
      state: check.detail ? 'done' : 'todo',
      ...(check.id === firstVisibleId && staleStatus ? { status: staleStatus } : {}),
    })),
    zeroLine,
  };
}

export function yearlyFigureModel(org: MemoryOrgRow | null, now: Date): FigureModel {
  const face = yearlyFace(org, now);
  if (!face || face.figures.length === 0) {
    return {
      value: { display: '$0', zero: true },
      line: 'Revenue, expenses and people served are not on record yet.',
    };
  }
  const lead = face.figures[0];
  const rest = face.figures.slice(1).map((fig) => `${fig.label} ${fig.value}`);
  const line =
    rest.length > 0
      ? rest.join(' · ')
      : face.year
        ? `Fiscal year ${face.year}`
        : 'From your organization profile';
  return {
    value: {
      display: lead.value,
      unit: lead.label.toLowerCase(),
      zero: lead.value === '$0' || lead.value === '0',
    },
    ...(face.chip ? { status: { label: face.chip, tone: 'warn' as const } } : {}),
    line,
  };
}

export function programsFigureModel(
  programs: readonly MemoryProgram[],
  view: Pick<StencilView, 'visibility'>,
): FigureModel {
  const face = programsFace(programs);
  if (!face) {
    return {
      value: { display: '0', unit: 'running', zero: true },
      line: 'No programs on record yet.',
    };
  }
  const summaryLine =
    face.ended > 0
      ? `${countText(face.running)} active · ${countText(face.ended)} ended, kept`
      : face.when;
  const fullLine = face.names.length > 0 ? face.names.join(', ') : face.when;
  return {
    value: {
      display: countText(face.running),
      unit: 'running',
      zero: face.running === 0,
    },
    ...(face.ended > 0
      ? { status: { label: `${countText(face.ended)} ended, kept`, tone: 'ok' as const } }
      : {}),
    line: view.visibility === 'summary' ? summaryLine : fullLine,
  };
}

export function teamFigureModel(team: readonly TeamMember[]): FigureModel {
  const face = teamFace(team);
  if (!face) {
    return {
      value: { display: '0', unit: 'board', zero: true },
      line: 'No one on the roster yet.',
    };
  }
  return {
    value: {
      display: countText(face.board),
      unit: 'board',
      zero: face.board === 0,
    },
    line: `${countText(face.staff)} staff · ${countText(face.volunteers)} ${plural(face.volunteers, 'volunteer', 'volunteers')}`,
  };
}
