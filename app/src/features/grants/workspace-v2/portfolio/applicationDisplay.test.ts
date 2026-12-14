import { describe, expect, it } from 'vitest';

import {
  applicationFunder,
  applicationTitle,
  formatDeadlineBadge,
  isAskedByText,
  looksLikeUrl,
  isUntrackedApplication,
  type EnrichedApplicationRow,
} from './applicationDisplay';

const base = {
  id: 'app-1',
  nonprofit_id: 'np-1',
  grant_opportunity_id: null,
  status: 'researching',
  notes: null,
  match_reasons: null,
} as EnrichedApplicationRow;

describe('applicationDisplay', () => {
  it('uses opportunity funder and title when linked', () => {
    const app: EnrichedApplicationRow = {
      ...base,
      grant_opportunity_id: 'go-1',
      grant_opportunity: { funder_name: 'NOAA', title: 'Marine research grant', deadline: null },
    };
    expect(applicationFunder(app)).toBe('NOAA');
    expect(applicationTitle(app)).toBe('Marine research grant');
    expect(isUntrackedApplication(app)).toBe(false);
  });

  it('marks applications without opportunity id as untracked', () => {
    expect(isUntrackedApplication(base)).toBe(true);
    expect(applicationFunder(base)).toBe('Funder not specified');
  });
});

describe('looksLikeUrl and application naming', () => {
  it('never uses a pasted link as the application name', () => {
    // These produced card titles like "grants.gov/opportunity/34981", which reads
    // as broken data rather than as a grant somebody is working on.
    for (const link of [
      'grants.gov/opportunity/34981',
      'https://cascade.example/apply',
      'www.rmpf.org/grantmaking',
    ]) {
      expect(looksLikeUrl(link)).toBe(true);
      const row = { notes: link } as EnrichedApplicationRow;
      expect(applicationFunder(row)).toBe('Funder not specified');
      expect(applicationTitle(row)).toBe('Untitled application');
    }
  });

  it('still uses a real funder name written into notes', () => {
    const row = { notes: 'Cascade Health Trust' } as EnrichedApplicationRow;
    expect(looksLikeUrl('Cascade Health Trust')).toBe(false);
    expect(applicationTitle(row)).toBe('Cascade Health Trust');
  });

  it('prefers the opportunity title over everything else', () => {
    const row = {
      notes: 'grants.gov/opportunity/34981',
      grant_opportunity: { title: 'Community Resilience Fund', funder_name: null, deadline: null },
    } as EnrichedApplicationRow;
    expect(applicationTitle(row)).toBe('Community Resilience Fund');
  });

  it('detects when an application was asked by text from creation_context', () => {
    expect(isAskedByText(base)).toBe(false);
    expect(
      isAskedByText({
        ...base,
        creation_context: { channel: 'imessage' },
      } as EnrichedApplicationRow),
    ).toBe(true);
    expect(
      isAskedByText({
        ...base,
        creation_context: { source: 'sms' },
      } as EnrichedApplicationRow),
    ).toBe(true);
    expect(
      isAskedByText({
        ...base,
        creation_context: { asked_by_text: true },
      } as EnrichedApplicationRow),
    ).toBe(true);
    expect(
      isAskedByText({
        ...base,
        creation_context: { channel: 'web' },
      } as EnrichedApplicationRow),
    ).toBe(false);
  });

  it('formats ISO deadline strings into a month/day badge', () => {
    expect(formatDeadlineBadge('2026-10-14')).toEqual({ month: 'OCT', day: '14' });
    expect(formatDeadlineBadge('2026-11-01T12:00:00Z')).toEqual({ month: 'NOV', day: '1' });
    expect(formatDeadlineBadge(null)).toBeNull();
  });
});
