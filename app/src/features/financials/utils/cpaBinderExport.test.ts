import { describe, expect, it } from 'vitest';
import { evaluateBooksBalance } from './booksBalanceEngine';
import { buildCpaBinderCsv } from './cpaBinderExport';

describe('buildCpaBinderCsv', () => {
  it('produces RFC-4180 escaped CSV rows covering summary, balance checks, Part IX, and GL detail', () => {
    const summary = evaluateBooksBalance({
      connectedProviders: ['plaid', 'quickbooks'],
      bankCashBalance: 50000,
      funds: [{ id: 'f1', restriction_type: 'restricted', balance: 15000 }],
      trialBalanceLines: [
        { account_name: 'Cash', debit: 50000, credit: 0 },
        { account_name: 'Net Assets', debit: 0, credit: 50000 },
      ],
      transactions: [
        {
          id: 'qb-1',
          source: 'quickbooks',
          transaction_type: 'expense',
          transaction_date: '2026-11-20',
          amount: -320.5,
          vendor_name: 'Harbor "Youth" Supplies, LLC',
          function_type: 'program',
          program_area: 'After-School Arts',
          receipt_url: 'https://files.example/r-320.pdf',
        },
        {
          id: 'plaid-1',
          source: 'plaid',
          transaction_type: 'expense',
          transaction_date: '2026-11-20',
          amount: -320.5,
        },
      ],
    });

    const csv = buildCpaBinderCsv(summary, 'Harbor Community, Inc.');
    const lines = csv.split('\n');

    expect(lines[0]).toBe(
      'Section,Metric / Date,Account / Vendor,Program / Fund,Function,Amount / Status,Receipt / Proof',
    );
    expect(csv).toContain('"Harbor Community, Inc."');
    expect(csv).toContain('CPA Ready');
    expect(csv).toContain('Form 990 Part IX,Program Expenses,,,program,320.50');
    expect(csv).toContain('"Harbor ""Youth"" Supplies, LLC"');
    expect(csv).toContain('After-School Arts,program,-320.50,https://files.example/r-320.pdf');
  });

  it('reports check counts and fallback defaults when no sources are connected', () => {
    const summary = evaluateBooksBalance({
      connectedProviders: [],
      transactions: [
        {
          id: 'm-1',
          source: null,
          transaction_type: 'expense',
          transaction_date: '2026-11-01',
          amount: 'not-a-number',
          description: 'Misc adjustment',
        },
      ],
    });

    const csv = buildCpaBinderCsv(summary);
    expect(csv).toContain('Summary,Organization,Connected Sources,None,,0/4 checks passing,');
    expect(csv).toContain('GL Detail,2026-11-01,Misc adjustment,unrestricted,uncoded,0.00,');
  });
});
