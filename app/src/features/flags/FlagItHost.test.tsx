import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MemoryRouter, useLocation } from 'react-router';
import { zIndex } from '@styles/tokens';
import type { FlagEvidence } from './evidence';

const createFlag = vi.fn();
const listMyFlags = vi.fn();
vi.mock('@api', () => ({
  FLAG_LINE_MAX: 500,
  flagsApi: {
    createFlag: (...args: unknown[]) => createFlag(...args),
    listMyFlags: (...args: unknown[]) => listMyFlags(...args),
    closeFlag: vi.fn(),
    incidentCounts: vi.fn(),
  },
}));
vi.mock('@contexts/AuthContext', () => ({ useAuthSession: () => ({ user: { id: 'user-1' } }) }));

import { FlagItHost } from './FlagItHost';
import { openFlagIt } from './flagItBus';
import { FLAG_TRAIL_EVENT } from './FlagTrailPane';

/** What a door hands over; the host scrubs it, so the email below never reaches the row. */
const DOOR: FlagEvidence = {
  route: '/dashboard',
  release: 'rel-1',
  correlation_id: 'corr-1',
  sentry_event_id: null,
  error: 'Deadline reads Sep 31 for priya@riverbend.org',
  recent_failed_calls: [{ functionName: 'grant-api', status: 500, at: '2026-09-17T00:00:00Z' }],
  user_agent: 'test',
  viewport: '1200x800',
};
const SCRUBBED = { ...DOOR, error: 'Deadline reads Sep 31 for [redacted]' };
const FLAG_ID = '8c2f41d0-1a2b-4c3d-8e4f-000000000000';

/** The router's own view of the search, which is what the tab hooks rebuild from. */
function SearchProbe(): JSX.Element {
  return <output data-testid="search">{useLocation().search}</output>;
}

/** The host lives under the dashboard route, so it mounts inside a router, at the given URL. */
function mount(url: string, nonprofitId: string | null = 'org-1') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <FlagItHost nonprofitId={nonprofitId} />
      <SearchProbe />
    </MemoryRouter>,
  );
}

function open(nonprofitId: string | null = 'org-1') {
  mount('/dashboard/org-1?tab=home', nonprofitId);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  act(() => openFlagIt({ source: 'error_card', evidence: DOOR }));
  return screen.getByRole('dialog', { name: 'Flag it' });
}
const line = () => screen.getByLabelText('What happened?');
const radio = (name: string) => screen.getByRole('radio', { name });
const sendButton = () => screen.getByRole('button', { name: /Send it|Sending/ });
const search = () => screen.getByTestId('search').textContent;

/** How many times the trail was asked to open: the door must knock exactly once. */
let trailOpens = 0;
const countTrailOpen = () => {
  trailOpens += 1;
};

beforeEach(() => {
  createFlag.mockReset();
  listMyFlags.mockReset().mockResolvedValue({ data: [], error: null });
  trailOpens = 0;
  window.addEventListener(FLAG_TRAIL_EVENT, countTrailOpen);
});
afterEach(() => window.removeEventListener(FLAG_TRAIL_EVENT, countTrailOpen));

describe('FlagItHost', () => {
  it('prefills a Phil feature idea for review and writes only after Send it', async () => {
    const user = userEvent.setup();
    mount('/dashboard/org-1?tab=phil');
    act(() =>
      openFlagIt({
        source: 'phil',
        suggestedLine: 'Compare two grant budgets',
        suggestedSeverity: 'idea',
      }),
    );

    expect(line()).toHaveValue('Compare two grant budgets');
    expect(radio('An idea')).toHaveAttribute('aria-checked', 'true');
    expect(createFlag).not.toHaveBeenCalled();

    await user.clear(line());
    await user.type(line(), 'Compare restricted grant budgets');
    createFlag.mockResolvedValue({ data: { id: FLAG_ID }, error: null });
    await user.click(sendButton());

    expect(createFlag).toHaveBeenCalledWith(
      expect.objectContaining({
        severity: 'idea',
        line: 'Compare restricted grant budgets',
      }),
    );
    expect(await screen.findByText('Flag 8c2f41d0')).toBeInTheDocument();
  });

  it('opens on the bus as the labelled sheet; Send stays disabled without a line and a severity', async () => {
    const user = userEvent.setup();
    open();
    expect(screen.getByRole('heading', { name: 'Flag it' })).toBeInTheDocument();
    expect(Number(screen.getByTestId('flag-it-sheet').style.zIndex)).toBe(zIndex.workspaceDialog);
    expect(sendButton()).toBeDisabled();
    await user.type(line(), 'The card says Sep 31');
    expect(screen.getByText('20 / 500')).toBeInTheDocument();
    expect(sendButton()).toBeDisabled();
    await user.click(radio('Small thing'));
    expect(sendButton()).toBeEnabled();
    await user.clear(line());
    expect(sendButton()).toBeDisabled();
  });

  it('sends once with the scrubbed evidence and the credit box, then shows the receipt politely', async () => {
    const user = userEvent.setup();
    createFlag.mockResolvedValue({
      data: { id: '8c2f41d0-0000-4000-8000-000000000000' },
      error: null,
    });
    open();
    await user.type(line(), 'The card says Sep 31');
    await user.click(radio("I'm stuck"));
    await user.click(screen.getByRole('checkbox', { name: 'Credit me on the changelog' }));
    await user.click(sendButton());
    expect(createFlag).toHaveBeenCalledTimes(1);
    expect(createFlag).toHaveBeenCalledWith({
      nonprofitId: 'org-1',
      reporterId: 'user-1',
      severity: 'stuck',
      line: 'The card says Sep 31',
      evidence: SCRUBBED,
      creditOptIn: true,
    });
    const receipt = screen.getByTestId('flag-receipt');
    expect(receipt).toHaveAttribute('aria-live', 'polite');
    await waitFor(() =>
      expect(
        within(receipt).getByText('Received. We will write to you at each step.'),
      ).toBeInTheDocument(),
    );
    expect(within(receipt).getByText('Flag 8c2f41d0')).toBeInTheDocument();
    expect(screen.queryByLabelText('What happened?')).not.toBeInTheDocument();
  });

  it('a failed insert shows the retry line and keeps the words', async () => {
    const user = userEvent.setup();
    createFlag.mockResolvedValue({ data: null, error: new Error('permission denied') });
    open();
    await user.type(line(), 'Still broken');
    await user.click(radio('An idea'));
    await user.click(sendButton());
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'That did not send. Your words are still here. Try again.',
    );
    expect(line()).toHaveValue('Still broken');
    expect(sendButton()).toBeEnabled();
  });

  it('the evidence block lists what is attached and renders no editable control', () => {
    open();
    const block = screen.getByTestId('flag-evidence');
    for (const text of ['/dashboard', 'rel-1', 'corr-1', 'grant-api (500)', '[redacted]']) {
      expect(block).toHaveTextContent(text);
    }
    expect(block).not.toHaveTextContent('priya@riverbend.org');
    expect(block).toHaveTextContent(
      'We attach this so the fix lands faster. Nothing you did not type.',
    );
    for (const role of ['textbox', 'checkbox', 'button', 'combobox', 'radio']) {
      expect(within(block).queryAllByRole(role)).toHaveLength(0);
    }
  });

  it('the severity group moves and selects with the arrow keys, and Escape closes', async () => {
    const user = userEvent.setup();
    open();
    const group = screen.getByRole('radiogroup', { name: 'Is this stopping your work?' });
    expect(
      within(group)
        .getAllByRole('radio')
        .map((r) => r.textContent),
    ).toEqual(["I'm stuck", 'I can work around it', 'Small thing', 'An idea']);
    radio("I'm stuck").focus();
    await user.keyboard('{ArrowRight}');
    expect(radio('I can work around it')).toHaveAttribute('aria-checked', 'true');
    expect(radio('I can work around it')).toHaveFocus();
    await user.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(radio('An idea')).toHaveAttribute('aria-checked', 'true');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('with no organization the sheet opens, says so, and Send stays disabled', async () => {
    const user = userEvent.setup();
    open(null);
    expect(screen.getByText('Pick an organization first')).toBeInTheDocument();
    await user.type(line(), 'Anything');
    await user.click(radio('Small thing'));
    expect(sendButton()).toBeDisabled();
  });

  it('the receipt Your flags link opens the trail and closes the receipt', async () => {
    const user = userEvent.setup();
    createFlag.mockResolvedValue({ data: { id: FLAG_ID }, error: null });
    open();
    await user.type(line(), 'The card says Sep 31');
    await user.click(radio('Small thing'));
    await user.click(sendButton());
    const receipt = screen.getByTestId('flag-receipt');
    const link = await within(receipt).findByRole('button', { name: 'Your flags' });
    expect(trailOpens).toBe(0);
    expect(screen.queryByRole('dialog', { name: 'Your flags' })).not.toBeInTheDocument();

    await user.click(link);
    expect(trailOpens).toBe(1);
    const trail = screen.getByRole('dialog', { name: 'Your flags' });
    expect(within(trail).getByRole('heading', { name: 'Your flags' })).toBeInTheDocument();
    expect(listMyFlags).toHaveBeenCalledWith('org-1');
    expect(Number(screen.getByTestId('flag-trail-sheet').style.zIndex)).toBe(
      zIndex.workspaceDialog,
    );
    expect(trail.style.background).toBe('var(--ml-glass-overlay-bg-solid, #ffffff)');
    // The receipt closes with the trail, so its grey line cannot show through the list.
    expect(screen.queryByRole('dialog', { name: 'Flag it' })).not.toBeInTheDocument();
    expect(
      screen.queryByText('Received. We will write to you at each step.'),
    ).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(createFlag).toHaveBeenCalledTimes(1);
  });

  it("the email's link opens Your flags once and leaves the URL without its two keys", async () => {
    const user = userEvent.setup();
    mount(`/dashboard/org-1?flags=${FLAG_ID}&answer=fixed&tab=donors%3Asegments`);
    expect(screen.getByRole('dialog', { name: 'Your flags' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Flag it' })).not.toBeInTheDocument();
    expect(listMyFlags).toHaveBeenCalledWith('org-1');
    // The other pair is kept as written; a refresh here would open nothing.
    await waitFor(() => expect(search()).toBe('?tab=donors%3Asegments'));
    expect(trailOpens).toBe(1);
    // Nothing was closed or reopened by the link: the two words stay the only write.
    expect(createFlag).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trailOpens).toBe(1);
    expect(search()).toBe('?tab=donors%3Asegments');
  });

  it('an unrelated URL, or a flags value that is not a UUID, opens nothing and is left alone', () => {
    const plain = mount('/dashboard/org-1?tab=home');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(search()).toBe('?tab=home');
    plain.unmount();

    mount('/dashboard/org-1?tab=home&flags=not-a-uuid&answer=fixed');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(search()).toBe('?tab=home&flags=not-a-uuid&answer=fixed');
    expect(trailOpens).toBe(0);
    expect(listMyFlags).not.toHaveBeenCalled();
  });
});
