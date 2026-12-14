// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PhilCard } from '@/types/philEnvelope';

const flags = vi.hoisted(() => ({ receipts: false, lamExecute: true }));

vi.mock('@features/feature-flags', () => ({
  useOrgFeatureFlag: (key: string) => key === 'phil.action_receipts' && flags.receipts,
}));
vi.mock('../constants/philLamFlags', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  isPhilLamExecuteEnabled: () => flags.lamExecute,
}));

import { cardHasUndoableApproval } from './PhilActionReceiptNotice';
import { PhilCardRenderer } from './PhilCardRenderer';

beforeEach(() => {
  flags.receipts = false;
  flags.lamExecute = true;
});

describe('PhilCardRenderer undo notice (card lane 3)', () => {
  const card: PhilCard = {
    id: 'card-1',
    kind: 'draft',
    title: 'Create Donor Appreciation Brunch',
    actions: [
      {
        taskActionVersion: 1,
        stepIndex: 0,
        intent: 'Stage event-create for approval',
        actionKind: 'assistant_action',
        target: 'event-create',
        args: { name: 'Donor Appreciation Brunch' },
        risk: 'commits_on_approve',
      },
    ],
  } as PhilCard;

  it('flag off: the card is unchanged and promises no undo', () => {
    flags.receipts = false;
    render(<PhilCardRenderer card={card} onApplyActions={vi.fn()} />);
    expect(screen.queryByTestId('phil-action-receipt-notice')).toBeNull();
    expect(screen.getByTestId('phil-card-apply').textContent).toBe('Approve');
  });

  it('flag on: the card says how long undo lasts', () => {
    flags.receipts = true;
    render(<PhilCardRenderer card={card} onApplyActions={vi.fn()} />);
    expect(screen.getByTestId('phil-action-receipt-notice').textContent).toBe(
      'You can undo this for 2 minutes after you approve.',
    );
  });

  it('flag on but the runner is off: no promise it cannot keep', () => {
    flags.receipts = true;
    flags.lamExecute = false;
    render(<PhilCardRenderer card={card} onApplyActions={vi.fn()} />);
    expect(screen.queryByTestId('phil-action-receipt-notice')).toBeNull();
  });
});

describe('cardHasUndoableApproval', () => {
  const step = {
    taskActionVersion: 1 as const,
    stepIndex: 0,
    intent: 'Stage',
    actionKind: 'assistant_action' as const,
    args: {},
    risk: 'commits_on_approve' as const,
  };

  it('is true only for an approvable write staged for approval', () => {
    const card = (target: string) =>
      ({ id: 'c', kind: 'draft', title: 't', actions: [{ ...step, target }] }) as PhilCard;
    expect(cardHasUndoableApproval(card('event-create'))).toBe(true);
    expect(cardHasUndoableApproval(card('program-create'))).toBe(true);
    expect(cardHasUndoableApproval(card('member-task-assign'))).toBe(true);
    expect(cardHasUndoableApproval(card('campaign-create'))).toBe(true);
    expect(cardHasUndoableApproval(card('volunteer-opportunity-create'))).toBe(true);
    expect(cardHasUndoableApproval(card('donor-add'))).toBe(false);
    expect(cardHasUndoableApproval(card('grant-create'))).toBe(false);
    expect(
      cardHasUndoableApproval({ id: 'c', kind: 'draft', title: 't', actions: [] } as PhilCard),
    ).toBe(false);
  });
});
