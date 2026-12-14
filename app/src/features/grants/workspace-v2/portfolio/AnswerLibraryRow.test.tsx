import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import AnswerLibraryRow from './AnswerLibraryRow';
import type { AnswerLibraryEntry } from './answerLibraryModel';

const entry = (over: Partial<AnswerLibraryEntry> = {}): AnswerLibraryEntry => ({
  id: 'kb-a',
  label: 'Mission statement',
  text: 'We serve youth in Pasadena.',
  supersededAt: null,
  supersedeKind: null,
  ...over,
});

const handlers = () => ({ onSelect: vi.fn(), onAbandon: vi.fn(), onRestore: vi.fn() });

describe('AnswerLibraryRow', () => {
  it('selects the answer by its id and reports the selection state', () => {
    const h = handlers();
    render(<AnswerLibraryRow entry={entry()} selected {...h} />);
    const select = screen.getByRole('button', { name: 'Select answer: Mission statement' });
    expect(select).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(select);
    expect(h.onSelect).toHaveBeenCalledWith('kb-a');
  });

  it('retires a current answer and never restores it', () => {
    const h = handlers();
    render(<AnswerLibraryRow entry={entry()} {...h} />);
    expect(screen.getByText('Available for reuse')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retire answer' }));
    expect(h.onAbandon).toHaveBeenCalledWith('kb-a');
    expect(h.onRestore).not.toHaveBeenCalled();
  });

  it('restores a retired answer and never retires it again', () => {
    const h = handlers();
    render(
      <AnswerLibraryRow
        entry={entry({ supersededAt: '2026-08-01', supersedeKind: 'abandoned' })}
        {...h}
      />,
    );
    expect(screen.getByText('Retired')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Restore for reuse' }));
    expect(h.onRestore).toHaveBeenCalledWith('kb-a');
    expect(h.onAbandon).not.toHaveBeenCalled();
  });

  it('blocks a second action while one is in flight', () => {
    const h = handlers();
    render(<AnswerLibraryRow entry={entry()} busy {...h} />);
    const retire = screen.getByRole('button', { name: 'Retire answer' });
    expect(retire).toBeDisabled();
    fireEvent.click(retire);
    expect(h.onAbandon).not.toHaveBeenCalled();
  });

  it('flags stale answers older than six months and shows reuse metadata', () => {
    const h = handlers();
    render(
      <AnswerLibraryRow entry={entry({ stale: true, wordCount: 162, reuseCount: 2 })} {...h} />,
    );
    expect(screen.getByText('Stale')).toBeInTheDocument();
    expect(screen.getByText(/Phil flags it stale after 6 months/i)).toBeInTheDocument();
    expect(screen.getByText(/Reused in 2 applications/i)).toBeInTheDocument();
  });
});
