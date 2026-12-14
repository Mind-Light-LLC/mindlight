/**
 * Deterministic first Phil turn from day-one coverage.
 *
 * Home paints the same five objects. Phil's empty bubble restates them, then
 * one ask: grant fit for a named confirmed program, else last-month spend when
 * books exist, else the first gap. Never a fabricated $0. Never "you have no
 * programs" on a 990 gap.
 */

import {
  DAY_ONE_OBJECTS,
  type DayOneCoverage,
  type DayOneObject,
  type DayOneState,
} from './dayOneCoverage.ts';

export type FirstTurnRecord = {
  heading: string;
  lines: readonly string[];
  ask: string;
};

const LINE_BY_OBJECT: Record<DayOneObject, Record<DayOneState, string>> = {
  identity: {
    loaded: 'Identity: Name, EIN, and mission',
    empty: 'Identity: Not confirmed',
    gap: 'Identity: Not confirmed',
  },
  programs: {
    loaded: 'Programs: On file',
    empty: 'Programs: None confirmed',
    gap: 'Programs: Listed publicly, not confirmed',
  },
  money: {
    loaded: 'Money: Books connected',
    empty: 'Money: Books connected',
    gap: 'Money: Not connected',
  },
  grants: {
    loaded: 'Grants: On file',
    empty: 'Grants: None on file',
    gap: 'Grants: Not loaded',
  },
  knowledge: {
    loaded: 'Knowledge: Files you own',
    empty: 'Knowledge: No files yet',
    gap: 'Knowledge: No files yet',
  },
};

const GAP_ASK: Record<DayOneObject, string> = {
  identity: 'Confirm name, EIN, and mission.',
  programs: 'Confirm or correct the programs public filings listed.',
  money: 'Connect QuickBooks, or upload a statement.',
  grants: 'Add an award letter, or mark none open.',
  knowledge: 'Drop a mission, last grant, or budget.',
};

export function grantFitAsk(namedProgram: string): string {
  return `I can check grant fit for ${namedProgram}.`;
}

export const SPEND_ASK = 'I can recap last-month spend from the connected books.';

export function pickFirstTurnAsk(coverage: DayOneCoverage, namedProgram: string | null): string {
  const programName = namedProgram?.trim() ?? '';
  if (coverage.programs.state === 'loaded' && programName.length > 0) {
    return grantFitAsk(programName);
  }
  if (coverage.money.state !== 'gap') return SPEND_ASK;
  for (const id of DAY_ONE_OBJECTS) {
    if (coverage[id].state === 'gap') return GAP_ASK[id];
  }
  return SPEND_ASK;
}

export function composeFirstTurnRecord(args: {
  orgName: string | null | undefined;
  coverage: DayOneCoverage;
  namedProgram: string | null;
}): FirstTurnRecord {
  const heading = (args.orgName ?? '').trim() || 'Your record';
  const lines = DAY_ONE_OBJECTS.map((id) => LINE_BY_OBJECT[id][args.coverage[id].state]);
  return {
    heading,
    lines,
    ask: pickFirstTurnAsk(args.coverage, args.namedProgram),
  };
}
