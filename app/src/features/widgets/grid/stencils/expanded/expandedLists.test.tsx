import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ActionQueueBody, DossierSplitBody } from './expandedLists';
import { expandedFixtures } from './expandedStencilFixtures';

describe('expandedLists', () => {
  it('routes dossier list selection and detail actions', () => {
    const act = vi.fn();
    const onSelectItem = vi.fn();
    render(
      <DossierSplitBody
        model={expandedFixtures(false)['dossier-split']}
        act={act}
        onSelectItem={onSelectItem}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Board packet question/ }));
    expect(onSelectItem).toHaveBeenCalledWith('c2');
    fireEvent.click(screen.getByRole('button', { name: 'Reply' }));
    expect(act).toHaveBeenCalledWith({ actionId: 'reply', itemId: 'c1' });
  });

  it('routes non-confirm queue row actions with the row id', () => {
    const act = vi.fn();
    render(<ActionQueueBody model={expandedFixtures(false)['action-queue']} act={act} />);
    fireEvent.click(screen.getByRole('button', { name: 'Hold' }));
    expect(act).toHaveBeenCalledWith({ actionId: 'hold', itemId: 'r1' });
  });
});
