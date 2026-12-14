import { describe, expect, it } from 'vitest';
import { DONORS_SUB_ROOMS } from './subRoomsDonors';

describe('DONORS_SUB_ROOMS', () => {
  it('defines distinct sub-rooms with 4 cards each', () => {
    const rooms = Object.values(DONORS_SUB_ROOMS);
    expect(rooms.length).toBe(3);
    for (const room of rooms) {
      expect(room.cards).toHaveLength(4);
    }
  });
});
