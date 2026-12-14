/**
 * Controller GL close journal CSV and IRS Pub 1771 substantiation audit builder.
 * Pure, deterministic, zero `any`, zero em dashes.
 */
import type {
  ControllerGlCloseExport,
  ControllerGlCloseInput,
  ControllerGlJournalLine,
  IrsPub1771ReceiptRecord,
} from './corporateCsrLiveTypes';

const EIN_PATTERN = /^\d{2}-\d{7}$/;

const csvEscape = (raw: string): string =>
  /[",\n]/.test(raw) ? `"${raw.replace(/"/g, '""')}"` : raw;

const centsToUsdDecimal = (cents: number): string => (cents / 100).toFixed(2);

export function buildControllerGlCloseExport(
  input: ControllerGlCloseInput,
): ControllerGlCloseExport {
  const expenseCode = input.expenseAccountCode ?? '6420';
  const expenseName = input.expenseAccountName ?? 'Charitable Contributions';
  const feeCode = input.feeAccountCode ?? '6425';
  const feeName = input.feeAccountName ?? 'Charitable Processing Fees';
  const cashCode = input.cashAccountCode ?? '1010';
  const cashName = input.cashAccountName ?? 'Operating Treasury ACH';

  const deptByEmployee = new Map(
    (input.employees ?? []).map((emp) => [emp.id, emp.department] as const),
  );
  const settledRequests = input.matchRequests.filter(
    (r) => r.status === 'paid' || r.status === 'batched' || r.status === 'approved',
  );

  const journalLines: ControllerGlJournalLine[] = [];
  for (const req of settledRequests) {
    const entryDate = req.submitted_at.slice(0, 10);
    const dept = deptByEmployee.get(req.employee_id) ?? 'General';
    journalLines.push({
      entryDate,
      accountCode: expenseCode,
      accountName: expenseName,
      department: dept,
      recipientEin: req.recipient_ein,
      recipientName: req.recipient_name,
      debitCents: req.requested_match_cents,
      creditCents: 0,
      memo: `${input.fiscalQuarter} ${input.fiscalYear} matching gift to ${req.recipient_name}`,
    });
    if (req.fee_coverage_cents > 0) {
      journalLines.push({
        entryDate,
        accountCode: feeCode,
        accountName: feeName,
        department: dept,
        recipientEin: req.recipient_ein,
        recipientName: req.recipient_name,
        debitCents: req.fee_coverage_cents,
        creditCents: 0,
        memo: `Covered processing fee for ${req.recipient_name}`,
      });
    }
    journalLines.push({
      entryDate,
      accountCode: cashCode,
      accountName: cashName,
      department: dept,
      recipientEin: req.recipient_ein,
      recipientName: req.recipient_name,
      debitCents: 0,
      creditCents: req.requested_match_cents + req.fee_coverage_cents,
      memo: `Treasury ACH disbursement (${input.batches.length} batches)`,
    });
  }

  const totalDebitsCents = journalLines.reduce((sum, l) => sum + l.debitCents, 0);
  const totalCreditsCents = journalLines.reduce((sum, l) => sum + l.creditCents, 0);
  const header =
    'Date,AccountCode,AccountName,Department,RecipientEIN,RecipientName,DebitUSD,CreditUSD,Memo';
  const rows = journalLines.map((line) =>
    [
      line.entryDate,
      line.accountCode,
      line.accountName,
      line.department,
      line.recipientEin,
      line.recipientName,
      centsToUsdDecimal(line.debitCents),
      centsToUsdDecimal(line.creditCents),
      line.memo,
    ]
      .map(csvEscape)
      .join(','),
  );

  const records: IrsPub1771ReceiptRecord[] = settledRequests.map((req) => {
    const hasEin = EIN_PATTERN.test(req.recipient_ein);
    const hasDate = !Number.isNaN(Date.parse(req.submitted_at));
    const hasCashAmount = req.requested_match_cents > 0;
    const hasZeroQuidProQuo = req.quid_pro_quo_zero;
    return {
      requestId: req.id,
      recipientName: req.recipient_name,
      recipientEin: req.recipient_ein,
      submittedAt: req.submitted_at,
      amountCents: req.requested_match_cents,
      hasEin,
      hasDate,
      hasCashAmount,
      hasZeroQuidProQuo,
      compliant:
        hasEin && hasDate && hasCashAmount && hasZeroQuidProQuo && req.irs_pub1771_compliant,
    };
  });
  const compliantCount = records.filter((r) => r.compliant).length;

  return {
    corporateName: input.corporateName,
    fiscalYear: input.fiscalYear,
    fiscalQuarter: input.fiscalQuarter,
    generatedAtIso: new Date().toISOString(),
    journalLines,
    totalDebitsCents,
    totalCreditsCents,
    isBalanced: totalDebitsCents === totalCreditsCents,
    csvContent: [header, ...rows].join('\n'),
    pub1771Audit: {
      totalReceipts: records.length,
      compliantCount,
      missingDisclosureCount: records.length - compliantCount,
      allCompliant: records.length > 0 && compliantCount === records.length,
      records,
    },
  };
}
