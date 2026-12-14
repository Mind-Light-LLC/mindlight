/**
 * The QuickBooks Chart of Accounts as `chart_of_accounts` rows, and the
 * classification map that tags each transaction in the same run.
 *
 * Moved out of `QuickBooksAdapter.syncChartOfAccounts`, which keeps the upsert.
 * Pure: no I/O and no adapter state, so the nonprofit, connector and run arrive
 * as input.
 */
import { proposeClassification } from '../mappers/accountClassifier.ts';

/** Derived classification for a single Chart-of-Accounts entry. */
export interface AccountClassification {
  functionType: 'program' | 'management' | 'fundraising' | null;
  fundType: 'restricted' | 'unrestricted';
  accountName: string;
}

/** QuickBooks Account.Id -> derived classification, used to tag transactions. */
export type AccountClassificationMap = Map<string, AccountClassification>;

/** The fields of a QuickBooks Account these rows read. */
export interface QuickBooksAccount {
  Id?: string;
  Name?: string;
  FullyQualifiedName?: string;
  AcctNum?: string;
  AccountType?: string;
  AccountSubType?: string;
  Classification?: string;
  Active?: boolean;
}

/**
 * One row per account, and the QB Account.Id -> derived classification map for
 * functional tagging of transactions in the same run.
 */
export function chartOfAccountsRows(input: {
  nonprofitId: string;
  connectorId: string;
  runId: string;
  accounts: QuickBooksAccount[];
}): { rows: Record<string, unknown>[]; map: AccountClassificationMap } {
  const { nonprofitId, connectorId, runId, accounts } = input;
  const map: AccountClassificationMap = new Map();
  const rows = accounts.map((a) => {
    // Phil PROPOSES; only a human confirms. The classifier used to return
    // 'program' for any unmatched expense account and store it identically to
    // a class a finance lead had agreed, which inflated the program ratio
    // invisibly. The proposal now carries its own provenance.
    const proposal = proposeClassification(a);
    const functionType = proposal.functionType;
    const fundType = proposal.fundType;
    map.set(String(a.Id), {
      functionType,
      fundType,
      accountName: a.Name || a.FullyQualifiedName || 'Account',
    });
    return {
      nonprofit_id: nonprofitId,
      // NOT NULL with no default, and no BEFORE INSERT trigger fills it, so
      // omitting it made every chart_of_accounts upsert fail. Confirmed against
      // prod 2026-08-04: the table holds zero rows. The error was swallowed
      // into a console.error below, so the run still finalized as a success.
      tenant_id: nonprofitId,
      connector_id: connectorId,
      source: 'quickbooks',
      external_id: String(a.Id),
      name: a.Name || a.FullyQualifiedName || 'Account',
      account_number: a.AcctNum || null,
      account_type: a.AccountType || null,
      account_sub_type: a.AccountSubType || null,
      classification: a.Classification || null,
      function_type: functionType,
      fund_type: fundType,
      classification_source: proposal.source,
      classification_rationale: proposal.rationale,
      is_active: a.Active !== false,
      raw_data: a,
      last_sync_run_id: runId,
    };
  });
  return { rows, map };
}
