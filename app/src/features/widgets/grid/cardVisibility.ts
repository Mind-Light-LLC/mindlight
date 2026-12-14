/**
 * Who sees what on a card page (.claude/plans/workspace-card-grid/access.md, "See").
 * Every member can open every page. What differs is what each card shows them: all of
 * it, a summary (totals and counts, with no names, account detail or notes), or
 * nothing, in which case the card is not on their page. This is the rule a page draws
 * by. The server computes the summary and never sends a hidden number.
 */
import { evaluateCardAccessPolicy, type CardAccessPolicy } from './cardAccessPolicy.ts';
import type {
  CardCatalog,
  CardDefinition,
  CardGroup,
  CardLayout,
  LayoutItem,
} from './gridTypes.ts';

export type CardVisibility = 'full' | 'summary' | 'hidden';

/**
 * Author-configurable team audience for an installed custom card (`task_installs.viewer_scope`).
 * Intersects (`min`) with `groupVisibility`: it can narrow who sees a card, never widen access.
 */
export const VIEWER_SCOPES = [
  'all_allowed',
  'staff_and_up',
  'directors_and_up',
  'leadership_only',
] as const;
export type ViewerScope = (typeof VIEWER_SCOPES)[number];

export function isViewerScope(value: unknown): value is ViewerScope {
  return typeof value === 'string' && (VIEWER_SCOPES as readonly string[]).includes(value);
}

/**
 * Canonical workspace and operator role-to-tier ladder (0 = leadership, 6 = intern).
 * Missing, donor, or unrecognized roles resolve to 99 and fail closed.
 */
// prettier-ignore
export const CARD_ROLE_TIER: Readonly<Record<string, number>> = {
  founder: 0, owner: 0, executive_director: 0, board_chair: 0, platform_admin: 0,
  admin: 1, board_member: 1,
  director: 2, development_director: 2, program_director: 2, finance: 2, operations: 2, auditor: 2,
  manager: 3,
  case_manager: 4, program_coordinator: 4, coordinator: 4, field_worker: 4, staff: 4, member: 4,
  volunteer: 5, intern: 6,
};

/** Seats denied raw case and confidential client records even inside their own org. */
export const CASE_DENIED_ROLES = [
  'volunteer',
  'intern',
  'donor',
  'board_member',
  'board_chair',
  'auditor',
] as const;
const CASE_DENIED_SET = new Set<string>(CASE_DENIED_ROLES);
const CASE_CARD_KEY =
  /(?:^|[.-])cases?(?:[.-]|$)|case[-_]notes?|case[-_]referrals?|case[-_]messages?|confidential/i;

/** The person looking at a page. */
export interface CardViewer {
  /** Their role tier, from `getTeamRoleTier` or `resolveCardRoleTier`. Unknown is 99. */
  tier: number;
  /** Their role, for the cells access.md splits by role inside one tier. */
  role?: string | null;
  /** Optional operator capabilities held by this viewer (e.g. `disbursement.dual_approve`). */
  capabilities?: readonly string[] | null;
  /** True when the viewer holds assigned-case clearance for confidential household cards. */
  assignedCaseAccess?: boolean;
  /** Optional assigned household/case IDs when scoped to specific cases. */
  assignedCaseIds?: readonly string[] | null;
  /** True when operating in a compliance auditor seat (enforces read-only on auditor-gated cards). */
  isAuditor?: boolean;
}

/** Resolve a role string to its 0..6 tier, failing closed to 99 when missing or unknown. */
export function resolveCardRoleTier(role?: string | null): number {
  const key = (role ?? '').trim().toLowerCase();
  if (!key) return 99;
  return CARD_ROLE_TIER[key] ?? 99;
}

/** Build a `CardViewer` directly from a workspace role string. */
export function cardViewerForRole(role?: string | null): CardViewer {
  return { tier: resolveCardRoleTier(role), role: role ?? null };
}

function effectiveViewerTier(viewer: CardViewer): number {
  if (!Number.isInteger(viewer.tier) || viewer.tier < 0 || viewer.tier > 6) return 99;
  if (viewer.role !== undefined && cardViewerForRole(viewer.role).tier > 6) return 99;
  return viewer.tier;
}

/** Whether a custom card's `viewerScope` includes this viewer before dataset clearance runs. */
export function viewerScopeAllows(scope: ViewerScope, viewer: CardViewer): boolean {
  const tier = effectiveViewerTier(viewer);
  if (tier < 0 || tier > 6) return false;
  switch (scope) {
    case 'all_allowed':
      return true;
    case 'staff_and_up':
      return tier <= 4;
    case 'directors_and_up':
      return tier <= 2;
    case 'leadership_only':
      return tier === 0 || viewer.role?.trim().toLowerCase() === 'admin';
    default:
      return false;
  }
}

/** What a role sees where it differs from the rest of its tier: role, then card group. */
export type CardVisibilityOverrides = Readonly<
  Record<string, Partial<Record<CardGroup, CardVisibility>>>
>;

/**
 * access.md's table by role tier, from 0 (leadership) to 6 (interns). Where a tier
 * splits by role this holds what the others see, which is the lesser view.
 */
// prettier-ignore
export const CARD_BY_TIER: Record<CardGroup, readonly CardVisibility[]> = {
  'money-totals':         ['full', 'full',    'full',    'summary', 'summary', 'hidden',  'hidden'],
  'accounts-and-payroll': ['full', 'summary', 'summary', 'hidden',  'hidden',  'hidden',  'hidden'],
  'donor-detail':         ['full', 'summary', 'summary', 'summary', 'summary', 'hidden',  'hidden'],
  grants:                 ['full', 'full',    'full',    'full',    'full',    'summary', 'summary'],
  programs:               ['full', 'full',    'full',    'full',    'full',    'full',    'full'],
};

/**
 * The cells access.md splits by role: an admin, finance and the development director
 * see in full what the rest of their tier sees as a summary.
 */
export const ROLE_VISIBILITY_OVERRIDES: CardVisibilityOverrides = {
  admin: { 'accounts-and-payroll': 'full', 'donor-detail': 'full' },
  finance: { 'accounts-and-payroll': 'full' },
  development_director: { 'donor-detail': 'full' },
};

/**
 * What a card group shows a viewer: their tier's view, or their role's where the
 * overrides name one. A tier outside 0 to 6 or an explicit missing/unknown role sees
 * nothing, whatever the overrides say, so the model always fails closed.
 */
export function groupVisibility(
  group: CardGroup,
  viewer: CardViewer,
  overrides: CardVisibilityOverrides = ROLE_VISIBILITY_OVERRIDES,
): CardVisibility {
  const tier = effectiveViewerTier(viewer);
  const byTier = CARD_BY_TIER[group]?.[tier];
  if (!byTier) return 'hidden';
  const role = viewer.role?.trim().toLowerCase();
  return (role && overrides[role]?.[group]) || byTier;
}

/**
 * Volunteer, intern, donor, board, and missing/unknown seats never see raw case or
 * confidential client cards. Authorized staff, case managers, and org leaders do.
 */
export function caseRecordsHidden(viewer: CardViewer): boolean {
  const tier = effectiveViewerTier(viewer);
  if (tier < 0 || tier > 6) return true;
  const role = (viewer.role ?? '').trim().toLowerCase();
  if (!role || !(role in CARD_ROLE_TIER)) return true;
  return CASE_DENIED_SET.has(role);
}

/** Whether a card surfaces raw case or confidential client records. */
export function isCaseRecordCard(card: {
  readonly key?: string;
  readonly page?: string;
  readonly caseRecord?: boolean;
  readonly confidential?: boolean;
}): boolean {
  if (card.caseRecord === true || card.confidential === true) return true;
  if (card.page === 'cases') return true;
  return typeof card.key === 'string' && CASE_CARD_KEY.test(card.key);
}

/** What one card shows a viewer. With no summary face it has nothing to show at summary, so it is hidden. */
export function cardVisibility(
  card: Pick<CardDefinition, 'group' | 'hasSummaryFace'> & {
    readonly key?: string;
    readonly page?: string;
    readonly caseRecord?: boolean;
    readonly confidential?: boolean;
    readonly viewerScope?: ViewerScope | null;
    readonly accessPolicy?: CardAccessPolicy;
  },
  viewer: CardViewer,
  overrides?: CardVisibilityOverrides,
): CardVisibility {
  if (card.accessPolicy && !evaluateCardAccessPolicy(card.accessPolicy, viewer).allowed) {
    return 'hidden';
  }
  if (isCaseRecordCard(card) && caseRecordsHidden(viewer)) return 'hidden';
  if (card.viewerScope && !viewerScopeAllows(card.viewerScope, viewer)) return 'hidden';
  const seen = groupVisibility(card.group, viewer, overrides);
  return seen === 'summary' && !card.hasSummaryFace ? 'hidden' : seen;
}

/** True when `viewer` satisfies per-card RBAC, confidential-case, viewerScope, and group clearance to open `card`. */
export function canOpenCard(
  card: Parameters<typeof cardVisibility>[0],
  viewer: CardViewer,
  overrides?: CardVisibilityOverrides,
): boolean {
  return cardVisibility(card, viewer, overrides) !== 'hidden';
}

/**
 * Volunteers and interns see the programs cards for their own program only (the "Own
 * program" cell). That is which rows the server sends, not a lesser face, so the card
 * reads as full and the page passes this on to its read.
 */
export function ownProgramOnly(group: CardGroup, viewer: CardViewer): boolean {
  const tier = effectiveViewerTier(viewer);
  return group === 'programs' && (tier === 5 || tier === 6);
}

/** A card as one viewer is shown it. */
export interface ShownCard {
  item: LayoutItem;
  card: CardDefinition;
  visibility: Exclude<CardVisibility, 'hidden'>;
}

/**
 * The cards a viewer is shown, in page order. Hidden cards are dropped here and
 * nowhere else: the layout stays whole, because it is the organization's. A page that
 * merged or saved only the cards one person sees would take the rest off the page for
 * everyone (spec.md, "Storage": once a row is saved, the saved rows are the layout).
 */
export function shownCards(
  layout: CardLayout,
  catalog: CardCatalog,
  viewer: CardViewer,
  overrides?: CardVisibilityOverrides,
): ShownCard[] {
  return layout
    .filter((item) => !item.removed)
    .flatMap((item) => {
      const card = catalog.get(item.key);
      const visibility = card ? cardVisibility(card, viewer, overrides) : 'hidden';
      return card && visibility !== 'hidden' ? [{ item, card, visibility }] : [];
    });
}
