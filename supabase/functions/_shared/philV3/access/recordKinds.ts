/**
 * Which kind of record each Phil read belongs to, so the record access rule in
 * packages/access can be applied at every door: the registry capabilities, the
 * routed and specialist skills, the specialist tools, the gated tables, and the
 * Trail events in "since you were last here". Pure. No em dashes.
 *
 * All classification tables derive from `RECORD_KIND_ONTOLOGY` so adding a
 * domain, table, skill, specialist tool, capability override, or trail prefix
 * updates one place. Registry capabilities are classified by the `domain` each
 * one already declares (finance, donors), plus the named exceptions below.
 *
 * Kinds this rule does not narrow (programs, grants, mission, the team roster,
 * compliance, which has its own admins-only gate) return null.
 */

import {
  canSeeKind,
  RECORD_KIND_LABEL,
  type RecordAccess,
  type RecordKind,
} from '../../../../../packages/access/mod.ts';

import { CAPABILITY_CATALOG } from '../../world-model/registry/catalog.ts';
import { PLATFORM_ENTITIES } from '../../platform/entityRegistry.ts';
import type { ContextSection } from '../context/compiler.ts';
import {
  isToolAllowedForRelationship,
  relationshipRefusalSentence,
  type RelationshipToolContext,
} from '../toolPacks/relationshipToolGate.ts';

export { canSeeKind, type RecordAccess, type RecordKind };

export type RelationshipAwareRecordAccess = RecordAccess & RelationshipToolContext;

export interface RecordKindOntologyEntry {
  readonly domains: readonly string[];
  readonly tables: readonly string[];
  readonly skills: readonly string[];
  readonly specialistTools: readonly string[];
  readonly capabilityNames: readonly string[];
  readonly trailPrefixes: readonly string[];
}

function uniqueStrings(items: readonly string[]): readonly string[] {
  return Object.freeze([...new Set(items)]);
}

function entityDomainsForKind(kind: RecordKind): readonly string[] {
  return uniqueStrings(
    PLATFORM_ENTITIES.filter((e) => e.recordKind === kind && e.capabilityDomain !== null).map(
      (e) => e.capabilityDomain as string,
    ),
  );
}

function entityTablesForKind(kind: RecordKind, extraTables: readonly string[]): readonly string[] {
  return uniqueStrings([
    ...PLATFORM_ENTITIES.filter((e) => e.recordKind === kind).map((e) => e.table),
    ...extraTables,
  ]);
}

function entityTrailPrefixesForKind(
  kind: RecordKind,
  extraPrefixes: readonly string[] = [],
): readonly string[] {
  return uniqueStrings([
    ...PLATFORM_ENTITIES.filter((e) => e.recordKind === kind).flatMap((e) => e.trailPrefixes),
    ...extraPrefixes,
  ]);
}

/**
 * Single declarative ontology table mapping each gated RecordKind to its
 * capability domains, database tables, skill contracts, specialist tools,
 * capability overrides, and trail event prefixes, seeded from PLATFORM_ENTITIES.
 */
export const RECORD_KIND_ONTOLOGY: Readonly<Record<RecordKind, RecordKindOntologyEntry>> =
  Object.freeze({
    finance: {
      domains: entityDomainsForKind('finance'),
      tables: entityTablesForKind('finance', [
        'nonprofit_funds',
        'budgets',
        'payroll_allocations',
        'vendor_invoices',
      ]),
      skills: [
        'finance_health',
        'functional_expense',
        'grant_spend',
        'finance_coding_queue',
        'payroll_split',
        'expense_categorize',
        'transaction_match',
        'grant_budget',
      ],
      specialistTools: [
        'get_finance_health',
        'get_functional_expense_split',
        'get_grant_spend',
        'list_uncoded_transactions',
        'stage_expense_category',
      ],
      capabilityNames: [],
      trailPrefixes: entityTrailPrefixesForKind('finance'),
    },
    donors: {
      domains: entityDomainsForKind('donors'),
      tables: entityTablesForKind('donors', ['crm_contacts', 'pledges']),
      skills: ['donor_brief', 'stewardship_draft'],
      specialistTools: [],
      capabilityNames: [],
      trailPrefixes: entityTrailPrefixesForKind('donors'),
    },
    volunteers: {
      domains: entityDomainsForKind('volunteers'),
      tables: entityTablesForKind('volunteers', ['volunteer_people', 'volunteer_shifts']),
      skills: [],
      specialistTools: [],
      capabilityNames: ['list_volunteers'],
      trailPrefixes: entityTrailPrefixesForKind('volunteers', ['volunteer']),
    },
  });

const ONTOLOGY_ENTRIES = Object.entries(RECORD_KIND_ONTOLOGY) as ReadonlyArray<
  readonly [RecordKind, RecordKindOntologyEntry]
>;

function projectKindLookup(
  pick: (entry: RecordKindOntologyEntry) => readonly string[],
): Readonly<Record<string, RecordKind>> {
  const out: Record<string, RecordKind> = {};
  for (const [kind, entry] of ONTOLOGY_ENTRIES) {
    for (const key of pick(entry)) {
      out[key] = kind;
    }
  }
  return Object.freeze(out);
}

const DOMAIN_BY_NAME: ReadonlyMap<string, string> = new Map(
  CAPABILITY_CATALOG.map((c) => [c.name, c.domain]),
);

const DOMAIN_KIND: Readonly<Record<string, RecordKind>> = projectKindLookup((e) => e.domains);

const TABLE_RECORD_KIND: Readonly<Record<string, RecordKind>> = projectKindLookup((e) => e.tables);

/** Registry capabilities whose domain does not say it. */
const CAPABILITY_OVERRIDES: Readonly<Record<string, RecordKind | null>> = Object.freeze({
  ...projectKindLookup((e) => e.capabilityNames),
  // Connection state, not finance records: it is what lets Phil say "that
  // source is not connected" instead of "you have no data".
  get_integration_status: null,
});

/** Routed and specialist skills, by contract name. */
export const SKILL_RECORD_KIND: Readonly<Record<string, RecordKind>> = projectKindLookup(
  (e) => e.skills,
);

/** Tools that are not registry capabilities (the assist specialist tools). */
const TOOL_RECORD_KIND: Readonly<Record<string, RecordKind>> = projectKindLookup(
  (e) => e.specialistTools,
);

export function kindForTableName(table: string): RecordKind | null {
  const key = table.trim().toLowerCase();
  if (key.length === 0 || !Object.prototype.hasOwnProperty.call(TABLE_RECORD_KIND, key)) {
    return null;
  }
  return TABLE_RECORD_KIND[key];
}

export function kindForCapability(cap: { name: string; domain?: string }): RecordKind | null {
  if (Object.prototype.hasOwnProperty.call(CAPABILITY_OVERRIDES, cap.name)) {
    return CAPABILITY_OVERRIDES[cap.name];
  }
  return (cap.domain && DOMAIN_KIND[cap.domain]) || null;
}

export function kindForSkill(name: string): RecordKind | null {
  return SKILL_RECORD_KIND[name] ?? null;
}

/** The kind of an offered tool or capability, by name. */
export function kindForToolName(name: string): RecordKind | null {
  if (name in TOOL_RECORD_KIND) return TOOL_RECORD_KIND[name];
  if (name in SKILL_RECORD_KIND) return SKILL_RECORD_KIND[name];
  return kindForCapability({ name, domain: DOMAIN_BY_NAME.get(name) });
}

/** A tool is offered only when every name it answers to is visible to this person. */
export function toolOffered(
  access: RelationshipAwareRecordAccess,
  names: readonly string[],
): boolean {
  return names.every(
    (n) => visible(access, kindForToolName(n)) && isToolAllowedForRelationship(n, access),
  );
}

const TRAIL_PREFIX_KIND: ReadonlyArray<readonly [RegExp, RecordKind]> = ONTOLOGY_ENTRIES.map(
  ([kind, entry]) => [new RegExp(`^(${entry.trailPrefixes.join('|')})\\.`), kind] as const,
);

export function kindForTrailEvent(eventType: string): RecordKind | null {
  for (const [re, kind] of TRAIL_PREFIX_KIND) if (re.test(eventType)) return kind;
  return null;
}

/** True when this person may see records of the given kind (null kinds are open). */
export function visible(access: RecordAccess, kind: RecordKind | null): boolean {
  return kind === null || canSeeKind(access, kind);
}

/** The one refusal sentence for a kind. Names the area, never whether records exist. */
export function noAccessSentence(kind: RecordKind): string {
  return (
    `You don't have access to ${RECORD_KIND_LABEL[kind]} in this workspace. ` +
    'An admin can grant it in Team settings.'
  );
}

/** The registry guard for one person (CapabilityContext.recordGuard). */
export function recordGuardFor(
  access: RelationshipAwareRecordAccess,
): (cap: { name: string; domain?: string }) => string | null {
  return (cap) => {
    const kind = kindForCapability(cap);
    if (kind && !canSeeKind(access, kind)) return noAccessSentence(kind);
    if (!isToolAllowedForRelationship(cap.name, access)) {
      return relationshipRefusalSentence(cap.name, access);
    }
    return null;
  };
}

/**
 * The lines Phil reads about this person's bounds, when any kind is denied.
 * Empty when nothing is denied, so a leader's turn is unchanged. Product
 * policy, not general knowledge: the honest-state rules are ours.
 */
export function accessScopeLines(access: RecordAccess): string[] {
  if (!access.denied.length) return [];
  const names = access.denied.map((k) => RECORD_KIND_LABEL[k]).join(', ');
  return [
    `This person's seat does not include: ${names}.`,
    'If they ask about any of these, say plainly that they do not have access to that area in this workspace, and that an admin can grant it in Team settings.',
    'Never say there is no data for it, never guess, and never say whether any such records exist.',
  ];
}

/**
 * The bounds section for the context compiler: required, policy kind, the
 * asker's own. Absent (undefined) when nothing is denied, so a leader's turn
 * carries no new tokens.
 */
export function accessScopeSection(
  access: RecordAccess,
  nonprofitId: string,
  userId: string,
): ContextSection | undefined {
  const lines = accessScopeLines(access);
  if (!lines.length) return undefined;
  return {
    id: 'access-scope',
    kind: 'policy',
    required: true,
    content: lines.join('\n'),
    value: 0,
    orgId: nonprofitId,
    visibility: 'user',
    ownerUserId: userId,
  };
}
