import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@api/client', () => ({
  default: {
    invoke: vi.fn(),
    update: vi.fn(),
  },
}));

import api from '@api/client';
import { grantKbApi } from './grant-kb';

const mockedApi = api as unknown as {
  invoke: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
};

describe('grantKbApi supersede', () => {
  beforeEach(() => vi.clearAllMocks());

  it('markNotCurrent writes superseded_at and abandoned by default', async () => {
    mockedApi.update.mockResolvedValueOnce({ data: { id: 'kb-1' }, error: null });
    await grantKbApi.markNotCurrent('kb-1');
    expect(mockedApi.update).toHaveBeenCalledWith(
      'nonprofit_knowledge_base',
      'kb-1',
      expect.objectContaining({
        supersede_kind: 'abandoned',
        superseded_at: expect.any(String),
      }),
    );
  });

  it('restoreCurrent clears both columns', async () => {
    mockedApi.update.mockResolvedValueOnce({ data: { id: 'kb-1' }, error: null });
    await grantKbApi.restoreCurrent('kb-1');
    expect(mockedApi.update).toHaveBeenCalledWith('nonprofit_knowledge_base', 'kb-1', {
      superseded_at: null,
      supersede_kind: null,
    });
  });
});
