import React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import ReasoningSummaryCard from './ReasoningSummaryCard';

const expand = () => fireEvent.click(screen.getByRole('button'));

describe('ReasoningSummaryCard', () => {
  it('renders nothing without a summary', () => {
    const { container } = render(<ReasoningSummaryCard />);
    expect(container).toBeEmptyDOMElement();
    const { container: withNull } = render(<ReasoningSummaryCard reasoningSummary={null} />);
    expect(withNull).toBeEmptyDOMElement();
  });

  it('renders the v3 string shape under the default label', () => {
    render(<ReasoningSummaryCard reasoningSummary="read the grant ledger" />);
    expect(screen.getByRole('button')).toHaveTextContent('What I checked');
    expand();
    expect(screen.getByText('read the grant ledger')).toBeInTheDocument();
  });

  it('renders the legacy structured shape: title, summary and sections', () => {
    render(
      <ReasoningSummaryCard
        reasoningSummary={{
          title: 'How I got here',
          summary: 'Grounded in 3 sources.',
          sections: [{ key: 'grants', title: 'Grants', items: ['two open', 'one due Friday'] }],
        }}
      />,
    );
    expect(screen.getByRole('button')).toHaveTextContent('How I got here');
    expand();
    expect(screen.getByText('Grounded in 3 sources.')).toBeInTheDocument();
    expect(screen.getByText('Grants')).toBeInTheDocument();
    expect(screen.getByText('• two open')).toBeInTheDocument();
    expect(screen.getByText('• one due Friday')).toBeInTheDocument();
  });

  it('falls back to bullets only when there are no sections', () => {
    render(<ReasoningSummaryCard reasoningSummary={{ bullets: ['read the ledger'] }} />);
    expand();
    expect(screen.getByText('• read the ledger')).toBeInTheDocument();
  });

  it('suppresses bullets when sections are present, so the same facts are not listed twice', () => {
    render(
      <ReasoningSummaryCard
        reasoningSummary={{
          sections: [{ title: 'Grants', items: ['two open'] }],
          bullets: ['two open'],
        }}
      />,
    );
    expand();
    expect(screen.getAllByText('• two open')).toHaveLength(1);
  });
});
