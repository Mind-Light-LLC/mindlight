import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DAY_ONE_OBJECTS } from './types';
import { deriveOrgRecord, identitySource, public990ListsPrograms } from './orgRecordModel';
import type { OrgRecordDeriveInput, OrgRecordIdentityInput } from './types';

const US_TYPED: OrgRecordIdentityInput = {
  name: 'All Peoples',
  mission: 'Serve neighbors.',
  countryCode: 'US',
};

function input(over: Partial<OrgRecordDeriveInput> = {}): OrgRecordDeriveInput {
  return {
    identity: US_TYPED,
    programCount: 0,
    grantCount: 0,
    moneyConnected: false,
    ownedFileCount: 0,
    queried: true,
    ...over,
  };
}

function edgeDayOneSource(): string {
  return readFileSync(
    resolve(process.cwd(), 'supabase/functions/_shared/world-model/domain/dayOneCoverage.ts'),
    'utf8',
  );
}

describe('DAY_ONE_OBJECTS drift vs Edge assessDayOneCoverage', () => {
  it('keeps the same five-object order as the Edge module', () => {
    expect(DAY_ONE_OBJECTS).toEqual(['identity', 'programs', 'money', 'grants', 'knowledge']);
    const source = edgeDayOneSource();
    expect(source).toContain(
      "export const DAY_ONE_OBJECTS = ['identity', 'programs', 'money', 'grants', 'knowledge'] as const;",
    );
    expect(source).toContain("export type DayOneState = 'loaded' | 'empty' | 'gap';");
  });

  it('keeps money gap framing as not connected, never a $0 figure, in the Edge source', () => {
    const source = edgeDayOneSource();
    expect(source).toContain("const MONEY_GAP_TEXT = 'Books are not connected.';");
    expect(source).not.toMatch(/MONEY_GAP_TEXT = '.*\$0/);
  });
});

describe('identitySource', () => {
  it('is a gap when name or mission is missing', () => {
    expect(identitySource({ name: 'Org', mission: '', countryCode: 'US' })).toBe('gap');
    expect(identitySource({ name: '  ', mission: 'A mission', countryCode: 'US' })).toBe('gap');
  });

  it('is provided when they typed name and mission with no filing fields', () => {
    expect(identitySource(US_TYPED)).toBe('provided');
  });

  it('is inferred for a US org with EIN or 990 fields', () => {
    expect(identitySource({ ...US_TYPED, ein: '12-3456789' })).toBe('inferred');
    expect(identitySource({ ...US_TYPED, nteeCode: 'P20' })).toBe('inferred');
  });

  it('does not call a non-US org a 990 even when EIN-shaped text is present', () => {
    expect(
      identitySource({
        name: 'Org',
        mission: 'Mission',
        ein: 'AB123',
        countryCode: 'GB',
      }),
    ).toBe('provided');
  });
});

describe('public990ListsPrograms', () => {
  it('is true when a 990 URL or program-expense share is present', () => {
    expect(public990ListsPrograms({ taxForm990Url: 'https://example.org/990.pdf' })).toBe(true);
    expect(public990ListsPrograms({ programExpensePercent: 72 })).toBe(true);
    expect(public990ListsPrograms(US_TYPED)).toBe(false);
  });
});

describe('deriveOrgRecord', () => {
  it('returns the five day-one objects in order', () => {
    expect(deriveOrgRecord(input()).map((row) => row.id)).toEqual([...DAY_ONE_OBJECTS]);
  });

  it('treats queried zero programs with no 990 as empty, not a loaded zero', () => {
    const programs = deriveOrgRecord(input({ programCount: 0 })).find(
      (row) => row.id === 'programs',
    );
    expect(programs?.state).toBe('empty');
    expect(programs?.ctaTarget).toBeNull();
  });

  it('treats 990-listed programs with no workspace rows as a gap CTA', () => {
    const programs = deriveOrgRecord(
      input({
        programCount: 0,
        identity: { ...US_TYPED, taxForm990Url: 'https://example.org/990.pdf' },
      }),
    ).find((row) => row.id === 'programs');
    expect(programs?.state).toBe('gap');
    expect(programs?.ctaTarget).toBe('programs');
  });

  it('marks programs loaded when any exist, with no CTA', () => {
    const programs = deriveOrgRecord(input({ programCount: 3 })).find(
      (row) => row.id === 'programs',
    );
    expect(programs?.state).toBe('loaded');
    expect(programs?.ctaTarget).toBeNull();
  });

  it('money not connected is a gap and never pretends to be loaded', () => {
    const money = deriveOrgRecord(input({ moneyConnected: false })).find(
      (row) => row.id === 'money',
    );
    expect(money?.state).toBe('gap');
    expect(money?.sourceKind).toBe('gap');
    expect(money?.ctaTarget).toBe('financials');
  });

  it('money connected with no txn figure is empty (connected), with no CTA', () => {
    const money = deriveOrgRecord(input({ moneyConnected: true })).find(
      (row) => row.id === 'money',
    );
    expect(money?.state).toBe('empty');
    expect(money?.sourceKind).toBe('connected');
    expect(money?.ctaTarget).toBeNull();
  });

  it('queried grants with none on file are empty; knowledge zero is a gap', () => {
    const rows = deriveOrgRecord(input({ grantCount: 0, ownedFileCount: 0 }));
    expect(rows.find((row) => row.id === 'grants')?.state).toBe('empty');
    expect(rows.find((row) => row.id === 'knowledge')?.state).toBe('gap');
  });

  it('owned files load knowledge and drop the CTA', () => {
    const knowledge = deriveOrgRecord(input({ ownedFileCount: 2 })).find(
      (row) => row.id === 'knowledge',
    );
    expect(knowledge?.state).toBe('loaded');
    expect(knowledge?.ctaTarget).toBeNull();
  });

  it('only gaps carry a CTA', () => {
    const rows = deriveOrgRecord(
      input({
        programCount: 1,
        grantCount: 1,
        moneyConnected: true,
        ownedFileCount: 1,
      }),
    );
    expect(rows.filter((row) => row.ctaTarget).map((row) => row.id)).toEqual([]);
    expect(rows.filter((row) => row.state === 'gap')).toEqual([]);
  });
});
