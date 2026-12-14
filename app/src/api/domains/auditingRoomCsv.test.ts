import { describe, expect, it } from 'vitest';
import {
  AUDITING_EXPORT_POLICY,
  buildMaskedReceiptLedger,
  maskAuditorCaseLabel,
  PLANNED_AUDIT_REPORT_FORMATS,
  receiptHashPrefixOf,
  serializeInspectorBundleCsv,
  type InspectorBundleRowInput,
  type MaskedReceiptLedgerEntry,
  type ReceiptLedgerAction,
  type SerializeInspectorBundleOptions,
} from './auditingRoomCsv';
import { toAssistanceRequest } from './disbursementsModel';
import { toEligibilityReceipt } from './eligibilityVerificationRows';

const HASH = 'abcdef0123456789'.repeat(4);

const receipt = toEligibilityReceipt({
  id: 'rec-1',
  nonprofit_id: 'np-1',
  household_id: '11111111-2222-4333-8444-555555555555',
  applicant_person_id: 'p-1',
  enrollment_id: 'enr-1',
  program_id: 'prog-1',
  consent_id: 'con-1',
  income_band: '=50% AMI',
  income_basis: 'ami',
  income_percent: 48,
  household_size: 4,
  assurance_tier: 1,
  source: 'payroll',
  receipt_hash: HASH,
  status: 'approved',
  approved_by: 'u-approver',
  approved_at: '2026-11-20T10:00:00Z',
  expires_at: '2027-05-20T10:00:00Z',
  revoked_at: null,
  decision_reason: null,
  created_by: 'u-worker',
  created_at: '2026-11-20T09:00:00Z',
  updated_at: '2026-11-20T10:00:00Z',
});

const request = toAssistanceRequest({
  id: 'req-1',
  nonprofit_id: 'np-1',
  household_id: '11111111-2222-4333-8444-555555555555',
  enrollment_id: 'enr-1',
  program_id: 'prog-1',
  receipt_id: 'rec-1',
  fund_id: 'fund-1',
  payee_kind: 'landlord',
  payee_name: 'Oak Apartments',
  payee_vendor_id: 'ven-1',
  amount_cents: 120000,
  currency: 'USD',
  purpose: 'Rent',
  status: 'paid',
  requested_by: 'u-worker',
  approved_by: 'u-finance',
  approved_at: '2026-11-21T10:00:00Z',
  paid_at: '2026-11-22T12:00:00Z',
  decision_reason: null,
  created_at: '2026-11-21T08:00:00Z',
  updated_at: '2026-11-22T12:00:00Z',
});

describe('auditingRoomCsv policy, masking, ledger, and CSV-only serializer', () => {
  it('marks Single Audit, HUD HMIS, and HRSA UDS as Planned and enforces CSV-only policy', () => {
    expect(AUDITING_EXPORT_POLICY).toEqual({
      exportFormat: 'csv',
      mimeType: 'text/csv;charset=utf-8',
      officialAgencyFormatsAvailable: false,
      hipaaClaimed: false,
    });
    expect(PLANNED_AUDIT_REPORT_FORMATS.map((f) => [f.id, f.status, f.exportFormat])).toEqual([
      ['single_audit_2_cfr_200', 'Planned', 'csv_only'],
      ['hud_hmis', 'Planned', 'csv_only'],
      ['hrsa_uds', 'Planned', 'csv_only'],
    ]);
  });

  it('masks resident labels for outside auditors unless sampled, and always masks confidential cases', () => {
    const hhId = '11111111-2222-4333-8444-555555555555';
    expect(
      maskAuditorCaseLabel('Maria Delgado', {
        householdId: hhId,
        outsideAuditor: true,
        sampled: false,
      }),
    ).toBe('D. (11111111)');
    expect(
      maskAuditorCaseLabel('Maria Delgado', {
        householdId: hhId,
        outsideAuditor: true,
        sampled: true,
      }),
    ).toBe('Delgado (11111111)');
    expect(
      maskAuditorCaseLabel('Maria Delgado', {
        householdId: hhId,
        outsideAuditor: true,
        sampled: true,
        restricted: true,
      }),
    ).toBe('Confidential (11111111)');
    expect(receiptHashPrefixOf(HASH)).toBe('abcdef0123');
    expect(receiptHashPrefixOf(null)).toBeNull();
  });

  it('builds masked receipt ledger and neutralizes CSV formula prefixes in inspector bundle', () => {
    const householdsById = new Map([
      [request.householdId, { displayName: 'Maria Delgado', restricted: false }],
    ]);
    const ledger: MaskedReceiptLedgerEntry[] = buildMaskedReceiptLedger({
      receipts: [receipt],
      requests: [request],
      householdsById,
      outsideAuditor: true,
      sampledHouseholdIds: new Set(),
    });
    const firstAction: ReceiptLedgerAction = ledger[0].action;
    expect([firstAction, ledger[0].caseLabel, ledger[0].receiptHashPrefix]).toEqual([
      'payment_paid',
      'D. (11111111)',
      'abcdef0123',
    ]);

    const rows: InspectorBundleRowInput[] = [
      {
        request,
        receipt,
        householdDisplayName: 'Maria Delgado',
        householdRestricted: false,
        consentValid: true,
        checklistComplete: true,
      },
    ];
    const csvOpts: SerializeInspectorBundleOptions = {
      outsideAuditor: true,
      sampledHouseholdIds: new Set(),
    };
    const csv = serializeInspectorBundleCsv(rows, csvOpts);
    expect(csv).toContain('D. (11111111)');
    expect(csv).toContain("'=50% AMI");
    expect(csv).toContain('csv_evidence_only_single_audit_2cfr200_hud_hmis_hrsa_uds_planned');
    expect(csv).not.toContain('Maria');
  });
});
