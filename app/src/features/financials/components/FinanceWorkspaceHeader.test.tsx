import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FinanceWorkspaceHeader } from './FinanceWorkspaceHeader';

describe('FinanceWorkspaceHeader', () => {
  it('presents one page heading, its job, and a labelled status summary', () => {
    render(
      <FinanceWorkspaceHeader
        title="Money In"
        job="Record incoming money and resolve anything that is not coded."
        statusSummary={<span>2 items need review</span>}
      />,
    );

    const heading = screen.getByRole('heading', { level: 2, name: 'Money In' });
    const header = heading.closest('header');
    expect(header).toHaveAttribute('aria-labelledby', heading.id);
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
    expect(screen.getByText(/Record incoming money/)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Workspace status' })).toHaveTextContent(
      '2 items need review',
    );
  });

  it('keeps the Phil handoff before the single primary action', async () => {
    const openPhil = vi.fn();
    const record = vi.fn();
    render(
      <FinanceWorkspaceHeader
        title="Money In"
        job="Record incoming money."
        philAction={<button onClick={openPhil}>Ask Phil about Money In</button>}
        primaryAction={<button onClick={record}>Record money</button>}
      />,
    );

    const actions = screen.getByRole('navigation', { name: 'Page actions' });
    const buttons = within(actions).getAllByRole('button');
    expect(buttons.map((button) => button.textContent)).toEqual([
      'Ask Phil about Money In',
      'Record money',
    ]);

    const user = userEvent.setup();
    await user.click(buttons[0]);
    await user.click(buttons[1]);
    expect(openPhil).toHaveBeenCalledOnce();
    expect(record).toHaveBeenCalledOnce();
  });

  it('keeps mobile semantic order as copy, status, then actions', () => {
    render(
      <FinanceWorkspaceHeader
        title="Funds"
        job="Know what each balance can support."
        statusSummary="Current through today"
        primaryAction={<button>Review funds</button>}
      />,
    );

    const heading = screen.getByRole('heading', { name: 'Funds' });
    const status = screen.getByRole('region', { name: 'Workspace status' });
    const actions = screen.getByRole('navigation', { name: 'Page actions' });
    expect(heading.compareDocumentPosition(status) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(status.compareDocumentPosition(actions) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
