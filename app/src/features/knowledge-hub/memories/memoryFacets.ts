/**
 * Organization-portrait facets: the buckets a nonprofit uses to describe ITSELF
 * (to a funder, on an about page), not Phil's internal memory taxonomy. The
 * console groups what Phil knows into these so the surface reads as "our
 * organization," not "the assistant's memory layers."
 *
 * `classifyMemoryFacet` is a pure heuristic over an entry's structured payload,
 * memory_type, and content. Deterministic and unit-tested; when the write path
 * later stamps an explicit facet we read that first.
 */
import type { LucideIcon } from 'lucide-react';
import {
  Building2,
  LayoutGrid,
  Users,
  HandCoins,
  HeartHandshake,
  Sparkles,
  MessageSquareHeart,
  StickyNote,
} from 'lucide-react';

import type { MemoryEntry } from '../types';

export type MemoryFacetId =
  'identity' | 'programs' | 'people' | 'funding' | 'community' | 'impact' | 'working' | 'other';

export interface MemoryFacetDef {
  id: MemoryFacetId;
  /** How an ED would name this part of their org. */
  label: string;
  /** One-line description shown under the section heading. */
  blurb: string;
  icon: LucideIcon;
}

/** Canonical order = the order a nonprofit tends to describe itself in. */
export const MEMORY_FACETS: readonly MemoryFacetDef[] = [
  {
    id: 'identity',
    label: 'Who we are',
    blurb: 'Mission, legal status, and the basics of your organization.',
    icon: Building2,
  },
  {
    id: 'programs',
    label: 'Programs',
    blurb: 'The programs and services you run.',
    icon: LayoutGrid,
  },
  {
    id: 'people',
    label: 'The people',
    blurb: 'Staff, board, and volunteers.',
    icon: Users,
  },
  {
    id: 'funding',
    label: 'Funders & money',
    blurb: 'Grants, donors, and budget.',
    icon: HandCoins,
  },
  {
    id: 'community',
    label: 'Who we serve',
    blurb: 'The communities and the area you serve.',
    icon: HeartHandshake,
  },
  {
    id: 'impact',
    label: 'Impact',
    blurb: 'Outcomes, numbers, and stories.',
    icon: Sparkles,
  },
  {
    id: 'working',
    label: 'Working with Phil',
    blurb: 'How you like Phil to help.',
    icon: MessageSquareHeart,
  },
  {
    id: 'other',
    label: 'Other notes',
    blurb: 'Everything else Phil has noted.',
    icon: StickyNote,
  },
] as const;

const FACET_IDS = new Set<string>(MEMORY_FACETS.map((f) => f.id));

function isFacetId(value: string): value is MemoryFacetId {
  return FACET_IDS.has(value);
}

/**
 * Keyword signatures per facet. Order of application is `SCAN_ORDER` below, so
 * more specific facets win ties over broad ones (e.g. "grant" -> funding before
 * a stray "community" mention).
 */
const KEYWORDS: Record<Exclude<MemoryFacetId, 'other'>, RegExp> = {
  funding:
    /\b(grant|grants|donor|donation|funder|foundation|budget|revenue|expense|fund(?:ing|s)?|gift|pledge|sponsor|endowment|fiscal|financ|dues|payroll)\b/i,
  programs:
    /\b(program|programme|service|initiative|offering|workshop|class|course|curriculum|clinic|shelter|pantry|tutoring|mentorship|camp|after[- ]?school)\b/i,
  people:
    /\b(staff|employee|teammate|board|trustee|director|executive|volunteer|hire|headcount|role|title|contact|ceo|cfo|coo|coordinator|manager|founder)\b/i,
  impact:
    /\b(impact|outcome|result|metric|kpi|served|reach(?:ed)?|success story|testimonial|milestone|graduat|placement|beneficiaries served)\b/i,
  community:
    /\b(serve|serving|beneficiar|client|community|neighborhood|neighbourhood|region|county|city|zip|district|demographic|population|families|youth|seniors|refugee|unhoused|homeless)\b/i,
  working:
    /\b(prefer|tone|voice|style|don'?t|always|never|remind|when i ask|format|call me|address me|avoid saying)\b/i,
  identity:
    /\b(mission|vision|ein|501\(?c\)?|tax[- ]exempt|legal|founded|founding|incorporat|headquarter|values|who we are|about us|dba|fiscal sponsor)\b/i,
};

const SCAN_ORDER: Array<Exclude<MemoryFacetId, 'other'>> = [
  'funding',
  'programs',
  'people',
  'impact',
  'community',
  'working',
  'identity',
];

function readHint(entry: MemoryEntry): string {
  const sp = entry.structured_payload || {};
  return [sp.field, sp.subject, sp.topic, sp.category, ...(Array.isArray(sp.tags) ? sp.tags : [])]
    .map((v) => (typeof v === 'string' ? v : ''))
    .join(' ')
    .toLowerCase();
}

/**
 * Assign a memory entry to the org facet it belongs to. Precedence:
 *   1. explicit `structured_payload.facet` (future write-path stamp)
 *   2. procedural / working memory_type -> "Working with Phil"
 *   3. keyword scan over content + structured hints (SCAN_ORDER)
 *   4. `org` memory_type -> "Who we are"
 *   5. fallback -> "Other notes"
 */
export function classifyMemoryFacet(entry: MemoryEntry): MemoryFacetId {
  const sp = entry.structured_payload || {};
  const explicit = String(sp.facet ?? '')
    .trim()
    .toLowerCase();
  if (explicit && isFacetId(explicit)) return explicit;

  const type = (entry.memory_type || '').toLowerCase();
  if (type === 'procedural' || type === 'working') return 'working';

  // Normalize underscores to spaces so field keys like `annual_budget` expose word boundaries.
  const haystack = `${entry.content || ''} ${readHint(entry)}`.replace(/_/g, ' ');
  for (const facet of SCAN_ORDER) {
    if (KEYWORDS[facet].test(haystack)) return facet;
  }

  if (type === 'org') return 'identity';
  return 'other';
}

export interface MemoryFacetGroup {
  def: MemoryFacetDef;
  entries: MemoryEntry[];
}

/**
 * Group entries into org facets in canonical order, dropping empty facets.
 * Order within a facet is preserved from the input (caller sorts upstream).
 */
export function groupEntriesByFacet(entries: MemoryEntry[]): MemoryFacetGroup[] {
  const byId = new Map<MemoryFacetId, MemoryEntry[]>();
  for (const entry of entries) {
    const facet = classifyMemoryFacet(entry);
    const bucket = byId.get(facet);
    if (bucket) bucket.push(entry);
    else byId.set(facet, [entry]);
  }
  return MEMORY_FACETS.map((def) => ({ def, entries: byId.get(def.id) ?? [] })).filter(
    (group) => group.entries.length > 0,
  );
}
