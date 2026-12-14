import { DAY_ONE_OBJECTS, type DayOneState, type OrgRecordObject } from './types';

export type PhilFirstTurnRecord = {
  heading: string;
  lines: readonly string[];
  ask: string;
};

const LINE_BY_OBJECT: Record<OrgRecordObject['id'], Record<DayOneState, string>> = {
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

const GAP_ASK: Record<OrgRecordObject['id'], string> = {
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

/**
 * One ask: grant fit for a named confirmed program, else last-month spend when
 * books exist, else the first gap. Never a fabricated $0. Never "you have no
 * programs" on a 990 gap.
 */
export function pickFirstTurnAsk(
  objects: readonly OrgRecordObject[],
  namedProgram: string | null,
): string {
  const byId = new Map(objects.map((object) => [object.id, object]));
  const programs = byId.get('programs');
  const money = byId.get('money');
  const programName = namedProgram?.trim() ?? '';
  if (programs?.state === 'loaded' && programName.length > 0) {
    return grantFitAsk(programName);
  }
  if (money && money.state !== 'gap') return SPEND_ASK;
  for (const id of DAY_ONE_OBJECTS) {
    const object = byId.get(id);
    if (object?.state === 'gap') return GAP_ASK[id];
  }
  return SPEND_ASK;
}

/** Deterministic first Phil bubble. Same five objects Home paints. */
export function composePhilFirstTurn(args: {
  orgName: string | null | undefined;
  objects: readonly OrgRecordObject[];
  namedProgram: string | null;
}): PhilFirstTurnRecord {
  const heading = (args.orgName ?? '').trim() || 'Your record';
  const lines = DAY_ONE_OBJECTS.map((id) => {
    const object = args.objects.find((row) => row.id === id);
    const state: DayOneState = object?.state ?? 'gap';
    return LINE_BY_OBJECT[id][state];
  });
  return {
    heading,
    lines,
    ask: pickFirstTurnAsk(args.objects, args.namedProgram),
  };
}
