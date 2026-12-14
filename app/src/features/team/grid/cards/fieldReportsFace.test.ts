import { describe, expect, it } from 'vitest';
import { cardSize, type StencilView } from '@features/widgets';
import { readOf } from '../data/teamPageData';
import { teamPageFixture } from '../data/teamPageFixture';
import {
  FIELD_REPORTS_EMPTY,
  FIELD_REPORTS_FAILED,
  fieldReportsActionsModel,
} from './fieldReportsFace';

const wideView: StencilView = {
  size: cardSize(2, 1),
  sizeClass: 'wide',
  visibility: 'full',
};

describe('fieldReportsFace', () => {
  it('maps pending proposals into ActionsModel rows in full visibility and hides details at summary', () => {
    const fixture = teamPageFixture();
    const full = fieldReportsActionsModel(
      fixture.fieldReports,
      fixture.reads.fieldReports,
      wideView,
    );
    expect(full).toEqual({
      total: 2,
      unit: 'reports to review',
      items: [
        {
          id: 'proposal-pantry',
          title: 'Distributed 18 pantry boxes',
          detail: 'Mateo Alvarez',
          status: { label: 'Needs review', tone: 'warn' },
        },
        {
          id: 'proposal-intake',
          title: 'Completed 4 intake check-ins',
          detail: 'Priya Nair',
          status: { label: 'Needs review', tone: 'warn' },
        },
      ],
      zeroLine: FIELD_REPORTS_EMPTY,
      action: { label: 'Review queue' },
    });

    const summary = fieldReportsActionsModel(fixture.fieldReports, fixture.reads.fieldReports, {
      ...wideView,
      visibility: 'summary',
    });
    expect(summary.total).toBe(2);
    expect(summary.items).toEqual([]);
  });

  it('handles confirmed zero, singular unit, and non-ready reads honestly', () => {
    const ready = readOf(false, null);
    const confirmedZero = fieldReportsActionsModel([], ready, wideView);
    expect(confirmedZero.total).toBe(0);
    expect(confirmedZero.zeroLine).toBe(FIELD_REPORTS_EMPTY);
    expect(confirmedZero.action).toBeUndefined();

    const one = teamPageFixture().fieldReports?.slice(0, 1) ?? [];
    expect(fieldReportsActionsModel(one, ready, wideView).unit).toBe('report to review');

    const failed = fieldReportsActionsModel(null, readOf(false, 'down'), wideView);
    expect(failed.zeroLine).toBe(FIELD_REPORTS_FAILED);
    expect(failed.items).toEqual([]);
  });
});
