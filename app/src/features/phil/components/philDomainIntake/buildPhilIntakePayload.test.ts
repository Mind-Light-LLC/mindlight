import { describe, it, expect } from 'vitest';
import { buildPhilIntakePayload } from './buildPhilIntakePayload';
import type { PhilIntakeFormV1 } from '../../types';
import { getPhilDomainRegistryEntry } from '../../domain/philDomainRegistry';

function intakeFor(key: string): PhilIntakeFormV1 {
  const entry = getPhilDomainRegistryEntry(key);
  if (!entry) throw new Error(`no intake for ${key}`);
  return entry.buildDefaultIntake();
}

describe('buildPhilIntakePayload', () => {
  it('maps ticketed select to boolean and coerces datetime-local to ISO', () => {
    const form: PhilIntakeFormV1 = {
      version: 1,
      domainKey: 'event',
      assistantAction: 'event-create',
      modeKey: 'events',
      fields: [
        { id: 'ticketed', label: 'Ticketed', kind: 'select', value: 'yes', options: [] },
        {
          id: 'startsAt',
          label: 'Start',
          kind: 'datetime-local',
        },
      ],
    };
    const payload = buildPhilIntakePayload(form, {
      ticketed: 'yes',
      startsAt: '2026-06-15T14:30',
    });
    expect(payload.ticketed).toBe(true);
    expect(typeof payload.startsAt).toBe('string');
    expect(String(payload.startsAt)).toMatch(/2026-06-15/);
  });

  it('omits empty approvalAssigneeProfileId', () => {
    const form: PhilIntakeFormV1 = {
      version: 1,
      domainKey: 'event',
      assistantAction: 'event-create',
      modeKey: 'events',
      fields: [
        {
          id: 'approvalAssigneeProfileId',
          label: 'Approver',
          kind: 'select',
          options: [{ value: '', label: 'Default' }],
        },
      ],
    };
    const payload = buildPhilIntakePayload(form, { approvalAssigneeProfileId: '' });
    expect(payload).not.toHaveProperty('approvalAssigneeProfileId');
  });

  it('sends the expense and gift intakes in cents, and leaves a blank amount out', () => {
    const expense = intakeFor('finance');
    expect(expense.assistantAction).toBe('expense_request_create');
    const payload = buildPhilIntakePayload(expense, {
      description: 'Workshop supplies',
      amount_cents: '$1,123.45',
      vendor: 'Staples',
      expense_date: '2026-11-28',
      category: 'supplies',
    });
    expect(payload).toMatchObject({
      description: 'Workshop supplies',
      amount_cents: 112345,
      vendor: 'Staples',
      expense_date: '2026-11-28',
    });

    const donor = intakeFor('donor');
    expect(buildPhilIntakePayload(donor, { name: 'Ana', amount_cents: '250' }).amount_cents).toBe(
      25000,
    );
    const blank = buildPhilIntakePayload(donor, { name: 'Ana', amount_cents: '' });
    expect('amount_cents' in blank).toBe(false);
  });
});
