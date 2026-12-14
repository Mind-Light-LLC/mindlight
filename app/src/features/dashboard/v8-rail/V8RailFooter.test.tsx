import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  workspace: {} as Record<string, unknown>,
  approvals: { count: 2, routedToViewer: 0, loading: false, error: false },
}));

vi.mock('@contexts/WorkspaceContext', () => ({ useWorkspace: () => mocks.workspace }));
vi.mock('@features/phil', () => ({
  usePhilApprovalBadge: () => mocks.approvals,
  philApprovalBadgeTitle: (s: { count: number; error: boolean }, fb: string): string =>
    s.error || s.count === 0 ? fb : `${fb} (${s.count})`,
}));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: { defaultValue?: string }) => o?.defaultValue ?? k }),
}));
vi.mock('../v2/DashboardFrame/components/UserMenu', () => ({
  default: () => null,
}));
// The inbox door is covered by its own suite; here only its place matters.
vi.mock('@features/phil-inbox', () => ({
  PhilInboxRailButton: ({ className, iconSize }: { className?: string; iconSize?: number }) => (
    <button type="button" data-testid="scene-rail-inbox" className={className}>
      {iconSize}
    </button>
  ),
}));
vi.mock('@components/ui/AnimatedBadge', () => ({
  AnimatedBadge: ({ count }: { count: number }) => <span data-testid="badge">{count}</span>,
}));

import v8Styles from './v8Rail.module.css';
import { useV8RailFooter } from './V8RailFooter';

const shell = {
  setActiveTab: vi.fn(),
  onDismissSheet: vi.fn(),
  onClearCustom: vi.fn(),
  onOpenMemory: vi.fn(),
};

function Footer({
  rootTab = 'home',
  stakeholderMode,
  onOpenSettings,
}: {
  rootTab?: string;
  stakeholderMode?: boolean;
  onOpenSettings?: () => void;
}) {
  return (
    <nav>
      {
        useV8RailFooter({
          rootTab,
          displayOrgName: 'Bay Youth Garden',
          stakeholderMode,
          onOpenSettings,
          ...shell,
        }).navFooter
      }
    </nav>
  );
}

const badgeOf = (testId: string) =>
  screen.getByTestId(testId).querySelector('[data-testid="badge"]');

beforeEach(() => {
  vi.clearAllMocks();
  mocks.workspace = {};
  mocks.approvals = { count: 2, routedToViewer: 0, loading: false, error: false };
});

describe('useV8RailFooter Phil row', () => {
  it('stays off without the dark capability and renders no Chats row', () => {
    render(<Footer />);
    expect(screen.queryByTestId('scene-rail-phil')).toBeNull();
    expect(screen.queryByTestId('scene-rail-chats')).toBeNull();
  });

  it('sits above Memory and files with a 14px line icon and the approvals badge', () => {
    mocks.workspace = { philManagePage: true };
    render(<Footer />);
    const phil = screen.getByTestId('scene-rail-phil');
    const memory = screen.getByTestId('scene-rail-memory');
    expect(screen.queryByTestId('scene-rail-chats')).toBeNull();
    expect(phil.compareDocumentPosition(memory) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(phil.textContent).toContain('Phil');
    const philIcon = phil.querySelector('svg');
    expect(philIcon).not.toBeNull();
    expect(philIcon).toHaveAttribute('width', '14');
    expect(philIcon).toHaveAttribute('height', '14');
    expect(phil.querySelector(`.${v8Styles.philOrb}`)).toBeNull();
    expect(phil.getAttribute('title')).toBe('Phil (2)');
    expect(badgeOf('scene-rail-phil')?.textContent).toBe('2');
  });

  it('opens the Phil page inside the phil tab and marks itself current there', () => {
    mocks.workspace = { philManagePage: true };
    render(<Footer rootTab="phil" />);
    const phil = screen.getByTestId('scene-rail-phil');
    expect(phil.getAttribute('aria-current')).toBe('page');
    fireEvent.click(phil);
    expect(shell.onDismissSheet).toHaveBeenCalled();
    expect(shell.onClearCustom).toHaveBeenCalled();
    expect(shell.setActiveTab).toHaveBeenCalledWith('phil:overview');
  });

  it('shows no badge, never a zero, when the approvals read fails', () => {
    mocks.workspace = { philManagePage: true };
    mocks.approvals = { count: 0, routedToViewer: 0, loading: false, error: true };
    render(<Footer />);
    expect(badgeOf('scene-rail-phil')).toBeNull();
    expect(screen.getByTestId('scene-rail-phil').getAttribute('title')).toBe('Phil');
  });

  it('uses compact footer styling and smaller 14px icons for bottom-left rows', () => {
    render(<Footer />);
    expect(screen.queryByTestId('scene-rail-chats')).toBeNull();
    const memory = screen.getByTestId('scene-rail-memory');
    expect(memory.className).toContain(v8Styles.riFooter);
    expect(memory.querySelector('svg')).toHaveAttribute('width', '14');
  });

  it('mounts the inbox door after Memory and files and before Settings, as a footer row', () => {
    render(<Footer onOpenSettings={vi.fn()} />);
    const memory = screen.getByTestId('scene-rail-memory');
    const inbox = screen.getByTestId('scene-rail-inbox');
    const settings = screen.getByTestId('scene-rail-settings');
    expect(memory.compareDocumentPosition(inbox) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(inbox.compareDocumentPosition(settings) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(inbox.className).toBe(memory.className);
    expect(inbox).toHaveTextContent('14');
  });

  it('leaves the inbox off a stakeholder hat, which holds no seat in the org', () => {
    render(<Footer stakeholderMode />);
    expect(screen.getByTestId('scene-rail-memory')).toBeInTheDocument();
    expect(screen.queryByTestId('scene-rail-inbox')).toBeNull();
  });
});
