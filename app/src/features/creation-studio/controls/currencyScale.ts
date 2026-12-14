/**
 * Pure derivation of a currency slider's org-scaled snap points.
 *
 * PURE TS ONLY: no React, no @api, no browser globals. Given the org's real
 * financial signals it produces snap points anchored to what the workspace
 * actually handles. With no real data it returns a fixed default scale flagged
 * `derived: false`, so the UI can label it honestly rather than presenting it as
 * an insight.
 */
import type { FinancialScale } from '../types';

/** Fixed fallback used when the workspace has no financial data yet. */
const DEFAULT_SNAP_POINTS = [0, 1000, 5000, 10000, 25000, 50000, 100000];
const DEFAULT_MAX = 100000;

/** Fractions of the anchored max used to lay out derived snap points. */
const SNAP_FRACTIONS = [0, 0.1, 0.25, 0.5, 0.75, 1];

export interface FinancialScaleInput {
  /** Sum of completed donations. */
  donationTotal?: number;
  /** Largest existing program budget. */
  maxProgramBudget?: number;
  /** Requested amounts across grant applications. */
  grantAmounts?: number[];
}

/** Round a positive number up to the next 1 / 2 / 5 x 10^n ceiling. */
function niceCeil(value: number): number {
  if (value <= 0) return 0;
  const exponent = Math.floor(Math.log10(value));
  const base = Math.pow(10, exponent);
  const fraction = value / base;
  let niceFraction: number;
  if (fraction <= 1) niceFraction = 1;
  else if (fraction <= 2) niceFraction = 2;
  else if (fraction <= 5) niceFraction = 5;
  else niceFraction = 10;
  return niceFraction * base;
}

function finitePositives(values: Array<number | undefined>): number[] {
  return values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0);
}

/**
 * Derive a {@link FinancialScale} from the org's real financial reads. When no
 * positive signal exists, returns the default scale with `derived: false`.
 */
export function deriveFinancialScale(input: FinancialScaleInput): FinancialScale {
  const grantAmounts = Array.isArray(input.grantAmounts) ? input.grantAmounts : [];
  const signals = finitePositives([input.donationTotal, input.maxProgramBudget, ...grantAmounts]);

  if (signals.length === 0) {
    return { snapPoints: [...DEFAULT_SNAP_POINTS], max: DEFAULT_MAX, derived: false };
  }

  const max = niceCeil(Math.max(...signals));
  const snapPoints = Array.from(
    new Set(SNAP_FRACTIONS.map((fraction) => Math.round(fraction * max))),
  ).sort((a, b) => a - b);

  return { snapPoints, max, derived: true };
}
