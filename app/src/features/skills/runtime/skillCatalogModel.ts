/**
 * @module features/skills/runtime/skillCatalogModel
 *
 * Pure (UI-free) helpers that turn the generated capability catalog into the
 * workspace skill list the palette renders: scope/plan filtering, risk
 * derivation, domain grouping, and client-side search. No React, no I/O, so it
 * is unit-tested directly.
 */
import type { PhilManifestCapability } from '@features/phil';
import type { SkillAudience, SkillEntry, SkillGroup, SkillRisk } from '../types';

/** Display labels for known capability domains (palette group headers). */
const DOMAIN_LABELS: Record<string, string> = {
  programs: 'Programs',
  finance: 'Finances',
  donors: 'Development',
  grants: 'Grants',
  campaigns: 'Campaigns',
  events: 'Events',
  team: 'Team',
  strategy: 'Strategy',
  discovery: 'Discovery',
  general: 'General',
};

/** Stable display order for domain groups; unknown domains sort last, alpha. */
const DOMAIN_ORDER: readonly string[] = [
  'programs',
  'finance',
  'donors',
  'grants',
  'campaigns',
  'events',
  'discovery',
  'team',
  'strategy',
  'general',
];

/** Human label for a domain key (falls back to a title-cased key). */
export function domainLabel(domain: string): string {
  if (DOMAIN_LABELS[domain]) return DOMAIN_LABELS[domain];
  return domain.charAt(0).toUpperCase() + domain.slice(1);
}

/** Risk class for a capability: reads are read-only, writes commit on approve. */
export function riskForCapability(cap: PhilManifestCapability): SkillRisk {
  if (cap.access === 'read') return 'read_only';
  // Writes that draft through an assistantActions action commit on approval;
  // writes without an action are routed to Phil and confirmed there (draft).
  return cap.actionName ? 'commits_on_approve' : 'draft';
}

/** Convert a manifest capability into a render-ready skill entry. */
export function toSkillEntry(cap: PhilManifestCapability): SkillEntry {
  return {
    name: cap.name,
    label: cap.label,
    description: cap.description,
    details: cap.details,
    domain: cap.domain,
    access: cap.access,
    risk: riskForCapability(cap),
    inputs: cap.inputs,
    actionName: cap.actionName,
    searchText: `${cap.label} ${cap.description} ${cap.domain} ${cap.name}`.toLowerCase(),
  };
}

/** Pro-tier ($250/mo) reporting and Donor Intelligence capabilities (D-2026-12-14b). */
export const PRO_WORKFLOW_CAPABILITIES: ReadonlySet<string> = new Set([
  'get_board_money_pack',
  'get_compliance_posture',
  'list_donor_call_list',
  'list_lapsed_donors',
]);

/**
 * Filter the catalog to the workspace command surface for this audience:
 *   - scope must be `workspace` (public + staff scopes are excluded here)
 *   - the plan tier must meet any `minimumPlan` precondition (or Pro workflow gate)
 * Returns render-ready skill entries (unsorted).
 */
export function selectWorkspaceSkills(
  catalog: readonly PhilManifestCapability[],
  audience: SkillAudience,
): SkillEntry[] {
  return catalog
    .filter((cap) => cap.scope === 'workspace')
    .filter((cap) => {
      const requiredPlan =
        cap.minimumPlan ?? (PRO_WORKFLOW_CAPABILITIES.has(cap.name) ? 'pro' : null);
      return !requiredPlan || audience.meetsTierRequirement(requiredPlan);
    })
    .map(toSkillEntry);
}

/** Case-insensitive substring match over a skill's search text. */
export function skillMatchesQuery(skill: SkillEntry, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return q.split(/\s+/).every((token) => skill.searchText.includes(token));
}

/** Group skills by domain in the canonical display order. */
export function groupSkillsByDomain(skills: SkillEntry[]): SkillGroup[] {
  const byDomain = new Map<string, SkillEntry[]>();
  for (const skill of skills) {
    const bucket = byDomain.get(skill.domain);
    if (bucket) bucket.push(skill);
    else byDomain.set(skill.domain, [skill]);
  }

  const orderIndex = (domain: string): number => {
    const idx = DOMAIN_ORDER.indexOf(domain);
    return idx === -1 ? DOMAIN_ORDER.length : idx;
  };

  return [...byDomain.entries()]
    .map(([domain, domainSkills]) => ({
      domain,
      label: domainLabel(domain),
      skills: [...domainSkills].sort((a, b) => a.label.localeCompare(b.label)),
    }))
    .sort((a, b) => {
      const delta = orderIndex(a.domain) - orderIndex(b.domain);
      return delta !== 0 ? delta : a.label.localeCompare(b.label);
    });
}

/**
 * Build the filtered, grouped view for the palette plus the flattened visible
 * order (used for arrow-key navigation across group boundaries).
 */
export function buildPaletteModel(
  catalog: readonly PhilManifestCapability[],
  audience: SkillAudience,
  query: string,
): { groups: SkillGroup[]; flat: SkillEntry[] } {
  const matched = selectWorkspaceSkills(catalog, audience).filter((skill) =>
    skillMatchesQuery(skill, query),
  );
  const groups = groupSkillsByDomain(matched);
  const flat = groups.flatMap((group) => group.skills);
  return { groups, flat };
}
