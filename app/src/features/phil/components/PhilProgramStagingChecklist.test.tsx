import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PhilProgramStagingChecklist } from './PhilProgramStagingChecklist';
import { PhilProgramIntakeCard } from './PhilProgramIntakeCard';
import { PhilMessageStructuredActions } from './PhilMessageStructuredActions';
import type { PhilMessage } from '../types';
import type { StagedProgramDraftItem } from '../runtime/stagedProgramChecklist';

const mk = (
  id: string,
  name: string,
  extra = {},
  missing: string[] = [],
): StagedProgramDraftItem => ({
  id,
  name,
  payload: { name, ...extra },
  missing,
  prose: null,
  checked: true,
  source: 'draft_action',
});

const ITEMS = [
  mk('d0', 'Weekend Meals', { description: 'Boxes', category: 'Food' }, [
    'location',
    'target beneficiaries',
    'a start date',
  ]),
  mk('t0', 'Coding Lab', { location: 'Oakland' }, ['category']),
];

const g = (s: string) => screen.getByTestId(`phil-program-checklist-${s}`);
const q = (s: string) => screen.queryByTestId(`phil-program-checklist-${s}`);
const txt = (s: string) => g(s).textContent ?? '';
const ok = (text: string) => ({ ok: true, disabled: false, text });

describe('PhilProgramStagingChecklist', () => {
  it('renders header, provenance, tools, open fields, and toggles selection/allowApprove', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <PhilProgramStagingChecklist items={ITEMS} allowApprove onApprove={vi.fn()} />,
    );
    expect(screen.getByText('Staged programs (2)')).toBeTruthy();
    expect(screen.getByText('Grounded in workspace record. Review before creating.')).toBeTruthy();
    expect(txt('tools-0')).toContain('Suggested tools:');
    expect(txt('missing-0')).toContain('location');
    const btn = g('approve') as HTMLButtonElement;
    expect(btn.textContent).toBe('Create selected (2)');
    expect(btn.disabled).toBe(false);

    await user.click(g('toggle-0'));
    expect(btn.textContent).toBe('Create selected (1)');
    await user.click(g('toggle-1'));
    expect(btn.textContent).toBe('Create selected (0)');
    expect(btn.disabled).toBe(true);

    rerender(
      <PhilProgramStagingChecklist items={ITEMS} allowApprove={false} onApprove={vi.fn()} />,
    );
    expect((g('approve') as HTMLButtonElement).disabled).toBe(true);
  });

  it('supports inline edits updating open fields and passes edited payloads sequentially', async () => {
    const user = userEvent.setup();
    const onApprove = vi
      .fn()
      .mockResolvedValueOnce(ok('Created Meals'))
      .mockResolvedValueOnce(ok('Created Lab V2'));
    render(<PhilProgramStagingChecklist items={ITEMS} allowApprove onApprove={onApprove} />);

    await user.click(g('edit-0'));
    await user.type(g('input-0-location'), 'Fruitvale');
    await user.type(g('input-0-targetBeneficiaries'), 'K-5 kids');
    await user.click(g('edit-0'));
    expect(txt('missing-0')).not.toContain('location');
    expect(txt('missing-0')).not.toContain('target beneficiaries');
    expect(txt('missing-0')).toContain('a start date');

    await user.click(g('edit-1'));
    await user.clear(g('input-1-name'));
    await user.type(g('input-1-name'), 'Lab V2');
    await user.click(g('edit-1'));
    await user.click(g('approve'));

    await waitFor(() => expect(onApprove).toHaveBeenCalledTimes(2));
    expect(onApprove).toHaveBeenNthCalledWith(1, {
      kind: 'program_intake',
      payload: {
        name: 'Weekend Meals',
        description: 'Boxes',
        category: 'Food',
        location: 'Fruitvale',
        targetBeneficiaries: 'K-5 kids',
      },
    });
    expect(onApprove).toHaveBeenNthCalledWith(2, {
      kind: 'program_intake',
      payload: { name: 'Lab V2', location: 'Oakland' },
    });
    expect(txt('receipt')).toBe('Created 2 programs.');
    expect(txt('receipt-0')).toContain('Created Meals');
    expect(txt('receipt-1')).toContain('Created Lab V2');
  });

  it('skips unchecked items, reports partial failures per item, and supports local dismiss', async () => {
    const user = userEvent.setup();
    const onApprove = vi
      .fn()
      .mockResolvedValueOnce(ok('Created Meals'))
      .mockRejectedValueOnce(new Error('Permission denied'));
    const list = [...ITEMS, mk('t2', 'Pantry')];
    const { unmount } = render(
      <PhilProgramStagingChecklist items={list} allowApprove onApprove={onApprove} />,
    );

    await user.click(g('toggle-1'));
    await user.click(g('approve'));
    await waitFor(() => expect(onApprove).toHaveBeenCalledTimes(2));
    expect(txt('receipt')).toBe('Created 1 of 2 selected programs (1 failed).');
    expect(txt('receipt-0')).toContain('Created Meals');
    expect(q('receipt-1')).toBeNull();
    expect(txt('receipt-2')).toContain('Permission denied');
    unmount();

    const onRejectApprove = vi.fn();
    render(<PhilProgramStagingChecklist items={ITEMS} allowApprove onApprove={onRejectApprove} />);
    await user.click(g('reject'));
    expect(onRejectApprove).not.toHaveBeenCalled();
    expect(txt('rejected')).toContain('Dismissed.');
    expect(q('approve')).toBeNull();
  });

  it('supports inline edits on PhilProgramIntakeCard and routes 2+ vs 1 staged programs', async () => {
    const user = userEvent.setup();
    const onApprove = vi.fn().mockResolvedValue(ok('Created'));
    const byId = (s: string) => screen.getByTestId(s);
    const qId = (s: string) => screen.queryByTestId(s);
    const action = {
      kind: 'program_intake' as const,
      name: 'Art',
      payload: { name: 'Art', category: 'Arts' },
      missing: ['location', 'a one-line description'],
      prose: 'Review.',
    };
    const { unmount } = render(
      <PhilProgramIntakeCard action={action} allowApprove onApprove={onApprove} />,
    );
    await user.click(byId('phil-program-intake-edit'));
    await user.type(byId('phil-program-intake-input-location'), 'Oakland');
    await user.type(byId('phil-program-intake-input-description'), 'Mural studio');
    await user.click(byId('phil-program-intake-edit'));
    expect(qId('phil-program-intake-missing')).toBeNull();
    await user.click(byId('phil-program-intake-approve'));
    await waitFor(() =>
      expect(onApprove).toHaveBeenCalledWith({
        kind: 'program_intake',
        payload: {
          name: 'Art',
          category: 'Arts',
          location: 'Oakland',
          description: 'Mural studio',
        },
      }),
    );
    unmount();

    const base = {
      nonprofitId: 'np-1',
      conversationId: 'c-1',
      userId: 'u-1',
      userEmail: 'u@x.com',
      userName: 'T',
      allowSubmit: true,
      lamExecutionEnabled: true,
    };
    const ui = (m: Partial<PhilMessage>) => (
      <PhilMessageStructuredActions
        msg={{
          id: 'm-1',
          role: 'assistant',
          content: 'Ready.',
          timestamp: '2026-11-15T00:00:00Z',
          ...m,
        }}
        {...base}
      />
    );
    const { rerender } = render(
      ui({
        draftAction: {
          kind: 'program_intake',
          payload: { name: 'P1' },
          additionalDrafts: [{ payload: { name: 'P2' } }],
        },
        taskActions: [{ target: 'program-create', label: 'P1', data: { name: 'P1' } }],
      }),
    );
    expect(await screen.findByTestId('phil-program-staging-checklist')).toBeInTheDocument();
    expect(qId('phil-program-intake-card')).toBeNull();
    expect(qId('phil-lam-apply-plan')).toBeNull();

    rerender(
      ui({
        id: 'm-2',
        taskActions: [{ target: 'program-create', label: 'Solo', data: { name: 'Solo' } }],
      }),
    );
    expect(await screen.findByTestId('phil-program-intake-card')).toBeInTheDocument();
    expect(qId('phil-program-staging-checklist')).toBeNull();
    expect(qId('phil-lam-apply-plan')).toBeNull();
  });
});
