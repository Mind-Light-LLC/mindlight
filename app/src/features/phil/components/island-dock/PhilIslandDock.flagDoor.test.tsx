import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';

/**
 * The open island's head carries history and close, and nothing else.
 *
 * Until 2026-11-12 it was also the third door into Flag it (T422), drawn
 * whenever a host was listening, beside a New conversation plus. The founder
 * removed both: neither made sense in Phil's header. Flag it keeps its other
 * doors (the error card, and Suggest a feature under a reply Phil could not
 * finish) and a new chat starts from the Chats window. These cases pin the
 * absence at the dock, where the door used to be decided, with a host
 * listening, so a door gated on the bus cannot quietly come back.
 */
const openFlagIt = vi.fn();
const hasFlagItHost = vi.fn(() => true);
vi.mock('@features/flags', () => ({
  hasFlagItHost: () => hasFlagItHost(),
  openFlagIt: (...args: unknown[]) => openFlagIt(...args),
}));

// The sheet body is the full Phil workspace; stub it as the dock's own suite does.
vi.mock('../../PhilView', () => ({
  default: () => <div data-testid="phil-view-stub" />,
}));
vi.mock('@contexts/PhilConversationsContext', () => ({
  usePhilConversations: () => ({
    conversations: [],
    activeConversationId: null,
    setActiveConversationId: vi.fn(),
  }),
}));
// Mid-turn, so the old head would have said "Working on it" beside the orb.
vi.mock('./philOrbState', () => ({
  usePhilOrbState: () => 'thinking',
  orbStatusLine: () => 'Working on it',
}));
vi.mock('./usePhilIslandVoiceArming', () => ({
  usePhilIslandVoiceArming: () => ({ isArmed: false, interimTranscript: '', available: true }),
}));

import { PhilIslandDock } from './PhilIslandDock';

const baseProps = {
  nonprofit: { id: 'org-1', name: 'Hope Harbor' },
  user: { id: 'user-1' },
  tabId: 'grants',
  onOpenChange: vi.fn(),
};

const sheet = () => screen.getByRole('dialog', { name: 'Phil' });

describe('PhilIslandDock head controls', () => {
  beforeEach(() => {
    resetOverlayRuntime();
    openFlagIt.mockReset();
    hasFlagItHost.mockReturnValue(true);
  });
  afterEach(() => resetOverlayRuntime());

  it('draws no Flag it door and no New conversation plus, even with a host listening', () => {
    render(<PhilIslandDock {...baseProps} open />);
    const head = within(sheet());
    expect(head.queryByRole('button', { name: 'Flag it' })).not.toBeInTheDocument();
    expect(head.queryByRole('button', { name: 'New conversation' })).not.toBeInTheDocument();
    expect(openFlagIt).not.toHaveBeenCalled();
  });

  it('names the organization in the head and leaves the working status to the reply', () => {
    render(<PhilIslandDock {...baseProps} open />);
    const subtitle = screen.getByTestId('phil-island-title').nextElementSibling;
    expect(subtitle).toHaveTextContent(/^Hope Harbor$/);
    expect(sheet()).not.toHaveTextContent('Working on it');
    expect(sheet().querySelector('[data-orb]')).toBeNull();
  });

  it('opens focused on history, and Tab goes straight to Close', async () => {
    const user = userEvent.setup();
    render(<PhilIslandDock {...baseProps} open onOpenHistory={vi.fn()} />);
    expect(screen.getByTestId('phil-island-history')).toHaveFocus();
    await user.tab();
    expect(screen.getByTestId('phil-island-close')).toHaveFocus();
  });

  it('leaves the capsule reading its status, with no door on it', () => {
    render(<PhilIslandDock {...baseProps} open={false} />);
    expect(screen.getByTestId('phil-island-capsule')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Flag it' })).not.toBeInTheDocument();
  });
});
