import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

import { AuditDetailView } from './AuditDetailView';
import type { OrgActivityDetailResult, OrgActivityRow } from '@api';

function makeRow(overrides: Partial<OrgActivityRow>): OrgActivityRow {
  return {
    id: 'row-1',
    source: 'governance',
    occurredAt: '2026-07-01T15:30:00Z',
    actionName: 'work_item_approve',
    targetType: 'phil_work_items',
    targetId: 'wi-1',
    status: 'executed',
    capabilityKey: 'grants.apply',
    actor: {
      profileId: 'p1',
      teamMemberId: 't1',
      fullName: 'Dishant Pujara',
      avatarUrl: null,
      role: 'owner',
    },
    isAgent: false,
    ...overrides,
  };
}

describe('AuditDetailView', () => {
  it('renders the work item output: executed result and resolution note only', () => {
    // A malformed payload smuggles reasoning fields next to the typed output;
    // the view renders only the typed contract, so none of it appears.
    const detail = {
      row: makeRow({}),
      output: {
        kind: 'work_item',
        title: 'Draft grant application',
        status: 'executed',
        resolutionNote: 'Approved and executed.',
        executedResult: { grantId: 'g-1', submitted: true },
        approvedBy: 'Dishant Pujara',
        executedAt: '2026-07-01T16:00:00Z',
        description: 'Prepared by Phil.',
        trace: { thinking: 'SECRET-REASONING', steps: ['SECRET-STEP'] },
        metadata: { reason: 'SECRET-METADATA' },
      },
    } as unknown as OrgActivityDetailResult;

    const { container } = render(<AuditDetailView detail={detail} onBack={() => {}} />);
    expect(screen.getByText('Draft grant application')).toBeInTheDocument();
    expect(screen.getByText(/Approved and executed\./)).toBeInTheDocument();
    expect(screen.getByText(/"grantId": "g-1"/)).toBeInTheDocument();
    expect(screen.getByText(/Approved by Dishant Pujara/)).toBeInTheDocument();
    expect(container.textContent).not.toContain('SECRET-REASONING');
    expect(container.textContent).not.toContain('SECRET-STEP');
    expect(container.textContent).not.toContain('SECRET-METADATA');
  });

  it('renders the audit before-after diff', () => {
    const detail: OrgActivityDetailResult = {
      row: makeRow({
        source: 'audit',
        actionName: 'mission_edit',
        targetType: null,
        targetId: null,
      }),
      output: {
        kind: 'audit_diff',
        originalData: { mission: 'Old mission' },
        proposedData: { mission: 'New mission' },
        auditDecision: 'approved',
      },
    };
    render(<AuditDetailView detail={detail} onBack={() => {}} />);
    expect(screen.getByText('Before')).toBeInTheDocument();
    expect(screen.getByText('After')).toBeInTheDocument();
    expect(screen.getByText(/Old mission/)).toBeInTheDocument();
    expect(screen.getByText(/New mission/)).toBeInTheDocument();
    expect(screen.getByText('Decision: approved')).toBeInTheDocument();
  });

  it('renders the none state honestly', () => {
    const detail: OrgActivityDetailResult = {
      row: makeRow({}),
      output: { kind: 'none' },
    };
    render(<AuditDetailView detail={detail} onBack={() => {}} />);
    expect(screen.getByText('No output on record for this activity.')).toBeInTheDocument();
  });

  it('navigates through the host on entity chip click and goes back', () => {
    const setActiveTab = vi.fn();
    const onBack = vi.fn();
    const detail: OrgActivityDetailResult = {
      row: makeRow({}),
      output: { kind: 'none' },
    };
    render(<AuditDetailView detail={detail} onBack={onBack} setActiveTab={setActiveTab} />);
    fireEvent.click(screen.getByRole('button', { name: /Work item/ }));
    expect(setActiveTab).toHaveBeenCalledWith('home');
    fireEvent.click(screen.getByRole('button', { name: 'Back to activity' }));
    expect(onBack).toHaveBeenCalled();
  });
});
