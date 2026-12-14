import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./pdfHelpers', () => ({
  fmtDateShort: vi.fn((d) => (d ? String(d) : 'N/A')),
  triggerDownload: vi.fn(),
}));

import {
  exportCSV,
  exportDonationsCSV,
  exportTransactionsCSV,
  exportGrantsCSV,
  exportDonorListCSV,
} from './csvExports';
import { triggerDownload } from './pdfHelpers';

describe('csvExports', () => {
  beforeEach(() => vi.clearAllMocks());

  describe('exportCSV', () => {
    it('calls triggerDownload with CSV content', () => {
      exportCSV(
        'test',
        ['Name', 'Value'],
        [
          ['Alice', '100'],
          ['Bob', '200'],
        ],
      );
      expect(triggerDownload).toHaveBeenCalledTimes(1);
      const [content, filename, mime] = triggerDownload.mock.calls[0];
      expect(filename).toBe('test.csv');
      expect(mime).toContain('text/csv');
      expect(content).toContain('Name,Value');
      expect(content).toContain('Alice,100');
    });

    it('escapes cells containing commas', () => {
      exportCSV('test', ['Name'], [['Smith, John']]);
      expect(triggerDownload.mock.calls[0][0]).toContain('"Smith, John"');
    });

    it('escapes cells containing quotes', () => {
      exportCSV('test', ['Name'], [['He said "hello"']]);
      expect(triggerDownload.mock.calls[0][0]).toContain('"He said ""hello"""');
    });

    it('escapes cells containing newlines', () => {
      exportCSV('test', ['Note'], [['Line1\nLine2']]);
      expect(triggerDownload.mock.calls[0][0]).toContain('"Line1\nLine2"');
    });

    it('treats null cells as empty string', () => {
      exportCSV('test', ['Name'], [[null]]);
      expect(triggerDownload.mock.calls[0][0]).toBe('Name\n');
    });

    it('handles empty rows', () => {
      exportCSV('test', ['A', 'B'], []);
      expect(triggerDownload.mock.calls[0][0]).toBe('A,B');
    });
  });

  describe('exportDonationsCSV', () => {
    const DONATION = {
      donor_name: 'Jane',
      amount: 100,
      currency: 'USD',
      created_at: '2026-03-15T00:00:00Z',
    };

    it('exports with correct headers', () => {
      exportDonationsCSV([DONATION]);
      const content = triggerDownload.mock.calls[0][0];
      expect(content).toContain('Donor Name');
      expect(content).toContain('Amount');
    });

    it('handles null input', () => {
      expect(() => exportDonationsCSV(null)).not.toThrow();
    });

    it('uses custom filename', () => {
      exportDonationsCSV([DONATION], 'Custom');
      expect(triggerDownload.mock.calls[0][1]).toBe('Custom.csv');
    });
  });

  describe('exportTransactionsCSV', () => {
    it('exports with correct headers', () => {
      exportTransactionsCSV([{ description: 'Office', amount: 250 }]);
      const content = triggerDownload.mock.calls[0][0];
      expect(content).toContain('Description');
      expect(content).toContain('Category');
    });

    it('handles null input', () => {
      expect(() => exportTransactionsCSV(null)).not.toThrow();
    });
  });

  describe('exportGrantsCSV', () => {
    it('exports with correct headers', () => {
      exportGrantsCSV([{ status: 'submitted', grant_opportunities: { title: 'Grant' } }]);
      const content = triggerDownload.mock.calls[0][0];
      expect(content).toContain('Grant Title');
    });

    it('handles null input', () => {
      expect(() => exportGrantsCSV(null)).not.toThrow();
    });
  });

  describe('exportDonorListCSV', () => {
    const DONATIONS = [
      {
        donor_email: 'a@t.com',
        donor_name: 'Alice',
        amount: 100,
        status: 'completed',
        created_at: '2026-03-01T00:00:00Z',
      },
      {
        donor_email: 'a@t.com',
        donor_name: 'Alice',
        amount: 200,
        status: 'completed',
        created_at: '2026-06-01T00:00:00Z',
      },
    ];

    it('exports donor list', () => {
      exportDonorListCSV({ nonprofit: { name: 'Org' }, donations: DONATIONS, taxYear: 2026 });
      expect(triggerDownload).toHaveBeenCalled();
      const content = triggerDownload.mock.calls[0][0];
      expect(content).toContain('Donor Name');
      expect(content).toContain('Total Donated');
    });

    it('groups same-donor contributions', () => {
      exportDonorListCSV({ nonprofit: { name: 'Org' }, donations: DONATIONS, taxYear: 2026 });
      const content = triggerDownload.mock.calls[0][0];
      expect(content).toContain('300.00');
    });

    it('handles empty donations', () => {
      expect(() => exportDonorListCSV({ nonprofit: { name: 'Org' }, donations: [] })).not.toThrow();
    });
  });
});
