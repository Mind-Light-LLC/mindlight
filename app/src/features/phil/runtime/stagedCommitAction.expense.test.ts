import { describe, expect, it } from 'vitest';
import { parseStagedCommitAction, describeStagedCommit } from './stagedCommitAction';

/**
 * The client half of the expense_categorize proposal.
 *
 * The load-bearing case is the last one: the COMMIT mirror (`{ kind, payload }`,
 * built by the governed action after a human picks a class) must NOT parse into an
 * approvable card. If it did, a turn that already carries a class would render a
 * card whose Approve re-sends a class nobody chose on that card.
 */

const PROPOSAL = {
  kind: 'expense_categorize',
  transactionId: 'txn-1',
  proposal: {
    transactionId: 'txn-1',
    currentFunctionType: 'management',
    description: 'SYSCO FOOD SERVICE',
    amount: 412.8,
    transactionDate: '2026-08-12',
    vendorName: 'Sysco',
  },
};

describe('parseStagedCommitAction expense_categorize', () => {
  it('parses a proposal into an approvable card action', () => {
    const parsed = parseStagedCommitAction(PROPOSAL);
    expect(parsed).toEqual({
      kind: 'expense_categorize',
      transactionId: 'txn-1',
      currentFunctionType: 'management',
      description: 'SYSCO FOOD SERVICE',
      amount: 412.8,
      transactionDate: '2026-08-12',
      vendorName: 'Sysco',
    });
  });

  it('keeps a thin proposal, with nulls rather than invented values', () => {
    const parsed = parseStagedCommitAction({
      kind: 'expense_categorize',
      transactionId: 'txn-2',
      proposal: { transactionId: 'txn-2' },
    });
    expect(parsed).toEqual({
      kind: 'expense_categorize',
      transactionId: 'txn-2',
      currentFunctionType: null,
      description: null,
      amount: null,
      transactionDate: null,
      vendorName: null,
    });
  });

  it('fails closed on a missing id and on a missing proposal', () => {
    expect(parseStagedCommitAction({ kind: 'expense_categorize', proposal: {} })).toBeNull();
    expect(
      parseStagedCommitAction({ kind: 'expense_categorize', transactionId: 'txn-1' }),
    ).toBeNull();
    expect(
      parseStagedCommitAction({ kind: 'expense_categorize', transactionId: '   ', proposal: {} }),
    ).toBeNull();
  });

  it('drops a non-numeric amount rather than coercing it', () => {
    const parsed = parseStagedCommitAction({
      ...PROPOSAL,
      proposal: { ...PROPOSAL.proposal, amount: '412.80' },
    });
    expect(parsed).toMatchObject({ amount: null });
  });

  it('does NOT parse the commit mirror as an approvable proposal', () => {
    // What the governed action stages once a class exists. It rides `payload`, not
    // `proposal`, and it is already past the point a card would ask anything.
    const commitMirror = {
      kind: 'expense_categorize',
      transactionId: 'txn-1',
      payload: {
        transactionId: 'txn-1',
        nonprofitId: 'np-1',
        runId: 'run-1',
        functionType: 'program',
      },
    };
    expect(parseStagedCommitAction(commitMirror)).toBeNull();
  });

  it('describes the card without asserting a class Phil did not choose', () => {
    const parsed = parseStagedCommitAction(PROPOSAL);
    expect(parsed).not.toBeNull();
    const desc = describeStagedCommit(parsed!);
    expect(desc.title).toContain('SYSCO FOOD SERVICE');
    expect(desc.approveLabel).toBe('Approve and tag');
    expect(desc.summary).toContain('you choose below');
    // The copy must DENY a money move rather than merely omit one. An ED reading a
    // card about a $412 charge needs to be told the balance does not change; silence
    // is what makes people click away and do it in the spreadsheet instead.
    expect(desc.summary).toMatch(/no money moves/i);
  });

  it('falls back to the vendor, then to a neutral phrase, for the title', () => {
    const noDesc = parseStagedCommitAction({
      ...PROPOSAL,
      proposal: { ...PROPOSAL.proposal, description: null },
    });
    expect(describeStagedCommit(noDesc!).title).toContain('Sysco');

    const bare = parseStagedCommitAction({
      kind: 'expense_categorize',
      transactionId: 'txn-3',
      proposal: { transactionId: 'txn-3' },
    });
    expect(describeStagedCommit(bare!).title).toContain('this expense');
  });
});
