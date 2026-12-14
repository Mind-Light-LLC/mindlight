import { describe, expect, it } from 'vitest';
import { BENEFICIARIES_SUB_ROOMS } from './subRoomsBeneficiaries';

describe('BENEFICIARIES_SUB_ROOMS', () => {
  it('defines distinct sub-rooms with 4 cards each', () => {
    const rooms = Object.values(BENEFICIARIES_SUB_ROOMS);
    expect(rooms.length).toBe(3);
    for (const room of rooms) {
      expect(room.cards).toHaveLength(4);
    }
  });
});
