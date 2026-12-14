import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { LETTER_FILL_INS, renderFillIns } from '@lib/letters/fillIns';
import { LetterFillInChips } from './LetterFillInChips';

/**
 * The palette is tested on its own because `PhilLetterEditor.test.tsx` mocks
 * `useEditor` to null (jsdom has no selection API TipTap can use), so the
 * toolbar it lives in never renders there.
 */

describe('LetterFillInChips', () => {
  it('offers one chip per fill-in, labelled in words rather than syntax', () => {
    render(<LetterFillInChips onInsert={vi.fn()} />);
    for (const field of LETTER_FILL_INS) {
      expect(screen.getByRole('button', { name: field.label })).toBeInTheDocument();
    }
  });

  it('hands back the token, not the label, so the caller inserts something resolvable', () => {
    const onInsert = vi.fn();
    render(<LetterFillInChips onInsert={onInsert} />);
    fireEvent.click(screen.getByRole('button', { name: 'First name' }));
    expect(onInsert).toHaveBeenCalledWith('{{first_name}}');
  });

  it('every chip inserts a token the renderer actually resolves', () => {
    const onInsert = vi.fn();
    render(<LetterFillInChips onInsert={onInsert} />);
    for (const field of LETTER_FILL_INS) {
      fireEvent.click(screen.getByRole('button', { name: field.label }));
    }
    const inserted = onInsert.mock.calls.map((call) => call[0] as string).join(' ');
    // The guard that matters: a chip can never put a token on the page that
    // would reach a recipient unresolved.
    expect(
      renderFillIns(inserted, { name: 'Ada Lovelace', email: 'ada@example.org', values: {} }),
    ).not.toContain('{{');
  });

  it('says which chips need a value per person and which do not', () => {
    render(<LetterFillInChips onInsert={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'First name' }).getAttribute('title')).toContain(
      "filled from each recipient's name",
    );
    expect(screen.getByRole('button', { name: 'Gift amount' }).getAttribute('title')).toContain(
      'fill in per person',
    );
  });
});
