/**
 * Widget layout and run types, by hand until 20261008211931_widget_layout_store
 * is applied and `npm run types:supabase` regenerates.
 */
import type { Json } from '@/types/supabase';
import { WIDGET_KINDS, WIDGET_TABS } from '@lib/widgetDescriptorV1';
import type { WidgetDescriptorV1, WidgetTab } from '@lib/widgetDescriptorV1';
import type { TaskRunStatus } from '../taskBank';

/** Install levels. Auto is owner, founder, executive director or admin only (RLS). */
export const WIDGET_LEVELS = ['suggest', 'approve', 'auto'] as const;
export type WidgetLevel = (typeof WIDGET_LEVELS)[number];

export type WidgetKind = (typeof WIDGET_KINDS)[number];

export const WORKSPACE_PAGE_TABS = ['programs', 'grants', 'donors', 'financials'] as const;
export type WorkspacePageTab = (typeof WORKSPACE_PAGE_TABS)[number];

export const WORKSPACE_RAIL_GROUPS = ['primary', 'more'] as const;
export type WorkspaceRailGroup = (typeof WORKSPACE_RAIL_GROUPS)[number];

export function isWorkspacePageTab(value: unknown): value is WorkspacePageTab {
  return typeof value === 'string' && (WORKSPACE_PAGE_TABS as readonly string[]).includes(value);
}

export function isWorkspaceRailGroup(value: unknown): value is WorkspaceRailGroup {
  return typeof value === 'string' && (WORKSPACE_RAIL_GROUPS as readonly string[]).includes(value);
}

export function isWidgetLevel(value: unknown): value is WidgetLevel {
  return typeof value === 'string' && (WIDGET_LEVELS as readonly string[]).includes(value);
}

export function isWidgetTab(value: unknown): value is WidgetTab {
  return typeof value === 'string' && (WIDGET_TABS as readonly string[]).includes(value);
}

export function isWidgetKind(value: unknown): value is WidgetKind {
  return typeof value === 'string' && (WIDGET_KINDS as readonly string[]).includes(value);
}

/** One placed widget: a live install row joined to its template. */
export interface WidgetInstall {
  id: string;
  nonprofitId: string;
  templateId: string;
  pinnedVersion: number;
  tab: WidgetTab;
  /** Null or omitted in legacy in-memory installs is the implicit Overview page. */
  pageId?: string | null;
  position: number | null;
  level: WidgetLevel;
  enabled: boolean;
  kept: boolean;
  schedule: string | null;
  parentInstallId: string | null;
  addedBy: string | null;
  name: string;
  /** Equal to nonprofitId for the org's own (and seeded starter) templates. */
  templateAuthorNonprofitId: string;
  kind: WidgetKind;
  /** Parsed on the server before it was stored; null before descriptors existed. */
  descriptor: WidgetDescriptorV1 | null;
}

export interface WorkspacePage {
  id: string;
  nonprofitId: string;
  tab: WorkspacePageTab;
  title: string;
  position: number;
  pinned: boolean;
  iconId?: string | null;
  colorId?: string | null;
  railGroup?: WorkspaceRailGroup;
  createdBy: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspacePageAppearanceInput {
  iconId?: string | null;
  colorId?: string | null;
  railGroup?: WorkspaceRailGroup;
}

export interface WidgetRunSummary {
  runId: string;
  installId: string;
  status: TaskRunStatus;
  level: WidgetLevel | null;
  resultSummary: string | null;
  resultCitations: Json[];
  /** Computed by the database: delivered at Approve or Auto. */
  counted: boolean;
  finishedAt: string | null;
  createdAt: string;
}

export interface SeedStarterResult {
  tab: WidgetTab;
  templatesCreated: number;
  installed: WidgetInstall[];
  alreadyInstalled: number;
}
