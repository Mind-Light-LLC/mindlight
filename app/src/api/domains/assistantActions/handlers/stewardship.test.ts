import { describe, it, expect, vi, beforeEach } from 'vitest';

/**
 * The handler is the execute-time body of the governed `stewardship-send` work
 * item. Drafting/approval/audit is exercised by the assistantActions layer; these
 * tests assert input validation, the plain-text -> escaped-HTML conversion, the
 * emailApi.send invocation shape, and error surfacing.
 */

vi.mock('../../email', () => ({
  emailApi: { send: vi.fn(async () => ({ data: { id: 'e1' }, error: null })) },
}));
vi.mock('../../financials', () => ({
  financialsApi: {
    markDonationThanked: vi.fn(async () => ({ data: { id: 'gift-1' }, error: null })),
  },
}));

import { emailApi } from '../../email';
import { financialsApi } from '../../financials';
import { stewardshipHandlers } from './stewardship';

const send = stewardshipHandlers['stewardship-send'];
const sendMock = emailApi.send as unknown as ReturnType<typeof vi.fn>;
const markThankedMock = financialsApi.markDonationThanked as unknown as ReturnType<typeof vi.fn>;

describe('stewardship-send handler', () => {
  beforeEach(() => vi.clearAllMocks());

  it('rejects an invalid recipient without calling the mailer', async () => {
    const result = await send({ to: 'nope', subject: 'Thank you', body: 'Hello' }, 'np1');
    expect(result.success).toBe(false);
    expect(sendMock).not.toHaveBeenCalled();
  });

  it('rejects an empty subject or empty body', async () => {
    expect((await send({ to: 'a@b.org', subject: '', body: 'Hi' }, 'np1')).success).toBe(false);
    expect((await send({ to: 'a@b.org', subject: 'Thank you', body: '   ' }, 'np1')).success).toBe(
      false,
    );
    expect(sendMock).not.toHaveBeenCalled();
  });

  it('sends a valid note as escaped paragraph HTML via emailApi', async () => {
    const result = await send(
      { to: 'donor@org.org', subject: 'Thank you', body: 'Dear friend\n\nThank you <3' },
      'np1',
    );
    expect(result.success).toBe(true);
    expect(sendMock).toHaveBeenCalledWith({
      to: 'donor@org.org',
      subject: 'Thank you',
      html: '<p>Dear friend</p>\n<p>Thank you &lt;3</p>',
    });
    expect(markThankedMock).not.toHaveBeenCalled();
  });

  it('marks the linked gift thanked only after the approved email sends', async () => {
    const result = await send(
      {
        to: 'donor@org.org',
        subject: 'Thank you',
        body: 'Thank you for your gift.',
        donationId: 'gift-42',
      },
      'np1',
    );

    expect(result.success).toBe(true);
    expect(sendMock).toHaveBeenCalledTimes(1);
    expect(markThankedMock).toHaveBeenCalledWith('gift-42');
    expect(sendMock.mock.invocationCallOrder[0]).toBeLessThan(
      markThankedMock.mock.invocationCallOrder[0],
    );
  });

  it('reports a trail warning without retrying an email that already sent', async () => {
    markThankedMock.mockResolvedValueOnce({ data: null, error: new Error('trail unavailable') });
    const result = await send(
      {
        to: 'donor@org.org',
        subject: 'Thank you',
        body: 'Thank you for your gift.',
        donationId: 'gift-42',
      },
      'np1',
    );

    expect(result.success).toBe(true);
    expect(result.message).toContain('trail could not update');
    expect(sendMock).toHaveBeenCalledTimes(1);
  });

  it('treats a thrown trail update as a warning after a successful email', async () => {
    markThankedMock.mockRejectedValueOnce(new Error('trail offline'));
    const result = await send(
      {
        to: 'donor@org.org',
        subject: 'Thank you',
        body: 'Thank you for your gift.',
        donationId: 'gift-42',
      },
      'np1',
    );

    expect(result.success).toBe(true);
    expect(result.message).toContain('trail offline');
    expect(sendMock).toHaveBeenCalledTimes(1);
  });

  it('surfaces a send error returned as { error }', async () => {
    sendMock.mockResolvedValueOnce({ data: null, error: new Error('boom') });
    const result = await send({ to: 'a@b.org', subject: 'Hi', body: 'x' }, 'np1');
    expect(result.success).toBe(false);
    expect(result.message).toContain('boom');
  });

  it('surfaces a thrown send error', async () => {
    sendMock.mockRejectedValueOnce(new Error('net down'));
    const result = await send({ to: 'a@b.org', subject: 'Hi', body: 'x' }, 'np1');
    expect(result.success).toBe(false);
    expect(result.message).toContain('net down');
  });
});
