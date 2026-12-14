import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

vi.mock('./PhilLetterEditor', () => ({
  PhilLetterEditor: ({
    letter,
    onClose,
    nonprofitId,
  }: {
    letter: { title: string };
    onClose: () => void;
    nonprofitId?: string;
  }) => (
    <div data-testid="phil-letter-editor-sheet" data-org={nonprofitId ?? ''}>
      <span>{letter.title}</span>
      <button type="button" onClick={onClose}>
        Close editor
      </button>
    </div>
  ),
}));

import { PhilLetterBlock, PhilLetterCard } from './PhilLetterCard';

const letterMessage = {
  id: 'msg-letter-1',
  role: 'assistant',
  content: 'Dear Jordan,\n\nThank you for your generous gift.',
  draftAction: {
    kind: 'recipe_output',
    slug: 'thank-you-letter',
    title: 'Thank-you letter',
  },
};

describe('PhilLetterCard', () => {
  it('renders nothing for non-letter messages', () => {
    const { container } = render(
      <PhilLetterCard msg={{ role: 'assistant', content: 'Plain answer.' }} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('keeps the editor unmounted while closed and loads it when Open and edit is clicked', async () => {
    render(<PhilLetterCard msg={letterMessage} nonprofitId="np-1" />);
    expect(screen.getByTestId('phil-letter-card')).toBeInTheDocument();
    expect(screen.queryByTestId('phil-letter-editor-sheet')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Open and edit' }));
    const editor = await screen.findByTestId('phil-letter-editor-sheet');
    expect(editor.getAttribute('data-org')).toBe('np-1');

    fireEvent.click(screen.getByRole('button', { name: 'Close editor' }));
    expect(screen.queryByTestId('phil-letter-editor-sheet')).toBeNull();
  });

  it('renders through PhilLetterBlock', () => {
    render(
      <PhilLetterBlock
        block={{
          kind: 'letter',
          message: letterMessage,
          nonprofitId: 'np-2',
        }}
      />,
    );
    expect(screen.getByTestId('phil-letter-card')).toBeInTheDocument();
  });
});
