import { describe, expect, it } from 'vitest';
import {
  confirmActionsModel,
  houseRulesFigureModel,
  sanitizeRoutingRuleText,
} from './governanceFaces';
import { CONFIRM_EMPTY_MESSAGE, HOUSE_RULES_EMPTY_MESSAGE } from './governanceModel';

describe('governanceFaces', () => {
  it('sanitizes raw snake_case and kebab-case capability keys in routing rule copy', () => {
    expect(
      sanitizeRoutingRuleText(
        '"Before handling grant_reports, route to Ana Ruiz for final sign-off."',
        'grant_reports',
      ),
    ).toBe('"Before handling grant reports, route to Ana Ruiz for final sign-off."');

    expect(sanitizeRoutingRuleText('"Before handling donor-outreach, route to Sam Lee."')).toBe(
      '"Before handling donor outreach, route to Sam Lee."',
    );
  });

  it('builds confirmActionsModel for empty, full, and summary visibility', () => {
    expect(confirmActionsModel([], { visibility: 'full' })).toEqual({
      total: 0,
      unit: 'to confirm',
      items: [],
      zeroLine: CONFIRM_EMPTY_MESSAGE,
    });

    const candidates = [
      { id: 'c-1', content: '  Board meets monthly.  ' },
      { id: 'c-2', content: 'Annual gala is in October.' },
    ];
    expect(confirmActionsModel(candidates, { visibility: 'full' })).toEqual({
      total: 2,
      unit: 'to confirm',
      items: [
        { id: 'c-1', title: 'Board meets monthly.' },
        { id: 'c-2', title: 'Annual gala is in October.' },
      ],
      zeroLine: CONFIRM_EMPTY_MESSAGE,
    });

    expect(confirmActionsModel(candidates, { visibility: 'summary' })).toEqual({
      total: 2,
      unit: 'to confirm',
      items: [],
      zeroLine: CONFIRM_EMPTY_MESSAGE,
    });
  });

  it('builds houseRulesFigureModel with plain-language sanitization and summary withholding', () => {
    expect(houseRulesFigureModel([], [], { visibility: 'full' })).toEqual({
      value: { display: '0', unit: 'rules on record', zero: true },
      line: HOUSE_RULES_EMPTY_MESSAGE,
    });

    const working = [{ id: 'w-1', content: 'Say neighbors, not clients.' }];
    const routing = [
      {
        key: 'grant_reports',
        text: '"Before handling grant_reports, route to Ana Ruiz for final sign-off."',
      },
    ];

    expect(houseRulesFigureModel(working, routing, { visibility: 'full' })).toEqual({
      value: { display: '2', unit: 'rules on record', zero: false },
      line: 'Say neighbors, not clients.',
    });

    expect(houseRulesFigureModel([], routing, { visibility: 'full' })).toEqual({
      value: { display: '1', unit: 'rule on record', zero: false },
      line: '"Before handling grant reports, route to Ana Ruiz for final sign-off."',
    });

    expect(houseRulesFigureModel(working, routing, { visibility: 'summary' })).toEqual({
      value: { display: '2', unit: 'rules on record', zero: false },
      line: 'Totals only.',
    });
  });
});
