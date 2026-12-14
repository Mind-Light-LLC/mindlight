import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { FinanceSection } from './FinanceSection';

describe('FinanceSection', () => {
  it('labels the section with its heading and presents the lead before its body', () => {
    render(
      <FinanceSection title="Needs attention" lead="Resolve these before reporting.">
        <p>Two deposits need coding.</p>
      </FinanceSection>,
    );

    const region = screen.getByRole('region', { name: 'Needs attention' });
    const heading = screen.getByRole('heading', { level: 3, name: 'Needs attention' });
    expect(region).toHaveAttribute('aria-labelledby', heading.id);
    expect(region).toHaveTextContent('Resolve these before reporting.');
    expect(region).toHaveTextContent('Two deposits need coding.');
  });

  it('supports the declared heading hierarchy and a separate section action', () => {
    render(
      <FinanceSection title="Recorded revenue" headingLevel={4} action={<button>View all</button>}>
        <p>$24,000</p>
      </FinanceSection>,
    );

    expect(screen.getByRole('heading', { level: 4, name: 'Recorded revenue' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View all' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Recorded revenue' })).not.toHaveAttribute(
      'data-glass-tier',
    );
  });
});
