import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PhilIslandDock } from './PhilIslandDock';

const listOrgFlagsMock = vi.hoisted(() => vi.fn());
vi.mock('@api/domains/orgFeatureFlags', () => ({
  listOrgFeatureFlags: listOrgFlagsMock,
}));

// The sheet body is the full Phil workspace; stub it so this suite focuses on
// the dock chrome (pill bar, listening state, transcript card, sheet shell).
vi.mock('../../PhilView', () => ({
  default: () => <div data-testid="phil-view-stub" />,
}));

const setActiveConversationId = vi.hoisted(() => vi.fn());
const conversationState = vi.hoisted(() => ({
  conversations: [
    { id: 'c1', title: 'Fall appeal draft' },
    { id: 'c2', title: 'Board report' },
  ] as Array<Record<string, unknown>>,
  activeConversationId: 'c1' as string | null,
}));
vi.mock('@contexts/PhilConversationsContext', () => ({
  usePhilConversations: () => ({ ...conversationState, setActiveConversationId }),
}));

// Orb state reads PhilStateContext; pin it so no provider tree is needed.
vi.mock('./philOrbState', () => ({
  usePhilOrbState: () => 'idle',
  orbStatusLine: () => 'Ready when you are',
}));

// The arming hook has its own suite; drive the dock through a controllable stub.
const voiceState = vi.hoisted(() => ({
  isArmed: false,
  interimTranscript: '',
  available: true,
  toggle: vi.fn(),
}));
vi.mock('./usePhilIslandVoiceArming', () => ({
  usePhilIslandVoiceArming: () => ({ ...voiceState }),
}));

const storePhilHandoff = vi.hoisted(() => vi.fn());
vi.mock('../../hooks/philHandoff', () => ({
  storePhilHandoff: (handoff: unknown) => storePhilHandoff(handoff),
}));

const stagePhilFileHandoff = vi.hoisted(() => vi.fn());
vi.mock('../../hooks/philFileHandoff', () => ({
  stagePhilFileHandoff: (file: File) => stagePhilFileHandoff(file),
}));

const activeWorkspacePlaceholder = vi.hoisted(() => ({
  value: null as string | null,
}));
vi.mock('../pill-bar/useActiveWorkspacePlaceholder', () => ({
  useActiveWorkspacePlaceholder: () => activeWorkspacePlaceholder.value,
}));

const baseProps = {
  nonprofit: { id: 'org-1', name: 'Org' },
  user: { id: 'user-1' },
  tabId: 'grants',
  open: false,
  onOpenChange: vi.fn(),
};

describe('PhilIslandDock', () => {
  it('renders the bar idle: not listening, the mic not pressed', () => {
    voiceState.isArmed = false;
    voiceState.interimTranscript = '';
    render(<PhilIslandDock {...baseProps} />);
    expect(screen.getByTestId('phil-island-bar')).toHaveAttribute('data-listening', 'false');
    expect(screen.getByRole('button', { name: 'Talk to Phil' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.queryByTestId('phil-island-voice-transcript')).not.toBeInTheDocument();
  });

  it('reflects the armed state on the bar and mounts the transcript card', async () => {
    voiceState.isArmed = true;
    voiceState.interimTranscript = 'show me open grants';

    // Default ring_2 state (phil.live_voice on): mic button stays ready for inline live voice while transcript card mounts
    const { unmount } = render(<PhilIslandDock {...baseProps} />);
    expect(screen.getByTestId('phil-island-bar')).toHaveAttribute('data-listening', 'false');
    expect(screen.getByRole('button', { name: 'Talk to Phil' })).toHaveAttribute(
      'data-beacon',
      'idle',
    );
    expect(screen.getByTestId('phil-island-voice-transcript')).toHaveTextContent(
      'show me open grants',
    );
    unmount();

    // Per-org kill switch (phil.live_voice = false): bar reflects dictation arming state directly
    listOrgFlagsMock.mockResolvedValueOnce({
      data: [{ flag_key: 'phil.live_voice', enabled: false }],
      error: null,
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <PhilIslandDock {...baseProps} />
      </QueryClientProvider>,
    );
    await waitFor(() => {
      expect(screen.getByTestId('phil-island-bar')).toHaveAttribute('data-listening', 'true');
    });
    expect(screen.getByRole('button', { name: 'Stop listening' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByTestId('phil-island-voice-transcript')).toHaveTextContent(
      'show me open grants',
    );
  });

  /**
   * The bar is the composer (2026-10-27). Sending from it walks the same door
   * the voice transcript does: a new thread, the text staged through the
   * sessionStorage handoff with submitImmediately, and the sheet raised so its
   * PhilView consumes the handoff on mount and sends the first turn.
   */
  it('sends the typed text as the first turn of a new thread and opens the sheet', async () => {
    voiceState.isArmed = false;
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(<PhilIslandDock {...baseProps} onOpenChange={onOpenChange} />);
    await user.type(screen.getByRole('textbox', { name: 'Message Phil' }), 'Which grants close?');
    await user.keyboard('{Enter}');
    expect(setActiveConversationId).toHaveBeenCalledWith(null);
    expect(storePhilHandoff).toHaveBeenCalledWith({
      prompt: 'Which grants close?',
      submitImmediately: true,
    });
    expect(onOpenChange).toHaveBeenCalledWith(true);
  });

  it('reads the placeholder for the tab it sits on', () => {
    voiceState.isArmed = false;
    const { unmount } = render(<PhilIslandDock {...baseProps} tabId="home" />);
    expect(screen.getByPlaceholderText('Ask Phil anything')).toBeInTheDocument();
    unmount();
    render(<PhilIslandDock {...baseProps} tabId="grants:abc" />);
    expect(
      screen.getByPlaceholderText('Ask about a grant, a deadline, or a report'),
    ).toBeInTheDocument();
  });

  it('uses the active custom workspace blueprint placeholder when present', () => {
    voiceState.isArmed = false;
    activeWorkspacePlaceholder.value = 'Ask about placements, landlords, or funding';
    try {
      render(<PhilIslandDock {...baseProps} tabId="programs" />);
      expect(
        screen.getByPlaceholderText('Ask about placements, landlords, or funding'),
      ).toBeInTheDocument();
    } finally {
      activeWorkspacePlaceholder.value = null;
    }
  });

  /**
   * A file picked on the bar (2026-11-16) cannot ride sessionStorage, so it
   * waits in memory for the sheet. With text it goes with the first send; on
   * its own it opens the sheet with nothing sent.
   */
  it('stages a picked file with the text, and alone opens the sheet without sending', async () => {
    voiceState.isArmed = false;
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    storePhilHandoff.mockClear();
    stagePhilFileHandoff.mockClear();
    render(<PhilIslandDock {...baseProps} onOpenChange={onOpenChange} />);
    const receipt = new File(['%PDF'], 'receipt.pdf', { type: 'application/pdf' });
    await user.upload(screen.getByTestId('phil-island-file-input'), receipt);
    await user.type(screen.getByRole('textbox', { name: 'Message Phil' }), 'Log this gift');
    await user.keyboard('{Enter}');
    expect(stagePhilFileHandoff).toHaveBeenCalledWith(receipt);
    expect(storePhilHandoff).toHaveBeenCalledWith({
      prompt: 'Log this gift',
      submitImmediately: true,
    });

    storePhilHandoff.mockClear();
    stagePhilFileHandoff.mockClear();
    onOpenChange.mockClear();
    await user.upload(screen.getByTestId('phil-island-file-input'), receipt);
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(stagePhilFileHandoff).toHaveBeenCalledWith(receipt);
    expect(storePhilHandoff).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(true);
  });

  it('opens the sheet with the Phil view when open', () => {
    voiceState.isArmed = false;
    render(<PhilIslandDock {...baseProps} open />);
    expect(screen.getByTestId('phil-island-sheet')).toBeInTheDocument();
    expect(screen.getByTestId('phil-view-stub')).toBeInTheDocument();
  });

  it('keeps the transcript card as the listening affordance when the bar is hidden', () => {
    voiceState.isArmed = true;
    voiceState.interimTranscript = '';
    render(<PhilIslandDock {...baseProps} hideCapsule />);
    expect(screen.queryByTestId('phil-island-capsule')).not.toBeInTheDocument();
    expect(screen.getByTestId('phil-island-voice-transcript')).toBeInTheDocument();
  });

  it('hides the island pill bar on the phil workspace tab so only one composer bar renders', () => {
    voiceState.isArmed = false;
    render(<PhilIslandDock {...baseProps} tabId="phil" />);
    expect(screen.queryByTestId('phil-island-capsule')).not.toBeInTheDocument();
  });

  it('offers a trailing icon-only conversation opener for the live thread without a 3D orb or Resume pill', async () => {
    voiceState.isArmed = false;
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(<PhilIslandDock {...baseProps} onOpenChange={onOpenChange} />);
    const chip = screen.getByTestId('phil-island-capsule');
    expect(chip).toHaveAttribute('data-kind', 'idle');
    expect(chip).not.toHaveTextContent(/Resume/i);
    expect(screen.queryByTestId('phil-island-orb')).toBeNull();
    await user.click(chip);
    expect(onOpenChange).toHaveBeenCalledWith(true);
  });

  it('sets data-ml-chat-foot on team-chat so Team Chat owns the bottom edge, and clears it on leave or unmount', () => {
    voiceState.isArmed = false;
    const { rerender, unmount } = render(
      <PhilIslandDock {...baseProps} tabId="team-chat:general" />,
    );
    expect(document.documentElement).toHaveAttribute('data-ml-chat-foot', 'true');

    rerender(<PhilIslandDock {...baseProps} tabId="donors" />);
    expect(document.documentElement).not.toHaveAttribute('data-ml-chat-foot');

    rerender(<PhilIslandDock {...baseProps} tabId="team-chat" />);
    expect(document.documentElement).toHaveAttribute('data-ml-chat-foot', 'true');
    unmount();
    expect(document.documentElement).not.toHaveAttribute('data-ml-chat-foot');
  });
});

/**
 * One history (2026-11-13). The sheet used to keep a conversation list of its
 * own behind the history button, a second list beside the rail's Chats; now the
 * button hands off to the host, which opens the Chats window, and the sheet only
 * ever shows the thread.
 */
function renderDock(props: Partial<React.ComponentProps<typeof PhilIslandDock>> = {}) {
  return render(<PhilIslandDock {...baseProps} open {...props} />);
}

describe('PhilIslandDock conversation history', () => {
  it('shows the live thread and no list of its own', () => {
    renderDock({ onOpenHistory: vi.fn() });
    expect(screen.getByTestId('phil-view-stub')).toBeInTheDocument();
    expect(screen.queryByTestId('phil-island-back')).not.toBeInTheDocument();
    expect(screen.queryByText('Board report')).not.toBeInTheDocument();
  });

  it('hands the history button to the host, which opens the Chats window', async () => {
    const user = userEvent.setup();
    const onOpenHistory = vi.fn();
    setActiveConversationId.mockClear();
    renderDock({ onOpenHistory });
    await user.click(screen.getByTestId('phil-island-history'));
    expect(onOpenHistory).toHaveBeenCalledTimes(1);
    // The sheet stays on the thread; whether it closes is the host's call.
    expect(screen.getByTestId('phil-view-stub')).toBeInTheDocument();
    expect(setActiveConversationId).not.toHaveBeenCalled();
  });

  it('draws no history button when the host has nowhere to send it', () => {
    renderDock();
    expect(screen.queryByTestId('phil-island-history')).not.toBeInTheDocument();
    expect(screen.getByTestId('phil-island-close')).toBeInTheDocument();
  });
});

/**
 * The head used to read "Phil" on every sheet. You know it is Phil, you pressed
 * the Phil button; what you could not see was WHICH of your conversations you
 * were in, and that became a real gap once the rail's Chats button started
 * landing you in a thread chosen from a list of fourteen.
 */
describe('PhilIslandDock sheet title', () => {
  afterEach(() => {
    conversationState.activeConversationId = 'c1';
  });

  it('titles the sheet with the active conversation, Phil demoted below it', () => {
    renderDock();
    expect(screen.getByTestId('phil-island-title')).toHaveTextContent('Fall appeal draft');
    // The organization joined this line on 2026-09-04. Phil is still demoted
    // below the conversation, which is what this case exists to protect; the
    // second line now also says whose records are in scope. The status left
    // the head on 2026-11-12 (the reply carries its own thinking line).
    expect(screen.getByText('Phil · Org')).toBeInTheDocument();
  });

  it('follows the thread when the active conversation changes', () => {
    conversationState.activeConversationId = 'c2';
    renderDock();
    expect(screen.getByTestId('phil-island-title')).toHaveTextContent('Board report');
  });

  /** A brand new chat has no thread yet, so Phil's own name IS the honest title. */
  it('falls back to Phil when no conversation is active', () => {
    conversationState.activeConversationId = null;
    renderDock();
    expect(screen.getByTestId('phil-island-title')).toHaveTextContent('Phil');
    // And it is not said twice: the second line drops Phil and carries the
    // organization. The no-repeat rule is the invariant here.
    expect(screen.queryByText(/^Phil · /)).not.toBeInTheDocument();
    expect(screen.getByTestId('phil-island-title').nextElementSibling).toHaveTextContent(/^Org$/);
  });
});
