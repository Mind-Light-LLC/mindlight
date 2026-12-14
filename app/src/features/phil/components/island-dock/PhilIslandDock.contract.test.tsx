import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { zIndex } from '@styles/tokens';
import { focusableWithin, resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';

// One past conversation, so the bar draws its Resume chip (the capsule).
vi.mock('@contexts/PhilConversationsContext', () => ({
  usePhilConversations: () => ({
    conversations: [{ id: 'c1', title: 'Fall appeal draft' }],
    activeConversationId: null,
    setActiveConversationId: vi.fn(),
  }),
}));
vi.mock('../../PhilView', () => ({
  default: () => (
    <div>
      <input aria-label="Message Phil" />
      <button type="button">Send</button>
    </div>
  ),
}));
vi.mock('./PhilIslandSheetHead', () => ({
  PhilIslandSheetHead: ({ onClose }: { onClose: () => void }) => (
    <button type="button" onClick={onClose}>
      Close sheet
    </button>
  ),
}));
vi.mock('../../utils/conversationDisplayTitle', () => ({
  resolveConversationSidebarTitle: () => '',
}));
vi.mock('../../contexts/PhilHostWorkspaceContext', () => ({
  PhilHostWorkspaceProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('../../contexts/PhilFirstTurnContext', () => ({
  PhilFirstTurnProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('../../shell/navigation', () => ({ accentForTab: () => '#000' }));
vi.mock('../workspace-chat-dock/workspaceChatDockModel', () => ({
  rootWorkspaceTabId: (id: string) => id,
  workspaceTabEntityId: () => null,
}));
vi.mock('../../runtime/philManifest.generated', () => ({ PHIL_CAPABILITY_INDEX: [] }));
vi.mock('./IslandVoiceTranscript', () => ({ IslandVoiceTranscript: () => null }));
vi.mock('./philOrbState', () => ({
  orbStatusLine: () => '',
  usePhilOrbState: () => 'idle',
}));
vi.mock('./useOrbReaction', () => ({
  useOrbReaction: () => ({ reaction: null, react: vi.fn() }),
}));
vi.mock('./usePhilIslandVoiceArming', () => ({
  usePhilIslandVoiceArming: () => ({ isArmed: false, interimTranscript: '' }),
}));

import { PhilIslandDock } from './PhilIslandDock';

/**
 * The Phil island sheet on the Modal contract (D1.1c). The dock's own suite
 * (`PhilIslandDock.test.tsx`) covers the capsule, the voice state and the
 * pane round trip; this one covers the dismissal contract.
 */

beforeEach(() => resetOverlayRuntime());
afterEach(() => resetOverlayRuntime());

function renderDock(open: boolean, onOpenChange = vi.fn()) {
  const utils = render(
    <PhilIslandDock
      nonprofit={{ id: 'org-1', name: 'Hope Harbor' }}
      tabId="home"
      open={open}
      onOpenChange={onOpenChange}
    />,
  );
  return { ...utils, onOpenChange };
}

describe('PhilIslandDock sheet contract', () => {
  it('shows only the capsule while closed', () => {
    renderDock(false);
    expect(screen.getByTestId('phil-island-capsule')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens as a labelled modal dialog on the modal rung, focused on its first control', () => {
    renderDock(true);
    const sheet = screen.getByRole('dialog', { name: 'Phil' });
    expect(sheet).toHaveAttribute('aria-modal', 'true');
    expect(Number(sheet.style.zIndex)).toBe(zIndex.modal + 1);
    expect(Number(screen.getByRole('button', { name: 'Close Phil' }).style.zIndex)).toBe(
      zIndex.modal,
    );
    expect(screen.getByRole('button', { name: 'Close sheet' })).toHaveFocus();
  });

  it('closes on Escape', () => {
    const { onOpenChange } = renderDock(true);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('keeps Tab inside the sheet', () => {
    renderDock(true);
    const items = focusableWithin(screen.getByRole('dialog'));
    const first = items[0];
    const last = items[items.length - 1];
    expect(items.length).toBeGreaterThan(1);
    last.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(first).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(last).toHaveFocus();
  });

  it('returns focus to the capsule that opened it', async () => {
    function Host() {
      const [open, setOpen] = React.useState(false);
      return (
        <PhilIslandDock
          nonprofit={{ id: 'org-1' }}
          tabId="home"
          open={open}
          onOpenChange={setOpen}
        />
      );
    }
    render(<Host />);
    const capsule = screen.getByTestId('phil-island-capsule');
    capsule.focus();
    await act(async () => {
      fireEvent.click(capsule);
    });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await act(async () => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(capsule).toHaveFocus();
  });
});
