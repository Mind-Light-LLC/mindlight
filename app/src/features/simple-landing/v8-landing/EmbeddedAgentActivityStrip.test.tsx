import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EmbeddedAgentActivityStrip } from './EmbeddedAgentActivityStrip';
import { resolveRoomAgentWorker } from './stakeholderAgentActivity';

describe('EmbeddedAgentActivityStrip', () => {
  it('renders current and sibling agent work and jumps on click', () => {
    const onJump = vi.fn();
    const worker = resolveRoomAgentWorker('board', 'committees');
    render(
      <EmbeddedAgentActivityStrip worker={worker} accent="#d97706" onJumpToSiblingRoom={onJump} />,
    );

    expect(screen.getByTestId('embedded-agent-activity-strip')).toHaveTextContent(
      'Phil Committee Packet Agent',
    );
    fireEvent.click(screen.getByTestId('embedded-sibling-agent-jump'));
    expect(onJump).toHaveBeenCalledWith(worker.siblingRoomIdx);
  });
});
