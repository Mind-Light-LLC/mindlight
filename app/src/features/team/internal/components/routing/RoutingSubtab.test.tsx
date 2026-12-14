import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const load = vi.fn();
const save = vi.fn();
const toast = { success: vi.fn(), error: vi.fn() };

vi.mock('@api', () => ({
  capabilityRoutesApi: {
    load: (...args: unknown[]) => load(...args),
    save: (...args: unknown[]) => save(...args),
  },
}));
vi.mock('@components/ui/Toast', () => ({ useToast: () => toast }));
// A native select stands in for the workspace dropdown so the test is about the
// tab's rules: who may edit, what a pick writes, and who the picker refuses.
vi.mock('@components/ui/CustomSelect', () => ({
  default: ({
    id,
    value,
    options,
    onChange,
    disabled,
    'aria-label': ariaLabel,
  }: {
    id?: string;
    value: string;
    options: { value: string; label: string; disabled?: boolean }[];
    onChange: (e: { target: { value: string } }) => void;
    disabled?: boolean;
    'aria-label'?: string;
  }) => (
    <select
      id={id}
      aria-label={ariaLabel}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange({ target: { value: e.target.value } })}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value} disabled={o.disabled}>
          {o.label}
        </option>
      ))}
    </select>
  ),
}));

import { RoutingSubtab } from './RoutingSubtab';
import { seatIdForMember } from './routingModel';

const ORG = 'org-1';
const team = [
  {
    id: 'm-ed',
    profile_id: 'u-ed',
    role: 'executive_director',
    status: 'active',
    job_title: 'Executive Director',
    profiles: { full_name: 'Marcus Hale' },
  },
  {
    id: 'm-ops',
    profile_id: 'u-ops',
    role: 'staff',
    operator_role: 'approver',
    status: 'active',
    job_title: 'Operations',
    profiles: { full_name: 'Dana Whitfield' },
  },
  {
    id: 'm-grants',
    profile_id: 'u-grants',
    role: 'staff',
    status: 'active',
    job_title: 'Grants lead',
    profiles: { full_name: 'Priya Raman' },
  },
];

const empty = { positions: [], assignments: [], routes: [] };

beforeEach(() => {
  load.mockReset();
  save.mockReset();
  toast.success.mockReset();
  toast.error.mockReset();
  load.mockResolvedValue({ data: empty, error: null });
});

async function renderTab(userId = 'u-ed', onShowStaff = vi.fn()) {
  render(<RoutingSubtab nonprofitId={ORG} team={team} userId={userId} onShowStaff={onShowStaff} />);
  await waitFor(() => expect(screen.getByTestId('routing-footer')).toBeInTheDocument());
  return { onShowStaff };
}

describe('RoutingSubtab', () => {
  it('renders one row per kind of work and counts what still needs a person', async () => {
    await renderTab();
    expect(load).toHaveBeenCalledWith(ORG);
    expect(screen.getAllByTestId(/^route-row-/)).toHaveLength(9);
    expect(screen.getByTestId('routing-footer')).toHaveTextContent('9 routes · 7 need a person');
    expect(screen.getByTestId('routing-footer')).toHaveTextContent('1 teammate cannot approve yet');
    expect(screen.queryByText(/Phil follows this/)).toBeNull();
    expect(screen.queryByText(/then any approver/)).toBeNull();
  });

  it('lists a teammate below the approver floor in the approver picker but refuses the choice', async () => {
    await renderTab();
    const row = screen.getByTestId('route-row-grants.submission');
    const approver = within(row).getByLabelText('Submit a grant application: approver');
    const priya = within(approver).getByRole('option', { name: /Priya Raman/ });
    expect(priya).toHaveTextContent("can't approve yet");
    expect(priya).toBeDisabled();
    const marcus = within(approver).getByRole('option', { name: /Marcus Hale/ });
    expect(marcus).toHaveTextContent('(Admin)');
    expect(marcus).not.toBeDisabled();
  });

  it('saves the seats cut from the roster and every route as one write', async () => {
    save.mockResolvedValue({ data: empty, error: null });
    await renderTab();
    const saveButton = screen.getByTestId('routing-save');
    expect(saveButton).toBeDisabled();
    const row = screen.getByTestId('route-row-grants.submission');
    fireEvent.change(within(row).getByLabelText('Submit a grant application: owner'), {
      target: { value: seatIdForMember(ORG, 'm-grants') },
    });
    fireEvent.change(within(row).getByLabelText('Submit a grant application: approver'), {
      target: { value: seatIdForMember(ORG, 'm-ed') },
    });
    expect(saveButton).not.toBeDisabled();
    fireEvent.click(saveButton);
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    const input = save.mock.calls[0][0];
    expect(input.nonprofitId).toBe(ORG);
    expect(input.positions.map((p: { id: string }) => p.id)).toEqual([
      seatIdForMember(ORG, 'm-ed'),
      seatIdForMember(ORG, 'm-ops'),
      seatIdForMember(ORG, 'm-grants'),
    ]);
    expect(input.assignments).toHaveLength(3);
    expect(input.routes).toHaveLength(9);
    expect(
      input.routes.find(
        (r: { capability_key: string }) => r.capability_key === 'grants.submission',
      ),
    ).toMatchObject({
      owner_position_id: seatIdForMember(ORG, 'm-grants'),
      approver_position_id: seatIdForMember(ORG, 'm-ed'),
      metadata: { source: 'routing_tab', requires_approval: true, window_hours: 48 },
    });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Routing saved.'));
  });

  it('choosing "No approval needed" drops the approver and the window for that route', async () => {
    save.mockResolvedValue({ data: empty, error: null });
    await renderTab();
    const row = screen.getByTestId('route-row-campaigns.publish');
    fireEvent.change(within(row).getByLabelText('Publish a campaign: approver'), {
      target: { value: '__no_approval__' },
    });
    expect(within(row).getByText('The owner sends')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('routing-save'));
    await waitFor(() => expect(save).toHaveBeenCalled());
    const route = save.mock.calls[0][0].routes.find(
      (r: { capability_key: string }) => r.capability_key === 'campaigns.publish',
    );
    expect(route.approver_position_id).toBeNull();
    expect(route.metadata.requires_approval).toBe(false);
  });

  it('is read-only for a teammate the write policy would refuse', async () => {
    await renderTab('u-grants');
    expect(screen.queryByTestId('routing-save')).not.toBeInTheDocument();
    expect(screen.getByTestId('routing-readonly')).toHaveTextContent(
      'Only an owner or admin can change routing.',
    );
    const row = screen.getByTestId('route-row-grants.submission');
    expect(within(row).getByLabelText('Submit a grant application: owner')).toBeDisabled();
  });

  it('sends the reader to Staffing to change a role', async () => {
    const { onShowStaff } = await renderTab();
    fireEvent.click(screen.getByText('Change roles in Staffing'));
    expect(onShowStaff).toHaveBeenCalled();
  });

  it('says in plain words when the policy refuses the save', async () => {
    const refused = Object.assign(new Error('no rows'), { code: 'PGRST116' });
    save.mockResolvedValue({ data: null, error: refused });
    await renderTab();
    const row = screen.getByTestId('route-row-finance.reporting');
    fireEvent.change(within(row).getByLabelText('Send a financial report: approver'), {
      target: { value: seatIdForMember(ORG, 'm-ops') },
    });
    fireEvent.click(screen.getByTestId('routing-save'));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Only an owner or admin can change routing.'),
    );
  });
});
