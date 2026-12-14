/**
 * The one place that knows what the layout and task-run APIs return. Everything below
 * the grid renders `WidgetView`s, built here from `widgetLayoutApi.listForTab` rows and
 * `taskRunsApi.latestForInstalls`.
 */
import type { WidgetInstall, WidgetRunSummary } from '@api';
import type { WidgetTab } from '@/lib/widgetDescriptorV1';
import { citationLinks } from './widgetCitations';
import type {
  KitChildView,
  WidgetLatestRun,
  WidgetSource,
  WidgetView,
  WidgetWorkspace,
} from './widgetTypes';

/** The layout's tab is the workspace pill id (descriptor `WIDGET_TABS`). */
export const LAYOUT_TAB: Record<WidgetWorkspace, WidgetWorkspace & WidgetTab> = {
  financials: 'financials',
  donors: 'donors',
  programs: 'programs',
  grants: 'grants',
};

export const WORKSPACE_LABEL: Record<WidgetWorkspace, string> = {
  financials: 'Finances',
  donors: 'Donors',
  programs: 'Programs',
  grants: 'Grants',
};

export function isWidgetWorkspace(tabId: string): tabId is WidgetWorkspace {
  return tabId in LAYOUT_TAB;
}

/**
 * Who wrote the template. Starters are seeded in the org's own name, so they read as
 * the team's too; a template another nonprofit shared reads as shared. The install row
 * carries the author org's id, not its name, so that org is not named yet.
 */
function sourceOf(install: WidgetInstall): WidgetSource {
  return install.templateAuthorNonprofitId === install.nonprofitId
    ? { kind: 'your_team' }
    : { kind: 'other_org', orgName: 'another nonprofit' };
}

function latestRun(run: WidgetRunSummary | null | undefined): WidgetLatestRun | null {
  if (!run) return null;
  return {
    status: run.status,
    finishedAt: run.finishedAt,
    createdAt: run.createdAt,
    summary: run.resultSummary,
    citations: citationLinks(run.resultCitations),
  };
}

function programIdFrom(config: Record<string, unknown>): string | null {
  const value = config.programId;
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function toView(
  install: WidgetInstall,
  runs: Readonly<Record<string, WidgetRunSummary | null>>,
  children: readonly WidgetInstall[],
): WidgetView | null {
  const base = {
    installId: install.id,
    templateId: install.templateId,
    title: install.name,
    source: sourceOf(install),
  };
  const descriptor = install.descriptor;

  if (install.kind === 'task') {
    const task = descriptor?.kind === 'task' ? descriptor : null;
    return {
      ...base,
      kind: 'task',
      level: install.level,
      units: task?.units ?? 1,
      schedule: install.schedule,
      trigger: task?.trigger ?? null,
      latestRun: latestRun(runs[install.id]),
    };
  }

  if (install.kind === 'tool') {
    // A tool with no parsed descriptor has no part to draw; it is left out rather than
    // drawn as an empty frame.
    if (descriptor?.kind !== 'tool') return null;
    return {
      ...base,
      kind: 'tool',
      part: descriptor.part,
      config: descriptor.config,
      programId: programIdFrom(descriptor.config),
    };
  }

  const kitChildren: KitChildView[] =
    descriptor?.kind === 'kit'
      ? descriptor.children.map((child) => ({
          key: child.key,
          title: child.descriptor.title,
          kind: child.descriptor.kind,
        }))
      : children.map((child) => ({
          key: child.id,
          title: child.name,
          kind: child.kind === 'tool' ? 'tool' : 'task',
        }));
  return { ...base, kind: 'kit', children: kitChildren };
}

/**
 * Installs in layout order. A widget a kit added is drawn as a chip on its kit, not as
 * a card of its own; one whose kit is not on this tab is drawn as a card.
 */
export function toWidgetViews(
  installs: readonly WidgetInstall[],
  runs: Readonly<Record<string, WidgetRunSummary | null>>,
): WidgetView[] {
  const ids = new Set(installs.map((install) => install.id));
  const views: WidgetView[] = [];
  for (const install of installs) {
    if (install.parentInstallId && ids.has(install.parentInstallId)) continue;
    const children = installs.filter((child) => child.parentInstallId === install.id);
    const view = toView(install, runs, children);
    if (view) views.push(view);
  }
  return views;
}

/** The install ids whose latest run the cards need. */
export function taskInstallIds(installs: readonly WidgetInstall[]): string[] {
  return installs.filter((install) => install.kind === 'task').map((install) => install.id);
}
