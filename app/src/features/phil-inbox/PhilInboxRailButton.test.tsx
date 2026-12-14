import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PhilNotice } from '@api';
import type { PhilInboxState } from './usePhilInbox';

const inboxState = vi.fn<() => PhilInboxState>();

vi.mock('./usePhilInbox', () => ({ usePhilInbox: () => inboxState() }));
vi.mock('./PhilInboxPanel', () => ({
  PhilInboxPanel: ({
    isOpen,
    inbox,
    onOpenNotice,
  }: {
    isOpen: boolean;
    inbox: PhilInboxState;
    onOpenNotice?: (notice: PhilNotice) => void;
  }) =>
    isOpen ? (
      <div data-testid="phil-inbox-open">
        <button type="button" onClick={() => onOpenNotice?.(inbox.notices[0])}>
          panel-open-first
        </button>
      </div>
    ) : null,
}));
vi.mock('@components/ui/AnimatedBadge', () => ({
  AnimatedBadge: ({ count }: { count: number }) => <span data-testid="badge">{count}</span>,
}));

import { PhilInboxRailButton } from './PhilInboxRailButton';

const notice = (id: string, over: Partial<PhilNotice> = {}): PhilNotice => ({
  id,
  sourceKind: 'task_run',
  title: `Notice ${id}`,
  body: null,
  urgency: 'info',
  linkPath: '/dashboard?tab=home',
  readAt: null,
  createdAt: '2026-12-09T12:00:00Z',
  sms: null,
  email: { status: 'sent', at: '2026-12-09T12:00:05Z' },
  ...over,
});

const setRead = vi.fn().mockResolvedValue(undefined);
const state = (notices: PhilNotice[], over: Partial<PhilInboxState> = {}): PhilInboxState => ({
  notices,
  unread: notices.filter((n) => n.readAt === null).length,
  loading: false,
  error: false,
  ready: true,
  scope: 'org-1',
  setRead,
  markAllRead: vi.fn().mockResolvedValue(undefined),
  ...over,
});

function Where() {
  const location = useLocation();
  return <output data-testid="where">{`${location.pathname}${location.search}`}</output>;
}

function Routed() {
  return (
    <MemoryRouter initialEntries={['/dashboard?tab=grants']}>
      <PhilInboxRailButton />
      <Where />
    </MemoryRouter>
  );
}

beforeEach(() => {
  inboxState.mockReset();
  setRead.mockClear();
});

describe('PhilInboxRailButton', () => {
  it('stays off the rail until this person has a notice', () => {
    inboxState.mockReturnValue(state([]));
    render(<PhilInboxRailButton />);
    expect(screen.queryByTestId('scene-rail-inbox')).toBeNull();
  });

  it('stays off the rail when the read failed, rather than showing a zero', () => {
    inboxState.mockReturnValue(state([notice('n1')], { error: true }));
    render(<PhilInboxRailButton />);
    expect(screen.queryByTestId('scene-rail-inbox')).toBeNull();
  });

  it('badges the unread count, names it, and sits in the rail at the size it is given', () => {
    inboxState.mockReturnValue(state([notice('n1')]));
    render(<PhilInboxRailButton className="row" labelClassName="lbl" iconSize={14} />);
    const door = screen.getByTestId('scene-rail-inbox');
    expect(screen.getByTestId('badge')).toHaveTextContent('1');
    expect(door).toHaveAccessibleName('Inbox (1 unread)');
    expect(door).toHaveClass('row');
    expect(door.querySelector('svg')).toHaveAttribute('width', '14');
    expect(screen.getByText('Inbox')).toHaveClass('lbl');
  });

  it('shows no badge once everything is read, and still opens', () => {
    inboxState.mockReturnValue(state([notice('n1', { readAt: '2026-12-09T12:01:00Z' })]));
    render(<PhilInboxRailButton />);
    expect(screen.queryByTestId('badge')).toBeNull();
    fireEvent.click(screen.getByTestId('scene-rail-inbox'));
    expect(screen.getByTestId('phil-inbox-open')).toBeInTheDocument();
  });

  it('Open in the inbox marks the notice read and follows its in-app link', () => {
    inboxState.mockReturnValue(state([notice('n1', { linkPath: '/dashboard?tab=home' })]));
    render(<Routed />);
    fireEvent.click(screen.getByTestId('scene-rail-inbox'));
    fireEvent.click(screen.getByRole('button', { name: 'panel-open-first' }));
    expect(setRead).toHaveBeenCalledWith('n1', true);
    expect(screen.getByTestId('where')).toHaveTextContent('/dashboard?tab=home');
    expect(screen.queryByTestId('phil-inbox-open')).toBeNull();
  });

  it('pops up a notice that arrives while the workspace is open, then opens it', () => {
    inboxState.mockReturnValue(state([]));
    const { rerender } = render(<Routed />);
    expect(screen.queryByTestId('phil-notice-alert')).toBeNull();

    inboxState.mockReturnValue(state([notice('n1', { linkPath: '/dashboard?task=t-9' })]));
    rerender(<Routed />);
    const card = screen.getByTestId('phil-notice-alert');
    expect(card).toHaveTextContent('Phil finished a task');
    expect(card).toHaveTextContent('Notice n1');
    expect(card).toHaveTextContent('Also sent by email');

    fireEvent.click(screen.getByRole('button', { name: 'Open task' }));
    expect(setRead).toHaveBeenCalledWith('n1', true);
    expect(screen.getByTestId('where')).toHaveTextContent('/dashboard?task=t-9');
    expect(screen.queryByTestId('phil-notice-alert')).toBeNull();
  });

  it('Later puts the card away and leaves the notice unread', () => {
    inboxState.mockReturnValue(state([]));
    const { rerender } = render(<Routed />);
    inboxState.mockReturnValue(state([notice('n1')]));
    rerender(<Routed />);
    fireEvent.click(screen.getByRole('button', { name: 'Later' }));
    expect(screen.queryByTestId('phil-notice-alert')).toBeNull();
    expect(setRead).not.toHaveBeenCalled();
    expect(screen.getByTestId('scene-rail-inbox')).toHaveAccessibleName('Inbox (1 unread)');
  });

  it('follows a link with a page load when the rail has no router', () => {
    const assign = vi.fn();
    const original = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...original, assign },
    });
    try {
      inboxState.mockReturnValue(state([notice('n1')]));
      render(<PhilInboxRailButton />);
      fireEvent.click(screen.getByTestId('scene-rail-inbox'));
      fireEvent.click(screen.getByRole('button', { name: 'panel-open-first' }));
      expect(assign).toHaveBeenCalledWith('/dashboard?tab=home');
    } finally {
      Object.defineProperty(window, 'location', { configurable: true, value: original });
    }
  });
});
