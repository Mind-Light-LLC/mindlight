import { describe, expect, it } from 'vitest';
import { parseStagedCommitAction, describeStagedCommit } from './stagedCommitAction';

const STAGED = {
  kind: 'surface_edit',
  action: 'program-surface-edit',
  programId: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
  module: { type: 'inventory_catalog', title: 'School Supply Kits' },
  prose: "I can add School Supply Kits to this program's home.",
};

describe('parseStagedCommitAction surface_edit', () => {
  it('parses the staged module against the open program', () => {
    expect(parseStagedCommitAction(STAGED)).toEqual({
      kind: 'surface_edit',
      programId: STAGED.programId,
      moduleType: 'inventory_catalog',
      moduleTitle: 'School Supply Kits',
      prose: STAGED.prose,
    });
  });

  it('fails closed on a module type outside the closed set', () => {
    expect(
      parseStagedCommitAction({
        ...STAGED,
        module: { type: 'evil_iframe', title: 'X' },
      }),
    ).toBeNull();
  });

  it('fails closed without a program id or title', () => {
    expect(parseStagedCommitAction({ ...STAGED, programId: ' ' })).toBeNull();
    expect(
      parseStagedCommitAction({ ...STAGED, module: { type: 'inventory_catalog', title: '' } }),
    ).toBeNull();
  });
});

describe('describeStagedCommit surface_edit', () => {
  it('titles the card with the tool and uses the staged prose', () => {
    const parsed = parseStagedCommitAction(STAGED);
    const desc = describeStagedCommit(parsed!);
    expect(desc.title).toBe('Add a tool: School Supply Kits');
    expect(desc.approveLabel).toBe('Add this tool');
    expect(desc.summary).toBe(STAGED.prose);
  });
});
