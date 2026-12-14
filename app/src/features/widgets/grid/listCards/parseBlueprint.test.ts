import { describe, expect, it } from 'vitest';
import { BlueprintParseError, parseBlueprint, safeParseBlueprint } from './parseBlueprint';

function validRawBlueprint(): Record<string, unknown> {
  return {
    id: 'housing-placements',
    org: {
      name: 'Bayside Housing Collective',
      city: 'Oakland, CA',
      category: 'Housing and shelter',
    },
    workspace: {
      name: 'Housing Placements',
      subtitle: 'Referral to signed lease, with the landlords and grants behind each move.',
      intro: '**38 of 60 households** housed this contract year.',
      iconId: 'housing',
      colorId: 'cyan',
      phil_placeholder: 'Ask about placements, landlords, or funding',
    },
    lists: [
      {
        key: 'landlords',
        label: 'Landlords',
        importedFrom: 'Landlords.xlsx',
        rowCount: 214,
        fields: [
          {
            key: 'name',
            label: 'Landlord',
            kind: 'text',
            sensitivity: 'everyone',
            lockLabel: null,
          },
          {
            key: 'phone',
            label: 'Phone',
            kind: 'phone',
            sensitivity: 'leads_only',
            lockLabel: 'Phone numbers: housing leads only',
          },
        ],
      },
    ],
    cards: [
      {
        key: 'households-searching',
        title: 'Households searching',
        group: 'programs',
        hasSummaryFace: true,
        grid: { cols: 2, rows: 2 },
        face: 'funnel',
        source: {
          kind: 'existing',
          dataset: 'cases_caseload',
          listKey: null,
          label: 'From Case Management, 62 households',
        },
        headline: '23 searching now',
        rows: [{ kind: 'stage', label: 'Referred', count: 62, pct: 100 }],
        lockPill: null,
        actions: [],
        footnote: null,
        outcome: 'card',
      },
    ],
  };
}

describe('parseBlueprint', () => {
  it('accepts a valid blueprint with optional fields', () => {
    const bp = parseBlueprint(validRawBlueprint());
    expect(bp.id).toBe('housing-placements');
    expect(bp.workspace.iconId).toBe('housing');
    expect(bp.workspace.colorId).toBe('cyan');
    expect(bp.cards).toHaveLength(1);
    expect(bp.cards[0]?.key).toBe('households-searching');
  });

  it('rejects an unknown face', () => {
    const raw = validRawBlueprint();
    (raw.cards as Record<string, unknown>[])[0].face = 'pie';
    expect(() => parseBlueprint(raw)).toThrow(BlueprintParseError);
  });

  it('rejects an unknown list field kind', () => {
    const raw = validRawBlueprint();
    ((raw.lists as Record<string, unknown>[])[0].fields as Record<string, unknown>[])[0].kind =
      'blob';
    expect(() => parseBlueprint(raw)).toThrow(/kind/);
  });

  it('rejects an unknown sensitivity', () => {
    const raw = validRawBlueprint();
    (
      (raw.lists as Record<string, unknown>[])[0].fields as Record<string, unknown>[]
    )[0].sensitivity = 'secret_vip';
    expect(() => parseBlueprint(raw)).toThrow(/sensitivity/);
  });

  it('rejects an iconId not in WORKSPACE_ICON_OPTIONS', () => {
    const raw = validRawBlueprint();
    (raw.workspace as Record<string, unknown>).iconId = 'spaceship';
    expect(() => parseBlueprint(raw)).toThrow(/iconId/);
  });

  it('rejects a colorId not in WORKSPACE_COLOR_OPTIONS', () => {
    const raw = validRawBlueprint();
    (raw.workspace as Record<string, unknown>).colorId = 'neon-pink';
    expect(() => parseBlueprint(raw)).toThrow(/colorId/);
  });

  it('rejects card keys failing CARD_KEY_PATTERN', () => {
    const raw = validRawBlueprint();
    (raw.cards as Record<string, unknown>[])[0].key = 'Bad_Key!';
    expect(() => parseBlueprint(raw)).toThrow(/CARD_KEY_PATTERN/);
  });

  it('rejects duplicate card keys', () => {
    const raw = validRawBlueprint();
    const first = (raw.cards as Record<string, unknown>[])[0];
    raw.cards = [first, { ...first }];
    expect(() => parseBlueprint(raw)).toThrow(/duplicate card key/);
  });

  it('rejects grid spans outside 1..4 cols by 1..3 rows', () => {
    const tooWide = validRawBlueprint();
    (tooWide.cards as Record<string, unknown>[])[0].grid = { cols: 5, rows: 1 };
    expect(() => parseBlueprint(tooWide)).toThrow(/grid/);

    const tooTall = validRawBlueprint();
    (tooTall.cards as Record<string, unknown>[])[0].grid = { cols: 2, rows: 4 };
    expect(() => parseBlueprint(tooTall)).toThrow(/grid/);

    const zeroCols = validRawBlueprint();
    (zeroCols.cards as Record<string, unknown>[])[0].grid = { cols: 0, rows: 1 };
    expect(() => parseBlueprint(zeroCols)).toThrow(/grid/);
  });

  it('returns ok/error results from safeParseBlueprint', () => {
    expect(safeParseBlueprint(validRawBlueprint()).ok).toBe(true);
    const bad = safeParseBlueprint({ id: '' });
    expect(bad.ok).toBe(false);
  });

  it('defaults omitted card.group to programs, omitted hasSummaryFace to true, and normalizes null source.label', () => {
    const raw = validRawBlueprint();
    const card = (raw.cards as Record<string, unknown>[])[0]!;
    delete card.group;
    delete card.hasSummaryFace;
    (card.source as Record<string, unknown>).label = null;

    const bp = parseBlueprint(raw);
    expect(bp.cards[0]?.group).toBe('programs');
    expect(bp.cards[0]?.hasSummaryFace).toBe(true);
    expect(bp.cards[0]?.source.label).toBe('');
  });

  it('still rejects unknown group, non-boolean hasSummaryFace, and non-string source.label', () => {
    const badGroup = validRawBlueprint();
    (badGroup.cards as Record<string, unknown>[])[0]!.group = 'unknown-group';
    expect(() => parseBlueprint(badGroup)).toThrow(/group/);

    const badSummary = validRawBlueprint();
    (badSummary.cards as Record<string, unknown>[])[0]!.hasSummaryFace = 'yes';
    expect(() => parseBlueprint(badSummary)).toThrow(/hasSummaryFace/);

    const badLabel = validRawBlueprint();
    ((badLabel.cards as Record<string, unknown>[])[0]!.source as Record<string, unknown>).label =
      42;
    expect(() => parseBlueprint(badLabel)).toThrow(/label/);
  });
});
