import { describe, it, expect } from 'vitest';
import {
  sanitizeToolOriginatedAssistantPayload,
  stripAssistantActionBypassFlags,
} from './assistantActionSanitize';

describe('assistantActionSanitize', () => {
  it('stripAssistantActionBypassFlags removes bypass keys', () => {
    const out = stripAssistantActionBypassFlags({
      name: 'X',
      skipApproval: true,
      executeImmediately: true,
    });
    expect(out).toEqual({ name: 'X' });
  });

  it('sanitizeToolOriginatedAssistantPayload drops invalid eventId', () => {
    const out = sanitizeToolOriginatedAssistantPayload('event-list-rsvps', {
      eventId: 'not-a-uuid',
    });
    expect(out).not.toHaveProperty('eventId');
  });

  it('sanitizeToolOriginatedAssistantPayload keeps valid UUID eventId', () => {
    const id = '550e8400-e29b-41d4-a716-446655440000';
    const out = sanitizeToolOriginatedAssistantPayload('event-list-rsvps', { eventId: id });
    expect(out.eventId).toBe(id);
  });

  it('sanitizeToolOriginatedAssistantPayload removes approvalAssigneeProfileId', () => {
    const id = '550e8400-e29b-41d4-a716-446655440000';
    const out = sanitizeToolOriginatedAssistantPayload('event-create', {
      name: 'X',
      approvalAssigneeProfileId: id,
    });
    expect(out).not.toHaveProperty('approvalAssigneeProfileId');
    expect(out.name).toBe('X');
  });

  it('sanitizeToolOriginatedAssistantPayload tightens program-create IDs', () => {
    const good = '550e8400-e29b-41d4-a716-446655440000';
    const out = sanitizeToolOriginatedAssistantPayload('program-create', {
      campaignId: 'bad',
      linkEventIds: ['nope', good],
    });
    expect(out).not.toHaveProperty('campaignId');
    expect(out.linkEventIds).toEqual([good]);
  });

  it('preserves active and draft status only on volunteer-opportunity-create and drops invalid status', () => {
    const activeOut = sanitizeToolOriginatedAssistantPayload('volunteer-opportunity-create', {
      title: 'Wednesday Food Drive',
      status: 'active',
      eventId: 'not-a-uuid',
    });
    expect(activeOut.status).toBe('active');
    expect(activeOut).not.toHaveProperty('eventId');

    const draftOut = sanitizeToolOriginatedAssistantPayload('volunteer-opportunity-create', {
      title: 'Wednesday Food Drive',
      status: 'draft',
    });
    expect(draftOut.status).toBe('draft');

    const invalidOut = sanitizeToolOriginatedAssistantPayload('volunteer-opportunity-create', {
      title: 'Wednesday Food Drive',
      status: 'archived',
    });
    expect(invalidOut).not.toHaveProperty('status');
  });
});
