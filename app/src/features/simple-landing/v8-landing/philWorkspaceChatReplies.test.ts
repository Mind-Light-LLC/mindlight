import { describe, expect, it } from 'vitest';
import { PHIL_QUICK_REPLIES_BY_ROLE, resolvePhilWorkspaceReply } from './philWorkspaceChatReplies';

describe('philWorkspaceChatReplies', () => {
  it('answers Donors & Volunteers questions about local nonprofits to volunteer for or donate to', () => {
    const vol = resolvePhilWorkspaceReply('donors_volunteers', 'Where can I volunteer?', {
      answer: '',
      citations: [],
    });
    expect(vol.answer).toContain('Oak Street Food Pantry');

    const donate = resolvePhilWorkspaceReply(
      'donors_volunteers',
      'Which nonprofits can I donate to?',
      { answer: '', citations: [] },
    );
    expect(donate.answer).toContain('501(c)(3)');
  });

  it('answers Beneficiaries questions about local benefits and how to sign up today', () => {
    const local = resolvePhilWorkspaceReply('beneficiaries', 'What food benefits are in my area?', {
      answer: '',
      citations: [],
    });
    expect(local.answer).toContain('Weekly Food Pantry');

    const signup = resolvePhilWorkspaceReply('beneficiaries', 'Can I sign up today?', {
      answer: '',
      citations: [],
    });
    expect(signup.answer).toContain('Apple Wallet pass');
    expect(PHIL_QUICK_REPLIES_BY_ROLE.beneficiaries.length).toBeGreaterThanOrEqual(3);
  });
});
