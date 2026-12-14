import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PhilMetricBlock } from './PhilMetricBlock';
import type { PhilMetricBlock as PhilMetricBlockData } from '@/types/philEnvelope';

describe('PhilMetricBlock', () => {
  it('renders label + value + unit', () => {
    const block: PhilMetricBlockData = {
      kind: 'metric',
      label: 'Active donors',
      value: '1,204',
      unit: 'donors',
    };
    render(<PhilMetricBlock block={block} />);
    expect(screen.getByText('Active donors')).toBeInTheDocument();
    expect(screen.getByTestId('phil-block-metric-value')).toHaveTextContent('1,204');
    expect(screen.getByText('donors')).toBeInTheDocument();
  });

  it('renders the delta with its direction conveyed to assistive tech (not color only)', () => {
    const block: PhilMetricBlockData = {
      kind: 'metric',
      label: 'Raised',
      value: '$42k',
      delta: '+12%',
      deltaDirection: 'up',
    };
    render(<PhilMetricBlock block={block} />);
    const delta = screen.getByTestId('phil-block-metric-delta');
    expect(delta).toHaveTextContent('+12%');
    // The direction label is present for screen readers, not conveyed by color alone.
    expect(delta).toHaveTextContent('increase');
  });

  it('omits optional fields cleanly when absent', () => {
    const block: PhilMetricBlockData = { kind: 'metric', label: 'Programs', value: '8' };
    render(<PhilMetricBlock block={block} />);
    expect(screen.getByTestId('phil-block-metric-value')).toHaveTextContent('8');
    expect(screen.queryByTestId('phil-block-metric-delta')).toBeNull();
  });

  it('renders block.citations so the figure states its source', () => {
    const block: PhilMetricBlockData = {
      kind: 'metric',
      label: 'Runway',
      value: '8 months',
      citations: [{ kind: 'financial', transactionId: 't1', sourceClass: 'verified_internal' }],
    };
    render(<PhilMetricBlock block={block} />);
    expect(screen.getByTestId('phil-block-citations')).toBeInTheDocument();
    expect(screen.getByTestId('phil-citation-pill')).toBeInTheDocument();
  });

  it('applies pillar accent styling when accent is provided and stays neutral when omitted', () => {
    const { rerender } = render(
      <PhilMetricBlock block={{ kind: 'metric', label: 'Cash on hand', value: '$120k' }} />,
    );
    const neutralEl = screen.getByTestId('phil-block-metric');
    expect(neutralEl).not.toHaveAttribute('data-accent');
    expect(neutralEl.className).toBe('');

    rerender(
      <PhilMetricBlock
        block={{ kind: 'metric', label: 'Cash on hand', value: '$120k', accent: 'financials' }}
      />,
    );
    const financeEl = screen.getByTestId('phil-block-metric');
    expect(financeEl).toHaveAttribute('data-accent', 'financials');
    expect(financeEl.className).not.toBe('');
    expect(financeEl.style.getPropertyValue('--phil-block-accent')).toBe('#22c55e');

    rerender(
      <PhilMetricBlock
        block={{ kind: 'metric', label: 'Active grants', value: '4', accent: 'grants' }}
      />,
    );
    expect(screen.getByTestId('phil-block-metric')).toHaveAttribute('data-accent', 'grants');
  });
});
