/**
 * Body of Knowledge section model: pure composition of live typed sources
 * (Mission Ledger, programs, workspace grants, donation aggregates, team) plus
 * approved memories grouped by the existing facet classifier.
 *
 * PII guard: `BokFact` has no donor-identity fields by type construction. The
 * funding section receives only `DonationsSummary` aggregates and grant
 * pipeline counts; no donor rows are ever inputs to this module. Deterministic:
 * same input, same output, no clock reads.
 */
import type {
  Aspiration,
  DonationsSummary,
  Mission,
  Pillar,
  StructuredGrant,
  StructuredProgram,
} from '@api';
import type { EntityChip } from '@features/team';
import { MEMORY_FACETS, classifyMemoryFacet, type MemoryFacetId } from '../memories/memoryFacets';
import {
  memoryLearnedAt,
  resolveMemoryActorName,
  resolveMemoryChannel,
  resolveMemoryProvenance,
  sanitizeFactDisplayText,
} from '../memories/memoryProvenance';
import type { MemoryEntry, TeamMember } from '../types';
import { tenureLabel, tenureMonths } from './bokTenure';

export type BokSource = 'mission_ledger' | 'programs' | 'grants' | 'funding' | 'team' | 'memory';

export interface BokFact {
  label?: string;
  value: string;
  source: BokSource;
  /** Memory facts only: did the org provide this, or did Phil infer it? */
  provenance?: 'provided' | 'inferred' | null;
  /** Optional deep link to the produced entity. */
  chip?: EntityChip;
  /**
   * Memory facts only: the backing entry id + version. Present iff this fact
   * can be corrected or forgotten in place (typed-source facts carry neither,
   * because they are derived from records edited elsewhere).
   */
  memoryId?: string;
  entityVersion?: number | null;
  /**
   * Team facts only: the person's avatar. A colleague is a face, not a row, and
   * the URL was already in the payload through `profiles_public`.
   */
  imageUrl?: string | null;
  /** Memory facts only: who updated this fact last and on which channel. */
  updatedByName?: string | null;
  channelLabel?: string | null;
  updatedAt?: string | null;
}

export interface BokSection {
  id: MemoryFacetId | 'about';
  heading: string;
  blurb: string;
  facts: BokFact[];
}

export interface BokSectionsInput {
  mission: Mission | null;
  pillars: Pillar[];
  aspirations: Aspiration[];
  programs: StructuredProgram[];
  grants: StructuredGrant[];
  donations: DonationsSummary | null;
  team: TeamMember[];
  approvedEntries: MemoryEntry[];
}

const APPROVED_STATUSES = new Set(['approved', 'active']);

function formatUsd(value: number): string {
  return `$${Math.round(value).toLocaleString('en-US')}`;
}

function missionFacts(mission: Mission | null): BokFact[] {
  if (!mission) return [];
  const facts: BokFact[] = [];
  if (mission.mission_statement) {
    facts.push({ label: 'Mission', value: mission.mission_statement, source: 'mission_ledger' });
  }
  if (mission.vision_statement) {
    facts.push({ label: 'Vision', value: mission.vision_statement, source: 'mission_ledger' });
  }
  if (mission.problem_statement) {
    facts.push({
      label: 'Problem we address',
      value: mission.problem_statement,
      source: 'mission_ledger',
    });
  }
  if (mission.geographic_scope) {
    facts.push({
      label: 'Where we work',
      value: mission.geographic_scope,
      source: 'mission_ledger',
    });
  }
  return facts;
}

function pillarFacts(pillars: Pillar[]): BokFact[] {
  return pillars
    .filter((pillar) => !pillar.deleted_at && !pillar.archived_at)
    .map((pillar) => ({
      label: `Pillar: ${pillar.name}`,
      value: pillar.description || pillar.name,
      source: 'mission_ledger' as const,
    }));
}

function aspirationFacts(aspirations: Aspiration[]): BokFact[] {
  return aspirations
    .filter((aspiration) => !aspiration.deleted_at && !aspiration.retired_at)
    .map((aspiration) => ({
      label: `Aspiration: ${aspiration.title}`,
      value: aspiration.metric
        ? `${aspiration.description || aspiration.title} (measured by ${aspiration.metric})`
        : aspiration.description || aspiration.title,
      source: 'mission_ledger' as const,
    }));
}

function programFacts(programs: StructuredProgram[]): BokFact[] {
  return programs.map((program) => {
    const parts: string[] = [];
    if (program.status) parts.push(program.status);
    if (program.focusArea) parts.push(program.focusArea);
    if (typeof program.beneficiariesServed === 'number' && program.beneficiariesServed > 0) {
      parts.push(`${program.beneficiariesServed.toLocaleString('en-US')} people served`);
    }
    return {
      label: program.name,
      value: parts.length ? parts.join(', ') : 'Program on record',
      source: 'programs' as const,
      chip: { kind: 'program' as const, id: program.id, label: program.name },
    };
  });
}

/** Aggregates only: totals, counts, and grant pipeline counts. Never donor identity. */
function fundingFacts(donations: DonationsSummary | null, grants: StructuredGrant[]): BokFact[] {
  const facts: BokFact[] = [];
  if (donations && donations.completedCount > 0) {
    facts.push({
      label: 'Donations received',
      value: `${donations.completedCount.toLocaleString('en-US')} gifts totaling ${formatUsd(
        donations.completedSum,
      )}${donations.mixedCurrency ? ' (mixed currencies, approximate)' : ''}`,
      source: 'funding',
    });
    if (donations.last90dCount > 0) {
      facts.push({
        label: 'Last 90 days',
        value: `${donations.last90dCount.toLocaleString('en-US')} gifts totaling ${formatUsd(
          donations.last90dSum,
        )}`,
        source: 'funding',
      });
    }
  }
  if (grants.length > 0) {
    const drafts = grants.filter((grant) => grant.status === 'draft').length;
    const awarded = grants.filter((grant) => grant.status === 'awarded').length;
    const open = grants.length - drafts - awarded;
    const segments = [
      open > 0 ? `${open} open` : null,
      drafts > 0 ? `${drafts} drafted` : null,
      awarded > 0 ? `${awarded} awarded` : null,
    ].filter((segment): segment is string => segment !== null);
    facts.push({
      label: 'Grant pipeline',
      value: `${grants.length} application${grants.length === 1 ? '' : 's'} on record${
        segments.length ? ` (${segments.join(', ')})` : ''
      }`,
      source: 'grants',
    });
  }
  return facts;
}

/**
 * The people, as a person would describe them.
 *
 * This projected `name: role` and nothing else, so Phil's whole account of an
 * organization's staff was "Michael Flood: admin" repeated thirty-seven times.
 * Every richer column was already in the payload (the fetch is
 * `select('*, profiles:profiles_public(*)')`); the projection simply dropped
 * them. What Phil needs to speak about a colleague is what a new hire would ask:
 * what they do, how long they have been here, who they work with, and anything
 * they said about themselves.
 *
 * `role` is deliberately NOT the headline any more. admin/staff is a permission
 * level, not a position, and leading with it told Phil that a Program Director
 * and a bookkeeper were the same thing.
 */
function teamFacts(team: TeamMember[], now: Date): BokFact[] {
  const active = team.filter((m) => m.status !== 'inactive' && m.status !== 'removed');
  if (active.length === 0) return [];

  const nameById = new Map<string, string>();
  for (const member of active) {
    const name = member.full_name || member.profiles?.full_name;
    if (member.id && name) nameById.set(member.id, name);
  }

  const facts: BokFact[] = [
    {
      label: 'Team',
      value: `${active.length} person${active.length === 1 ? '' : 's'} on the workspace`,
      source: 'team',
    },
  ];

  for (const member of active) {
    const name = member.full_name || member.profiles?.full_name;
    if (!name) continue;

    // Position first, permission level only as a fallback: "admin" describes
    // what they can click, not what they do here.
    const position = member.job_title?.trim() || member.role?.replace(/_/g, ' ') || 'team member';
    const parts = [position];

    if (member.department?.trim()) parts.push(`in ${member.department.trim()}`);

    const months = tenureMonths(member.joined_at, now);
    if (months !== null) parts.push(`here ${tenureLabel(months)}`);

    const managerId = member.reports_to_team_member_id;
    const manager = managerId ? nameById.get(managerId) : undefined;
    if (manager && manager !== name) parts.push(`works with ${manager}`);

    const reports = active
      .filter((m) => m.reports_to_team_member_id === member.id)
      .map((m) => m.full_name || m.profiles?.full_name)
      .filter((n): n is string => Boolean(n));
    if (reports.length > 0) {
      parts.push(
        reports.length <= 2
          ? `${reports.join(' and ')} report${reports.length === 1 ? 's' : ''} to them`
          : `${reports.length} people report to them`,
      );
    }

    // Their own words go last and whole. Phil quoting a bio back is the point.
    const bio = member.bio?.trim();
    const value = bio ? `${parts.join(', ')}. ${bio}` : `${parts.join(', ')}.`;

    facts.push({
      label: name,
      value,
      source: 'team',
      imageUrl: member.profiles?.avatar_url ?? null,
    });
  }
  return facts;
}

function memoryFact(entry: MemoryEntry, team: readonly TeamMember[]): BokFact | null {
  const content = sanitizeFactDisplayText(entry.content);
  if (!content) return null;
  const provenance = resolveMemoryProvenance(entry);
  const { channel, label: channelLabel } = resolveMemoryChannel(entry);
  const updatedByName = resolveMemoryActorName(entry, team);
  const updatedAt = memoryLearnedAt(entry);
  return {
    value: content,
    source: 'memory',
    provenance: provenance === 'unknown' ? null : provenance,
    memoryId: entry.id,
    entityVersion: entry.entity_version ?? null,
    ...(updatedByName ? { updatedByName } : {}),
    ...(channel !== 'unknown' ? { channelLabel } : {}),
    ...(updatedAt ? { updatedAt } : {}),
  };
}

/**
 * Compose the full section model in canonical facet order. Every canonical
 * facet is present (possibly with zero facts) so the view can render honest
 * per-section empty states; exports omit empty sections.
 */
export function buildBokSections(input: BokSectionsInput): BokSection[] {
  const memoryByFacet = new Map<MemoryFacetId, BokFact[]>();
  for (const entry of input.approvedEntries) {
    if (!APPROVED_STATUSES.has(entry.status || '')) continue;
    const fact = memoryFact(entry, input.team);
    if (!fact) continue;
    const facet = classifyMemoryFacet(entry);
    const bucket = memoryByFacet.get(facet);
    if (bucket) bucket.push(fact);
    else memoryByFacet.set(facet, [fact]);
  }

  const liveByFacet: Partial<Record<MemoryFacetId, BokFact[]>> = {
    identity: [...missionFacts(input.mission), ...pillarFacts(input.pillars)],
    programs: programFacts(input.programs),
    funding: fundingFacts(input.donations, input.grants),
    people: teamFacts(input.team, new Date()),
    impact: aspirationFacts(input.aspirations),
  };

  return MEMORY_FACETS.map((facet) => ({
    id: facet.id,
    heading: facet.label,
    blurb: facet.blurb,
    facts: [...(liveByFacet[facet.id] ?? []), ...(memoryByFacet.get(facet.id) ?? [])],
  }));
}
