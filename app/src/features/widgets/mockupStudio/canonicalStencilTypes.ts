/**
 * Canonical pop-up stencil contracts shared across the 7 closed stencils
 * (`ledger`, `pipeline`, `schedule`, `compliance`, `dossier`, `flow`, `stream`).
 */
import type { CardPage } from '../grid/gridTypes';

export const CANONICAL_POPUP_STENCIL_KINDS = [
  'ledger',
  'pipeline',
  'schedule',
  'compliance',
  'dossier',
  'flow',
  'stream',
] as const;

export type CanonicalPopupStencilKind = (typeof CANONICAL_POPUP_STENCIL_KINDS)[number];

export interface CanonicalPopupBudget {
  readonly primary: {
    readonly figure: string;
    readonly label: string;
    readonly status: string;
    readonly warn?: boolean;
  };
  readonly secondary: readonly { readonly label: string; readonly value: string }[];
}

export interface CanonicalStencilSpec extends CanonicalPopupBudget {
  readonly stencil: CanonicalPopupStencilKind;
  readonly page: CardPage;
  readonly filters?: readonly string[];
  readonly columns?: readonly string[];
  readonly rows?: readonly {
    readonly cells: readonly string[];
    readonly selected?: boolean;
    readonly hopCardKey?: string;
    readonly hopPage?: CardPage;
  }[];
  readonly stages?: readonly {
    readonly label: string;
    readonly count: number;
    readonly amount?: string;
    readonly current?: boolean;
  }[];
  readonly decisions?: readonly {
    readonly title: string;
    readonly meta: string;
    readonly before: string;
    readonly after: string;
    readonly cta: string;
  }[];
  readonly lanes?: readonly {
    readonly label: string;
    readonly badge: string;
    readonly pct: number;
    readonly warn?: boolean;
  }[];
  readonly checks?: readonly {
    readonly title: string;
    readonly detail: string;
    readonly status: string;
    readonly warn?: boolean;
  }[];
  readonly assertions?: readonly {
    readonly label: string;
    readonly value: string;
    readonly cite: string;
  }[];
  readonly steps?: readonly string[];
  readonly flowSummary?: string;
  readonly flowDetail?: string;
  readonly flowCta?: string;
  readonly events?: readonly {
    readonly title: string;
    readonly detail: string;
    readonly when: string;
  }[];
}

export interface CanonicalStencilBodyProps {
  readonly spec: CanonicalStencilSpec;
  readonly readOnly?: boolean;
  readonly onHopCard?: (targetPage: CardPage, targetCardKey: string) => void;
}
