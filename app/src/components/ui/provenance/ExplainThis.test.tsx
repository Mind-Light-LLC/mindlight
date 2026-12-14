import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ExplainThis from './ExplainThis';
import type { FigureProvenance } from '@lib/provenance/types';

const provenance: FigureProvenance = {
  id: 'financials.runway',
  label: 'Runway',
  displayValue: '8.2 months',
  formula: 'Cash on hand divided by average monthly spending.',
  sources: [
    {
      label: 'Cash accounts you entered by hand',
      kind: 'manual',
      detail: 'financial_accounts',
      href: '#financials/overview',
      rowCount: 2,
    },
    { label: 'Fund balances', kind: 'workspace', detail: 'nonprofit_funds', rowCount: 0 },
  ],
  gaps: [
    { severity: 'material', statement: 'Restricted money is included.', remedy: 'Add your funds.' },
  ],
  asOf: '2 hours ago',
};

const blocked: FigureProvenance = {
  ...provenance,
  displayValue: 'Not set up',
  gaps: [{ severity: 'blocking', statement: 'No spending recorded yet.' }],
};

describe('ExplainThis', () => {
  it('is a real button naming the figure, not a hover tooltip', () => {
    render(<ExplainThis provenance={provenance} />);
    const trigger = screen.getByRole('button', { name: /where runway comes from/i });
    expect(trigger).toBeInTheDocument();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('opens a labelled dialog carrying the formula, the sources and the gaps', () => {
    render(<ExplainThis provenance={provenance} />);
    fireEvent.click(screen.getByRole('button', { name: /where runway comes from/i }));

    const dialog = screen.getByRole('dialog', { name: /where runway comes from/i });
    expect(dialog).toHaveTextContent('Cash on hand divided by average monthly spending.');
    expect(dialog).toHaveTextContent('Cash accounts you entered by hand');
    expect(dialog).toHaveTextContent('Restricted money is included.');
    expect(dialog).toHaveTextContent('Add your funds.');
    expect(dialog).toHaveTextContent('Inputs last refreshed 2 hours ago.');
  });

  it('shows the value the tile shows, so the two can never disagree', () => {
    render(<ExplainThis provenance={provenance} />);
    fireEvent.click(screen.getByRole('button', { name: /where runway comes from/i }));
    expect(screen.getByRole('dialog')).toHaveTextContent('showing 8.2 months');
  });

  // A source that returned nothing is the most informative line in the panel.
  it('says a source is empty rather than omitting it', () => {
    render(<ExplainThis provenance={provenance} />);
    fireEvent.click(screen.getByRole('button', { name: /where runway comes from/i }));
    expect(screen.getByRole('dialog')).toHaveTextContent('nothing here yet');
    expect(screen.getByRole('dialog')).toHaveTextContent('2 records');
  });

  it('links out to the data it read', () => {
    render(<ExplainThis provenance={provenance} />);
    fireEvent.click(screen.getByRole('button', { name: /where runway comes from/i }));
    expect(screen.getByRole('link', { name: /open/i })).toHaveAttribute(
      'href',
      '#financials/overview',
    );
  });

  it('warns on the trigger itself when the figure cannot be answered', () => {
    const { container } = render(<ExplainThis provenance={blocked} />);
    fireEvent.click(screen.getByRole('button', { name: /where runway comes from/i }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Cannot answer yet');
    expect(container.querySelector('svg')).toBeTruthy();
  });

  it('closes on Escape', () => {
    render(<ExplainThis provenance={provenance} />);
    fireEvent.click(screen.getByRole('button', { name: /where runway comes from/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('closes on the close control', () => {
    render(<ExplainThis provenance={provenance} />);
    fireEvent.click(screen.getByRole('button', { name: /where runway comes from/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
