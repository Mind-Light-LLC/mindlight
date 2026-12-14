import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import WritingCopilotHeader from './WritingCopilotHeader';

afterEach(() => vi.unstubAllGlobals());
const props = {
  narrative: 'Draft text',
  draftCount: 1,
  showHistory: false,
  onToggleHistory: vi.fn(),
};

describe('narrative copy status', () => {
  it('confirms copy only after the clipboard succeeds', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    render(<WritingCopilotHeader {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Copied!' })).toBeInTheDocument(),
    );
    expect(writeText).toHaveBeenCalledWith('Draft text');
  });

  it('shows a recovery message when clipboard access fails', async () => {
    vi.stubGlobal('navigator', {
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error('Denied')) },
    });
    render(<WritingCopilotHeader {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Could not copy'));
    expect(screen.queryByRole('button', { name: 'Copied!' })).not.toBeInTheDocument();
  });
});
