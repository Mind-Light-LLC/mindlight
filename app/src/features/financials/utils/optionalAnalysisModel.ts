export const FINANCE_ANALYSIS_LAYOUT_VERSION = 1 as const;

export type FinanceAnalysisPage = 'money-in' | 'spending' | 'funds' | 'reporting';

export interface FinanceAnalysisPanelDefinition {
  id: string;
  page: FinanceAnalysisPage;
  label: string;
  description: string;
  defaultVisible: boolean;
}

export interface FinanceAnalysisLayout {
  version: typeof FINANCE_ANALYSIS_LAYOUT_VERSION;
  visibleIds: string[];
  orderedIds: string[];
}

export interface FinanceAnalysisScope {
  page: FinanceAnalysisPage;
  panels: readonly FinanceAnalysisPanelDefinition[];
  corePanelIds: readonly string[];
}

type Catalog = {
  definitions: readonly FinanceAnalysisPanelDefinition[];
  ids: ReadonlySet<string>;
};

function buildCatalog(scope: FinanceAnalysisScope): Catalog {
  const ids = new Set<string>();
  const coreIds = new Set(scope.corePanelIds);

  for (const panel of scope.panels) {
    if (panel.page !== scope.page) {
      throw new Error(`Analysis panel "${panel.id}" belongs to ${panel.page}, not ${scope.page}.`);
    }
    if (coreIds.has(panel.id)) {
      throw new Error(`Core panel "${panel.id}" cannot be registered as optional analysis.`);
    }
    if (ids.has(panel.id)) {
      throw new Error(`Analysis panel id "${panel.id}" is duplicated.`);
    }
    ids.add(panel.id);
  }

  return { definitions: scope.panels, ids };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readStringArray(value: unknown): string[] | null {
  if (!Array.isArray(value) || !value.every((item) => typeof item === 'string')) {
    return null;
  }
  return value;
}

function hasInvalidIds(ids: readonly string[], catalog: Catalog): boolean {
  const seen = new Set<string>();
  for (const id of ids) {
    if (!catalog.ids.has(id) || seen.has(id)) return true;
    seen.add(id);
  }
  return false;
}

export function defaultAnalysisLayout(scope: FinanceAnalysisScope): FinanceAnalysisLayout {
  const catalog = buildCatalog(scope);
  return {
    version: FINANCE_ANALYSIS_LAYOUT_VERSION,
    orderedIds: catalog.definitions.map((panel) => panel.id),
    visibleIds: catalog.definitions
      .filter((panel) => panel.defaultVisible)
      .map((panel) => panel.id),
  };
}

export function normalizeAnalysisLayout(
  scope: FinanceAnalysisScope,
  candidate: unknown,
): FinanceAnalysisLayout {
  const catalog = buildCatalog(scope);
  const fallback = defaultAnalysisLayout(scope);

  if (!isRecord(candidate) || candidate.version !== FINANCE_ANALYSIS_LAYOUT_VERSION) {
    return fallback;
  }

  const candidateOrder = readStringArray(candidate.orderedIds);
  const candidateVisible = readStringArray(candidate.visibleIds);
  if (candidateOrder === null || candidateVisible === null) return fallback;
  if (hasInvalidIds(candidateOrder, catalog) || hasInvalidIds(candidateVisible, catalog)) {
    return fallback;
  }

  const orderedIds = [...candidateOrder];
  for (const panel of catalog.definitions) {
    if (!orderedIds.includes(panel.id)) orderedIds.push(panel.id);
  }

  const visibleSet = new Set(candidateVisible);
  return {
    version: FINANCE_ANALYSIS_LAYOUT_VERSION,
    orderedIds,
    visibleIds: orderedIds.filter((id) => visibleSet.has(id)),
  };
}

export function setAnalysisPanelVisible(
  scope: FinanceAnalysisScope,
  layout: unknown,
  panelId: string,
  visible: boolean,
): FinanceAnalysisLayout {
  const catalog = buildCatalog(scope);
  const normalized = normalizeAnalysisLayout(scope, layout);
  if (!catalog.ids.has(panelId)) return normalized;

  const visibleIds = new Set(normalized.visibleIds);
  if (visible) visibleIds.add(panelId);
  else visibleIds.delete(panelId);

  return {
    ...normalized,
    visibleIds: normalized.orderedIds.filter((id) => visibleIds.has(id)),
  };
}

export function moveAnalysisPanel(
  scope: FinanceAnalysisScope,
  layout: unknown,
  panelId: string,
  direction: 'up' | 'down',
): FinanceAnalysisLayout {
  const catalog = buildCatalog(scope);
  const normalized = normalizeAnalysisLayout(scope, layout);
  if (!catalog.ids.has(panelId)) return normalized;

  const currentIndex = normalized.orderedIds.indexOf(panelId);
  const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
  if (currentIndex < 0 || targetIndex < 0 || targetIndex >= normalized.orderedIds.length) {
    return normalized;
  }

  const orderedIds = [...normalized.orderedIds];
  [orderedIds[currentIndex], orderedIds[targetIndex]] = [
    orderedIds[targetIndex],
    orderedIds[currentIndex],
  ];
  const visibleIds = new Set(normalized.visibleIds);

  return {
    ...normalized,
    orderedIds,
    visibleIds: orderedIds.filter((id) => visibleIds.has(id)),
  };
}

export function resetAnalysisLayout(scope: FinanceAnalysisScope): FinanceAnalysisLayout {
  return defaultAnalysisLayout(scope);
}

export function orderedAnalysisPanels(
  scope: FinanceAnalysisScope,
  layout: unknown,
): FinanceAnalysisPanelDefinition[] {
  const catalog = buildCatalog(scope);
  const normalized = normalizeAnalysisLayout(scope, layout);
  const definitions = new Map(catalog.definitions.map((panel) => [panel.id, panel]));

  return normalized.orderedIds.flatMap((id) => {
    const panel = definitions.get(id);
    return panel ? [panel] : [];
  });
}

export function isDefaultAnalysisLayout(scope: FinanceAnalysisScope, layout: unknown): boolean {
  const current = normalizeAnalysisLayout(scope, layout);
  const initial = defaultAnalysisLayout(scope);
  return (
    current.orderedIds.join('\u0000') === initial.orderedIds.join('\u0000') &&
    current.visibleIds.join('\u0000') === initial.visibleIds.join('\u0000')
  );
}
