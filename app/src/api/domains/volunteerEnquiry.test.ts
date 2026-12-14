import { beforeEach, describe, expect, it, vi } from 'vitest';

import { volunteerEnquiryApi } from './volunteerEnquiry';

const { invokeMock, queryMock } = vi.hoisted(() => ({ invokeMock: vi.fn(), queryMock: vi.fn() }));

vi.mock('@api/client', () => ({
  default: { invoke: invokeMock, query: queryMock },
}));

describe('volunteerEnquiryApi', () => {
  beforeEach(() => {
    invokeMock.mockReset();
    queryMock.mockReset();
    invokeMock.mockResolvedValue({ data: null, error: null });
  });

  it('submit is an invoke on the door with action submit, carrying the honeypot if any', async () => {
    await volunteerEnquiryApi.submit({
      nonprofitId: 'org-1',
      opportunityId: 'op-1',
      name: 'Sam',
      email: 'sam@example.org',
      note: 'Saturdays',
    });
    expect(invokeMock).toHaveBeenCalledWith('volunteer-enquiry', {
      action: 'submit',
      nonprofitId: 'org-1',
      opportunityId: 'op-1',
      name: 'Sam',
      email: 'sam@example.org',
      note: 'Saturdays',
    });
  });

  it('confirm and decline are invokes with the enquiry id; no table write exists here', async () => {
    await volunteerEnquiryApi.confirm({ nonprofitId: 'org-1', enquiryId: 'e-1', subject: 'Hi' });
    expect(invokeMock).toHaveBeenLastCalledWith('volunteer-enquiry', {
      action: 'confirm',
      nonprofitId: 'org-1',
      enquiryId: 'e-1',
      subject: 'Hi',
    });
    await volunteerEnquiryApi.decline({ nonprofitId: 'org-1', enquiryId: 'e-1', note: 'Full' });
    expect(invokeMock).toHaveBeenLastCalledWith('volunteer-enquiry', {
      action: 'decline',
      nonprofitId: 'org-1',
      enquiryId: 'e-1',
      note: 'Full',
    });
    expect(queryMock).not.toHaveBeenCalled();
  });

  it('list is a plain RLS read of the organization, live rows, newest first', async () => {
    queryMock.mockResolvedValue({ data: [], error: null });
    await volunteerEnquiryApi.list('org-1');
    expect(queryMock).toHaveBeenCalledWith('volunteer_enquiries', expect.any(Function));
    const chain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      is: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
    };
    const build = queryMock.mock.calls[0][1] as (q: typeof chain) => unknown;
    build(chain);
    expect(chain.select).toHaveBeenCalledWith('*');
    expect(chain.eq).toHaveBeenCalledWith('nonprofit_id', 'org-1');
    expect(chain.is).toHaveBeenCalledWith('deleted_at', null);
    expect(chain.order).toHaveBeenCalledWith('created_at', { ascending: false });
  });
});
