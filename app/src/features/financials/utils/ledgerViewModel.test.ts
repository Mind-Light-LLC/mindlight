import { describe, expect, it } from 'vitest';

import {
  applyView,
  isValidViewId,
  LEDGER_QUERY_PARAM,
  LEDGER_VIEW_PARAM,
  MONEY_IN_VIEWS,
  resolveView,
  SPENDING_VIEWS,
  viewParams,
  type LedgerView,
} from './ledgerViewModel';

const view = (id: string, match: (r: { n: number }) => boolean): LedgerView<{ n: number }> => ({
  id,
  label: id,
  describe: id,
  match,
});

const VIEWS = [view('all', () => true), view('big', (r) => r.n > 10)];

describe('a link outlives the code behind it', () => {
  it('falls back to the default for an unknown id AND says it did', () => {
    const r = resolveView(VIEWS, 'a-view-we-deleted');
    expect(r.view.id).toBe('all');
    expect(r.requestedId).toBe('a-view-we-deleted');
    // The caller can tell the reader they are not seeing what the link asked
    // for. Substituting silently would be lying to whoever followed it.
    expect(r.recognised).toBe(false);
  });

  it('treats no parameter as the default, which is recognised', () => {
    for (const raw of [null, undefined, '', '   ']) {
      const r = resolveView(VIEWS, raw);
      expect(r.view.id).toBe('all');
      expect(r.recognised).toBe(true);
      expect(r.requestedId).toBeNull();
    }
  });

  it('resolves a known id exactly', () => {
    const r = resolveView(VIEWS, 'big');
    expect(r.view.id).toBe('big');
    expect(r.recognised).toBe(true);
  });
});

describe('the URL stays clean in the common case', () => {
  it('writes nothing for the default view and an empty query', () => {
    expect(viewParams('all', '', 'all')).toEqual({
      [LEDGER_VIEW_PARAM]: null,
      [LEDGER_QUERY_PARAM]: null,
    });
  });

  it('writes the view once it differs from the default', () => {
    expect(viewParams('big', '  ', 'all')[LEDGER_VIEW_PARAM]).toBe('big');
  });

  it('trims the query and drops a whitespace-only one', () => {
    expect(viewParams('all', '  costco  ', 'all')[LEDGER_QUERY_PARAM]).toBe('costco');
    expect(viewParams('all', '   ', 'all')[LEDGER_QUERY_PARAM]).toBeNull();
  });
});

describe('view ids are URL-safe and stable', () => {
  it('accepts the ids actually shipped', () => {
    for (const v of [...SPENDING_VIEWS, ...MONEY_IN_VIEWS]) {
      expect(isValidViewId(v.id), v.id).toBe(true);
    }
  });

  it('rejects shapes that would break a query string or a bookmark', () => {
    for (const bad of [
      '',
      'Has Space',
      'UPPER',
      'trailing-',
      '-leading',
      'a'.repeat(41),
      'sl/ash',
    ]) {
      expect(isValidViewId(bad), bad).toBe(false);
    }
  });

  it('has no duplicate ids within a surface', () => {
    for (const set of [SPENDING_VIEWS, MONEY_IN_VIEWS]) {
      expect(new Set(set.map((v) => v.id)).size).toBe(set.length);
    }
  });

  it('puts the catch-all first, because it is the fallback', () => {
    expect(SPENDING_VIEWS[0].id).toBe('all');
    expect(MONEY_IN_VIEWS[0].id).toBe('all');
    expect(SPENDING_VIEWS[0].match({})).toBe(true);
    expect(MONEY_IN_VIEWS[0].match({})).toBe(true);
  });
});

describe('applyView', () => {
  it('keeps a row whose predicate throws, rather than blanking the list', () => {
    const exploding = view('boom', () => {
      throw new Error('bad row');
    });
    // Dropping the row would hide money because of a bug in a filter.
    expect(applyView([{ n: 1 }], exploding)).toHaveLength(1);
  });

  it('returns a copy, never the caller’s array', () => {
    const rows = [{ n: 1 }];
    expect(applyView(rows, null)).not.toBe(rows);
  });
});

describe('spending views name real slices', () => {
  const byId = (id: string) => SPENDING_VIEWS.find((v) => v.id === id)!;

  it('needs-coding catches a missing program OR a missing function, not only both', () => {
    const m = byId('uncoded').match;
    expect(m({ program_id: null, function_type: 'program' })).toBe(true);
    expect(m({ program_id: 'p1', function_type: null })).toBe(true);
    expect(m({ program_id: 'p1', function_type: 'program' })).toBe(false);
  });

  it('no-receipt applies its own threshold and ignores the sign of the amount', () => {
    const m = byId('no-receipt').match;
    expect(m({ amount: -900, receipt_url: null })).toBe(true);
    expect(m({ amount: 900, receipt_url: 'https://x/r.png' })).toBe(false);
    expect(m({ amount: 100, receipt_url: null })).toBe(false);
  });

  it('restricted does not match the word inside "unrestricted"', () => {
    const m = byId('restricted').match;
    expect(m({ fund_type: 'temporarily_restricted' })).toBe(true);
    expect(m({ fund_type: 'permanently_restricted' })).toBe(true);
    // The substring trap: "unrestricted" contains "restricted".
    expect(m({ fund_type: 'unrestricted' })).toBe(false);
    expect(m({ fund_type: null })).toBe(false);
  });
});

describe('money-in views name real slices', () => {
  const byId = (id: string) => MONEY_IN_VIEWS.find((v) => v.id === id)!;

  it('flags a gift with no fund, which is money nobody has stated a purpose for', () => {
    expect(byId('unrestricted-unknown').match({ fund_id: null })).toBe(true);
    expect(byId('unrestricted-unknown').match({ fund_id: 'f1' })).toBe(false);
  });

  it('reads non-cash off the flag rather than guessing from the amount', () => {
    expect(byId('noncash').match({ is_noncash: true })).toBe(true);
    expect(byId('noncash').match({ is_noncash: false, amount: 0 })).toBe(false);
  });
});
