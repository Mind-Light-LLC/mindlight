import { beforeEach, describe, expect, it } from 'vitest';
import { stagePhilOnboardingPrompt } from './createAccountStaging';

const TAB_KEY = 'mindlight_active_dashboard_tab';
const PROMPT_KEY = 'mindlight_phil_onboarding_prompt';

const input = {
  fullName: 'Jordan Rivera',
  nonprofitName: 'Rivertown Youth Collective',
  positionTitle: 'Executive Director',
  email: 'jordan@rivertownyouth.org',
};

describe('stagePhilOnboardingPrompt', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('lands a new organization on Phil so they can set up their workspace with Phil', () => {
    stagePhilOnboardingPrompt(input);
    expect(localStorage.getItem(TAB_KEY)).toBe('phil');
  });

  it('still stages the interview prompt, so nothing about it is lost', () => {
    stagePhilOnboardingPrompt(input);
    const staged = JSON.parse(localStorage.getItem(PROMPT_KEY) ?? '{}');
    expect(staged.prompt).toContain('Jordan Rivera');
    expect(staged.prompt).toContain('Rivertown Youth Collective');
    expect(staged.sourceContext).toEqual({ jobId: 'new_user_onboarding' });
  });
});
