import { describe, expect, it } from 'vitest';
import { buildBoardProfile, buildFoundationsProfile } from './stakeholderBoardFoundations';

describe('stakeholderBoardFoundations', () => {
  it('builds valid V8 workspace profiles for Board Members and Foundations', () => {
    const board = buildBoardProfile();
    expect(board.orgName).toContain('Board');
    expect(board.rooms[0].modules.length).toBe(6);

    const foundations = buildFoundationsProfile();
    expect(foundations.orgName).toContain('Foundation');
    expect(foundations.rooms[0].modules.length).toBe(6);
  });
});
