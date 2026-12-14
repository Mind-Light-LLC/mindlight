import { describe, expect, it } from 'vitest';
import {
  buildDonorPhilDefaultIntake,
  buildFinancePhilDefaultIntake,
} from './philDomainRegistryMoneyIntakes';
import { getPhilDomainRegistryEntry } from './philDomainRegistry';

const fieldIds = (form: { fields: Array<{ id: string }> }) => form.fields.map((f) => f.id);

describe('money intakes', () => {
  it('log an expense stages expense_request_create with an amount in cents', () => {
    const form = buildFinancePhilDefaultIntake();
    expect(form.assistantAction).toBe('expense_request_create');
    expect(fieldIds(form)).toEqual(
      expect.arrayContaining(['description', 'amount_cents', 'vendor', 'expense_date', 'category']),
    );
    expect(fieldIds(form)).not.toContain('amount');
    expect(form.fields.find((f) => f.id === 'amount_cents')?.kind).toBe('currency');
    expect(getPhilDomainRegistryEntry('finance')?.assistantAction).toBe('expense_request_create');
  });

  it('record a donor asks for the gift in cents, its date and method, never "0 if unknown"', () => {
    const form = buildDonorPhilDefaultIntake();
    expect(form.assistantAction).toBe('donor-add');
    expect(fieldIds(form)).toEqual(
      expect.arrayContaining(['name', 'amount_cents', 'gift_date', 'method']),
    );
    expect(JSON.stringify(form)).not.toContain('0 if unknown');
    expect(getPhilDomainRegistryEntry('donor')?.buildDefaultIntake()).toEqual(form);
  });
});
