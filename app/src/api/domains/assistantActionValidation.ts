/**
 * Pre-flight validation for assistant actions (client-side, before handlers / drafts).
 */

import { isDonorGiftRejected, parseDonorGift } from './assistantActions/handlers/donorGift';

export type AssistantActionValidationFailure = {
  ok: false;
  reasonCode: string;
  message: string;
};

export type AssistantActionValidationOk = { ok: true };

export type AssistantActionValidationResult =
  AssistantActionValidationOk | AssistantActionValidationFailure;

const emailLooksValid = (value: unknown): value is string =>
  typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

/** Single-line receipt for audit UI and in-thread hints (strips markdown emphasis). */
export function deriveAssistantActionSummaryLine(message: string): string {
  const trimmed = message.trim();
  const first = trimmed.split(/\n/)[0] || trimmed;
  return first.replace(/\*\*/g, '').slice(0, 220);
}

export function validateAssistantActionInput(
  actionName: string,
  payload: Record<string, unknown>,
): AssistantActionValidationResult {
  switch (actionName) {
    case 'team-invite': {
      if (!emailLooksValid(payload.email)) {
        return {
          ok: false as const,
          reasonCode: 'invalid_email',
          message: 'I need a valid email address to send a team invite.',
        };
      }
      return { ok: true as const };
    }
    case 'donor-add': {
      // Same parser the handler re-runs after approval: a gift with no amount is refused.
      const gift = parseDonorGift(payload);
      return isDonorGiftRejected(gift)
        ? { ok: false as const, reasonCode: gift.reasonCode, message: gift.message }
        : { ok: true as const };
    }
    case 'sid-vendor-add': {
      const name = typeof payload.name === 'string' ? payload.name.trim() : '';
      if (name.length < 2) {
        return {
          ok: false as const,
          reasonCode: 'missing_vendor_name',
          message:
            'I need a vendor or company name (at least two characters) before I can add them.',
        };
      }
      return { ok: true as const };
    }
    case 'sid-expense-intake': {
      const desc =
        (typeof payload.description === 'string' && payload.description.trim()) ||
        (typeof payload.name === 'string' && payload.name.trim()) ||
        '';
      const rawAmount = payload.amount;
      const amount = typeof rawAmount === 'number' ? rawAmount : Number(rawAmount);
      if (desc.length < 2) {
        return {
          ok: false as const,
          reasonCode: 'missing_expense_description',
          message: 'Describe the expense in a few words so finance can review it.',
        };
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        return {
          ok: false as const,
          reasonCode: 'invalid_expense_amount',
          message: 'Enter a positive dollar amount for this expense.',
        };
      }
      return { ok: true as const };
    }
    case 'sid-overhead-setup': {
      const name =
        (typeof payload.name === 'string' && payload.name.trim()) ||
        (typeof payload.description === 'string' && payload.description.trim()) ||
        '';
      const rawAmount = payload.amount;
      const amount = typeof rawAmount === 'number' ? rawAmount : Number(rawAmount);
      if (name.length < 2) {
        return {
          ok: false as const,
          reasonCode: 'missing_overhead_name',
          message: 'Name this recurring expense so your team can recognize it in reports.',
        };
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        return {
          ok: false as const,
          reasonCode: 'invalid_overhead_amount',
          message: 'Enter a positive amount for each billing period.',
        };
      }
      return { ok: true as const };
    }
    default:
      return { ok: true as const };
  }
}
