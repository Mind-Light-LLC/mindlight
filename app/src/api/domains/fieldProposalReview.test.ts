import { beforeEach, describe, expect, it, vi } from 'vitest';

const invokeMock = vi.hoisted(() => vi.fn());

vi.mock('@api/client', () => ({
  default: {
    invoke: invokeMock,
  },
}));

import { fieldProposalReviewApi } from './fieldProposalReview';

describe('fieldProposalReviewApi', () => {
  beforeEach(() => {
    invokeMock.mockReset();
  });

  it('lists, stages, accepts, and rejects field and photo proposals via field-proposal-review', async () => {
    invokeMock.mockResolvedValue({ data: { ok: true }, error: null });

    await fieldProposalReviewApi.listPending('org-1');
    expect(invokeMock).toHaveBeenCalledWith('field-proposal-review', {
      action: 'list_pending',
      nonprofitId: 'org-1',
    });

    await fieldProposalReviewApi.stagePhoto({
      nonprofitId: 'org-1',
      storagePath: 'org-1/photo.jpg',
      mediaType: 'image/jpeg',
      modeHint: 'inventory_movement',
    });
    expect(invokeMock).toHaveBeenCalledWith('field-proposal-review', {
      action: 'stage_photo',
      nonprofitId: 'org-1',
      storagePath: 'org-1/photo.jpg',
      mediaType: 'image/jpeg',
      modeHint: 'inventory_movement',
    });

    await fieldProposalReviewApi.accept({
      nonprofitId: 'org-1',
      proposalId: 'prop-1',
      metricName: 'Produce crates',
      metricAchieved: 24,
      direction: 'inbound',
    });
    expect(invokeMock).toHaveBeenCalledWith('field-proposal-review', {
      action: 'accept',
      nonprofitId: 'org-1',
      proposalId: 'prop-1',
      metricName: 'Produce crates',
      metricAchieved: 24,
      direction: 'inbound',
    });

    await fieldProposalReviewApi.reject({
      nonprofitId: 'org-1',
      proposalId: 'prop-1',
      note: 'Blurry photo',
    });
    expect(invokeMock).toHaveBeenCalledWith('field-proposal-review', {
      action: 'reject',
      nonprofitId: 'org-1',
      proposalId: 'prop-1',
      note: 'Blurry photo',
    });
  });
});
