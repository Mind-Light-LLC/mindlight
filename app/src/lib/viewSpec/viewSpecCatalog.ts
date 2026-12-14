/**
 * View specification catalog and role-clearance preflight for Build with Phil
 * custom workspace cards.
 */
import type {
  WidgetTab,
  WidgetViewDataset,
  WidgetViewDetailLevel,
  WidgetViewField,
} from '../widgetDescriptorV1';

export { inferPromptViewIntent, type InferredViewIntent } from './viewSpecIntent';

export type ViewDataGroup =
  'money-totals' | 'accounts-and-payroll' | 'donor-detail' | 'grants' | 'programs';

export type ViewPageSlug = 'grants' | 'donors' | 'programs' | 'finances' | 'events';
export type ViewVisibility = 'full' | 'summary' | 'hidden';

export interface ViewViewer {
  tier: number;
  role?: string | null;
}

export type ViewVisibilityOverrides = Readonly<
  Record<string, Partial<Record<ViewDataGroup, ViewVisibility>>>
>;

const VIS_CODE: Readonly<Record<string, ViewVisibility>> = {
  f: 'full',
  s: 'summary',
  h: 'hidden',
};

const GROUP_TIER_MASK: Record<ViewDataGroup, string> = {
  'money-totals': 'fffsshh',
  'accounts-and-payroll': 'fsshhhh',
  'donor-detail': 'fsssshh',
  grants: 'fffffss',
  programs: 'fffffff',
};

const DEFAULT_ROLE_OVERRIDES: ViewVisibilityOverrides = {
  admin: { 'accounts-and-payroll': 'full', 'donor-detail': 'full' },
  finance: { 'accounts-and-payroll': 'full' },
  development_director: { 'donor-detail': 'full' },
};

function resolveGroupVisibility(
  group: ViewDataGroup,
  viewer: ViewViewer,
  overrides: ViewVisibilityOverrides = DEFAULT_ROLE_OVERRIDES,
): ViewVisibility {
  const byTier = VIS_CODE[GROUP_TIER_MASK[group]?.[viewer.tier] ?? ''];
  if (!byTier) return 'hidden';
  const role = viewer.role?.toLowerCase();
  return (role && overrides[role]?.[group]) || byTier;
}

export interface ViewDatasetMeta {
  dataset: WidgetViewDataset;
  group: ViewDataGroup;
  homeTab: Extract<WidgetTab, 'grants' | 'donors' | 'programs' | 'financials' | 'events'>;
  page: ViewPageSlug;
  titleNoun: string;
  inlineNoun: string;
  shortRecordsLabel: string;
  groundedLabel: string;
  defaultMetric: WidgetViewField;
  defaultGroupBy: WidgetViewField;
  allowedFields: readonly WidgetViewField[];
}

type TabKind = ViewDatasetMeta['homeTab'];
type DatasetTuple = readonly [
  WidgetViewDataset,
  TabKind,
  string,
  string,
  WidgetViewField,
  WidgetViewField,
  readonly WidgetViewField[],
];

const TAB_DEFAULTS: Record<TabKind, readonly [ViewDataGroup, ViewPageSlug, string]> = {
  grants: ['grants', 'grants', 'Grants records'],
  donors: ['donor-detail', 'donors', 'Donors records'],
  programs: ['programs', 'programs', 'Programs records'],
  financials: ['money-totals', 'finances', 'Finance records'],
  // RSVP counts per event, never attendee names, so it clears like program records.
  events: ['programs', 'events', 'Events records'],
};

const DATASET_SPECS: readonly DatasetTuple[] = [
  [
    'grants_portfolio',
    'grants',
    'Grant portfolio',
    'Grant',
    'amount',
    'stage',
    ['amount', 'stage', 'status', 'funder_type', 'start_at', 'deadline_at'],
  ],
  [
    'grant_obligations',
    'grants',
    'Grant obligation',
    'Grant',
    'due_at',
    'status',
    ['due_at', 'deadline_at', 'start_at', 'status', 'stage', 'amount'],
  ],
  [
    'donations_ledger',
    'donors',
    'Donor giving',
    'Donor',
    'amount',
    'channel',
    ['amount', 'channel', 'tier', 'gift_at', 'status'],
  ],
  [
    'donor_stewardship',
    'donors',
    'Donor giving',
    'Donor',
    'amount',
    'tier',
    ['amount', 'tier', 'channel', 'gift_at', 'status'],
  ],
  [
    'programs_enrollment',
    'programs',
    'Program enrollment',
    'Program',
    'enrolled_count',
    'program_kind',
    ['enrolled_count', 'capacity_count', 'program_kind', 'status', 'month'],
  ],
  [
    'pantry_inventory',
    'programs',
    'Pantry inventory',
    'Program',
    'stock_ratio',
    'category',
    ['stock_ratio', 'category', 'status', 'month'],
  ],
  [
    'finance_cash_flow',
    'financials',
    'Financial cash-flow',
    'Financial',
    'net_amount',
    'month',
    ['net_amount', 'runway_months', 'month', 'category', 'amount'],
  ],
  [
    'payroll_and_accounts',
    'financials',
    'Payroll and account',
    'Payroll',
    'amount',
    'department',
    ['amount', 'department', 'month', 'category', 'status'],
  ],
  [
    'cases_caseload',
    'programs',
    'Case caseload',
    'Case',
    'enrolled_count',
    'status',
    ['enrolled_count', 'capacity_count', 'program_kind', 'status', 'stage', 'due_at', 'month'],
  ],
  [
    'eligibility_verifications',
    'financials',
    'Eligibility verification',
    'Verification',
    'amount',
    'tier',
    ['amount', 'tier', 'status', 'due_at', 'category', 'month'],
  ],
  [
    'proof_locked_disbursements',
    'financials',
    'Proof-locked disbursement',
    'Disbursement',
    'amount',
    'status',
    ['amount', 'status', 'stage', 'due_at', 'department', 'category', 'month'],
  ],
  [
    'audit_trail_receipts',
    'financials',
    'Audit trail receipt',
    'Audit',
    'amount',
    'status',
    ['amount', 'status', 'category', 'department', 'due_at', 'month'],
  ],
  [
    'event_rsvps',
    'events',
    'Event RSVP',
    'Event',
    'rsvp_count',
    'status',
    ['rsvp_count', 'capacity_count', 'rsvp_at', 'close_at', 'start_at', 'status'],
  ],
];

export const VIEW_DATASET_CATALOG = Object.fromEntries(
  DATASET_SPECS.map(
    ([dataset, homeTab, noun, shortPrefix, defaultMetric, defaultGroupBy, allowedFields]) => {
      const [tabGroup, page, groundedLabel] = TAB_DEFAULTS[homeTab];
      const titleNoun = `${noun} records`;
      return [
        dataset,
        {
          dataset,
          group:
            dataset === 'payroll_and_accounts' || dataset === 'proof_locked_disbursements'
              ? 'accounts-and-payroll'
              : tabGroup,
          homeTab,
          page,
          titleNoun,
          inlineNoun: titleNoun.toLowerCase(),
          shortRecordsLabel: `${shortPrefix} records`,
          groundedLabel,
          defaultMetric,
          defaultGroupBy,
          allowedFields,
        } satisfies ViewDatasetMeta,
      ];
    },
  ),
) as Readonly<Record<WidgetViewDataset, ViewDatasetMeta>>;

const LEADERSHIP_SHARE_ROLES = new Set(['owner', 'founder', 'executive_director', 'admin']);
const CASE_CREATION_DENIED_ROLES = new Set([
  'volunteer',
  'intern',
  'donor',
  'board_member',
  'board_chair',
  'auditor',
]);

export function formatViewerRoleLabel(role?: string | null): string {
  const cleaned = role?.trim();
  if (!cleaned || cleaned === 'none') return 'Team Member';
  return cleaned
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

export type ViewCreationClearanceDecision =
  | { allowed: true; visibility: Exclude<ViewVisibility, 'hidden'> }
  | {
      allowed: false;
      reason: 'no_access' | 'summary_only';
      visibility: 'hidden' | 'summary';
      title: string;
      detail: string;
    };

export function checkViewCreationClearance(
  request: { dataset: WidgetViewDataset; detailLevel: WidgetViewDetailLevel },
  viewer: ViewViewer,
  overrides?: ViewVisibilityOverrides,
): ViewCreationClearanceDecision {
  const entry = VIEW_DATASET_CATALOG[request.dataset];
  const roleKey = viewer.role?.trim().toLowerCase() ?? '';
  const roleLabel = formatViewerRoleLabel(viewer.role);

  if (
    request.dataset === 'cases_caseload' &&
    (viewer.tier < 0 ||
      viewer.tier > 6 ||
      !roleKey ||
      roleKey === 'none' ||
      CASE_CREATION_DENIED_ROLES.has(roleKey))
  ) {
    return {
      allowed: false,
      reason: 'no_access',
      visibility: 'hidden',
      title: `Can't create card: no access to ${entry.titleNoun}`,
      detail: `Your role (${roleLabel}) does not have permission to view confidential case caseload records, so Phil stopped before drafting this card. Ask an admin if your team needs a shared view.`,
    };
  }

  const visibility = resolveGroupVisibility(entry.group, viewer, overrides);

  if (visibility === 'hidden') {
    return {
      allowed: false,
      reason: 'no_access',
      visibility: 'hidden',
      title: `Can't create card: no access to ${entry.titleNoun}`,
      detail: `Your role (${roleLabel}) does not have permission to view ${entry.inlineNoun}, so Phil stopped before drafting this card. Ask an admin if your team needs a shared view.`,
    };
  }
  if (visibility === 'summary' && request.detailLevel === 'records') {
    return {
      allowed: false,
      reason: 'summary_only',
      visibility: 'summary',
      title: `Summary-only access on ${entry.shortRecordsLabel}`,
      detail: `As ${roleLabel}, your seat can view aggregate totals, not individual names, notes, or line-item detail. Try asking for monthly totals instead, or ask an admin for full access.`,
    };
  }
  return { allowed: true, visibility };
}

export type PublicShareClearanceDecision =
  | { allowed: true }
  | { allowed: false; reason: 'leadership_required'; title: string; detail: string };

export function checkPublicShareClearance(viewer: ViewViewer): PublicShareClearanceDecision {
  const role = viewer.role?.toLowerCase() ?? '';
  if (viewer.tier <= 1 && LEADERSHIP_SHARE_ROLES.has(role)) return { allowed: true };
  return {
    allowed: false,
    reason: 'leadership_required',
    title: 'Only leadership can share cards publicly',
    detail:
      'Your role cannot publish templates outside your organization. Ask an admin to approve public sharing.',
  };
}
