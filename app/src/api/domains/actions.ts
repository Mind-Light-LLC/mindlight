/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CANONICAL ACTION HOOKS (CAPABILITY ARCHITECTURE)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * This file implements the "Viewer / Action Pattern" defined in the Platform Spine.
 * Actions are first-class, protocol-agnostic operations.
 * Examples: `create_transaction`, `refund_transaction`, `update_organization`.
 *
 * Each Action comes with metadata describing:
 * - Its required capability scope (e.g. `feature:financial_command_center`)
 * - Schema validation for its inputs
 * - AI integration metadata (e.g., `ai: { enabled: true, requiresConfirmation: true }`)
 */

// The three domains this file calls, imported directly. Through the
// `mindlightApi` aggregate, every page that runs an action loaded every domain.
import api from '@api/client';
import { financialsApi } from './financials';
import nonprofitsApi from './nonprofits';

// Simple lightweight schema validator since we aren't using Zod yet
const validate = (
  schema: Record<string, { required?: boolean }>,
  payload: Record<string, unknown>,
) => {
  const errors: string[] = [];
  for (const [key, rules] of Object.entries(schema)) {
    if (
      rules.required &&
      (payload[key] === undefined || payload[key] === null || payload[key] === '')
    ) {
      errors.push(`Missing required field: ${key}`);
    }
  }
  if (errors.length > 0) throw new Error(errors.join(', '));
  return true;
};

// ── Canonical Action Registry ───────────────────────────────────────────

export const CanonicalActions = {
  // ── FINANCIAL TRANSACTIONS ──

  create_transaction: {
    name: 'create_transaction',
    description: 'Create a new transaction in the canonical financial_transactions table.',
    capability: 'feature:financial_command_center',
    ai: {
      enabled: true,
      requiresConfirmation: true,
      description:
        'Used when a user wants to manually record a transaction, expense, or offline donation.',
    },
    schema: {
      transaction_date: { type: 'string', required: true },
      amount: { type: 'number', required: true },
      transaction_type: { type: 'string', required: true }, // 'income', 'expense'
      description: { type: 'string', required: false },
    },
    execute: async (payload, context) => {
      validate(CanonicalActions.create_transaction.schema, payload);
      // Under the hood, this mounts over the unified pipeline
      return await api.invoke('process-transaction', {
        ...payload,
        nonprofit_id: context.nonprofitId,
      });
    },
  },

  delete_transaction: {
    name: 'delete_transaction',
    description: 'Permanently deletes a canonical transaction.',
    capability: 'feature:settings_admin',
    ai: {
      enabled: false, // Too destructive for AI to initiate autonomously
    },
    schema: {
      id: { type: 'string', required: true },
    },
    execute: async (payload, context) => {
      validate(CanonicalActions.delete_transaction.schema, payload);
      return await financialsApi.queryFinancialAccounts((q) =>
        q.delete().eq('id', payload.id).eq('nonprofit_id', context.nonprofitId),
      );
    },
  },

  // ── ORGANIZATION ──

  update_organization: {
    name: 'update_organization',
    description: 'Updates the core profile of the canonical Organization (Nonprofit).',
    capability: 'feature:settings_admin',
    ai: {
      enabled: true,
      requiresConfirmation: true,
      description: "Used to update the organization's public profile, address, or basic settings.",
    },
    schema: {
      name: { type: 'string', required: false },
      description: { type: 'string', required: false },
    },
    execute: async (payload, context) => {
      return await nonprofitsApi.updateNonprofitWhere({ id: context.nonprofitId }, payload);
    },
  },

  // ── CRM CONTACTS (PERSON) ──

  create_contact: {
    name: 'create_contact',
    description:
      'Creates a unified CRM Contact, automatically linking cross-platform integrations.',
    capability: 'feature:impact_crm',
    ai: {
      enabled: true,
      requiresConfirmation: false, // Safe to create contacts
      description:
        'Used whenever a new person needs to be added (volunteer, donor, grant officer).',
    },
    schema: {
      email: { type: 'string', required: true },
      first_name: { type: 'string', required: false },
      last_name: { type: 'string', required: false },
    },
    execute: async (payload, context) => {
      validate(CanonicalActions.create_contact.schema, payload);
      return await api.invoke('manage-crm-contacts', {
        action: 'create',
        nonprofit_id: context.nonprofitId,
        contact_data: payload,
      });
    },
  },
};

/**
 * Exposes a standard UI hook for components to execute capability-gated actions.
 * Views wrap their logic in this dispatcher instead of touching APIs directly.
 */
export const executeAction = async (actionName, payload, userContext) => {
  const action = CanonicalActions[actionName];
  if (!action) throw new Error(`Action ${actionName} is not defined in the canonical registry.`);

  // 1. Enforce Capability Gating
  const isAdmin =
    userContext?.isAdmin ||
    userContext?.userRole === 'admin' ||
    userContext?.capabilities?.includes('role:admin');

  if (!userContext.capabilities?.includes(action.capability) && !isAdmin) {
    throw new Error(
      `Access Denied: You lack the ${action.capability} capability to perform this action.`,
    );
  }

  // 2. Execute First-Class Action
  return await action.execute(payload, userContext);
};
