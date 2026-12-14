import { describe, expect, it } from 'vitest';
import {
  CONTACT_FIELDS,
  EMAIL_FIELD_KEYS,
  GIFT_FIELDS,
  MAPPING_FIELDS,
  autoMapHeaders,
} from './mappingFields';

describe('mappingFields and autoMapHeaders', () => {
  it('partitions every declared field into contact or gift sides and requires amount', () => {
    expect(CONTACT_FIELDS.length + GIFT_FIELDS.length).toBe(MAPPING_FIELDS.length);
    expect(MAPPING_FIELDS.find((f) => f.key === 'amount')?.required).toBe(true);
    expect(EMAIL_FIELD_KEYS).toEqual(['donor_email', 'email_work', 'email_alternate']);
  });

  it('prefers longer header fragments globally so Work Email never steals Primary Email', () => {
    const mapped = autoMapHeaders(['Email', 'Work Email', 'Gift Amount', 'Gift Date']);
    expect(mapped).toEqual({
      donor_email: 'Email',
      email_work: 'Work Email',
      amount: 'Gift Amount',
      created_at: 'Gift Date',
    });
  });

  it('maps Keela, Paybee gala, and corporate matching-gift headers cleanly', () => {
    expect(
      autoMapHeaders([
        'Origin ID',
        'Name - First Name',
        'Name - Last Name',
        'Primary Email',
        'Total Amount of Gift',
        'Date of Gift',
        'Impact Area',
      ]),
    ).toMatchObject({
      constituent_id: 'Origin ID',
      first_name: 'Name - First Name',
      last_name: 'Name - Last Name',
      donor_email: 'Primary Email',
      amount: 'Total Amount of Gift',
      created_at: 'Date of Gift',
      fund: 'Impact Area',
    });

    expect(
      autoMapHeaders([
        'Paybee Transaction ID',
        'Paddle Number',
        'Bidder Name',
        'Bidder Email',
        'Winning Bid',
        'Event Date',
        'Event Name',
      ]),
    ).toMatchObject({
      source_gift_id: 'Paybee Transaction ID',
      constituent_id: 'Paddle Number',
      donor_name: 'Bidder Name',
      donor_email: 'Bidder Email',
      amount: 'Winning Bid',
      created_at: 'Event Date',
      campaign: 'Event Name',
    });

    expect(
      autoMapHeaders([
        'Benevity Transaction ID',
        'Employee Name',
        'Employee Email',
        'Employer Name',
        'Company Match Amount',
        'Disbursement Date',
        'Program Designation',
      ]),
    ).toMatchObject({
      source_gift_id: 'Benevity Transaction ID',
      donor_name: 'Employee Name',
      donor_email: 'Employee Email',
      org_name: 'Employer Name',
      amount: 'Company Match Amount',
      created_at: 'Disbursement Date',
      fund: 'Program Designation',
    });
  });
});
