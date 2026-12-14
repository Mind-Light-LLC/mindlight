import { describe, it, expect } from 'vitest';
import {
  MAX_RECORDABLE_AMOUNT,
  isRecordIncomeRejected,
  validateRecordIncome,
  type RecordIncomeInput,
} from './recordIncomePayload';
import { classifyDonationChannel } from './incomeChannelModel';

const base: RecordIncomeInput = {
  kind: 'mail',
  amount: '250',
  receivedDate: '2026-08-20',
  externalId: 'manual:abc-123',
};

const ok = (input: RecordIncomeInput) => {
  const result = validateRecordIncome(input);
  if (isRecordIncomeRejected(result)) {
    throw new Error(`expected valid, got ${JSON.stringify(result.errors)}`);
  }
  return result.payload;
};

const errs = (input: RecordIncomeInput) => {
  const result = validateRecordIncome(input);
  if (!isRecordIncomeRejected(result)) throw new Error('expected invalid');
  return result.errors;
};

describe('validateRecordIncome', () => {
  it('accepts a mailed check and keeps the check number on the record', () => {
    const payload = ok({ ...base, checkNumber: '1041', donorName: 'Ana Reyes' });
    expect(payload.transaction.amount).toBe(250);
    expect(payload.transaction.check_number).toBe('1041');
    expect(payload.transaction.payment_method).toBe('check');
    expect(payload.transaction.is_noncash).toBe(false);
  });

  it('strips currency formatting out of the amount', () => {
    expect(ok({ ...base, amount: '$1,250.50' }).transaction.amount).toBe(1250.5);
  });

  it('refuses an amount the column cannot hold, and says why', () => {
    // donations.amount is numeric(10,2). Letting this through produces a bare
    // "numeric field overflow" from Postgres.
    const errors = errs({ ...base, amount: MAX_RECORDABLE_AMOUNT + 1 });
    expect(errors.amount).toMatch(/99,999,999\.99/);
    expect(errors.amount).toMatch(/split/i);
  });

  it('refuses zero, blank and non-numeric amounts', () => {
    expect(errs({ ...base, amount: '0' }).amount).toBeTruthy();
    expect(errs({ ...base, amount: '' }).amount).toBeTruthy();
    expect(errs({ ...base, amount: 'a lot' }).amount).toBeTruthy();
  });

  it('requires a real received date', () => {
    expect(errs({ ...base, receivedDate: 'yesterday' }).receivedDate).toBeTruthy();
  });
});

describe('non-cash disclosure', () => {
  it('refuses a non-cash gift with no valuation technique', () => {
    // donations_noncash_requires_disclosure enforces this in the database; the
    // form has to refuse first so the user sees a sentence, not a constraint.
    const errors = errs({ ...base, kind: 'in_kind', noncashCategory: 'food' });
    expect(errors.valuationTechnique).toBeTruthy();
  });

  it('refuses an in-kind gift with no category', () => {
    expect(
      errs({ ...base, kind: 'in_kind', valuationTechnique: 'Independent appraisal' })
        .noncashCategory,
    ).toBeTruthy();
  });

  it('fixes the category for a securities gift without asking', () => {
    const payload = ok({
      ...base,
      kind: 'securities',
      amount: '12000',
      valuationTechnique: 'Closing quoted market price on the date of transfer',
    });
    expect(payload.transaction.is_noncash).toBe(true);
    expect(payload.transaction.noncash_category).toBe('securities');
  });

  it('rejects a monetization policy the CHECK constraint would reject', () => {
    expect(
      errs({
        ...base,
        kind: 'in_kind',
        noncashCategory: 'food',
        valuationTechnique: 'Wholesale or bulk price for like goods',
        monetizationPolicy: 'donated onward',
      }).monetizationPolicy,
    ).toBeTruthy();
  });

  it('derives unit value from the quantity so the disclosure reconciles', () => {
    const payload = ok({
      ...base,
      kind: 'in_kind',
      amount: '5000',
      quantity: '2500',
      unitOfMeasure: 'pounds',
      noncashCategory: 'food',
      valuationTechnique: 'Wholesale or bulk price for like goods',
    });
    expect(payload.transaction.unit_value).toBe(2);
    expect(payload.transaction.unit_of_measure).toBe('pounds');
  });

  it('leaves unit value null when no quantity was given', () => {
    const payload = ok({
      ...base,
      kind: 'in_kind',
      noncashCategory: 'services',
      valuationTechnique: 'Standard billing rate for like services',
    });
    expect(payload.transaction.unit_value).toBeNull();
    expect(payload.transaction.quantity).toBeNull();
  });

  it('never writes non-cash fields on a cash gift', () => {
    const payload = ok({ ...base, noncashCategory: 'food', valuationTechnique: 'ignored' });
    expect(payload.transaction.noncash_category).toBeNull();
    expect(payload.transaction.valuation_technique).toBeNull();
  });
});

describe('the donor half', () => {
  it('records an anonymous gift with no contact at all', () => {
    // Inventing one puts a contact called "Unknown" in the donor workspace.
    expect(ok(base).donor).toBeNull();
  });

  it('splits a personal name and keeps an organization whole', () => {
    expect(ok({ ...base, donorName: 'Ana Maria Reyes' }).donor).toMatchObject({
      first_name: 'Ana Maria',
      last_name: 'Reyes',
      entity_type: 'individual',
    });
    expect(
      ok({ ...base, donorName: 'Fidelity Charitable', isOrganization: true }).donor,
    ).toMatchObject({ org_name: 'Fidelity Charitable', entity_type: 'organization' });
  });

  it('lower-cases the email so the pipeline matches on it', () => {
    expect(ok({ ...base, donorEmail: 'Ana@Example.ORG' }).donor).toMatchObject({
      email: 'ana@example.org',
    });
  });
});

describe('what the board reads back', () => {
  // The round trip that matters: a gift recorded here has to land in the
  // channel whose card the user clicked to record it.
  const roundTrip = (input: RecordIncomeInput) => {
    const t = ok(input).transaction as Record<string, unknown>;
    return classifyDonationChannel({
      source: t.source as string,
      is_noncash: t.is_noncash as boolean,
      noncash_category: t.noncash_category as string,
      payment_method: t.payment_method as string,
      check_number: t.check_number as string,
    });
  };

  it('files a DAF grant in the DAF channel', () => {
    expect(roundTrip({ ...base, kind: 'daf', donorName: 'Schwab Charitable' })).toBe('daf');
  });

  it('files a stock gift in the securities channel', () => {
    expect(
      roundTrip({
        ...base,
        kind: 'securities',
        valuationTechnique: 'Broker confirmation of the proceeds received',
      }),
    ).toBe('securities');
  });

  it('files donated food in the in-kind channel', () => {
    expect(
      roundTrip({
        ...base,
        kind: 'in_kind',
        noncashCategory: 'food',
        valuationTechnique: 'Wholesale or bulk price for like goods',
      }),
    ).toBe('in_kind');
  });

  it('files a check in the checks and cash channel', () => {
    expect(roundTrip({ ...base, kind: 'mail' })).toBe('mail');
  });
});
