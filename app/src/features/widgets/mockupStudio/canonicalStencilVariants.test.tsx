import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ToastProvider } from '@components/ui/Toast';
import type { CanonicalStencilSpec } from './canonicalStencilTypes';
import { BudgetSummaryBand, CanonicalSecondaryStencilView } from './canonicalStencilVariants';

function makeBaseSpec(overrides: Partial<CanonicalStencilSpec>): CanonicalStencilSpec {
  return {
    stencil: 'schedule',
    page: 'programs',
    primary: {
      figure: '18 / 20',
      label: 'Shifts staffed',
      status: 'On track',
    },
    secondary: [
      { label: 'Site A', value: '8 shifts' },
      { label: 'Site B', value: '6 shifts' },
      { label: 'Site C', value: '4 shifts' },
      { label: 'Site D', value: '2 shifts' },
      { label: 'Site E', value: '1 shift' },
    ],
    ...overrides,
  };
}

describe('BudgetSummaryBand', () => {
  it('caps inline secondary preview tiles at 3 and renders the hidden overflow count', () => {
    render(<BudgetSummaryBand spec={makeBaseSpec({})} />);

    expect(screen.getByText('Site A')).toBeInTheDocument();
    expect(screen.getByText('Site B')).toBeInTheDocument();
    expect(screen.getByText('Site C')).toBeInTheDocument();
    expect(screen.queryByText('Site D')).toBeNull();
    expect(screen.getByTestId('canonical-budget-band-overflow')).toHaveTextContent('+2 more');
  });

  it('hides overflow indicator when secondary length is within the cap', () => {
    render(
      <BudgetSummaryBand
        spec={makeBaseSpec({
          primary: { figure: '1 alert', label: 'Review needed', status: 'Hold', warn: true },
          secondary: [{ label: 'Queue', value: '1 item' }],
        })}
      />,
    );
    expect(screen.queryByTestId('canonical-budget-band-overflow')).toBeNull();
  });
});

describe('CanonicalSecondaryStencilView', () => {
  it('renders schedule, compliance, dossier, flow, and stream variants and respects readOnly', () => {
    const { rerender } = render(
      <ToastProvider>
        <CanonicalSecondaryStencilView
          spec={makeBaseSpec({
            stencil: 'schedule',
            lanes: [{ label: 'Morning Pantry', badge: '90%', pct: 90 }],
          })}
          readOnly={false}
        />
      </ToastProvider>,
    );
    expect(screen.getByText('Morning Pantry')).toBeInTheDocument();

    rerender(
      <ToastProvider>
        <CanonicalSecondaryStencilView
          spec={makeBaseSpec({
            stencil: 'compliance',
            checks: [{ title: 'CA AB 488', detail: 'Platform standing verified', status: 'Pass' }],
          })}
          readOnly={false}
        />
      </ToastProvider>,
    );
    expect(screen.getByText('CA AB 488')).toBeInTheDocument();

    rerender(
      <ToastProvider>
        <CanonicalSecondaryStencilView
          spec={makeBaseSpec({
            stencil: 'dossier',
            assertions: [{ label: 'EIN', value: '94-1234567', cite: 'IRS BMF' }],
          })}
          readOnly={false}
        />
      </ToastProvider>,
    );
    expect(screen.getByText('94-1234567')).toBeInTheDocument();

    rerender(
      <ToastProvider>
        <CanonicalSecondaryStencilView
          spec={makeBaseSpec({
            stencil: 'flow',
            flowSummary: 'CSV rows staged',
            flowCta: 'Confirm & Persist',
          })}
          readOnly={false}
        />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Confirm & Persist' }));

    rerender(
      <ToastProvider>
        <CanonicalSecondaryStencilView
          spec={makeBaseSpec({
            stencil: 'flow',
            flowCta: 'Confirm & Persist',
          })}
          readOnly={true}
        />
      </ToastProvider>,
    );
    expect(screen.queryByRole('button', { name: 'Confirm & Persist' })).toBeNull();

    rerender(
      <ToastProvider>
        <CanonicalSecondaryStencilView
          spec={makeBaseSpec({
            stencil: 'stream',
            events: [{ title: 'Packet approved', detail: 'Signed by Ana Ruiz', when: '2m ago' }],
          })}
          readOnly={false}
        />
      </ToastProvider>,
    );
    expect(screen.getByText('Packet approved')).toBeInTheDocument();

    rerender(
      <ToastProvider>
        <CanonicalSecondaryStencilView
          spec={makeBaseSpec({ stencil: 'ledger' })}
          readOnly={false}
        />
      </ToastProvider>,
    );
    expect(screen.queryByText('Packet approved')).toBeNull();
  });
});
