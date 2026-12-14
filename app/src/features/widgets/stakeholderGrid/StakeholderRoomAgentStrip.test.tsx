import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { roomsForStakeholder } from '@api';
import { StakeholderRoomAgentStrip } from './StakeholderRoomAgentStrip';

describe('StakeholderRoomAgentStrip', () => {
  it('shows the active room agent and allows jumping to a sibling room agent', () => {
    const rooms = roomsForStakeholder('board');
    const packets = rooms.find((r) => r.key === 'packets') ?? rooms[0];
    const onSelectRoom = vi.fn();

    render(
      <StakeholderRoomAgentStrip
        kind="board"
        activeRoom={packets}
        rooms={rooms}
        onSelectRoom={onSelectRoom}
      />,
    );

    expect(screen.getByTestId('stakeholder-room-agent-strip')).toHaveTextContent(
      'Phil Committee Packet Agent',
    );
    fireEvent.click(screen.getByTestId('stakeholder-sibling-agent-jump'));
    expect(onSelectRoom).toHaveBeenCalledTimes(1);
  });
});
