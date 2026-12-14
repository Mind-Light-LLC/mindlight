import { describe, expect, it } from 'vitest';
import { parseStagedBoardPackage, parseStagedCommitAction } from './stagedCommitAction';

const STAGED = {
  kind: 'board_package_prepare',
  month: {
    key: '2026-08',
    label: 'August 2026',
    periodStart: '2026-08-01',
    periodEnd: '2026-08-31',
  },
  prose: 'Prepares the board package for August 2026.',
};

describe('parseStagedBoardPackage', () => {
  it('reads the month identity and prose, nothing else', () => {
    expect(parseStagedBoardPackage(STAGED)).toEqual({
      kind: 'board_package_prepare',
      monthKey: '2026-08',
      monthLabel: 'August 2026',
      prose: 'Prepares the board package for August 2026.',
    });
  });

  it('fails closed on a malformed month or another kind', () => {
    expect(
      parseStagedBoardPackage({ ...STAGED, month: { key: '2026-13', label: 'x' } }),
    ).toBeNull();
    expect(parseStagedBoardPackage({ ...STAGED, month: null })).toBeNull();
    expect(parseStagedBoardPackage({ kind: 'mission_seed' })).toBeNull();
    expect(parseStagedBoardPackage('board_package_prepare')).toBeNull();
  });

  it('never becomes a commit-endpoint action', () => {
    expect(parseStagedCommitAction(STAGED)).toBeNull();
  });
});
