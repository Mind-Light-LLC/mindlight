import { describe, it, expect } from 'vitest';
import {
  donorKeyFor,
  donorKeyForDonation,
  donorLabelFor,
  normalizeDonorEmail,
  normalizeDonorName,
} from './donorKey';

describe('normalization', () => {
  it('lowercases and trims, and tolerates non-strings', () => {
    expect(normalizeDonorEmail('  Maria@X.ORG ')).toBe('maria@x.org');
    expect(normalizeDonorName('  Maria  Reyes ')).toBe('maria  reyes');
    expect(normalizeDonorEmail(null)).toBe('');
    expect(normalizeDonorName(42)).toBe('');
  });
});

describe('donorKeyFor', () => {
  it('prefers the normalized email', () => {
    expect(donorKeyFor({ email: 'Maria@X.org', name: 'Maria Reyes' })).toBe('maria@x.org');
  });

  it('uses the aggregate id over a re-derivation, so CRM enrichment cannot move a donor', () => {
    // useDonorList keys this donor from the gifts (no email on them), then a
    // matching CRM contact fills donor.email in place. Deriving from the fields
    // would answer 'maria@x.org' while every gift still keys to the name.
    const enriched = { id: 'name:maria reyes', name: 'Maria Reyes', email: 'maria@x.org' };
    expect(donorKeyFor(enriched)).toBe('name:maria reyes');
    expect(donorKeyForDonation({ donor_name: 'Maria Reyes' })).toBe(donorKeyFor(enriched));
  });

  it('keeps a CRM-only donor on the aggregate key rather than an email', () => {
    expect(donorKeyFor({ id: 'crm_lgl-99', name: 'Ada Reyes', email: 'ada@x.org' })).toBe(
      'crm_lgl-99',
    );
  });

  it('refuses the shared "anonymous" bucket id and falls back', () => {
    expect(donorKeyFor({ id: 'anonymous', name: 'Maria Reyes' })).toBe('name:maria reyes');
    expect(donorKeyFor({ id: 'anonymous' })).toBe('');
  });

  it('falls back to a namespaced name when there is no email', () => {
    expect(donorKeyFor({ email: '', name: 'Maria Reyes' })).toBe('name:maria reyes');
  });

  it('never keys on the "Unknown" placeholder, which every nameless contact shares', () => {
    expect(donorKeyFor({ name: 'Unknown', crmContactId: 'c-1' })).toBe('crm:c-1');
    expect(donorKeyFor({ name: 'Unknown' })).toBe('');
  });

  it('returns an empty key when the donor cannot be identified at all', () => {
    expect(donorKeyFor({})).toBe('');
    expect(donorKeyFor(null)).toBe('');
  });

  it('agrees with the key derived from a donation row for the same person', () => {
    const donor = { email: 'MARIA@x.org', name: 'Maria Reyes' };
    const gift = { donor_email: ' maria@X.org ', donor_name: 'Maria Reyes' };
    expect(donorKeyForDonation(gift)).toBe(donorKeyFor(donor));
  });

  it('matches an emailless gift to an emailless donor by name', () => {
    expect(donorKeyForDonation({ donor_name: 'Anon Giver' })).toBe(
      donorKeyFor({ name: 'anon giver' }),
    );
  });

  it('does not match an emailless gift to a donor who has an email', () => {
    expect(donorKeyForDonation({ donor_name: 'Maria Reyes' })).not.toBe(
      donorKeyFor({ email: 'maria@x.org', name: 'Maria Reyes' }),
    );
  });
});

describe('donorLabelFor', () => {
  it('prefers the name, then the org, then the email', () => {
    expect(donorLabelFor({ name: 'Maria Reyes', orgName: 'Acme' })).toBe('Maria Reyes');
    expect(donorLabelFor({ name: 'Unknown', orgName: 'Acme Foundation' })).toBe('Acme Foundation');
    expect(donorLabelFor({ email: 'maria@x.org' })).toBe('maria@x.org');
  });

  it('says Anonymous rather than rendering blank', () => {
    expect(donorLabelFor({})).toBe('Anonymous');
    expect(donorLabelFor(undefined)).toBe('Anonymous');
  });
});
