import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  CATALOG_COMPONENT_NAMES,
  parseSurfaceDescriptor,
  SURFACE_CATALOG,
  type CatalogComponentName,
  type CatalogEntry,
} from '@/lib/surfaceProtocol';
import { SurfaceRenderer } from './SurfaceRenderer';
import { formatProofReceiptDigest, sanitizeProofFieldText } from './SafetyNetSurfaceParts';

/** A minimal valid node for any catalog component, built from its own spec. */
function nodeFor(name: CatalogComponentName, id: string) {
  const entry = SURFACE_CATALOG[name] as CatalogEntry;
  const props: Record<string, unknown> = {};
  for (const [prop, spec] of Object.entries(entry.props)) {
    if (!spec.required) continue;
    props[prop] = spec.oneOf ? spec.oneOf[0] : spec.kind === 'binding' ? 'sample.value' : 'x';
  }
  return { id, component: name, props, children: [] };
}

describe('catalog and renderer stay in step', () => {
  // The failure this prevents: a component is added to the catalog, the model
  // is told it exists, it emits one, validation passes, and the screen shows a
  // gap. Validating and then drawing nothing is worse than rejecting.
  it.each(CATALOG_COMPONENT_NAMES)('renders %s without falling through to null', (name) => {
    const result = parseSurfaceDescriptor({
      root: 'n',
      nodes: [nodeFor(name, 'n')],
      data: { sample: { value: 42 } },
    });

    expect(result.ok).toBe(true);
    const { container } = render(<SurfaceRenderer descriptor={result.descriptor!} />);
    expect(container.firstChild).not.toBeNull();
  });
});

describe('SurfaceRenderer', () => {
  const CANOPY = parseSurfaceDescriptor({
    root: 'p',
    nodes: [
      { id: 'p', component: 'Panel', props: { title: 'This season' }, children: ['t', 'g'] },
      {
        id: 't',
        component: 'MetricTile',
        props: {
          label: 'Trees planted',
          value: 'metrics.trees',
          unit: 'trees',
          icon: 'sprout',
          accent: 'programs',
        },
      },
      {
        id: 'g',
        component: 'MetricTile',
        props: {
          label: 'Cost per tree',
          value: 'metrics.cost',
          unit: 'USD',
          icon: 'dollar',
          accent: 'financials',
        },
      },
    ],
    data: { metrics: { trees: 1284 } },
  });

  it('resolves a binding and shows the unit beside the number', () => {
    render(<SurfaceRenderer descriptor={CANOPY.descriptor!} />);

    expect(screen.getByText('1,284')).toBeTruthy();
    expect(screen.getByText('trees')).toBeTruthy();
  });

  it('says "Not yet" and hides the unit when a binding resolves to nothing', () => {
    // The honesty rule from the program cards, enforced in the renderer: a
    // missing number must never read as a zero, and "0 USD" would be a lie.
    render(<SurfaceRenderer descriptor={CANOPY.descriptor!} />);

    expect(screen.getByText('Not yet')).toBeTruthy();
    expect(screen.queryByText('USD')).toBeNull();
  });

  it('hands an ActionButton press back as a registered action id, not a function', () => {
    const onAction = vi.fn();
    const result = parseSurfaceDescriptor({
      root: 'b',
      nodes: [
        {
          id: 'b',
          component: 'ActionButton',
          props: { label: 'Draft an impact brief', action: 'program.impact_brief' },
        },
      ],
    });

    render(<SurfaceRenderer descriptor={result.descriptor!} onAction={onAction} />);
    fireEvent.click(screen.getByRole('button', { name: /Draft an impact brief/ }));

    expect(onAction).toHaveBeenCalledWith('program.impact_brief');
  });

  it('draws an empty RecordList as its stated empty text', () => {
    const result = parseSurfaceDescriptor({
      root: 'l',
      nodes: [
        {
          id: 'l',
          component: 'RecordList',
          props: { items: 'sites.list', emptyText: 'No planting sites on the map yet.' },
        },
      ],
      data: { sites: { list: [] } },
    });

    render(<SurfaceRenderer descriptor={result.descriptor!} />);
    expect(screen.getByText('No planting sites on the map yet.')).toBeTruthy();
  });

  it('never renders a node that is unreachable from the root', () => {
    const result = parseSurfaceDescriptor({
      root: 'a',
      nodes: [
        { id: 'a', component: 'Prose', props: { text: 'shown' } },
        { id: 'orphan', component: 'Prose', props: { text: 'orphaned' } },
      ],
    });

    render(<SurfaceRenderer descriptor={result.descriptor!} />);
    expect(screen.getByText('shown')).toBeTruthy();
    expect(screen.queryByText('orphaned')).toBeNull();
  });

  it('renders ProofStatusStrip with band, good-through, and truncated receipt hash while redacting raw bank PII', () => {
    expect(sanitizeProofFieldText('Acct #9876543210')).toBe('Redacted PII');
    expect(sanitizeProofFieldText('123-45-6789')).toBe('Redacted PII');
    expect(formatProofReceiptDigest('routing 021000021')).toBe('Redacted PII');

    const cleanResult = parseSurfaceDescriptor({
      root: 'ps',
      nodes: [
        {
          id: 'ps',
          component: 'ProofStatusStrip',
          props: {
            label: 'Household income eligibility',
            status: 'verified',
            band: 'proof.band',
            goodThrough: 'proof.goodThrough',
            receiptHash: 'proof.receipt',
            accent: 'verification',
          },
        },
      ],
      data: {
        proof: {
          band: '50% AMI',
          goodThrough: '2027-06-30',
          receipt: 'sha256:8f3c42a109e7b2d411ab9087654321fedcba0987654321ab12cd34ef56ab9b10',
        },
      },
    });

    const { unmount } = render(<SurfaceRenderer descriptor={cleanResult.descriptor!} />);
    expect(screen.getByText('Household income eligibility')).toBeTruthy();
    expect(screen.getByText('Verified')).toBeTruthy();
    expect(screen.getByText('50% AMI')).toBeTruthy();
    expect(screen.getByText(/2027-06-30/)).toBeTruthy();
    expect(screen.getByText(/sha256:8f3c42a1\.\.\.9b10/)).toBeTruthy();
    unmount();

    const piiAttempt = parseSurfaceDescriptor({
      root: 'ps2',
      nodes: [
        {
          id: 'ps2',
          component: 'ProofStatusStrip',
          props: {
            label: 'Bank link check',
            status: 'pending_proof',
            band: 'proof.rawAccount',
            receiptHash: 'proof.rawRouting',
          },
        },
      ],
      data: {
        proof: {
          rawAccount: 'Account 000198273645',
          rawRouting: 'Routing #021000021',
        },
      },
    });

    render(<SurfaceRenderer descriptor={piiAttempt.descriptor!} />);
    expect(screen.queryByText(/000198273645/)).toBeNull();
    expect(screen.queryByText(/021000021/)).toBeNull();
    expect(screen.getAllByText(/Redacted PII/).length).toBeGreaterThanOrEqual(2);
  });

  it('renders ApprovalGateBanner with required role, dual-control count, and blocks action when proof_locked', () => {
    const onAction = vi.fn();
    const locked = parseSurfaceDescriptor({
      root: 'g1',
      nodes: [
        {
          id: 'g1',
          component: 'ApprovalGateBanner',
          props: {
            title: 'Emergency rent disbursement',
            requiredRole: 'Finance Director',
            dualControlState: 'proof_locked',
            approvalsCount: 'gate.done',
            requiredCount: 'gate.total',
            note: 'Held until income band proof is verified.',
            action: 'financial-funds',
            actionLabel: 'Release disbursement',
          },
        },
      ],
      data: { gate: { done: 0, total: 2 } },
    });

    const { unmount } = render(
      <SurfaceRenderer descriptor={locked.descriptor!} onAction={onAction} />,
    );
    expect(screen.getByText('Emergency rent disbursement')).toBeTruthy();
    expect(screen.getByText('Proof-locked')).toBeTruthy();
    expect(screen.getByText('Finance Director')).toBeTruthy();
    expect(screen.getByText('0 of 2 approvals recorded')).toBeTruthy();
    const lockedBtn = screen.getByRole('button', { name: 'Release disbursement' });
    expect(lockedBtn).toBeDisabled();
    fireEvent.click(lockedBtn);
    expect(onAction).not.toHaveBeenCalled();
    unmount();

    const awaitingSecond = parseSurfaceDescriptor({
      root: 'g2',
      nodes: [
        {
          id: 'g2',
          component: 'ApprovalGateBanner',
          props: {
            title: 'Dual-control grant payout',
            requiredRole: 'Executive Director',
            dualControlState: 'awaiting_second_approver',
            approvalsCount: 'gate.done',
            requiredCount: 'gate.total',
            action: 'financial-funds',
            actionLabel: 'Record second approval',
          },
        },
      ],
      data: { gate: { done: 1, total: 2 } },
    });

    render(<SurfaceRenderer descriptor={awaitingSecond.descriptor!} onAction={onAction} />);
    expect(screen.getByText('Awaiting 2nd approver')).toBeTruthy();
    expect(screen.getByText('1 of 2 approvals recorded')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Record second approval' }));
    expect(onAction).toHaveBeenCalledWith('financial-funds');
  });
});
