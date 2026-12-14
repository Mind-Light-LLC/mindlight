import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  streamChat: vi.fn(),
  textTurn: vi.fn(),
}));

vi.mock('@api/domains/intelligence/philChatNdjsonStream', () => ({
  fetchPhilChatNdjsonStream: mocks.streamChat,
}));

vi.mock('@api', () => ({
  intelligenceApi: { philTextTurn: mocks.textTurn },
}));

import {
  buildGroundedMailerTemplate,
  buildMailerSidePortalPayload,
  draftMailerWithPhil,
} from './mailerDraftHelper';

describe('mailerDraftHelper', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('builds merge-field templates per audience bucket and constructs segment_mailer payloads', () => {
    const recipients = [
      { id: 'r1', name: 'Ada Lovelace', email: 'ada@example.org', totalGiven: 400, giftCount: 2 },
    ];

    const welcomeTpl = buildGroundedMailerTemplate(
      { type: 'bucket', bucket: 'newDonors' },
      recipients,
    );
    expect(welcomeTpl.subject).toContain('{{first_name}}');
    expect(welcomeTpl.body).toContain('{{last_gift_date}}');

    const lapsingTpl = buildGroundedMailerTemplate(
      { type: 'bucket', bucket: 'lapsing' },
      recipients,
    );
    expect(lapsingTpl.subject).toContain('Thinking of you');

    const payload = buildMailerSidePortalPayload({
      audience: { type: 'all' },
      recipients,
      subject: '',
      body: '',
    });
    expect(payload.kind).toBe('segment_mailer');
    expect(payload.audienceLabel).toBe('All donors');
    expect(payload.recipients).toEqual([
      { name: 'Ada Lovelace', email: 'ada@example.org', donorId: 'r1' },
    ]);
    expect(payload.autoStream).toBe(true);
  });

  it('streams mailer drafts via Phil and falls back cleanly when offline', async () => {
    const deltas: string[] = [];
    mocks.streamChat.mockImplementation(
      async (_params: unknown, opts: { onModelDelta?: (delta: string) => void }) => {
        opts.onModelDelta?.('Dear {{first_name}}, ');
        return {
          status: 'completed',
          message: {
            text: 'Subject: Warm thanks, {{first_name}}\n\nDear {{first_name}}, thank you for {{lifetime_total}}.',
          },
        };
      },
    );

    const streamed = await draftMailerWithPhil({
      nonprofitId: 'np-1',
      audience: { type: 'bucket', bucket: 'thankYous' },
      recipients: [{ id: 'r1', name: 'Ada', email: 'ada@example.org', totalGiven: 100 }],
      onDelta: (partial) => deltas.push(partial),
    });

    expect(deltas).toEqual(['Dear {{first_name}}, ']);
    expect(streamed.subject).toBe('Warm thanks, {{first_name}}');
    expect(streamed.body).toBe('Dear {{first_name}}, thank you for {{lifetime_total}}.');

    mocks.streamChat.mockRejectedValue(new Error('Offline'));
    mocks.textTurn.mockRejectedValue(new Error('Offline'));

    const fallback = await draftMailerWithPhil({
      nonprofitId: 'np-1',
      audience: { type: 'bucket', bucket: 'thankYous' },
      recipients: [{ id: 'r1', name: 'Ada', email: 'ada@example.org', totalGiven: 100 }],
    });
    expect(fallback.subject).toBe('Thank you, {{first_name}}');
    expect(fallback.body).toContain('{{lifetime_total}}');
  });
});
