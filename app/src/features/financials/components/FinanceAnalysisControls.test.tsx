import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  defaultAnalysisLayout,
  type FinanceAnalysisLayout,
  type FinanceAnalysisPanelDefinition,
  type FinanceAnalysisScope,
} from '../utils/optionalAnalysisModel';
import { FinanceAnalysisControls } from './FinanceAnalysisControls';

const panels: readonly FinanceAnalysisPanelDefinition[] = [
  {
    id: 'source-mix',
    page: 'money-in',
    label: 'Revenue source mix',
    description: 'Compare recorded sources.',
    defaultVisible: true,
  },
  {
    id: 'monthly-trend',
    page: 'money-in',
    label: 'Monthly trend',
    description: 'Review change over time.',
    defaultVisible: false,
  },
];

const scope: FinanceAnalysisScope = {
  page: 'money-in',
  panels,
  corePanelIds: ['recorded-revenue'],
};

function Harness({ initial = defaultAnalysisLayout(scope) }: { initial?: FinanceAnalysisLayout }) {
  const [layout, setLayout] = React.useState(initial);
  return (
    <FinanceAnalysisControls
      page="money-in"
      panels={panels}
      corePanelIds={scope.corePanelIds}
      layout={layout}
      onChange={setLayout}
    />
  );
}

describe('FinanceAnalysisControls', () => {
  it('shows optional analysis only and excludes core operational panels', () => {
    render(<Harness />);

    expect(screen.getByRole('region', { name: 'Customize analysis' })).toBeInTheDocument();
    expect(screen.getByText('Revenue source mix')).toBeInTheDocument();
    expect(screen.getByText('Monthly trend')).toBeInTheDocument();
    expect(screen.queryByText('recorded-revenue')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hide Revenue source mix' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('hides and shows an optional panel with native keyboard controls', async () => {
    render(<Harness />);
    const user = userEvent.setup();
    const toggle = screen.getByRole('button', { name: 'Hide Revenue source mix' });

    toggle.focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('button', { name: 'Show Revenue source mix' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.getByRole('status')).toHaveTextContent('Revenue source mix is now hidden.');

    await user.keyboard(' ');
    expect(screen.getByRole('button', { name: 'Hide Revenue source mix' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('reorders with keyboard activation and retains focus on the moved control', async () => {
    render(<Harness />);
    const user = userEvent.setup();
    const moveDown = screen.getByRole('button', { name: 'Move Revenue source mix down' });

    moveDown.focus();
    await user.keyboard('{Enter}');

    const items = screen.getAllByRole('listitem');
    expect(within(items[0]).getByText('Monthly trend')).toBeInTheDocument();
    expect(within(items[1]).getByText('Revenue source mix')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Move Revenue source mix up' })).toHaveFocus();
    expect(screen.getByRole('status')).toHaveTextContent('Revenue source mix moved down.');
  });

  it('resets visibility and order to the declared defaults', async () => {
    render(
      <Harness
        initial={{
          version: 1,
          orderedIds: ['monthly-trend', 'source-mix'],
          visibleIds: ['monthly-trend'],
        }}
      />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Reset' }));

    const items = screen.getAllByRole('listitem');
    expect(within(items[0]).getByText('Revenue source mix')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hide Revenue source mix' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show Monthly trend' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();
  });

  it('emits a normalized controlled layout and no persistence side effect', async () => {
    const onChange = vi.fn();
    render(
      <FinanceAnalysisControls
        page="money-in"
        panels={panels}
        corePanelIds={scope.corePanelIds}
        layout={defaultAnalysisLayout(scope)}
        onChange={onChange}
      />,
    );

    await userEvent.setup().click(screen.getByRole('button', { name: 'Show Monthly trend' }));
    expect(onChange).toHaveBeenCalledWith({
      version: 1,
      orderedIds: ['source-mix', 'monthly-trend'],
      visibleIds: ['source-mix', 'monthly-trend'],
    });
  });
});
