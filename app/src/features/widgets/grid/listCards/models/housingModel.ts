/**
 * Pure domain mappers for the Housing Placements workspace blueprint pack.
 * Turns live list/domain rows (or dev-preview sample rows extracted from the
 * blueprint) into `EvaluatedViewModel` structures for all 5 board cards.
 *
 * Production truth: when list rows or unbuilt schema fields (household search
 * stage, grant spent cents) are absent, mappers return the honest dashed
 * `cannotShow` state rather than inventing counts.
 */
import { viewerScopeAllows, type CardViewer } from '../../cardVisibility';
import { v8K, v8Usd } from '../../v8Parts';
import type { EvaluatedViewModel } from '../../viewEvaluator';
import type { V8Cell, V8PillSpec } from '../../viewFaceModel';
import type { BlueprintCardSpec, WorkspaceBlueprint } from '../blueprintTypes';

export const QUIET_LANDLORD_DAYS_THRESHOLD = 28;
export const NEXT_UP_MIN_DAYS = 21;
export const WARN_QUIET_DAYS_THRESHOLD = 35;
export const ON_PACE_TOLERANCE_PCT = 5;

export interface HousingSearchStage {
  readonly label: string;
  readonly count: number;
}

export interface PlacementsContractData {
  readonly done: number;
  readonly target: number;
  readonly elapsedPct: number;
}

export interface LandlordQuietRow {
  readonly id: string;
  readonly name: string;
  readonly daysQuiet: number;
  readonly openUnits: number;
}

export interface HousingGrantAward {
  readonly label: string;
  readonly spentCents: number;
  readonly awardCents: number;
}

export interface GrantsPayingData {
  readonly awards: readonly HousingGrantAward[];
  readonly closingNote?: string;
}

export interface HousingBoardData {
  readonly searchingStages?: readonly HousingSearchStage[] | null;
  readonly placements?: PlacementsContractData | null;
  readonly landlords?: readonly LandlordQuietRow[] | null;
  readonly landlordsNextUpCount?: number | null;
  readonly grants?: GrantsPayingData | null;
}

export interface HousingModelOptions {
  readonly mode?: 'production' | 'sample';
  readonly data?: HousingBoardData;
  readonly viewer?: CardViewer | null;
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const num = (v: unknown, fallback = 0): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;

export function formatCentsUsd(cents: number): string {
  return v8Usd(cents / 100);
}

export function centsToThousands(cents: number): number {
  return Math.round(cents / 100_000);
}

export function formatCentsCompactK(cents: number): string {
  return v8K(centsToThousands(cents));
}

/**
 * "Housing leads" maps to `directors_and_up` excluding compliance auditors,
 * so auditors and lower tiers keep seeing landlord names and open units
 * without phone action buttons.
 */
export function canViewLandlordPhones(viewer?: CardViewer | null): boolean {
  if (!viewer) return false;
  if (viewer.isAuditor) return false;
  if ((viewer.role ?? '').trim().toLowerCase() === 'auditor') return false;
  return viewerScopeAllows('directors_and_up', viewer);
}

function makeCannotShow(card: BlueprintCardSpec, message: string): EvaluatedViewModel {
  const primaryLabel = card.actions?.[0] ?? 'Create a list';
  const secondaryLabel = card.actions?.[1];
  return {
    empty: true,
    headlineValue: "Phil can't show this yet",
    headlineSub: message,
    groundedFooter: card.source.label,
    cardGroup: card.group,
    markModel: { mark: 'table', columns: [], rows: [] },
    cannotShow: {
      message,
      primary: { label: primaryLabel, actionId: `primary:${card.key}` },
      ...(secondaryLabel
        ? { secondary: { label: secondaryLabel, actionId: `secondary:${card.key}` } }
        : {}),
    },
  };
}

export function mapHouseholdsSearchingModel(
  card: BlueprintCardSpec,
  stages?: readonly HousingSearchStage[] | null,
): EvaluatedViewModel {
  if (!stages || stages.length === 0) {
    return makeCannotShow(
      card,
      'Households do not track housing search stages yet. Add a search stage list to see this funnel.',
    );
  }
  const firstCount = Math.max(1, stages[0]?.count ?? 0);
  const byLabel = (target: string) =>
    stages.find((s) => s.label.toLowerCase() === target.toLowerCase())?.count ?? 0;

  const referred = byLabel('Referred') || firstCount;
  const screened = byLabel('Screened');
  const docsReady = byLabel('Documents ready');
  const searching = byLabel('Searching');
  const touring = byLabel('Touring');
  const stuckOnDocs = Math.max(0, screened - docsReady);

  return {
    empty: false,
    headlineValue: `${searching} searching now`,
    headlineSub: `${referred} referred, not yet housed. ${touring} touring this week.`,
    headPill: { label: `${stuckOnDocs} stuck on documents`, tone: 'warn' },
    groundedFooter: card.source.label,
    cardGroup: card.group,
    markModel: {
      mark: 'funnel',
      stages: stages.map((stage) => {
        const pct = Math.round((stage.count / firstCount) * 100);
        return {
          label: stage.label,
          count: stage.count,
          amountLabel: `${pct}%`,
          pct,
        };
      }),
    },
  };
}

export function mapPlacementsContractModel(
  card: BlueprintCardSpec,
  data?: PlacementsContractData | null,
): EvaluatedViewModel {
  if (!data || data.target <= 0) {
    return makeCannotShow(
      card,
      'Connect your Placements list to track households housed against the county contract.',
    );
  }
  const months = Math.max(0, Math.min(12, (data.done / data.target) * 12));
  const housedPct = Math.round((data.done / data.target) * 100);
  const remaining = Math.max(0, data.target - data.done);
  const onPace = housedPct >= data.elapsedPct - ON_PACE_TOLERANCE_PCT;
  const verdict = onPace ? 'On pace' : 'Behind pace';
  const headPill: V8PillSpec = { label: verdict, tone: onPace ? 'ok' : 'warn' };
  const sentence = `${verdict}: ${housedPct}% housed with ${data.elapsedPct}% of the contract year gone. ${remaining} households to go.`;

  return {
    empty: false,
    headlineValue: String(data.done),
    headlineUnit: `of ${data.target} households housed`,
    headlineSub: '',
    headPill,
    groundedFooter: card.source.label,
    cardGroup: card.group,
    markModel: {
      mark: 'battery',
      months,
      monthlyBurnLabel: sentence,
      exact: true,
      label: `${data.done} of ${data.target} households housed`,
    },
  };
}

export function mapUnitInspectionsModel(card: BlueprintCardSpec): EvaluatedViewModel {
  const descRow = card.rows?.find((r) => r.kind === 'description');
  const message =
    (descRow ? str(descRow.text) : '') ||
    "You don't track unit inspections in Mind Light. Want a list for them?";
  return makeCannotShow(card, message);
}

export function mapLandlordsToCallModel(
  card: BlueprintCardSpec,
  rows?: readonly LandlordQuietRow[] | null,
  options?: { readonly viewer?: CardViewer | null; readonly nextUpCount?: number | null },
): EvaluatedViewModel {
  if (!rows) {
    return makeCannotShow(
      card,
      'Connect your Landlords list to see landlords who have gone quiet for a month.',
    );
  }
  const quiet = [...rows]
    .filter((r) => r.daysQuiet > QUIET_LANDLORD_DAYS_THRESHOLD)
    .sort((a, b) => b.daysQuiet - a.daysQuiet);
  const derivedNextUp = rows.filter(
    (r) => r.daysQuiet >= NEXT_UP_MIN_DAYS && r.daysQuiet <= QUIET_LANDLORD_DAYS_THRESHOLD,
  ).length;
  const nextUp = options?.nextUpCount ?? derivedNextUp;
  const openUnits = quiet.reduce((sum, r) => sum + r.openUnits, 0);
  const canCall = options?.viewer !== undefined ? canViewLandlordPhones(options.viewer) : true;

  const columns = canCall
    ? ['Landlord', 'Quiet for', 'Units open', 'Action']
    : ['Landlord', 'Quiet for', 'Units open'];

  return {
    empty: false,
    headlineValue: `${quiet.length} quiet for a month`,
    headlineSub: `Oldest first. ${openUnits} open units between them.`,
    headPill: {
      label: card.lockPill ?? 'Phone numbers: housing leads only',
      tone: 'quiet',
      icon: 'lock',
    },
    groundedFooter: card.source.label,
    cardGroup: card.group,
    markModel: {
      mark: 'table',
      columns,
      tpl: canCall ? 'minmax(0,1.6fr) auto auto auto' : 'minmax(0,1.6fr) auto auto',
      hideHead: canCall ? [3] : undefined,
      more: nextUp > 0 ? `Next up: ${nextUp} more landlords quiet for 3 to 4 weeks.` : undefined,
      rows: quiet.map((row) => {
        const quietCell: V8Cell =
          row.daysQuiet >= WARN_QUIET_DAYS_THRESHOLD
            ? { kind: 'warn', text: `${row.daysQuiet} days` }
            : `${row.daysQuiet} days`;
        const cells: V8Cell[] = [row.name, quietCell, `${row.openUnits} units`];
        if (canCall) {
          cells.push({
            kind: 'action',
            label: 'Call',
            actionId: `call:${row.id}`,
            ariaLabel: `Call ${row.name}`,
            icon: 'phone',
          });
        }
        return { id: row.id, cells };
      }),
    },
  };
}

export function mapGrantsPayingModel(
  card: BlueprintCardSpec,
  data?: GrantsPayingData | null,
): EvaluatedViewModel {
  if (!data || data.awards.length === 0) {
    return makeCannotShow(
      card,
      'Grant spend per placement is not tracked yet. Link spending to see spent versus left.',
    );
  }
  const totalSpentCents = data.awards.reduce((sum, a) => sum + a.spentCents, 0);
  const totalAwardCents = data.awards.reduce((sum, a) => sum + a.awardCents, 0);
  const totalLeftCents = Math.max(0, totalAwardCents - totalSpentCents);
  const usedPct = Math.round((totalSpentCents / Math.max(1, totalAwardCents)) * 100);
  const closingSuffix = data.closingNote ? ` ${data.closingNote}` : '';

  return {
    empty: false,
    headlineValue: formatCentsUsd(totalSpentCents),
    headlineUnit: `spent of ${formatCentsUsd(totalAwardCents)}`,
    headlineSub: `${usedPct}% of placement money used.${closingSuffix}`,
    groundedFooter: card.source.label,
    cardGroup: card.group,
    markModel: {
      mark: 'bars',
      bars: {
        cols: data.awards.map((award) => [
          centsToThousands(award.spentCents),
          centsToThousands(Math.max(0, award.awardCents - award.spentCents)),
        ]),
        slots: data.awards.length,
        ax: data.awards.map((award) => award.label),
        sub: data.awards.map(
          (award) =>
            `${formatCentsCompactK(award.spentCents)} of ${formatCentsCompactK(award.awardCents)}`,
        ),
        channels: ['Spent', 'Left to spend'],
      },
      legend: [
        { label: 'Spent', value: formatCentsCompactK(totalSpentCents), swatch: 'k0' },
        { label: 'Left to spend', value: formatCentsCompactK(totalLeftCents), swatch: 'k1' },
      ],
    },
  };
}

function extractSampleDataForCard(card: BlueprintCardSpec): HousingBoardData {
  const rows = card.rows ?? [];
  switch (card.key) {
    case 'households-searching':
      return {
        searchingStages: rows
          .filter((r) => r.kind === 'stage')
          .map((r) => ({ label: str(r.label), count: num(r.count) })),
      };
    case 'placements-vs-contract': {
      const gauge = rows.find((r) => r.kind === 'gauge');
      const pace = rows.find((r) => r.kind === 'pace');
      if (!gauge) return {};
      return {
        placements: {
          done: num(gauge.done),
          target: num(gauge.target),
          elapsedPct: pace ? num(pace.elapsedPct) : 58,
        },
      };
    }
    case 'landlords-to-call': {
      const landlords = rows
        .filter((r) => r.kind === 'row' && Array.isArray(r.cells))
        .map((r, idx): LandlordQuietRow => {
          const cells = r.cells as unknown[];
          const daysMatch = str(cells[1]).match(/(\d+)/);
          const unitsMatch = str(cells[2]).match(/(\d+)/);
          return {
            id: `landlord-${idx}`,
            name: str(cells[0]),
            daysQuiet: daysMatch ? Number(daysMatch[1]) : 0,
            openUnits: unitsMatch ? Number(unitsMatch[1]) : 0,
          };
        });
      const nextUpMatch = card.footnote?.match(/Next up:\s*(\d+)/);
      return {
        landlords,
        landlordsNextUpCount: nextUpMatch ? Number(nextUpMatch[1]) : 0,
      };
    }
    case 'grants-paying-for-placements': {
      const awards: HousingGrantAward[] = rows
        .filter((r) => r.kind === 'column')
        .map((r) => ({
          label: str(r.label),
          spentCents: num(r.spentK) * 100_000,
          awardCents: num(r.awardK) * 100_000,
        }));
      const subRow = rows.find((r) => r.kind === 'subline');
      const subText = subRow ? str(subRow.text) : '';
      const closingMatch = subText.match(/used\.\s*(.+)$/);
      return {
        grants: { awards, closingNote: closingMatch ? closingMatch[1] : undefined },
      };
    }
    default:
      return {};
  }
}

export function mapHousingCardModel(
  card: BlueprintCardSpec,
  _blueprint?: WorkspaceBlueprint,
  options?: HousingModelOptions,
): EvaluatedViewModel {
  const sampleData = options?.mode === 'sample' ? extractSampleDataForCard(card) : {};
  const data: HousingBoardData = { ...sampleData, ...options?.data };

  switch (card.key) {
    case 'households-searching':
      return mapHouseholdsSearchingModel(card, data.searchingStages);
    case 'placements-vs-contract':
      return mapPlacementsContractModel(card, data.placements);
    case 'unit-inspections':
      return mapUnitInspectionsModel(card);
    case 'landlords-to-call':
      return mapLandlordsToCallModel(card, data.landlords, {
        viewer: options?.viewer,
        nextUpCount: data.landlordsNextUpCount,
      });
    case 'grants-paying-for-placements':
      return mapGrantsPayingModel(card, data.grants);
    default:
      return makeCannotShow(card, `No model mapper is registered for ${card.title}.`);
  }
}
