import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PhilIslandSheetHead } from './PhilIslandSheetHead';

/**
 * The sheet's second line. It named who was working and what thread you were
 * in, and never whose records were in scope. These cases pin the organization
 * onto that line for every combination, and pin the separator behaviour: the
 * line is joined from the parts that are present, so no combination renders a
 * dangling middot.
 */

const base = {
  conversationTitle: null,
  onOpenHistory: vi.fn(),
  onClose: vi.fn(),
};

function subtitle(): string {
  // The second line is the sibling of the title inside the title stack.
  const title = screen.getByTestId('phil-island-title');
  return title.nextElementSibling?.textContent ?? '';
}

function controlNames(): Array<string | null> {
  return screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'));
}

describe('PhilIslandSheetHead scope', () => {
  it('names the organization on a fresh thread, with no conversation yet', () => {
    render(<PhilIslandSheetHead {...base} organizationName="All Peoples" />);
    expect(screen.getByTestId('phil-island-title')).toHaveTextContent('Phil');
    expect(subtitle()).toBe('All Peoples');
  });

  it('keeps Phil, then the organization, under a conversation title', () => {
    render(
      <PhilIslandSheetHead
        {...base}
        conversationTitle="Q3 stewardship"
        organizationName="All Peoples"
      />,
    );
    expect(screen.getByTestId('phil-island-title')).toHaveTextContent('Q3 stewardship');
    expect(subtitle()).toBe('Phil · All Peoples');
    expect(subtitle()).not.toMatch(/·\s*$/);
  });

  it('degrades to Phil alone when no organization is known', () => {
    render(<PhilIslandSheetHead {...base} conversationTitle="Q3 stewardship" />);
    expect(subtitle()).toBe('Phil');
  });

  it('ignores a blank organization name rather than rendering an empty part', () => {
    render(
      <PhilIslandSheetHead {...base} conversationTitle="Q3 stewardship" organizationName="  " />,
    );
    expect(subtitle()).toBe('Phil');
  });
});

/**
 * Founder direction, 2026-11-12: the head is the conversation plus history and
 * close. No orb (the composer carries the only one), no status line (the reply
 * shows its own thinking line, so the head saying "Working on it" made a turn
 * say it was thinking twice), no New conversation plus (the Chats window has
 * New chat) and no Flag it door (it keeps the error card and Suggest a feature).
 * Since 2026-11-13 history is the Chats window, so there is no back button.
 */
describe('PhilIslandSheetHead controls', () => {
  it('draws only history and close', () => {
    render(<PhilIslandSheetHead {...base} organizationName="All Peoples" />);
    expect(controlNames()).toEqual(['All conversations', 'Close']);
    expect(screen.queryByRole('button', { name: 'New conversation' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Flag it' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('phil-island-back')).not.toBeInTheDocument();
  });

  it('draws close alone when there is nowhere to open the history', () => {
    render(<PhilIslandSheetHead conversationTitle={null} onClose={vi.fn()} />);
    expect(controlNames()).toEqual(['Close']);
  });

  it('draws no orb', () => {
    const { container } = render(<PhilIslandSheetHead {...base} />);
    expect(container.querySelector('[data-orb]')).toBeNull();
  });

  it('fires each handler from its own control', () => {
    const onOpenHistory = vi.fn();
    const onClose = vi.fn();
    render(<PhilIslandSheetHead {...base} onOpenHistory={onOpenHistory} onClose={onClose} />);
    screen.getByTestId('phil-island-history').click();
    screen.getByTestId('phil-island-close').click();
    expect(onOpenHistory).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
