/**
 * View models for the "Your widgets" grid (docs/product/task-rail/spec.md, "The tab
 * body"; widget-model.md). The cards render these and nothing else, so the grid can be
 * drawn and tested without a network, and the adapter in `widgetAdapter.ts` is the one
 * place that knows the shape the layout and task-run APIs return.
 */
import type { ProgramSurfaceModuleType } from '@/lib/programSurfaceV1';
import type { WidgetTrigger } from '@/lib/widgetDescriptorV1';

/** The four workspaces that carry a widget grid, by dashboard tab id. */
export const WIDGET_WORKSPACES = ['financials', 'donors', 'programs', 'grants'] as const;
export type WidgetWorkspace = (typeof WIDGET_WORKSPACES)[number];

/** How much Phil does. The org's autonomy setting is the ceiling; the install stores this. */
export type WidgetLevel = 'suggest' | 'approve' | 'auto';

export type WidgetRunStatus =
  'queued' | 'running' | 'awaiting_approval' | 'delivered' | 'failed' | 'blocked' | 'cancelled';

/** Who made the template, in the words the card prints. */
export type WidgetSource =
  { kind: 'mind_light' } | { kind: 'your_team' } | { kind: 'other_org'; orgName: string };

/** One citation behind a result: what it is, and where it opens (null = shown, not linked). */
export interface WidgetCitationLink {
  key: string;
  label: string;
  navTarget: string | null;
}

export interface WidgetLatestRun {
  status: WidgetRunStatus;
  /** ISO time the run finished, or null while it is queued or running. */
  finishedAt: string | null;
  createdAt: string;
  /** Phil's plain-words result. Null when the run produced none. */
  summary: string | null;
  citations: WidgetCitationLink[];
}

interface WidgetViewBase {
  installId: string;
  templateId?: string;
  title: string;
  source: WidgetSource;
}

export interface TaskWidgetView extends WidgetViewBase {
  kind: 'task';
  level: WidgetLevel;
  /** Units a delivered run spends at Approve or Auto (1 to 8; 4+ is a large task). */
  units: number;
  /** The install's own schedule wins over the template's trigger. */
  schedule: string | null;
  trigger: WidgetTrigger | null;
  latestRun: WidgetLatestRun | null;
}

export interface ToolWidgetView extends WidgetViewBase {
  kind: 'tool';
  part: ProgramSurfaceModuleType;
  config: Record<string, unknown>;
  /** The program a records-bearing part writes under. Null: the tool has no home yet. */
  programId: string | null;
}

export interface KitChildView {
  key: string;
  title: string;
  kind: 'tool' | 'task';
}

export interface KitWidgetView extends WidgetViewBase {
  kind: 'kit';
  children: KitChildView[];
}

export type WidgetView = TaskWidgetView | ToolWidgetView | KitWidgetView;

/**
 * The month's task allowance. `includedUnits` is null when the plan's allowance is not
 * known to this read, in which case the line says what was used and nothing more.
 */
export interface WidgetAllowance {
  usedUnits: number;
  includedUnits: number | null;
  planName: string | null;
}
