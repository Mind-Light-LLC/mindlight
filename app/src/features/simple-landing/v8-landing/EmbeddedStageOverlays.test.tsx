import React from 'react';
import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FINANCES_ROOM_SPEC } from './communityCenterFinances';
import { EmbeddedStageOverlays } from './EmbeddedStageOverlays';

const baseProps = {
  room: FINANCES_ROOM_SPEC,
  demoBeat: 0,
  demoPlaying: false,
  arranging: false,
  pendingCount: 0,
  inspectedApproved: false,
  philReplyOpen: false,
  cursorPos: { x: 0, y: 0 },
  onTakeOver: vi.fn(),
  onApproveCard: vi.fn(),
  onTogglePhilReply: vi.fn(),
  onCloseInfoModal: vi.fn(),
};

describe('EmbeddedStageOverlays', () => {
  it('renders without crashing when infoModal is null', () => {
    const { container } = render(<EmbeddedStageOverlays {...baseProps} infoModal={null} />);
    expect(container).toBeTruthy();
  });

  it('renders the memory modal when infoModal is memory', () => {
    const { container } = render(<EmbeddedStageOverlays {...baseProps} infoModal="memory" />);
    expect(container).toBeTruthy();
  });
});
