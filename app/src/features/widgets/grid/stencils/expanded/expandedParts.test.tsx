import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  ClampText,
  ExpandedActionButton,
  ExpandedChipRow,
  ExpandedReadOnlyContext,
} from './expandedParts';

describe('expandedParts', () => {
  it('clamps over-budget text and preserves the full value in title', () => {
    const long = 'A chip label that exceeds eighteen characters';
    render(<ClampText text={long} slot="chip" />);
    const el = screen.getByTitle(long);
    expect(el.textContent?.length).toBeLessThanOrEqual(18);
  });

  it('hides interactive buttons in read-only mode while keeping done pills', () => {
    const onAction = vi.fn();
    render(
      <ExpandedReadOnlyContext.Provider value={true}>
        <ExpandedActionButton
          action={{ id: 'approve', label: 'Approve', tone: 'primary' }}
          onAction={onAction}
        />
        <ExpandedActionButton action={{ id: 'done', label: 'Approved', tone: 'done' }} />
      </ExpandedReadOnlyContext.Provider>,
    );
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
    expect(screen.getByText('Approved')).toBeInTheDocument();
  });

  it('reports chip selection with groupId and chipId', () => {
    const onSelect = vi.fn();
    render(
      <ExpandedChipRow
        groupId="lens"
        label="Lens"
        group={{
          activeId: 'all',
          chips: [
            { id: 'all', label: 'All' },
            { id: 'due', label: 'Due' },
          ],
        }}
        onSelect={onSelect}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Due' }));
    expect(onSelect).toHaveBeenCalledWith({ groupId: 'lens', chipId: 'due' });
  });
});
