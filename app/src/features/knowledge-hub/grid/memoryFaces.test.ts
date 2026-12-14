import { describe, expect, it } from 'vitest';
import {
  isStale,
  plural,
  programsFace,
  programsFigureModel,
  shortDate,
  teamFace,
  teamFigureModel,
  whoChecklistModel,
  whoFace,
  yearlyFace,
  yearlyFigureModel,
} from './memoryFaces';

const NOW = new Date('2026-11-16T12:00:00Z');

describe('memoryFaces', () => {
  it('formats dates, staleness, and plurals cleanly', () => {
    expect(plural(1, 'person', 'people')).toBe('person');
    expect(plural(2, 'person', 'people')).toBe('people');
    expect(shortDate(null)).toBeNull();
    expect(shortDate('not-a-date')).toBeNull();
    expect(shortDate('2026-11-13T00:00:00Z')).toBe('Nov 13, 2026');
    expect(isStale(null, NOW)).toBe(false);
    expect(isStale('2026-01-01T00:00:00Z', NOW)).toBe(false);
    expect(isStale('2025-10-01T00:00:00Z', NOW)).toBe(true);
  });

  it('builds Who we are from mission or fallback fields and flags stale records', () => {
    expect(whoFace(null, NOW)).toBeNull();
    expect(whoFace({ name: 'Blank' }, NOW)).toBeNull();
    const taglineFallback = whoFace({ tagline: '  Arts for all  ', founded_year: 2018 }, NOW);
    expect(taglineFallback?.headline).toBe('Arts for all');
    expect(taglineFallback?.facts).toEqual([{ label: 'Founded', value: '2018' }]);
    expect(taglineFallback?.when).toBe('From your organization profile');
    expect(taglineFallback?.chip).toBeNull();

    const stale = whoFace(
      { description: 'Fallback prose', ein: '990202611', updated_at: '2025-01-01T00:00:00Z' },
      NOW,
    );
    expect(stale?.headline).toBe('Fallback prose');
    expect(stale?.chip).toBe('Not checked in over a year');
  });

  it('builds Yearly numbers from primary or fallback fields without inventing years', () => {
    expect(yearlyFace(null, NOW)).toBeNull();
    expect(yearlyFace({ fiscal_year: 2025 }, NOW)).toBeNull();

    const current = yearlyFace(
      {
        annual_revenue: 1500000,
        expenses: 1400000,
        people_served_annually: 850,
        fiscal_year: 2025,
        tax_form_990_url: 'https://example.org/990.pdf',
        updated_at: '2026-11-10T00:00:00Z',
      },
      NOW,
    );
    expect(current).toEqual({
      figures: [
        { label: 'Revenue', value: '$1,500,000' },
        { label: 'Expenses', value: '$1,400,000' },
        { label: 'People served', value: '850' },
      ],
      year: '2025',
      when: 'Fiscal year 2025 · from Form 990 · updated Nov 10, 2026',
      chip: null,
    });

    const older = yearlyFace({ revenue: 90000, fiscal_year: 2023 }, NOW);
    expect(older?.chip).toBe('Latest year on record is 2023');
    expect(older?.when).toBe('Fiscal year 2023 · from your organization profile');
  });

  it('summarizes Programs and Team rosters', () => {
    expect(programsFace([])).toBeNull();
    expect(
      programsFace([
        { name: 'Youth Lab', status: 'ACTIVE', updatedAt: null },
        { name: 'Archive', status: 'ended', updatedAt: null },
      ]),
    ).toEqual({
      running: 1,
      names: ['Youth Lab'],
      ended: 1,
      when: 'From Programs',
    });

    expect(teamFace([])).toBeNull();
    expect(teamFace([{ role: 'board', status: 'inactive' }])).toBeNull();
    expect(
      teamFace([
        { role: 'board', profiles: { full_name: 'Maya Lin' } },
        { role: 'staff', full_name: 'Leo Kim' },
      ]),
    ).toEqual({
      board: 1,
      staff: 1,
      volunteers: 0,
      boardNames: ['Maya Lin'],
      when: 'From Team · 2 people on the roster',
    });
  });

  it('builds stencil models for Who, Yearly, Programs, and Team with summary privacy', () => {
    expect(whoChecklistModel(null, NOW, { visibility: 'full' })).toMatchObject({
      done: 0,
      total: 0,
      items: [],
    });

    const fullWho = whoChecklistModel(
      {
        mission_statement: 'Youth arts in San Pedro.',
        ein: '990202611',
        updated_at: '2025-01-01T00:00:00Z',
      },
      NOW,
      { visibility: 'full' },
    );
    expect(fullWho.done).toBe(2);
    expect(fullWho.total).toBe(5);
    expect(fullWho.items[0]).toMatchObject({ id: 'mission', state: 'done' });
    expect(fullWho.items.find((item) => item.id === 'founded')).toMatchObject({
      state: 'todo',
      detail: 'Missing',
      status: { label: 'Not checked in over a year', tone: 'warn' },
    });

    const summaryWho = whoChecklistModel(
      { mission_statement: 'Youth arts in San Pedro.', ein: '990202611' },
      NOW,
      { visibility: 'summary' },
    );
    expect(summaryWho).toMatchObject({ done: 2, total: 5, items: [] });

    expect(yearlyFigureModel(null, NOW)).toMatchObject({ value: { display: '$0', zero: true } });
    expect(
      yearlyFigureModel(
        {
          annual_revenue: 1_500_000,
          annual_expenses: 1_400_000,
          people_served_annually: 850,
          fiscal_year: 2022,
        },
        NOW,
      ),
    ).toEqual({
      value: { display: '$1,500,000', unit: 'revenue', zero: false },
      status: { label: 'Latest year on record is 2022', tone: 'warn' },
      line: 'Expenses $1,400,000 · People served 850',
    });

    const programs = [
      { name: 'Harbor Stage', status: 'active', updatedAt: null },
      { name: 'Archive Lab', status: 'ended', updatedAt: null },
    ];
    expect(programsFigureModel([], { visibility: 'full' })).toMatchObject({
      value: { display: '0', unit: 'running', zero: true },
    });
    expect(programsFigureModel(programs, { visibility: 'full' })).toEqual({
      value: { display: '1', unit: 'running', zero: false },
      status: { label: '1 ended, kept', tone: 'ok' },
      line: 'Harbor Stage',
    });
    expect(programsFigureModel(programs, { visibility: 'summary' }).line).not.toContain(
      'Harbor Stage',
    );

    expect(teamFigureModel([])).toMatchObject({
      value: { display: '0', unit: 'board', zero: true },
    });
    expect(
      teamFigureModel([
        { role: 'board', full_name: 'Maya Lin' },
        { role: 'staff', full_name: 'Leo Kim' },
        { role: 'volunteer', full_name: 'Kai Ono' },
      ]),
    ).toEqual({
      value: { display: '1', unit: 'board', zero: false },
      line: '1 staff · 1 volunteer',
    });
  });
});
