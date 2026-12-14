import { beforeEach, describe, expect, it, vi } from 'vitest';

const invokeMock = vi.hoisted(() => vi.fn());

vi.mock('@api/client', () => ({
  default: {
    invoke: invokeMock,
  },
}));

import { phoneQuestionnairesApi } from './phoneQuestionnaires';

describe('phoneQuestionnairesApi', () => {
  beforeEach(() => {
    invokeMock.mockReset();
  });

  it('queries questionnaire status via the phil Edge function with default volunteers audience', async () => {
    invokeMock.mockResolvedValueOnce({
      data: {
        ok: true,
        canApprove: true,
        audience: 'volunteers',
        addressableCount: 14,
        skippedSuppressed: 1,
        forms: [],
        workItems: [],
      },
      error: null,
    });

    const res = await phoneQuestionnairesApi.getStatus('org-1');
    expect(invokeMock).toHaveBeenCalledWith('phil', {
      action: 'phone-questionnaire-status',
      nonprofitId: 'org-1',
      audience: 'volunteers',
    });
    expect(res.data?.addressableCount).toBe(14);
  });

  it('stages a cohort questionnaire dispatch and forwards prompt and audience', async () => {
    invokeMock.mockResolvedValueOnce({
      data: {
        ok: true,
        status: 200,
        workItemId: 'wi-1',
        formTitle: 'Volunteer Logistics',
        recipientCount: 9,
      },
      error: null,
    });

    const res = await phoneQuestionnairesApi.stageDispatch({
      nonprofitId: 'org-1',
      audience: 'participants',
      prompt: 'Ask shirt size and dietary restrictions',
    });
    expect(invokeMock).toHaveBeenCalledWith('phil', {
      action: 'phone-questionnaire-stage',
      nonprofitId: 'org-1',
      audience: 'participants',
      prompt: 'Ask shirt size and dietary restrictions',
    });
    expect(res.data?.workItemId).toBe('wi-1');
  });

  it('approves and sends Question 1 for a staged work item', async () => {
    invokeMock.mockResolvedValueOnce({
      data: {
        ok: true,
        status: 200,
        workItemId: 'wi-1',
        sentImessage: 7,
        sentSms: 2,
      },
      error: null,
    });

    const res = await phoneQuestionnairesApi.approveAndSend({
      nonprofitId: 'org-1',
      workItemId: 'wi-1',
    });
    expect(invokeMock).toHaveBeenCalledWith('phil', {
      action: 'phone-questionnaire-approve',
      nonprofitId: 'org-1',
      workItemId: 'wi-1',
    });
    expect(res.data?.sentImessage).toBe(7);
    expect(res.data?.sentSms).toBe(2);
  });
});
