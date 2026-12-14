import { beforeEach, describe, expect, it, vi } from 'vitest';
import { uploadWorkspaceFile } from '@api';
import { keepChatAttachment } from './fileIntake';

vi.mock('@api', () => ({ uploadWorkspaceFile: vi.fn() }));

const mocked = vi.mocked(uploadWorkspaceFile);
const pdf = (name: string) =>
  new File([new Uint8Array([1, 2, 3])], name, { type: 'application/pdf' });

describe('keepChatAttachment', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocked.mockResolvedValue({
      data: { id: 'wf-1', storagePath: 'p', publicUrl: 'u' },
      error: null,
    });
  });

  it('keeps an org copy through the shared contract, tagged to the chat door', async () => {
    const file = pdf('board-packet.pdf');
    const id = await keepChatAttachment({ nonprofitId: 'np-1', file, userId: 'u-1' });

    expect(id).toBe('wf-1');
    const [args] = mocked.mock.calls[0];
    expect(args.source).toBe('phil_chat');
    expect(args.uploadedBy).toBe('u-1');
    expect(args.nonprofitId).toBe('np-1');
  });

  it('never guesses a discipline from a chat attachment, however suggestive the name', async () => {
    // A filename is not evidence. The old code branched on exactly these words
    // and dropped the file entirely; the contract files it unfiled instead, and
    // the indexer says "currently unfiled" out loud.
    for (const name of [
      'FY26-NOFO-guidelines.pdf',
      'RFP-opportunity.pdf',
      'budget-finances.xlsx',
    ]) {
      mocked.mockClear();
      await keepChatAttachment({ nonprofitId: 'np-1', file: pdf(name), userId: 'u-1' });
      const [args] = mocked.mock.calls[0];
      expect(args.discipline ?? null).toBeNull();
      expect(args.folder ?? null).toBeNull();
    }
  });

  it('fails soft, because keeping the copy must never cost the user their answer', async () => {
    mocked.mockResolvedValue({ data: null, error: { message: 'storage down' } });
    await expect(
      keepChatAttachment({ nonprofitId: 'np-1', file: pdf('a.pdf') }),
    ).resolves.toBeNull();

    mocked.mockRejectedValue(new Error('network'));
    await expect(
      keepChatAttachment({ nonprofitId: 'np-1', file: pdf('a.pdf') }),
    ).resolves.toBeNull();
  });

  it('does nothing without an organization', async () => {
    expect(await keepChatAttachment({ nonprofitId: '', file: pdf('a.pdf') })).toBeNull();
    expect(mocked).not.toHaveBeenCalled();
  });
});
