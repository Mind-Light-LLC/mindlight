import { describe, expect, it } from 'vitest';
import { inferPhilPromptIntentBucket } from './philUserIntentHeuristic';

describe('inferPhilPromptIntentBucket', () => {
  it('classifies questions', () => {
    expect(inferPhilPromptIntentBucket('What is our runway?')).toBe('question');
    expect(inferPhilPromptIntentBucket('how does this work')).toBe('question');
  });

  it('classifies navigation', () => {
    expect(inferPhilPromptIntentBucket('Open the grants tab')).toBe('nav_tab');
    expect(inferPhilPromptIntentBucket('Go to programs')).toBe('nav_tab');
  });

  it('classifies build intents', () => {
    expect(inferPhilPromptIntentBucket('Draft a campaign outline')).toBe('build');
    expect(inferPhilPromptIntentBucket('Create a program')).toBe('build');
  });

  it('defaults to other', () => {
    expect(inferPhilPromptIntentBucket('Thanks!')).toBe('other');
  });
});
