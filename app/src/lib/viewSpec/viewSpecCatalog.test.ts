import { describe, expect, it } from 'vitest';
import {
  VIEW_DATASET_CATALOG,
  checkPublicShareClearance,
  checkViewCreationClearance,
  formatViewerRoleLabel,
  inferPromptViewIntent,
  type InferredViewIntent,
  type PublicShareClearanceDecision,
  type ViewCreationClearanceDecision,
  type ViewDataGroup,
  type ViewDatasetMeta,
  type ViewPageSlug,
  type ViewViewer,
  type ViewVisibility,
  type ViewVisibilityOverrides,
} from './index';

describe('viewSpecCatalog | role-based creation clearance and exact approved copy', () => {
  it('blocks a Volunteer from creating a Donor card with the exact approved no-access copy', () => {
    const decision = checkViewCreationClearance(
      { dataset: 'donations_ledger', detailLevel: 'summary' },
      { tier: 5, role: 'volunteer' },
    );
    expect(decision).toEqual({
      allowed: false,
      reason: 'no_access',
      visibility: 'hidden',
      title: "Can't create card: no access to Donor giving records",
      detail:
        'Your role (Volunteer) does not have permission to view donor giving records, so Phil stopped before drafting this card. Ask an admin if your team needs a shared view.',
    });
  });

  it('blocks a Volunteer from creating a Payroll card with dataset-matched no-access copy', () => {
    const decision = checkViewCreationClearance(
      { dataset: 'payroll_and_accounts', detailLevel: 'summary' },
      { tier: 5, role: 'volunteer' },
    );
    expect(decision.allowed).toBe(false);
    if (!decision.allowed) {
      expect(decision.reason).toBe('no_access');
      expect(decision.title).toBe("Can't create card: no access to Payroll and account records");
      expect(decision.detail).toContain('Your role (Volunteer) does not have permission to view');
    }
  });

  it('blocks a summary-only Program Coordinator from requesting individual donor names or line-item detail', () => {
    const decision = checkViewCreationClearance(
      { dataset: 'donations_ledger', detailLevel: 'records' },
      { tier: 4, role: 'program_coordinator' },
    );
    expect(decision).toEqual({
      allowed: false,
      reason: 'summary_only',
      visibility: 'summary',
      title: 'Summary-only access on Donor records',
      detail:
        'As Program Coordinator, your seat can view aggregate totals, not individual names, notes, or line-item detail. Try asking for monthly totals instead, or ask an admin for full access.',
    });
  });

  it('allows a summary-only Program Coordinator to create an aggregate donor summary chart', () => {
    const decision = checkViewCreationClearance(
      { dataset: 'donations_ledger', detailLevel: 'summary' },
      { tier: 4, role: 'program_coordinator' },
    );
    expect(decision).toEqual({
      allowed: true,
      visibility: 'summary',
    });
  });

  it('allows Development Director and Executive Director full access to Donor cards', () => {
    expect(
      checkViewCreationClearance(
        { dataset: 'donations_ledger', detailLevel: 'records' },
        { tier: 2, role: 'development_director' },
      ),
    ).toEqual({ allowed: true, visibility: 'full' });

    expect(
      checkViewCreationClearance(
        { dataset: 'donations_ledger', detailLevel: 'records' },
        { tier: 0, role: 'executive_director' },
      ),
    ).toEqual({ allowed: true, visibility: 'full' });
  });

  it('gates cross-nonprofit public sharing to leadership with the exact approved error copy', () => {
    expect(checkPublicShareClearance({ tier: 4, role: 'staff' })).toEqual({
      allowed: false,
      reason: 'leadership_required',
      title: 'Only leadership can share cards publicly',
      detail:
        'Your role cannot publish templates outside your organization. Ask an admin to approve public sharing.',
    });

    expect(checkPublicShareClearance({ tier: 0, role: 'executive_director' })).toEqual({
      allowed: true,
    });
    expect(checkPublicShareClearance({ tier: 1, role: 'admin' })).toEqual({
      allowed: true,
    });
  });

  it('formats viewer role labels cleanly', () => {
    expect(formatViewerRoleLabel('volunteer')).toBe('Volunteer');
    expect(formatViewerRoleLabel('program_coordinator')).toBe('Program Coordinator');
    expect(formatViewerRoleLabel(null)).toBe('Team Member');
  });
});

describe('viewSpecCatalog | typo-tolerant natural-language intent and cross-tab routing', () => {
  it('understands "Manage all of the grants in a gnatt chart" as a Grants Gantt chart with editorial title', () => {
    const intent = inferPromptViewIntent('Manage all of the grants in a gnatt chart', 'grants');
    expect(intent.mark).toBe('gantt');
    expect(intent.dataset).toBe('grants_portfolio');
    expect(intent.targetTab).toBe('grants');
    expect(intent.routedCrossTab).toBe(false);
    expect(intent.title).toBe('Grant timeline');
    expect(intent.title).not.toContain('gnatt');
  });

  it('routes a donor chart requested from Grants to the Donors tab and flags cross-tab routing', () => {
    const intent = inferPromptViewIntent(
      'Show monthly donor retention and recurring gifts in a bar chart',
      'grants',
    );
    expect(intent.dataset).toBe('donor_stewardship');
    expect(intent.mark).toBe('bars');
    expect(intent.targetTab).toBe('donors');
    expect(intent.routedCrossTab).toBe(true);
    expect(intent.detailLevel).toBe('summary');
  });

  it('marks prompts asking for individual donor names or notes as detailLevel=records', () => {
    const intent = inferPromptViewIntent('List individual donor names and gift notes', 'donors');
    expect(intent.dataset).toBe('donations_ledger');
    expect(intent.detailLevel).toBe('records');
  });

  it('maps every dataset to a valid CardGroup and workspace tab', () => {
    const entry: ViewDatasetMeta = VIEW_DATASET_CATALOG.donations_ledger;
    const group: ViewDataGroup = entry.group;
    const page: ViewPageSlug = entry.page;
    const viewer: ViewViewer = { tier: 0, role: 'founder' };
    const overrides: ViewVisibilityOverrides = {};
    const vis: ViewVisibility = 'full';
    const intent: InferredViewIntent = inferPromptViewIntent('Grant timeline', 'grants');
    const clearance: ViewCreationClearanceDecision = checkViewCreationClearance(
      { dataset: entry.dataset, detailLevel: 'summary' },
      viewer,
      overrides,
    );
    const pub: PublicShareClearanceDecision = checkPublicShareClearance(viewer);
    expect(Object.keys(VIEW_DATASET_CATALOG)).toHaveLength(13);
    expect(group).toBe('donor-detail');
    expect(page).toBe('donors');
    expect(vis).toBe('full');
    expect(intent.dataset).toBe('grants_portfolio');
    expect(clearance.allowed).toBe(true);
    expect(pub.allowed).toBe(true);
    expect(VIEW_DATASET_CATALOG.payroll_and_accounts.group).toBe('accounts-and-payroll');
    expect(VIEW_DATASET_CATALOG.proof_locked_disbursements.group).toBe('accounts-and-payroll');
    expect(VIEW_DATASET_CATALOG.eligibility_verifications.group).toBe('money-totals');
    expect(VIEW_DATASET_CATALOG.audit_trail_receipts.group).toBe('money-totals');
    expect(VIEW_DATASET_CATALOG.cases_caseload.group).toBe('programs');
    expect(VIEW_DATASET_CATALOG.finance_cash_flow.group).toBe('money-totals');
    expect(VIEW_DATASET_CATALOG.grants_portfolio.group).toBe('grants');
    expect(VIEW_DATASET_CATALOG.pantry_inventory.group).toBe('programs');

    expect(
      checkViewCreationClearance(
        { dataset: 'cases_caseload', detailLevel: 'summary' },
        { tier: 1, role: 'board_member' },
      ).allowed,
    ).toBe(false);
    expect(
      checkViewCreationClearance(
        { dataset: 'cases_caseload', detailLevel: 'summary' },
        { tier: 4, role: 'case_manager' },
      ).allowed,
    ).toBe(true);
  });
});
