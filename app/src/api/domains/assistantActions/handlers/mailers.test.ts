import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

/**
 * The handler is the execute-time body of the governed `mailer-send` work item:
 * the bulk donor mailer, run only after a human approves it.
 *
 * The case these tests exist for is HELD-IS-NOT-SENT. `send-email` runs every
 * commercial recipient through the consent guard, and a held recipient returns
 * HTTP 200 with `error: null` and a populated `held[]`. A tally that reads only
 * `error` therefore reports a mailer that reached nobody as fully delivered,
 * and returns `success: true`, which seals the work item against a retry. With
 * `UNSUBSCRIBE_TOKEN_SECRET` unset every commercial recipient is held, so that
 * is the 100% case, not the edge case.
 */

vi.mock('../../email', () => ({
  emailApi: { send: vi.fn(async () => ({ data: { id: 'e1' }, error: null })) },
}));

import { emailApi } from '../../email';
import { mailerHandlers, classifySendResponse, MAILER_MAX_RECIPIENTS } from './mailers';

const send = mailerHandlers['mailer-send'];
const sendMock = emailApi.send as unknown as ReturnType<typeof vi.fn>;

/** A 200 response for a recipient the consent guard held. */
const heldResponse = (reason: string) => ({
  data: { sent: [], held: [{ recipient: 'x@org.org', code: 'denied_no_consent', reason }] },
  error: null,
});
const sentResponse = { data: { sent: [{ id: 'e1' }], held: [] }, error: null };

const messagesFor = (emails: string[]) =>
  emails.map((to, i) => ({ to, name: `Donor ${i}`, subject: 'An update', body: 'Hello there' }));

/**
 * The handler spaces sends by 3.4s to stay under the caller rate limit, so a
 * multi-recipient run is driven with fake timers rather than waited out.
 */
async function runMailer(payload: Record<string, unknown>) {
  const promise = send(payload, 'np1');
  await vi.runAllTimersAsync();
  return promise;
}

describe('classifySendResponse', () => {
  it('reads an Error envelope as failed', () => {
    expect(classifySendResponse({ data: null, error: new Error('smtp down') })).toEqual({
      kind: 'failed',
      error: 'smtp down',
    });
  });

  it('reads a non-Error error value as failed', () => {
    expect(classifySendResponse({ data: null, error: 'rate limited' })).toEqual({
      kind: 'failed',
      error: 'rate limited',
    });
  });

  it('reads a 200 with a non-empty held[] as HELD, not sent, and carries the reason', () => {
    const out = classifySendResponse(heldResponse('This donor unsubscribed on 1 August.'));
    expect(out.kind).toBe('held');
    expect(out).toMatchObject({ reason: 'This donor unsubscribed on 1 August.' });
  });

  it('falls back to a plain reason when the guard supplied none', () => {
    const out = classifySendResponse({ data: { held: [{ recipient: 'a@b.org' }] }, error: null });
    expect(out.kind).toBe('held');
    expect((out as { reason: string }).reason.length).toBeGreaterThan(0);
  });

  it('reads a clean 200 as sent', () => {
    expect(classifySendResponse(sentResponse)).toEqual({ kind: 'sent' });
  });

  it('reads a body with no held key at all as sent', () => {
    expect(classifySendResponse({ data: { id: 'e1' }, error: null })).toEqual({ kind: 'sent' });
    expect(classifySendResponse({ data: null, error: null })).toEqual({ kind: 'sent' });
  });
});

describe('mailer-send handler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it('rejects a draft with an invalid recipient without mailing anyone', async () => {
    const result = await runMailer({ messages: messagesFor(['good@org.org', 'nope']) });
    expect(result.success).toBe(false);
    expect(sendMock).not.toHaveBeenCalled();
  });

  it('rejects an empty audience', async () => {
    expect((await runMailer({ messages: [] })).success).toBe(false);
    expect(sendMock).not.toHaveBeenCalled();
  });

  it('refuses an audience over the cap rather than sending part of it', async () => {
    const tooMany = messagesFor(
      Array.from({ length: MAILER_MAX_RECIPIENTS + 1 }, (_, i) => `d${i}@org.org`),
    );
    const result = await runMailer({ messages: tooMany });
    expect(result.success).toBe(false);
    expect(result.message).toContain(String(MAILER_MAX_RECIPIENTS));
    expect(sendMock).not.toHaveBeenCalled();
  });

  // Without this the consent guard is never constructed edge-side, so the whole
  // audience is mailed with no opt-out check and an empty compliance footer.
  it('names the organization on every send, so the consent guard actually runs', async () => {
    sendMock.mockResolvedValue(sentResponse);
    await runMailer({ messages: messagesFor(['a@org.org', 'b@org.org']) });
    expect(sendMock).toHaveBeenCalledTimes(2);
    for (const call of sendMock.mock.calls) {
      expect(call[0]).toMatchObject({ nonprofitId: 'np1' });
    }
  });

  it('sends every recipient and reports the real count', async () => {
    sendMock.mockResolvedValue(sentResponse);
    const result = await runMailer({
      messages: messagesFor(['a@org.org', 'b@org.org']),
      audienceLabel: 'Lapsed donors',
    });
    expect(sendMock).toHaveBeenCalledTimes(2);
    expect(result.success).toBe(true);
    expect(result.data).toMatchObject({ sent: 2, total: 2, held: [], failed: [] });
    expect(result.message).toContain('Sent 2 donor notes to Lapsed donors');
  });

  // The T079 regression: every recipient held, HTTP 200 throughout.
  it('does NOT count held recipients as sent when the guard holds all of them', async () => {
    sendMock.mockResolvedValue(heldResponse('No consent is on file for this donor.'));
    const result = await runMailer({
      messages: messagesFor(['a@org.org', 'b@org.org', 'c@org.org']),
      audienceLabel: 'Lapsed donors',
    });
    expect(result.data).toMatchObject({ sent: 0, total: 3 });
    expect((result.data as { held: unknown[] }).held).toHaveLength(3);
    expect(result.message).not.toContain('Sent 3');
    expect(result.message).toContain('No notes were sent');
    expect(result.message).toContain('No consent is on file for this donor.');
  });

  it('leaves an all-held mailer re-runnable, because nobody received anything', async () => {
    sendMock.mockResolvedValue(heldResponse('No consent is on file for this donor.'));
    const result = await runMailer({ messages: messagesFor(['a@org.org']) });
    // success:false is what keeps the work item runnable again once consent or
    // the unsubscribe secret is fixed. A true here would seal it forever.
    expect(result.success).toBe(false);
  });

  it('counts a mixed run honestly and names held and failed separately', async () => {
    sendMock
      .mockResolvedValueOnce(sentResponse)
      .mockResolvedValueOnce(heldResponse('This donor unsubscribed.'))
      .mockResolvedValueOnce({ data: null, error: new Error('mailbox full') });
    const result = await runMailer({
      messages: messagesFor(['a@org.org', 'b@org.org', 'c@org.org']),
    });
    expect(result.data).toMatchObject({ sent: 1, total: 3 });
    expect((result.data as { held: { to: string }[] }).held).toEqual([
      { to: 'b@org.org', reason: 'This donor unsubscribed.' },
    ]);
    expect((result.data as { failed: { to: string }[] }).failed).toEqual([
      { to: 'c@org.org', error: 'mailbox full' },
    ]);
    // Something did reach a donor, so the item must not be re-runnable.
    expect(result.success).toBe(true);
    expect(result.message).toContain('Sent 1 of 3');
    expect(result.message).toContain('This donor unsubscribed.');
    expect(result.message).toContain('c@org.org');
  });

  it('reports a wholly failed run as re-runnable', async () => {
    sendMock.mockResolvedValue({ data: null, error: new Error('smtp down') });
    const result = await runMailer({ messages: messagesFor(['a@org.org', 'b@org.org']) });
    expect(result.success).toBe(false);
    expect(result.data).toMatchObject({ sent: 0 });
    expect(result.message).toContain('smtp down');
  });

  it('treats a thrown send as a failure for that recipient only', async () => {
    sendMock.mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce(sentResponse);
    const result = await runMailer({ messages: messagesFor(['a@org.org', 'b@org.org']) });
    expect(result.data).toMatchObject({ sent: 1 });
    expect((result.data as { failed: { to: string }[] }).failed).toEqual([
      { to: 'a@org.org', error: 'network' },
    ]);
  });
});
