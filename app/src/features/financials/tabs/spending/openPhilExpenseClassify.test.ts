import { describe, expect, it, afterEach, vi } from 'vitest';
import { openPhilExpenseClassify } from './openPhilExpenseClassify';
import { MONEY_ROW_SOURCE_KIND } from '@lib/philSourceContext.constants';

/**
 * This helper is the ONLY thing that binds a transaction to a Phil turn, so these
 * tests are what stop `expense_categorize` from going back to being unreachable.
 * The prompt assertions are not style checks: a prompt that names a class turns the
 * human's three buttons into a rubber stamp.
 */

function captureOpenPhil() {
  const seen: Array<Record<string, unknown>> = [];
  const listener = (e: Event) => seen.push((e as CustomEvent).detail as Record<string, unknown>);
  window.addEventListener('open-phil', listener);
  return {
    seen,
    stop: () => window.removeEventListener('open-phil', listener),
  };
}

const ROW = {
  transactionId: '8f2c1d4e-0000-4000-8000-000000000001',
  nonprofitId: 'np-1',
  description: 'SYSCO FOOD SERVICE',
  vendorName: 'Sysco',
};

afterEach(() => vi.restoreAllMocks());

describe('openPhilExpenseClassify', () => {
  it('binds the row to the turn under the money-row source kind', () => {
    const cap = captureOpenPhil();
    expect(openPhilExpenseClassify(ROW)).toBe(true);
    expect(cap.seen).toHaveLength(1);
    expect(cap.seen[0].sourceContext).toEqual({
      kind: MONEY_ROW_SOURCE_KIND,
      transactionId: ROW.transactionId,
      nonprofitId: 'np-1',
    });
    cap.stop();
  });

  it('names the charge but never names a class', () => {
    const cap = captureOpenPhil();
    openPhilExpenseClassify(ROW);
    const prompt = String(cap.seen[0].prompt);
    expect(prompt).toContain('SYSCO FOOD SERVICE');
    // It may LIST the three options, but it must not assert one as the answer.
    expect(prompt).toMatch(/do not choose for me/i);
    expect(prompt).not.toMatch(
      /(should|looks like|probably|likely) (be )?(program|management|fundraising)\b/i,
    );
    cap.stop();
  });

  it('says nothing changes without approval', () => {
    const cap = captureOpenPhil();
    openPhilExpenseClassify(ROW);
    expect(String(cap.seen[0].prompt)).toMatch(/until I approve/i);
    cap.stop();
  });

  it('falls back to the vendor when there is no description', () => {
    const cap = captureOpenPhil();
    openPhilExpenseClassify({ ...ROW, description: null });
    expect(String(cap.seen[0].prompt)).toContain('Sysco');
    cap.stop();
  });

  it('refuses rather than opening Phil with nothing bound', () => {
    const cap = captureOpenPhil();
    expect(openPhilExpenseClassify({ ...ROW, transactionId: '  ' })).toBe(false);
    expect(openPhilExpenseClassify({ ...ROW, nonprofitId: '' })).toBe(false);
    // A turn with no bound row would abstain on the missing transaction and read as
    // Phil being broken, so the control must simply not fire.
    expect(cap.seen).toHaveLength(0);
    cap.stop();
  });
});
