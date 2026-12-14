import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

vi.mock('./grid/MemoryPageDoor', () => ({
  MemoryPageDoor: ({
    nonprofitId,
    setActiveTab,
    onAddFile,
  }: {
    nonprofitId: string;
    setActiveTab: (tabId: string) => void;
    onAddFile: () => void;
  }) => (
    <div data-testid="memory-page-door-stub" data-nonprofit-id={nonprofitId}>
      <button type="button" onClick={() => setActiveTab('grants')}>
        Go Grants
      </button>
      <button type="button" onClick={onAddFile}>
        Trigger Upload
      </button>
    </div>
  ),
}));

import { KnowledgeHub } from './KnowledgeHub';

describe('KnowledgeHub thin shell', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders nothing while closed', () => {
    render(<KnowledgeHub isOpen={false} onClose={() => {}} nonprofitId="org-1" />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('renders MemoryPageDoor inside the modal when open with a nonprofitId', () => {
    const onClose = vi.fn();
    const setActiveTab = vi.fn();
    render(
      <KnowledgeHub
        isOpen
        onClose={onClose}
        nonprofitId="org-1"
        initialTab="memories"
        setActiveTab={setActiveTab}
      />,
    );
    expect(screen.getByRole('dialog', { name: 'Organizational Knowledge' })).toBeInTheDocument();
    expect(screen.getByText('Memory and files')).toBeInTheDocument();
    const door = screen.getByTestId('memory-page-door-stub');
    expect(door.getAttribute('data-nonprofit-id')).toBe('org-1');

    fireEvent.click(screen.getByText('Go Grants'));
    expect(setActiveTab).toHaveBeenCalledWith('grants');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('dispatches phil:open-file-upload when onAddFile is triggered', () => {
    const handler = vi.fn();
    window.addEventListener('phil:open-file-upload', handler);
    render(<KnowledgeHub isOpen onClose={() => {}} nonprofitId="org-1" initialTab="documents" />);
    fireEvent.click(screen.getByText('Trigger Upload'));
    expect(handler).toHaveBeenCalledTimes(1);
    window.removeEventListener('phil:open-file-upload', handler);
  });

  it('shows empty workspace message when nonprofitId is missing', () => {
    render(<KnowledgeHub isOpen onClose={() => {}} nonprofitId={undefined} />);
    expect(
      screen.getByText('Connect a workspace to see your organizational knowledge.'),
    ).toBeInTheDocument();
  });
});
