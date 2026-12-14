import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { SurfaceNodeV1 } from '@/lib/surfaceProtocol';
import {
  ApprovalGateBannerNode,
  ProofStatusStripNode,
  formatProofReceiptDigest,
  sanitizeProofFieldText,
} from './SafetyNetSurfaceParts';

describe('SafetyNetSurfaceParts', () => {
  it('redacts raw bank routing, account numbers, SSNs, and emails in proof fields and receipt digests', () => {
    expect(sanitizeProofFieldText('50% AMI')).toBe('50% AMI');
    expect(sanitizeProofFieldText(60)).toBe('60 band');
    expect(sanitizeProofFieldText('   ')).toBeNull();
    expect(sanitizeProofFieldText('123-45-6789')).toBe('Redacted PII');
    expect(sanitizeProofFieldText('Account #00192837465')).toBe('Redacted PII');
    expect(sanitizeProofFieldText('jane@bank.example')).toBe('Redacted PII');

    expect(
      formatProofReceiptDigest(
        'sha256:8f3c42a109e7b2d411ab9087654321fedcba0987654321ab12cd34ef56ab9b10',
      ),
    ).toBe('sha256:8f3c42a1...9b10');
    expect(formatProofReceiptDigest('Routing #021000021')).toBe('Redacted PII');
    expect(formatProofReceiptDigest('')).toBeNull();
  });

  it('renders ProofStatusStripNode states honestly when optional bindings are missing', () => {
    const node: SurfaceNodeV1 = {
      id: 'proof-1',
      component: 'ProofStatusStrip',
      props: {
        label: 'Income eligibility verification',
        status: 'expiring_soon',
        band: 'proof.missingBand',
      },
      children: [],
    };
    render(<ProofStatusStripNode node={node} data={{ proof: {} }} />);
    expect(screen.getByTestId('surface-proof-status-strip')).toBeTruthy();
    expect(screen.getByText('Expiring soon')).toBeTruthy();
    expect(screen.getByText('Band not recorded')).toBeTruthy();
    expect(screen.getByText(/Not yet recorded/)).toBeTruthy();
    expect(screen.getByText(/Pending receipt/)).toBeTruthy();
  });

  it('renders ApprovalGateBannerNode across locked and unlocked dual-control states', () => {
    const onAction = vi.fn();
    const lockedNode: SurfaceNodeV1 = {
      id: 'gate-1',
      component: 'ApprovalGateBanner',
      props: {
        title: 'Proof-locked stipend',
        requiredRole: 'Finance Director',
        dualControlState: 'proof_locked',
        approvalsCount: 'gate.done',
        requiredCount: 'gate.total',
        action: 'financial-funds',
        actionLabel: 'Release stipend',
      },
      children: [],
    };
    const { unmount } = render(
      <ApprovalGateBannerNode
        node={lockedNode}
        data={{ gate: { done: 0, total: 2 } }}
        onAction={onAction}
      />,
    );
    const disabledBtn = screen.getByRole('button', { name: 'Release stipend' });
    expect(disabledBtn).toBeDisabled();
    fireEvent.click(disabledBtn);
    expect(onAction).not.toHaveBeenCalled();
    unmount();

    const approvedNode: SurfaceNodeV1 = {
      ...lockedNode,
      props: { ...lockedNode.props, dualControlState: 'dual_approved' },
    };
    render(
      <ApprovalGateBannerNode
        node={approvedNode}
        data={{ gate: { done: 2, total: 2 } }}
        onAction={onAction}
      />,
    );
    expect(screen.getByText('Dual-control approved')).toBeTruthy();
    expect(screen.getByText('2 of 2 approvals recorded')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Release stipend' }));
    expect(onAction).toHaveBeenCalledWith('financial-funds');
  });
});
