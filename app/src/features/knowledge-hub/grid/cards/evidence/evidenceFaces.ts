/**
 * Pure face models for the Evidence Memory cards: Funders and grants, Proof documents,
 * and Results and stories. Deterministic and free of React or network reads so every
 * formatting, filtering, deadline, and ligature rule is tested directly.
 */
import type { Aspiration, LibraryItem, StructuredGrant } from '@api';
import type { FigureModel, StencilView } from '@features/widgets';
import { DISCIPLINE_LABEL, isDiscipline } from '@lib/disciplines';
import { formatUsd } from '../../../body-of-knowledge/orgProfile';
import { classifyMemoryFacet } from '../../../memories/memoryFacets';
import { sanitizeFactDisplayText } from '../../../memories/memoryProvenance';
import type { MemoryEntry } from '../../../types';
import { countText, plural, shortDate } from '../../memoryFaces';

/**
 * Manrope ligature guard: zero-width non-joiners around `c` prevent `"501(c)(3)"`
 * from rendering as `"501©(3)"`.
 */
export const PROOF_DOCS_COPY = '501(\u200cc\u200c)(3) letter, 990s, audit, bylaws and insurance';

const DAY_MS = 86_400_000;
const UPCOMING_DEADLINE_DAYS = 60;
const MAX_POPUP_FILES = 12;

const CLOSED_GRANT_STATUSES = new Set(['rejected', 'declined', 'archived', 'closed', 'withdrawn']);

const INACTIVE_MEMORY_STATUSES = new Set(['candidate', 'forgotten', 'superseded']);

export type MiniRow = readonly [string, string];

const cleanText = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const parseTime = (iso: string | null | undefined): number | null => {
  if (!iso) return null;
  const at = Date.parse(iso);
  return Number.isFinite(at) ? at : null;
};

export interface FundingFace {
  headline: string;
  subtitle: string;
  when: string;
  chip: string | null;
  rows: MiniRow[];
}

export function fundingFace(grants: readonly StructuredGrant[], now: Date): FundingFace | null {
  if (grants.length === 0) return null;

  const activeGrants = grants.filter(
    (grant) => !CLOSED_GRANT_STATUSES.has((grant.status ?? '').trim().toLowerCase()),
  );
  const activeCount = activeGrants.length;

  const positiveAmounts = activeGrants
    .map((grant) => grant.amountRequested)
    .filter((amt): amt is number => typeof amt === 'number' && Number.isFinite(amt) && amt > 0);
  const summedUsd =
    positiveAmounts.length > 0
      ? formatUsd(positiveAmounts.reduce((sum, amt) => sum + amt, 0))
      : null;

  const headline = summedUsd ?? `${grants.length} ${plural(grants.length, 'grant', 'grants')}`;
  const subtitle = `${activeCount} active ${plural(activeCount, 'grant', 'grants')}`;

  const dayStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const upcomingAt = activeGrants
    .map((grant) => parseTime(grant.deadline))
    .filter(
      (at): at is number =>
        at !== null && at >= dayStart && at - now.getTime() <= UPCOMING_DEADLINE_DAYS * DAY_MS,
    )
    .sort((a, b) => a - b)[0];
  const nearestDate =
    upcomingAt === undefined ? null : shortDate(new Date(upcomingAt).toISOString());

  const rows: MiniRow[] = grants.map((grant) => {
    const label =
      cleanText(grant.title) ??
      cleanText(grant.grantName) ??
      cleanText(grant.funderName) ??
      'Grant on record';
    const parts: string[] = [];
    const status = cleanText(grant.status);
    if (status) parts.push(status);
    if (typeof grant.amountRequested === 'number' && grant.amountRequested > 0) {
      const formatted = formatUsd(grant.amountRequested);
      if (formatted) parts.push(formatted);
    }
    const due = shortDate(grant.deadline);
    if (due) parts.push(`Due ${due}`);
    return [label, parts.length > 0 ? parts.join(' · ') : 'On record'] as const;
  });

  return {
    headline,
    subtitle,
    when: 'From Grants',
    chip: nearestDate ? `Due ${nearestDate}` : null,
    rows,
  };
}

export type ProofDocumentItem = Pick<LibraryItem, 'title' | 'discipline' | 'createdAt'> & {
  name?: string | null;
  updatedAt?: string | null;
};

export interface FilesFace {
  headline: string;
  subtitle: string;
  when: string;
  rows: MiniRow[];
}

const documentTitle = (item: ProofDocumentItem): string | null =>
  cleanText(item.title) ?? cleanText(item.name);

const documentDiscipline = (discipline: string | null | undefined): string | null => {
  const raw = cleanText(discipline);
  if (!raw) return null;
  return isDiscipline(raw) ? DISCIPLINE_LABEL[raw] : raw;
};

export function filesFace(items: readonly ProofDocumentItem[]): FilesFace | null {
  if (items.length === 0) return null;

  const titles = items
    .map(documentTitle)
    .filter((title): title is string => title !== null)
    .slice(0, 3);

  const latestAt = items
    .map((item) => parseTime(item.updatedAt ?? item.createdAt))
    .filter((at): at is number => at !== null)
    .sort((a, b) => b - a)[0];
  const latestDate = latestAt === undefined ? null : shortDate(new Date(latestAt).toISOString());

  const rows: MiniRow[] = items.slice(0, MAX_POPUP_FILES).map((item) => {
    const label = documentTitle(item) ?? 'Untitled file';
    const discipline = documentDiscipline(item.discipline);
    const added = shortDate(item.updatedAt ?? item.createdAt);
    const meta = [discipline, added].filter((part): part is string => part !== null).join(' · ');
    return [label, meta || 'Unfiled'] as const;
  });

  return {
    headline: `${items.length} ${plural(items.length, 'file', 'files')}`,
    subtitle: titles.length > 0 ? titles.join(', ') : PROOF_DOCS_COPY,
    when: latestDate ? `From Files · last added ${latestDate}` : 'From Files',
    rows,
  };
}

export type AspirationRecord = Pick<
  Aspiration,
  'title' | 'description' | 'metric' | 'deleted_at' | 'retired_at'
>;

export interface StoriesFace {
  headline: string;
  subtitle: string;
  when: string;
  rows: MiniRow[];
}

export function storiesFace(
  aspirations: readonly AspirationRecord[],
  entries: readonly MemoryEntry[],
): StoriesFace | null {
  const activeOutcomes = aspirations.filter((item) => !item.deleted_at && !item.retired_at);
  const activeStories = entries
    .filter((entry) => {
      const status = (entry.status ?? '').trim().toLowerCase();
      if (INACTIVE_MEMORY_STATUSES.has(status)) return false;
      return classifyMemoryFacet(entry) === 'impact';
    })
    .map((entry) => sanitizeFactDisplayText(entry.content))
    .filter((content) => content.length > 0);

  const total = activeOutcomes.length + activeStories.length;
  if (total === 0) return null;

  const outcomeRows: MiniRow[] = activeOutcomes.map((outcome) => {
    const title = cleanText(outcome.title) ?? 'Outcome';
    const detail = cleanText(outcome.metric) ?? cleanText(outcome.description) ?? 'Outcome';
    return [title, detail] as const;
  });
  const storyRows: MiniRow[] = activeStories.map((content) => ['Saved story', content] as const);

  return {
    headline: `${total} ${plural(total, 'result', 'results')}`,
    subtitle: `${activeOutcomes.length} ${plural(activeOutcomes.length, 'outcome', 'outcomes')} · ${activeStories.length} saved ${plural(activeStories.length, 'story', 'stories')}`,
    when: 'From Programs and Memory',
    rows: [...outcomeRows, ...storyRows],
  };
}

export function fundingFigureModel(grants: readonly StructuredGrant[], now: Date): FigureModel {
  const face = fundingFace(grants, now);
  if (!face) {
    return {
      value: { display: '0', unit: 'grants', zero: true },
      line: 'No grants on record yet.',
    };
  }
  const value = face.headline.startsWith('$')
    ? { display: face.headline }
    : {
        display: countText(grants.length),
        unit: plural(grants.length, 'grant', 'grants'),
        zero: grants.length === 0,
      };
  return {
    value,
    ...(face.chip ? { status: { label: face.chip, tone: 'warn' as const } } : {}),
    line: face.subtitle,
  };
}

export function filesFigureModel(
  items: readonly ProofDocumentItem[],
  view: Pick<StencilView, 'visibility'>,
): FigureModel {
  const face = filesFace(items);
  if (!face) {
    return {
      value: { display: '0', unit: 'files', zero: true },
      line: `Photos, spreadsheets, slides, and your ${PROOF_DOCS_COPY} are not uploaded yet.`,
    };
  }
  return {
    value: {
      display: countText(items.length),
      unit: plural(items.length, 'file', 'files'),
      zero: items.length === 0,
    },
    line: view.visibility === 'summary' ? 'Files and uploads on record.' : face.subtitle,
  };
}

export function storiesFigureModel(
  aspirations: readonly AspirationRecord[],
  entries: readonly MemoryEntry[],
): FigureModel {
  const face = storiesFace(aspirations, entries);
  if (!face) {
    return {
      value: { display: '0', unit: 'results', zero: true },
      line: 'No outcomes or saved stories on record yet.',
    };
  }
  const total = face.rows.length;
  return {
    value: {
      display: countText(total),
      unit: plural(total, 'result', 'results'),
      zero: total === 0,
    },
    line: face.subtitle,
  };
}
