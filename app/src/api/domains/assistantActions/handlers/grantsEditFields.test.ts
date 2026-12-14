import { describe, expect, it } from 'vitest';
import {
  APPLICATION_TOOL_FIELDS,
  MILESTONE_FIELDS,
  NEW_MILESTONE_FIELDS,
  buildPatch,
  recordId,
} from './grantsEditFields';

/**
 * Each staged value is checked against its column before a grants edit writes
 * it. One kind of change per application tool; a value that does not fit
 * refuses the whole edit. Columns attested live in this cell's
 * schema-attestation.md.
 */

const ID = '11111111-1111-4111-8111-111111111111';
const fields = (tool: string) => APPLICATION_TOOL_FIELDS[tool] ?? [];

describe('application tools own one kind of change each', () => {
  it('maps each tool to only its own columns', () => {
    const keys = Object.fromEntries(
      Object.entries(APPLICATION_TOOL_FIELDS).map(([tool, list]) => [tool, list.map((f) => f.key)]),
    );
    expect(keys).toEqual({
      grant_application_set_status: ['status'],
      grant_application_set_deadline: ['reminder_date'],
      grant_application_set_owner: ['assignee_id'],
      grant_application_update: ['amount_awarded', 'notes'],
    });
  });

  it('ignores a field the tool does not own', () => {
    expect(
      buildPatch({ notes: 'x', status: 'submitted' }, fields('grant_application_set_status')),
    ).toEqual({ ok: true, value: { status: 'submitted' } });
  });
});

describe('buildPatch', () => {
  it('accepts the board stages and refuses anything else', () => {
    const status = fields('grant_application_set_status');
    expect(buildPatch({ status: ' awarded ' }, status)).toEqual({
      ok: true,
      value: { status: 'awarded' },
    });
    const bad = buildPatch({ status: 'won' }, status);
    expect(bad.ok).toBe(false);
    expect(bad.message).toMatch(/^Stage must be one of/);
  });

  it('accepts a real calendar date or null, and refuses the rest', () => {
    const deadline = fields('grant_application_set_deadline');
    expect(buildPatch({ reminder_date: '2026-03-01' }, deadline).value).toEqual({
      reminder_date: '2026-03-01',
    });
    expect(buildPatch({ reminder_date: null }, deadline).value).toEqual({ reminder_date: null });
    expect(buildPatch({ reminder_date: '' }, deadline).value).toEqual({ reminder_date: null });
    for (const bad of ['next Friday', '2026-02-30', 20260301]) {
      expect(buildPatch({ reminder_date: bad }, deadline).ok).toBe(false);
    }
  });

  it('accepts a teammate id or null, and refuses a non-id', () => {
    const owner = fields('grant_application_set_owner');
    expect(buildPatch({ assignee_id: ` ${ID} ` }, owner).value).toEqual({ assignee_id: ID });
    expect(buildPatch({ assignee_id: null }, owner).value).toEqual({ assignee_id: null });
    expect(buildPatch({ assignee_id: 'Maria' }, owner).ok).toBe(false);
  });

  it('rounds dollars to cents and refuses negatives and non-numbers', () => {
    const update = fields('grant_application_update');
    expect(buildPatch({ amount_awarded: 45000.456 }, update).value).toEqual({
      amount_awarded: 45000.46,
    });
    expect(buildPatch({ amount_awarded: '1200' }, update).value).toEqual({ amount_awarded: 1200 });
    expect(buildPatch({ amount_awarded: null }, update).value).toEqual({ amount_awarded: null });
    expect(buildPatch({ amount_awarded: -5 }, update).ok).toBe(false);
    expect(buildPatch({ amount_awarded: 'lots' }, update).ok).toBe(false);
  });

  it('trims text, clears empty optional text, and caps its length', () => {
    const update = fields('grant_application_update');
    expect(buildPatch({ notes: '  draft out  ' }, update).value).toEqual({ notes: 'draft out' });
    expect(buildPatch({ notes: '   ' }, update).value).toEqual({ notes: null });
    expect(buildPatch({ notes: 'x'.repeat(4001) }, update).ok).toBe(false);
    expect(buildPatch({ notes: 42 }, update).ok).toBe(false);
  });

  it('never lets a milestone lose its name', () => {
    expect(buildPatch({ title: '  ' }, MILESTONE_FIELDS).ok).toBe(false);
    expect(buildPatch({ title: null }, MILESTONE_FIELDS).ok).toBe(false);
  });

  it('accepts only the milestone statuses the table allows', () => {
    expect(buildPatch({ status: 'skipped' }, MILESTONE_FIELDS).value).toEqual({
      status: 'skipped',
    });
    expect(buildPatch({ status: 'archived' }, MILESTONE_FIELDS).ok).toBe(false);
  });

  it('leaves absent and undefined keys alone', () => {
    expect(buildPatch({ title: undefined }, MILESTONE_FIELDS)).toEqual({ ok: true, value: {} });
  });
});

describe('a new milestone', () => {
  it('cannot set its own status (it always starts pending)', () => {
    expect(NEW_MILESTONE_FIELDS.map((f) => f.key)).not.toContain('status');
    expect(
      buildPatch({ title: 'Board letter', status: 'done' }, NEW_MILESTONE_FIELDS).value,
    ).toEqual({ title: 'Board letter' });
  });
});

describe('recordId', () => {
  it('returns a trimmed id, or empty for anything else', () => {
    expect(recordId(` ${ID} `)).toBe(ID);
    expect(recordId('app-1')).toBe('');
    expect(recordId(7)).toBe('');
    expect(recordId(undefined)).toBe('');
  });
});
