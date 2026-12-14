/**
 * The six lenses, each bound to the publisher that measures it, or to nobody.
 *
 * A binding is a DOMAIN fact (who measures girls finishing primary school) and
 * not a model fact, so it lives here and not in the shim registry. The series
 * codes are the publishers' own: a reader can paste one into the World Bank
 * API and get the same row the map shaded.
 *
 * Homelessness is bound to NO source on purpose. There is no global series
 * (national definitions differ and most countries publish none), so the verb
 * returns `no_source` and the tile reads "No data yet". A number there would
 * be invented.
 *
 * No `any`. No em dashes.
 */

import type { IndicatorCode, IndicatorSourceId, IndicatorUnit } from '../../domain/indicator.ts';

export type IndicatorBinding = {
  code: IndicatorCode;
  label: string;
  unit: IndicatorUnit;
  /** Null means nobody publishes it globally; the verb must say so. */
  source: IndicatorSourceId | null;
  seriesCode: string | null;
  sourceUrl: string | null;
  /** One sentence for the legend chip and the place sheet tile. */
  definition: string;
  /** Whether a higher value is worse, so a ramp can read "Under 40% to Nearly all" the right way. */
  higherIsBetter: boolean;
};

const WB = (code: string) => `https://data.worldbank.org/indicator/${code}`;

export const INDICATOR_CATALOG: Readonly<Record<IndicatorCode, IndicatorBinding>> = Object.freeze({
  poverty: {
    code: 'poverty',
    label: 'Living in extreme poverty',
    unit: 'percent',
    source: 'world_bank_pip',
    seriesCode: 'SI.POV.DDAY',
    sourceUrl: 'https://pip.worldbank.org/',
    definition: 'Share of people living on less than the international poverty line.',
    higherIsBetter: false,
  },
  homelessness: {
    code: 'homelessness',
    label: 'Homelessness',
    unit: 'count',
    source: null,
    seriesCode: null,
    sourceUrl: null,
    definition:
      'No global source publishes a comparable count. National figures use different definitions.',
    higherIsBetter: false,
  },
  children_out_of_school: {
    code: 'children_out_of_school',
    label: 'Children out of school',
    unit: 'percent',
    source: 'unicef',
    seriesCode: 'ED_ROFST_L1',
    sourceUrl: 'https://data.unicef.org/topic/education/overview/',
    definition: 'Share of primary school age children not enrolled in school.',
    higherIsBetter: false,
  },
  girls_finishing_primary: {
    code: 'girls_finishing_primary',
    label: 'Girls finishing primary school',
    unit: 'percent',
    source: 'world_bank',
    seriesCode: 'SE.PRM.CMPT.FE.ZS',
    sourceUrl: WB('SE.PRM.CMPT.FE.ZS'),
    definition: 'Primary completion rate, female, as a share of the relevant age group.',
    higherIsBetter: true,
  },
  adult_literacy: {
    code: 'adult_literacy',
    label: 'Adults who can read',
    unit: 'percent',
    source: 'world_bank',
    seriesCode: 'SE.ADT.LITR.ZS',
    sourceUrl: WB('SE.ADT.LITR.ZS'),
    definition: 'Literacy rate, adult total, as a share of people aged 15 and above.',
    higherIsBetter: true,
  },
  births_per_woman: {
    code: 'births_per_woman',
    label: 'Births per woman',
    unit: 'per_woman',
    source: 'world_bank',
    seriesCode: 'SP.DYN.TFRT.IN',
    sourceUrl: WB('SP.DYN.TFRT.IN'),
    definition:
      'Total fertility rate: births a woman would have over her lifetime at current rates.',
    higherIsBetter: false,
  },
});

export function bindingFor(code: IndicatorCode): IndicatorBinding {
  return INDICATOR_CATALOG[code];
}
