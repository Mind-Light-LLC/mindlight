import { describe, expect, it } from 'vitest';
import { cardRegistry } from '@features/widgets';
import { PROGRAMS_CARD_MODULES, programsCardRegistry } from '../registry';
import { BORROWED_CROSS_DOMAIN_CARDS } from './borrowedCrossDomainCards';
import { buildCustomWorkspaceStarterPlan } from './customWorkspaceStarterCards';

describe('buildCustomWorkspaceStarterPlan', () => {
  it('picks Case Management starter cards and non-overlapping recommendations including cross-domain widgets', () => {
    const registry = cardRegistry('programs', [
      ...PROGRAMS_CARD_MODULES,
      ...BORROWED_CROSS_DOMAIN_CARDS,
    ]);
    const plan = buildCustomWorkspaceStarterPlan(
      {
        workspaceName: 'Case Management',
        orgName: 'Harbor Community Action',
        programCount: 3,
        pendingFieldReportCount: 2,
        hasActiveEnrollment: true,
      },
      registry,
    );

    expect(plan.seeds).toEqual(['intake', 'enrolled', 'waitlist', 'people']);
    expect(plan.recommended.map((r) => r.key)).toContain('grants.deadlines');
    expect(plan.recommended.map((r) => r.key)).toContain('finances.budgets');
    for (const rec of plan.recommended) {
      expect(plan.seeds).not.toContain(rec.key);
      expect(registry.modules.has(rec.key)).toBe(true);
    }
    expect(plan.subtitle).toBe(
      'Dedicated workspace for Case Management at Harbor Community Action.',
    );
  });

  it('offers Grants, Donors, and Finance cross-domain starter cards when registered', () => {
    const registry = cardRegistry('programs', [
      ...PROGRAMS_CARD_MODULES,
      ...BORROWED_CROSS_DOMAIN_CARDS,
    ]);
    const grantsPlan = buildCustomWorkspaceStarterPlan(
      {
        workspaceName: 'Grant Compliance',
        orgName: 'Pacific Harbor Community Trust',
        programCount: 2,
        pendingFieldReportCount: 0,
        hasActiveEnrollment: true,
      },
      registry,
    );
    expect(grantsPlan.seeds).toEqual([
      'grants.deadlines',
      'reports',
      'funding',
      'finances.budgets',
    ]);

    const donorsPlan = buildCustomWorkspaceStarterPlan(
      {
        workspaceName: 'Major Donor Stewardship',
        orgName: 'Pacific Harbor Community Trust',
        programCount: 2,
        pendingFieldReportCount: 0,
        hasActiveEnrollment: true,
      },
      registry,
    );
    expect(donorsPlan.seeds).toEqual(['donors.today', 'stories', 'funding', 'enrolled']);

    const financePlan = buildCustomWorkspaceStarterPlan(
      {
        workspaceName: 'Cash & Operating Budget',
        orgName: 'Pacific Harbor Community Trust',
        programCount: 2,
        pendingFieldReportCount: 0,
        hasActiveEnrollment: true,
      },
      registry,
    );
    expect(financePlan.seeds).toEqual([
      'finances.runway',
      'finances.budgets',
      'funding',
      'reports',
    ]);
  });

  it('uses nonprofit mission and program categories when the workspace name is generic', () => {
    const registry = programsCardRegistry();
    const plan = buildCustomWorkspaceStarterPlan(
      {
        workspaceName: 'Eastside Hub',
        orgName: 'Bay Food Network',
        orgMission: 'Community pantry and hot meal distribution for families.',
        programCategories: ['food'],
        programCount: 2,
        pendingFieldReportCount: 0,
        hasActiveEnrollment: false,
      },
      registry,
    );

    expect(plan.seeds).toEqual(['enrolled', 'intake', 'waitlist', 'finances.budgets']);
  });
});
