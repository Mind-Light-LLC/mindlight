import type {
  Aspiration,
  DonationsSummary,
  Mission,
  Pillar,
  StructuredGrant,
  StructuredProgram,
} from '@api';
import { MEMORY_FACETS, type MemoryFacetId } from '../memories/memoryFacets';
import type { MemoryEntry, TeamMember } from '../types';
import { attachEntityMemories } from './attachEntityMemories';
import type { BokEntity, BokEntityField, BokEntitySection } from './bokEntityTypes';
import type { BokSectionsInput } from './bokSections';
import { tenureLabel, tenureMonths } from './bokTenure';
export type { BokEntity, BokEntityField, BokEntityKind, BokEntitySection } from './bokEntityTypes';
function formatUsd(value: number): string {
  return `$${Math.round(value).toLocaleString('en-US')}`;
}
function pushField(fields: BokEntityField[], label: string, value: string | null | undefined) {
  const trimmed = value?.trim();
  if (trimmed) fields.push({ label, value: trimmed });
}

function identityEntities(mission: Mission | null, pillars: Pillar[]): BokEntity[] {
  const entities: BokEntity[] = [];
  if (mission?.mission_statement) {
    entities.push({
      id: 'identity:mission',
      kind: 'identity',
      title: 'Mission',
      subtitle: null,
      blurb: mission.mission_statement,
      imageUrl: null,
      fields: [{ label: 'Mission', value: mission.mission_statement }],
      source: 'mission_ledger',
      matchKey: null,
      memoryIds: [],
    });
  }
  if (mission?.vision_statement) {
    entities.push({
      id: 'identity:vision',
      kind: 'identity',
      title: 'Vision',
      subtitle: null,
      blurb: mission.vision_statement,
      imageUrl: null,
      fields: [{ label: 'Vision', value: mission.vision_statement }],
      source: 'mission_ledger',
      matchKey: null,
      memoryIds: [],
    });
  }
  if (mission?.problem_statement) {
    entities.push({
      id: 'identity:problem',
      kind: 'identity',
      title: 'Problem we address',
      subtitle: null,
      blurb: mission.problem_statement,
      imageUrl: null,
      fields: [{ label: 'Problem we address', value: mission.problem_statement }],
      source: 'mission_ledger',
      matchKey: null,
      memoryIds: [],
    });
  }
  if (mission?.geographic_scope) {
    entities.push({
      id: 'identity:place',
      kind: 'identity',
      title: 'Where we work',
      subtitle: null,
      blurb: mission.geographic_scope,
      imageUrl: null,
      fields: [{ label: 'Where we work', value: mission.geographic_scope }],
      source: 'mission_ledger',
      matchKey: mission.geographic_scope,
      memoryIds: [],
    });
  }
  for (const pillar of pillars) {
    if (pillar.deleted_at || pillar.archived_at) continue;
    entities.push({
      id: `identity:pillar:${pillar.name}`,
      kind: 'identity',
      title: pillar.name,
      subtitle: 'Pillar',
      blurb: pillar.description || pillar.name,
      imageUrl: null,
      fields: [
        { label: 'Pillar', value: pillar.name },
        ...(pillar.description ? [{ label: 'Description', value: pillar.description }] : []),
      ],
      source: 'mission_ledger',
      matchKey: pillar.name,
      memoryIds: [],
    });
  }
  return entities;
}

function programEntities(programs: StructuredProgram[]): BokEntity[] {
  return programs.map((program) => {
    const fields: BokEntityField[] = [];
    pushField(fields, 'Status', program.status);
    pushField(fields, 'Focus', program.focusArea);
    if (typeof program.beneficiariesServed === 'number' && program.beneficiariesServed > 0) {
      fields.push({
        label: 'People served',
        value: program.beneficiariesServed.toLocaleString('en-US'),
      });
    }
    if (typeof program.budget === 'number' && program.budget > 0) {
      fields.push({ label: 'Budget', value: formatUsd(program.budget) });
    }
    const blurbParts = fields.map((field) => field.value);
    return {
      id: `program:${program.id}`,
      kind: 'program' as const,
      title: program.name,
      subtitle: program.status || program.focusArea,
      blurb: blurbParts.length ? blurbParts.join(' · ') : 'Program on record',
      imageUrl: null,
      fields,
      source: 'programs' as const,
      matchKey: program.name,
      memoryIds: [],
    };
  });
}

function fundingEntities(
  donations: DonationsSummary | null,
  grants: StructuredGrant[],
): BokEntity[] {
  const entities: BokEntity[] = [];
  if (donations && donations.completedCount > 0) {
    const fields: BokEntityField[] = [
      {
        label: 'Gifts received',
        value: `${donations.completedCount.toLocaleString('en-US')} totaling ${formatUsd(
          donations.completedSum,
        )}${donations.mixedCurrency ? ' (mixed currencies, approximate)' : ''}`,
      },
    ];
    if (donations.last90dCount > 0) {
      fields.push({
        label: 'Last 90 days',
        value: `${donations.last90dCount.toLocaleString('en-US')} totaling ${formatUsd(
          donations.last90dSum,
        )}`,
      });
    }
    entities.push({
      id: 'funding:gifts',
      kind: 'funding',
      title: 'Gifts received',
      subtitle: `${donations.completedCount.toLocaleString('en-US')} on record`,
      blurb: fields[0]?.value ?? null,
      imageUrl: null,
      fields,
      source: 'funding',
      matchKey: null,
      memoryIds: [],
    });
  }
  for (const grant of grants) {
    const funderName = grant.funderName?.trim() || null;
    const title = funderName || grant.grantName || grant.title || 'Grant on record';
    const fields: BokEntityField[] = [];
    pushField(fields, 'Funder', funderName);
    pushField(fields, 'Grant', grant.grantName || grant.title);
    pushField(fields, 'Status', grant.status);
    if (typeof grant.amountRequested === 'number' && grant.amountRequested > 0) {
      fields.push({ label: 'Requested', value: formatUsd(grant.amountRequested) });
    }
    pushField(fields, 'Focus', grant.focusArea);
    entities.push({
      id: `grant:${grant.id}`,
      kind: 'grant',
      title,
      subtitle: grant.status,
      blurb: fields.find((field) => field.label === 'Requested')?.value ?? grant.status,
      imageUrl: null,
      fields,
      source: 'grants',
      matchKey: funderName && funderName.length >= 4 ? funderName : null,
      memoryIds: [],
    });
  }
  return entities;
}

function personEntities(team: TeamMember[], now: Date): BokEntity[] {
  const active = team.filter(
    (member) => member.status !== 'inactive' && member.status !== 'removed',
  );
  const nameById = new Map<string, string>();
  for (const member of active) {
    const name = member.full_name || member.profiles?.full_name;
    if (member.id && name) nameById.set(member.id, name);
  }
  const entities: BokEntity[] = [];
  for (const member of active) {
    const name = member.full_name || member.profiles?.full_name;
    if (!name) continue;
    const position = member.job_title?.trim() || member.role?.replace(/_/g, ' ') || 'team member';
    const fields: BokEntityField[] = [];
    pushField(fields, 'Position', position);
    pushField(fields, 'Department', member.department);
    const months = tenureMonths(member.joined_at, now);
    if (months !== null) pushField(fields, 'Here', tenureLabel(months));
    const manager = member.reports_to_team_member_id
      ? nameById.get(member.reports_to_team_member_id)
      : undefined;
    if (manager && manager !== name) pushField(fields, 'Works with', manager);
    const reports = active
      .filter((candidate) => candidate.reports_to_team_member_id === member.id)
      .map((candidate) => candidate.full_name || candidate.profiles?.full_name)
      .filter((report): report is string => Boolean(report));
    if (reports.length > 0) {
      pushField(
        fields,
        'Reports',
        reports.length <= 2 ? reports.join(' and ') : `${reports.length} people`,
      );
    }
    pushField(fields, 'About them', member.bio);
    const here = fields.find((field) => field.label === 'Here')?.value;
    entities.push({
      id: `person:${member.id || name}`,
      kind: 'person',
      title: name,
      subtitle: member.department ? `${position} · ${member.department}` : position,
      blurb: member.bio?.trim() || (here ? `${position}, here ${here}` : position),
      imageUrl: member.profiles?.avatar_url ?? null,
      fields,
      source: 'team',
      matchKey: name,
      memoryIds: [],
    });
  }
  return entities;
}

function impactEntities(aspirations: Aspiration[]): BokEntity[] {
  return aspirations
    .filter((aspiration) => !aspiration.deleted_at && !aspiration.retired_at)
    .map((aspiration) => ({
      id: `impact:${aspiration.title}`,
      kind: 'impact' as const,
      title: aspiration.title,
      subtitle: aspiration.metric ? `Measured by ${aspiration.metric}` : 'Aspiration',
      blurb: aspiration.description || aspiration.title,
      imageUrl: null,
      fields: [
        { label: 'Aspiration', value: aspiration.title },
        ...(aspiration.description
          ? [{ label: 'Description', value: aspiration.description }]
          : []),
        ...(aspiration.metric ? [{ label: 'Measured by', value: aspiration.metric }] : []),
      ],
      source: 'mission_ledger' as const,
      matchKey: aspiration.title,
      memoryIds: [],
    }));
}

export function buildBokEntitySections(
  input: BokSectionsInput,
  now: Date = new Date(),
): BokEntitySection[] {
  const live: Partial<Record<MemoryFacetId, BokEntity[]>> = {
    identity: identityEntities(input.mission, input.pillars),
    programs: programEntities(input.programs),
    people: personEntities(input.team, now),
    funding: fundingEntities(input.donations, input.grants),
    impact: impactEntities(input.aspirations),
  };
  const sections: BokEntitySection[] = MEMORY_FACETS.map((facet) => ({
    id: facet.id,
    heading: facet.label,
    blurb: facet.blurb,
    entities: live[facet.id] ?? [],
  }));
  return attachEntityMemories(sections, input.approvedEntries as MemoryEntry[]);
}

export function findBokEntity(
  sections: readonly BokEntitySection[],
  id: string | null,
): BokEntity | null {
  if (!id) return null;
  for (const section of sections) {
    const found = section.entities.find((entity) => entity.id === id);
    if (found) return found;
  }
  return null;
}
