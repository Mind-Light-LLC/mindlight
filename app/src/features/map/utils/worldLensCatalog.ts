/**
 * The six lenses the map offers, as the left panel names them and the legend
 * cites them. The order is the order the panel lists them, after Off.
 *
 * Mirrors the Edge catalog (`world-model/registry/worldLens/indicatorCatalog.ts`)
 * so a receipt line here resolves to the row Phil cites. "Without a home" is
 * bound to no source on purpose. "Adults who cannot read" is the World Bank
 * literacy rate turned around (100 minus the published share) and the legend
 * says so beside the series code.
 */

export type WorldLensCode =
  | 'poverty'
  | 'homelessness'
  | 'children_out_of_school'
  | 'girls_finishing_primary'
  | 'adult_literacy'
  | 'births_per_woman';

export type WorldLensUnit = 'percent' | 'per_woman';

export type WorldLensOption = {
  code: WorldLensCode;
  /** The panel label. */
  label: string;
  /** The publisher, or null when nobody publishes it globally. */
  sourceLabel: string | null;
  seriesCode: string | null;
  sourceUrl: string | null;
  unit: WorldLensUnit;
  /** One sentence for the legend. */
  definition: string;
  /** The ramp darkens as the problem grows; a lens where higher is better is reversed. */
  higherIsBetter: boolean;
  /** Display 100 minus the published share. Only the literacy lens does this. */
  invertPercent: boolean;
};

const WB = (code: string) => `https://data.worldbank.org/indicator/${code}`;

export const WORLD_LENS_OPTIONS: readonly WorldLensOption[] = Object.freeze([
  {
    code: 'poverty',
    label: 'Living in poverty',
    sourceLabel: 'World Bank PIP',
    seriesCode: 'SI.POV.DDAY',
    sourceUrl: 'https://pip.worldbank.org/',
    unit: 'percent',
    definition: 'Share of people living on less than the international poverty line.',
    higherIsBetter: false,
    invertPercent: false,
  },
  {
    code: 'homelessness',
    label: 'Without a home',
    sourceLabel: null,
    seriesCode: null,
    sourceUrl: null,
    unit: 'percent',
    definition: 'No global source publishes a comparable count; national definitions differ.',
    higherIsBetter: false,
    invertPercent: false,
  },
  {
    code: 'children_out_of_school',
    label: 'Children out of school',
    sourceLabel: 'UNICEF',
    seriesCode: 'ED_ROFST_L1',
    sourceUrl: 'https://data.unicef.org/topic/education/overview/',
    unit: 'percent',
    definition: 'Share of primary school age children not enrolled in school.',
    higherIsBetter: false,
    invertPercent: false,
  },
  {
    code: 'girls_finishing_primary',
    label: 'Girls finishing primary school',
    sourceLabel: 'World Bank',
    seriesCode: 'SE.PRM.CMPT.FE.ZS',
    sourceUrl: WB('SE.PRM.CMPT.FE.ZS'),
    unit: 'percent',
    definition: 'Primary completion rate, female, as a share of the relevant age group.',
    higherIsBetter: true,
    invertPercent: false,
  },
  {
    code: 'adult_literacy',
    label: 'Adults who cannot read',
    sourceLabel: 'World Bank',
    seriesCode: 'SE.ADT.LITR.ZS',
    sourceUrl: WB('SE.ADT.LITR.ZS'),
    unit: 'percent',
    definition: 'Share of people aged 15 and over who cannot read: 100 minus the literacy rate.',
    higherIsBetter: false,
    invertPercent: true,
  },
  {
    code: 'births_per_woman',
    label: 'Births per woman',
    sourceLabel: 'World Bank',
    seriesCode: 'SP.DYN.TFRT.IN',
    sourceUrl: WB('SP.DYN.TFRT.IN'),
    unit: 'per_woman',
    definition: 'Births a woman would have over her lifetime at current rates.',
    higherIsBetter: false,
    invertPercent: false,
  },
]);

export function isWorldLensCode(value: unknown): value is WorldLensCode {
  return WORLD_LENS_OPTIONS.some((option) => option.code === value);
}

export function worldLensOption(code: WorldLensCode): WorldLensOption {
  const found = WORLD_LENS_OPTIONS.find((option) => option.code === code);
  if (!found) throw new Error(`Unknown World Lens code: ${code}`);
  return found;
}
