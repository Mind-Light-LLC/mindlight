import { describe, expect, it } from 'vitest';
import { toChecklistItem, toConsent, toHousehold, toMember, toMessage } from './casesRows';
import { parseOne } from './roomRead';

const member = {
  id: 'm1',
  household_id: 'hh1',
  person_id: 'p1',
  relationship: 'spouse_partner',
  counts_toward_size: false,
  joined_on: '2026-11-14',
  left_on: null,
};

describe('casesRows parsers', () => {
  it('reads a member without the people embed as a hidden name', () => {
    expect(toMember(member)).toMatchObject({ displayName: null, countsTowardSize: false });
  });

  it('refuses unknown enum values and missing required fields', () => {
    expect(parseOne({ ...member, relationship: 'cousin' }, toMember)).toBeNull();
    expect(parseOne({ id: 'h', nonprofit_id: 'np', display_name: '' }, toHousehold)).toBeNull();
    expect(parseOne({ id: 'c', consent_kind: 'marketing' }, toConsent)).toBeNull();
    expect(parseOne({ id: 'i', status: 'blocked' }, toChecklistItem)).toBeNull();
  });

  it('keeps an empty message body but refuses a missing one', () => {
    const message = {
      id: 'msg',
      person_id: 'p1',
      household_id: null,
      direction: 'outbound',
      channel: 'web',
      sender_identity: 'agency',
      original_text: '',
      original_language: null,
      translated_text: null,
      translated_language: null,
      attachment_refs: [{ path: 'cases/a.pdf' }],
      delivery_status: 'queued',
      sent_by: 'u1',
      occurred_at: '2026-11-18T09:00:00Z',
    };
    expect(toMessage(message)).toMatchObject({
      originalText: '',
      attachmentRefs: [{ path: 'cases/a.pdf' }],
    });
    expect(parseOne({ ...message, original_text: null }, toMessage)).toBeNull();
    expect(parseOne({ ...message, attachment_refs: [3] }, toMessage)).toBeNull();
  });
});
