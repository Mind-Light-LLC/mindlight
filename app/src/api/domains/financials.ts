import api from '@api/client';
import { groupTicketSeatsIntoOrders } from '@/lib/ticketing';
import { Goal, Fund } from '../../types/financials';
import { financialTransactionMatchApi } from './financialTransactionMatch';
import { financialsStripeConnectApi } from './financialsStripeConnect';
import { payrollAllocationsApi } from './payrollAllocations';
import { financialsIncomeApi } from './financialsIncome';
import { financialsFundsApi } from './financialsFunds';

const recordFinanceDecisionLazy = async (
  ...args: Parameters<typeof import('./approvals/financeApprovalDecision').recordFinanceDecision>
) => {
  // eslint-disable-next-line no-restricted-syntax -- defer approval RPC state-and-record flow out of eager financialsApi chunk
  const { recordFinanceDecision } = await import('./approvals/financeApprovalDecision');
  return recordFinanceDecision(...args);
};

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * FINANCIALS DOMAIN API
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Covers: donations, billing, payments, Stripe, Plaid, tax documents.
 */

export const financialsApi = {
  // ── Donations ─────────────────────────────────────────────────────

  listDonations: (nonprofitId: string) =>
    api.list('donations', { nonprofit_id: nonprofitId, status: 'completed' }),

  listDonorDonations: (profileId: string) =>
    api.list(
      'donations',
      { profile_id: profileId },
      {
        select: '*, nonprofits:nonprofits_public(name, logo_url, ein)',
        orderBy: 'created_at',
      },
    ),

  listDonorTickets: async (buyerId: string) => {
    const [ordersRes, ticketsRes] = await Promise.all([
      api.query('event_ticket_orders', (q: any) =>
        q
          .select('*, nonprofit_events(title, event_date, image_url, location)')
          .eq('buyer_id', buyerId)
          .order('created_at', { ascending: false }),
      ),
      api.query('event_tickets', (q: any) =>
        q
          .select('*, nonprofit_events(title, event_date, image_url, location)')
          .eq('buyer_id', buyerId)
          .order('created_at', { ascending: false }),
      ),
    ]);

    return {
      data: groupTicketSeatsIntoOrders(ticketsRes.data || [], ordersRes.data || []),
      error: ordersRes.error || ticketsRes.error || null,
    };
  },

  listDonorRsvps: (profileId: string) =>
    api.list(
      'event_rsvps',
      { profile_id: profileId },
      {
        select: '*, nonprofit_events(title, event_date, image_url)',
        orderBy: 'created_at',
      },
    ),

  // ── Payment (consolidated stripe-api router) ──────────────────────

  createPaymentIntent: (params: Record<string, unknown>) =>
    api.invoke('stripe-api', { action: 'payment-intent', ...params }),

  createDonationCheckout: (params: Record<string, unknown>) =>
    api.invoke('stripe-api', { action: 'donation-checkout', ...params }),

  processSettlement: (params: Record<string, unknown>) =>
    api.invoke('stripe-api', { action: 'process-settlement', ...params }),

  // ── Stripe Billing ────────────────────────────────────────────────

  getPaymentMethods: (customerId: string) =>
    api.invoke('stripe-api', { action: 'payment-methods', customerId }),

  getInvoices: (customerId: string) =>
    api.invoke('stripe-api', { action: 'get-invoices', customerId }),

  createDonorSetupSession: (params: Record<string, unknown>) =>
    api.invoke('stripe-api', { action: 'donor-setup-session', ...params }),

  createDonorPortalSession: (params: Record<string, unknown>) =>
    api.invoke('stripe-api', { action: 'donor-portal-session', ...params }),

  /** In-app card setup — returns { clientSecret, customerId } for Stripe Elements */
  createDonorSetupIntent: (params: Record<string, unknown>) =>
    api.invoke('stripe-api', { action: 'donor-setup-intent', ...params }),

  /** One-click donation — charges a saved card instantly, no redirect */
  createQuickDonation: (params: Record<string, unknown>) =>
    api.invoke('stripe-api', { action: 'quick-donation', ...params }),

  createSubscriptionCheckout: (params: Record<string, unknown>) =>
    api.invoke('stripe-api', { action: 'subscription-checkout', ...params }),

  /** Open Stripe Customer Portal for plan management (cancel, change, invoices) */
  manageSubscription: (params: Record<string, unknown>) =>
    api.invoke('stripe-api', { action: 'manage-subscription', ...params }),

  /** Cancel the nonprofit's subscription at period end */
  cancelSubscription: (params: Record<string, unknown>) =>
    api.invoke('stripe-api', { action: 'cancel-subscription', ...params }),

  // ── Org-Level Card Management ─────────────────────────────────────

  /** Create a SetupIntent for the nonprofit org's Stripe customer — returns { clientSecret, customerId } */
  createOrgSetupIntent: (params: Record<string, unknown>) =>
    api.invoke('stripe-api', { action: 'org-setup-intent', ...params }),

  /** After card saved via Stripe Elements, confirm/set as default payment method on the org */
  confirmOrgPaymentMethod: (params: Record<string, unknown>) =>
    api.invoke('stripe-api', { action: 'confirm-org-payment-method', ...params }),

  /** Detach a payment method from the org's Stripe customer */
  removeOrgPaymentMethod: (params: Record<string, unknown>) =>
    api.invoke('stripe-api', { action: 'remove-org-payment-method', ...params }),

  // ── Stripe Connect (financialsStripeConnect.ts, spread below) ──────

  ...financialsStripeConnectApi,
  // Money In channel reads plus the hand-entry writer. Its own module because
  // the manual-entry path carries a long why (the browser cannot INSERT a
  // donation) that does not belong in the middle of the donations CRUD.
  ...financialsIncomeApi,

  // ── Plaid (consolidated domain router) ─────────────────────────────

  plaidCreateLinkToken: (params: Record<string, unknown>) =>
    api.invoke('plaid-api', { action: 'create-link-token', ...params }),

  plaidExchangeToken: (params: Record<string, unknown>) =>
    api.invoke('plaid-api', { action: 'exchange-token', ...params }),

  plaidGetAccounts: (params: Record<string, unknown>) =>
    api.invoke('plaid-api', { action: 'get-accounts', ...params }),

  plaidGetAuth: (params: Record<string, unknown>) =>
    api.invoke('plaid-api', { action: 'get-auth', ...params }),

  plaidEvaluateSignal: (params: Record<string, unknown>) =>
    api.invoke('plaid-api', { action: 'evaluate-signal', ...params }),

  // Named columns: the browser holds no SELECT on access_token (DB-02).
  listPlaidConnections: (nonprofitId: string) =>
    api.list(
      'plaid_connections',
      { nonprofit_id: nonprofitId, status: 'active' },
      {
        select:
          'id, nonprofit_id, item_id, institution_id, institution_name, status, error_code, error_message, consent_expiration, last_sync_at, created_at, updated_at, sync_cursor, transactions_last_synced_at',
      },
    ),

  listPlaidAccounts: (nonprofitId: string) =>
    api.list(
      'plaid_accounts',
      { nonprofit_id: nonprofitId, is_hidden: false },
      {
        select: '*, plaid_connections(institution_name, status, last_sync_at)',
        orderBy: 'display_order',
        ascending: true,
      },
    ),

  // ── Pro Trial ─────────────────────────────────────────────────────

  activateProTrial: (params: Record<string, unknown>) =>
    api.invoke('stripe-api', { action: 'activate-pro-trial', ...params }),

  // ── Budgets ───────────────────────────────────────────────────────

  /**
   * Get the active budget for a nonprofit.
   */
  getActiveBudget: (nonprofitId: string) =>
    api.query('budgets', (q: any) =>
      q.select('*').eq('nonprofit_id', nonprofitId).eq('status', 'active').single(),
    ),

  // ── All Donations (ordered, no status filter) ─────────────────────

  /**
   * List all donations for a nonprofit ordered by newest first.
   * Used by useDonations hook.
   */
  listAllDonations: (nonprofitId: string) =>
    api.query('donations', (q: any) =>
      q.select('*').eq('nonprofit_id', nonprofitId).order('created_at', { ascending: false }),
    ),

  // ── Financial Transactions ────────────────────────────────────────

  /**
   * List financial transactions for a nonprofit.
   * Used by useFinancialData hook.
   */
  listTransactions: (nonprofitId: string) =>
    api.query('financial_transactions', (q: any) =>
      q.select('*').eq('nonprofit_id', nonprofitId).order('transaction_date', { ascending: false }),
    ),

  /**
   * Create a manual financial transaction (manual entry path).
   * Carries program_id for real attribution plus program_area for back-compat.
   */
  createTransaction: (data: Record<string, unknown>) => api.create('financial_transactions', data),

  /**
   * Patch attribution fields on an existing transaction (program, category, fund).
   * Used by Operating Finance "Needs attention" inbox after connector ingest.
   */
  updateTransaction: (transactionId: string, updates: Record<string, unknown>) =>
    api.update('financial_transactions', transactionId, {
      ...updates,
      updated_at: new Date().toISOString(),
    }),

  matchTransaction: financialTransactionMatchApi.matchTransaction,
  unmatchTransaction: financialTransactionMatchApi.unmatchTransaction,
  listPayrollAllocations: financialTransactionMatchApi.listPayrollAllocations,
  listPayrollPrograms: payrollAllocationsApi.listProgramsForPicker,
  createPayrollAllocation: payrollAllocationsApi.createPayrollAllocation,
  softDeletePayrollAllocation: payrollAllocationsApi.softDeletePayrollAllocation,
  replacePayrollPeriodSplits: payrollAllocationsApi.replacePeriodSplits,

  /**
   * Remove a transaction. Only ever correct for MANUAL entries: a
   * connector-sourced row deleted here comes straight back on the next sync,
   * and the source system remains the place to remove it. `editPermissionFor`
   * in expenseEditModel is what decides, and the UI must not offer this
   * otherwise.
   */
  deleteTransaction: (transactionId: string) => api.delete('financial_transactions', transactionId),

  /**
   * Mark a donation as thanked (Wave 3 stewardship trail).
   * Draft-first UX may call this after the human confirms send/copy.
   */
  markDonationThanked: (donationId: string, thankedBy?: string | null) =>
    api.update('donations', donationId, {
      thanked_at: new Date().toISOString(),
      ...(thankedBy ? { thanked_by: thankedBy } : {}),
    }),

  // ── Funds: the register, the class totals, the releases (financialsFunds.ts) ──
  ...financialsFundsApi,

  // ── Account classification: the mapping the org OWNS ──────────────
  // function_type and fund_type drive every functional-expense and net-asset
  // figure. The sync writes them as service_role; an org corrects them here.
  // A DB trigger keeps the provider-owned columns (external id, name, type)
  // immutable, so a correction can never fork the chart from the source ledger.

  listChartOfAccounts: (nonprofitId: string) =>
    api.query('chart_of_accounts', (q: any) =>
      q
        .select('*')
        .eq('nonprofit_id', nonprofitId)
        .is('deleted_at', null)
        .order('name', { ascending: true }),
    ),

  /** Correct one account's classification. Only these four columns are writable. */
  updateAccountClassification: (
    accountId: string,
    patch: {
      function_type?: string | null;
      fund_type?: string | null;
      classification_source?: string;
      classification_rationale?: string | null;
    },
  ) => api.update('chart_of_accounts', accountId, patch),

  // ── Statement engine: fiscal periods and the trial balance ────────
  // Both tables are written by the sync adapters through the service role, so
  // everything here is read-only. Closing a period goes through the
  // close_fiscal_period RPC, which refuses an unbalanced or empty period.

  listFiscalPeriods: (nonprofitId: string) =>
    api.query('fiscal_periods', (q: any) =>
      q.select('*').eq('nonprofit_id', nonprofitId).order('period_end', { ascending: false }),
    ),

  /**
   * Trial balance for one period, joined to the chart of accounts for the
   * `account_type` the statement sections are derived from. Lines whose account
   * has not synced come back with a null join and are reported as a gap rather
   * than dropped.
   */
  listTrialBalanceLines: (periodId: string) =>
    api.query('trial_balance_lines', (q: any) =>
      q
        .select('*, chart_of_accounts(account_type, account_sub_type, function_type, fund_type)')
        .eq('period_id', periodId)
        .is('deleted_at', null)
        .order('account_external_id', { ascending: true }),
    ),

  closeFiscalPeriod: (periodId: string) =>
    api.rpc('close_fiscal_period', { p_period_id: periodId }),

  reopenFiscalPeriod: (periodId: string, reason: string) =>
    api.rpc('reopen_fiscal_period', { p_period_id: periodId, p_reason: reason }),

  // ── Contributions receivable ──────────────────────────────────────

  listPledges: (nonprofitId: string) =>
    api.query('pledges', (q: any) =>
      q
        .select('*')
        .eq('nonprofit_id', nonprofitId)
        .is('deleted_at', null)
        .order('promised_at', { ascending: false }),
    ),

  listPledgeInstallments: (nonprofitId: string) =>
    api.query('pledge_installments', (q: any) =>
      q
        .select('*')
        .eq('nonprofit_id', nonprofitId)
        .is('deleted_at', null)
        .order('due_date', { ascending: true }),
    ),

  updateFund: (fundId: string, updates: Partial<Fund>) =>
    api.updateWhere(
      'nonprofit_funds',
      { id: fundId },
      { ...updates, updated_at: new Date().toISOString() },
    ),

  deleteFund: (fundId: string) => api.delete('nonprofit_funds', fundId),

  // ── Goals CRUD ────────────────────────────────────────────────────

  listGoals: (nonprofitId: string) =>
    api.query('nonprofit_goals', (q: any) =>
      q.select('*').eq('nonprofit_id', nonprofitId).order('created_at', { ascending: false }),
    ),

  createGoal: (data: Record<string, unknown>) => api.create('nonprofit_goals', data),

  updateGoal: (goalId: string, updates: Partial<Goal>) =>
    api.updateWhere(
      'nonprofit_goals',
      { id: goalId },
      { ...updates, updated_at: new Date().toISOString() },
    ),

  softDeleteGoal: (goalId: string) =>
    api.updateWhere('nonprofit_goals', { id: goalId }, { status: 'cancelled' }),

  // ── Donor Profiles ────────────────────────────────────────────────

  upsertDonorProfile: (data: Record<string, unknown>, onConflict?: string) =>
    api.upsert('donor_profiles', data, { onConflict: onConflict ?? 'id' }),

  // ── Batch Donations ───────────────────────────────────────────────

  createDonations: (data: Record<string, unknown>) => api.create('donations', data),

  updateDonation: (id: string, data: Record<string, unknown>) => api.update('donations', id, data),

  // ── Filtered Transactions ─────────────────────────────────────────

  listTransactionsFiltered: (filters: Record<string, unknown>, options?: Record<string, unknown>) =>
    api.list('financial_transactions', filters, options),

  // ── Tax Documents ─────────────────────────────────────────────────

  listTaxReceipts: (filters: Record<string, unknown>, options?: Record<string, unknown>) =>
    api.list('tax_receipts', filters, options),

  listTaxSummaries: (filters: Record<string, unknown>, options?: Record<string, unknown>) =>
    api.list('annual_tax_summaries', filters, options),

  updateTaxReceipt: (id: string, data: Record<string, unknown>) =>
    api.update('tax_receipts', id, data),

  // ── Plaid Sync ────────────────────────────────────────────────────

  plaidSyncTransactions: (params: Record<string, unknown>) =>
    api.invoke('plaid-api', { action: 'sync-transactions', ...params }),

  // ── Budgets ───────────────────────────────────────────────────────

  listBudgets: (filters: Record<string, unknown>, options?: Record<string, unknown>) =>
    api.list('budgets', filters, options),

  // ── Bank Accounts ─────────────────────────────────────────────────

  listBankAccounts: (nonprofitId: string) =>
    api.list('bank_accounts', { nonprofit_id: nonprofitId }),

  // ── Query Passthroughs ────────────────────────────────────────────

  /** Query donations with custom builder. */
  queryDonations: (builder: any) => api.query('donations', builder),

  /** Query volunteer_logs with custom builder. */
  queryVolunteerLogs: (builder: any) => api.query('volunteer_logs', builder),

  /** Query financial_accounts with custom builder. */
  queryFinancialAccounts: (builder: any) => api.query('financial_accounts', builder),

  // ── Financial Accounts (manual cash) CRUD ─────────────────────────
  // Manual bank/cash balances. plaid_account_id stays null for hand-entered
  // accounts so a later Plaid sync augments rather than double-counts.

  listFinancialAccounts: (nonprofitId: string) =>
    api.query('financial_accounts', (q: any) =>
      q
        .select('*')
        .eq('nonprofit_id', nonprofitId)
        .eq('is_active', true)
        .order('created_at', { ascending: true }),
    ),

  createFinancialAccount: (data: Record<string, unknown>) => api.create('financial_accounts', data),

  updateFinancialAccount: (accountId: string, updates: Record<string, unknown>) =>
    api.update('financial_accounts', accountId, {
      ...updates,
      updated_at: new Date().toISOString(),
    }),

  /** Soft-delete: mark inactive so history and any linked txns are preserved. */
  deactivateFinancialAccount: (accountId: string) =>
    api.update('financial_accounts', accountId, {
      is_active: false,
      updated_at: new Date().toISOString(),
    }),

  // ── Program budgets (manual entry) ────────────────────────────────
  // `budgets` + `budget_line_items` are live in prod with tenant-floor RLS, so
  // an org can plan by hand with no integration and no migration. Planned money
  // is one line item per program on the org's ONE active budget; actual spend
  // comes from `financial_transactions.program_id`, the same column the
  // integrations write, so connecting QuickBooks later merges rather than forks.

  /** Planned vs actual vs variance per program, from the prod view. */
  listProgramBudgetVsActual: (nonprofitId: string) =>
    api.query('v_program_budget_vs_actual', (q: any) =>
      q.select('*').eq('nonprofit_id', nonprofitId),
    ),

  /** Line items on one budget, so an untouched program still shows a zero row. */
  listBudgetLineItems: (budgetId: string) =>
    api.query('budget_line_items', (q: any) =>
      q.select('*').eq('budget_id', budgetId).order('created_at', { ascending: true }),
    ),

  createBudget: (data: Record<string, unknown>) => api.create('budgets', data),

  createBudgetLineItem: (data: Record<string, unknown>) => api.create('budget_line_items', data),

  updateBudgetLineItem: (lineItemId: string, updates: Record<string, unknown>) =>
    api.update('budget_line_items', lineItemId, {
      ...updates,
      updated_at: new Date().toISOString(),
    }),

  deleteBudgetLineItem: (lineItemId: string) => api.delete('budget_line_items', lineItemId),

  // ── Compliance Reports ────────────────────────────────────────────

  /** Get the latest compliance report for a nonprofit/fiscal year. */
  getComplianceReport: (nonprofitId: string, fiscalYear: number | string) =>
    api.query('compliance_reports', (q: any) =>
      q.select('*').eq('nonprofit_id', nonprofitId).eq('fiscal_year', fiscalYear).single(),
    ),

  /** Upsert a full compliance report (insert or update by nonprofit+year). */
  upsertComplianceReport: (data: Record<string, unknown>) =>
    api.upsert(
      'compliance_reports',
      {
        ...data,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'nonprofit_id,fiscal_year' },
    ),

  /** Update just the Part III narrative (user edits). */
  updateComplianceNarrative: (reportId: string, narrative: string, drafts: any) =>
    api.update('compliance_reports', reportId, {
      part_iii_narrative: narrative,
      part_iii_drafts: drafts,
      updated_at: new Date().toISOString(),
    }),

  /** Toggle AI commentary visibility. */
  toggleComplianceCommentary: (reportId: string, show: boolean) =>
    api.update('compliance_reports', reportId, {
      show_commentary: show,
      updated_at: new Date().toISOString(),
    }),

  // ── Vendors CRUD ──────────────────────────────────────────────────

  listVendors: (nonprofitId: string) =>
    api.query('vendors', (q: any) =>
      q.select('*').eq('nonprofit_id', nonprofitId).order('created_at', { ascending: false }),
    ),

  createVendor: (data: Record<string, unknown>) => api.create('vendors', data),

  updateVendor: (vendorId: string, updates: Record<string, unknown>) =>
    api.update('vendors', vendorId, {
      ...updates,
      updated_at: new Date().toISOString(),
    }),

  deleteVendor: (vendorId: string) => api.delete('vendors', vendorId),

  // ── Vendor Invoices CRUD ──────────────────────────────────────────

  listInvoices: (nonprofitId: string) =>
    api.query('vendor_invoices', (q: any) =>
      q
        .select('*, vendors(name, category)')
        .eq('nonprofit_id', nonprofitId)
        .order('created_at', { ascending: false }),
    ),

  listInvoicesByVendor: (vendorId: string) =>
    api.query('vendor_invoices', (q: any) =>
      q.select('*').eq('vendor_id', vendorId).order('due_date', { ascending: false }),
    ),

  createInvoice: (data: Record<string, unknown>) => api.create('vendor_invoices', data),

  updateInvoice: (invoiceId: string, updates: Record<string, unknown>) =>
    api.update('vendor_invoices', invoiceId, {
      ...updates,
      updated_at: new Date().toISOString(),
    }),

  deleteInvoice: (invoiceId: string) => api.delete('vendor_invoices', invoiceId),

  markInvoicePaid: (invoiceId: string) =>
    api.update('vendor_invoices', invoiceId, {
      status: 'paid',
      paid_date: new Date().toISOString().split('T')[0],
      updated_at: new Date().toISOString(),
    }),

  /** Through `record_finance_approval`; a direct status write is refused live. */
  approveInvoice: (nonprofitId: string, invoiceId: string) =>
    recordFinanceDecisionLazy(
      { nonprofitId, entityType: 'invoice', entityId: invoiceId },
      'approve',
    ),

  // ── Recurring Expenses CRUD ───────────────────────────────────────

  listRecurringExpenses: (nonprofitId: string) =>
    api.query('recurring_expenses', (q: any) =>
      q.select('*').eq('nonprofit_id', nonprofitId).order('created_at', { ascending: false }),
    ),

  createRecurringExpense: (data: Record<string, unknown>) => api.create('recurring_expenses', data),

  updateRecurringExpense: (expenseId: string, updates: Record<string, unknown>) =>
    api.update('recurring_expenses', expenseId, {
      ...updates,
      updated_at: new Date().toISOString(),
    }),

  deleteRecurringExpense: (expenseId: string) => api.delete('recurring_expenses', expenseId),

  // ── Expense Requests CRUD ─────────────────────────────────────────

  listExpenseRequests: (nonprofitId: string) =>
    api.query('expense_requests', (q: any) =>
      q.select('*').eq('nonprofit_id', nonprofitId).order('created_at', { ascending: false }),
    ),

  createExpenseRequest: (data: Record<string, unknown>) => api.create('expense_requests', data),

  updateExpenseRequest: (requestId: string, updates: Record<string, unknown>) =>
    api.update('expense_requests', requestId, {
      ...updates,
      updated_at: new Date().toISOString(),
    }),

  /** Through `record_finance_approval`; a direct status write is refused live. */
  approveExpenseRequest: (nonprofitId: string, requestId: string, note?: string) =>
    recordFinanceDecisionLazy(
      { nonprofitId, entityType: 'expense_request', entityId: requestId },
      'approve',
      note,
    ),

  /** Through `record_finance_approval`, which requires a reason to reject. */
  rejectExpenseRequest: (nonprofitId: string, requestId: string, reason: string) =>
    recordFinanceDecisionLazy(
      { nonprofitId, entityType: 'expense_request', entityId: requestId },
      'reject',
      reason,
    ),

  markExpenseReimbursed: (requestId: string) =>
    api.update('expense_requests', requestId, {
      status: 'reimbursed',
      reimbursed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }),

  // ── Event Revenue CRUD ────────────────────────────────────────────

  listEventRevenue: (nonprofitId: string) =>
    api.query('event_revenue', (q: any) =>
      q.select('*').eq('nonprofit_id', nonprofitId).order('event_date', { ascending: false }),
    ),

  createEventRevenue: (data: Record<string, unknown>) => api.create('event_revenue', data),

  updateEventRevenue: (revenueId: string, updates: Record<string, unknown>) =>
    api.update('event_revenue', revenueId, {
      ...updates,
      updated_at: new Date().toISOString(),
    }),

  deleteEventRevenue: (revenueId: string) => api.delete('event_revenue', revenueId),

  // ── Admin Bookkeeping ─────────────────────────────────────────────

  /** Get unified financials for a date range (Admin Only). */
  getUnifiedFinancials: (startDate: string | Date, endDate: string | Date) =>
    api.rpc('get_admin_unified_financials', { start_date: startDate, end_date: endDate }),

  /** Update the business unit for an invoice. */
  updateInvoiceBusinessUnit: (invoiceId: string, unit: string) =>
    api.update('vendor_invoices', invoiceId, { business_unit: unit }),

  /** Update the business unit for an expense request. */
  updateExpenseBusinessUnit: (requestId: string, unit: string) =>
    api.update('expense_requests', requestId, { business_unit: unit }),
};

export default financialsApi;
