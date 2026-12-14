import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { DEMO_SECTION_ID } from './demoAnchor';
import HomepageFinanceDemo from './HomepageFinanceDemo';

describe('HomepageFinanceDemo', () => {
  it('labels the fictional workspace as an interactive demonstration', () => {
    render(<HomepageFinanceDemo />);

    expect(screen.getByText('Interactive demonstration')).toBeInTheDocument();
    expect(screen.getByText('Christina Alvarez')).toBeInTheDocument();
  });

  it('puts no copy around the frame: the heading survives only for assistive tech', () => {
    render(<HomepageFinanceDemo />);

    const heading = screen.getByRole('heading', {
      name: 'See the whole organization before the next question arrives.',
    });
    expect(heading.className).toMatch(/srOnly/);
    expect(screen.queryByText(/your workspace is already built/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/explore christina/i)).not.toBeInTheDocument();
  });

  it('mirrors the real workspace primaries and the can-we-operate headline', () => {
    render(<HomepageFinanceDemo />);

    for (const name of [/overview/i, /money in/i, /spending/i, /funds/i, /reporting/i]) {
      expect(screen.getByRole('tab', { name })).toBeInTheDocument();
    }
    expect(screen.getByText('Can we operate')).toBeInTheDocument();
    expect(screen.getAllByText('Available to operate').length).toBeGreaterThan(0);
  });

  it('heads the plate with the rail label, not a longer synonym', () => {
    render(<HomepageFinanceDemo />);
    expect(screen.getByRole('heading', { level: 3, name: 'Finance' })).toBeInTheDocument();
  });

  it('switches the populated finance view without leaving the homepage', () => {
    render(<HomepageFinanceDemo />);

    fireEvent.click(screen.getByRole('tab', { name: /money in/i }));
    expect(screen.getByText('Money arriving')).toBeInTheDocument();
    expect(screen.getByText(/\$184,260 received this quarter/)).toBeInTheDocument();
  });

  it('treats money flow bands as doors into the matching workplace', () => {
    render(<HomepageFinanceDemo />);

    fireEvent.click(screen.getByRole('button', { name: /individual gifts/i }));
    expect(screen.getByRole('tab', { name: /money in/i })).toHaveAttribute('aria-selected', 'true');
  });

  it('approving a staged match updates the inbox count and the Phil dock', () => {
    render(<HomepageFinanceDemo />);

    fireEvent.click(screen.getByRole('tab', { name: /spending/i }));
    expect(screen.getByText('3 to confirm')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /approve smart & final match/i }));
    expect(screen.getByText('2 to confirm')).toBeInTheDocument();
    expect(screen.getByText('2 waiting for your approval')).toBeInTheDocument();
  });

  it('clears the inbox into an honest empty state once every match is approved', () => {
    render(<HomepageFinanceDemo />);

    fireEvent.click(screen.getByRole('tab', { name: /spending/i }));
    fireEvent.click(screen.getByRole('button', { name: /approve smart & final match/i }));
    fireEvent.click(screen.getByRole('button', { name: /approve city recreation dept match/i }));
    fireEvent.click(screen.getByRole('button', { name: /approve pg&e match/i }));
    expect(screen.getAllByText('Inbox clear').length).toBeGreaterThan(0);
    expect(screen.getByText('All caught up')).toBeInTheDocument();
  });

  it('opens Phil staged approvals and keeps human approval explicit', () => {
    render(<HomepageFinanceDemo />);

    fireEvent.click(screen.getByRole('button', { name: /3 waiting for your approval/i }));
    expect(screen.getByText(/no money moves until christina approves it/i)).toBeInTheDocument();
    expect(
      screen.getByText(/every staged action stays editable and reversible/i),
    ).toBeInTheDocument();
  });

  it('sends an owed receipt without leaving the ledger', () => {
    render(<HomepageFinanceDemo />);

    fireEvent.click(screen.getByRole('tab', { name: /money in/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Send receipt' }));
    expect(screen.queryByText('Receipt owed')).not.toBeInTheDocument();
  });

  it('supports arrow-key navigation across finance views', () => {
    render(<HomepageFinanceDemo />);

    fireEvent.keyDown(screen.getByRole('tab', { name: /overview/i }), { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: /money in/i })).toHaveAttribute('aria-selected', 'true');
  });

  it('counts every open item on the needs-you card from shared demo state', () => {
    render(<HomepageFinanceDemo />);

    expect(screen.getByText('9 open')).toBeInTheDocument();
    expect(screen.getByText('Confirm 3 expense matches')).toBeInTheDocument();
    expect(screen.getByText('Send 1 gift receipt')).toBeInTheDocument();
  });

  it('marks the board narrative reviewed and finishes the packet', () => {
    render(<HomepageFinanceDemo initialView="reporting" />);

    expect(screen.getByText('Board packet, 92% ready')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Mark reviewed' }));
    expect(screen.getByText('Board packet, 100% ready')).toBeInTheDocument();
    expect(screen.getByText('Reviewed by Christina today')).toBeInTheDocument();
  });

  it('shows the real rail: the workspace doors with Finance lit, the tools, the person', () => {
    render(<HomepageFinanceDemo />);

    const rail = screen.getByRole('complementary', { name: /workspace navigation preview/i });
    for (const label of [
      'Home',
      'Grants',
      'Donors',
      'Giving Map',
      'Programs',
      'Memory',
      'Files',
      'Chat',
    ]) {
      expect(within(rail).getByText(label)).toBeInTheDocument();
    }
    expect(within(rail).getByText('Finance').closest('button')).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(rail).getByText('Executive Director')).toBeInTheDocument();
  });

  it('leaves Events off the rail: it is reserved for the higher tiers', () => {
    render(<HomepageFinanceDemo />);
    const rail = screen.getByRole('complementary', { name: /workspace navigation preview/i });
    expect(within(rail).queryByText('Events')).not.toBeInTheDocument();
  });

  it('opens Donors from the rail with its real primaries and the Today signals', () => {
    render(<HomepageFinanceDemo />);

    const rail = screen.getByRole('complementary', { name: /workspace navigation preview/i });
    fireEvent.click(within(rail).getByText('Donors'));
    expect(screen.getByRole('heading', { level: 3, name: 'Donors' })).toBeInTheDocument();
    for (const name of [/today/i, /people/i, /outreach/i, /reports/i]) {
      expect(screen.getByRole('tab', { name })).toBeInTheDocument();
    }
    expect(screen.getByText('Needs attention')).toBeInTheDocument();
    expect(screen.getByText('Mike Wells')).toBeInTheDocument();
  });

  it('opens Grants and Programs with the primaries the product shows', () => {
    render(<HomepageFinanceDemo initialWorkspace="grants" />);
    for (const name of [/pipeline/i, /library/i, /governance/i]) {
      expect(screen.getByRole('tab', { name })).toBeInTheDocument();
    }
    expect(screen.getByText('City Youth Fund')).toBeInTheDocument();

    const rail = screen.getByRole('complementary', { name: /workspace navigation preview/i });
    fireEvent.click(within(rail).getByText('Programs'));
    for (const name of [/^programs$/i, /campaigns/i, /beneficiaries/i, /portfolio/i]) {
      expect(screen.getByRole('tab', { name })).toBeInTheDocument();
    }
    expect(screen.getByText('Youth housing')).toBeInTheDocument();
  });

  it('a thank-you approved from the Phil dock is the same row queued on the Donors Today tab', () => {
    render(<HomepageFinanceDemo initialWorkspace="donors" initialPhilOpen />);

    expect(screen.getByText('2 waiting for your approval')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Approve Mike Wells thank-you' }));
    expect(screen.getByText('1 waiting for your approval')).toBeInTheDocument();
    expect(screen.getAllByText('Thanks queued').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Queue thanks: Mike Wells' })).toBeNull();
  });

  it('remembers each door’s tab when a visitor switches between them', () => {
    render(<HomepageFinanceDemo initialWorkspace="grants" />);

    fireEvent.click(screen.getByRole('tab', { name: /library/i }));
    const rail = screen.getByRole('complementary', { name: /workspace navigation preview/i });
    fireEvent.click(within(rail).getByText('Donors'));
    fireEvent.click(within(rail).getByText('Grants'));
    expect(screen.getByRole('tab', { name: /library/i })).toHaveAttribute('aria-selected', 'true');
  });

  it('is the section the hero cue scrolls to', () => {
    render(<HomepageFinanceDemo />);

    expect(document.getElementById(DEMO_SECTION_ID)).toBe(
      screen.getByRole('region', { name: /see the whole organization/i }),
    );
  });
});
