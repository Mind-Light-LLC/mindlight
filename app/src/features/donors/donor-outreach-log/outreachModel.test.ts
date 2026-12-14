import { describe, expect, it } from 'vitest';
import type { OrgActivityRow } from '@api';
import {
  deriveApprovalItems,
  deriveActivityItems,
  mapStatus,
  statusLabel,
  COMMS_CAPABILITY_KEY,
} from './outreachModel';

/** A raw `phil_work_items` row as `listWorkItems` returns it. */
function workItem(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'wi-1',
    capability_key: COMMS_CAPABILITY_KEY,
    assistant_key: 'stewardship',
    title: 'stewardship send: stewardship send',
    entity_version: 3,
    created_at: '2026-07-09T12:00:00.000Z',
    draft_action: {
      actionName: 'stewardship-send',
      payload: { to: 'ada@example.org', subject: 'Thank you, Ada', body: 'Grateful.' },
    },
    ...overrides,
  };
}

function activityRow(overrides: Partial<OrgActivityRow> = {}): OrgActivityRow {
  return {
    id: 'gov-1',
    source: 'governance',
    occurredAt: '2026-07-09T10:00:00.000Z',
    actionName: 'work_item.executed',
    targetType: 'phil_work_items',
    targetId: 'wi-1',
    status: 'executed',
    capabilityKey: COMMS_CAPABILITY_KEY,
    actor: {
      profileId: 'p1',
      teamMemberId: null,
      fullName: 'Grace Hopper',
      avatarUrl: null,
      role: 'admin',
    },
    isAgent: false,
    ...overrides,
  };
}

describe('deriveApprovalitems', () => {
  it('keeps only comms sends and extracts recipient/subject/kind from the draft', () => {
    const items = deriveApprovalItems([
      workItem(),
      workItem({ id: 'wi-2', capability_key: 'grants.submission' }), // dropped
    ]);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      id: 'wi-1',
      kind: 'stewardship',
      kindLabel: 'Donor stewardship note',
      recipient: 'ada@example.org',
      subject: 'Thank you, Ada',
      entityVersion: 3,
    });
  });

  it('classifies letter sends and tolerates a missing draft payload', () => {
    const items = deriveApprovalItems([
      workItem({
        id: 'wi-3',
        assistant_key: 'letter',
        draft_action: { actionName: 'letter-send' },
      }),
    ]);
    expect(items[0].kind).toBe('letter');
    expect(items[0].kindLabel).toBe('Letter');
    // No payload on the draft: recipient/subject are honestly null, never faked.
    expect(items[0].recipient).toBeNull();
    expect(items[0].subject).toBeNull();
  });

  it('never emits an engagement metric field', () => {
    const [item] = deriveApprovalItems([workItem()]);
    const keys = Object.keys(item);
    expect(keys).not.toContain('openRate');
    expect(keys).not.toContain('opens');
    expect(keys).not.toContain('clicks');
  });
});

describe('status mapping', () => {
  it('maps recorded lifecycle statuses to honest labels', () => {
    expect(statusLabel('executed')).toBe('Sent');
    expect(statusLabel('pending_approval')).toBe('Awaiting approval');
    expect(statusLabel('rejected')).toBe('Rejected');
    expect(statusLabel('approved')).toBe('Approved');
    expect(mapStatus('executed')).toBe('sent');
    // Unknown status is surfaced verbatim (prettified), not invented.
    expect(statusLabel('queued_somehow')).toBe('Queued Somehow');
  });
});

describe('deriveActivityItems', () => {
  it('filters to comms rows and dedupes by work item, newest event winning', () => {
    const items = deriveActivityItems([
      activityRow({
        id: 'gov-2',
        occurredAt: '2026-07-09T11:00:00.000Z',
        actionName: 'work_item.approved',
      }),
      activityRow(), // older, same targetId wi-1
      activityRow({ id: 'gov-3', targetId: 'wi-9', capabilityKey: 'grants.submission' }), // dropped
    ]);
    expect(items).toHaveLength(1);
    expect(items[0].id).toBe('wi-1');
    expect(items[0].occurredAt).toBe('2026-07-09T11:00:00.000Z');
    expect(items[0].statusLabel).toBe('Sent');
  });

  it('produces items with no engagement fields', () => {
    const [item] = deriveActivityItems([activityRow()]);
    expect(Object.keys(item)).toEqual(
      expect.arrayContaining(['id', 'status', 'statusLabel', 'occurredAt', 'actorName', 'isAgent']),
    );
    expect(Object.keys(item)).not.toContain('openRate');
    expect(Object.keys(item)).not.toContain('opens');
  });
});

// ── Provenance ──────────────────────────────────────────────────────────────
// A draft whose author is invisible is the one people stop trusting. Until
// 2026-08-20 an automation-queued thank-you recorded nothing about the rule
// that made it: runDraftThankYou passed only recipient, subject and body.

const commsItem = (extra: Record<string, unknown>) => ({
  id: 'wi-1',
  capability_key: 'communications.send',
  title: 'stewardship send: Thank you',
  assistant_key: 'stewardship',
  draft_action: { actionName: 'stewardship-send', payload: { to: 'a@b.org' } },
  ...extra,
});

describe('deriveOrigin', () => {
  it('reads the rule name an automation recorded on itself', () => {
    const [item] = deriveApprovalItems([
      commsItem({ trace: { origin: { kind: 'automation', label: 'Lapsed donors' } } }),
    ]);
    expect(item.origin).toEqual({ kind: 'automation', label: 'Lapsed donors' });
  });

  it('falls back to the conversation when nothing named itself', () => {
    // No trace.origin, but the draft demonstrably came out of a Phil thread.
    const [item] = deriveApprovalItems([commsItem({ conversation_id: 'conv-9' })]);
    expect(item.origin).toEqual({ kind: 'chat', label: 'your chat' });
  });

  it('prefers the recorded origin over the conversation', () => {
    const [item] = deriveApprovalItems([
      commsItem({
        conversation_id: 'conv-9',
        trace: { origin: { kind: 'automation', label: 'First gift' } },
      }),
    ]);
    expect(item.origin?.kind).toBe('automation');
  });

  it('says NOTHING when nothing records it, rather than guessing', () => {
    // The case every draft written before this field lands in. A row labelled
    // "from an automation" on this evidence would be a fabrication.
    const [item] = deriveApprovalItems([commsItem({})]);
    expect(item.origin).toBeNull();
  });

  it('rejects a malformed or unknown origin kind rather than trusting it', () => {
    const [bad] = deriveApprovalItems([
      commsItem({ trace: { origin: { kind: 'wishful', label: 'Something' } } }),
    ]);
    expect(bad.origin).toBeNull();

    const [noLabel] = deriveApprovalItems([
      commsItem({ trace: { origin: { kind: 'automation' } } }),
    ]);
    expect(noLabel.origin).toBeNull();
  });
});
