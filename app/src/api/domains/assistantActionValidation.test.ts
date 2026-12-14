import { describe, expect, it } from 'vitest';
import {
  deriveAssistantActionSummaryLine,
  validateAssistantActionInput,
} from './assistantActionValidation';

describe('assistantActionValidation', () => {
  it('rejects team-invite without valid email', () => {
    const r = validateAssistantActionInput('team-invite', { email: 'not-an-email' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reasonCode).toBe('invalid_email');
  });

  it('accepts team-invite with valid email', () => {
    expect(validateAssistantActionInput('team-invite', { email: 'a@b.co' }).ok).toBe(true);
  });

  it('rejects donor-add without name or email', () => {
    const r = validateAssistantActionInput('donor-add', {});
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reasonCode).toBe('missing_donor_identity');
  });

  it('rejects a donor-add gift with no amount, and accepts one with cents', () => {
    const r = validateAssistantActionInput('donor-add', { name: 'Ana Ruiz' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reasonCode).toBe('missing_gift_amount');
    expect(validateAssistantActionInput('donor-add', { name: 'Ana', amount_cents: 2500 }).ok).toBe(
      true,
    );
  });

  it('rejects sid-expense-intake without amount', () => {
    const r = validateAssistantActionInput('sid-expense-intake', {
      description: 'Coffee for meeting',
      amount: 0,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reasonCode).toBe('invalid_expense_amount');
  });

  it('deriveAssistantActionSummaryLine strips markdown and truncates', () => {
    const line = deriveAssistantActionSummaryLine('**Hello** world\nsecond line');
    expect(line).toBe('Hello world');
  });
});
