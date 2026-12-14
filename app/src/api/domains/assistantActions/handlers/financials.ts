import { financialsApi } from '../../financials';
import { formatEmptyState } from '../../assistantActionGuidance';
import type { AssistantActionHandler } from '../../assistantActionsTypes';
import { centsArg, dollars, refuse } from './financeBillsGuard';

// eslint-disable-next-line no-restricted-syntax -- Code splitting keeps Phil edit handlers out of eager api.js; they run only after a person approves the card.
const ledgerEdit = () => import('./financeLedgerEdit');
// eslint-disable-next-line no-restricted-syntax -- Lazy-loaded so grant allocation and annual budget approval handlers run only on approved cards.
const ledgerAllocations = () => import('./financeLedgerAllocations');
// eslint-disable-next-line no-restricted-syntax -- Lazy-loaded so fund register upsert and financial statement snapshot handlers stay out of eager api.js.
const financeDocStaging = () => import('./financeDocStaging');

export const financialHandlers: Record<string, AssistantActionHandler> = {
  /** Ledger edits Phil stages and a person approves; loaded on first use. */
  transaction_update: async (payload, nonprofitId) =>
    (await ledgerEdit()).financeLedgerEditHandlers.transaction_update(payload, nonprofitId),
  financial_goal_cancel: async (payload, nonprofitId) =>
    (await ledgerEdit()).financeLedgerEditHandlers.financial_goal_cancel(payload, nonprofitId),
  grant_allocation_upsert: async (payload, nonprofitId) =>
    (await ledgerAllocations()).financeLedgerAllocationHandlers.grant_allocation_upsert(
      payload,
      nonprofitId,
    ),
  budget_create_or_approve: async (payload, nonprofitId) =>
    (await ledgerAllocations()).financeLedgerAllocationHandlers.budget_create_or_approve(
      payload,
      nonprofitId,
    ),
  fund_upsert: async (payload, nonprofitId) =>
    (await financeDocStaging()).financeDocStagingHandlers.fund_upsert(payload, nonprofitId),
  org_financial_snapshot_stage: async (payload, nonprofitId) =>
    (await financeDocStaging()).financeDocStagingHandlers.org_financial_snapshot_stage(
      payload,
      nonprofitId,
    ),

  /**
   * Legacy expense intake. No longer offered to Phil (expense_request_create replaced
   * it 2026-11-29); kept for older work items and intake forms that still name it.
   * Runs only after work-item approve (`commits_on_approve`). The amount is integer
   * cents, the unit `expense_requests.amount` stores; anything else is refused, never
   * saved as 0.
   */
  'sid-expense-intake': async (payload, nonprofitId) => {
    const amount = centsArg(payload, 'amount_cents');
    const description =
      (typeof payload.description === 'string' && payload.description.trim()) ||
      (typeof payload.name === 'string' && payload.name.trim()) ||
      '';
    if (!description || amount === null) {
      return refuse(
        'An expense needs what it was for and its amount in cents. Nothing was submitted.',
      );
    }
    const result = await financialsApi.createExpenseRequest({
      nonprofit_id: nonprofitId,
      description,
      amount,
      category: payload.category || 'other',
      status: 'submitted',
      submitted_by: payload.submittedBy || null,
      receipt_url: payload.receiptUrl || null,
      notes: payload.notes || null,
    });
    return {
      success: !result.error,
      data: result.data,
      message: result.error
        ? `Could not log the expense: ${result.error.message}`
        : `Expense **"${description}"** for ${dollars(amount)} submitted for approval. After approve it becomes an Inbox match target.`,
    };
  },

  /**
   * Legacy vendor add. Sends only live `vendors` columns: category and W-9 status
   * take the table defaults (the offered vendor_create sets them explicitly).
   */
  'sid-vendor-add': async (payload, nonprofitId) => {
    const data = {
      nonprofit_id: nonprofitId,
      name: payload.name || 'Unknown Vendor',
      payment_terms: payload.paymentTerms || 'net_30',
      contact_email: payload.email || null,
      notes: payload.notes || null,
    };
    const result = await financialsApi.createVendor(data);
    return {
      success: !result.error,
      data: result.data,
      message: result.error
        ? `Could not add vendor: ${result.error.message}`
        : `Vendor **"${data.name}"** added to your directory (${data.payment_terms}).${payload.w9OnFile ? '' : ' Remember to collect their W-9 for compliance.'}`,
    };
  },

  'sid-overhead-setup': async (payload, nonprofitId) => {
    const allowedCategories = new Set([
      'rent',
      'utilities',
      'insurance',
      'subscriptions',
      'payroll',
      'other',
    ]);
    const rawCategory =
      typeof payload.category === 'string' ? payload.category.trim().toLowerCase() : '';
    const category = allowedCategories.has(rawCategory) ? rawCategory : 'other';
    const frequency = payload.frequency || (category === 'payroll' ? 'biweekly' : 'monthly');
    const allocationBasis =
      typeof payload.allocation_basis === 'string' && payload.allocation_basis.trim()
        ? payload.allocation_basis.trim()
        : typeof payload.allocationBasis === 'string' && payload.allocationBasis.trim()
          ? payload.allocationBasis.trim()
          : null;
    const data = {
      nonprofit_id: nonprofitId,
      name: payload.name || payload.description || 'Recurring Expense',
      amount: payload.amount || 0,
      frequency,
      category,
      due_day: payload.dueDay || payload.due_day || 1,
      allocation_basis: allocationBasis,
      notes: payload.notes || null,
      status: 'active',
    };
    const result = await financialsApi.createRecurringExpense(data);
    return {
      success: !result.error,
      data: result.data,
      message: result.error
        ? `Could not set up recurring expense: ${result.error.message}`
        : `Recurring expense **"${data.name}"** (${data.category}) set up at **$${data.amount}/${data.frequency}** (due day ${data.due_day}). This tracks in Overhead${data.category === 'payroll' ? '; add period splits under payroll when the ACH lands' : ''}.`,
    };
  },

  'financial-budget': async (_payload, nonprofitId) => {
    const result = await financialsApi.getActiveBudget(nonprofitId);
    if (result.error || !result.data) {
      return { success: true, data: null, message: formatEmptyState('budget'), isEmpty: true };
    }
    return {
      success: true,
      data: result.data,
      message: "Budget data retrieved. Here's your active budget overview.",
    };
  },

  'financial-transactions': async (_payload, nonprofitId) => {
    const result = await financialsApi.listTransactions(nonprofitId);
    const items = result.data || [];
    if (result.error) {
      return {
        success: false,
        data: [],
        message: 'Could not retrieve transactions. Check your connection.',
      };
    }
    if (items.length === 0) {
      return { success: true, data: [], message: formatEmptyState('financials'), isEmpty: true };
    }
    return {
      success: true,
      data: items,
      message: `**${items.length}** transactions on record.`,
    };
  },

  'financial-funds': async (_payload, nonprofitId) => {
    const result = await financialsApi.listFunds(nonprofitId);
    const items = result.data || [];
    if (result.error) {
      return { success: false, data: [], message: 'Could not retrieve funds.' };
    }
    if (items.length === 0) {
      return { success: true, data: [], message: formatEmptyState('funds'), isEmpty: true };
    }
    const summary = items
      .map((f) => `- **${f.name || 'Unnamed Fund'}**: ${f.fund_type || 'general'}`)
      .join('\n');
    return {
      success: true,
      data: items,
      message: `**${items.length}** funds:\n${summary}`,
    };
  },

  /**
   * Wave 2: propose expense program/category coding (staged for human approve).
   * Actual commit uses financialsApi.updateTransaction after work-item approval.
   */
  propose_expense_attribution: async (payload, nonprofitId) => {
    const transactionId = payload.transactionId || payload.id;
    if (!transactionId) {
      return { success: false, data: null, message: 'transactionId is required.' };
    }
    const updates = {
      program_id: payload.program_id || payload.programId || null,
      program_area: payload.program_area || payload.programArea || null,
      category: payload.category || null,
      fund_type: payload.fund_type || payload.fundType || 'unrestricted',
    };
    const result = await financialsApi.updateTransaction(String(transactionId), updates);
    return {
      success: !result.error,
      data: result.data,
      message: result.error
        ? `Could not save attribution: ${result.error.message}`
        : `Expense attribution saved for transaction **${transactionId}** (org ${nonprofitId}).`,
    };
  },

  /**
   * Wave 3: mark donation thanked after human confirm (draft letter is client-side).
   */
  propose_donor_thank_you: async (payload, _nonprofitId) => {
    const donationId = payload.donationId || payload.id;
    if (!donationId) {
      return { success: false, data: null, message: 'donationId is required.' };
    }
    const thankedBy =
      typeof payload.thankedBy === 'string'
        ? payload.thankedBy
        : typeof payload.userId === 'string'
          ? payload.userId
          : null;
    const result = await financialsApi.markDonationThanked(String(donationId), thankedBy);
    return {
      success: !result.error,
      data: result.data,
      message: result.error
        ? `Could not mark thank-you: ${result.error.message}`
        : `Gift **${donationId}** marked as thanked.`,
    };
  },
};
