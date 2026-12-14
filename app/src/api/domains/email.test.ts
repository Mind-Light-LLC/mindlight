import { describe, it, expect, vi, beforeEach } from 'vitest';
import { emailApi } from './email';

vi.mock('../client', () => ({
  default: {
    invoke: vi.fn(),
  },
}));

import originalApi from '@api/client';
const api = vi.mocked(originalApi);

describe('emailApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.invoke.mockResolvedValue({ data: {}, error: null });
  });

  it('send invokes send-email with raw params and no client-set from', async () => {
    await emailApi.send({ to: 'a@b.com', subject: 'Hi', html: '<p>Hello</p>' });
    expect(api.invoke).toHaveBeenCalledWith('send-email', {
      to: 'a@b.com',
      subject: 'Hi',
      html: '<p>Hello</p>',
    });
  });

  it('sendClaimApproval names the template and passes typed props', async () => {
    await emailApi.sendClaimApproval('john@test.com', 'John', 'Helping Hands');
    expect(api.invoke).toHaveBeenCalledWith('send-email', {
      to: 'john@test.com',
      template: 'claim-approval',
      props: { claimantName: 'John', organizationName: 'Helping Hands' },
    });
  });

  it('sendClaimRejection passes the reason in props', async () => {
    await emailApi.sendClaimRejection('jane@test.com', 'Jane', 'Test Org', 'Missing EIN');
    expect(api.invoke).toHaveBeenCalledWith('send-email', {
      to: 'jane@test.com',
      template: 'claim-rejection',
      props: { claimantName: 'Jane', organizationName: 'Test Org', reason: 'Missing EIN' },
    });
  });

  it('sendWelcomeEmail names the welcome template', async () => {
    await emailApi.sendWelcomeEmail('new@test.com', 'Sam');
    expect(api.invoke).toHaveBeenCalledWith('send-email', {
      to: 'new@test.com',
      template: 'welcome',
      props: { name: 'Sam' },
    });
  });

  it('sendOnboardingComplete passes name and organization', async () => {
    await emailApi.sendOnboardingComplete('ed@test.com', 'Pat', 'Helping Hands');
    expect(api.invoke).toHaveBeenCalledWith('send-email', {
      to: 'ed@test.com',
      template: 'onboarding-complete',
      props: { name: 'Pat', organizationName: 'Helping Hands' },
    });
  });

  it('sendTeamInvite passes invite props', async () => {
    await emailApi.sendTeamInvite(
      'invitee@test.com',
      'Helping Hands',
      'https://mindlight.studio/invite/abc',
      'program_director',
      'Alex',
    );
    expect(api.invoke).toHaveBeenCalledWith('send-email', {
      to: 'invitee@test.com',
      template: 'team-invite',
      props: {
        nonprofitName: 'Helping Hands',
        inviteUrl: 'https://mindlight.studio/invite/abc',
        role: 'program_director',
        inviterName: 'Alex',
      },
    });
  });

  it('sendContactInquiry routes to the internal inbox with the contact-form template', async () => {
    await emailApi.sendContactInquiry({
      name: 'Jordan',
      email: 'jordan@example.org',
      organization: 'Helping Hands',
      subject: 'Question',
      message: 'Hello there',
    });
    expect(api.invoke).toHaveBeenCalledWith('send-email', {
      to: 'contact@mindlight.studio',
      template: 'contact-form',
      props: {
        name: 'Jordan',
        email: 'jordan@example.org',
        organization: 'Helping Hands',
        subject: 'Question',
        message: 'Hello there',
      },
    });
  });
});
