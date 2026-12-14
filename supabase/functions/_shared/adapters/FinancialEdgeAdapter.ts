/// <reference no-default-lib="true" />
/// <reference lib="deno.ns" />
/// <reference lib="esnext" />
/// <reference lib="dom" />

import { BlackbaudSkyAdapter, skyWalkWarnings } from './BlackbaudSkyAdapter.ts';
import { ConnectorSyncResult } from '../connectorContract.ts';
import { financialedgeSpec } from '../connectors/specs/financialedge.ts';
// The walk results this adapter reads are the shared runtime's, not a private
// shape, so the type comes from the runtime rather than being restated here.
// Same reason `PlaidAdapter` imports `DEFAULT_RETRY` at the top level: the
// delegation is visible at the import instead of buried two files away.
import type { FetchAllResult } from '../connectors/runtime/restApiKey.ts';
import {
  buildAccountCodeIndex,
  ledgerDirection,
  mapFinancialEdgeAccount,
  mapFinancialEdgeDistribution,
  parseAccountStructure,
  signedAmount,
  type CanonicalGlAccount,
} from './mappers/financialEdge.ts';

const GL = '/generalledger/v1';

/**
 * FinancialEdgeAdapter: Financial Edge NXT over the Blackbaud SKY General Ledger API.
 *
 * Reuses the Blackbaud OAuth app, subscription key and token refresh wholesale
 * (see BlackbaudSkyAdapter); the only things here are the endpoints, the write
 * targets, and the ordering that makes the classification honest.
 *
 * The order matters and is not incidental. `/accounts/structure` says which
 * slice of an account number is the account code, `/accounts/codes` says what
 * category that code carries, and only then can an account be sorted into
 * revenue or expense. Skipping either step forces a fallback to guessing from
 * account names, which is what the QuickBooks path has to do and what makes its
 * functional split weaker.
 *
 * NOT YET RUN AGAINST A CUSTOMER TENANT. The field names come from Blackbaud's
 * published operation examples, and `certification_status` therefore stays at
 * the 'draft' the column defaults to until a real sync reconciles. What a live
 * tenant still has to settle is listed in docs/integrations/BLACKBAUD_PORT_MAP.md.
 */
export class FinancialEdgeAdapter extends BlackbaudSkyAdapter {
  protected override provider = 'financialedge' as const;
  protected override category = 'financial' as const;
  protected override productLabel = 'Financial Edge NXT';
  async fullSync(params: Record<string, any>): Promise<ConnectorSyncResult> {
    return this.runSync('full', undefined, params);
  }

  /**
   * Both General Ledger endpoints we read accept `last_modified`, so an
   * incremental run is a genuine server-side filter rather than a full pull that
   * is thrown away client-side.
   *
   * The cursor is only advanced on a run that finished without a write error.
   * Advancing it after a failed upsert would skip the rejected window forever,
   * and the gap would be invisible: the next run would report success over a
   * ledger that is quietly missing a month.
   */
  async incrementalSync(params: Record<string, any>): Promise<ConnectorSyncResult> {
    const connector = await this.getStatus();
    const since = connector?.cursor?.last_modified as string | undefined;
    if (!since) return this.runSync('full', undefined, params);
    return this.runSync('incremental', since, params);
  }

  private async runSync(
    mode: 'full' | 'incremental',
    since: string | undefined,
    _params: Record<string, any>,
  ): Promise<ConnectorSyncResult> {
    const connector = await this.getStatus();
    if (!connector || connector.status !== 'connected') {
      throw new Error('Active Financial Edge NXT connector not found');
    }

    const accessToken = await this.getValidAccessToken(connector);
    const run = await this.startSyncRun(mode, { mapping_version: 'canonical-v1' });
    const warnings: string[] = [];
    const errors: string[] = [];
    const startedAt = this.now();

    try {
      // NOT a paged search, and deliberately not on the runtime: this endpoint
      // answers a bare array on some tenants and a `{ value }` envelope on
      // others, and `itemsPath` can name one shape or the other. See the note on
      // `account_structure` in `specs/financialedge.ts`.
      const segments = parseAccountStructure(
        await this.skyFetchOne(`${GL}/accounts/structure`, accessToken),
      );
      if (segments.length === 0) {
        warnings.push(
          'This tenant reported no account structure, so the account number could not be split ' +
            'into fund, account code and department. Every account will be recorded without a ' +
            'category, and expense classification falls back to the account name.',
        );
      }

      // Every list read now goes through the shared runtime, driven by
      // `specs/financialedge.ts`: the SKY limit/offset walk, Blackbaud's own
      // `Retry-After` honoured on a 429, backoff on a transient 5xx, and one
      // re-authorize on a 401, which a rotating refresh token makes ordinary.
      const codesWalk = await this.skyWalk(financialedgeSpec, 'account_codes');
      const codes = buildAccountCodeIndex(codesWalk.records);

      const accountsWalk = await this.skyWalk(financialedgeSpec, 'accounts', { since });
      const rawAccounts = accountsWalk.records as any[];
      const accounts = rawAccounts.map((raw) => mapFinancialEdgeAccount(raw, { segments, codes }));
      const accountsWritten = await this.writeAccounts(accounts, connector.id, run.id, errors);

      // Keyed by account_number because that is the only account identity a
      // distribution row carries; it has no account_id.
      const byNumber = new Map<string, CanonicalGlAccount>();
      for (const a of accounts) if (a.account_number) byNumber.set(a.account_number, a);

      const distributionsWalk = await this.skyWalk(financialedgeSpec, 'transaction_distributions', {
        since,
      });
      const rawDistributions = distributionsWalk.records as any[];

      // Truncation and every retried request reach the sync run. The retired
      // loop announced its 200-page ceiling through an `onPartial` callback, so
      // whether it was visible depended on the caller passing one.
      const walks: Array<[string, FetchAllResult]> = [
        ['account codes', codesWalk],
        ['accounts', accountsWalk],
        ['transaction distributions', distributionsWalk],
      ];
      warnings.push(...walks.flatMap(([label, walk]) => skyWalkWarnings(label, walk)));
      const truncated = walks.some(([, walk]) => walk.truncated);

      const written = await this.writeTransactions(
        rawDistributions,
        byNumber,
        connector.id,
        run.id,
        warnings,
        errors,
      );

      const result: ConnectorSyncResult = {
        provider: this.provider,
        connectorId: connector.id,
        runId: run.id,
        synced: { accounts: accountsWritten, transactions: written.written },
        sourceTotals: {
          accounts: rawAccounts.length,
          distributions: rawDistributions.length,
        },
        canonicalTotals: { accounts: accounts.length, transactions: written.mapped },
        warnings,
        errors,
        // Only move the watermark when nothing was rejected AND nothing was cut
        // short. See incrementalSync for the write half of this rule.
        //
        // Truncation joins the condition in this cell because until now nothing
        // could report it: the retired loop's ceiling was a callback the caller
        // had to opt into. A run that stopped at the page ceiling has read a
        // PREFIX of the window, so advancing `last_modified` past it would skip
        // the remainder forever, and the gap would be invisible because the next
        // run would report success over a ledger quietly missing a month.
        cursor:
          errors.length === 0 && !truncated ? { last_modified: startedAt } : connector.cursor || {},
      };

      if (errors.length === 0 && !truncated) {
        await this.supabase
          .from('integration_connectors')
          .update({ cursor: result.cursor, last_synced_at: startedAt })
          .eq('id', connector.id);
      }

      await this.completeSyncRun(run.id, result);
      return result;
    } catch (err: any) {
      await this.failSyncRun(run.id, err.message);
      throw err;
    }
  }

  private async writeAccounts(
    accounts: CanonicalGlAccount[],
    connectorId: string,
    runId: string,
    errors: string[],
  ): Promise<number> {
    if (accounts.length === 0) return 0;

    const rows = accounts.map((a) => ({
      nonprofit_id: this.nonprofitId,
      // NOT NULL with no default and no BEFORE INSERT trigger to fill it, so
      // omitting it rejects the whole batch. Verified against prod 2026-08-04.
      tenant_id: this.nonprofitId,
      connector_id: connectorId,
      source: this.provider,
      source_system: this.provider,
      external_id: a.external_id,
      name: a.name,
      account_number: a.account_number,
      account_type: a.category,
      // Financial Edge states the net-asset class outright, which is the whole
      // reason this connector does not have to guess restriction the way the
      // QuickBooks path does.
      classification: a.account_class,
      function_type: a.classification.functionType,
      fund_type: a.classification.fundType,
      classification_source: a.classification.source,
      classification_rationale: a.classification.rationale,
      is_active: a.is_active,
      raw_data: { fund_segment: a.fund_segment, department_segment: a.department_segment },
      last_sync_run_id: runId,
    }));

    const { error } = await this.supabase
      .from('chart_of_accounts')
      .upsert(rows, { onConflict: 'nonprofit_id, source, external_id' });

    if (error) {
      console.error('[FinancialEdgeAdapter] chart_of_accounts upsert error:', error.message);
      errors.push(`chart_of_accounts upsert failed: ${error.message}`);
      return 0;
    }
    return rows.length;
  }

  private async writeTransactions(
    rawDistributions: any[],
    byNumber: Map<string, CanonicalGlAccount>,
    connectorId: string,
    runId: string,
    warnings: string[],
    errors: string[],
  ): Promise<{ mapped: number; written: number }> {
    const rows: Record<string, any>[] = [];
    let unknownAccount = 0;
    let balanceSheet = 0;

    for (const raw of rawDistributions) {
      const d = mapFinancialEdgeDistribution(raw);
      if (!d.external_id || !d.post_date) continue;

      const account = d.account_number ? byNumber.get(d.account_number) : undefined;
      if (!account) {
        unknownAccount += 1;
        continue;
      }

      const direction = ledgerDirection(account.category);
      if (!direction) {
        balanceSheet += 1;
        continue;
      }

      rows.push({
        nonprofit_id: this.nonprofitId,
        connector_id: connectorId,
        source: this.provider,
        // The DISTRIBUTION, not the transaction. A transaction split across two
        // projects is two rows, and keying on transaction_id would silently drop
        // one of them through the unique index.
        external_id: `fe_dist_${d.external_id}`,
        external_type: 'TransactionDistribution',
        transaction_type: direction,
        transaction_date: d.post_date.slice(0, 10),
        amount: signedAmount(d.type_code, d.amount),
        description: d.reference || account.name,
        category: account.category,
        account_name: account.name,
        account_id: account.external_id,
        function_type: direction === 'expense' ? account.classification.functionType : null,
        // The distribution's own class, not the account's: a single account can
        // carry both restricted and unrestricted activity, and the line knows
        // which it was.
        fund_type: d.account_class
          ? d.account_class.toLowerCase().includes('unrestricted')
            ? 'unrestricted'
            : 'restricted'
          : account.classification.fundType,
        program_area: d.project_id,
        memo: d.journal,
        status: 'synced',
        mapping_version: 'canonical-v1',
        source_updated_at: d.source_updated_at || null,
        raw_data: raw,
        last_sync_run_id: runId,
      });
    }

    if (unknownAccount > 0) {
      warnings.push(
        `${unknownAccount} distribution line(s) referenced an account number absent from the ` +
          'chart of accounts and were not imported. That usually means the account was ' +
          'deactivated, or an incremental run pulled transactions whose account did not change.',
      );
    }
    if (balanceSheet > 0) {
      warnings.push(
        `${balanceSheet} distribution line(s) posted to asset, liability or net-asset accounts ` +
          'and were not imported. Only revenue and expense lines belong in the income statement; ' +
          'importing a cash movement as an expense would double-count every payment.',
      );
    }

    if (rows.length === 0) return { mapped: 0, written: 0 };

    const { error } = await this.supabase
      .from('financial_transactions')
      .upsert(rows, { onConflict: 'nonprofit_id, source, external_id' });

    if (error) {
      console.error('[FinancialEdgeAdapter] financial_transactions upsert error:', error.message);
      errors.push(`financial_transactions upsert failed: ${error.message}`);
      return { mapped: rows.length, written: 0 };
    }
    return { mapped: rows.length, written: rows.length };
  }
}
