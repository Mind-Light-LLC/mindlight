import { describe, expect, it } from 'vitest';
import { CORPORATE_SUB_ROOMS } from './subRoomsCorporate';

describe('CORPORATE_SUB_ROOMS', () => {
  it('defines distinct sub-rooms with 4 cards each', () => {
    const rooms = Object.values(CORPORATE_SUB_ROOMS);
    expect(rooms.length).toBe(3);
    for (const room of rooms) {
      expect(room.cards).toHaveLength(4);
    }
  });
});
