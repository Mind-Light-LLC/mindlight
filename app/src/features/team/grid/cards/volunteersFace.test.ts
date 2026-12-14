import { describe, expect, it } from 'vitest';
import { cardSize, type StencilView } from '@features/widgets';
import { teamPageFixture } from '../data/teamPageFixture';
import { volunteersDoorSummary, volunteersFigureModel } from './volunteersFace';

const wideView: StencilView = {
  size: cardSize(2, 1),
  sizeClass: 'wide',
  visibility: 'full',
};

describe('volunteersFace', () => {
  it('builds honest DR-006 door copy and figure model without fabricating zero counts', () => {
    const team = teamPageFixture().team;
    const summary = volunteersDoorSummary(team);
    expect(summary.headline).toBe('1 of 7 workspace seat');
    expect(summary.pill).toBe('Workspace access');

    const withVolunteer = volunteersFigureModel(team, wideView);
    expect(withVolunteer).toMatchObject({
      value: { display: '1', unit: 'of 7 workspace seat' },
      status: { label: 'Workspace access', tone: 'ok' },
      action: { label: 'Open Volunteers' },
    });

    const withoutVolunteer = volunteersFigureModel([], wideView);
    expect(withoutVolunteer.value).toEqual({ display: 'Roster and hours' });
    expect(withoutVolunteer.value.zero).toBeUndefined();
    expect(withoutVolunteer.value.display).not.toMatch(/\b0\b/);
    expect(withoutVolunteer.line).not.toMatch(/\b0\b/);
  });

  it('appends Totals only at summary visibility', () => {
    const model = volunteersFigureModel([], { ...wideView, visibility: 'summary' });
    expect(model.line).toContain('Totals only.');
    expect(model.value.display).toBe('Roster and hours');
  });
});
