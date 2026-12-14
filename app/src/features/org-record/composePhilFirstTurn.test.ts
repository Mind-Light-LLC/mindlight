import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { composePhilFirstTurn, grantFitAsk, SPEND_ASK } from './composePhilFirstTurn';
import { deriveOrgRecord } from './orgRecordModel';
import type { OrgRecordDeriveInput, OrgRecordIdentityInput } from './types';

const ALL_PEOPLES: OrgRecordIdentityInput = {
  name: 'All Peoples',
  mission: 'Serve neighbors.',
  countryCode: 'US',
  ein: '95-1234567',
  taxForm990Url: 'https://example.org/990.pdf',
};

function objects(over: Partial<OrgRecordDeriveInput> = {}) {
  return deriveOrgRecord({
    identity: ALL_PEOPLES,
    programCount: 0,
    grantCount: 0,
    moneyConnected: false,
    ownedFileCount: 0,
    queried: true,
    ...over,
  });
}

describe('composePhilFirstTurn', () => {
  it('restates the five objects for a new US org with a 990, then asks to confirm programs', () => {
    const record = composePhilFirstTurn({
      orgName: 'All Peoples',
      objects: objects({}),
      namedProgram: null,
    });
    expect(record.heading).toBe('All Peoples');
    expect(record.lines).toHaveLength(5);
    expect(record.lines[0]).toContain('Identity:');
    expect(record.lines[1]).toBe('Programs: Listed publicly, not confirmed');
    expect(record.lines[2]).toBe('Money: Not connected');
    expect(record.ask).toBe('Confirm or correct the programs public filings listed.');
    expect(record.lines.join('\n')).not.toMatch(/you have no programs/i);
    expect(record.lines.join('\n')).not.toMatch(/\$0/);
    expect(record.ask).not.toMatch(/\$0/);
  });

  it('asks grant fit for a named confirmed program before spend', () => {
    const record = composePhilFirstTurn({
      orgName: 'All Peoples',
      objects: objects({ programCount: 1, moneyConnected: true }),
      namedProgram: 'Senior food delivery',
    });
    expect(record.lines[1]).toBe('Programs: On file');
    expect(record.ask).toBe(grantFitAsk('Senior food delivery'));
  });

  it('asks last-month spend when books are connected and programs are not loaded', () => {
    const record = composePhilFirstTurn({
      orgName: 'All Peoples',
      objects: objects({ moneyConnected: true }),
      namedProgram: null,
    });
    expect(record.ask).toBe(SPEND_ASK);
  });

  it('does not use a leftover program name when programs are still a gap', () => {
    const record = composePhilFirstTurn({
      orgName: 'All Peoples',
      objects: objects({}),
      namedProgram: 'Ghost program',
    });
    expect(record.ask).not.toContain('Ghost program');
  });

  it('falls back to Your record when the org name is blank', () => {
    const empty = objects({
      identity: { name: '', mission: '', countryCode: 'US' },
    });
    const record = composePhilFirstTurn({ orgName: '   ', objects: empty, namedProgram: null });
    expect(record.heading).toBe('Your record');
  });

  it('keeps the same spend ask string as the Edge composer', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'supabase/functions/_shared/world-model/domain/firstTurnRecord.ts'),
      'utf8',
    );
    expect(source).toContain(`export const SPEND_ASK = '${SPEND_ASK}';`);
    expect(source).toContain('I can check grant fit for ${namedProgram}.');
  });
});
