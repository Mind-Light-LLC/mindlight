import { describe, expect, it } from 'vitest';
import { readOf } from '../data/compliancePageData';
import { compliancePageFixture, fixtureFact } from '../data/compliancePageFixture';
import {
  NOT_RECORDED,
  organizationChecklistModel,
  organizationFace,
  plainFactValue,
} from './organizationFace';

function ready(input = compliancePageFixture()) {
  const face = organizationFace(input);
  if (face.state !== 'ready') throw new Error(`expected a ready face, got ${face.state}`);
  return face;
}

const factOf = (face: ReturnType<typeof ready>, key: string) =>
  face.facts.find((entry) => entry.key === key);

describe('organizationFace', () => {
  it('is hidden while the record model is dark, whatever the read says', () => {
    const base = compliancePageFixture({ orgRecordVisible: false });
    expect(organizationFace(base)).toEqual({ state: 'hidden' });
    const failed = { ...base.reads, orgRecord: readOf(false, 'Network down') };
    expect(organizationFace({ ...base, reads: failed })).toEqual({ state: 'hidden' });
  });

  it('waits on the record, and tells a failed read from an empty record', () => {
    const base = compliancePageFixture();
    const withRead = (read: ReturnType<typeof readOf>) => ({
      ...base,
      reads: { ...base.reads, orgRecord: read },
    });
    expect(organizationFace(withRead(readOf(true, null)))).toEqual({ state: 'loading' });
    expect(organizationFace(withRead(readOf(false, 'Network down')))).toEqual({
      state: 'failed',
      sentence: 'Could not load the organization record.',
    });
    const empty = ready({ ...base, orgFacts: [], nonprofit: { id: 'org' } });
    expect(empty.line).toBe('0 of 5 facts recorded');
    expect(empty.facts.every((entry) => entry.value === NOT_RECORDED && !entry.source)).toBe(true);
  });

  it('lists each fact with where it came from, and the count with its denominator', () => {
    const face = ready();
    expect(face.figure).toEqual({ value: 4, of: 5, unit: 'facts recorded' });
    expect(face.line).toBe('4 of 5 facts recorded');
    expect(face.facts.map((entry) => [entry.label, entry.value, entry.source])).toEqual([
      ['Legal form', 'CA Public Benefit Corp', 'Provided'],
      ['Tax status', '501(c)(3) Charitable, religious, or educational', 'Inferred · irs_bmf'],
      ['State exemption', NOT_RECORDED, null],
      ['Sector', 'Culture and recreation', 'Provided'],
      ['Founded', 'March 2009', 'Provided'],
    ]);
  });

  it('marks an inferred fact as needing confirmation, never as settled', () => {
    const face = ready();
    expect(factOf(face, 'tax-status')).toMatchObject({ recorded: true, needsConfirmation: true });
    expect(factOf(face, 'legal-form')?.needsConfirmation).toBe(false);
    expect(face.needsConfirmationCount).toBe(1);
  });

  it('offers a sector from the NTEE code as a suggestion, not as a recorded fact', () => {
    const base = compliancePageFixture();
    const orgFacts = base.orgFacts.filter((row) => row.field_key !== 'identity.icnpo_sector');
    const face = ready({ ...base, orgFacts });
    expect(factOf(face, 'sector')).toEqual({
      key: 'sector',
      label: 'Sector',
      value: 'Culture and recreation',
      recorded: false,
      source: 'Suggested from NTEE A20',
      needsConfirmation: true,
    });
    expect(face.figure.value).toBe(3);
    const none = ready({ ...base, orgFacts, nonprofit: { id: 'org' } });
    expect(factOf(none, 'sector')).toMatchObject({ value: NOT_RECORDED, source: null });
  });

  it('reads history and unreadable values as not recorded', () => {
    const base = compliancePageFixture();
    const face = ready({
      ...base,
      orgFacts: [
        fixtureFact('identity.legal_form', 'US-CA:religious_corp', { valid_to: '2026-02-01' }),
        fixtureFact('identity.inception', 'last spring'),
        fixtureFact('identity.tax_status@US-CA', '  '),
      ],
    });
    expect(factOf(face, 'legal-form')?.value).toBe(NOT_RECORDED);
    expect(factOf(face, 'founded')?.value).toBe(NOT_RECORDED);
    expect(factOf(face, 'state-exemption')?.recorded).toBe(false);
  });

  it('builds ChecklistModel mapping Not recorded to todo, inferred to due, NTEE to Suggested, and hiding raw sources', () => {
    const base = compliancePageFixture();
    const full = organizationChecklistModel(base, { visibility: 'full' });
    expect(full.done).toBe(4);
    expect(full.total).toBe(5);
    expect(full.action).toEqual({ label: 'Review record' });
    expect(full.items).toEqual([
      {
        id: 'legal-form',
        title: 'Legal form',
        detail: 'CA Public Benefit Corp',
        state: 'done',
      },
      {
        id: 'tax-status',
        title: 'Tax status',
        detail: '501(c)(3) Charitable, religious, or educational',
        state: 'due',
        status: { label: 'Confirm', tone: 'warn' },
      },
      {
        id: 'state-exemption',
        title: 'State exemption',
        detail: 'Not recorded',
        state: 'todo',
      },
      {
        id: 'sector',
        title: 'Sector',
        detail: 'Culture and recreation',
        state: 'done',
      },
      {
        id: 'founded',
        title: 'Founded',
        detail: 'March 2009',
        state: 'done',
      },
    ]);
    expect(JSON.stringify(full.items)).not.toContain('irs_bmf');

    const suggested = organizationChecklistModel(
      {
        ...base,
        orgFacts: base.orgFacts.filter((row) => row.field_key !== 'identity.icnpo_sector'),
      },
      { visibility: 'full' },
    );
    expect(suggested.done).toBe(3);
    expect(suggested.items[3]).toEqual({
      id: 'sector',
      title: 'Sector',
      detail: 'Culture and recreation',
      state: 'todo',
      status: { label: 'Suggested', tone: 'warn' },
    });
    expect(JSON.stringify(suggested.items)).not.toContain('NTEE A20');

    const rawFallback = organizationChecklistModel(
      {
        ...base,
        orgFacts: [
          fixtureFact('identity.legal_form', 'us-ca:some_code'),
          fixtureFact('identity.tax_status@US', 'US-CA:some_code'),
          fixtureFact('identity.tax_status@US-CA', 'ftb-23701d'),
          fixtureFact('identity.icnpo_sector', '99'),
          fixtureFact('identity.inception', '2018'),
        ],
      },
      { visibility: 'full' },
    );
    expect(rawFallback.items.map((item) => item.detail)).toEqual([
      'Recorded on file',
      'Recorded on file',
      'Recorded on file',
      'Unrecognized sector',
      '2018',
    ]);
    expect(plainFactValue('Non-profit', 'legal-form')).toBe('Non-profit');
    expect(plainFactValue('Faith-based', 'sector')).toBe('Faith-based');
    expect(plainFactValue('A20', 'sector')).toBe('Unrecognized sector');
    expect(plainFactValue('a20', 'sector')).toBe('Unrecognized sector');
    expect(plainFactValue('2018', 'founded')).toBe('2018');
    expect(plainFactValue('PublicBenefitCorp', 'legal-form')).toBe('Recorded on file');
    expect(plainFactValue('publicBenefitCorp', 'legal-form')).toBe('Recorded on file');
    expect(plainFactValue('taxStatus', 'tax-status')).toBe('Recorded on file');
    expect(plainFactValue('PublicBenefitCorp', 'sector')).toBe('Unrecognized sector');
    expect(plainFactValue('501c(3)', 'tax-status')).toBe('Recorded on file');
    expect(plainFactValue('501(c)(3)', 'tax-status')).toBe('501(c)(3)');
    expect(plainFactValue('501(c)(3) public charity', 'tax-status')).toBe(
      '501(c)(3) public charity',
    );
    expect(plainFactValue('Health', 'sector')).toBe('Health');

    const summary = organizationChecklistModel(base, { visibility: 'summary' });
    expect(summary).toEqual({
      done: 4,
      total: 5,
      items: [],
      zeroLine: 'No organization facts on record.',
    });
  });

  it('sanitizes Wikidata Q-IDs, bare tax/exemption codes, and kebab slugs while preserving canonical labels and prose', () => {
    const base = compliancePageFixture();

    // Machine codes & raw identifiers collapse to Recorded on file / Unrecognized sector
    const opaqueFace = ready({
      ...base,
      orgFacts: [
        fixtureFact('identity.legal_form', 'Q43229'),
        fixtureFact('identity.tax_status@US', '501c3'),
        fixtureFact('identity.tax_status@US-CA', '23701d'),
        fixtureFact('identity.icnpo_sector', 'a20'),
        fixtureFact('identity.inception', '2018'),
      ],
    });
    expect(opaqueFace.facts.map((entry) => [entry.key, entry.value, entry.recorded])).toEqual([
      ['legal-form', 'Recorded on file', true],
      ['tax-status', 'Recorded on file', true],
      ['state-exemption', 'Recorded on file', true],
      ['sector', 'Unrecognized sector', true],
      ['founded', '2018', true],
    ]);
    expect(
      organizationChecklistModel(
        {
          ...base,
          orgFacts: [
            fixtureFact('identity.legal_form', 'public-benefit-corp'),
            fixtureFact('identity.tax_status@US', '501c3'),
            fixtureFact('identity.tax_status@US-CA', 'ftb-23701d'),
            fixtureFact('identity.icnpo_sector', 'A20'),
            fixtureFact('identity.inception', '2018'),
          ],
        },
        { visibility: 'full' },
      ).items.map((item) => item.detail),
    ).toEqual([
      'Recorded on file',
      'Recorded on file',
      'Recorded on file',
      'Unrecognized sector',
      '2018',
    ]);

    // Canonical single-word labels and valid human prose survive intact
    const canonicalFace = ready({
      ...base,
      orgFacts: [
        fixtureFact('identity.legal_form', 'CA Public Benefit Corp'),
        fixtureFact('identity.tax_status@US', '501(c)(3) public charity'),
        fixtureFact('identity.tax_status@US-CA', 'CA FTB 23701d charitable exemption'),
        fixtureFact('identity.icnpo_sector', 'Health'),
        fixtureFact('identity.inception', '2018'),
      ],
    });
    expect(canonicalFace.facts.map((entry) => entry.value)).toEqual([
      'CA Public Benefit Corp',
      '501(c)(3) public charity',
      'CA FTB 23701d charitable exemption',
      'Health',
      '2018',
    ]);
    expect(plainFactValue('Environment', 'sector')).toBe('Environment');
    expect(plainFactValue('Education & Research', 'sector')).toBe('Education & Research');
    expect(plainFactValue('Not recorded', 'legal-form')).toBe(NOT_RECORDED);

    // Placeholders & unreadable founding strings become Not recorded (recorded: false)
    const placeholderFace = ready({
      ...base,
      nonprofit: { id: 'org' },
      orgFacts: [
        fixtureFact('identity.legal_form', 'undefined'),
        fixtureFact('identity.tax_status@US', 'none'),
        fixtureFact('identity.tax_status@US-CA', 'null'),
        fixtureFact('identity.icnpo_sector', 'undefined'),
        fixtureFact('identity.inception', 'last spring'),
      ],
    });
    expect(
      placeholderFace.facts.every(
        (entry) =>
          entry.value === NOT_RECORDED && entry.recorded === false && entry.source === null,
      ),
    ).toBe(true);
    expect(placeholderFace.figure.value).toBe(0);

    // With NTEE present and sector placeholder, sector falls back to unrecorded NTEE suggestion
    const placeholderWithNtee = ready({
      ...base,
      orgFacts: [
        fixtureFact('identity.legal_form', 'undefined'),
        fixtureFact('identity.icnpo_sector', 'undefined'),
        fixtureFact('identity.inception', 'last spring'),
      ],
    });
    expect(factOf(placeholderWithNtee, 'sector')).toMatchObject({
      value: 'Culture and recreation',
      recorded: false,
      needsConfirmation: true,
    });
    expect(placeholderWithNtee.figure.value).toBe(0);
  });
});
