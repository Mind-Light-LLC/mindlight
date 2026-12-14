import type { ConnectorWriteEnvelope } from '../connectorWriteContract.ts';

export type InvoiceExecutionStatus = 'planned' | 'executing' | 'written' | 'rejected' | 'unknown';
export interface InvoiceExecutionIdentity {
  nonprofitId: string;
  invoiceId: string;
  executionId: string;
  fingerprint: string;
}
export interface InvoiceExecution extends InvoiceExecutionIdentity {
  connectorId: string;
  realmId: string;
  vendorRef: string;
  accountRef: string;
  amountHundredths: number;
  currency: string;
  invoiceDate: string;
  invoiceRevision: number;
  policyRevision: number;
  contentHash: string;
  policyHash: string;
  providerBody: Record<string, unknown>;
  status: InvoiceExecutionStatus;
  providerRequestId: string | null;
  externalId: string | null;
}
export interface InvoiceDestination {
  nonprofitId: string;
  connectorId: string;
  realmId: string;
  homeCurrency: string | null;
  currencyScale: 0 | 2 | 3 | 4 | null;
  vendor: { id: string; name: string; active: boolean; currency: string | null };
  account: { id: string; name: string; active: boolean; type: string };
}
export interface InvoiceCompletion {
  leaseToken: string;
  outcome: 'written' | 'rejected' | 'unknown';
  requestId: string;
  externalId: string | null;
  error: string | null;
  verifiedBody: Record<string, unknown> | null;
}
export interface InvoiceExecutionPorts {
  load(identity: InvoiceExecutionIdentity): Promise<unknown>;
  claim(identity: InvoiceExecutionIdentity): Promise<unknown>;
  inspectDestination(receipt: InvoiceExecution): Promise<InvoiceDestination>;
  postBill(
    receipt: InvoiceExecution,
    envelope: ConnectorWriteEnvelope,
  ): Promise<{ externalId: string }>;
  readBill(receipt: InvoiceExecution, externalId: string): Promise<unknown>;
  finish(receipt: InvoiceExecution, completion: InvoiceCompletion): Promise<unknown>;
  recover(
    receipt: InvoiceExecution,
    externalId: string,
    body: Record<string, unknown>,
  ): Promise<unknown>;
}
export interface InvoiceExecutionResult {
  status: InvoiceExecutionStatus;
  receipt: InvoiceExecution;
  receiptPersisted: boolean;
  error: string | null;
}
