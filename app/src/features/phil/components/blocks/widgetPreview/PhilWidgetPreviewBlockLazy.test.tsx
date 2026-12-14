import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PhilWidgetPreviewBlockProps } from './PhilWidgetPreviewBlock';
import type { PhilWidgetPreviewClientBlock } from './widgetPreviewModel';

vi.mock('./PhilWidgetPreviewBlock', () => ({
  PhilWidgetPreviewBlock: ({ block, allowApply }: PhilWidgetPreviewBlockProps) => (
    <div data-testid="loaded-preview">
      {block.draft.name} {allowApply ? 'can add' : 'read only'}
    </div>
  ),
}));

import { PhilWidgetPreviewBlockLazy } from './PhilWidgetPreviewBlockLazy';

const block: PhilWidgetPreviewClientBlock = {
  kind: 'widget_preview',
  nonprofitId: 'org-1',
  conversationId: null,
  draft: {
    name: 'Spring Gala RSVPs',
    summary: '',
    tab: 'events',
    face: null,
    view: null,
    args: {},
  },
};

describe('PhilWidgetPreviewBlockLazy', () => {
  it('loads the preview on first use and passes its props through', async () => {
    render(<PhilWidgetPreviewBlockLazy block={block} allowApply={false} />);
    expect((await screen.findByTestId('loaded-preview')).textContent).toBe(
      'Spring Gala RSVPs read only',
    );
  });
});
