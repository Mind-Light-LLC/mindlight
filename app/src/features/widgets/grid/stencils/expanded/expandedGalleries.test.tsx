import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CreatorStudioBody, MediaGalleryBody } from './expandedGalleries';
import { expandedFixtures } from './expandedStencilFixtures';

describe('expandedGalleries', () => {
  it('routes studio field chips and draft actions through callbacks', () => {
    const act = vi.fn();
    const onSelectChip = vi.fn();
    render(
      <CreatorStudioBody
        model={expandedFixtures(false)['creator-studio']}
        act={act}
        onSelectChip={onSelectChip}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Formal' }));
    expect(onSelectChip).toHaveBeenCalledWith({ groupId: 'tone', chipId: 'formal' });
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(act).toHaveBeenCalledWith({ actionId: 'stage', itemId: undefined });
  });

  it('routes media gallery tile actions with the tile itemId', () => {
    const act = vi.fn();
    render(<MediaGalleryBody model={expandedFixtures(false)['media-gallery']} act={act} />);
    fireEvent.click(screen.getByRole('button', { name: 'Open event' }));
    expect(act).toHaveBeenCalledWith({ actionId: 'open', itemId: 'm1' });
  });
});
