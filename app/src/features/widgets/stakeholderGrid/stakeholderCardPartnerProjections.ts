import type { StakeholderCardDefinition } from '@api';
import type {
  StakeholderCardResolvedData,
  StakeholderRoomLiveBundle,
} from './stakeholderCardProjections';

const usd = (cents: number): string => `$${Math.round(cents / 100).toLocaleString('en-US')}`;

export function derivePartnerOrStoreCardData(
  card: StakeholderCardDefinition,
  bundle: StakeholderRoomLiveBundle,
  nowIso: string,
): StakeholderCardResolvedData | null {
  const firstPass = bundle.passAllowances[0] ?? null;

  if (card.key === 'pass-balance' && firstPass) {
    return {
      isEmpty: false,
      headlineValue: usd(firstPass.remaining_cents),
      headlineUnit: firstPass.pass_status,
      subline: `${firstPass.program_label} (${firstPass.allowed_mcc_categories.join(', ')})`,
      provenanceBadge: 'Verified ledger',
      chart: {
        kind: 'allocation',
        items: [
          {
            label: firstPass.program_label,
            current: firstPass.remaining_cents,
            max: Math.max(1, firstPass.allowance_cents),
            formatted: `${usd(firstPass.remaining_cents)} of ${usd(firstPass.allowance_cents)}`,
          },
        ],
      },
      citation: {
        citationToken: `pass:${firstPass.id}`,
        tableName: 'beneficiary_pass_allowances',
        syncedAtIso: firstPass.updated_at,
        fields: [{ label: 'Program', value: firstPass.program_label }],
      },
      stagedShiftHold: null,
      activePassAllowance: firstPass,
    };
  }

  if (
    (card.key === 'connections' || card.key === 'stakeholder-partners') &&
    bundle.bilateralGrants.length > 0
  ) {
    return {
      isEmpty: false,
      headlineValue: String(bundle.bilateralGrants.length),
      headlineUnit: bundle.bilateralGrants.length === 1 ? 'active room' : 'active rooms',
      subline: bundle.bilateralGrants[0]?.relationshipKind.replace(/_/g, ' ') ?? 'Scoped grant',
      provenanceBadge: 'Partner stream',
      chart: {
        kind: 'sparkline',
        ariaLabel: 'Connected partner activity',
        points: bundle.bilateralGrants.map((_, i) => i + 1),
      },
      citation: {
        citationToken: `grant:${bundle.bilateralGrants[0]?.id ?? '1'}`,
        tableName: 'bilateral_workspace_grants',
        syncedAtIso: bundle.bilateralGrants[0]?.createdAt ?? nowIso,
        fields: [{ label: 'Active grants', value: String(bundle.bilateralGrants.length) }],
      },
      stagedShiftHold: null,
      activePassAllowance: null,
    };
  }

  if (card.key === 'people' && bundle.memberships.length > 0) {
    return {
      isEmpty: false,
      headlineValue: String(bundle.memberships.length),
      headlineUnit: bundle.memberships.length === 1 ? 'seat' : 'seats',
      subline: `Active role: ${bundle.memberships[0]?.roleTier ?? 'member'}`,
      provenanceBadge: 'Partner stream',
      chart: {
        kind: 'allocation',
        items: bundle.memberships.slice(0, 3).map((m) => ({
          label: m.principal?.displayName ?? m.title ?? m.roleTier,
          current: 1,
          max: 1,
          formatted: m.roleTier,
        })),
      },
      citation: {
        citationToken: `membership:${bundle.memberships[0]?.id ?? '1'}`,
        tableName: 'principal_memberships',
        syncedAtIso: bundle.memberships[0]?.createdAt ?? nowIso,
        fields: [{ label: 'Seats', value: String(bundle.memberships.length) }],
      },
      stagedShiftHold: null,
      activePassAllowance: null,
    };
  }

  if (
    card.key === 'custom-workspaces' &&
    (bundle.customWorkspaces.length > 0 || bundle.storeRows.length > 0)
  ) {
    const count =
      bundle.storeRows.length > 0 ? bundle.storeRows.length : bundle.customWorkspaces.length;
    return {
      isEmpty: false,
      headlineValue: String(count),
      headlineUnit: bundle.storeRows.length > 0 ? 'store rows' : 'workspaces',
      subline: bundle.customWorkspaces[0]?.provenanceSummary ?? 'Scope-isolated workspace store',
      provenanceBadge: 'Workspace record',
      chart: {
        kind: 'sparkline',
        ariaLabel: 'Workspace store growth',
        points: [1, Math.max(1, Math.ceil(count / 2)), count],
      },
      citation: {
        citationToken: `workspace:${bundle.customWorkspaces[0]?.id ?? 'store'}`,
        tableName: 'stakeholder_custom_workspaces',
        syncedAtIso: bundle.customWorkspaces[0]?.updatedAt ?? nowIso,
        fields: [{ label: 'Rows', value: String(count) }],
      },
      stagedShiftHold: null,
      activePassAllowance: null,
    };
  }

  if (card.key === 'rfp-list' && bundle.rfps.length > 0) {
    const pool = bundle.rfps.reduce((s, r) => s + r.total_pool_cents, 0);
    return {
      isEmpty: false,
      headlineValue: usd(pool),
      headlineUnit: `${bundle.rfps.length} open`,
      subline: bundle.rfps[0]?.title ?? 'Published grant calls',
      provenanceBadge: 'Verified ledger',
      chart: {
        kind: 'bars',
        ariaLabel: 'Grant call award pools',
        groups: bundle.rfps.slice(0, 4).map((r, idx) => ({
          label: r.program_area?.slice(0, 6) || `RFP ${idx + 1}`,
          primary: Math.max(1, Math.round(r.total_pool_cents / 100)),
          secondary: Math.max(1, Math.round(r.max_award_cents / 100)),
        })),
      },
      citation: {
        citationToken: `rfp:${bundle.rfps[0]?.id ?? '1'}`,
        tableName: 'foundation_grant_rfps',
        syncedAtIso: bundle.rfps[0]?.updated_at ?? nowIso,
        fields: [{ label: 'Total pool', value: usd(pool) }],
      },
      stagedShiftHold: null,
      activePassAllowance: null,
    };
  }

  if (
    (card.key === 'grantee-room' || card.key === 'board-financials') &&
    bundle.granteeProjection?.financial_summary
  ) {
    const fin = bundle.granteeProjection.financial_summary;
    const total = fin.restricted_funds_cents + fin.unrestricted_funds_cents;
    const shown = total > 0 ? total : Math.round((fin.annual_revenue ?? 0) * 100);
    return {
      isEmpty: false,
      headlineValue: usd(shown),
      headlineUnit: fin.fiscal_year ? `FY${fin.fiscal_year}` : 'reported',
      subline: `${fin.nonprofit_name} (${bundle.granteeProjection.assertions.length} assertions)`,
      provenanceBadge: 'Partner stream',
      chart: {
        kind: 'donut',
        ariaLabel: 'Restricted and unrestricted balance',
        slices: [
          {
            label: 'Unrestricted',
            value: Math.max(1, fin.unrestricted_funds_cents),
            displayValue: usd(fin.unrestricted_funds_cents),
          },
          {
            label: 'Restricted',
            value: fin.restricted_funds_cents,
            displayValue: usd(fin.restricted_funds_cents),
          },
        ],
      },
      citation: {
        citationToken: `grantee_room:${bundle.granteeProjection.grant_id}`,
        tableName: 'bilateral_workspace_grants',
        syncedAtIso: bundle.granteeProjection.projected_at,
        fields: [{ label: 'Organization', value: fin.nonprofit_name }],
      },
      stagedShiftHold: null,
      activePassAllowance: null,
    };
  }

  return null;
}
