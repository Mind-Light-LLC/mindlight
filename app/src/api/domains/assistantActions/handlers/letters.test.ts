import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../email', () => ({
  emailApi: { send: vi.fn(async () => ({ data: { id: 'e1' }, error: null })) },
}));

import { emailApi } from '../../email';
import { letterHandlers } from './letters';

const send = letterHandlers['letter-send'];
const sendMock = emailApi.send as unknown as ReturnType<typeof vi.fn>;

describe('letter-send handler', () => {
  beforeEach(() => vi.clearAllMocks());

  it('rejects an invalid recipient without calling the mailer', async () => {
    const result = await send({ to: 'nope', subject: 'Hi', html: '<p>x</p>' }, 'np1');
    expect(result.success).toBe(false);
    expect(sendMock).not.toHaveBeenCalled();
  });

  it('rejects an empty subject or empty body', async () => {
    expect((await send({ to: 'a@b.org', subject: '', html: '<p>x</p>' }, 'np1')).success).toBe(
      false,
    );
    expect((await send({ to: 'a@b.org', subject: 'Hi', html: '   ' }, 'np1')).success).toBe(false);
    expect(sendMock).not.toHaveBeenCalled();
  });

  it('sends a valid letter via emailApi (raw path)', async () => {
    const result = await send(
      { to: 'donor@org.org', subject: 'Thank you', html: '<p>Dear friend</p>' },
      'np1',
    );
    expect(result.success).toBe(true);
    expect(sendMock).toHaveBeenCalledWith({
      to: 'donor@org.org',
      subject: 'Thank you',
      html: '<p>Dear friend</p>',
    });
  });

  it('surfaces a send error returned as { error }', async () => {
    sendMock.mockResolvedValueOnce({ data: null, error: new Error('boom') });
    const result = await send({ to: 'a@b.org', subject: 'Hi', html: '<p>x</p>' }, 'np1');
    expect(result.success).toBe(false);
    expect(result.message).toContain('boom');
  });

  it('surfaces a thrown send error', async () => {
    sendMock.mockRejectedValueOnce(new Error('net down'));
    const result = await send({ to: 'a@b.org', subject: 'Hi', html: '<p>x</p>' }, 'np1');
    expect(result.success).toBe(false);
    expect(result.message).toContain('net down');
  });
});
