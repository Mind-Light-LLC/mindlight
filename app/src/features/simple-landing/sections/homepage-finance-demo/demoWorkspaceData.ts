/**
 * The other three doors on the demo rail: Grants, Donors and Programs, with
 * the same fictional organization behind them as Finance (see demoData.ts).
 * Every figure is demo data and the frame says so on screen.
 *
 * Titles and subtitles are the real workspace header copy, held equal to
 * `WORKSPACE_HEADER_COPY` by demoWorkspaceData.test.ts rather than imported:
 * the import pulled a 240 KB shared chunk into the landing bundle (bundle gate,
 * 2026-09-14). So the demo heading is the rail label the product uses (founder
 * call 2026-08-20), and the tab rows are the real primaries, in the product's
 * order. Events is absent on purpose: it is reserved for the higher tiers.
 */
import type { ComponentType } from 'react';

import { DONORS } from './demoDonors';
import { GRANTS } from './demoGrants';
import { PROGRAMS } from './demoPrograms';

export type DemoWorkspaceId = 'grants' | 'donors' | 'programs' | 'financials';

export type DemoIcon = ComponentType<{ size?: number | string }>;

export interface DemoTab {
  id: string;
  label: string;
  icon: DemoIcon;
}

/** The accent family the frame paints for a workspace: mirrors the real tokens. */
export interface DemoAccent {
  accent: string;
  /** Text-safe ink on white, 4.5:1 or better. */
  ink: string;
  soft: string;
  line: string;
}

export interface RowSpec {
  id: string;
  name: string;
  detail: string;
  amount?: string;
  pill?: { label: string; tone: 'green' | 'amber' | 'grey' };
  /** A row a person acts on; `done` is the label once they have. */
  action?: { label: string; done: string };
}

export type PanelSpec =
  | { kind: 'rows'; title: string; meta?: string; rows: readonly RowSpec[]; summary?: string }
  | { kind: 'stats'; title: string; meta?: string; stats: readonly (readonly [string, string])[] }
  | {
      kind: 'cards';
      title: string;
      meta?: string;
      cards: readonly { name: string; kind: string; figure: string; note: string; share: number }[];
    };

export interface StagedSpec {
  id: string;
  title: string;
  detail: string;
  approveLabel: string;
}

export interface DemoWorkspace {
  id: DemoWorkspaceId;
  title: string;
  subtitle: string;
  accent: DemoAccent;
  tabs: readonly DemoTab[];
  panels: Readonly<Record<string, readonly PanelSpec[]>>;
  /** What Phil has staged here; each id is also a row id, so the dock and the body agree. */
  staged: readonly StagedSpec[];
  lead: string;
  emptyLead: string;
}

const FINANCIALS: DemoWorkspace = {
  id: 'financials',
  title: 'Finance',
  subtitle: 'Budgets, transactions, and financial health.',
  accent: { accent: '#22c55e', ink: '#15803d', soft: '#e9f8ef', line: '#bfe8cd' },
  // Finance keeps its own primaries and panels (demoData.ts, the *Panels files).
  tabs: [],
  panels: {},
  staged: [],
  lead: 'Phil matched these charges to vendors, programs, and funds. Approval files them; it never moves money.',
  emptyLead:
    'Every staged match is approved and filed. Phil will stage the next batch as charges land.',
};

export const WORKSPACES: Readonly<Record<DemoWorkspaceId, DemoWorkspace>> = {
  grants: GRANTS,
  donors: DONORS,
  programs: PROGRAMS,
  financials: FINANCIALS,
};

/** The tab each door opens on, which is the first primary of each workspace. */
export const DEFAULT_TABS: Record<DemoWorkspaceId, string> = {
  grants: 'pipeline',
  donors: 'today',
  programs: 'programs',
  financials: 'overview',
};
