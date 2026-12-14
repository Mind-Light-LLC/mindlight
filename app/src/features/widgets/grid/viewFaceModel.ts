/**
 * Shared types for data-driven v8 card faces and the EvaluatedViewModel seam.
 * Kept separate from viewEvaluator.ts to preserve file-size budgets.
 */

export type V8PillTone = 'warn' | 'ok' | 'quiet' | 'accent';

export interface V8PillSpec {
  label: string;
  tone: V8PillTone;
  icon?: 'lock';
}

export type V8Cell =
  | string
  | { kind: 'warn'; text: string }
  | { kind: 'pill'; label: string; tone: V8PillTone }
  | { kind: 'lock'; label: string }
  | {
      kind: 'action';
      label: string;
      actionId: string;
      ariaLabel: string;
      icon?: 'phone';
    }
  | { kind: 'avatars'; names: readonly string[]; label: string };

export type V8TableAlign = 'start' | 'end';

export interface V8LegendItem {
  label: string;
  value?: string;
  swatch?: 'k0' | 'k1' | 'k2' | 'k3' | 'ghost' | 'future';
}

export interface V8MeterPace {
  at: number;
  label?: string;
  start?: string;
  end?: string;
}

export interface V8DonutPaceRow {
  label: string;
  value: string;
  note?: string;
}

export interface V8TableModel {
  mark: 'table';
  columns: readonly string[];
  rows: readonly { id: string; cells: readonly V8Cell[] }[];
  tpl?: string;
  align?: readonly V8TableAlign[];
  hideHead?: readonly number[];
  more?: string;
  max?: number;
}

export interface V8CannotShowSpec {
  message: string;
  primary: { label: string; actionId: string };
  secondary?: { label: string; actionId: string };
  footnote?: string;
}

export interface EvaluatedViewExtras {
  headlineUnit?: string;
  headPill?: V8PillSpec;
  note?: string;
  cannotShow?: V8CannotShowSpec;
}

export type V8ViewActionHandler = (actionId: string, rowId?: string) => void;
