import { describe, expect, it } from 'vitest';

import { previewImport, resolveContacts } from './contactResolver';
import { mapRow } from './rowMapper';
import type { DonorImportMapping } from './types';

const MAPPING: DonorImportMapping = {
  donor_name: 'Name',
  donor_email: 'Email',
  email_work: 'Work Email',
  email_alternate: 'Alt Email',
  amount: 'Amount',
  created_at: 'Gift Date',
  constituent_id: 'Constituent ID',
  address_city: 'City',
  address_zip: 'Zip',
  tags: 'Tags',
};

const CONTEXT = { rowNumber: 2, currentYear: 2026, dateOrders: {} };

const row = (over: Record<string, unknown> = {}) =>
  mapRow(
    {
      Name: 'Ada Lovelace',
      Email: '',
      'Work Email': '',
      'Alt Email': '',
      Amount: '50',
      'Gift Date': '2026-03-04',
      'Constituent ID': '',
      City: '',
      Zip: '',
      Tags: '',
      ...over,
    },
    MAPPING,
    CONTEXT,
  );

describe('resolveContacts', () => {
  it('joins two rows that share their only email', () => {
    const resolved = resolveContacts([
      row({ Email: 'ada@home.example' }),
      row({ Email: 'ada@home.example' }),
    ]);
    expect(resolved).toHaveLength(1);
    expect(resolved[0].rowIndexes).toEqual([0, 1]);
  });

  it('joins rows transitively through a shared secondary email', () => {
    // 1 and 2 share the WORK address, 1 and 3 share the HOME address.
    // Grouping by primary email would call this two donors.
    const resolved = resolveContacts([
      row({ Email: 'ada@home.example', 'Work Email': 'ada@work.example' }),
      row({ Email: 'ada@work.example' }),
      row({ Email: 'ada@home.example' }),
    ]);
    expect(resolved).toHaveLength(1);
    expect(resolved[0].emails.sort()).toEqual(['ada@home.example', 'ada@work.example']);
    expect(resolved[0].rowIndexes).toEqual([0, 1, 2]);
  });

  it('does not depend on the order the CRM exported the rows in', () => {
    const a = row({ Email: 'ada@home.example', 'Work Email': 'ada@work.example' });
    const b = row({ Email: 'ada@work.example' });
    const c = row({ Email: 'ada@home.example' });
    const forward = resolveContacts([a, b, c]);
    const reverse = resolveContacts([c, b, a]);
    expect(forward).toHaveLength(1);
    expect(reverse).toHaveLength(1);
    expect(forward[0].emails.sort()).toEqual(reverse[0].emails.sort());
  });

  it('keeps two genuinely different donors apart', () => {
    const resolved = resolveContacts([
      row({ Email: 'ada@home.example' }),
      row({ Name: 'Grace Hopper', Email: 'grace@example.org' }),
    ]);
    expect(resolved).toHaveLength(2);
  });

  it('never merges two nameless emailless rows into one person', () => {
    const resolved = resolveContacts([row({ Name: '' }), row({ Name: '' })]);
    expect(resolved).toHaveLength(2);
  });

  it('keeps two email-less namesakes apart: a name never joins rows', () => {
    const resolved = resolveContacts([row({ Name: 'Jose Garcia' }), row({ Name: 'Jose Garcia' })]);
    expect(resolved).toHaveLength(2);
  });

  it('makes two constituent IDs sharing an email one donor holding both IDs (D2)', () => {
    const rows = [
      row({ 'Constituent ID': '1001', Email: 'ada@home.example' }),
      row({ 'Constituent ID': '1005', Email: 'ADA@home.example ' }),
      row({ 'Constituent ID': '1005' }),
    ];
    const resolved = resolveContacts(rows);
    expect(resolved).toHaveLength(1);
    expect(resolved[0].constituentIds).toEqual(['1001', '1005']);
    expect(resolved[0].rowIndexes).toEqual([0, 1, 2]);
    // Flagged, so the nonprofit learns its CRM holds this person twice (D3).
    expect(previewImport(rows, resolved).enteredMoreThanOnceCount).toBe(1);
  });

  it('refuses to merge two people who share only a name', () => {
    const resolved = resolveContacts([
      row({ Name: 'J. Smith', Email: 'jsmith@a.example' }),
      row({ Name: 'J. Smith', Email: 'jsmith@b.example' }),
    ]);
    expect(resolved).toHaveLength(2);
  });

  it('prefers the constituent id over email, so a changed address does not split a donor', () => {
    const resolved = resolveContacts([
      row({ 'Constituent ID': 'C-11', Email: 'ada@old.example' }),
      row({ 'Constituent ID': 'C-11', Email: 'ada@new.example' }),
    ]);
    expect(resolved).toHaveLength(1);
  });

  it('fills a blank field from a later row instead of leaving it empty', () => {
    const resolved = resolveContacts([
      row({ Email: 'ada@home.example' }),
      row({ Email: 'ada@home.example', City: 'Oakland' }),
    ]);
    expect(resolved[0].contact.address_city).toBe('Oakland');
  });

  it('does not let a later blank row erase what the first row supplied', () => {
    const resolved = resolveContacts([
      row({ Email: 'ada@home.example', City: 'Oakland' }),
      row({ Email: 'ada@home.example', City: '' }),
    ]);
    expect(resolved[0].contact.address_city).toBe('Oakland');
  });

  it('unions tags across the rows of one donor', () => {
    const resolved = resolveContacts([
      row({ Email: 'ada@home.example', Tags: 'board; monthly' }),
      row({ Email: 'ada@home.example', Tags: 'monthly, gala' }),
    ]);
    expect(resolved[0].contact.tags.sort()).toEqual(['board', 'gala', 'monthly']);
  });

  it('ignores case and padding when matching', () => {
    const resolved = resolveContacts([
      row({ Email: 'Ada@Home.example' }),
      row({ Email: '  ada@home.EXAMPLE ' }),
    ]);
    expect(resolved).toHaveLength(1);
  });

  it('handles an empty file', () => {
    expect(resolveContacts([])).toEqual([]);
  });
});

describe('previewImport', () => {
  it('reports what the org is about to commit, including the merges', () => {
    const rows = [
      row({ Email: 'ada@home.example', 'Work Email': 'ada@work.example', Amount: '50' }),
      row({ Email: 'ada@work.example', Amount: '25' }),
      row({ Name: 'Grace Hopper', Email: 'grace@example.org', Amount: '100' }),
      row({ Name: 'Cash Gift', Amount: '10' }),
    ];
    expect(previewImport(rows, resolveContacts(rows))).toEqual({
      giftCount: 4,
      donorCount: 3,
      mergedByEmailCount: 1,
      donorsWithoutEmail: 1,
      enteredMoreThanOnceCount: 0,
      totalAmount: 185,
    });
  });
});
