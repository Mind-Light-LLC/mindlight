import { describe, expect, it } from 'vitest';

import { profileColumn } from './columnShapes';
import { CONFIDENT_AT, describeMapping, proposeMapping } from './mappingEngine';

/** A small Bloomerang-shaped export: one row per gift, constituent repeated. */
const EXPORT_ROWS = [
  {
    'Constituent ID': 'C-1001',
    'First Name': 'Ada',
    'Last Name': 'Lovelace',
    'Primary Email': 'ada@example.org',
    'Work Email': 'ada@analytical.example',
    Phone: '(415) 555-0101',
    'Address Line 1': '12 Bridge St',
    City: 'Oakland',
    State: 'CA',
    Zip: '94607',
    'Gift Amount': '$1,200.00',
    'Gift Date': '2024-03-15',
    Campaign: 'Spring Appeal',
    Notes: 'Met at the gala',
  },
  {
    'Constituent ID': 'C-1002',
    'First Name': 'Grace',
    'Last Name': 'Hopper',
    'Primary Email': 'grace@example.org',
    'Work Email': '',
    Phone: '415-555-0102',
    'Address Line 1': '9 Navy Way',
    City: 'Arlington',
    State: 'VA',
    Zip: '22201',
    'Gift Amount': '$250.00',
    'Gift Date': '2024-04-02',
    Campaign: 'Spring Appeal',
    Notes: '',
  },
];

const headersOf = (rows: readonly Record<string, unknown>[]) => Object.keys(rows[0]);

describe('profileColumn', () => {
  it('reads money through currency symbols and thousands separators', () => {
    expect(profileColumn('Gift Amount', ['$1,200.00', '250', '$99.50']).shape).toBe('money');
  });

  it('does not read a date as money', () => {
    expect(profileColumn('Gift Date', ['2024-03-15', '2024-04-02']).shape).toBe('date');
  });

  it('reads slashed dates', () => {
    expect(profileColumn('Date', ['3/15/2024', '4/2/2024']).shape).toBe('date');
  });

  it('reads email', () => {
    expect(profileColumn('Ref', ['ada@example.org', 'grace@example.org']).shape).toBe('email');
  });

  it('reads phone', () => {
    expect(profileColumn('Tel', ['(415) 555-0101', '415-555-0102']).shape).toBe('phone');
  });

  it('separates a postal code from an amount', () => {
    expect(profileColumn('Zip', ['94607', '22201']).shape).toBe('postal');
  });

  it('calls a column with no values empty', () => {
    expect(profileColumn('Unused', ['', '  ', null]).shape).toBe('empty');
  });

  it('reports fill rate over the sampled cells', () => {
    expect(profileColumn('Work Email', ['a@b.co', '', '']).fillRate).toBeCloseTo(1 / 3);
  });

  it('calls compact, near-unique, space-free tokens an identifier', () => {
    expect(profileColumn('Ref', ['C-1001', 'C-1002', 'C-1003']).shape).toBe('identifier');
  });

  it('calls repeated prose text, not an identifier', () => {
    const shape = profileColumn('Notes', [
      'met at the gala',
      'met at the gala',
      'called back',
    ]).shape;
    expect(shape).toBe('text');
  });
});

describe('proposeMapping', () => {
  it('maps a realistic export and reports no missing required field', () => {
    const proposal = proposeMapping(headersOf(EXPORT_ROWS), EXPORT_ROWS);

    expect(proposal.mapping.amount).toBe('Gift Amount');
    expect(proposal.mapping.created_at).toBe('Gift Date');
    expect(proposal.mapping.donor_email).toBe('Primary Email');
    expect(proposal.mapping.first_name).toBe('First Name');
    expect(proposal.mapping.last_name).toBe('Last Name');
    expect(proposal.mapping.address_zip).toBe('Zip');
    expect(proposal.missingRequired).toEqual([]);
  });

  it('keeps Work Email off the primary email field', () => {
    const proposal = proposeMapping(headersOf(EXPORT_ROWS), EXPORT_ROWS);
    expect(proposal.mapping.email_work).toBe('Work Email');
    expect(proposal.mapping.donor_email).toBe('Primary Email');
  });

  it('never binds one column to two fields', () => {
    const proposal = proposeMapping(headersOf(EXPORT_ROWS), EXPORT_ROWS);
    const headers = proposal.bindings.map((b) => b.header);
    expect(new Set(headers).size).toBe(headers.length);
  });

  it('rates a binding backed by both header and values as confident', () => {
    const proposal = proposeMapping(headersOf(EXPORT_ROWS), EXPORT_ROWS);
    const amount = proposal.bindings.find((b) => b.field === 'amount');
    expect(amount?.confidence).toBeGreaterThanOrEqual(CONFIDENT_AT);
    expect(amount?.reason).toContain('money');
  });

  it('refuses a header whose values contradict it, and leaves the field unbound', () => {
    const rows = [
      { 'Gift Date': 'ada@example.org', Amount: '10' },
      { 'Gift Date': 'grace@example.org', Amount: '20' },
    ];
    const proposal = proposeMapping(headersOf(rows), rows);

    expect(proposal.mapping.created_at).toBeUndefined();
    const refusal = proposal.refusals.find((r) => r.field === 'created_at');
    expect(refusal?.header).toBe('Gift Date');
    expect(refusal?.reason).toContain('email');
  });

  it('binds a column whose header says nothing but whose values do', () => {
    const rows = [
      { Ref: 'ada@example.org', Amount: '10' },
      { Ref: 'grace@example.org', Amount: '20' },
    ];
    const proposal = proposeMapping(headersOf(rows), rows);

    expect(proposal.mapping.donor_email).toBe('Ref');
    const binding = proposal.bindings.find((b) => b.field === 'donor_email');
    expect(binding?.confidence).toBeLessThan(CONFIDENT_AT);
    expect(proposal.needsReview.map((b) => b.field)).toContain('donor_email');
  });

  it('reports columns carrying data that nothing claimed', () => {
    const rows = [
      { Amount: '10', 'Board Liaison Initials': 'RB' },
      { Amount: '20', 'Board Liaison Initials': 'KT' },
    ];
    const proposal = proposeMapping(headersOf(rows), rows);
    expect(proposal.unmappedHeaders.map((p) => p.header)).toContain('Board Liaison Initials');
  });

  it('does not report an entirely empty column as unmapped data', () => {
    const rows = [
      { Amount: '10', Spare: '' },
      { Amount: '20', Spare: '' },
    ];
    const proposal = proposeMapping(headersOf(rows), rows);
    expect(proposal.unmappedHeaders.map((p) => p.header)).not.toContain('Spare');
  });

  it('names the required field when no column can carry it', () => {
    const rows = [{ 'Donor Name': 'Ada Lovelace' }, { 'Donor Name': 'Grace Hopper' }];
    const proposal = proposeMapping(headersOf(rows), rows);
    expect(proposal.missingRequired.map((f) => f.key)).toContain('amount');
  });

  it('is order independent across the header list', () => {
    const reversed = EXPORT_ROWS.map((row) =>
      Object.fromEntries(Object.entries(row).reverse()),
    ) as Record<string, unknown>[];
    const forward = proposeMapping(headersOf(EXPORT_ROWS), EXPORT_ROWS).mapping;
    const backward = proposeMapping(headersOf(reversed), reversed).mapping;
    expect(backward).toEqual(forward);
  });
});

describe('describeMapping', () => {
  const headers = headersOf(EXPORT_ROWS);

  it('describes the mapping in the form, not the one that was proposed', () => {
    const proposed = proposeMapping(headers, EXPORT_ROWS);
    // The org corrects the engine: gifts are dated by when they were received.
    const edited = { ...proposed.mapping, created_at: 'Gift Date', campaign: 'Notes' };
    const described = describeMapping(edited, headers, EXPORT_ROWS, proposed);

    expect(described.bindings.find((b) => b.field === 'campaign')?.header).toBe('Notes');
    expect(described.unmappedHeaders.map((p) => p.header)).not.toContain('Notes');
    expect(described.unmappedHeaders.map((p) => p.header)).toContain('Campaign');
  });

  it('does not second-guess a column a person chose', () => {
    const described = describeMapping({ amount: 'Notes' }, headers, EXPORT_ROWS);
    const binding = described.bindings.find((b) => b.field === 'amount');

    expect(binding?.header).toBe('Notes');
    expect(binding?.confidence).toBe(1);
    expect(described.needsReview).toEqual([]);
  });

  it('keeps the engine reason for a binding the person left alone', () => {
    const proposed = proposeMapping(headers, EXPORT_ROWS);
    const described = describeMapping(proposed.mapping, headers, EXPORT_ROWS, proposed);
    const amount = described.bindings.find((b) => b.field === 'amount');

    expect(amount?.reason).toContain('Header matches');
    expect(amount?.confidence).toBe(
      proposed.bindings.find((b) => b.field === 'amount')?.confidence,
    );
  });

  it('reports a required field the person cleared', () => {
    const described = describeMapping({ donor_email: 'Primary Email' }, headers, EXPORT_ROWS);
    expect(described.missingRequired.map((f) => f.key)).toContain('amount');
  });

  it('drops a refusal once the person binds that field themselves', () => {
    const rows = [
      { 'Gift Date': 'ada@example.org', Amount: '10', When: '2024-01-05' },
      { 'Gift Date': 'grace@example.org', Amount: '20', When: '2024-02-05' },
    ];
    const proposed = proposeMapping(headersOf(rows), rows);
    expect(proposed.refusals.some((r) => r.field === 'created_at')).toBe(true);

    const described = describeMapping(
      { ...proposed.mapping, created_at: 'When' },
      headersOf(rows),
      rows,
      proposed,
    );
    expect(described.refusals.some((r) => r.field === 'created_at')).toBe(false);
  });
});

describe('proposeMapping on columns donor exports repeat', () => {
  it('binds a repeated Email header (parsed as "Email_1") as another address, not dropped data', () => {
    const rows = [
      { Name: 'Ada', Email: 'ada@home.example', Email_1: 'ada@work.example', Amount: '10' },
      { Name: 'Bob', Email: 'bob@home.example', Email_1: 'bob@work.example', Amount: '20' },
    ];
    const { mapping, unmappedHeaders } = proposeMapping(Object.keys(rows[0]), rows);
    expect(mapping.donor_email).toBe('Email');
    expect(mapping.email_alternate).toBe('Email_1');
    expect(unmappedHeaders.map((p) => p.header)).not.toContain('Email_1');
  });

  it('reads "Payment type" as how the money moved, beside a real "Gift type"', () => {
    const rows = [
      { Name: 'Ada', 'Gift type': 'Gift', 'Payment type': 'Check', Amount: '10' },
      { Name: 'Bob', 'Gift type': 'Pledge', 'Payment type': 'Cash', Amount: '20' },
    ];
    const { mapping } = proposeMapping(Object.keys(rows[0]), rows);
    expect(mapping.gift_type).toBe('Gift type');
    expect(mapping.payment_method).toBe('Payment type');
  });
});
