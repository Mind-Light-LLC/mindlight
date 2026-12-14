import { describe, expect, it } from 'vitest';
import { readAuditEvent, readAuditEvents, type AuditEventType } from './grantAuditEvents.types';

/**
 * The tolerant audit-event normalizer never throws and tolerates shape drift:
 * unknown event_type coerces to 'edit', a null actor is preserved (row kept),
 * malformed detail coerces to null, and a row without application_id or summary is
 * dropped. These tests pin each branch.
 */

function wellFormed(): Record<string, unknown> {
  return {
    id: 'e1',
    application_id: 'app1',
    event_type: 'ingestion',
    summary: 'Parsed NOFO and recorded 3 requirement(s).',
    actor_id: 'user-1',
    detail: { method: 'nofo_parse', requirement_count: 3 },
    order_index: 2,
    created_at: '2026-07-04T00:00:00.000Z',
  };
}

describe('readAuditEvent', () => {
  it('normalizes a well-formed row', () => {
    const row = readAuditEvent(wellFormed());
    expect(row).not.toBeNull();
    expect(row?.eventType).toBe('ingestion');
    expect(row?.applicationId).toBe('app1');
    expect(row?.actorId).toBe('user-1');
    expect(row?.detail).toEqual({ method: 'nofo_parse', requirement_count: 3 });
    expect(row?.orderIndex).toBe(2);
  });

  it('coerces an unknown event_type to edit', () => {
    const row = readAuditEvent({ ...wellFormed(), event_type: 'nonsense' });
    expect(row?.eventType).toBe('edit' satisfies AuditEventType);
  });

  it('preserves a null actor_id (row is NOT dropped)', () => {
    const row = readAuditEvent({ ...wellFormed(), actor_id: null });
    expect(row).not.toBeNull();
    expect(row?.actorId).toBeNull();
  });

  it('preserves an absent actor_id as null', () => {
    const raw = wellFormed();
    delete raw.actor_id;
    const row = readAuditEvent(raw);
    expect(row?.actorId).toBeNull();
  });

  it('coerces a malformed detail (string) to null', () => {
    expect(readAuditEvent({ ...wellFormed(), detail: 'oops' })?.detail).toBeNull();
  });

  it('coerces a malformed detail (array) to null', () => {
    expect(readAuditEvent({ ...wellFormed(), detail: [1, 2] })?.detail).toBeNull();
  });

  it('coerces a malformed detail (number) to null', () => {
    expect(readAuditEvent({ ...wellFormed(), detail: 42 })?.detail).toBeNull();
  });

  it('drops a row missing application_id', () => {
    const raw = wellFormed();
    delete raw.application_id;
    expect(readAuditEvent(raw)).toBeNull();
  });

  it('drops a row with an empty summary', () => {
    expect(readAuditEvent({ ...wellFormed(), summary: '   ' })).toBeNull();
  });

  it('coerces a non-finite order_index to 0', () => {
    expect(readAuditEvent({ ...wellFormed(), order_index: Number.NaN })?.orderIndex).toBe(0);
    expect(readAuditEvent({ ...wellFormed(), order_index: 'x' })?.orderIndex).toBe(0);
  });

  it('returns null for a non-object', () => {
    expect(readAuditEvent(null)).toBeNull();
    expect(readAuditEvent('nope')).toBeNull();
    expect(readAuditEvent([1])).toBeNull();
  });
});

describe('readAuditEvents', () => {
  it('returns [] for non-array input', () => {
    expect(readAuditEvents(null)).toEqual([]);
    expect(readAuditEvents({})).toEqual([]);
  });

  it('drops rejected rows and keeps valid ones', () => {
    const rows = readAuditEvents([
      wellFormed(),
      { application_id: 'app1' }, // no summary → dropped
      { ...wellFormed(), id: 'e2', actor_id: null },
    ]);
    expect(rows).toHaveLength(2);
    expect(rows[1].actorId).toBeNull();
  });
});
