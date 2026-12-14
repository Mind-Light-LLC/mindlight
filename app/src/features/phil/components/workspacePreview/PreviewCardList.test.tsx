// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PreviewCardList } from './PreviewCardList';
import { readWorkspacePreview } from './workspacePreviewModel';
import { pantryCard } from './workspacePreviewFixture';

const model = readOrThrow();

function readOrThrow() {
  const read = readWorkspacePreview(pantryCard());
  if (!read) throw new Error('fixture must read');
  return read;
}

describe('PreviewCardList', () => {
  it('shows each card with its face and source, and greys a card with no data', () => {
    render(
      <PreviewCardList cards={model.cards} editing={false} onMove={vi.fn()} onRemove={vi.fn()} />,
    );
    const rows = screen.getAllByTestId('workspace-preview-card');
    expect(rows).toHaveLength(4);
    expect(rows[2]?.textContent).toContain('Figure');
    expect(rows[2]?.textContent).toContain('Pantry inventory');
    expect(rows[3]?.getAttribute('data-ready')).toBe('false');
    expect(rows[3]?.textContent).toContain("Can't show yet");
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('offers move and remove while changing cards', () => {
    const onMove = vi.fn();
    const onRemove = vi.fn();
    render(<PreviewCardList cards={model.cards} editing onMove={onMove} onRemove={onRemove} />);
    expect(
      (screen.getByLabelText('Move Households this week up') as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(
      (screen.getByLabelText('Move Client satisfaction survey down') as HTMLButtonElement).disabled,
    ).toBe(true);
    fireEvent.click(screen.getByLabelText('Move Running low up'));
    expect(onMove).toHaveBeenCalledWith(model.cards[1]?.key, -1);
    fireEvent.click(screen.getByLabelText('Move Running low down'));
    expect(onMove).toHaveBeenCalledWith(model.cards[1]?.key, 1);
    fireEvent.click(screen.getByLabelText('Remove Pantry stock'));
    expect(onRemove).toHaveBeenCalledWith(model.cards[2]?.key);
  });

  it('says the page starts empty when every card was removed', () => {
    render(<PreviewCardList cards={[]} editing onMove={vi.fn()} onRemove={vi.fn()} />);
    expect(screen.getByTestId('workspace-preview-no-cards').textContent).toMatch(/starts empty/);
  });
});
