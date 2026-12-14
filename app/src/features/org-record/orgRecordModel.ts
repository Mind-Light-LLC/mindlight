import {
  DAY_ONE_OBJECTS,
  type OrgRecordDeriveInput,
  type OrgRecordIdentityInput,
  type OrgRecordObject,
  type OrgRecordSourceKind,
  type DayOneState,
} from './types';

function trim(value: string | null | undefined): string {
  return typeof value === 'string' ? value.trim() : '';
}

function isUs(countryCode: string | null | undefined): boolean {
  return (countryCode ?? 'US').trim().toUpperCase() === 'US';
}

/**
 * Mirror of Edge `hasPublicListedPrograms` / `public990ListsPrograms`.
 * Kept local because src cannot import supabase/functions.
 */
export function public990ListsPrograms(identity: OrgRecordIdentityInput): boolean {
  if ((identity.taxForm990Url ?? '').trim().length > 0) return true;
  if ((identity.compliance990Url ?? '').trim().length > 0) return true;
  const pct = identity.programExpensePercent;
  if (typeof pct === 'number' && Number.isFinite(pct) && pct > 0) return true;
  return false;
}

/**
 * Identity source is inferred only when a US org carries filing fields that
 * mean a 990 (or equivalent extract) landed. Otherwise what they typed is
 * provided. Missing name or mission is a gap, not an empty string to recite.
 */
export function identitySource(identity: OrgRecordIdentityInput): OrgRecordSourceKind {
  const name = trim(identity.name);
  const mission = trim(identity.mission);
  if (!name || !mission) return 'gap';
  const hasFiling =
    isUs(identity.countryCode) &&
    Boolean(trim(identity.ein) || trim(identity.nteeCode) || trim(identity.irsSubsection));
  return hasFiling ? 'inferred' : 'provided';
}

function ctaFor(id: OrgRecordObject['id'], state: DayOneState): OrgRecordObject['ctaTarget'] {
  if (state !== 'gap') return null;
  if (id === 'identity') return 'memory';
  if (id === 'programs') return 'programs';
  if (id === 'money') return 'financials';
  if (id === 'grants') return 'grants';
  return 'files';
}

/**
 * Client projection of Edge `assessDayOneCoverage`. Same states, no snapshot:
 * Home already queried programs/grants via the Trail (queried=true after load).
 */
export function deriveOrgRecord(input: OrgRecordDeriveInput): OrgRecordObject[] {
  const identityKind = identitySource(input.identity);
  const identityState: DayOneState = identityKind === 'gap' ? 'gap' : 'loaded';

  const listed = public990ListsPrograms(input.identity);
  let programsState: DayOneState;
  let programsSource: OrgRecordSourceKind;
  if (input.programCount > 0) {
    programsState = 'loaded';
    programsSource = 'provided';
  } else if (listed) {
    programsState = 'gap';
    programsSource = 'gap';
  } else if (input.queried) {
    programsState = 'empty';
    programsSource = 'empty';
  } else {
    programsState = 'gap';
    programsSource = 'gap';
  }

  let moneyState: DayOneState;
  let moneySource: OrgRecordSourceKind;
  if (input.moneyConnected) {
    moneyState = 'empty';
    moneySource = 'connected';
  } else {
    moneyState = 'gap';
    moneySource = 'gap';
  }

  let grantsState: DayOneState;
  let grantsSource: OrgRecordSourceKind;
  if (input.grantCount > 0) {
    grantsState = 'loaded';
    grantsSource = 'provided';
  } else if (input.queried) {
    grantsState = 'empty';
    grantsSource = 'empty';
  } else {
    grantsState = 'gap';
    grantsSource = 'gap';
  }

  const knowledgeState: DayOneState = input.ownedFileCount > 0 ? 'loaded' : 'gap';
  const knowledgeSource: OrgRecordSourceKind = knowledgeState === 'loaded' ? 'provided' : 'gap';

  const states: Record<
    OrgRecordObject['id'],
    { state: DayOneState; sourceKind: OrgRecordSourceKind }
  > = {
    identity: { state: identityState, sourceKind: identityKind },
    programs: { state: programsState, sourceKind: programsSource },
    money: { state: moneyState, sourceKind: moneySource },
    grants: { state: grantsState, sourceKind: grantsSource },
    knowledge: { state: knowledgeState, sourceKind: knowledgeSource },
  };

  return DAY_ONE_OBJECTS.map((id) => ({
    id,
    state: states[id].state,
    sourceKind: states[id].sourceKind,
    ctaTarget: ctaFor(id, states[id].state),
  }));
}
