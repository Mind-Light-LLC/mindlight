import type { PhilCitation } from '@/types/philEnvelope';
import type { PhilSourceCitation } from '../../runtime/assistant-session/mapEnvelopeHelpers';
import {
  resolveCitationName,
  type PhilCitationNameIndex,
} from '../../citations/philCitationEntityNames';
import { accentForTab } from '../../shell/navigation';
import { navTargetForCitation } from './citationNavigation';

/**
 * Collapse a turn's citations into one chip per SOURCE KIND, counted.
 *
 * Why this exists: `labelForCitation` names the citation's KIND, not the row it
 * points at, so a turn that read four programs rendered four identical
 * "Program" pills that all navigated to the same tab. The row repeated one word
 * four times and told the reader nothing they had not already got from the
 * answer. Grouping turns that into a single "4 programs" chip, which carries
 * strictly more information (the count) in strictly less space.
 *
 * Names and areas (2026-11-13): nine kinds fell through to "Source", so a live
 * finance answer showed three identical "Source" pills. A chip now takes the
 * best label the payload allows (the record's name when the workspace has it
 * loaded, the read a figure came from, a transaction window), and the colour
 * of the workspace area its record lives in.
 *
 * The count is the honest part. Everything here is derived from citations the
 * envelope actually sent; nothing is inferred, and no field is invented. In
 * particular there is deliberately NO freshness or "updated" chip: no citation
 * kind in `PhilCitation` carries a timestamp, so there is nothing true to
 * render.
 */

/** A kind's countable noun. Singular is the existing pill label, unchanged. */
const PLURAL_BY_KIND: Partial<Record<PhilCitation['kind'], string>> = {
  ledger: 'organization mission records',
  program: 'programs',
  outcome: 'program outcomes',
  opportunity: 'grant opportunities',
  chunk: 'knowledge sources',
  foundation: 'Foundation 990-PF records',
  user: 'things you said',
  sector: 'sector guidance notes',
  web: 'web sources',
  financial: 'financial records',
  donation: 'donations',
  event: 'events',
  campaign: 'campaigns',
  team: 'team records',
  nonprofit: 'organization records',
  transaction: 'transactions',
  grant_allocation: 'grant allocations',
  grant: 'grants on the books',
  past_answer: 'past answers',
  grant_application: 'grant applications',
  fund: 'funds',
  budget: 'budgets',
  assertion: 'organization records',
};

/** Singular nouns for the kinds the envelope mapper still labels "Source". */
const SINGULAR_BY_KIND: Partial<Record<PhilCitation['kind'], string>> = {
  transaction: 'Transaction',
  grant_allocation: 'Grant allocation',
  grant: 'Grant on the books',
  past_answer: 'Past answer',
  grant_application: 'Grant application',
  fund: 'Fund',
  budget: 'Budget',
  assertion: 'Organization record',
};

/** The workspace area (dashboard tab id) each record kind lives in. */
const AREA_BY_KIND: Partial<Record<PhilCitation['kind'], string>> = {
  program: 'programs',
  outcome: 'programs',
  opportunity: 'grants',
  foundation: 'grants',
  past_answer: 'grants',
  grant: 'grants',
  grant_application: 'grants',
  donation: 'donors',
  financial: 'financials',
  transaction: 'financials',
  fund: 'financials',
  budget: 'financials',
  grant_allocation: 'financials',
  campaign: 'campaigns',
  event: 'events',
  team: 'team',
  nonprofit: 'discovery-map',
  ledger: 'home',
  assertion: 'home',
};

/** Words in a read's name that place it in an area, checked in this order. */
const AREA_BY_READ_WORD: ReadonlyArray<[string, ReadonlyArray<string>]> = [
  ['financials', ['transaction', 'transactions', 'burn', 'financial', 'fund', 'funds', 'budget']],
  ['financials', ['budgets', 'cost', 'money', 'reporting', 'integration', 'cash', 'spending']],
  ['donors', ['donor', 'donors', 'donation', 'donations', 'gift', 'gifts', 'giving']],
  ['grants', ['grant', 'grants', 'funder', 'funders', 'loi', 'applications', 'allocations']],
  ['programs', ['program', 'programs', 'outcome', 'outcomes']],
  ['campaigns', ['campaign', 'campaigns']],
  ['events', ['event', 'events']],
  ['team', ['team', 'volunteer', 'volunteers', 'coordination']],
  ['discovery-map', ['map', 'nearby']],
  ['verification', ['verification', 'compliance', 'attestations', 'jurisdiction']],
  ['home', ['since', 'activity', 'work']],
];

/** Reads whose humanized name would read badly. */
const READ_LABELS: Record<string, string> = {
  get_burn_summary: 'Monthly spending',
  get_board_money_pack: 'Board finances pack',
  list_coordination_loops: 'Volunteer enquiries',
  get_map_presence: 'Giving Map listing',
  list_nearby_orgs: 'Nearby organizations',
  get_nonprofit_profile: 'Organization profile',
  get_team_context: 'Team',
  list_unthanked_gifts: 'Gifts not yet thanked',
  list_open_work_items: 'What needs you',
  since_last_here: 'Activity since your last visit',
};

const ACRONYMS: Record<string, string> = { daf: 'DAF', irs: 'IRS', ein: 'EIN', loi: 'LOI' };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function words(name: string): string {
  return name
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((word) => ACRONYMS[word] ?? word)
    .join(' ');
}

function sentenceCase(text: string): string {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

/** The pill text for an `aggregate` citation: the read its figures came from. */
export function aggregateReadLabel(read: string): string {
  const name = read.trim().toLowerCase();
  if (READ_LABELS[name]) return READ_LABELS[name];
  if (name.startsWith('jurisdiction_pack:')) return 'Rules where you operate';
  const rule = /^us_(fed|ca)_(.+)$/.exec(name);
  if (rule) return `${rule[1] === 'fed' ? 'Federal' : 'California'} rule: ${words(rule[2])}`;
  return sentenceCase(words(name.replace(/^(list|get|search|read|fetch|find|recall)_/, '')));
}

/** The area a citation's record lives in, as a dashboard tab id, or null. */
export function citationArea(citation: PhilCitation | undefined): string | null {
  if (!citation) return null;
  if (citation.kind === 'aggregate') {
    const tokens = citation.read.toLowerCase().split(/[_:\s-]+/);
    const hit = AREA_BY_READ_WORD.find(([, list]) => tokens.some((token) => list.includes(token)));
    return hit ? hit[0] : null;
  }
  return AREA_BY_KIND[citation.kind] ?? null;
}

/** "Aug 4, 2026" for a day, "Aug 2026" for a month, null for anything else. */
function formatPeriod(period: string | undefined): { text: string; isDay: boolean } | null {
  const match = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(period?.trim() ?? '');
  const month = match ? MONTHS[Number(match[2]) - 1] : undefined;
  if (!match || !month) return null;
  if (!match[3]) return { text: `${month} ${match[1]}`, isDay: false };
  return { text: `${month} ${Number(match[3])}, ${match[1]}`, isDay: true };
}

export interface GroupedCitation {
  /** Stable key: the citation kind. */
  kind: string;
  /** Chip text: the record's name, the read, the counted window, or the kind label. */
  label: string;
  /** How many citations of this kind the turn carried. Always >= 1. */
  count: number;
  /** The first citation of the kind, which the chip navigates and colors from. */
  lead: PhilSourceCitation;
  /** Dashboard tab this kind opens, or null when it has no tab. */
  navTarget: string | null;
  /** The workspace area the record lives in, or null for sources outside the workspace. */
  area: string | null;
  /** The area's accent for the pill's dot; null keeps the source-class colour. */
  tone: string | null;
}

export function extractCitationUrl(citation: PhilSourceCitation): string | null {
  const topUrl = (citation as { url?: unknown }).url;
  if (typeof topUrl === 'string' && topUrl.trim()) return topUrl.trim();
  const rawUrl = (citation.raw as { url?: unknown } | undefined)?.url;
  if (typeof rawUrl === 'string' && rawUrl.trim()) return rawUrl.trim();
  return null;
}

interface GroupSeed {
  key: string;
  /** The pill text whatever the count, or null to count the kind. */
  fixedLabel: string | null;
  /** A transaction window, worded once the count is known. */
  period: { text: string; isDay: boolean } | null;
}

function seedFor(citation: PhilSourceCitation, names: PhilCitationNameIndex | null): GroupSeed {
  const raw = citation.raw;
  const name = resolveCitationName(raw, names);
  if (name) return { key: `named:${raw.kind}:${name}`, fixedLabel: name, period: null };
  const url = extractCitationUrl(citation);
  if (raw.kind === 'web' && url) return { key: `web:${url}`, fixedLabel: null, period: null };
  if (raw.kind === 'aggregate') {
    return { key: `aggregate:${raw.read}`, fixedLabel: aggregateReadLabel(raw.read), period: null };
  }
  if (raw.kind === 'transaction') {
    const period = formatPeriod(raw.period);
    if (period) return { key: `transaction:${period.text}`, fixedLabel: null, period };
  }
  return { key: raw.kind, fixedLabel: null, period: null };
}

function groupLabel(kind: string, seed: GroupSeed, count: number, singular: string): string {
  if (seed.fixedLabel) return seed.fixedLabel;
  if (seed.period) {
    const noun = count === 1 ? 'transaction' : 'transactions';
    return `${count} ${noun} ${seed.period.isDay ? 'since' : 'in'} ${seed.period.text}`;
  }
  if (count === 1) return singular;
  // A kind added to the envelope after this map still counts rather than
  // reading as one citation.
  return `${count} ${PLURAL_BY_KIND[kind as PhilCitation['kind']] ?? `${singular} citations`}`;
}

/**
 * Group in first-appearance order, so the pill row follows the order Phil cited
 * things rather than an alphabetical order nobody asked for.
 */
export function groupCitationsByKind(
  citations: PhilSourceCitation[] | null | undefined,
  names: PhilCitationNameIndex | null = null,
): GroupedCitation[] {
  if (!Array.isArray(citations) || citations.length === 0) return [];

  const groups = new Map<string, { group: GroupedCitation; seed: GroupSeed; singular: string }>();
  for (const citation of citations) {
    const kind = citation.raw?.kind;
    if (!kind) continue;
    const seed = seedFor(citation, names);
    const existing = groups.get(seed.key);
    if (existing) {
      existing.group.count += 1;
      continue;
    }
    const area = citationArea(citation.raw);
    const weakMatch = citation.sourceClass === 'grounded_fallback';
    groups.set(seed.key, {
      seed,
      singular: SINGULAR_BY_KIND[kind] ?? citation.label,
      group: {
        kind,
        label: '',
        count: 1,
        lead: citation,
        navTarget: navTargetForCitation(citation.raw),
        area,
        // A weak match keeps its amber warning dot rather than an area colour.
        tone: area && !weakMatch ? accentForTab(area) : null,
      },
    });
  }

  return [...groups.values()].map(({ group, seed, singular }) => ({
    ...group,
    label: groupLabel(group.kind, seed, group.count, singular),
  }));
}
