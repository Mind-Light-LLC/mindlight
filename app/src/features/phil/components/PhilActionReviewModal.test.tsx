import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { PhilActionReviewModal } from './PhilActionReviewModal';
import type { StagedActionEnvelope } from '../contracts/philDataStandard';

const envelope: StagedActionEnvelope = {
  id: 'a1',
  actionKind: 'donor_email',
  title: 'Send thank you',
  subtitle: 'One donor',
  beforeDiff: [{ label: 'Balance', value: '$10' }],
  afterDiff: [
    { label: 'Balance', value: '$20' },
    { label: 'Status', value: 'Acknowledged' },
  ],
  recordUpdatedAtIso: '2026-01-01T00:00:00Z',
  stagedAtIso: '2026-01-01T00:01:00Z',
  undoWindowSeconds: 30,
  citations: [],
};

describe('PhilActionReviewModal', () => {
  it('renders aligned Before -> After diff, compliance shield, named approver, recipients, audit note and confirms edited draft', () => {
    const onConfirm = vi.fn();
    render(
      <PhilActionReviewModal
        envelope={envelope}
        draftBody="Hi"
        recipients={['a@x.org']}
        auditNote="Logged"
        approver={{ name: 'Elena Vasquez', role: 'Executive Director' }}
        onConfirm={onConfirm}
        onCancel={vi.fn()}
      />,
    );
    expect(screen.getByTestId('phil-diff-before').textContent).toContain('$10');
    expect(screen.getByTestId('phil-diff-before').textContent).toContain('Not recorded');
    expect(screen.getByTestId('phil-diff-after').textContent).toContain('$20');
    expect(screen.getByTestId('phil-diff-after').textContent).toContain('Acknowledged');

    const shield = screen.getByTestId('phil-compliance-shield');
    expect(shield.getAttribute('data-compliance-status')).toBe('pass');
    expect(shield.textContent).toContain('IRS Pub 78 / CA AB 488');
    expect(shield.textContent).toContain('Pass');

    const attribution = screen.getByTestId('phil-approver-attribution');
    expect(attribution.textContent).toContain('Approving as Elena Vasquez');
    expect(attribution.textContent).toContain('Executive Director');

    expect(screen.getByText('a@x.org')).toBeTruthy();
    expect(screen.getByText('Logged')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Draft body'), { target: { value: 'Hello' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(onConfirm).toHaveBeenCalledWith('Hello');
  });

  it('blocks Confirm when IRS Pub 78 / CA AB 488 compliance shield is blocked', () => {
    const onConfirm = vi.fn();
    render(
      <PhilActionReviewModal
        envelope={envelope}
        compliance={{
          status: 'block',
          summary: 'CA Attorney General Registry status is delinquent under AB 488.',
        }}
        onConfirm={onConfirm}
        onCancel={vi.fn()}
      />,
    );
    const shield = screen.getByTestId('phil-compliance-shield');
    expect(shield.getAttribute('data-compliance-status')).toBe('block');
    expect(shield.getAttribute('role')).toBe('alert');
    expect(shield.textContent).toContain('Blocked');
    expect(shield.textContent).toContain('AB 488');
    expect((screen.getByRole('button', { name: 'Confirm' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it('disables Confirm when stale and offers refresh', () => {
    const onRefresh = vi.fn();
    const onConfirm = vi.fn();
    render(
      <PhilActionReviewModal
        envelope={envelope}
        latestRecordUpdatedAtIso="2026-02-01T00:00:00Z"
        onConfirm={onConfirm}
        onCancel={vi.fn()}
        onRefreshDiff={onRefresh}
      />,
    );
    expect(screen.getByTestId('phil-stale-banner')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Confirm' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Refresh Diff' }));
    expect(onRefresh).toHaveBeenCalled();
  });

  it('enables Confirm when fresh and cancels', () => {
    const onCancel = vi.fn();
    render(
      <PhilActionReviewModal
        envelope={envelope}
        latestRecordUpdatedAtIso="2026-01-01T00:00:00Z"
        onConfirm={vi.fn()}
        onCancel={onCancel}
      />,
    );
    expect(screen.queryByTestId('phil-stale-banner')).toBeNull();
    expect((screen.getByRole('button', { name: 'Confirm' }) as HTMLButtonElement).disabled).toBe(
      false,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalled();
  });
});
