import { deriveQuickBooksRequestId } from '../adapters/quickbooks/requestId.ts';
import { QuickBooksBillWriteError } from '../adapters/quickbooks/billWrite.ts';
import type {
  InvoiceCompletion,
  InvoiceDestination,
  InvoiceExecution,
  InvoiceExecutionIdentity,
  InvoiceExecutionPorts,
  InvoiceExecutionResult,
} from './invoiceExecutionContract.ts';
import {
  assertSameInvoicePlan,
  decodeInvoiceExecution,
  invoiceProviderId,
  invoiceRecord,
  invoiceUuid,
} from './invoiceExecutionReceipt.ts';

const UNKNOWN =
  'The bill outcome is unknown. Verify this execution before continuing; do not create another bill.';
function result(receipt: InvoiceExecution, error: string | null = null): InvoiceExecutionResult {
  return { status: receipt.status, receipt, receiptPersisted: true, error };
}
function uncertain(receipt: InvoiceExecution): InvoiceExecutionResult {
  return { status: 'unknown', receipt, receiptPersisted: false, error: UNKNOWN };
}
function destinationMatches(receipt: InvoiceExecution, destination: InvoiceDestination): void {
  if (
    destination.nonprofitId !== receipt.nonprofitId ||
    destination.connectorId !== receipt.connectorId ||
    destination.realmId !== receipt.realmId ||
    destination.vendor.id !== receipt.vendorRef ||
    destination.account.id !== receipt.accountRef ||
    destination.vendor.active !== true ||
    destination.account.active !== true ||
    !destination.vendor.name.trim() ||
    !destination.account.name.trim() ||
    !['Expense', 'Other Expense', 'Cost of Goods Sold'].includes(destination.account.type)
  ) {
    throw new Error(
      'Select an active vendor and expense account in the reviewed QuickBooks company.',
    );
  }
  if (
    destination.homeCurrency !== receipt.currency ||
    destination.vendor.currency !== receipt.currency ||
    ![0, 2, 3, 4].includes(destination.currencyScale ?? -1) ||
    (destination.currencyScale === 0 && receipt.amountHundredths % 100 !== 0)
  ) {
    throw new Error(
      'The company, vendor and invoice need a verified matching currency and supported precision. Foreign currency requires a separate exchange-rate review.',
    );
  }
}
function decodeBound(value: unknown, receipt: InvoiceExecution): InvoiceExecution {
  const decoded = decodeInvoiceExecution(value, receipt);
  assertSameInvoicePlan(receipt, decoded);
  return decoded;
}
function acknowledges(receipt: InvoiceExecution, completion: InvoiceCompletion): boolean {
  return (
    receipt.status === completion.outcome &&
    receipt.providerRequestId === completion.requestId &&
    receipt.externalId === completion.externalId
  );
}
async function loadResult(
  ports: InvoiceExecutionPorts,
  receipt: InvoiceExecution,
  completion: InvoiceCompletion,
): Promise<InvoiceExecutionResult | null> {
  try {
    const current = decodeBound(await ports.load(receipt), receipt);
    if (acknowledges(current, completion))
      return result(current, current.status === 'unknown' ? UNKNOWN : null);
    if (
      current.status === 'written' &&
      current.providerRequestId === completion.requestId &&
      (completion.externalId === null || current.externalId === completion.externalId)
    )
      return result(current);
    if (current.status === 'unknown') return result(current, UNKNOWN);
  } catch {
    /* An unavailable canonical read cannot confirm completion. */
  }
  return null;
}
async function complete(
  ports: InvoiceExecutionPorts,
  receipt: InvoiceExecution,
  completion: InvoiceCompletion,
): Promise<InvoiceExecutionResult> {
  try {
    const acknowledged = decodeBound(await ports.finish(receipt, completion), receipt);
    if (!acknowledges(acknowledged, completion))
      throw new Error('The saved receipt does not match this provider result.');
    return result(acknowledged, completion.error);
  } catch {
    const current = await loadResult(ports, receipt, completion);
    if (current) return current;
  }
  if (completion.outcome !== 'unknown') {
    const unknown: InvoiceCompletion = {
      ...completion,
      outcome: 'unknown',
      externalId: null,
      verifiedBody: null,
      error: UNKNOWN,
    };
    try {
      const acknowledged = decodeBound(await ports.finish(receipt, unknown), receipt);
      if (acknowledges(acknowledged, unknown)) return result(acknowledged, UNKNOWN);
    } catch {
      /* The original executing receipt still prevents a second dispatch. */
    }
    const current = await loadResult(ports, receipt, completion);
    if (current) return current;
  }
  return uncertain(receipt);
}
export async function confirmInvoiceExecution(
  identity: InvoiceExecutionIdentity,
  ports: InvoiceExecutionPorts,
): Promise<InvoiceExecutionResult> {
  const planned = decodeInvoiceExecution(await ports.load(identity), identity);
  if (['unknown', 'written', 'rejected'].includes(planned.status))
    return result(planned, planned.status === 'unknown' ? UNKNOWN : null);
  if (planned.status === 'planned')
    destinationMatches(planned, await ports.inspectDestination(structuredClone(planned)));
  const claimedValue = await ports.claim(identity);
  const claimed = decodeBound(claimedValue, planned);
  const claim = invoiceRecord(claimedValue);
  if (claim?.dispatch === false)
    return result(claimed, claimed.status === 'unknown' ? UNKNOWN : null);
  if (
    claim?.dispatch !== true ||
    planned.status !== 'planned' ||
    claimed.status !== 'executing' ||
    !invoiceUuid(claim.lease_token)
  ) {
    throw new Error('A valid winning invoice lease is required before dispatch.');
  }
  const requestId = await deriveQuickBooksRequestId({
    nonprofitId: claimed.nonprofitId,
    connectorId: claimed.connectorId,
    realmId: claimed.realmId,
    operation: 'create_bill',
    operationKey: claimed.executionId,
  });
  const completion: InvoiceCompletion = {
    leaseToken: claim.lease_token,
    outcome: 'unknown',
    requestId,
    externalId: null,
    error: UNKNOWN,
    verifiedBody: null,
  };
  let externalId: string;
  try {
    const ref = await ports.postBill(structuredClone(claimed), {
      method: 'POST',
      path: `/v3/company/${encodeURIComponent(claimed.realmId)}/bill?minorversion=65&requestid=${requestId}`,
      body: structuredClone(claimed.providerBody),
    });
    if (!invoiceProviderId(ref?.externalId))
      throw new Error('No valid provider bill was returned.');
    externalId = ref.externalId;
  } catch (error) {
    if (
      error instanceof QuickBooksBillWriteError &&
      error.outcome === 'rejected' &&
      error.requestId === requestId
    ) {
      completion.outcome = 'rejected';
      completion.error =
        'QuickBooks rejected this bill. Review the stored execution before continuing.';
    }
    return await complete(ports, claimed, completion);
  }
  try {
    const body = invoiceRecord(await ports.readBill(structuredClone(claimed), externalId));
    if (!body || body.Id !== externalId)
      throw new Error('The provider bill could not be verified.');
    return await complete(ports, claimed, {
      ...completion,
      outcome: 'written',
      externalId,
      error: null,
      verifiedBody: body,
    });
  } catch {
    return await complete(ports, claimed, completion);
  }
}
export async function recoverInvoiceExecution(
  identity: InvoiceExecutionIdentity,
  externalId: string,
  ports: InvoiceExecutionPorts,
): Promise<InvoiceExecutionResult> {
  if (!invoiceProviderId(externalId)) throw new Error('Choose an existing QuickBooks bill ID.');
  const receipt = decodeInvoiceExecution(await ports.load(identity), identity);
  if (receipt.status === 'written' && receipt.externalId === externalId) return result(receipt);
  if (receipt.status !== 'unknown')
    throw new Error('Only an unknown bill execution can be recovered.');
  try {
    const body = invoiceRecord(await ports.readBill(structuredClone(receipt), externalId));
    if (!body || body.Id !== externalId)
      throw new Error('The provider bill could not be verified.');
    const recovered = decodeBound(await ports.recover(receipt, externalId, body), receipt);
    if (recovered.status !== 'written' || recovered.externalId !== externalId)
      throw new Error('The recovery receipt is invalid.');
    return result(recovered);
  } catch {
    try {
      const current = decodeBound(await ports.load(receipt), receipt);
      if (current.status === 'written' && current.externalId === externalId) return result(current);
      if (current.status === 'unknown') return result(current, UNKNOWN);
    } catch {
      /* A failed read cannot certify recovery. */
    }
    return uncertain(receipt);
  }
}
