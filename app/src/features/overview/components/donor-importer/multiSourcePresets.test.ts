import { describe, expect, it } from 'vitest';
import {
  applyPresetMapping,
  cleanCurrencyCell,
  cleanDateCell,
  detectDonorCsvPreset,
  prepareMultiSourceDataset,
  type StagedCsvSourceFile,
} from './multiSourcePresets';
import { buildImportPlan } from './importPlan';

describe('multiSourcePresets', () => {
  it('auto-detects Keela, Paybee, and Employer Matching Gift presets from CSV headers', () => {
    expect(
      detectDonorCsvPreset([
        'Transaction ID',
        'Origin ID',
        'Total Amount of Gift',
        'Date of Gift',
        'Impact Area',
      ]),
    ).toBe('keela');

    expect(
      detectDonorCsvPreset([
        'Paybee Transaction ID',
        'Paddle Number',
        'Bidder Name',
        'Winning Bid',
        'Event Name',
      ]),
    ).toBe('paybee');

    expect(
      detectDonorCsvPreset([
        'Benevity Transaction ID',
        'Employee Email',
        'Employer Name',
        'Match Status',
        'Company Match Amount',
      ]),
    ).toBe('matching_gift');

    expect(detectDonorCsvPreset(['Name', 'Email', 'Amount', 'Date'])).toBe('generic');
  });

  it('normalizes currency and date strings deterministically', () => {
    expect(cleanCurrencyCell('$2,500.75')).toBe(2500.75);
    expect(cleanCurrencyCell('($100.00)')).toBe(-100);
    expect(cleanCurrencyCell('')).toBeNull();
    expect(cleanDateCell('09/13/2026')).toBe('2026-09-13');
    expect(cleanDateCell('Sep 13, 2026')).toBe('2026-09-13');
    expect(cleanDateCell('2026-10-02T14:20:00Z')).toBe('2026-10-02');
  });

  it('applies vendor preset column bindings onto DonorImportMapping', () => {
    const headers = [
      'Paybee Transaction ID',
      'Paddle Number',
      'Bidder Name',
      'Bidder Email',
      'Paddle Raise Amount',
      'Tax Deductible Amount',
      'Event Date',
      'Event Name',
    ];
    const rows = [
      {
        'Paybee Transaction ID': 'PB-1',
        'Paddle Number': '18',
        'Bidder Name': 'Priya Nair',
        'Bidder Email': 'priya@example.org',
        'Paddle Raise Amount': '$500.00',
        'Tax Deductible Amount': '$425.00',
        'Event Date': '09/13/2026',
        'Event Name': 'Narika Gala 2026',
      },
    ];
    const mapping = applyPresetMapping(headers, rows, 'paybee');
    expect(mapping).toMatchObject({
      source_gift_id: 'Paybee Transaction ID',
      constituent_id: 'Paddle Number',
      donor_name: 'Bidder Name',
      donor_email: 'Bidder Email',
      amount: 'Paddle Raise Amount',
      deductible_amount: 'Tax Deductible Amount',
      created_at: 'Event Date',
      campaign: 'Event Name',
    });
  });

  it('deduplicates constituents and collapses duplicate gifts across Keela, Paybee, and Employer Match without fabricating emails', () => {
    const sources: StagedCsvSourceFile[] = [
      {
        fileName: 'keela-gifts.csv',
        preset: 'keela',
        headers: [
          'Transaction ID',
          'Origin ID',
          'Name - First Name',
          'Name - Last Name',
          'Primary Email',
          'Primary Postal Code',
          'Total Amount of Gift',
          'Date of Gift',
          'Impact Area',
        ],
        rows: [
          {
            'Transaction ID': 'K-10',
            'Origin ID': 'C-1',
            'Name - First Name': 'Priya',
            'Name - Last Name': 'Nair',
            'Primary Email': 'Priya@Example.org',
            'Primary Postal Code': '94538',
            'Total Amount of Gift': '$250.00',
            'Date of Gift': '09/01/2026',
            'Impact Area': 'Helpline',
          },
          {
            'Transaction ID': 'K-10',
            'Origin ID': 'C-1',
            'Name - First Name': 'Priya',
            'Name - Last Name': 'Nair',
            'Primary Email': 'priya@example.org',
            'Primary Postal Code': '94538',
            'Total Amount of Gift': '250.00',
            'Date of Gift': '2026-09-01',
            'Impact Area': 'Helpline',
          },
          {
            'Transaction ID': 'K-11',
            'Origin ID': 'C-2',
            'Name - First Name': 'Meena',
            'Name - Last Name': 'Desai',
            'Primary Email': '',
            'Primary Postal Code': '94539',
            'Total Amount of Gift': '$400.00',
            'Date of Gift': '2026-09-04',
            'Impact Area': 'Shelter',
          },
        ],
      },
      {
        fileName: 'paybee-gala.csv',
        preset: 'paybee',
        headers: [
          'Paybee Transaction ID',
          'Paddle Number',
          'Bidder Name',
          'Bidder Email',
          'Zip Code',
          'Winning Bid',
          'Event Date',
          'Event Name',
        ],
        rows: [
          {
            'Paybee Transaction ID': 'PB-20',
            'Paddle Number': '55',
            'Bidder Name': 'Priya Nair',
            'Bidder Email': 'PRIYA@example.org',
            'Zip Code': '94538',
            'Winning Bid': '$1,000.00',
            'Event Date': 'Sep 13, 2026',
            'Event Name': 'Gala 2026',
          },
          {
            'Paybee Transaction ID': 'PB-21',
            'Paddle Number': '88',
            'Bidder Name': 'Meena Desai',
            'Bidder Email': '',
            'Zip Code': '94539',
            'Winning Bid': '$300.00',
            'Event Date': '09/13/2026',
            'Event Name': 'Gala 2026',
          },
        ],
      },
      {
        fileName: 'benevity-match.csv',
        preset: 'matching_gift',
        headers: [
          'Match Reference ID',
          'Employee Name',
          'Employee Email',
          'Employer Name',
          'Match Status',
          'Company Match Amount',
          'Disbursement Date',
          'Program Designation',
        ],
        rows: [
          {
            'Match Reference ID': 'BEN-99',
            'Employee Name': 'Priya Nair',
            'Employee Email': 'priya@example.org',
            'Employer Name': 'Adobe Inc.',
            'Match Status': 'Disbursed',
            'Company Match Amount': '$250.00',
            'Disbursement Date': '2026-10-01',
            'Program Designation': 'Helpline',
          },
        ],
      },
    ];

    const prepared = prepareMultiSourceDataset(sources);
    expect(prepared.summary).toEqual({
      rawRows: 6,
      cleanedGifts: 5,
      deduplicatedConstituents: 2,
      duplicatesCollapsed: 1,
      matchingGiftRows: 1,
      detectedPresets: ['keela', 'paybee', 'matching_gift'],
    });

    const plan = buildImportPlan(prepared.cleanedRows, prepared.mapping, { currentYear: 2026 });
    expect(plan.payloads).toHaveLength(5);
    expect(plan.donors).toHaveLength(2);
    const meenaPayloads = plan.payloads.filter((p) => p.donor_name === 'Meena Desai');
    expect(meenaPayloads).toHaveLength(2);
    expect(meenaPayloads.every((p) => p.donor_email === null)).toBe(true);
  });
});
