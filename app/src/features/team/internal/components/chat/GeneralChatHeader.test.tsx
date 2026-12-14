import { createPortal } from 'react-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import GeneralChatHeader from './GeneralChatHeader';

describe('GeneralChatHeader', () => {
  it('exposes the team-chat-header-actions slot on the right side of the header', () => {
    const onToggleMembers = vi.fn();
    render(
      <GeneralChatHeader
        title="general"
        isDm={false}
        memberCount={4}
        unreadCount={2}
        showMembersToggle
        onToggleMembers={onToggleMembers}
        baseSurface
      />,
    );

    const actions = screen.getByTestId('team-chat-header-actions');
    expect(actions).toBeInTheDocument();
    expect(actions).toContainElement(screen.getByTestId('team-chat-info-toggle'));

    const { unmount } = render(createPortal(<button type="button">Refresh</button>, actions));
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeInTheDocument();
    unmount();
  });

  it('keeps ChatPhilAside unmounted by default, opens it from the 44px info toggle, and closes on Escape or outside click', () => {
    render(
      <div>
        <div data-testid="outside-region">Outside</div>
        <GeneralChatHeader
          title="general"
          isDm={false}
          memberCount={3}
          unreadCount={0}
          baseSurface
        />
      </div>,
    );

    const toggle = screen.getByTestId('team-chat-info-toggle');
    expect(toggle).toHaveAttribute('aria-label', 'Room encryption and Phil');
    expect(toggle).toHaveAttribute('title', 'Room encryption and Phil');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle.style.width).toBe('44px');
    expect(toggle.style.height).toBe('44px');
    expect(screen.queryByTestId('team-chat-phil-aside')).toBeNull();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const aside = screen.getByTestId('team-chat-phil-aside');
    expect(aside).toBeInTheDocument();
    expect(aside).toHaveTextContent('Encrypted at rest');
    expect(aside).toHaveTextContent('Bring a message to Phil');

    fireEvent.mouseDown(aside);
    expect(screen.getByTestId('team-chat-phil-aside')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('team-chat-phil-aside')).toBeNull();

    fireEvent.click(toggle);
    expect(screen.getByTestId('team-chat-phil-aside')).toBeInTheDocument();

    fireEvent.mouseDown(screen.getByTestId('outside-region'));
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('team-chat-phil-aside')).toBeNull();
  });
});
