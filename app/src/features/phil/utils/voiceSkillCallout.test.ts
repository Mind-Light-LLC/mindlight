import { describe, expect, it } from 'vitest';
import { canonicalizeSkillCallout } from './voiceSkillCallout';

const donorThankYou = { name: 'donor_thank_you', label: 'Donor Thank You' };
const grantDraft = { name: 'grant_draft', label: 'Grant Draft' };

describe('canonicalizeSkillCallout', () => {
  it('rewrites an exact normalized match to the canonical label', () => {
    const result = canonicalizeSkillCallout('run my donor thank-you skill', [
      donorThankYou,
      grantDraft,
    ]);
    expect(result.text).toBe('run my Donor Thank You skill');
    expect(result.matchedSkillName).toBe('donor_thank_you');
  });

  it('rewrites a high-similarity unique match', () => {
    const result = canonicalizeSkillCallout('start the donor thankyou flow', [
      donorThankYou,
      grantDraft,
    ]);
    expect(result.text).toBe('start the Donor Thank You flow');
    expect(result.matchedSkillName).toBe('donor_thank_you');
  });

  it('matches a spoken snake_case skill name against the name field', () => {
    const result = canonicalizeSkillCallout('run donor_thank_you now', [donorThankYou, grantDraft]);
    expect(result.text).toBe('run Donor Thank You now');
    expect(result.matchedSkillName).toBe('donor_thank_you');
  });

  it('normalizes case and punctuation before matching', () => {
    const result = canonicalizeSkillCallout('Run My DONOR THANK-YOU, please', [donorThankYou]);
    expect(result.matchedSkillName).toBe('donor_thank_you');
    expect(result.text).toContain('Donor Thank You');
  });

  it('leaves the transcript untouched when two candidates are near-tied', () => {
    const result = canonicalizeSkillCallout('run donor brief', [
      { name: 'donor_brief', label: 'Donor Brief' },
      { name: 'donor_briefs', label: 'Donor Briefs' },
    ]);
    expect(result.text).toBe('run donor brief');
    expect(result.matchedSkillName).toBeNull();
  });

  it('leaves a low-similarity transcript untouched', () => {
    const result = canonicalizeSkillCallout('schedule a board meeting for tuesday', [
      donorThankYou,
      grantDraft,
    ]);
    expect(result.text).toBe('schedule a board meeting for tuesday');
    expect(result.matchedSkillName).toBeNull();
  });

  it('leaves the transcript untouched with an empty skill list', () => {
    const result = canonicalizeSkillCallout('run my donor thank you skill', []);
    expect(result.text).toBe('run my donor thank you skill');
    expect(result.matchedSkillName).toBeNull();
  });

  it('leaves an empty transcript untouched', () => {
    const result = canonicalizeSkillCallout('   ', [donorThankYou]);
    expect(result.text).toBe('   ');
    expect(result.matchedSkillName).toBeNull();
  });
});
