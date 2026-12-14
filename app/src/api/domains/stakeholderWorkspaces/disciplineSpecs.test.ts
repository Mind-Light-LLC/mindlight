import { describe, expect, it } from 'vitest';
import {
  CROSS_DISCIPLINE_SYNC_RULES,
  DISCIPLINE_AUTHORITY_LABELS,
  DISCIPLINE_MOBILE_ACTIONS,
  DISCIPLINE_PALETTE_SPECS,
  RELAY_DESTINATION_OPTIONS,
  resolveDisciplineCssVars,
  resolveRoomDisciplineCssVars,
} from './disciplineSpecs';
import { WORKSPACE_STAKEHOLDER_KINDS } from './types';

describe('disciplineSpecs', () => {
  it('maps all six disciplines to exact canonical hex colors and DR-001 Morning/Evening vars', () => {
    expect(DISCIPLINE_PALETTE_SPECS.nonprofit.specHex).toBe('#ebc969');
    expect(DISCIPLINE_PALETTE_SPECS.board.specHex).toBe('#6ee7b7');
    expect(DISCIPLINE_PALETTE_SPECS.foundation.specHex).toBe('#c084fc');
    expect(DISCIPLINE_PALETTE_SPECS.corporate.specHex).toBe('#fb923c');
    expect(DISCIPLINE_PALETTE_SPECS.donor.specHex).toBe('#7dd3fc');
    expect(DISCIPLINE_PALETTE_SPECS.beneficiary.specHex).toBe('#5eead4');

    for (const kind of WORKSPACE_STAKEHOLDER_KINDS) {
      const morning = resolveDisciplineCssVars(kind, 'morning');
      const evening = resolveDisciplineCssVars(kind, 'evening');
      expect(morning['--v8-accent']).toBe(DISCIPLINE_PALETTE_SPECS[kind].morningInk);
      expect(evening['--v8-accent']).toBe(DISCIPLINE_PALETTE_SPECS[kind].specHex);
    }
  });

  it('defines all 22 mobile actions across the six disciplines and 5 connected-record sync rules without em dashes', () => {
    const allMobile = WORKSPACE_STAKEHOLDER_KINDS.flatMap((k) => DISCIPLINE_MOBILE_ACTIONS[k]);
    expect(allMobile.length).toBe(22);
    for (const action of allMobile) {
      expect(DISCIPLINE_AUTHORITY_LABELS[action.authority]).toBeDefined();
      expect(`${action.title}${action.promptExample}`).not.toMatch(/\u2014/);
    }
    expect(CROSS_DISCIPLINE_SYNC_RULES.length).toBe(5);
    expect(RELAY_DESTINATION_OPTIONS.length).toBe(7);
  });

  it('resolves per-room accents such as Committees (packets) in orange while preserving discipline identity', () => {
    const committeesMorning = resolveRoomDisciplineCssVars('board', 'packets', 'morning');
    const committeesEvening = resolveRoomDisciplineCssVars('board', 'packets', 'evening');
    expect(committeesMorning['--v8-accent']).toBe('#c2410c');
    expect(committeesEvening['--v8-accent']).toBe('#fb923c');
    expect(committeesMorning['--ml-discipline-spec-hex']).toBe('#6ee7b7');

    const boardHome = resolveRoomDisciplineCssVars('board', 'home', 'morning');
    expect(boardHome['--v8-accent']).toBe('#047857');
  });
});
