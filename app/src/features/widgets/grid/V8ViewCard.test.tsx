import { fireEvent, render, screen } from '@testing-library/react';
import { Home } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import {
  V8ViewCard,
  createCustomViewCardModule,
  type CustomViewCardModuleConfig,
  type V8ViewCardProps,
} from './V8ViewCard';
import type { EvaluatedViewModel } from './viewEvaluator';
import {
  VIEW_MARK_KINDS,
  type DonationViewRow,
  type FinanceMonthViewRow,
  type GrantViewRow,
  type ProgramViewRow,
  type ViewDatasetKind,
  type ViewDetailLevelKind,
  type ViewRenderDescriptor,
  type WorkspaceViewDataSnapshot,
} from './viewNormalize';

// prettier-ignore
const GRANTS: readonly GrantViewRow[] = [{ id: 'g-1', title: 'Youth Arts Resilience', funderName: 'Harbor Foundation', stage: 'submitted', status: 'active', amount: 75000, startAt: '2026-08-01', deadlineAt: '2026-12-15' }];
// prettier-ignore
const DONATIONS: readonly DonationViewRow[] = [{ id: 'd-1', donorName: 'Priya Sundaram', amount: 5000, channel: 'major_gifts', tier: 'leadership' }];
// prettier-ignore
const PROGRAMS: readonly ProgramViewRow[] = [{ id: 'p-1', name: 'After-School Studio', programKind: 'youth', enrolledCount: 42, capacityCount: 50, stockRatio: 0.84 }];
// prettier-ignore
const FINANCES: readonly FinanceMonthViewRow[] = [{ month: 'Oct', inflow: 68000, outflow: 52000, netAmount: 16000, runwayMonths: 7.4, department: 'programs' }];
// prettier-ignore
const SNAPSHOT: WorkspaceViewDataSnapshot = { grants: GRANTS, donations: DONATIONS, programs: PROGRAMS, financeMonths: FINANCES };

describe('V8ViewCard', () => {
  it('renders all 9 marks, strips donor names in summary mode, and builds a CardModule', () => {
    for (const mark of VIEW_MARK_KINDS) {
      const dataset: ViewDatasetKind =
        mark === 'battery'
          ? 'finance_cash_flow'
          : mark === 'meters'
            ? 'pantry_inventory'
            : 'grants_portfolio';
      const detailLevel: ViewDetailLevelKind = 'records';
      const descriptor: ViewRenderDescriptor = { title: `T ${mark}`, mark, dataset, detailLevel };
      const props: V8ViewCardProps = { descriptor, visibility: 'full', snapshot: SNAPSHOT };
      const { unmount } = render(<V8ViewCard {...props} />);
      expect(screen.getByTestId(`v8-view-card-${mark}`)).toBeTruthy();
      unmount();
    }

    // prettier-ignore
    const donorDesc: ViewRenderDescriptor = { title: 'Donor table', mark: 'table', dataset: 'donations_ledger', detailLevel: 'records' };
    const { unmount: unmountSummary } = render(
      <V8ViewCard descriptor={donorDesc} visibility="summary" snapshot={SNAPSHOT} />,
    );
    expect(screen.queryByText('Priya Sundaram')).toBeNull();
    expect(screen.getByText('Major Gifts')).toBeTruthy();
    unmountSummary();

    const onSave = vi.fn();
    // prettier-ignore
    render(<V8ViewCard descriptor={donorDesc} visibility="full" snapshot={SNAPSHOT} draft onConfirmSave={onSave} />);
    fireEvent.click(screen.getByRole('button', { name: 'Save card' }));
    expect(onSave).toHaveBeenCalledTimes(1);

    // prettier-ignore
    const cfg: CustomViewCardModuleConfig = { key: 'view-grant-gantt', page: 'grants', descriptor: donorDesc, snapshot: SNAPSHOT, viewerScope: 'all_allowed', sharedPublicly: false, canLead: true, orgVerified: true };
    const mod = createCustomViewCardModule(cfg);
    expect([mod.card.key, mod.card.group]).toEqual(['view-grant-gantt', 'donor-detail']);
  });

  it('renders a pre-evaluated model directly and wires cannotShow and onAction through createCustomViewCardModule', () => {
    const onAction = vi.fn();
    const desc: ViewRenderDescriptor = {
      title: 'Landlords to call',
      mark: 'table',
      dataset: 'programs_enrollment',
      detailLevel: 'records',
    };
    const model: EvaluatedViewModel = {
      empty: false,
      headlineValue: '11',
      headlineUnit: 'open units',
      headlineSub: '',
      headPill: { label: 'Housing leads only', tone: 'quiet', icon: 'lock' },
      note: 'Next up: 6 more landlords',
      groundedFooter: 'From your Landlords list, 214 rows',
      cardGroup: 'programs',
      markModel: {
        mark: 'table',
        tpl: '1fr auto auto',
        columns: ['Landlord', 'Wait', 'Action'],
        hideHead: [2],
        rows: [
          {
            id: 'll-1',
            cells: [
              'Oak Ridge',
              { kind: 'warn', text: '41 days' },
              {
                kind: 'action',
                label: 'Call',
                actionId: 'call-landlord',
                ariaLabel: 'Call Oak Ridge',
                icon: 'phone',
              },
            ],
          },
        ],
      },
    };

    const { unmount } = render(
      <V8ViewCard descriptor={desc} visibility="full" model={model} onAction={onAction} />,
    );
    expect(screen.getByText('open units')).toBeInTheDocument();
    expect(screen.getByText('Housing leads only')).toBeInTheDocument();
    expect(screen.getByText('Next up: 6 more landlords')).toBeInTheDocument();
    expect(screen.getByText('41 days')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Call Oak Ridge' }));
    expect(onAction).toHaveBeenCalledWith('call-landlord', 'll-1');
    unmount();

    const cannotShowModel: EvaluatedViewModel = {
      ...model,
      cannotShow: {
        message: 'No inspections list exists yet.',
        primary: { label: 'Create a list', actionId: 'create-list' },
        secondary: { label: 'Not now', actionId: 'dismiss' },
        footnote: 'Phil checked your workspace lists.',
      },
    };
    const mod = createCustomViewCardModule({
      key: 'unit-inspections',
      page: 'programs',
      descriptor: desc,
      model: cannotShowModel,
      onAction,
      icon: Home,
      group: 'programs',
      hasSummaryFace: false,
      popupSource: 'Landlords list',
      viewerScope: 'all_allowed',
      sharedPublicly: false,
      canLead: true,
      orgVerified: true,
    });
    expect(mod.icon).toBe(Home);
    expect(mod.card.hasSummaryFace).toBe(false);
    expect(mod.popup.source).toBe('Landlords list');
    const st = mod.useCardState();
    expect(st.status).toBe('empty');
    if (st.status === 'empty') {
      expect(st.title).toBe("Phil can't show this yet");
      expect(st.footnote).toBe('Phil checked your workspace lists.');
      st.action.onClick();
      st.secondaryAction?.onClick();
    }
    expect(onAction).toHaveBeenCalledWith('create-list');
    expect(onAction).toHaveBeenCalledWith('dismiss');
  });
});
