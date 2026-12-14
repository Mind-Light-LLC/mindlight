import { describe, expect, it } from 'vitest';
import { buildControllerGlCloseExport } from './corporateCsrGlClose';
import type { CorporateMatchRequestRow, CorporatePayoutBatchRow } from './corporateCsrLiveTypes';

const sampleBatch: CorporatePayoutBatchRow = {
  id: 'batch-1',
  corporate_principal_id: 'corp-1',
  batch_label: 'Q4 Batch #1',
  fiscal_year: 2026,
  fiscal_quarter: 'Q4',
  total_match_cents: 50000,
  total_fee_coverage_cents: 1000,
  charity_count: 1,
  request_count: 1,
  status: 'settled',
  controller_approved_by: 'controller-1',
  controller_approved_at: '2026-12-01T00:00:00Z',
  ach_settled_at: '2026-12-02T00:00:00Z',
  created_at: '2026-11-30T00:00:00Z',
  updated_at: '2026-12-02T00:00:00Z',
  deleted_at: null,
};

const sampleRequest: CorporateMatchRequestRow = {
  id: 'req-1',
  corporate_principal_id: 'corp-1',
  employee_id: 'emp-1',
  nonprofit_id: 'np-1',
  recipient_name: 'Oakland Food Pantry, Inc.',
  recipient_ein: '94-1234567',
  ntee_code: 'K31',
  source: 'every_org_auto',
  every_org_charge_id: 'chg-1',
  receipt_storage_path: null,
  employee_gift_cents: 50000,
  requested_match_cents: 50000,
  fee_coverage_cents: 1000,
  fiscal_year: 2026,
  status: 'paid',
  ab488_verified: true,
  ofac_cleared: true,
  irs_pub1771_compliant: true,
  quid_pro_quo_zero: true,
  payout_batch_id: 'batch-1',
  submitted_at: '2026-11-20T10:00:00Z',
  updated_at: '2026-12-02T00:00:00Z',
  deleted_at: null,
};

describe('corporateCsrGlClose', () => {
  it('builds balanced GL journal lines with CSV escaping and IRS Pub 1771 audit', () => {
    const exp = buildControllerGlCloseExport({
      corporateName: 'Acme Corp',
      fiscalYear: 2026,
      fiscalQuarter: 'Q4',
      batches: [sampleBatch],
      matchRequests: [sampleRequest],
    });
    expect(exp.isBalanced).toBe(true);
    expect(exp.totalDebitsCents).toBe(51000);
    expect(exp.totalCreditsCents).toBe(51000);
    expect(exp.csvContent).toContain('"Oakland Food Pantry, Inc."');
    expect(exp.pub1771Audit.allCompliant).toBe(true);
    expect(exp.pub1771Audit.compliantCount).toBe(1);
  });

  it('handles empty request sets cleanly', () => {
    const exp = buildControllerGlCloseExport({
      corporateName: 'Acme Corp',
      fiscalYear: 2026,
      fiscalQuarter: 'Q1',
      batches: [],
      matchRequests: [],
    });
    expect(exp.isBalanced).toBe(true);
    expect(exp.journalLines).toHaveLength(0);
    expect(exp.pub1771Audit.totalReceipts).toBe(0);
    expect(exp.pub1771Audit.allCompliant).toBe(false);
  });
});
