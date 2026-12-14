import { describe, it, expect } from 'vitest';
import {
  parseSystemEvent,
  parseEntityChip,
  parseEntityChips,
  buildSystemEventMeta,
  SYSTEM_EVENT_PRESENTATION,
  type TeamSystemEvent,
} from './teamSystemEvents';

describe('teamSystemEvents', () => {
  it('parses a valid system event with an entity', () => {
    const event = parseSystemEvent({
      kind: 'donation_received',
      title: 'New $5,000 gift from a repeat donor',
      entity: { kind: 'donation', id: 'd1', label: '$5,000 gift', href: '/donors' },
    });
    expect(event).not.toBeNull();
    expect(event?.kind).toBe('donation_received');
    expect(event?.entity?.kind).toBe('donation');
  });

  it('rejects unknown event kinds and empty titles', () => {
    expect(parseSystemEvent({ kind: 'not_a_kind', title: 'x' })).toBeNull();
    expect(parseSystemEvent({ kind: 'task_completed', title: '   ' })).toBeNull();
    expect(parseSystemEvent(null)).toBeNull();
    expect(parseSystemEvent('string')).toBeNull();
  });

  it('drops an invalid entity but keeps the event', () => {
    const event = parseSystemEvent({
      kind: 'grant_deadline',
      title: 'Weingart report due in 7 days',
      entity: { kind: 'bogus', label: 'x' },
    });
    expect(event).not.toBeNull();
    expect(event?.entity).toBeUndefined();
  });

  it('parses and filters entity chip arrays', () => {
    const chips = parseEntityChips([
      { kind: 'grant', label: 'Weingart', status: 'Due Fri' },
      { kind: 'bogus', label: 'nope' },
      { label: 'missing kind' },
      'garbage',
    ]);
    expect(chips).toHaveLength(1);
    expect(chips[0].kind).toBe('grant');
    expect(chips[0].status).toBe('Due Fri');
  });

  it('parseEntityChip requires a kind and a non-empty label', () => {
    expect(parseEntityChip({ kind: 'grant', label: '' })).toBeNull();
    expect(parseEntityChip({ kind: 'grant' })).toBeNull();
    expect(parseEntityChip({ label: 'no kind' })).toBeNull();
  });

  it('builds meta and has presentation for every event kind', () => {
    const event: TeamSystemEvent = { kind: 'phil_action', title: 'Phil drafted a thank-you' };
    expect(buildSystemEventMeta(event)).toEqual({ system: event });
    // Every declared event kind must have presentation metadata.
    for (const parsed of [
      'donation_received',
      'grant_deadline',
      'grant_submitted',
      'grant_awarded',
      'task_assigned',
      'task_completed',
      'event_rsvp',
      'campaign_milestone',
      'member_joined',
      'phil_action',
    ] as const) {
      expect(SYSTEM_EVENT_PRESENTATION[parsed]).toBeDefined();
      expect(SYSTEM_EVENT_PRESENTATION[parsed].tone).toBeTruthy();
    }
  });
});
