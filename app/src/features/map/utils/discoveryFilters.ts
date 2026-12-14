import { detectCategory } from '@utils/categoryClassifier';
import type { DiscoveryNonprofit } from '../types';
import { getCategoryEntry } from './categoryCatalog';

/** Sidebar "Explore By Type" values (excluding `all`). */
export const DISCOVERY_ORG_TYPE_FILTERS = [
  'University',
  'Medical',
  'Religious Center',
  'Foundation',
  'Hospital',
] as const;

export type DiscoveryOrgTypeFilter = (typeof DISCOVERY_ORG_TYPE_FILTERS)[number];

const NTEE_CAUSE_BY_PREFIX: Record<string, string> = {
  A: 'Arts & Culture',
  B: 'Education',
  C: 'Environment',
  D: 'Animal Welfare',
  E: 'Health & Wellness',
  F: 'Health & Wellness',
  G: 'Health & Wellness',
  H: 'Health & Wellness',
  I: 'Civil Rights',
  J: 'Economic Empowerment',
  K: 'Community Services',
  L: 'Community Services',
  M: 'Community Services',
  N: 'Community Engagement',
  O: 'Education',
  P: 'Community Services',
  Q: 'International',
  R: 'Civil Rights',
  S: 'Community Engagement',
  X: 'Religion',
};

function splitCategoryParts(category: string | null | undefined): string[] {
  return (category ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}

function categoryFromNteeCode(nteeCode: string | null | undefined): string | null {
  const code = (nteeCode ?? '').trim().toUpperCase();
  if (!code) return null;
  const prefix = code.charAt(0);
  return NTEE_CAUSE_BY_PREFIX[prefix] ?? null;
}

function resolveCategoryToken(token: string): string | null {
  return getCategoryEntry(token)?.id ?? null;
}

/** All catalog cause ids that apply to this org (supports multi-value `category`). */
export function getDiscoveryCategoryIdsForOrg(nonprofit: DiscoveryNonprofit): string[] {
  const ids = new Set<string>();

  for (const part of splitCategoryParts(nonprofit.category)) {
    const resolved = resolveCategoryToken(part);
    if (resolved) ids.add(resolved);
  }

  if (ids.size === 0) {
    const fromNtee = categoryFromNteeCode(nonprofit.ntee_code);
    if (fromNtee) ids.add(fromNtee);
  }

  if (ids.size === 0) {
    const detected = detectCategory(nonprofit.name ?? '', nonprofit.description ?? '');
    const resolved = resolveCategoryToken(detected) ?? detected;
    ids.add(resolved);
  }

  return [...ids];
}

/** Primary cause id for display chips and default sorting. */
export function resolveDiscoveryCategoryId(nonprofit: DiscoveryNonprofit): string {
  const ids = getDiscoveryCategoryIdsForOrg(nonprofit);
  return ids[0] ?? 'Community Services';
}

export function matchesDiscoveryCategoryFilter(
  nonprofit: DiscoveryNonprofit,
  filterId: string,
): boolean {
  if (filterId === 'all') return true;
  return getDiscoveryCategoryIdsForOrg(nonprofit).includes(filterId);
}

function organizationTypeFromNtee(
  nteeCode: string | null | undefined,
): DiscoveryOrgTypeFilter | null {
  const code = (nteeCode ?? '').trim().toUpperCase();
  if (!code) return null;
  if (/^B4[0-9]/.test(code)) return 'University';
  if (/^E2[0-9]/.test(code)) return 'Hospital';
  if (/^E/.test(code)) return 'Medical';
  if (/^X/.test(code)) return 'Religious Center';
  if (/^T/.test(code)) return 'Foundation';
  return null;
}

const UNIVERSITY_RE = /\b(university|college|collegiate)\b/;
const HOSPITAL_RE = /\b(hospital|medical center|health system)\b/;
const MEDICAL_RE = /\b(medical|clinic|healthcare|health care|physician|dental)\b/;
const RELIGIOUS_RE =
  /\b(religious|church|synagogue|mosque|temple|ministry|parish|diocese|chapel|faith)\b/;
const FOUNDATION_RE = /\b(foundation|grantmaking|endowment fund|private foundation)\b/;

function getOrgTypeHaystack(nonprofit: DiscoveryNonprofit): string {
  return [
    nonprofit.name,
    nonprofit.category,
    nonprofit.description,
    nonprofit.organization_type,
    nonprofit.tax_classification,
    nonprofit.ntee_code,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

export function getDiscoveryOrganizationType(nonprofit: DiscoveryNonprofit): string {
  const fromNtee = organizationTypeFromNtee(nonprofit.ntee_code);
  if (fromNtee) return fromNtee;

  const classification = [
    nonprofit.organization_type,
    nonprofit.tax_classification,
    nonprofit.subsection,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  const name = (nonprofit.name ?? '').toLowerCase();
  const haystack = `${classification} ${name} ${getOrgTypeHaystack(nonprofit)}`;

  if (UNIVERSITY_RE.test(haystack)) return 'University';
  if (HOSPITAL_RE.test(haystack)) return 'Hospital';
  if (MEDICAL_RE.test(haystack)) return 'Medical';
  if (RELIGIOUS_RE.test(haystack)) return 'Religious Center';
  if (FOUNDATION_RE.test(haystack)) return 'Foundation';
  return 'Nonprofit';
}

export function matchesDiscoveryTypeFilter(
  nonprofit: DiscoveryNonprofit,
  filterType: string,
): boolean {
  if (filterType === 'all') return true;
  return getDiscoveryOrganizationType(nonprofit) === filterType;
}
