// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createdSummary, WorkspacePreviewReceipt } from './WorkspacePreviewReceipt';
import { readWorkspacePreview } from './workspacePreviewModel';
import { pantryCard } from './workspacePreviewFixture';

const model = readOrThrow();

function readOrThrow() {
  const read = readWorkspacePreview(pantryCard());
  if (!read) throw new Error('fixture must read');
  return read;
}

const committed = {
  pageId: 'page-1',
  title: 'Food Pantry',
  workspaceTab: 'programs',
  alreadyExists: false,
  placedCardKeys: ['households', 'running-low'],
  viewInstallIds: ['inst-1'],
  cannotShow: ['Client satisfaction survey'],
};

describe('WorkspacePreviewReceipt', () => {
  it('names the page, the cards it got and what was not created, with Open', () => {
    const onOpen = vi.fn();
    render(
      <WorkspacePreviewReceipt committed={committed} sentCards={model.cards} onOpen={onOpen} />,
    );
    const receipt = screen.getByTestId('workspace-preview-receipt');
    expect(receipt.textContent).toContain('Created Food Pantry with 3 cards.');
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Households this week',
      'Running low',
      'Pantry stock',
    ]);
    expect(receipt.textContent).toContain('Not created yet: Client satisfaction survey.');
    fireEvent.click(screen.getByTestId('workspace-preview-open'));
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('workspace-preview-open').textContent).toBe('Open Food Pantry');
  });

  it('says only what was added when the page already existed', () => {
    const reused = { ...committed, alreadyExists: true, viewInstallIds: [], cannotShow: [] };
    render(<WorkspacePreviewReceipt committed={reused} sentCards={model.cards} onOpen={vi.fn()} />);
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
    expect(createdSummary(reused)).toBe(
      'Food Pantry already existed, so Phil added the 2 cards it was missing.',
    );
    expect(createdSummary({ ...reused, placedCardKeys: [] })).toBe(
      'Food Pantry already existed with these cards. Nothing new was added.',
    );
    expect(createdSummary({ ...committed, placedCardKeys: [], viewInstallIds: ['a'] })).toBe(
      'Created Food Pantry with 1 card.',
    );
  });
});
