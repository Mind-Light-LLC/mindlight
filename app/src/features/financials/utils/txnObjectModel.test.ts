import { describe, expect, it } from 'vitest';

import { buildTxnHistory, buildTxnPath, openQuestions, type TxnObjectLike } from './txnObjectModel';

const txn = (over: TxnObjectLike = {}): TxnObjectLike => ({
  id: 't1',
  amount: 318.64,
  source: 'plaid',
  created_at: '2026-08-27T06:14:00Z',
  ...over,
});

const step = (path: ReturnType<typeof buildTxnPath>, key: string) =>
  path.find((s) => s.key === key)!;

describe('the path always has five steps', () => {
  it('shows a gap as an open question rather than dropping the step', () => {
    const path = buildTxnPath(txn());
    expect(path.map((s) => s.key)).toEqual(['source', 'fund', 'program', 'function', 'payee']);
    // A gap the reader cannot see is a gap nobody closes.
    expect(step(path, 'function').value).toBeNull();
    expect(step(path, 'function').open).toMatch(/code this/i);
  });

  it('NEVER defaults an uncoded function to Programs', () => {
    // Programs is the number a 990 reports and an auditor checks first, so a
    // default here is a misstatement with a filing consequence.
    const path = buildTxnPath(txn({ function_type: null }));
    expect(step(path, 'function').value).toBeNull();
    expect(step(path, 'function').value).not.toBe('Program');
  });

  it('reads the fund and function labels a person would recognise', () => {
    const path = buildTxnPath(
      txn({ fund_type: 'temporarily_restricted', function_type: 'management' }),
    );
    expect(step(path, 'fund').value).toBe('Donor restricted');
    expect(step(path, 'function').value).toBe('Management');
  });

  it('titleises a value it has no label for, rather than showing raw snake_case', () => {
    const path = buildTxnPath(txn({ fund_type: 'board_designated' }));
    expect(step(path, 'fund').value).toBe('Board designated');
  });

  it('separates "no program" from "a program we could not resolve"', () => {
    // The attribution exists and the lookup failed. Collapsing these into "no
    // program" would send someone to re-attribute a row that is already coded.
    const missing = buildTxnPath(txn({ program_id: 'p-gone' }), () => null);
    expect(step(missing, 'program').value).toBe('Program not found');
    expect(step(missing, 'program').open).toBeNull();

    const none = buildTxnPath(txn({ program_id: null }));
    expect(step(none, 'program').value).toBeNull();
    expect(step(none, 'program').open).toMatch(/attribute/i);

    const found = buildTxnPath(txn({ program_id: 'p1' }), () => 'After-School');
    expect(step(found, 'program').value).toBe('After-School');
  });

  it('treats whitespace as absent', () => {
    const path = buildTxnPath(txn({ vendor_name: '   ' }));
    expect(step(path, 'payee').value).toBeNull();
  });
});

describe('openQuestions drives what needs a person', () => {
  it('counts only the coding steps, not a missing source or payee', () => {
    // A bank row with no payee is normal and not a task. An uncoded one is.
    const path = buildTxnPath(txn({ vendor_name: null, source: null }));
    expect(
      openQuestions(path)
        .map((s) => s.key)
        .sort(),
    ).toEqual(['function', 'fund', 'program']);
  });

  it('is empty once the row is coded', () => {
    const path = buildTxnPath(
      txn({ fund_type: 'unrestricted', program_id: 'p1', function_type: 'program' }),
      () => 'After-School',
    );
    expect(openQuestions(path)).toHaveLength(0);
  });
});

describe('the history only reports what the row can evidence', () => {
  it('lists nothing for a row with no timestamps at all', () => {
    expect(buildTxnHistory({ created_at: null })).toHaveLength(0);
  });

  it('orders events oldest first', () => {
    const h = buildTxnHistory(
      txn({
        matched_at: '2026-08-28T09:00:00Z',
        approved_at: '2026-08-29T09:00:00Z',
        reconciled_at: '2026-08-30T09:00:00Z',
      }),
    );
    expect(h.map((e) => e.kind)).toEqual(['imported', 'matched', 'approved', 'reconciled']);
  });

  it('never renders an actor id: it reports the event and flags the actor unresolved', () => {
    const h = buildTxnHistory(
      txn({ approved_at: '2026-08-29T09:00:00Z', approved_by: 'uuid-1234' }),
    );
    const approved = h.find((e) => e.kind === 'approved')!;
    expect(approved.actorUnresolved).toBe(true);
    // The id must not leak into anything the reader sees.
    expect(JSON.stringify(approved)).not.toMatch(/uuid-1234/);
  });

  it('does not flag an actor when nothing recorded one', () => {
    const h = buildTxnHistory(txn({ approved_at: '2026-08-29T09:00:00Z', approved_by: null }));
    expect(h.find((e) => e.kind === 'approved')!.actorUnresolved).toBe(false);
  });

  it('does not claim a row was edited when it was only written once', () => {
    // created_at and updated_at land within the same write.
    const h = buildTxnHistory(
      txn({ created_at: '2026-08-27T06:14:00Z', updated_at: '2026-08-27T06:14:00.400Z' }),
    );
    expect(h.some((e) => e.kind === 'edited')).toBe(false);
  });

  it('does record a real later edit', () => {
    const h = buildTxnHistory(
      txn({ created_at: '2026-08-27T06:14:00Z', updated_at: '2026-08-28T11:00:00Z' }),
    );
    expect(h.some((e) => e.kind === 'edited')).toBe(true);
  });

  it('ignores an unparseable timestamp instead of rendering Invalid Date', () => {
    const h = buildTxnHistory(txn({ matched_at: 'not-a-date' }));
    expect(h.some((e) => e.kind === 'matched')).toBe(false);
  });

  it('names the source it arrived from when it has one', () => {
    expect(buildTxnHistory(txn({ source: 'plaid' }))[0].statement).toMatch(/Bank feed/);
    expect(buildTxnHistory(txn({ source: null }))[0].statement).toBe('Recorded');
  });
});
